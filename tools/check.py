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

# A failing test's output can hold characters the Windows console code page (cp950) cannot print, such as emoji;
# printing them must not stop the whole run before the summary.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors='replace')
    except (AttributeError, ValueError):
        pass

SRC = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SRC / 'tools'))
sys.path.insert(0, str(SRC))

PATTERNS = ['tests-*.mjs', 'api/tests/*.test.mjs', 'api/tests/*.local.mjs', 'tools/*.test.mjs']
EXCLUDED = {
    'api/tests/pool.local.mjs': '要先開 `wrangler dev --local --port 8787` 和本機 D1，打的是真的 HTTP；CI 沒有這個服務。發布前手動跑。',
}
# 要開無頭 Chrome／Edge 的測試：本機一定跑（找不到瀏覽器就算失敗，測試自己會說）；
# 只有在 CI（環境變數 CI）又找不到瀏覽器時才略過，避免 CI 映像沒裝 Chrome 就整個紅掉。
NEEDS_BROWSER = {
    'tools/bis-compare-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-check-search-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-check-met-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/notes-saved-state.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/groups-demo-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-sync-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-sources-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-compare-equiv.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-near-bis-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    # 朋友回報的兩張截圖只在本機（.ocr-runs/friend-20261221/，不進版控）；沒有圖時測試自己印 SKIP 結束。
    'tools/bis-ocr-friend.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    # 換裝建議：朋友的兩張截圖不在時略過截圖那段，其他狀態照常驗。
    'tools/bis-quick-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-handoff-ui.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-left-keep.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-own-keep.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
    'tools/bis-quick-legacy.test.mjs': 'CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。',
}
# 和 tools/bis-compare-ui.test.mjs 找瀏覽器的順序一致。
BROWSER_PATHS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
                 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
                 '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']


def browser_found():
    if os.environ.get('CHROME_PATH'):
        return True
    return any(os.path.exists(p) for p in BROWSER_PATHS)


TEST_TIMEOUT = 180
BUILD_TIMEOUT = 600
# 組裝後一定要有的檔案；少了代表組裝流程漏步驟。
EXPECTED = ['bis-own.js', 'index.html', 'm8s.html', 'sched.html', 'pool.html', 'bis-check.html', 'bis-check-legacy.html', 'bis-core.js', 'bis-ui.js', 'bis-ui.css', 'note-share.html', 'build-info.json', 'rn-config.json', 'rn-topbar.css', 'rn-theme.css', 'rn-theme-button.css', 'bis-compare.html', 'bis-compare.js', 'bis-set.html', 'bis-set.js', 'bis-sources.js', 'bis-shot-engine.js', 'bis-compare-photo.js', 'bis-data-load.js', 'bis-builds.js', 'rn-shelf.js', 'rn-shelf.css', 'bis-sync.js', 's/index.html', 'bis-quick.html', 'bis-quick.js', 'bis-near-card.js']


def collect():
    found = sorted({p.relative_to(SRC).as_posix() for pat in PATTERNS for p in SRC.glob(pat)})
    run = [t for t in found if t not in EXCLUDED]
    stale = [t for t in EXCLUDED if t not in found]
    stale += [t for t in NEEDS_BROWSER if t not in found]
    skipped = {}
    if os.environ.get('CI') and not browser_found():
        skipped = {t: why for t, why in NEEDS_BROWSER.items() if t in run}
        run = [t for t in run if t not in skipped]
    return run, stale, skipped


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
    shared = pages[0].parent / 'rn-topbar.css' if pages else None
    shared = shared.read_text(encoding='utf-8') if shared and shared.is_file() else ''

    def has(t, m):  # logo 圖可以在頁面裡，或在頁面連到的共用頂欄 rn-topbar.css 裡
        return m in t or ('rn-topbar.css?v=' in t and m in shared)
    return [p.name for p in pages if not all(has(p.read_text(encoding='utf-8', errors='replace'), m) for m in BRAND_MARKERS)]


