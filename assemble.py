import re
import ast, json, shutil, os, sys
from pathlib import Path
import gnav, titles, mywk
W=str(Path(__file__).resolve().parent)+os.sep
R=str(Path(sys.argv[1] if len(sys.argv)>1 else Path(W).parent/'raid-notes').resolve())+os.sep
assert Path(W).resolve()!=Path(R).resolve(), '請指定獨立的組裝輸出資料夾'
os.makedirs(R,exist_ok=True)
head=open(W+'page_head.txt',encoding='utf8').read()

CB='<a href="https://github.com/OverlayPlugin/cactbot">cactbot</a>（Copyright 2017-2024 cactbot contributors，依 <a href="https://www.apache.org/licenses/LICENSE-2.0">Apache License 2.0</a> 使用，<a href="LICENSES/cactbot-LICENSE.txt">授權全文</a>）'
NAME_TC='技能名稱用 cactbot 的繁中服翻譯。'
NAME_CN='技能名稱用 cactbot 的國服翻譯轉繁體（繁中服還沒開這個副本）。'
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
    items+='<li><b>遊戲素材</b>：技能名稱、狀態圖示和遊戲畫面 © SQUARE ENIX，依 FINAL FANTASY XIV 素材使用授權非商業使用，本站與 Square Enix 無關。</li>'
    return ('<details class="sitecredit" style="margin:14px 0 0;font-size:11.5px;color:var(--muted)">'
            '<summary style="cursor:pointer;opacity:.85">FINAL FANTASY XIV © SQUARE ENIX CO., LTD. All Rights Reserved. 個人非商業筆記 · <u>資料來源與授權</u></summary>'
            '<ul style="margin:6px 0 0;padding-left:1.2em;line-height:1.7">'+items+'</ul></details>')


# ===== 小抄頁：把模板內建的主題選單換成新版（風格＋明暗），並加上全站風格樣式與網站圖示 =====
_TB=open(W+'theme_body.html',encoding='utf8').read()
_ITEMS=_TB[_TB.index('hidden>',_TB.index('<ul id="rn-thm-menu"'))+7:_TB.index('</ul></div>')]
_JS=_TB[_TB.rindex('<script>')+8:_TB.rindex('</script>')].replace('rn-thm-btn','thm-btn').replace('rn-thm-menu','thm-menu').replace('rn-thm-name','thm-name')
_CSS='<style>.thm-menu small{display:block;padding:8px 8px 2px;opacity:.7;font-size:11px}.thm-menu li.sep{height:1px;margin:6px 4px;background:var(--line)}.thm-menu{min-width:190px}</style>'
def reskin(s):
    a=s.index('<ul class="thm-menu" id="thm-menu"'); a=s.index('hidden>',a)+7; b=s.index('</ul>',a)
    s=s[:a]+_ITEMS+s[b:]
    a=s.index('/* theme switch */'); b=s.index('/* 一頁塞滿說明 */',a)
    s=s[:a]+'/* theme switch（風格＋明暗，見 theme_body.html） */\n'+_JS+'\n\n'+s[b:]
    return open(W+'theme_head.html',encoding='utf8').read()+_CSS+s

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
 '.rn-pov b{color:#d97706}.rn-pov .rn-pi{font-size:1.15rem;line-height:1.3}</style>'
 '<div class="rn-pov"><span class="rn-pi">📌</span><div><b>版主視角的整理</b>：這份是版主照<b>自己團的打法</b>整合幾家攻略、寫給自己團看的，'
 '站位、分組、誰去哪都以我們團為準，你的團可能不一樣，照你們團長的安排為主。'
 '<br>如果很多人想要<b>其他職位視角或全視角</b>的版本，敲碗的人夠多，版主再來整理。</div></div>')
