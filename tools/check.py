"""一鍵檢查：跑所有不需後端服務的 Node 測試，再組裝一次到暫存資料夾。

用法：
  python tools/check.py              # 全部
  python tools/check.py --no-build   # 只跑測試（改文字或小改時）
  python tools/check.py --keep       # 保留組裝輸出，路徑會印出來

測試自動收集，新加的檔案不用登記：
  tests-*.mjs、api/tests/*.test.mjs、api/tests/*.local.mjs、tools/*.test.mjs
排除清單在 EXCLUDED，每一項都要寫原因。

結果判定看每一項的結束碼和實際跑到的數量，不只看最後的結束碼：
有任何失敗、逾時或一項都沒跑到，就算失敗。
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SRC / 'tools'))

PATTERNS = ['tests-*.mjs', 'api/tests/*.test.mjs', 'api/tests/*.local.mjs', 'tools/*.test.mjs']
EXCLUDED = {
    'api/tests/pool.local.mjs': '要先開 `wrangler dev --local --port 8787` 和本機 D1，打的是真的 HTTP；CI 沒有這個服務。發布前手動跑。',
}
TEST_TIMEOUT = 180
BUILD_TIMEOUT = 600
# 組裝後一定要有的檔案；少了代表組裝流程漏步驟。
EXPECTED = ['index.html', 'm8s.html', 'sched.html', 'pool.html', 'bis-check.html', 'bis-core.js', 'bis-compare.html', 'bis-compare.js', 'bis-set.html', 'bis-set.js', 'bis-shot-engine.js', 'bis-compare-photo.js', 'bis-data-load.js', 'bis-ui.css', 'bis-ui.js', 'note-share.html', 'build-info.json', 'rn-config.json']


def collect():
    found = sorted({p.relative_to(SRC).as_posix() for pat in PATTERNS for p in SRC.glob(pat)})
    run = [t for t in found if t not in EXCLUDED]
    stale = [t for t in EXCLUDED if t not in found]
    return run, stale


def run_tests(tests):
    failed = []
    for t in tests:
        start = time.time()
        try:
            r = subprocess.run(['node', t], cwd=SRC, capture_output=True, text=True, encoding='utf-8',
                               errors='replace', timeout=TEST_TIMEOUT)
            ok, code = r.returncode == 0, r.returncode
            detail = (r.stderr or r.stdout or '').strip()
        except subprocess.TimeoutExpired:
            ok, code, detail = False, 'timeout', '超過 %d 秒' % TEST_TIMEOUT
        print('  %s  %-45s %5.1fs' % ('PASS' if ok else 'FAIL', t, time.time() - start))
        if not ok:
            failed.append(t)
            print('        結束碼 %s；最後輸出：' % code)
            for line in detail.splitlines()[-12:]:
                print('        ' + line)
    return failed


BRAND_MARKERS = ('img/brand/favicon', 'img/brand/rn-logo.png')


def site_brand_problems(pages):
    """每一頁都要有網站圖示和全站 logo；組裝步驟順序弄錯時，後產生的頁會漏掉（2026-12-17 曾漏 5 頁）。"""
    return [p.name for p in pages if not all(m in p.read_text(encoding='utf-8', errors='replace') for m in BRAND_MARKERS)]


# 內嵌圖片（data URI）上限。超過的圖要放成外部檔案（img/...），讓瀏覽器能快取、延後載入。
# 點陣圖（PNG／JPEG／GIF／WebP 的 base64）一張不能超過 RASTER_DATA_LIMIT；
# 其他 data URI（例如面板主題的 SVG 背景）一個不能超過 ANY_DATA_LIMIT。
RASTER_DATA_LIMIT = 4 * 1024
ANY_DATA_LIMIT = 128 * 1024
# 暫時允許的頁面（只放寬點陣圖那一條），每一項都要寫原因；清掉後把它拿出清單。
DATA_URI_ALLOW = {
    'm8s.html': 'M8S 的 7 張影片截圖（每張約 46～66KB）還內嵌著，不在 2026-12-17 絕亞圖片外移的範圍；之後照 img/tea 的做法搬出去。',
    'm8s-blank.html': '同 m8s.html。',
    'm8s-tour.html': '同 m8s.html。',
}
_DATA_URI = re.compile(r'data:([a-z]+/[a-z0-9.+-]+)?((?:;[a-z0-9-]+=[^;,]*)*)(;base64)?,[A-Za-z0-9+/=%._~!$&*-]*', re.I)
_RASTER = ('image/png', 'image/jpeg', 'image/gif', 'image/webp')


def data_uri_problems(pages):
    """回傳 (問題清單, 已經不需要放寬的頁面)。"""
    problems, stale = [], []
    for p in pages:
        s = p.read_text(encoding='utf-8', errors='replace')
        big_raster, huge = 0, []
        for m in _DATA_URI.finditer(s):
            n, kind = len(m.group(0)), (m.group(1) or '').lower()
            if n > ANY_DATA_LIMIT:
                huge.append(n)
            elif kind in _RASTER and m.group(3) and n > RASTER_DATA_LIMIT:
                big_raster += 1
        if huge:
            problems.append('%s：%d 個 data URI 超過 %d KB（最大 %d KB）' % (p.name, len(huge), ANY_DATA_LIMIT // 1024, max(huge) // 1024))
        if big_raster and p.name not in DATA_URI_ALLOW:
            problems.append('%s：%d 張內嵌點陣圖超過 %d KB，請改成外部圖檔' % (p.name, big_raster, RASTER_DATA_LIMIT // 1024))
        if not big_raster and p.name in DATA_URI_ALLOW:
            stale.append(p.name)
    return problems, stale


_IMG_REF = re.compile(r'(?<![\w/.-])(img/[A-Za-z0-9_./-]+\.(?:png|jpe?g|gif|webp|svg|ico))')


def missing_image_problems(out, pages):
    """頁面裡寫死的 img/... 路徑都要真的有檔案（圖片外移後，少複製一個資料夾就會破圖）。"""
    miss = {}
    for p in pages:
        for ref in set(_IMG_REF.findall(p.read_text(encoding='utf-8', errors='replace'))):
            if not (out / ref).is_file():
                miss.setdefault(ref, p.name)
    return ['%s（%s）' % (r, pg) for r, pg in sorted(miss.items())]


def run_d1_schema():
    import d1_schema
    problems = d1_schema.check()
    if problems:
        print('  FAIL  api/schema.sql 和 migrations 不一致：')
        for p in problems:
            print('        ' + p)
    else:
        print('  PASS  api/schema.sql ＝ 基礎表＋全部 migrations')
    return not problems


def bis_core_problems(out):
    """bis-check.html must load bis-core.js with ?v= equal to the core's VERSION (a stale cached core would mix versions)."""
    page, core = out / 'bis-check.html', out / 'bis-core.js'
    if not page.is_file() or not core.is_file():
        return []
    version = re.search(r"const VERSION='([^']+)'", core.read_text(encoding='utf8'))
    loads = re.findall(r'<script src="bis-core\.js\?v=([^"]+)"></script>', page.read_text(encoding='utf8'))
    if not version:
        return ['bis-core.js 找不到 VERSION']
    if loads != [version.group(1)]:
        return ['bis-check.html 載入 bis-core.js 的版本 %s 和檔案的 VERSION %s 不一致（改了 bis-core.js 要一起改兩邊）'
                % ('、'.join(loads) or '（沒有載入）', version.group(1))]
    # BiS v2 的兩頁（比較器、單套總覽）也載入 bis-core.js 和 bis-compare.js；每個 ?v= 都要和檔案的 VERSION 一致。
    def own_version(name):
        f = out / name
        m = re.search(r"const VERSION='([^']+)'", f.read_text(encoding='utf8')) if f.is_file() else None
        return m.group(1) if m else None
    for page, scripts in (('bis-check.html', ['bis-ui.js']), ('bis-compare.html', ['bis-ui.js', 'bis-shot-engine.js', 'bis-compare-photo.js', 'bis-compare.js']), ('bis-set.html', ['bis-ui.js', 'bis-compare.js', 'bis-set.js'])):
        f = out / page
        if not f.is_file():
            continue
        text = f.read_text(encoding='utf8')
        if re.findall(r'<script src="bis-core\.js\?v=([^"]+)"></script>', text) != [version.group(1)]:
            return ['%s 載入 bis-core.js 的版本和檔案的 VERSION %s 不一致' % (page, version.group(1))]
        for js in scripts:
            want = own_version(js)
            if not want or re.findall(r'<script src="' + re.escape(js) + r'\?v=([^"]+)"></script>', text) != [want]:
                return ['%s 載入 %s 的版本和檔案的 VERSION 不一致（改了 %s 要一起改載入它的頁面）' % (page, js, js)]
        if page != 'bis-check.html':
            # 資料放在共用檔 bis-data.<內容雜湊>.json，頁面由 bis-data-load.js 讀；檔名的雜湊要對得上內容，才不會讀到舊快取。
            loader = re.findall(r'<script src="bis-data-load\.js\?v=([^"]+)" data-src="([^"]+)"></script>', text)
            if len(loader) != 1 or loader[0][0] != own_version('bis-data-load.js'):
                return ['%s 要用 bis-data-load.js（?v= 和檔案的 VERSION 一致）讀資料檔' % page]
            name = loader[0][1]
            data = out / name
            m = re.fullmatch(r'bis-data\.([0-9a-f]{12})\.json', name)
            if not m or not data.is_file():
                return ['%s 的資料檔 %s 不存在' % (page, name)]
            raw = data.read_bytes()
            if hashlib.sha256(raw).hexdigest()[:12] != m.group(1):
                return ['%s 的檔名雜湊和內容不一致' % name]
            blocks = json.loads(raw).get('blocks', {})
            if not blocks.get('catalog') or 'meldData' not in blocks or 'rnIconIds' not in blocks:
                return ['%s 沒有帶到 bis-check.html 的資料區塊' % name]
            # 還原（bis-data-load.js 的做法：jobs 編號換回清單）後，要和 bis-check.html 的區塊一模一樣，只差拿掉的 ja。
            if not data_matches_check(out, json.loads(raw)):
                return ['%s 還原後和 bis-check.html 的資料區塊不一致' % name]
        css = re.findall(r'<link rel="stylesheet" href="bis-ui\.css\?v=([^"]+)">', text)
        if css != [own_version('bis-ui.js')]:
            return ['%s 載入 bis-ui.css 的 ?v= 要和 bis-ui.js 的 VERSION 一致（兩個檔案一起改版）' % page]
    return []


