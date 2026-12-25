import re
import ast, json, shutil, os, sys
from pathlib import Path
import gnav, titles, mywk, extra_notes
W=str(Path(__file__).resolve().parent)+os.sep
if len(sys.argv)<2: sys.exit('用法：python assemble.py <輸出資料夾>（必填；發布請用 python tools/build_site.py <輸出資料夾> --release）')
R=str(Path(sys.argv[1]).resolve())+os.sep
assert Path(W).resolve()!=Path(R).resolve(), '請指定獨立的組裝輸出資料夾'
os.makedirs(R,exist_ok=True)
head=open(W+'page_head.txt',encoding='utf8').read()

CB='<a href="https://github.com/OverlayPlugin/cactbot">cactbot</a>（Copyright 2017-2024 cactbot contributors，依 <a href="https://www.apache.org/licenses/LICENSE-2.0">Apache License 2.0</a> 使用，<a href="LICENSES/cactbot-LICENSE.txt">授權全文</a>）'
NAME_TC='技能名稱用 cactbot 的繁中服翻譯。'
NAME_CN='技能名稱用 cactbot 的國服翻譯轉繁體（繁中服還沒開這個副本）。'
RN_TIME=('<style>.row time .rn-approx{display:block;font-family:"Noto Sans TC",system-ui,sans-serif;font-size:11px;font-weight:600;line-height:1.2;letter-spacing:.1em}'
         'body .row>time.rn-time-cue.rn-time-cue{font-family:"Noto Sans TC",system-ui,sans-serif;font-size:12px;line-height:1.35;font-weight:600;word-break:keep-all}</style>'
         '<script>window.rnTime=function(t){var e=document.createElement("time");t=t==null?"":String(t);'
         'if(t.charAt(0)==="\u2248"){var a=document.createElement("span");a.className="rn-approx";a.textContent="約";e.title="大約的時間，看打多快會前後移動";e.append(a,t.slice(1))}'
         'else{e.textContent=t;if(t&&!/\\d/.test(t))e.className="rn-time-cue"}return e}</script>')
TEA_SRC='打法、減傷和影片截圖整理自ふうcだよ、ぬけまる、魚子醬的攻略影片（連結見<a href="tea-guide.html">攻略整合</a>頁）；次元斷絕和 ST 一圖流是本站依影片重新繪製。'
PAGE={
 'm5s':('技能名稱對照繁中服攻略站。',''),
 'm8s':('技能名稱對照 xivstrat。','打法照 MMW、蘇帕；「看圖」的站位圖取自猫猫窝攻略组「機制速覽」。'),
 'm8s-blank':('技能名稱對照 xivstrat。','預設標籤沿用版主筆記（MMW、蘇帕的打法）；「看圖」的站位圖取自猫猫窝攻略组「機制速覽」。'),
 'tea':('技能名稱照國服翻譯轉繁體。',TEA_SRC),
 'tea-blank':('技能名稱照國服翻譯轉繁體。','預設標籤沿用版主筆記。'+TEA_SRC),
 'tea-guide':('技能名稱照國服翻譯轉繁體，騎士技能名稱依繁中服。',TEA_SRC),
}
for k in ['m9s','m10s','m11s','m12s','dmu']: PAGE[k]=(NAME_CN,'')
_NX='打法照子言姐姐「7.3攻略 永远之暗悲惶歼灭战」（日服野隊 L 團式）；示意圖由本站依影片重新繪製。'
PAGE['necronx']=(NAME_TC,'預設 # 標籤依'+_NX)
PAGE['necronx-guide']=(NAME_TC,_NX)
def credit(f):
    nm,src=PAGE.get(f,(NAME_TC,''))
    items='<li><b>時間軸</b>：來自 '+CB+'。本站有修改：轉成網頁格式、換算時間、合併連續招式、重新分段，並從觸發器產生預設標籤。本站不是 cactbot 官方專案。</li>'
    items+='<li>'+nm.replace('技能名稱','<b>技能名稱</b>',1)+'</li>'
    if src:
        items+='<li><b>打法與圖片</b>：'+src+'著作權屬原作者，本站只作非商業引用；作者不希望被引用的話請到 <a href="https://github.com/LaneBlossom/raid-notes/issues">GitHub</a> 告知，會立刻移除。</li>'
    # ST 一圖流的技能圖示（img/tea/skills/，tea/card_mit_data.mjs 有列進去才算）：註明圖示從 XIVAPI 取得
    sk='、技能圖示' if f=='tea-guide' and json.loads(Path(W+'tea/card-mit-data.json').read_text(encoding='utf8'))['icons'] else ''
    items+='<li><b>遊戲素材</b>：技能名稱、狀態圖示'+sk+'和遊戲畫面 © SQUARE ENIX，依 FINAL FANTASY XIV 素材使用授權非商業使用，本站與 Square Enix 無關。'+('技能圖示取自 <a href="https://v2.xivapi.com/">XIVAPI</a>。' if sk else '')+'</li>'
    return ('<details class="sitecredit" style="margin:14px 0 0;font-size:11.5px;color:var(--muted)">'
            '<summary style="cursor:pointer;opacity:.85">FINAL FANTASY XIV © SQUARE ENIX CO., LTD. All Rights Reserved. 個人非商業筆記 · <u>資料來源與授權</u></summary>'
            '<ul style="margin:6px 0 0;padding-left:1.2em;line-height:1.7">'+items+'</ul></details>')


# ===== 小抄頁：把模板內建的主題選單換成新版（風格＋明暗），並加上全站風格樣式與網站圖示 =====
_TB=open(W+'theme_body.html',encoding='utf8').read()
def reskin(s):
    a=s.index('/* theme switch */'); b=s.index('/* 一頁塞滿說明 */',a)
    s=s[:a]+s[b:]
    s,n=re.subn(r'<div class="thm">.*?</div>', '', s, count=1, flags=re.S)
    assert n==1
    s=re.sub(r'<button[^>]*id="rel-btn".*?</button>', '', s, count=1, flags=re.S)
    s=re.sub(r'<div class="relpop" id="release".*?</ol>\s*</div>', '', s, count=1, flags=re.S)
    s=s.replace('dot=b.querySelector(".reldot");','dot=b?.querySelector(".reldot");if(!b||!pop||!dot)return;')
    return open(W+'theme_head.html',encoding='utf8').read()+s