# 內嵌圖片（data URI）上限。超過的圖要放成外部檔案（img/...），讓瀏覽器能快取、延後載入。
# 點陣圖（PNG／JPEG／GIF／WebP 的 base64）一張不能超過 RASTER_DATA_LIMIT；
# 其他 data URI（例如面板主題的 SVG 背景）一個不能超過 ANY_DATA_LIMIT。
RASTER_DATA_LIMIT = 4 * 1024
ANY_DATA_LIMIT = 128 * 1024
# 暫時允許的頁面（只放寬點陣圖那一條），每一項都要寫原因；清掉後把它拿出清單。
# 2026-12-17 M8S 的 7 張截圖搬到 img/m8s/ 之後，清單已經清空。
DATA_URI_ALLOW = {}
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


def image_version_problems(out, pages):
    """img_version.DIRS 裡的圖檔網址都要帶 ?v=，而且等於檔案內容的 hash（換圖後舊快取才會失效）。"""
    import img_version
    ver = img_version.versions(out)
    ref = re.compile(r'(?<![\w/.-])((?:%s)/[A-Za-z0-9_.-]+\.(?:png|jpe?g|gif|webp))(\?v=([0-9a-f]+))?'
                     % '|'.join(re.escape(d) for d in img_version.DIRS))
    probs, seen = [], 0
    for p in pages:
        for m in ref.finditer(p.read_text(encoding='utf-8', errors='replace')):
            seen += 1
            want = ver.get(m[1])
            if want and m[3] != want:
                probs.append('%s：%s 的版本是 %s，應該是 %s' % (p.name, m[1], m[3] or '（沒有）', want))
    if ver and not seen:
        probs.append('沒有任何頁面引用 ' + '、'.join(img_version.DIRS))
    return probs, seen


# 同一段大的內嵌樣式不要每頁各帶一份：做成共用檔，瀏覽器載一次就能重複用。
SHARED_STYLE_LIMIT = 20 * 1024
SHARED_STYLE_PAGES = 3
# 暫時允許的重複樣式（用樣式開頭辨認），每一項都要寫原因。目前沒有。
SHARED_STYLE_ALLOW = {}
_STYLE = re.compile(r'<style[^>]*>([\s\S]*?)</style>')


