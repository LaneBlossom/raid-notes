"""固定團系列頁的大段樣式：組裝最後一步把內嵌的那段 <style> 換成共用檔（做法同 timeline_css.py）。

- rn-sched.css：sched.html、me.html、bis.html 共用（來源是 sched/sched.html 第一段 <style>，組裝時再接上
  titles.py、mywk.py 的樣式；三頁組出來必須一字不差）。
- rn-pool.css：pool.html 自己的那段（來源是 pool/pool_main.html 的 <style>）。只有一頁，但抽出來後
  頁面改版不用再重抓這 43 KB，樣式沒變時瀏覽器直接用快取。

每頁的那段 <style>…</style> 原地換成 <link>，前後其他 <style> 不動，CSS 的先後順序不變。
版本號是檔案內容的 hash（不含換行字元差異），內容一變網址就跟著變。
任何一頁的內容對不上、找不到或出現在清單外的頁面，組裝就失敗。
bis-check.html 不在這裡處理（它的樣式和這兩份不同，原始檔由 BiS 團隊維護）。
"""
import hashlib, re
from pathlib import Path

# (共用檔名, 會連到它的頁面, 那段 <style> 內容的開頭)
SHEETS = (
    ('rn-sched.css', ('sched.html', 'me.html', 'bis.html'),
     'html{font-size:clamp(15px,calc(10px + .45vw),18px)}\n.ic{'),
    ('rn-pool.css', ('pool.html',),
     'html{font-size:clamp(15px,calc(10px + .45vw),18px)}\nmain.pl{'),
)
_STYLE = re.compile(r'<style>([\s\S]*?)</style>')


def version(css):
    return hashlib.sha256(css.replace('\r', '').encode('utf-8')).hexdigest()[:8]


def blocks(text, marker):
    """頁面裡內容以 marker 開頭的 <style> 區塊（match 物件）。"""
    return [m for m in _STYLE.finditer(text) if m.group(1).lstrip().startswith(marker)]


def install(output):
    out = Path(output)
    texts = {p.name: p.read_text(encoding='utf-8') for p in sorted(out.glob('*.html'))}
    linked = {}
    for name, pages, marker in SHEETS:
        css = None
        for page in pages:
            assert page in texts, '組裝輸出沒有 ' + page
            found = blocks(texts[page], marker)
            assert len(found) == 1, '%s：要剛好一段 %s 的樣式，找到 %d 段' % (page, name, len(found))
            body = found[0].group(1)
            if css is None:
                css = body
            assert body == css, '%s：%s 的樣式和 %s 的不一樣，不能換成共用檔' % (page, name, pages[0])
        link = '<link rel="stylesheet" href="%s?v=%s">' % (name, version(css))
        (out / name).write_text(css.replace('\r', ''), encoding='utf-8', newline='\n')
        whole = '<style>' + css + '</style>'
        for page in pages:
            assert texts[page].count(whole) == 1, page + '：' + name + ' 的樣式出現不只一次'
            texts[page] = texts[page].replace(whole, link, 1)
        linked[name] = len(pages)
    for page, t in texts.items():
        for name, pages, marker in SHEETS:
            assert not blocks(t, marker), '%s：還內嵌 %s 那段樣式（不在共用清單裡的頁面）' % (page, name)
        if t != (out / page).read_text(encoding='utf-8'):
            (out / page).write_text(t, encoding='utf-8', newline='\n')
    return linked


def problems(out, pages):
    """給 tools/check.py：每頁都連到正確版本的共用檔，沒有頁面還內嵌那段樣式。"""
    out = Path(out)
    probs = []
    for name, want_pages, marker in SHEETS:
        f = out / name
        if not f.is_file():
            probs.append('組裝輸出沒有 ' + name)
            continue
        want = version(f.read_text(encoding='utf-8'))
        seen = set()
        for p in pages:
            t = p.read_text(encoding='utf-8', errors='replace')
            if blocks(t, marker):
                probs.append('%s：還內嵌 %s 那段樣式' % (p.name, name))
            for v in re.findall(re.escape(name) + r'\?v=([0-9a-f]+)', t):
                seen.add(p.name)
                if v != want:
                    probs.append('%s：%s?v=%s，檔案內容的版本是 %s' % (p.name, name, v, want))
        for miss in sorted(set(want_pages) - seen):
            probs.append('%s 沒有連到 %s' % (miss, name))
    return probs