# ===== 極永恆黑暗：分頁列加「連魂小工具」按鈕（電腦開小視窗、手機開新分頁，都用精簡模式） =====
REAP_CSS='<style>.vers a.reap{border-style:dashed}</style>'
REAP_JS=("<script>document.addEventListener('click',function(e){var a=e.target.closest('a[data-reap]');if(!a)return;e.preventDefault();"
         "var u='necronx-reap.html?mini=1';if(matchMedia('(min-width:700px)').matches){var w=window.open(u,'rnreap','width=360,height=340');if(w){w.focus();return}}"
         "window.open(u,'_blank')||(location.href=u)})</script>")
def reap_btn(s):
    i=s.index('<div class="vers">'); j=s.index('</div>',i)
    s=s[:j]+'<a class="reap" href="necronx-reap.html?mini=1" data-reap>🧩 連魂小工具</a>'+s[j:]
    return REAP_CSS+s+REAP_JS

POV=('<style>.rn-pov{display:flex;gap:10px;align-items:flex-start;margin:12px 0 16px;padding:10px 14px;border-radius:12px;'
 'border:1px solid color-mix(in srgb,#f59e0b 45%,var(--line,#ccc));background:color-mix(in srgb,#f59e0b 9%,transparent);font-size:.9rem;line-height:1.6}'
 '.rn-pov b{color:#d97706}.rn-pov .rn-pi{font-size:1.15rem;line-height:1.3}'
 '.rn-pov small{display:block;margin-top:2px;color:var(--muted,inherit);font-size:.85em}'
 '.rn-howto{margin:0 0 14px}.rn-howto summary{cursor:pointer;font-weight:650;color:var(--accent,inherit)}.rn-howto>p{margin:8px 0}</style>'
 '<div class="rn-pov"><span class="rn-pi" aria-hidden="true">📌</span><div><b>版主視角</b>：照版主<b>自己團的打法</b>整理，站位和分組請以你們團長的安排為主。'
 '<small>想要其他職位或全視角的版本？敲碗的人夠多，版主再來整理。</small></div></div>')