def shared_style_problems(pages):
    seen = {}
    for p in pages:
        for m in _STYLE.finditer(p.read_text(encoding='utf-8', errors='replace')):
            b = m.group(1)
            if len(b.encode('utf-8')) >= SHARED_STYLE_LIMIT:
                seen.setdefault(b, set()).add(p.name)
    out = []
    for b, names in seen.items():
        if len(names) >= SHARED_STYLE_PAGES and not any(b.lstrip().startswith(k) for k in SHARED_STYLE_ALLOW):
            out.append('%d KB 的同一段樣式內嵌在 %d 頁（例如 %s），開頭：%s' % (len(b.encode('utf-8')) // 1024, len(names), '、'.join(sorted(names)[:3]), b.strip()[:40]))
    return out


def timeline_css_problems(out, pages):
    """時間軸頁要連到共用的 rn-timeline.css，?v= 要等於檔案內容的 hash，頁面裡不能再內嵌那段樣式。"""
    import timeline_css
    f = out / timeline_css.CSS_NAME
    if not f.is_file():
        return ['組裝輸出沒有 ' + timeline_css.CSS_NAME]
    want = timeline_css.version(f.read_text(encoding='utf-8'))
    probs, linked = [], 0
    for p in pages:
        t = p.read_text(encoding='utf-8', errors='replace')
        if timeline_css.MARKER in t:
            probs.append(p.name + '：還內嵌著時間軸樣式')
        for v in re.findall(r'rn-timeline\.css\?v=([0-9a-f]+)', t):
            linked += 1
            if v != want:
                probs.append('%s：rn-timeline.css?v=%s，檔案內容的版本是 %s' % (p.name, v, want))
    if not linked:
        probs.append('沒有任何頁面連到 ' + timeline_css.CSS_NAME)
    return probs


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
    """BiS 三頁（現行版 bis-check.html、v2 試用版 bis-compare.html／bis-set.html）要各載入一次自己用的程式和樣式。

    版本號由 asset_version.py 換成內容 hash（三個檔都在 ASSETS 裡），「內容改了、?v= 沒跟著變」
    由 asset_version.problems 擋；這裡只確認頁面真的有載入、而且沒有重複載入。
    檔案裡的 VERSION 常數照舊保留（parity 測試和頁面自己會用），但不再拿來當網址的版本號。
    """
    # bis-check.html forwards old addresses to 配裝比較 (or a share link to 分享的配裝), query and hash as they were; the old
    # page is bis-check-legacy.html for two weeks, kept out of search.
    probs = []
    fwd = out / 'bis-check.html'
    if fwd.is_file():
        f = fwd.read_text(encoding='utf8')
        if 'location.replace(' not in f or 'bis-compare.html' not in f or 'bis-set.html' not in f or 'id="catalog"' in f:
            probs.append('bis-check.html 要是轉址頁（location.replace 到 bis-compare.html／bis-set.html，參數和 # 照帶），不能再是舊頁')
    page = out / 'bis-check-legacy.html'
    if not page.is_file():
        return probs + ['組裝輸出沒有 bis-check-legacy.html（舊版配裝健檢，保留兩週）']
    text = page.read_text(encoding='utf8')
    if '<meta name="robots" content="noindex">' not in text:
        probs.append('bis-check-legacy.html 要有 noindex')
    # 現行版和 v2 試用版兩頁：每頁要各載入一次（帶 ?v=）自己需要的程式和樣式；?v= 等不等於內容 hash 由 asset_version.problems 擋。
    for pname, names in (('bis-check-legacy.html', ('bis-core.js', 'bis-ui.js', 'bis-ui.css')),
                         ('bis-compare.html', ('bis-core.js', 'bis-ui.js', 'bis-ui.css', 'bis-shot-engine.js', 'bis-compare-photo.js', 'bis-compare.js', 'bis-builds.js', 'bis-own.js', 'rn-shelf.js', 'rn-shelf.css', 'bis-near-card.js')),
                         ('bis-quick.html', ('bis-core.js', 'bis-ui.js', 'bis-ui.css', 'bis-shot-engine.js', 'bis-compare-photo.js', 'bis-compare.js', 'bis-near-card.js', 'bis-quick.js')),
                         ('bis-set.html', ('bis-core.js', 'bis-ui.js', 'bis-ui.css', 'bis-compare.js', 'bis-set.js', 'bis-builds.js')),
                         ('bis-sources.html', ('bis-core.js', 'bis-ui.js', 'bis-ui.css', 'bis-compare.js', 'bis-sources.js', 'bis-own.js'))):
        f = out / pname
        if not f.is_file():
            probs.append('組裝輸出沒有 ' + pname)
            continue
        t = text if pname == 'bis-check-legacy.html' else f.read_text(encoding='utf8')
        for name in names:
            if not (out / name).is_file():
                probs.append('組裝輸出沒有 ' + name)
            pat = (r'<link rel="stylesheet" href="' if name.endswith('.css') else r'<script src="') + re.escape(name) + r'\?v=[0-9A-Za-z]+"' + ('>' if name.endswith('.css') else '></script>')
            n = len(re.findall(pat, t))
            if n != 1:
                probs.append('%s 載入 %s %d 次（要剛好 1 次，而且帶 ?v=）' % (pname, name, n))
        if pname in ('bis-compare.html', 'bis-quick.html'):
            # 導覽列 BiS 配裝選單：第一項是 BiS 推薦（bis-sources.html），點 BiS 配裝本身也到那頁（使用者 2026-12-25）；手機選單有我該換什麼。
            menu = re.search(r'<div class="gn-mm gn-mm-bis".*?</div></div>', t, re.S)
            first = re.search(r'<a class="gn-bis-a" href="([^"]+)"( aria-current="page")?><b>([^<]+)</b>', menu.group(0)) if menu else None
            if not first or first.group(1) != 'bis-sources.html' or first.group(3) != 'BiS 推薦' or first.group(2):
                probs.append(pname + '：導覽列 BiS 配裝選單第一項要是「BiS 推薦」（bis-sources.html）')
            if 'data-href="bis-sources.html"' not in t:
                probs.append(pname + '：點導覽列「BiS 配裝」本身要到 BiS 推薦')
            if not re.search(r'<a class="gn-dteam[^"]*" href="bis-quick.html"[^>]*><i class="ic ic-shield"></i><b>我該換什麼</b>', t):
                probs.append(pname + '：手機選單要有「我該換什麼」')
            # 我該換什麼只在頁尾有一個帶裝備過去的「逐格比較這兩套」（#bqGo）；只負責換頁的連結交給上面那排（站主 2026-12-24）。
            if pname == 'bis-quick.html' and ('<div id="bqGo"></div>' not in t or 'id="cmpLink"' in t):
                probs.append(pname + '：到逐格比較只放頁尾（#bqGo），頁首不要再有一個')
            if 'id="quickLink"' in t:
                probs.append(pname + '：頁首不要再有只換頁的「我該換什麼」連結（上面那排已經有）')
        if pname in ('bis-quick.html', 'bis-compare.html', 'bis-sources.html'):
            # 三頁最上面同一排：BiS 推薦｜我該換什麼｜逐格比較，名稱和順序跟導覽列 BiS 配裝選單一樣（gnav.BIS_PAGES），標出目前這頁。
            row = re.search(r'<nav class="bis-pages"[^>]*>(.*?)</nav>', t, re.S)
            links = re.findall(r'<a href="([^"]+)" data-page="\1"( aria-current="page")?><span class="bp-n">([^<]+)</span>', row.group(1)) if row else []
            menu = re.findall(r'<a class="gn-bis-a" href="([^"]+)"[^>]*><b>([^<]+)</b>', t)
            if not links or [(h, n) for h, _, n in links] != menu or [h for h, c, _ in links if c] != [pname]:
                probs.append(pname + '：最上面要有「BiS 推薦｜我該換什麼｜逐格比較」那排，和導覽列選單同名同順序，只標目前這頁')
            if '<!--BIS-PAGES-->' in t:
                probs.append(pname + '：<!--BIS-PAGES--> 沒換成那排')
        if pname != 'bis-check-legacy.html':
            # 資料放在共用檔 bis-data.<內容雜湊>.json，頁面由 bis-data-load.js（?v= 是內容 hash）讀；檔名的雜湊要對得上內容，才不會讀到舊快取。
            loader = re.findall(r'<script src="bis-data-load\.js\?v=[0-9A-Za-z]+" data-src="([^"]+)"></script>', t)
            if len(loader) != 1:
                probs.append('%s 要剛好載入一次 bis-data-load.js（帶 ?v= 和 data-src）讀資料檔' % pname)
                continue
            name = loader[0]
            data = out / name
            m = re.fullmatch(r'bis-data\.([0-9a-f]{12})\.json', name)
            if not m or not data.is_file():
                probs.append('%s 的資料檔 %s 不存在' % (pname, name))
                continue
            raw = data.read_bytes()
            if hashlib.sha256(raw).hexdigest()[:12] != m.group(1):
                probs.append('%s 的檔名雜湊和內容不一致' % name)
                continue
            blocks = json.loads(raw).get('blocks', {})
            if not blocks.get('catalog') or 'meldData' not in blocks or 'rnIconIds' not in blocks:
                probs.append('%s 沒有帶到 bis-check.html 的資料區塊' % name)
            # 還原（bis-data-load.js 的做法：jobs 編號換回清單）後，要和 bis-check.html 的區塊一模一樣，只差拿掉的 ja。
            elif not data_matches_check(out, json.loads(raw)):
                probs.append('%s 還原後和 bis-check.html 的資料區塊不一致' % name)
            if 'id="catalog"' in t:
                probs.append('%s 還內嵌著資料區塊（應該只讀共用資料檔）' % pname)
    return probs


def data_matches_check(out, file):
    src = (out / 'bis-check-legacy.html').read_text(encoding='utf8')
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


def bis_data_retention_problems():
    """發布時 bis-data.<hash>.json 要留「這一版＋上一版」，更舊的才刪；絕不能一次把舊檔全刪光。

    在暫存資料夾假造幾種 main 的狀態，直接呼叫 build_site.prune_bis_data 驗；
    另外確認 assemble.py 自己不刪舊資料檔（刪檔只由 build_site 依上面的規則做）。
    """
    import build_site
    probs = []
    src = (SRC / 'assemble.py').read_text(encoding='utf8')
    if re.search(r"glob\(['\"]bis-data\.\*\.json['\"]\)[^\n]*unlink", src):
        probs.append('assemble.py 會刪掉全部 bis-data.*.json（舊頁讀不到資料）；刪舊檔交給 build_site.prune_bis_data')
    h = lambda c: 'bis-data.%s.json' % (c * 12)
    page = lambda name: '<script src="bis-data-load.js?v=abc" data-src="%s"></script>' % name

    def case(label, files, cur, prev, want):
        d = Path(tempfile.mkdtemp(prefix='rn-bisdata-'))
        try:
            for n in files:
                (d / n).write_text('{}', encoding='utf8')
            for pg in ('bis-compare.html', 'bis-set.html'):
                (d / pg).write_text(page(cur), encoding='utf8')
            build_site.prune_bis_data(d, prev)
            left = sorted(f.name for f in d.glob('bis-data.*.json'))
            if left != sorted(want):
                probs.append('bis-data 保留（%s）：剩下 %s，應該是 %s' % (label, '、'.join(left) or '無', '、'.join(sorted(want))))
        except SystemExit as e:
            probs.append('bis-data 保留（%s）中止：%s' % (label, e))
        finally:
            shutil.rmtree(d, ignore_errors=True)

    case('第一次上線，沒有舊檔', [h('a')], h('a'), None, [h('a')])
    case('有上一版和兩個更舊的', [h('a'), h('b'), h('c'), h('d')], h('a'), h('b'), [h('a'), h('b')])
    case('資料沒變（上一版就是這一版）', [h('a'), h('c')], h('a'), h('a'), [h('a')])
    case('上一版已經不在（之前手動刪過）', [h('a'), h('c')], h('a'), h('b'), [h('a')])
    return probs


def wording_problems(out, pages):
    """用詞統一（首次造訪走查 C-5、S-1、S-2）：names.json 的 terms 是同一個東西該用的叫法和不該再出現的別名，
    copy_pages 是共用說明句一定要出現的頁面。組裝後的頁面逐頁檢查，各頁各寫一套時就會擋下來。"""
    names = json.loads((SRC / 'names.json').read_text(encoding='utf-8'))
    texts = {p.name: p.read_text(encoding='utf-8', errors='replace') for p in pages}
    bad = []
    for term in names.get('terms', []):
        for alias in term['avoid']:
            hit = [n for n, t in texts.items() if alias in t]
            if hit:
                bad.append('用詞：「%s」應該叫「%s」（%s），還出現在 %s' % (alias, term['use'], term['where'], '、'.join(hit[:8])))
        for n in term.get('title_in', []):
            t = texts.get(n, '')
            for tag in ('title', 'h1'):
                m = re.search(r'<%s\b[^>]*>(.*?)</%s>' % (tag, tag), t, re.S)
                if not m or term['use'] not in re.sub(r'<[^>]+>', '', m[1]):
                    bad.append('用詞：%s 的 <%s> 要有「%s」' % (n, tag, term['use']))
    for key, need in names.get('copy_pages', {}).items():
        line = names['copy'][key]
        miss = [n for n in need if line not in texts.get(n, '')]
        if miss:
            bad.append('共用說明句 %s 沒有出現在 %s' % (key, '、'.join(miss)))
    return bad


def touch_problems(out):
    """手機 375 的觸控大小和版面小瑕疵（tools/touch_targets.mjs）。沒有瀏覽器時回傳 None（略過）。"""
    try:
        r = subprocess.run(['node', str(SRC / 'tools' / 'touch_targets.mjs'), str(out)], cwd=SRC, capture_output=True, text=True,
                           encoding='utf-8', errors='replace', timeout=TEST_TIMEOUT)
    except subprocess.TimeoutExpired:
        return ['觸控大小檢查超過 %d 秒' % TEST_TIMEOUT]
    if r.returncode == 3:
        return None
    lines = (r.stdout + r.stderr).strip().splitlines()
    return [] if r.returncode == 0 else [l[5:] if l.startswith('FAIL ') else l for l in lines] or ['觸控大小檢查結束碼 %s' % r.returncode]


def bis_pages_problems(out):
    """BiS 三頁最上面那排在三頁同位置、同大小、同顏色（tools/bis_pages_look.mjs）。沒有瀏覽器時回傳 None（略過）。"""
    try:
        r = subprocess.run(['node', str(SRC / 'tools' / 'bis_pages_look.mjs'), str(out)], cwd=SRC, capture_output=True, text=True,
                           encoding='utf-8', errors='replace', timeout=TEST_TIMEOUT)
    except subprocess.TimeoutExpired:
        return ['BiS 三頁那排的檢查超過 %d 秒' % TEST_TIMEOUT]
    if r.returncode == 3:
        return None
    lines = (r.stdout + r.stderr).strip().splitlines()
    return [] if r.returncode == 0 else [l[5:] if l.startswith('FAIL ') else l for l in lines] or ['BiS 三頁那排的檢查結束碼 %s' % r.returncode]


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
        import sched_css, topbar_css, theme_css
        dup = (shared_style_problems(pages) + timeline_css_problems(out, pages) + sched_css.problems(out, pages)
               + topbar_css.problems(out, pages) + theme_css.problems(out, pages))
        for d in dup:
            print('  FAIL  ' + d)
        if not dup:
            print('  PASS  沒有重複內嵌的大段樣式；時間軸頁連 rn-timeline.css、固定團系列連 rn-sched.css／rn-pool.css、全站頂欄連 rn-topbar.css、佈景主題連 rn-theme.css／rn-theme-button.css，版本號都和內容一致')
        core_bad = bis_core_problems(out)
        for p in core_bad:
            print('  FAIL  ' + p)
        if not core_bad and (out / 'bis-core.js').is_file():
            print('  PASS  BiS 三頁（舊版 bis-check-legacy、bis-compare、bis-set）各載入一次自己的程式和樣式，新版兩頁帶到資料區塊；bis-check.html 是轉址頁')
        keep_bad = bis_data_retention_problems()
        for p in keep_bad:
            print('  FAIL  ' + p)
        if not keep_bad:
            print('  PASS  發布時 bis-data 資料檔留「這一版＋上一版」，更舊的才刪（4 種情況），assemble.py 不自己刪')
        noimg = missing_image_problems(out, pages)
        if noimg:
            print('  FAIL  頁面引用的圖檔不存在：' + '、'.join(noimg[:20]) + ('…等 %d 個' % len(noimg) if len(noimg) > 20 else ''))
        else:
            print('  PASS  頁面引用的 img/ 圖檔都在')
        import asset_version
        badasset, nasset = asset_version.problems(out, pages)
        for b in badasset[:20]:
            print('  FAIL  ' + b)
        if not badasset:
            print('  PASS  %s 的 %d 處引用，版本號都等於內容 hash' % ('、'.join(asset_version.ASSETS), nasset))
        badver, nver = image_version_problems(out, pages)
        for b in badver[:20]:
            print('  FAIL  ' + b)
        if not badver:
            print('  PASS  截圖和圖示的 %d 處網址都帶內容 hash 版本號' % nver)
        words = wording_problems(out, pages)
        for w in words:
            print('  FAIL  ' + w)
        if not words:
            print('  PASS  用詞統一（names.json terms）：沒有舊叫法；共用說明句出現在該出現的頁面')
        touch = touch_problems(out)
        if touch is None:
            if os.environ.get('CI'):
                touch = []
                print('  略過  觸控大小檢查：CI 上找不到 Chrome／Edge（可設 CHROME_PATH）。本機照常跑。')
            else:
                touch = ['觸控大小檢查找不到 Chrome／Edge（可設 CHROME_PATH）']
        for t in touch[:30]:
            print('  FAIL  ' + t)
        if not touch:
            print('  PASS  觸控大小與版面、帳號選單不透明與文字對比（tools/touch_targets.mjs）')
        rows = bis_pages_problems(out)
        if rows is None:
            rows = [] if os.environ.get('CI') else ['BiS 三頁那排的檢查找不到 Chrome／Edge（可設 CHROME_PATH）']
            if not rows:
                print('  略過  BiS 三頁那排的檢查：CI 上找不到 Chrome／Edge。')
        for t in rows[:30]:
            print('  FAIL  ' + t)
        if not rows:
            print('  PASS  BiS 三頁最上面那排同位置、同大小、同顏色（tools/bis_pages_look.mjs）')
        return not rows and not missing and not unbranded and not big and not noimg and not dup and not badver and not badasset and not core_bad and not keep_bad and not words and not touch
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

    tests, stale, skipped = collect()
    print('== D1 資料表')
    schema_ok = run_d1_schema()
    print('== Node 測試（%d 項）' % len(tests))
    failed = run_tests(tests)
    print('== 排除（%d 項）' % (len(EXCLUDED) + len(skipped)))
    for t, why in {**EXCLUDED, **skipped}.items():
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