_nsn={};_c=open(W+'tea/build.py',encoding='utf8').read();exec(_c[_c.index('NAV_CSS='):_c.index('# ---- M8S page')],_nsn);_NAV=_nsn['nav']
SE=' FINAL FANTASY XIV © SQUARE ENIX CO., LTD. All Rights Reserved. <a href="index.html#credits">資料來源與授權</a>'
for f in ['m1s','m2s','m3s','m4s','m5s','m6s','m7s','m8s','m8s-blank','tea','tea-blank','tea-guide','m9s','m10s','m11s','m12s','ucob','uwu','dsr','top','fru','dmu','necronx','necronx-guide']:
    s=open(W+f+'.html',encoding='utf8').read()
    if f=='tea-guide':
        a='非商業的隊伍攻略用途。</p>'; assert s.count(a)==1
        s=s.replace(a,'非商業的隊伍攻略用途。</p>\n'+credit(f))
        s=open(W+'theme_head.html',encoding='utf8').read()+s
        i2=s.rindex('</body>'); s=s[:i2]+open(W+'theme_body.html',encoding='utf8').read()+s[i2:]
    else:
        if f=='necronx-guide':
            s=open(W+'theme_head.html',encoding='utf8').read()+s
            i2=s.rindex('</body>'); s=s[:i2]+open(W+'theme_body.html',encoding='utf8').read()+s[i2:]
        i=s.index('<p class="endnote">'); j=s.index('</p>',i)+4
        s=s[:j]+'\n  '+credit(f)+s[j:]
        if f!='necronx-guide': s=reskin(s)
        s=s.replace('const rn=role==="st"?r.nst:role==="mt"?r.nmt:null;','const rn=r["n"+role];')  # 每個職位都能有自己的備註
    if f not in ('m8s','tea'):  # 版主筆記只給自己團（直接連結），其他頁選單不再列出
        s=re.sub(r'<nav class="sitenav".*?</nav>',lambda m_:_NAV(f+'.html'),s,count=1,flags=re.S)
    s=gnav.bar(s,f+'.html',guide=f.endswith('-guide'))
    if f.endswith('-guide'):
        _k=s.index('</h1>')+5
        s=s[:_k]+POV+s[_k:]
    if f in ('necronx','necronx-guide'): s=reap_btn(s)
    open(R+f+'.html','w',encoding='utf8').write(head+s)
# Keep the fixed-team Extreme options in sync with the existing pool catalogue.
_pool_source=Path(W+'pool/pool_main.html').read_text(encoding='utf8')
_pool_rows=ast.literal_eval(re.search(r'const RAIDS=(\[.*?\])\.map',_pool_source,re.S).group(1))
_fixed_ex=[dict(id=k,code=v,name=n,cat='極本',sheet='',guide='')
           for k,v,n,*_ in _pool_rows if k not in ('unreal','necron')]
assert len({r['id'] for r in _fixed_ex})==len(_fixed_ex)>0
_shared_sched_css=Path(W+'sched_shared.css').read_text(encoding='utf8')
def shared_sched_ui(html):
    return html.replace('</head>','<style>'+_shared_sched_css+'</style></head>',1)
def fixed_extremes(html):
    token='/*FIXED_EXTREMES*/ []'
    assert html.count(token)==1
    return html.replace(token,json.dumps(_fixed_ex,ensure_ascii=False),1)