_nsn={};_c=open(W+'tea/build.py',encoding='utf8').read();exec(_c[_c.index('NAV_CSS='):_c.index('# ---- M8S page')],_nsn);_NAV=_nsn['nav']
SE=' FINAL FANTASY XIV © SQUARE ENIX CO., LTD. All Rights Reserved. <a href="index.html#credits">資料來源與授權</a>'
MIT_TEXT_JS=Path(W+'mit_text.js').read_text(encoding='utf8')+'\n'+Path(W+'mit_text_ui.js').read_text(encoding='utf8')
MIT_TEXT_CSS='<style>'+Path(W+'mit_text.css').read_text(encoding='utf8')+'</style>'
SHEET_UI_JS=Path(W+'sheet_ui.js').read_text(encoding='utf-8-sig')
SHEET_UI_CSS='<style>'+Path(W+'sheet_ui.css').read_text(encoding='utf-8-sig')+'</style>'
TOUR_PANEL=Path(W+'sheet_tour.html').read_text(encoding='utf-8-sig')
HOME_START=Path(W+'home_start.html').read_text(encoding='utf-8-sig')
HOME_PORTAL_CSS='<style>'+Path(W+'home_portal.css').read_text(encoding='utf8')+'</style>'
for f in ['m1s','m2s','m3s','m4s','m5s','m6s','m7s','m8s','m8s-blank','tea','tea-blank','tea-guide','m9s','m10s','m11s','m12s','ucob','uwu','dsr','top','fru','dmu','necronx','necronx-guide','m8s-tour']+list(extra_notes.CATALOG):
    s=extra_notes.sheet(f) if f in extra_notes.CATALOG else open(W+('m8s' if f=='m8s-tour' else f)+'.html',encoding='utf8').read()
    if f=='m8s-tour':
        s=re.sub(r'(?<=")m8s-(?=(?:role|mode|view|span|pos|mit|self|note|custom|img|arena|theme|relseen)")','m8stour-',s)
        s=re.sub(r'<title>[^<]*</title>','<title>M8S 範例筆記｜Raid Notes</title>',s,count=1)
        assert s.count('<h1>M8S 版主筆記 ')==1  # S-2：範例頁標題和入口同名（names.json terms）
        s=s.replace('<h1>M8S 版主筆記 ','<h1>M8S 範例筆記 ',1)
        s=s.replace('<div class="controls">', TOUR_PANEL+'<div class="controls">',1)

    if f=='tea-guide':
        # N12：開頭約 10 行說明才進到內容。留一句怎麼看，細節和隊伍組成收進「這頁怎麼看」
        _m=re.search(r'<p class="lede">每個階段依序是：(.*?)</p>\s*(<p class="skill">.*?</p>)',s,re.S); assert _m
        s=s[:_m.start()]+('<p class="lede">依階段看 <b>ST 一圖流</b>、<b>機制與解法</b>、<b>時間軸</b>，每一塊都能單獨收起或展開。</p>'
            '<details class="rn-howto"><summary>這頁怎麼看</summary><p>每個階段依序是：'+_m[1]+'</p>'+_m[2]+'</details>')+s[_m.end():]
        a='非商業的隊伍攻略用途。</p>'; assert s.count(a)==1
        s=s.replace(a,'非商業的隊伍攻略用途。</p>\n'+credit(f))
        s=open(W+'theme_head.html',encoding='utf8').read()+s
        i2=s.rindex('</body>'); s=s[:i2]+open(W+'theme_body.html',encoding='utf8').read()+s[i2:]
        # ST 一圖流：每張卡標出 ST 要按的技能＋打本用小卡。資料由 tea/card_mit_data.mjs 從時間軸筆記產生（tea/card-mit-data.json）
        _cm=Path(W+'tea/card-mit-data.json').read_text(encoding='utf8').strip().replace('</','<\\/')
        i2=s.rindex('</body>'); s=s[:i2]+'<link rel="stylesheet" href="rn-card-mit.css"><script id="rn-card-mit-data" type="application/json">'+_cm+'</script><script src="rn-card-mit.js"></script>'+s[i2:]
    else:
        if f=='necronx-guide':
            s=open(W+'theme_head.html',encoding='utf8').read()+s
            # 手機站位圖（N5）：圖內標註是 7.5～9 單位，原本畫在 322px 寬時只有約 9～10px。
            # 手機讓圖撐滿整個螢幕寬（卡片和頁面的左右留白不算），標註放大到約 11.7px 以上。
            assert s.count('</head>')==1
            s=s.replace('</head>','<style>@media(max-width:650px){.sp>svg{flex:none;align-self:center;width:100vw;max-width:none;margin-inline:0}}</style></head>',1)
            i2=s.rindex('</body>'); s=s[:i2]+open(W+'theme_body.html',encoding='utf8').read()+s[i2:]
        i=s.index('<p class="endnote">'); j=s.index('</p>',i)+4
        s=s[:j]+'\n  '+credit(f)+s[j:]
        if f!='necronx-guide': s=reskin(s)
        s=s.replace('const rn=role==="st"?r.nst:role==="mt"?r.nmt:null;','const rn=r["n"+role];')  # 每個職位都能有自己的備註
    if f not in ('m8s','tea'):  # 版主筆記只給自己團（直接連結），其他頁選單不再列出
        s=re.sub(r'<nav class="sitenav".*?</nav>',lambda m_:_NAV(f+'.html'),s,count=1,flags=re.S)
    s=gnav.bar(s,f+'.html')
    if 'id="rn-thm-btn"' not in s:
        end=s.rfind('</body>')
        s=s+_TB if end<0 else s[:end]+_TB+s[end:]
    s=s.replace('<div class="wrap">','<div class="wrap" data-rn-duty>',1)
    # C5：時間欄只有約 54px。「≈04:08」這種估計時間會壓到招式名，「手亮藍光」這種看信號的時機也塞不下。
    #     資料不動（筆記的行 id 跟著時間走），只改畫法：「≈」換成時間上方的小字「約」；不是時間的字用小字放進時間欄
    _n=s.count('row.append(el("time",null,r.t));')+s.count('li.append(el("time",null,(tm.length&&r.press)?r.press:r.t));')
    if _n:
        s=s.replace('row.append(el("time",null,r.t));','row.append(rnTime(r.t));').replace('li.append(el("time",null,(tm.length&&r.press)?r.press:r.t));','li.append(rnTime((tm.length&&r.press)?r.press:r.t));')
        s=s.replace('</head>',RN_TIME+'</head>',1) if '</head>' in s else RN_TIME+s
    # C7：右上角只有圖示的「匯出圖片」按鈕，一按就下載，加上文字說清楚
    s=re.sub(r'(<button type="button" class="relbtn" id="exp-btn" title="把目前的畫面存成圖片") aria-label="匯出圖片">(.*?</svg>)</button>',
             r'\1><span class="rn-exp-ic">\2</span><span class="rn-exp-t">存成圖片</span></button>',s,count=1,flags=re.S)
    duty_css='<style>div.wrap[data-rn-duty]{box-sizing:border-box!important;width:100%!important;max-width:var(--rn-width-tool,1200px)!important;margin-inline:auto!important;padding-inline:max(clamp(16px,3vw,34px),env(safe-area-inset-left,0px),env(safe-area-inset-right,0px))!important}#exp-btn{width:auto;min-width:36px;grid-auto-flow:column;gap:6px;padding:0 11px;font:inherit;font-size:.85rem;font-weight:600;white-space:nowrap}#exp-btn .rn-exp-ic{display:grid}</style>'
    s=s.replace('</head>',duty_css+'</head>',1) if '</head>' in s else duty_css+s

    if f.endswith('-guide'):
        _k=s.index('</h1>')+5
        s=s[:_k]+POV+s[_k:]
    if f in ('necronx','necronx-guide'): s=reap_btn(s)
    if 'id="ed-import"' in s:
        marker='imgLoad().then('
        assert s.count(marker)==1, f
        s=s.replace('mh.append(el("span","hint','mh.append(el("span","hint rn-mech-tag')
        s=s.replace(marker, MIT_TEXT_JS+'\n'+SHEET_UI_JS+'\n'+marker,1)
        sheet_css=MIT_TEXT_CSS+SHEET_UI_CSS
        s=s.replace('</head>',sheet_css+'</head>',1) if '</head>' in s else sheet_css+s
    open(R+f+'.html','w',encoding='utf8').write(head+s)
# Keep the fixed-team Extreme options in sync with the existing pool catalogue.
_pool_source=Path(W+'pool/pool_main.html').read_text(encoding='utf8')
_pool_rows=ast.literal_eval(re.search(r'const RAIDS=(\[.*?\])\.map',_pool_source,re.S).group(1))
_fixed_ex=[dict(id=k,code=v,name=n,cat='極神',
                sheet=extra_notes.EXTREME_SHEETS[k]+'.html' if k in extra_notes.EXTREME_SHEETS else '',guide='')
           for k,v,n,*_ in _pool_rows if k not in ('unreal','necron')]
assert len({r['id'] for r in _fixed_ex})==len(_fixed_ex)>0
_shared_sched_css=Path(W+'sched_shared.css').read_text(encoding='utf8')
def shared_sched_ui(html):
    # rn-synccode.js：「請把同步碼存好」卡片（me.html、揪團頁共用）。頁面主程式是行內 script，要先載入，所以不加 defer
    return html.replace('</head>','<style>'+_shared_sched_css+'</style><script src="rn-synccode.js?v=1"></script></head>',1)
def fixed_extremes(html):
    token='/*FIXED_EXTREMES*/ []'
    assert html.count(token)==1
    return html.replace(token,json.dumps(_fixed_ex,ensure_ascii=False),1)

TH=open(W+'theme_head.html',encoding='utf8').read(); TB=open(W+'theme_body.html',encoding='utf8').read()
def _drop_home_role(h):
    h,n=re.subn(r' *<div class="cpl">我的位置.*?</div>\s*<div class="roles".*?</div>\s*', '', h, count=1)
    assert n==1
    start=h.index('const K="raid-notes-role"')
    end=h.index('const q=document.getElementById("q")',start)
    return (h[:start]+h[end:]).replace('withRole(l[0])','l[0]').replace('withRole(hits[0].l[0][0])','hits[0].l[0][0]').replace('tick();setInterval(tick,1000);apply();','tick();setInterval(tick,1000);')
