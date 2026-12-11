import re
import shutil, os, sys
sys.path.insert(0,'/home/claude/work')
import gnav
W='/home/claude/work/'; R='/home/claude/raid-notes/'
head=open('/tmp/head.txt',encoding='utf8').read() if os.path.exists('/tmp/head.txt') else None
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
    s=gnav.bar(s,f+'.html',guide=f.endswith('-guide'))
    if f in ('necronx','necronx-guide'): s=reap_btn(s)
    open(R+f+'.html','w',encoding='utf8').write(head+s)
TH=open(W+'theme_head.html',encoding='utf8').read(); TB=open(W+'theme_body.html',encoding='utf8').read()
for src_,dst in [('home.html','index.html'),('home_b.html','index-b.html'),('home_c.html','index-c.html')]:
    h=open(W+src_,encoding='utf8').read()
    h=h.replace('<head>','<head>\n'+TH,1).replace('</body>',TB+'</body>',1)
    import userchip
    h=re.sub(r'(<body[^>]*>)',lambda m_:m_.group(1)+userchip.CSS+userchip.CHIP_FIXED,h,count=1).replace('</body>',userchip.JS+'</body>',1)
    open(R+dst,'w',encoding='utf8').write(h)
shutil.copy(W+'necronx-reap.html',R+'necronx-reap.html')
# 團練喬時間（試用版）
_s=open(W+'sched/sched.html',encoding='utf8').read()
_s=_s.replace('<head>','<head>\n'+open(W+'theme_head.html',encoding='utf8').read(),1)
_i=_s.rindex('</body>'); _s=_s[:_i]+open(W+'theme_body.html',encoding='utf8').read()+_s[_i:]
_s=gnav.bar(_s,'sched.html')
open(R+'sched.html','w',encoding='utf8').write(_s)  # 青藍連魂記錄器（小工具）
if os.path.exists(R+'img/home'): shutil.rmtree(R+'img/home')
shutil.copytree(W+'img/home',R+'img/home')
os.makedirs(R+'LICENSES',exist_ok=True)
shutil.copy(W+'cb/LICENSE',R+'LICENSES/cactbot-LICENSE.txt')
print('assembled')
