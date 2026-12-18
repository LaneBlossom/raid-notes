"""共用程式檔的版本號：組裝最後一步把頁面裡引用的 ?v= 換成檔案內容的 hash（做法同 sched_css.py、img_version.py）。

以前 rn-usage.js、rn-feedback.js 的版本號是手寫的數字（rn_ui.py 和幾個來源頁裡的 ?v=5、?v=4），
內容改了忘記升，使用者就可能一直讀到舊快取。現在版本號一律從輸出資料夾裡那份檔案算出來，
內容一變網址就跟著變；來源裡手寫的數字只是佔位，會被換掉。
check.py 用 problems() 檢查每一處引用都等於內容 hash。
要把其他檔也納入，加進 ASSETS 即可。
"""
import hashlib, re
from pathlib import Path

ASSETS = ('rn-usage.js', 'rn-feedback.js')


def version(data):
    """檔案內容的 sha256 前 8 碼（不含換行字元差異）。"""
    return hashlib.sha256(data.replace(b'\r', b'')).hexdigest()[:8]


def _ref(name):
    # 網址裡的檔名（前面不能接著別的檔名字元），可帶也可不帶 ?v=；後面接引號、反斜線（JS 字串裡）或空白
    return re.compile(r'(?<![\w./-])' + re.escape(name) + r'(?:\?v=([0-9A-Za-z]+))?(?=["\'\\\s>])')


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