for src_,dst in [('home.html','index.html'),('home_b.html','index-b.html'),('home_c.html','index-c.html')]:
    h=open(W+src_,encoding='utf8').read()
    nav=''.join(gnav.mega(*category) for category in gnav.CAT)
    nav_start=h.index('>',h.index('<ul class="nav"'))+1
    nav_end=h.index('</div></li></ul>',nav_start)+len('</div></li>')
    h=h[:nav_start]+nav+h[nav_end:]
    h,n=re.subn(r'(<nav class="drawer"[^>]*><button .*?</button>).*?(</nav>)',lambda m:m[1]+gnav.drawer()+m[2],h,count=1,flags=re.S)
    assert n==1,src_
    search_data=[dict(c=c,n=n,k=k,l=links) for k,_,_,sections in gnav.CAT for _,_,items in sections for c,n,links in items]
    h,n=re.subn(r'(?<=<script>\{const D=)\[.*?\];',lambda _:json.dumps(search_data,ensure_ascii=False)+';',h,count=1)
    assert n==1,src_
    # Use the same catalog as the menus and search: one entry per encounter,
    # even when an encounter has a blank note, a guide, and other links.
    categories = [('savage','零式','sv'),('ex','極神','ex'),('ult','絕境戰','ul'),('other','其他高難','other')]
    stats = [(label, sum(entry['k']==key for entry in search_data), cls) for key,label,cls in categories]
    stats.append(('副本總數', len(search_data), 'total'))
    assert h.count('<!--RN_DUTY_STATS-->') == 1, src_
    stat_body = ''.join(
        f'<div class="stat {cls}" data-duty-count="{cls}"><b>{total}</b><span>{label}</span></div>'
        for label,total,cls in stats
    )
    h=h.replace('<!--RN_DUTY_STATS-->', stat_body, 1)
    h=h.replace('</head>','<link rel="stylesheet" href="rn-guides.css?v=1"><script src="rn-first-visit.js?v=1" defer></script>'+'</head>',1)
    h=h.replace('</head>','<style>.ni[data-cat=other],.dc.other,.res .other{--c:var(--ex)}</style></head>',1)
    lede = '<p class="lede rn-home-intro"><span class="rn-ph">團減時間軸分享給隊友・</span><span class="rn-ph">固定團自動找時間・</span><span class="rn-ph">BiS 檢查裝備還差什麼</span><br><a class="rn-home-tour-link" href="guides.html">第一次來？看功能導覽 →</a></p>'  # A1：三件事各一個動詞加結果；導覽連結常駐（歡迎框關掉也在）
    h,n=re.subn(r'<p class="lede">.*?</p>',lambda _: lede,h,count=1,flags=re.S)
    assert n==1,src_
    h=h.replace('</head>',HOME_PORTAL_CSS+'</head>',1)
    own_notes='<section class="rn-home-notes" aria-labelledby="homeNotesTitle"><h2 class="sec" id="homeNotesTitle">我的筆記</h2><div class="mn-body"></div></section>'
    h,n=re.subn(r'<h2 class="sec">[^\n]*版主整理<small>FEATURED</small></h2>\s*<div class="feat">.*?</div>',lambda _:own_notes,h,count=1,flags=re.S)
    assert n==1,src_
    h=h.replace('本站不收費、沒有廣告，你編輯的內容只存在自己的瀏覽器。','本站不收費、沒有廣告。小抄筆記存在這台瀏覽器；團隊和排程可用同步碼跨裝置。')
    h=h.replace('</head>','<style>.rn-home-notes .mn-body{grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}.rn-home-notes .mn-sec{min-width:0;border:1px solid var(--line);background:var(--panel);padding:12px 14px}.rn-home-notes .mn-sec h4{margin-top:0}</style></head>',1)
    if src_=='home.html':
        decal = '''<style>
main{overflow-x:visible!important}.pfw{--sticker-h:64px;margin-block:calc(var(--sticker-h) + 10px) calc(var(--sticker-h) + 7px)}
.pfw>.stk.neon{display:block;object-fit:contain;width:var(--sticker-h)!important;height:var(--sticker-h);z-index:1}
.pfw>.stk[src$="neon1.webp"]{left:9px!important;top:auto!important;bottom:calc(100% + 10px);object-position:left center}
.pfw>.stk[src$="neon3.webp"]{right:8px!important;top:auto!important;bottom:calc(100% + 10px);object-position:right center}
.pfw>.stk[src$="neon2.webp"]{left:9px!important;top:calc(100% + 11px);bottom:auto!important;object-position:left center}
@media(min-width:1660px){.pfw>.stk[src$="neon3.webp"]{right:auto!important;left:calc(100% + 12px);top:42%!important;bottom:auto}}
@media(max-width:860px){.pfw{--sticker-h:49px;margin-block:calc(var(--sticker-h) + 12px)}}
</style>'''
        h=h.replace('</head>',decal+'</head>',1)
    h=h.replace('<head>','<head>\n'+TH,1).replace('</body>',TB+'</body>',1)
    import userchip
    _ic=userchip.ICON
    _team_li='<li class="ni" data-cat="team"><a class="nb rn-team" href="sched.html">'+_ic('cal')+'<span class="nzh">固定團</span></a></li>'+'<li class="ni" data-cat="pool"><a class="nb rn-team" href="pool.html">'+_ic('users')+'<span class="nzh">揪團</span></a></li>'
    h=_drop_home_role(h)
    h=h.replace('</head>','<style>main .hero, .hero > .hi{align-items:start}.hero > div:first-child{align-self:start}</style></head>',1)
    _q='<div class="cpl"><label for="q">找副本</label></div>'
    assert h.count(_q)==1
    _search_a=h.index(_q)
    _clock_a=h.index('<div class="rst">',_search_a)
    _quick_end=h.index('</section>',_clock_a)
    _search=h[_search_a:_clock_a].strip()
    _clock=h[_clock_a:_quick_end].strip()
    _tools=(
        '<div class="rn-home-tools">'
        '<section class="rn-home-clock" aria-labelledby="homeResetTitle">'
        '<h2 id="homeResetTitle">繁中服重置倒數 <small>台灣時間（UTC+8）</small></h2>'+_clock+'</section></div>'
    )
    assert h.count('<!--RN_PORTAL_TOOLS-->')==1,src_
    _links=(
        ('fixed','sched.html','cal','固定團','找固定隊友每週都能打的時間','sched.html?demo#t=t-necron','看示範團（假資料）'),
        ('pool','pool.html','users','揪團','找誰同時有空，約一場出團','pool.html?demo#g=g1','看示範群組（假資料）'),
        ('gear','bis-compare.html','shield','BiS 配裝','左邊放目前裝備、右邊是 BiS，看還差哪幾件','guides.html#bis-video','看操作影片'),
    )
    _shortcut_tiles=''.join(
        f'<section class="rn-home-group" aria-label="{label}捷徑">'
        f'<a class="rn-home-group-main" href="{url}">{_ic(icon)}<span><b>{label}</b><small>{desc}</small></span><span class="rn-go" aria-hidden="true">→</span></a>'
        f'<div class="rn-home-joined" data-home-joined="{kind}" hidden></div>'
        f'<a class="rn-home-demo" href="{demo}">{demo_label}</a>'
        +'</section>'
        for kind,url,icon,label,desc,demo,demo_label in _links
    )
    _note_start=('<section class="rn-home-search rn-home-note-start" id="home-note-search" aria-label="找副本或開空白筆記">'+
        _search.replace('>找副本</label>','>找副本／開空白筆記</label><small>排減傷、記站位</small>')+
        '<a class="rn-home-demo" href="m8s-tour.html">看 M8S 範例筆記</a></section>')
    _gear_link='<a class="rn-home-gear-link" href="bis-compare.html">'+_ic('shield')+'<span>BiS 配裝</span></a>'
    _shortcuts='<aside id="rn-welcome" aria-labelledby="rn-welcome-title" hidden><h2 id="rn-welcome-title">第一次來？</h2><p>不用註冊，筆記和 BiS 配裝打開就能用。<!--rn-copy:account_when--></p><div class="rng-links"><a class="rn-ui-button rn-ui-primary" href="guides.html">看功能導覽</a><button class="rn-ui-button rn-ui-text" id="rn-welcome-skip" type="button">知道了</button></div></aside>'+_note_start+'<div class="rn-home-quick-grid">'+_shortcut_tiles+'</div>'
    h=(h[:_search_a]+_shortcuts+h[_quick_end:]).replace('<!--RN_PORTAL_TOOLS-->',_tools,1)
    h=h.replace('</head>','<style>.ni[data-cat="team"]{--c:#f59e0b}.rn-team{text-decoration:none;color:inherit}.rn-team .ic{color:#f59e0b}'
      '.rn-dteam{display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:center;text-decoration:none;color:var(--fg);border:1px solid color-mix(in srgb,#f59e0b 45%,var(--line));border-radius:12px;padding:10px 14px;margin:44px 0 10px}.rn-dteam+.rn-dteam{margin-top:0}.rn-dteam .ic{grid-row:span 2;width:1.6em;height:1.6em;color:#f59e0b}.rn-dteam small{color:var(--muted);font-size:.75rem}'
      '</style></head>',1)
    h=h.replace('<header class="bar">','<header class="bar" style="display:none" aria-hidden="true">',1)
    h=h.replace('<nav class="drawer"','<nav class="drawer" style="display:none" aria-hidden="true"',1)
    h=h.replace('<body>','<body><nav class="sitenav" hidden></nav>',1)
    h=gnav.bar(h,dst)
    h=h.replace(own_notes,HOME_START+own_notes,1)
    home_week_start = """<script>
    (()=>{const panel=document.getElementById('home-week');
      if(location.hash==='#home-week')panel.open=true;
      RNWeek.mount();
    })();
    </script>"""
    h=h.replace('</head>','<style>'+mywk.CSS+'</style></head>',1)
    h=h.replace('</body>','<script>'+mywk.JS+'</script>'+home_week_start+'</body>',1)
    h=h.replace('</head>',SHEET_UI_CSS+'</head>',1)
    open(R+dst,'w',encoding='utf8').write(h)