TH=open(W+'theme_head.html',encoding='utf8').read(); TB=open(W+'theme_body.html',encoding='utf8').read()
for src_,dst in [('home.html','index.html'),('home_b.html','index-b.html'),('home_c.html','index-c.html')]:
    h=open(W+src_,encoding='utf8').read()
    lede = ('從繁中服豆芽第一次打高難時的筆記開始。打本前，可以依站位看時間軸、減傷和攻略；固定團可以約時間、排裝備，想臨時練本或刷坐騎，就到揪團找人。')
    h,n=re.subn(r'<p class="lede">.*?</p>',lambda _: '<p class="lede">'+lede+'</p>',h,count=1,flags=re.S)
    assert n==1
    own_notes='<section class="rn-home-notes" aria-labelledby="homeNotesTitle"><h2 class="sec" id="homeNotesTitle">我的筆記<small>MY NOTES</small></h2><div class="mn-body"></div></section>'
    h,n=re.subn(r'<h2 class="sec">[^\n]*版主整理<small>FEATURED</small></h2>\s*<div class="feat">.*?</div>',lambda _:own_notes,h,count=1,flags=re.S)
    assert n==1,src_
    h=h.replace('本站不收費、沒有廣告，你編輯的內容只存在自己的瀏覽器。','本站不收費、沒有廣告。小抄筆記存在這台瀏覽器；團隊和排程可用同步碼跨裝置。')
    h=h.replace('</head>','<style>.rn-home-notes .mn-body{grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}.rn-home-notes .mn-sec{min-width:0;border:1px solid var(--line);background:var(--panel);padding:12px 14px}.rn-home-notes .mn-sec h4{margin-top:0}</style></head>',1)
    if src_=='home.html':
        decal = '''<style>
.pfw{--sticker-h:64px;margin-block:calc(var(--sticker-h) + 10px) calc(var(--sticker-h) + 7px)}
.pfw>.stk.neon{display:block;object-fit:contain;width:var(--sticker-h)!important;height:var(--sticker-h);z-index:1}
.pfw>.stk[src$="neon1.webp"]{left:9px!important;top:auto!important;bottom:calc(100% + 10px);object-position:left center}
.pfw>.stk[src$="neon3.webp"]{right:8px!important;top:auto!important;bottom:calc(100% + 10px);object-position:right center}
.pfw>.stk[src$="neon2.webp"]{left:9px!important;top:calc(100% + 11px);bottom:auto!important;object-position:left center}
@media(min-width:1600px){.pfw>.stk[src$="neon3.webp"]{right:auto!important;left:calc(100% + 12px);top:42%!important;bottom:auto}}
@media(max-width:860px){.pfw{--sticker-h:49px;margin-block:calc(var(--sticker-h) + 12px)}}
</style>'''
        h=h.replace('</head>',decal+'</head>',1)
    h=h.replace('<head>','<head>\n'+TH,1).replace('</body>',TB+'</body>',1)
    import userchip
    _ic=userchip.ICON
    _team_li='<li class="ni" data-cat="team"><a class="nb rn-team" href="sched.html">'+_ic('cal')+'<span class="nzh">固定團</span><span class="nen">TEAM</span></a></li>'+'<li class="ni" data-cat="pool"><a class="nb rn-team" href="pool.html">'+_ic('users')+'<span class="nzh">揪團</span><span class="nen">PARTY</span></a></li>'
    import mynotes
    _i=h.index('<ul class="nav"'); _e=h.index('</div></li></ul>',_i)+len('</div></li>'); h=h[:_e]+_team_li+mynotes.li('')+h[_e:]
    h=h.replace('aria-label="關閉選單">✕</button>','aria-label="關閉選單">✕</button><a class="rn-dteam" href="sched.html">'+_ic('cal')+'<b>固定團排時間</b><small>固定隊友一起練，缺人再找支援。</small></a><a class="rn-dteam" href="pool.html">'+_ic('users')+'<b>揪團</b><small>群組裡看誰有空，每場再湊隊。</small></a><details class="mn-dr"><summary><i class="ic ic-book"></i> 我的筆記</summary><div class="mn-body"></div></details>',1)
    _q='<div class="cpl"><label for="q">找副本</label></div>'
    assert h.count(_q)==1
    h=h.replace(_q,'<div class="cpl">一起出團</div><a class="rn-cpteam" href="sched.html">'+_ic('cal')+'<span><b>固定團</b><small>固定隊友一起練，先排好位置和時間，缺人再找支援。</small></span><span class="rn-go">→</span></a><a class="rn-cpteam" href="pool.html">'+_ic('users')+'<span><b>揪團</b><small>先加入群組，每場看誰有空再湊隊，適合臨時練習或刷坐騎。</small></span><span class="rn-go">→</span></a>\n   '+_q,1)
    h=h.replace('</head>','<style>.ni[data-cat="team"]{--c:#f59e0b}.rn-team{text-decoration:none;color:inherit}.rn-team .ic{color:#f59e0b}'
      '.rn-dteam{display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:center;text-decoration:none;color:var(--fg);border:1px solid color-mix(in srgb,#f59e0b 45%,var(--line));border-radius:12px;padding:10px 14px;margin:44px 0 10px}.rn-dteam+.rn-dteam{margin-top:0}.rn-dteam .ic{grid-row:span 2;width:1.6em;height:1.6em;color:#f59e0b}.rn-dteam small{color:var(--muted);font-size:.75rem}'
      '.rn-cpteam{display:flex;align-items:center;gap:12px;text-decoration:none;color:var(--fg);border:1px solid color-mix(in srgb,#f59e0b 50%,var(--line));background:color-mix(in srgb,#f59e0b 8%,transparent);border-radius:12px;padding:10px 14px;margin:4px 0 12px}'
      '.rn-cpteam .ic{width:1.7em;height:1.7em;color:#f59e0b}.rn-cpteam span{display:flex;flex-direction:column;flex:1}.rn-cpteam small{color:var(--muted);font-size:.78rem}.rn-cpteam .rn-go{flex:0;font-size:1.2rem;color:#f59e0b}'
      '.rn-cpteam:hover{border-color:#f59e0b;background:color-mix(in srgb,#f59e0b 14%,transparent)}</style></head>',1)
    h=re.sub(r'(<body[^>]*>)',lambda m_:m_.group(1)+userchip.CSS+userchip.CHIP_FIXED,h,count=1).replace('</body>',userchip.JS+mynotes.CSS+mynotes.JS+'</body>',1)
    open(R+dst,'w',encoding='utf8').write(h)
