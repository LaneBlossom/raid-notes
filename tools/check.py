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
import argparse, os, shutil, subprocess, sys, tempfile, time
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
EXPECTED = ['index.html', 'm8s.html', 'sched.html', 'pool.html', 'bis-check.html', 'note-share.html', 'build-info.json', 'rn-config.json']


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
        return not missing and not unbranded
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