shutil.copy(W+'necronx-reap.html',R+'necronx-reap.html')
# 固定團排時間（試用版）
def with_week_editor(html):
    js=Path(W+'weekly_editor.js').read_text(encoding='utf-8-sig')
    css=Path(W+'weekly_editor.css').read_text(encoding='utf-8-sig')
    assert '</head>' in html
    return html.replace('</head>','<style>'+css+'</style><script>'+js+'</script></head>',1)


def tc_patch():
    # 繁中服版本：和 bis-core 的 TC_PATCH 同一個來源（bis-check.html #dutyConfig 的 tc.patch），沒有就是 7.3。
    import json
    m=re.search(r'<script (?:type="application/json" id="dutyConfig"|id="dutyConfig" type="application/json")>(.*?)</script>',Path(W+'bis-check.html').read_text(encoding='utf8'),re.S)
    p=((json.loads(m.group(1)) if m else {}).get('tc') or {}).get('patch')
    return p if isinstance(p,str) and re.fullmatch(r'7\.\d',p) else '7.3'

def with_loot(html):
    js=Path(W+'sched_loot.js').read_text(encoding='utf8')
    assert js.count("const BIS_TC_PATCH='7.3';")==1
    js=js.replace("const BIS_TC_PATCH='7.3';","const BIS_TC_PATCH='"+tc_patch()+"';",1)
    js=Path(W+'sched_bis_details.js').read_text(encoding='utf8')+'\n'+js
    css=Path(W+'sched_loot.css').read_text(encoding='utf8')
    assert html.count('/*RNLOOT*/')==1
    google=Path(W+'sched_google.js').read_text(encoding='utf8')
    return html.replace('/*RNGOOGLE*/',google,1).replace('/*RNLOOT*/',js,1).replace('</head>','<style>'+css+'</style></head>',1)
