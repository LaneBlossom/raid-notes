"""外部圖檔的版本號：組裝最後一步替頁面裡寫死的截圖、圖示網址加上 ?v=<內容 hash>。

2026-12-17 絕亞（img/tea/fig、img/tea/icons）和 M8S（img/m8s/fig）的截圖從 base64 搬成外部檔案後，
檔名固定不變；換圖時瀏覽器和 CDN 可能還拿舊的。這裡用檔案內容算 hash，內容一變網址就跟著變。
img/tea/guide/ 的檔名本身就是內容 hash，不用再加。
"""
import hashlib, re
from pathlib import Path

# 要加版本號的資料夾（相對於網站根目錄）
DIRS = ('img/tea/fig', 'img/tea/icons', 'img/m8s/fig')
_REF = re.compile(r'(?<![\w/.-])((?:%s)/[A-Za-z0-9_.-]+\.(?:png|jpe?g|gif|webp))(?![\w?.-])'
                  % '|'.join(re.escape(d) for d in DIRS))


def file_version(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:8]


def versions(output):
    out, v = Path(output), {}
    for d in DIRS:
        for f in sorted((out / d).glob('*')):
            if f.is_file():
                v['%s/%s' % (d, f.name)] = file_version(f)
    return v


def rewrite(text, ver):
    """把已知圖檔的網址換成帶版本號的；找不到檔案的保持原樣（check.py 會另外報缺圖）。"""
    return _REF.sub(lambda m: m[1] + '?v=' + ver[m[1]] if m[1] in ver else m[1], text)


def install(output):
    out = Path(output)
    ver = versions(out)
    changed = []
    for page in sorted(out.glob('*.html')):
        s = page.read_bytes().decode('utf-8')   # 保留原本的換行字元
        t = rewrite(s, ver)
        if t != s:
            page.write_bytes(t.encode('utf-8'))
            changed.append(page.name)
    return changed
