"""時間軸筆記的儲存層（多份筆記批次 2）。

組裝最後一步之前呼叫 install(R)：
- 時間軸頁：筆記內容鍵（custom、img、setup、tpl、role）的字面字串，改成執行時的 RN_NK；
  頁面偏好（view、span、mode…）照舊用頁面前綴。沒有 ?n= 時 RN_NK＝頁面前綴，讀寫的鍵和以前一模一樣。
- 有用到筆記清單或刪除的頁：載入 rn-notebook.js。
"""
import json, re, shutil
from pathlib import Path
from mynotes import PAGES

INFO = {p['k']: {'c': p['c'], 'n': p['n']} for p in PAGES}

PARTS = ('custom', 'img', 'setup', 'tpl', 'role')
SKIP = {'m8s-tour.html', 'necronx.html'}   # 範例頁不存使用者筆記；necronx.html 已換成轉址頁
VER = '1'   # 只是佔位：組裝最後由 asset_version.py 換成 rn-notebook.js 的內容 hash


def tag(pk=None):
    t = '<script src="rn-notebook.js?v=' + VER + '"></script>'
    if not pk:
        return t
    info = INFO.get(pk) or {'c': pk.rstrip('-').upper(), 'n': ''}
    return t + '<script>RNNote.boot(' + json.dumps(pk) + ',' + json.dumps(info, ensure_ascii=False) + ')</script>'


def note_page(html, name):
    """回傳 (改好的頁面, 頁面前綴)；不是時間軸筆記頁就回傳 (原頁, None)。"""
    m = re.search(r'const IMGK="([a-z0-9]{2,40}-)img";', html)
    if not m or name in SKIP:
        return html, None
    pk = m.group(1)
    out = html
    for part in PARTS:
        lit = '"' + pk + part + '"'
        n = out.count(lit)
        assert n >= 1 or part not in ('custom', 'img'), (name, lit)
        out = out.replace(lit, '(window.RN_NK||"' + pk + '")+"' + part + '"')
    # 防漏：頁面裡不能再有寫死的筆記內容鍵（漏掉一個，多份筆記就會讀到第一份）
    left = re.findall(r'"' + re.escape(pk) + r'(?:' + '|'.join(PARTS) + r'|mt|import-undo)"', out)
    assert not left, (name, left)
    return out, pk


def install(R):
    R = Path(R)
    shutil.copy2(Path(__file__).with_name('rn-notebook.js'), R / 'rn-notebook.js')
    pages = 0
    for f in sorted(R.glob('*.html')):
        s = f.read_text(encoding='utf8')
        out, pk = note_page(s, f.name)
        uses = pk or 'function notebook(){' in s or 'rn-note-share.js' in s
        if not uses or 'src="rn-notebook.js' in out:
            continue
        i = out.find('</title>')
        i = i + len('</title>') if i >= 0 else out.find('<head>') + len('<head>')
        assert i > 0, f.name
        out = out[:i] + tag(pk) + out[i:]
        f.write_text(out, encoding='utf8')
        pages += pk is not None
    assert pages >= 25, pages
    return pages