_s=open(W+'sched/sched.html',encoding='utf8').read()
_s=_s.replace('<head>','<head>\n'+open(W+'theme_head.html',encoding='utf8').read(),1)
_i=_s.rindex('</body>'); _s=_s[:_i]+open(W+'theme_body.html',encoding='utf8').read()+_s[_i:]
_s=_s.replace('<script>/*RNT*/</script>','<script>'+titles.JS+'</script>').replace('<script>/*RNWK*/</script>','<script>'+mywk.JS+'</script>').replace('</style>',titles.CSS+mywk.CSS+'</style>',1)
_s=gnav.bar(_s,'sched.html')
open(R+'sched.html','w',encoding='utf8').write(with_week_editor(shared_sched_ui(with_loot(fixed_extremes(_s)))))  # 青藍連魂記錄器（小工具）
_bis=_s.replace('<main class="sc" id="app">','<main class="sc" id="app" data-page="bis"><section id="bisPanel" aria-label="本團配裝"></section>',1)
_bis=_bis.replace('<title>固定團排時間｜Raid Notes</title>','<title>本團配裝｜Raid Notes</title>',1)
open(R+'bis.html','w',encoding='utf8').write(with_week_editor(shared_sched_ui(with_loot(fixed_extremes(_bis)))))
from cruiser_prog import cruiser_prog_catalog

_check=Path(W+'bis-check.html').read_text(encoding='utf8').replace('<body>','<body><nav class="sitenav" hidden></nav>',1)
_check=_check.replace('id="rnCruiserProg">{}</script>','id="rnCruiserProg">'+cruiser_prog_catalog()+'</script>',1)
_check=_check.replace('<head>','<head>'+TH,1).replace('</body>',TB+'</body>',1)
# 配裝健檢 (v1) moved to 配裝比較: the old page is kept two weeks as bis-check-legacy.html (noindex, a line pointing to the
# new page; only 配裝比較 links to it), and bis-check.html forwards old addresses (query and hash as they were).
# The source file keeps its name: it is where the BiS data blocks come from (above and below, and the tools).
_check=_check.replace('<head>','<head><meta name="robots" content="noindex">',1)
_check=_check.replace('<nav class="sitenav" hidden></nav>','<nav class="sitenav" hidden></nav><p class="rn-legacy-note" role="note" style="margin:10px auto 0;max-width:1100px;padding:8px 14px;border:1px solid currentColor;border-radius:8px;font-size:14px">這是舊版配裝健檢，只保留兩週。新版是<a href="bis-compare.html"><b>配裝比較</b></a>：你的裝備和存的配裝都已經在那邊。</p>',1)
Path(R+'bis-check-legacy.html').write_text(gnav.bar(_check,'bis-check-legacy.html'),encoding='utf8')
Path(R+'bis-check.html').write_bytes(Path(W+'bis-check-forward.html').read_bytes())
Path(R+'bis-icon-match.js').write_bytes(Path(W+'bis-icon-match.js').read_bytes())
Path(R+'bis-core.js').write_bytes(Path(W+'bis-core.js').read_bytes())
# BiS 配裝比較 v2：資料區塊（裝備、魔晶石、副本、內建配裝、食物、圖示）照抄 bis-check.html，只存一份來源。
_BIS_DATA=('catalog','meldData','stones','rnRecipeResults','teaPresets','dutyConfig','extraDutyPresets','rnFoods','rnIconIds','rnMarketAlternatives')
_src=Path(W+'bis-check.html').read_text(encoding='utf8')
_blocks=[]
for _id in _BIS_DATA:
    _m=re.search(r'<script (?:type="application/json" id="'+_id+r'"|id="'+_id+r'" type="application/json")>.*?</script>',_src,re.S)
    if not _m: raise SystemExit('bis-compare：bis-check.html 找不到資料區塊 #'+_id)
    _blocks.append(json.loads(re.sub(r'^<script[^>]*>|</script>$','',_m.group(0))))
# 兩頁共用一個資料檔 bis-data.<內容雜湊>.json（由 bis-data-load.js 讀取）：瀏覽器存一份，兩頁和回訪都不必重抓；資料一變檔名就變。
# 比 bis-check 的區塊小一點：拿掉 v2 不用的日文名（ja），每件的職業清單改成共用表的編號（bis-data-load.js 還原）。
_jobs_table,_jobs_at=[],{}
_cat=[]
for _g in _blocks[0]:
    _g={k:v for k,v in _g.items() if k!='ja'}
    if isinstance(_g.get('jobs'),list):
        _key=json.dumps(_g['jobs'],separators=(',',':'))
        if _key not in _jobs_at: _jobs_at[_key]=len(_jobs_table); _jobs_table.append(_g['jobs'])
        _g['jobs']=_jobs_at[_key]
    _cat.append(_g)
# 中重量級零式各 GCD 的開荒套（和 bis-check.html 的 #rnCruiserProg 同一份，cruiser_prog_catalog 產生）：配裝比較的目標選單用。
_bis_blocks=dict(zip(_BIS_DATA,[_cat]+_blocks[1:]));_bis_blocks['rnCruiserProg']=json.loads(cruiser_prog_catalog())
_bis_file=json.dumps({'v':1,'jobs':_jobs_table,'blocks':_bis_blocks},ensure_ascii=False,separators=(',',':')).encode('utf8')
import hashlib
_BIS_NAME='bis-data.'+hashlib.sha256(_bis_file).hexdigest()[:12]+'.json'
# 舊的 bis-data.*.json 不在這裡刪：發布時 tools/build_site.py 會留「這一版＋上一版」兩個，更舊的才刪，
# 免得新版剛上線時，還開著舊頁的人讀不到資料（見 build_site.prune_bis_data）。
Path(R+_BIS_NAME).write_bytes(_bis_file)
# bis-set.html（單套總覽，分享連結打開的頁）和比較器用同一份資料與 bis-compare.js 的計算。
# bis-sources.html（配裝來源）也讀同一份資料，列出每套的 12 格。
# bis-quick.html（換裝建議）：放一張截圖，用同一份資料、同一個截圖辨識和同一張「下一步」小卡直接給答案。
for _page in ('bis-compare.html','bis-set.html','bis-sources.html','bis-quick.html'):
    _cmp=Path(W+_page).read_text(encoding='utf8')
    if _cmp.count('data-src="<!--BIS-DATA-->"')!=1: raise SystemExit(_page+' 少了 data-src="<!--BIS-DATA-->"（bis-data-load.js 的資料檔名）')
    _cmp=_cmp.replace('<!--BIS-DATA-->',_BIS_NAME,1).replace('<body>','<body><nav class="sitenav" hidden></nav>',1)
    _cmp=_cmp.replace('<head>','<head>'+TH,1).replace('</body>',TB+'</body>',1)
    Path(R+_page).write_text(gnav.bar(_cmp,_page),encoding='utf8')
