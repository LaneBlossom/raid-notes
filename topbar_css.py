"""全站頂欄的樣式：組裝最後一步把各頁內嵌的頂欄樣式換成共用檔 rn-topbar.css（做法同 sched_css.py）。

頂欄由這幾段組成，原本每頁各內嵌一次：
  logo   assemble.py 的 _LOGO（全站 logo 圖）
  nav    nav_shared.css（跟首頁一致的頂欄外觀）
  gnav   gnav.py 的 CSS（選單列、大選單、手機選單）
  chip   userchip.py 的 CSS（線條圖示 .ic 與使用者按鈕）
  mine   mynotes.py 的 CSS（「我的筆記」選單項與對話框）
共用檔依上面的順序接起來，放在 <head> 裡原本 logo 那段的位置；其餘幾段從頁面拿掉。
每段的內容必須跟來源一字不差，任何一頁對不上就組裝失敗（不會悄悄留一份舊的）。
版本號是檔案內容的 hash，內容一變網址就跟著變，不用手動改 ?v=。
佈景主題的時間標籤（theme_head.html）和外觀按鈕（theme_body.html）不在這裡。
"""
import hashlib, re
from pathlib import Path

CSS_NAME = 'rn-topbar.css'
# (名稱, 那段 <style> 內容的開頭)。順序就是共用檔裡的順序。
PARTS = (
    ('logo', '.gn-logo i,.logo>i{width:48px'),
    ('nav', '/* Match the homepage navigation'),
    ('gnav', '/* ===== 全站選單列 gn- ===== */'),
    ('chip', '.ic{display:inline-block;width:1.15em'),
    ('mine', '[data-cat="mine"]{--c:#a855f7}'),
)
_STYLE = re.compile(r'<style>([\s\S]*?)</style>')


def version(css):
    return hashlib.sha256(css.replace('\r', '').encode('utf-8')).hexdigest()[:8]


def sources(source, logo):
    """每段的標準內容，直接從產生它的程式拿（logo 由 assemble.py 傳進來），不從組好的頁面猜。"""
    import importlib, sys
    for p in (Path(source), Path(source) / 'sched'):
        if str(p) not in sys.path:
            sys.path.insert(0, str(p))
    gnav, userchip, mynotes = (importlib.import_module(m) for m in ('gnav', 'userchip', 'mynotes'))
    inner = lambda s: _STYLE.fullmatch(s.strip())[1]
    got = {
        'logo': inner(logo),
        'nav': (Path(source) / 'nav_shared.css').read_text(encoding='utf-8'),
        'gnav': inner(gnav.CSS),
        'chip': inner(userchip.CSS),
        'mine': inner(mynotes.CSS),
    }
    for name, marker in PARTS:
        assert got[name].lstrip().startswith(marker), name + '：來源的開頭不是 ' + marker
    return got


def blocks(text, marker):
    return [m for m in _STYLE.finditer(text) if m.group(1).lstrip().startswith(marker)]


def install(source, output, logo):
    out = Path(output)
    want = sources(source, logo)
    css = '\n'.join('/* ---- %s ---- */\n%s' % (n, want[n].replace('\r', '').strip('\n')) for n, _ in PARTS) + '\n'
    link = '<link rel="stylesheet" href="%s?v=%s">' % (CSS_NAME, version(css))
    (out / CSS_NAME).write_text(css, encoding='utf-8', newline='\n')
    linked = 0
    for page in sorted(out.glob('*.html')):
        t = page.read_text(encoding='utf-8')
        n = t
        found = {}
        for name, marker in PARTS:
            same = [m for m in blocks(n, marker) if m.group(1).replace('\r', '') == want[name].replace('\r', '')]
            found[name] = len(same)
        if not any(found.values()):
            continue
        assert found['logo'] == 1 and found['nav'] == 1, page.name + '：頂欄的 logo／外觀樣式不是剛好各一段'
        first = blocks(n, PARTS[0][1])[0]
        n = n[:first.start()] + link + n[first.end():]
        for name, marker in PARTS[1:]:
            for m in reversed([m for m in blocks(n, marker) if m.group(1).replace('\r', '') == want[name].replace('\r', '')]):
                n = n[:m.start()] + n[m.end():]
        for name, marker in PARTS:
            assert not [m for m in blocks(n, marker) if m.group(1).replace('\r', '') == want[name].replace('\r', '')], page.name + '：' + name + ' 還內嵌著'
        if n != t:
            page.write_text(n, encoding='utf-8', newline='\n')
            linked += 1
    assert linked, '沒有任何頁面連到 ' + CSS_NAME
    return linked


def problems(out, pages):
    """給 tools/check.py：每頁都連到正確版本的 rn-topbar.css，沒有頁面還內嵌頂欄樣式。"""
    out = Path(out)
    f = out / CSS_NAME
    if not f.is_file():
        return ['組裝輸出沒有 ' + CSS_NAME]
    css = f.read_text(encoding='utf-8')
    v = version(css)
    probs = []
    for p in pages:
        t = p.read_text(encoding='utf-8', errors='replace')
        refs = re.findall(re.escape(CSS_NAME) + r'\?v=([0-9a-f]+)', t)
        if not refs:
            probs.append(p.name + '：沒有連到 ' + CSS_NAME)
        for r in refs:
            if r != v:
                probs.append('%s：%s?v=%s，檔案內容的版本是 %s' % (p.name, CSS_NAME, r, v))
        parts = [x for x in css.split('/* ---- ') if x.strip()]
        for x in parts:
            name, body = x.split(' ---- */\n', 1)
            body = body.strip('\n')
            if any(body in m.group(1).replace('\r', '') for m in _STYLE.finditer(t)):
                probs.append('%s：還內嵌頂欄的 %s 樣式，改連 %s' % (p.name, name, CSS_NAME))
    return probs
