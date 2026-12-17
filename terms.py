"""全站用語：功能主名稱是「時間軸筆記」（2026-12-17 版主定案）。

只改使用者看得到的字；檔名、儲存鍵、程式識別字都不動，舊資料照常讀得到。
「空白」只當狀態描述（例如尚未編輯），不再當功能名。
別人作品的名稱（例如猫猫窝的「機制速覽小抄」）保留原名。
在 assemble.py 最後對輸出的 HTML 執行一次。
"""
import re
from pathlib import Path

KEEP = ('機制速覽小抄', '「機制速覽」小抄')

# 精簡文案（文字越少越好）；要在通用用語規則之前套用
COPY = [
    ('<b>空白筆記</b>：只有 Boss 技能時間軸和機制標籤，減傷、站位都是空的。按「編輯減傷」填上你們隊伍的減傷，每一行也可以寫自己的筆記；填好後按「分享連結」，隊友打開就能看，也可以收藏成自己的版本。',
     '<b>尚未編輯</b>：只有 Boss 時間軸和機制標籤。按「編輯減傷」開始排，填好按「分享連結」給隊友。'),
    ('<b>空白筆記</b>：保留王的時間軸，不帶預排減傷。可以自行編輯或貼文字排減傷。',
     '<b>尚未編輯</b>：只有王的時間軸，沒有預排減傷。'),
    ('<div class="blanknote"><b>空白筆記</b></div>', '<div class="blanknote"><b>尚未編輯</b></div>'),
    ('"選一個當底稿，之後每一格都能自己改。之後想換也可以。"', '"之後每一格都能改，也能再換。"'),
]

# 選底稿或設定視角時，選擇卡已經說明了，下方說明框先收起（選完後可按「說明」再看）
CSS = '<style>.blanknote:has(+ #setup:not(.mini)){display:none}</style>'

RULES = [
    # m8s 有「版主筆記／自己的」兩個版本分頁：空白那頁是使用者自己的版本
    ('>版主筆記</a><a href="m8s-blank.html">空白筆記</a>', '>版主筆記</a><a href="m8s-blank.html">自己的版本</a>'),
    ('<a href="m8s-blank.html" aria-current="page">空白筆記</a>', '<a href="m8s-blank.html" aria-current="page">自己的版本</a>'),
    ('時間軸小抄', '時間軸筆記'),
    ('小抄筆記', '時間軸筆記'),
    ('空白筆記', '時間軸筆記'),
    ('小抄', '時間軸筆記'),
]


def apply(text):
    holds = {}
    for i, k in enumerate(KEEP):
        token = f'{i}'
        holds[token] = k
        text = text.replace(k, token)
    for a, b in COPY + RULES:
        text = text.replace(a, b)
    text = text.replace('時間軸筆記時間軸筆記', '時間軸筆記')
    for token, k in holds.items():
        text = text.replace(token, k)
    return text


def install(output):
    for page in Path(output).glob('*.html'):
        t = page.read_text(encoding='utf-8')
        n = apply(t)
        if 'class="blanknote"' in n and CSS not in n:
            n = n.replace('</head>', CSS + '</head>', 1)
        if n != t:
            page.write_text(n, encoding='utf-8', newline='\n')