# bis-ui.css／bis-ui.js：BiS 頁共用的圖示、說明框和規格。
for _js in ('bis-ui.css','bis-ui.js','bis-compare.js','bis-near-card.js','bis-quick.js','bis-set.js','bis-sources.js','bis-shot-engine.js','bis-compare-photo.js','bis-data-load.js','bis-builds.js','bis-own.js','bis-sync.js','rn-shelf.js','rn-shelf.css'):
    Path(R+_js).write_bytes(Path(W+_js).read_bytes())
# 配裝短連結 s/?<id>：只負責轉到 bis-set.html?s=<id>（第 4 批）
Path(R+'s').mkdir(exist_ok=True)
Path(R+'s/index.html').write_bytes(Path(W+'s/index.html').read_bytes())
_m9_preview=Path(W+'m9-preview.html').read_text(encoding='utf-8-sig')
Path(R+'m9-preview.html').write_text(gnav.bar(_m9_preview,'m9-preview.html'),encoding='utf8')
Path(R+'m9-preview-data.json').write_bytes(Path(W+'m9-preview-data.json').read_bytes())

# 個人設定（同一套程式，只顯示個人資料、團隊、登入）
_m=open(W+'sched/sched.html',encoding='utf8').read()
for _a,_b in [('<main class="sc" id="app">','<main class="sc" id="app" data-page="me">'),('<title>固定團排時間｜Raid Notes</title>','<title>個人設定｜Raid Notes</title>'),
              ('<h1><i class="ic ic-cal"></i> 固定團排時間</h1>','<h1><i class="ic ic-user"></i> 個人設定</h1>')]:
    assert _m.count(_a)==1,_a; _m=_m.replace(_a,_b)
_m=re.sub(r'<p class="rn-hub-sub">.*?</p>','<p class="lede">遊戲 ID、主職、伺服器填一次，加入團隊、開小抄都會自動帶入。下面也能看你在哪些團，或在別台裝置登入。</p>',_m,count=1,flags=re.S)
_m=_m.replace('<head>','<head>\n'+open(W+'theme_head.html',encoding='utf8').read(),1)
_i=_m.rindex('</body>'); _m=_m[:_i]+open(W+'theme_body.html',encoding='utf8').read()+_m[_i:]
_m=_m.replace('<script>/*RNT*/</script>','<script>'+titles.JS+'</script>').replace('<script>/*RNWK*/</script>','<script>'+mywk.JS+'</script>').replace('</style>',titles.CSS+mywk.CSS+'</style>',1)
_m=gnav.bar(_m,'me.html')
_qr_reader=Path(W+'sched/vendor/jsQR-1.4.0.js').read_text(encoding='utf8')
_qr_license=Path(W+'sched/vendor/jsQR-LICENSE.txt').read_text(encoding='utf8')
_m=_m.replace('<script>/* qrcode-generator', '<script>/*! jsQR 1.4.0, cozmo/jsQR (Apache-2.0)\n'+_qr_license+'*/\n'+_qr_reader+'</script>\n<script>/* qrcode-generator',1)
open(R+'me.html','w',encoding='utf8').write(with_week_editor(shared_sched_ui(with_loot(fixed_extremes(_m)))))
# 原始檔沒有 <head>，補上才拿得到網站圖示（_brand_pages 只在 <head> 裡插入）。
_gp=Path(W+'google-privacy.html').read_text(encoding='utf8')
if '<head' not in _gp: _gp=_gp.replace('<html lang="zh-Hant">','<html lang="zh-Hant"><head>',1).replace('</style>','</style></head>',1)
assert '<head>' in _gp and '</head>' in _gp, 'google-privacy.html 的版型變了'
import rn_ui as _rn_ui  # Google 登入說明也套全站頂欄與主題（正式站巡檢第 2 項）；要在 _brand_pages 前，頂欄樣式才不會重複
_gp=_rn_ui.site_chrome(_gp,Path(W),'google-privacy.html')
Path(R+'google-privacy.html').write_text(_gp,encoding='utf8')
# 揪團（預覽）
_s=open(W+'sched/sched.html',encoding='utf8').read()
_hd=_s[:_s.index('<style>')].replace('固定團排時間｜Raid Notes','揪團｜Raid Notes')
_ic2=_s[_s.index('<style>')+7:_s.index('</style>')]
_ic2='\n'.join(l for l in _ic2.split('\n') if l.startswith(('.ic',':root','@media (prefers','[data-theme','body{','.sctoast')))
_p=_hd+'<style>\n'+_ic2+'\n</style>\n</head>\n<body>\n'+open(W+'pool/pool_main.html',encoding='utf8').read()+'\n</body>\n</html>\n'
_p=_p.replace('<head>','<head>\n'+open(W+'theme_head.html',encoding='utf8').read(),1)
_i=_p.rindex('</body>'); _p=_p[:_i]+open(W+'theme_body.html',encoding='utf8').read()+_p[_i:]
_p=_p.replace('<script>/*RNT*/</script>','<script>'+titles.JS+'</script>').replace('<script>/*RNWK*/</script>','<script>'+mywk.JS+'</script>').replace('</style>',titles.CSS+mywk.CSS+'</style>',1)
_p=gnav.bar(_p,'pool.html')
open(R+'pool.html','w',encoding='utf8').write(with_week_editor(shared_sched_ui(_p)))
if os.path.exists(R+'bis-own'): shutil.rmtree(R+'bis-own')  # 換成這一版；上一版由 tools/build_site.py 放回（keep_bis_own）
shutil.copytree(W+'bis-own',R+'bis-own')  # 本站建議配裝: one file per duty, read when that duty is open
if os.path.exists(R+'img/home'): shutil.rmtree(R+'img/home')
shutil.copytree(W+'img/home',R+'img/home')
os.makedirs(R+'LICENSES',exist_ok=True)
shutil.copy(W+'cb/LICENSE',R+'LICENSES/cactbot-LICENSE.txt')
print('assembled')