def data_matches_check(out, file):
    src = (out / 'bis-check.html').read_text(encoding='utf8')
    table, blocks = file.get('jobs', []), file.get('blocks', {})
    for key, have in blocks.items():
        m = re.search(r'<script (?:type="application/json" id="' + key + r'"|id="' + key + r'" type="application/json")>(.*?)</script>', src, re.S)
        if not m:
            return False
        want = json.loads(m.group(1))
        if key == 'catalog':
            want = [{k: v for k, v in g.items() if k != 'ja'} for g in want]
            have = [dict(g, jobs=table[g['jobs']]) if isinstance(g.get('jobs'), int) else g for g in have]
        if have != want:
            return False
    return True


def run_build(keep):
    import build_site
    out = Path(tempfile.mkdtemp(prefix='rn-check-'))
    start = time.time()
    try:
        info = build_site.build(out, quiet=True)
        missing = [f for f in EXPECTED if not (out / f).is_file()]
        pages = sorted(out.glob('*.html'))
        print('  組裝完成 %.1fs，%d 個 HTML，來源 %s%s' % (time.time() - start, len(pages), info['source']['commit'][:9],
                                                  '（有未提交改動）' if info['source']['dirty'] else ''))
        if missing:
            print('  FAIL  組裝輸出缺少：' + '、'.join(missing))
        unbranded = site_brand_problems(pages)
        if unbranded:
            print('  FAIL  沒有全站 logo 或網站圖示：' + '、'.join(unbranded))
        else:
            print('  PASS  %d 頁都有全站 logo 和網站圖示' % len(pages))
        big, stale = data_uri_problems(pages)
        for b in big:
            print('  FAIL  ' + b)
        if not big:
            print('  PASS  沒有超過上限的內嵌圖片（點陣圖 %d KB、其他 %d KB；暫時放寬 %d 頁）'
                  % (RASTER_DATA_LIMIT // 1024, ANY_DATA_LIMIT // 1024, len(DATA_URI_ALLOW) - len(stale)))
        for st in stale:
            print('  提醒  %s 已經沒有大的內嵌圖片，可以從 DATA_URI_ALLOW 拿掉' % st)
        core_bad = bis_core_problems(out)
        for p in core_bad:
            print('  FAIL  ' + p)
        if not core_bad and (out / 'bis-core.js').is_file():
            print('  PASS  bis-check.html 載入的 bis-core.js 版本和檔案一致')
        noimg = missing_image_problems(out, pages)
        if noimg:
            print('  FAIL  頁面引用的圖檔不存在：' + '、'.join(noimg[:20]) + ('…等 %d 個' % len(noimg) if len(noimg) > 20 else ''))
        else:
            print('  PASS  頁面引用的 img/ 圖檔都在')
        return not missing and not unbranded and not big and not noimg and not core_bad
    except SystemExit as e:
        print('  FAIL  ' + str(e))
        return False
    finally:
        if keep:
            print('  輸出保留在：' + str(out))
        else:
            shutil.rmtree(out, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser(description='Raid Notes 一鍵檢查')
    ap.add_argument('--no-build', action='store_true', help='不組裝，只跑測試')
    ap.add_argument('--keep', action='store_true', help='保留組裝輸出')
    a = ap.parse_args()
    os.environ.setdefault('PYTHONIOENCODING', 'utf-8')

    tests, stale = collect()
    print('== D1 資料表')
    schema_ok = run_d1_schema()
    print('== Node 測試（%d 項）' % len(tests))
    failed = run_tests(tests)
    print('== 排除（%d 項）' % len(EXCLUDED))
    for t, why in EXCLUDED.items():
        print('  SKIP  %s：%s' % (t, why))
    problems = [] if schema_ok else ['api/schema.sql 和 migrations 不一致']
    if stale:
        problems.append('排除清單裡的檔案已不存在：' + '、'.join(stale))
    if not tests:
        problems.append('一項測試都沒有收集到')
    if failed:
        problems.append('%d 項測試失敗：%s' % (len(failed), '、'.join(failed)))

    if a.no_build:
        print('== 組裝：略過（--no-build）')
    else:
        print('== 組裝到暫存資料夾')
        if not run_build(a.keep):
            problems.append('組裝失敗')

    print('== 結果')
    if problems:
        for p in problems:
            print('  ' + p)
        print('失敗')
        sys.exit(1)
    if a.no_build:
        print('部分完成：D1 資料表一致、%d 項測試通過，沒有組裝' % len(tests))
    else:
        print('通過：D1 資料表一致、%d 項測試、組裝一次（每頁 logo／網站圖示）；排除 %d 項（見上）' % (len(tests), len(EXCLUDED)))


if __name__ == '__main__':
    main()
