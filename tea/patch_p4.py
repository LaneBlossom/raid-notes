"""tea-guide.orig.html 已不在，無法整頁重建。這支腳本直接更新 /home/claude/work/tea-guide.html 的 P4 部分：
ST 一圖流、P4 時間軸表、死刑機制卡、制導文字。用法：python3 tea/patch_p4.py（之後跑 assemble.py）"""
import re, json, sys
D = '/home/claude/work/'
sys.path.insert(0, D + 'tea')
P = D + 'tea-guide.html'
s = open(P, encoding='utf8').read()

# 1) 取 build_guide 的 timeline() 等函式（不跑讀原檔的部分）
code = open(D + 'tea/build_guide.py', encoding='utf8').read()
g = {}
head = code[:code.index("src=open(")] + "data=json.load(open(D+'tea/data.json',encoding='utf8'))\nH=json.load(open(D+'tea/hints.json',encoding='utf8'))\nHT={\"01:48\":[\"換T\"]}\n"
exec(head, g)
exec(code[code.index("MITS="):code.index("for pi,pid in enumerate(")], g)
_st = g['_st']

# 2) P4 panel 範圍
a = s.index('<section class="panel" id="panel-p4"')
b = s.index('<p class="src">參考影片', a)
p4 = s[a:b]

# ST 一圖流：換掉 spgrid ＋ 下方備註
new = _st.section_p4()
ng = _st.VS_CSS + new[new.index('<div class="spgrid">'):new.rindex('</div></section>')]
i = p4.index('<div class="spgrid">')
j = p4.index('「看原圖」是原影片截圖。</p>', i) + len('「看原圖」是原影片截圖。</p>')
p4 = p4[:i] + ng + p4[j:]

# 時間軸表
i = p4.index('<div class="tbl"><table class="tline">')
j = p4.index('</table></div>', i) + len('</table></div>')
p4 = p4[:i] + g['timeline'](4) + p4[j:]

# 死刑機制卡
OLD_TB = re.search(r'<li><b>第二次（二測後）</b>.*?</li>\s*<li><b>第三次（第一次地火後）</b>.*?</li>', p4, flags=re.S)
assert OLD_TB, '找不到死刑卡'
p4 = p4.replace(OLD_TB.group(0),
    '<li><b>第二次（二測後）</b>：<span class="key k-st">ST</span> 開<b>神聖領域</b>單吃加重誅罰 3 下＋誅罰；<b>誅罰 ② 判定後 MT 挑釁</b>，仇恨交給 MT。</li>'
    '<li><b>第三次（第一次地火後）</b>：<b>MT 無敵單吃</b>（boss 背後發光就按）；<b>誅罰 ③ 判定後 ST 挑釁</b>接回仇恨。株連本身不用換 T。</li>', 1)
p4 = p4.replace('誅罰讀條時換 T，讓 MT 滿血吃。', '誅罰讀條時 <span class="key k-st">ST</span> 挑釁，由 ST 吃誅罰（之後仇恨留在 ST 身上）。')
p4 = p4.replace('制導 ×2：分散或兩人分攤，順序隨機', '制導 ×2：分散、分攤各一次，順序隨機')
p4 = p4.replace('接著連續兩次制導，分散或兩人分攤，順序隨機。', '接著連續兩次制導，分散、分攤各一次，順序隨機。')
p4 = p4.replace('<b>制導</b>：連續兩次，分散或兩人分攤，順序隨機。', '<b>制導</b>：連續兩次，分散、分攤各一次，順序隨機。')
s = s[:a] + p4 + s[b:]
open(P, 'w', encoding='utf8').write(s)
for k in ['ST 影片打法', '讀條快到一半就挑釁', '留到第三次', '讓 MT 滿血吃', '分散或兩人']:
    print(k, s.count(k))
