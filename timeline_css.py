"""時間軸頁共用樣式：組裝最後一步把各頁內嵌的同一段樣式換成共用檔 rn-timeline.css。

來源是 m8s.html 的第一段 <style>（時間軸頁的共同模板）。每頁的那段樣式＝共用內容＋（有些頁）最後補的幾行；
共用內容換成 <link>，補的幾行留在原地的 <style>，所以 CSS 的先後順序不變。
版本號是檔案內容的 hash（不含換行字元差異），內容變了網址就跟著變，不用手動改 ?v=。
"""
import hashlib, re
from pathlib import Path

CSS_NAME = 'rn-timeline.css'
MARKER = '/* Layout: vertical timeline rail'
OLD_SHARE_LINK = '<link rel="stylesheet" href="rn-share-timeline.css?v=1">'


def base_css(source):
    sheet = (Path(source) / 'm8s.html').read_text(encoding='utf-8-sig').replace('\r', '')
    css = re.search(r'<style>([\s\S]*?)</style>', sheet)[1]
    assert css.lstrip().startswith(MARKER), 'm8s.html 的第一段 <style> 不是時間軸樣式'
    return css


def version(css):
    return hashlib.sha256(css.replace('\r', '').encode('utf-8')).hexdigest()[:8]


def install(source, output):
    out = Path(output)
    css = base_css(source)
    link = '<link rel="stylesheet" href="%s?v=%s">' % (CSS_NAME, version(css))
    (out / CSS_NAME).write_text(css, encoding='utf-8', newline='\n')
    pages = 0
    for page in sorted(out.glob('*.html')):
        t = page.read_text(encoding='utf-8')
        n = t
        if MARKER in n:
            whole = '<style>' + css
            assert n.count(whole) == 1 and n.count(MARKER) == 1, page.name + '：時間軸樣式和 m8s.html 的不一樣，不能換成共用檔'
            n = n.replace(whole, link + '<style>', 1).replace(link + '<style></style>', link, 1)
            pages += 1
        if OLD_SHARE_LINK in n:  # 我的筆記／時間軸筆記入口原本連的是同一份內容的舊檔名
            n = n.replace(OLD_SHARE_LINK, link)
        assert 'rn-share-timeline.css' not in n, page.name + '：還連到 rn-share-timeline.css'
        if n != t:
            page.write_text(n, encoding='utf-8', newline='\n')
    old = out / 'rn-share-timeline.css'
    if old.exists():
        assert old.read_text(encoding='utf-8').replace('\r', '') == css, 'rn-share-timeline.css 和共用樣式內容不同'
        old.unlink()
    assert pages, '沒有任何時間軸頁'
    return pages
