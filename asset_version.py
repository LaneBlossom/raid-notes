"""共用程式檔的版本號：組裝最後一步把頁面裡引用的 ?v= 換成檔案內容的 hash（做法同 sched_css.py、img_version.py）。

以前這些檔的版本號是手寫的數字（rn_ui.py、notebook.py 和幾個來源頁裡的 ?v=…），
內容改了忘記升，使用者就可能一直讀到舊快取。現在版本號一律從輸出資料夾裡那份檔案算出來，
內容一變網址就跟著變；來源裡手寫的數字只是佔位，會被換掉。
check.py 用 problems() 檢查每一處引用都等於內容 hash。
要把其他檔也納入，加進 ASSETS 即可。
"""
import hashlib, re
from pathlib import Path

ASSETS = ('rn-usage.js', 'rn-feedback.js',
          'rn_ui.css', 'rn-note-share.js', 'rn-note-share.css',
          'rn-backup.js', 'rn-backup.css', 'rn-backup-pages.js', 'rn-notebook.js',
          'rn-guides.css', 'rn-first-visit.js',
          # 「請把同步碼存好」卡片（me.html、揪團頁共用）
          'rn-synccode.js',
          # 絕亞攻略頁 ST 一圖流的減傷圖示與打本用小卡
          'rn-card-mit.js', 'rn-card-mit.css',
          # 全站職業與分組名稱（names.json 產生），rn_ui.install 插進每一頁的 <head>
          'rn-names.js',
          # theme_css.py 產生、自己也算 hash；放進來是讓 check.py 連「引用忘了帶 ?v=」也擋（install 重算的值相同，不會改動）
          'rn-theme.css', 'rn-theme-button.css',
          # BiS 現行版（bis-check.html）載入的程式和樣式。bis-core.js、bis-ui.js 檔案裡的 VERSION 常數照舊，
          # 但網址的 ?v= 改用內容 hash；來源頁裡手寫的 ?v=4、?v=2、?v=1 只是佔位。
          'bis-core.js', 'bis-ui.js', 'bis-ui.css', 'bis-icon-match.js',
          # BiS v2 試用版（bis-compare.html、bis-set.html）的程式；檔案裡的 VERSION 一樣不再當網址版本號。
          'bis-compare.js', 'bis-set.js', 'bis-sources.js', 'bis-shot-engine.js', 'bis-compare-photo.js',
          # 下一步小卡（配裝比較和換裝建議共用）與換裝建議頁
          'bis-near-card.js', 'bis-quick.js',
          # 我的配裝：資料層（本機清單、暫存、舊「我的裝備」搬遷）和共用側欄元件
          'bis-builds.js', 'bis-own.js', 'bis-sync.js', 'rn-shelf.js', 'rn-shelf.css',
          # v2 兩頁讀共用資料檔 bis-data.<hash>.json 的載入器（資料檔本身的檔名就是內容 hash，不在這裡）
          'bis-data-load.js')
# 不在這裡的：rn-timeline.css、rn-sched.css、rn-pool.css、rn-topbar.css 由各自的模組用內容 hash 產生版本號；
# 管理後台（admin-stats.html 的 rn-stats-admin.js、rn-stats-trend.css、rn-admin-theme.css）照舊手動，不由這裡改。


def version(data):
    """檔案內容的 sha256 前 8 碼（不含換行字元差異）。"""
    return hashlib.sha256(data.replace(b'\r', b'')).hexdigest()[:8]


def _ref(name):
    # 屬性或字串裡的網址：前面緊接引號，可帶也可不帶 ?v=，後面接引號或反斜線（JS 字串裡的 \"）。
    # 註解、說明文字裡提到檔名（前面不是引號）不會被改。
    return re.compile(r'(?<=["\'])' + re.escape(name) + r'(?:\?v=([0-9A-Za-z]+))?(?=["\'\\])')


def versions(output):
    out = Path(output)
    return {n: version((out / n).read_bytes()) for n in ASSETS}


def install(output):
    out = Path(output)
    ver = versions(out)
    seen = dict.fromkeys(ASSETS, 0)
    for page in sorted(out.glob('*.html')):
        s = page.read_bytes().decode('utf-8')   # 保留原本的換行字元
        t = s
        for n in ASSETS:
            t, k = _ref(n).subn(n + '?v=' + ver[n], t)
            seen[n] += k
        if t != s:
            page.write_bytes(t.encode('utf-8'))
    missing = [n for n, k in seen.items() if not k]
    assert not missing, '沒有任何頁面引用 ' + '、'.join(missing) + '（ASSETS 清單過期？）'
    return seen


def problems(out, pages):
    """回傳（問題清單, 檢查的引用數）。引用沒帶 ?v= 或不等於內容 hash 都算問題。"""
    out = Path(out)
    probs, seen = [], 0
    for n in ASSETS:
        f = out / n
        if not f.is_file():
            probs.append('輸出裡沒有 ' + n)
            continue
        want = version(f.read_bytes())
        for p in pages:
            for m in _ref(n).finditer(p.read_text(encoding='utf-8', errors='replace')):
                seen += 1
                if m[1] != want:
                    probs.append('%s：%s 的版本是 %s，應該是 %s（內容改了，版本號要跟著變）' % (p.name, n, m[1] or '（沒有）', want))
    return probs, seen