# ---- 網站圖示（favicon、手機主畫面、分享預覽）
if os.path.exists(R+'img/jobs'): shutil.rmtree(R+'img/jobs')
shutil.copytree(W+'img/jobs',R+'img/jobs')
if os.path.exists(R+'img/badges'): shutil.rmtree(R+'img/badges')
shutil.copytree(W+'img/badges',R+'img/badges')
if os.path.exists(R+'img/tea'): shutil.rmtree(R+'img/tea')  # 絕亞頁的截圖和圖示（原本內嵌 base64）
shutil.copytree(W+'img/tea',R+'img/tea')
if os.path.exists(R+'img/m8s'): shutil.rmtree(R+'img/m8s')  # M8S 頁「看圖」的截圖（原本內嵌 base64）
shutil.copytree(W+'img/m8s',R+'img/m8s')
shutil.copytree(W+'img/steak',R+'img/steak',dirs_exist_ok=True)
if os.path.exists(R+'img/brand'): shutil.rmtree(R+'img/brand')
shutil.copytree(W+'img/brand',R+'img/brand')
_BR=('<link rel="icon" type="image/png" sizes="32x32" href="img/brand/favicon-32.png">'
     '<link rel="icon" href="img/brand/favicon.ico" sizes="any">'
     '<link rel="apple-touch-icon" href="img/brand/apple-touch-icon.png">'
     '<meta property="og:site_name" content="Raid Notes">'
     '<meta property="og:image" content="https://laneblossom.github.io/raid-notes/img/brand/rn-512.png">'
     '<meta name="theme-color" content="#05070d">')
_LOGO=('<style>.gn-logo i,.logo>i{width:48px!important;height:34px!important;transform:none!important;border:0!important;border-radius:0!important;'
       'background:url(img/brand/rn-logo.png) center/contain no-repeat!important;box-shadow:none!important;filter:drop-shadow(0 2px 6px rgba(91,33,182,.35))}'
       '.gn-logo i::before,.gn-logo i::after,.logo>i::before,.logo>i::after{display:none!important}'
       '.gn-logo,.logo{gap:8px!important}'
       'html:not([data-theme="dark"]) .gn-logo i,html:not([data-theme="dark"]) .logo>i{filter:drop-shadow(0 0 .6px rgba(91,33,182,.95)) drop-shadow(0 0 .4px rgba(91,33,182,.7)) drop-shadow(0 1px 2px rgba(76,29,149,.3))}'
       '@media (prefers-color-scheme:dark){html:not([data-theme]) .gn-logo i,html:not([data-theme]) .logo>i{filter:drop-shadow(0 2px 6px rgba(91,33,182,.35))}}</style>')
_TOPNAV='<style>'+Path(W+'nav_shared.css').read_text(encoding='utf8')+'</style>'
import glob as _g
def _brand_pages():
    for _f in _g.glob(R+'*.html'):
        _t=open(_f,encoding='utf8').read()
        if 'img/brand/favicon' in _t: continue
        _nav='' if 'rn-dock-ready > :is' in _t else _TOPNAV
        _t=re.sub(r'(<head[^>]*>)',lambda m_:m_.group(1)+_BR,_t,count=1)
        _t=_t.replace('</head>',_LOGO+_nav+'</head>',1) if '</head>' in _t else _LOGO+_t
        open(_f,'w',encoding='utf8').write(_t)
_brand_pages()

# Raid Notes shared design assets and designated visual roles (not a deployment step).
for asset in ('guides.html','rn-first-visit.js','rn-synccode.js','rn-guides.css','rn-config.json','rn-card-mit.js','rn-card-mit.css'):
    shutil.copy2(W+asset,R+asset)

import rn_ui
rn_ui.install(Path(W), Path(R))
_brand_pages()  # rn_ui 產生的頁（時間軸筆記、我的筆記、回報）也要有全站 logo 與網站圖示

# Keep only the generic Extreme blank timeline and the guide in public navigation.
def hide_necron_public_link(h):
    h=re.sub(r'<a\b[^>]*href=["\x27]necronx\.html["\x27][^>]*>'+'\u6642\u9593\u8ef8\u5c0f\u6284'+r'</a>', '', h)
    h=re.sub(r'''\s*\[\s*["']necronx\.html["']\s*,\s*["']'''+'\u6642\u9593\u8ef8\u5c0f\u6284'+r'''["']\s*\]\s*,\s*''','',h)
    h=h.replace('href="necronx.html"','href="necronx-blank.html"')
    h=h.replace('>\u6253\u958b'+'\u6642\u9593\u8ef8\u5c0f\u6284','>\u6253\u958b'+'\u7a7a\u767d\u7b46\u8a18')
    h=re.sub(r'("sheet"\s*:\s*")necronx\.html(")',r'\g<1>necronx-blank.html\2',h)
    return h

for _page in Path(R).glob("*.html"):
    _orig=_page.read_text(encoding="utf8")
    _clean=hide_necron_public_link(_orig)
    if _clean!=_orig: _page.write_text(_clean,encoding="utf8")

# necronx.html is retired: serve a redirect to necronx-blank.html that moves this device's old notes once.
# (The page is still assembled above because extra_notes builds necronx-blank from it.)
shutil.copy(W+'necron/necronx-redirect.html',R+'necronx.html')
_brand_pages()

# 多份筆記的儲存層：時間軸頁的筆記內容鍵改成執行時決定（RN_NK），並載入 rn-notebook.js
import notebook
notebook.install(R)

# 全站用語統一成「時間軸筆記」（只改看得到的字，放最後）
import terms
terms.install(R)

# 時間軸頁的共同樣式改成共用檔 rn-timeline.css（放最後，前面的步驟都還看得到原本的內嵌樣式）
import timeline_css
timeline_css.install(W, R)
# 固定團／個人設定／BiS 頁共用的樣式改成 rn-sched.css，揪團的改成 rn-pool.css（同樣放最後）
import sched_css
sched_css.install(R)
# 全站頂欄（logo、外觀、選單列、圖示與使用者按鈕、我的筆記）的樣式改成共用檔 rn-topbar.css（同樣放最後）
import topbar_css
topbar_css.install(W, R, _LOGO)
# 佈景主題的樣式改成共用檔：時間標籤 rn-theme.css、外觀按鈕 rn-theme-button.css
import theme_css
theme_css.install(W, R)

# 絕亞、M8S 截圖和圖示的網址加上內容 hash 版本號（換圖時快取跟著失效）
import img_version
img_version.install(R)

# rn-usage.js、rn-feedback.js 的 ?v= 換成檔案內容 hash（內容一改網址就變，不再靠手動升版號）
import asset_version
asset_version.install(R)
