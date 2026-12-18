"""佈景主題的樣式：組裝最後一步把各頁內嵌的主題樣式換成共用檔（做法同 topbar_css.py）。

  rn-theme.css         theme_head.html 的 <style>（頂欄的時間標籤、外觀與時間設定選單），45 頁
  rn-theme-button.css  theme_body.html 的 <style>（外觀按鈕），44 頁
兩段在頁面裡的位置不同（一段在前面、一段在頁尾），中間夾著頁面自己的樣式，所以分成兩個檔，
各自原地換成 <link>，CSS 的先後順序完全不變。合成一個檔不管放哪個位置，都會讓頁面自己的按鈕或開關樣式改變。
固定團系列幾頁的時間標籤那段後面還接著自己的樣式：只把開頭和 theme_head.html 一樣的部分換成 <link>，
後面多的留在原地的 <style>。每段內容必須跟來源一字不差，對不上就組裝失敗。版本號是檔案內容的 hash。
"""
import hashlib, re
from pathlib import Path

# (共用檔名, 來源檔)
SHEETS = (
    ('rn-theme.css', 'theme_head.html'),
    ('rn-theme-button.css', 'theme_body.html'),
)
_STYLE = re.compile(r'<style>([\s\S]*?)</style>')


def version(css):
    return hashlib.sha256(css.replace('\r', '').encode('utf-8')).hexdigest()[:8]


def source_css(source, f):
    styles = _STYLE.findall((Path(source) / f).read_text(encoding='utf-8-sig'))
    assert len(styles) == 1, f + '：要剛好一段 <style>'
    return styles[0]


def install(source, output):
    out = Path(output)
    counts = {}
    for name, f in SHEETS:
        css = source_css(source, f)
        link = '<link rel="stylesheet" href="%s?v=%s">' % (name, version(css))
        (out / name).write_text(css.replace('\r', ''), encoding='utf-8', newline='\n')
        head = '<style>' + css
        n_pages = 0
        for page in sorted(out.glob('*.html')):
            t = page.read_text(encoding='utf-8')
            if head not in t:
                continue
            assert t.count(head) == 1, page.name + '：' + f + ' 的樣式出現不只一次'
            n = t.replace(head + '</style>', link, 1) if head + '</style>' in t else t.replace(head, link + '<style>', 1)
            page.write_text(n, encoding='utf-8', newline='\n')
            n_pages += 1
        assert n_pages, '沒有任何頁面連到 ' + name
        counts[name] = n_pages
    return counts


def problems(out, pages):
    """給 tools/check.py：連到的主題共用檔版本要對，頁面裡不能再內嵌那兩段主題樣式。"""
    out = Path(out)
    probs = []
    for name, f in SHEETS:
        p = out / name
        if not p.is_file():
            probs.append('組裝輸出沒有 ' + name)
            continue
        css = p.read_text(encoding='utf-8')
        v, body, linked = version(css), css.strip('\n'), 0
        for page in pages:
            t = page.read_text(encoding='utf-8', errors='replace')
            for r in re.findall(re.escape(name) + r'\?v=([0-9a-f]+)', t):
                linked += 1
                if r != v:
                    probs.append('%s：%s?v=%s，檔案內容的版本是 %s' % (page.name, name, r, v))
            if any(body in m.group(1).replace('\r', '') for m in _STYLE.finditer(t)):
                probs.append('%s：還內嵌 %s 的樣式，改連 %s' % (page.name, f, name))
        if not linked:
            probs.append('沒有任何頁面連到 ' + name)
    return probs