shutil.copy(W+'necronx-reap.html',R+'necronx-reap.html')
# 固定團排時間（試用版）
def with_loot(html):
    js=Path(W+'sched_loot.js').read_text(encoding='utf8')
    css=Path(W+'sched_loot.css').read_text(encoding='utf8')
    assert html.count('/*RNLOOT*/')==1
    google=Path(W+'sched_google.js').read_text(encoding='utf8')
    return html.replace('/*RNGOOGLE*/',google,1).replace('/*RNLOOT*/',js,1).replace('</head>','<style>'+css+'</style></head>',1)
_s=open(W+'sched/sched.html',encoding='utf8').read()
_s=_s.replace('<head>','<head>\n'+open(W+'theme_head.html',encoding='utf8').read(),1)
_i=_s.rindex('</body>'); _s=_s[:_i]+open(W+'theme_body.html',encoding='utf8').read()+_s[_i:]
_s=_s.replace('<script>/*RNT*/</script>','<script>'+titles.JS+'</script>').replace('<script>/*RNWK*/</script>','<script>'+mywk.JS+'</script>').replace('</style>',titles.CSS+mywk.CSS+'</style>',1)
_s=gnav.bar(_s,'sched.html')
open(R+'sched.html','w',encoding='utf8').write(shared_sched_ui(with_loot(fixed_extremes(_s))))  # 青藍連魂記錄器（小工具）
# 個人設定（同一套程式，只顯示個人資料、團隊、登入）
_m=open(W+'sched/sched.html',encoding='utf8').read()
for _a,_b in [('<main class="sc" id="app">','<main class="sc" id="app" data-page="me">'),('<title>固定團排時間｜Raid Notes</title>','<title>個人設定｜Raid Notes</title>'),
              ('<h1><i class="ic ic-cal"></i> 固定團排時間</h1>','<h1><i class="ic ic-user"></i> 個人設定</h1>')]:
    assert _m.count(_a)==1,_a; _m=_m.replace(_a,_b)
_m=re.sub(r'<p class="rn-hub-sub">.*?</p>','<p class="lede">遊戲 ID、主職、伺服器填一次，加入團隊、開小抄都會自動帶入。下面也能看你在哪些團、換裝置登入。</p>',_m,count=1,flags=re.S)
_m=_m.replace('<head>','<head>\n'+open(W+'theme_head.html',encoding='utf8').read(),1)
_i=_m.rindex('</body>'); _m=_m[:_i]+open(W+'theme_body.html',encoding='utf8').read()+_m[_i:]
_m=_m.replace('<script>/*RNT*/</script>','<script>'+titles.JS+'</script>').replace('<script>/*RNWK*/</script>','<script>'+mywk.JS+'</script>').replace('</style>',titles.CSS+mywk.CSS+'</style>',1)
_m=gnav.bar(_m,'me.html')
open(R+'me.html','w',encoding='utf8').write(shared_sched_ui(with_loot(fixed_extremes(_m))))
shutil.copyfile(W+'google-privacy.html',R+'google-privacy.html')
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
open(R+'pool.html','w',encoding='utf8').write(shared_sched_ui(_p))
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
       'html:not([data-theme="dark"]) .gn-logo i,html:not([data-theme="dark"]) .logo>i{filter:drop-shadow(0 0 .6px #1e1b4b) drop-shadow(0 0 .6px #1e1b4b) drop-shadow(0 2px 4px rgba(76,29,149,.35))}'
       '@media (prefers-color-scheme:dark){html:not([data-theme]) .gn-logo i,html:not([data-theme]) .logo>i{filter:drop-shadow(0 2px 6px rgba(91,33,182,.35))}}</style>')
_TOPNAV='<style>'+Path(W+'nav_shared.css').read_text(encoding='utf8')+'</style>'
import glob as _g
for _f in _g.glob(R+'*.html'):
    _t=open(_f,encoding='utf8').read()
    if 'img/brand/favicon' in _t: continue
    _t=re.sub(r'(<head[^>]*>)',lambda m_:m_.group(1)+_BR,_t,count=1)
    _t=_t.replace('</head>',_LOGO+_TOPNAV+'</head>',1) if '</head>' in _t else _LOGO+_t
    open(_f,'w',encoding='utf8').write(_t)
