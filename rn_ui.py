from pathlib import Path
import re, json

COVERS={'index.html','index-b.html','index-c.html','google-privacy.html'}
BUTTONS={
 'bis-check-legacy.html':{'demo':'secondary','openGearPhoto':'primary','addManualGear':'secondary','copyReferenceGear':'secondary','undoReferenceGear':'secondary','pickGearScreenshot':'primary','wornImportToggle':'secondary'},
 'sched.html':{}, 'pool.html':{'glJoin':'adaptive','glMake':'adaptive'}, 'me.html':{'backupCopy':'primary','backupAck':'secondary'}
}
ASSET='rn_ui.css'
LINK='<link rel="stylesheet" href="rn_ui.css?v=timeline7">'   # ?v= 只是佔位：組裝最後由 asset_version.py 換成內容 hash

def add_class(m, role):
    tag=m.group(0)
    if re.search(r'\bclass="',tag):
        return re.sub(r'\bclass="([^"]*)"',lambda c:'class="'+c.group(1)+' '+role+'"',tag,count=1)
    return tag[:-1]+' class="'+role+'">'


def merge_timeline_nav(html):
    """Keep the four duty catalogs, but give them one shared header trigger."""
    choices={'savage':'零式','ex':'極神','other':'其他高難','ult':'絕境戰'}
    for prefix in ('gn-', ''):
        entries=re.compile(r'<li class="'+prefix+r'ni" data-cat="(savage|ex|other|ult)">(.*?)</div></div></div></li>',re.S)
        matches=list(entries.finditer(html))
        if not matches:
            continue
        if len(matches)!=4 or [m[1] for m in matches]!=list(choices):
            raise ValueError('Incomplete desktop duty navigation: '+prefix)
        if any(a.end()!=b.start() for a,b in zip(matches,matches[1:])):
            raise ValueError('Unexpected entries between duty categories')
        key=prefix+'mm-timeline'
        group_rows=[]
        for category,block in (m.groups() for m in matches):
            marker='<div class="'+prefix+'cols">'
            if block.count(marker)!=1:
                raise ValueError('Missing duty cards: '+category)
            cards=block.split(marker,1)[1]
            current=' open' if 'aria-current="page"' in cards else ''
            group_rows.append(f'<details class="rn-timeline-cat" data-cat="{category}" name="{key}-categories"{current}>'
                f'<summary>{choices[category]}</summary>{marker}{cards}</div></details>')
        grouped=(f'<li class="{prefix}ni rn-timeline-nav" data-cat="timeline">'
                 f'<button type="button" class="{prefix}nb" aria-expanded="false" aria-controls="{key}">'
                 f'<i class="ic ic-book" aria-hidden="true"></i><span class="{prefix}nzh">時間軸筆記</span><span class="{prefix}nen" aria-hidden="true">NOTES</span><span class="{prefix}car" aria-hidden="true"></span></button>'
                 f'<div class="{prefix}mm" id="{key}" role="region" aria-label="時間軸筆記">'
                 f'<div class="{prefix}mmi rn-timeline-panel">{"".join(group_rows)}</div></div></li>')
        html=html[:matches[0].start()]+grouped+html[matches[-1].end():]
        drawer=re.compile(r'<details class="'+prefix+r'dc '+prefix+r'(savage|ex|other|ult)">.*?</details>',re.S)
        matches=list(drawer.finditer(html))
        if len(matches)!=4 or [m[1] for m in matches]!=list(choices):
            raise ValueError('Incomplete mobile duty navigation: '+prefix)
        if any(a.end()!=b.start() for a,b in zip(matches,matches[1:])):
            raise ValueError('Unexpected mobile duty entries')
        inner=''.join(m[0] for m in matches)
        html=html[:matches[0].start()]+f'<details class="{prefix}dc rn-timeline-mobile"><summary><i class="ic ic-book" aria-hidden="true"></i><span class="{prefix}nzh">時間軸筆記</span><span class="{prefix}nen" aria-hidden="true">NOTES</span></summary><div class="rn-timeline-mobile-groups">{inner}</div></details>'+html[matches[-1].end():]
        html=html.replace(f'<ul class="{prefix}nav" aria-label="副本分類">',f'<ul class="{prefix}nav" aria-label="網站導覽">',1)
    # Adapt the two header templates by their existing menu state class.
    return timeline_entry_links(order_notes_navigation(timeline_tabs(timeline_hover(html))))


def order_notes_navigation(html):
    if 'rn-notes-order-v1' in html:
        return html
    start=re.search(r'<details class="(?:gn-)?dc rn-timeline-mobile">',html)
    if not start:
        return html
    depth=0
    end=None
    for t in re.finditer(r'</?details\b[^>]*>',html[start.start():]):
        depth+=(-1 if t[0].startswith('</') else 1)
        if not depth:
            end=start.start()+t.end()
            break
    if end is None:
        raise ValueError('Incomplete timeline mobile menu')
    team_mobile=re.search(r'<a class="(?:gn-)?(?:dteam|dsingle)" href="sched\.html"[^>]*>',html)
    mine_mobile=re.search(r'<a class="(?:gn-)?(?:dteam|dsingle)" href="note-share\.html\?mine=1"[^>]*>.*?</a>',html,re.S)
    if team_mobile and mine_mobile and team_mobile.start()<start.start():
        block=html[start.start():end]
        mine=mine_mobile[0]
        html=html[:start.start()]+html[end:]
        html=html[:mine_mobile.start()]+html[mine_mobile.end():]
        html=html[:team_mobile.start()]+block+mine+html[team_mobile.start():]
    team=re.search(r'<li class="(?:gn-)?ni" data-cat="team">',html)
    mine=re.search(r'<li class="(?:gn-)?ni" data-cat="mine">.*?</li>',html,re.S)
    if team and mine and team.start()<mine.start():
        html=html[:team.start()]+mine[0]+html[team.start():mine.start()]+html[mine.end():]
    return html.replace('class="rn-timeline-mobile-groups"', 'class="rn-timeline-mobile-groups" data-order="rn-notes-order-v1"',1)


def timeline_entry_links(html):
    """「時間軸筆記」本身就是入口頁連結；展開只列副本，不另放「入口頁」按鈕。"""
    if 'rn-timeline-mobile-link' in html:
        return html
    for p in ('gn-',''):
        # 桌機頂欄：按鈕改成連結，保留展開狀態給滑過與鍵盤用
        html=re.sub(r'(<li class="'+p+r'ni rn-timeline-nav" data-cat="timeline">)<button type="button" class="'+p+r'nb"( aria-expanded="false" aria-controls="[^"]+">.*?)</button>',
                    lambda m:m[1]+'<a class="'+p+'nb" href="timeline-notes.html"'+m[2]+'</a>',html,count=1,flags=re.S)
        # 手機選單：名稱是連結，右側小按鈕展開副本清單
        head=('<details class="'+p+'dc rn-timeline-mobile"><summary><i class="ic ic-book" aria-hidden="true"></i><span class="'+p+'nzh">時間軸筆記</span>'
              '<span class="'+p+'nen" aria-hidden="true">NOTES</span></summary>')
        i=html.find(head)
        if i<0:
            continue
        depth=0;end=None
        for t in re.finditer(r'</?details\b[^>]*>',html[i:]):
            depth+=(-1 if t[0].startswith('</') else 1)
            if not depth:
                end=i+t.end();break
        inner=html[i+len(head):end-len('</details>')]
        html=(html[:i]+'<div class="'+p+'dc rn-timeline-mobile">'
              '<a class="rn-timeline-mobile-link" href="timeline-notes.html"><i class="ic ic-book" aria-hidden="true"></i><b>時間軸筆記</b><small>排減傷、記站位</small></a>'
              '<details class="rn-timeline-mobile-more"><summary aria-label="列出副本"><span class="rn-chev" aria-hidden="true"></span></summary>'
              +inner+'</details></div>'+html[end:])
    return html


def timeline_directory_link(html):
    if 'rn-timeline-directory-link' in html:
        return html
    link='<a class="rn-timeline-directory-link" href="timeline-notes.html">時間軸筆記首頁 <span aria-hidden="true">→</span></a>'
    return re.sub(r'(<div class="(?:gn-)?mmi rn-timeline-panel">|<div class="rn-timeline-mobile-groups">)',lambda m:m[0]+link,html)


def timeline_hover(html):
    if "/* rn-timeline-hover-v1 */" in html:
        return html
    skip="if(hover&&!n.classList.contains('rn-timeline-nav')){n.addEventListener('mouseenter'"
    for state in ('gn-open','open'):
        start=f"b.addEventListener('click',function(){{n.classList.contains('{state}')?close():open(n)}});"
        if start not in html:
            continue
        html=html.replace(start,f'''/* rn-timeline-hover-v1 */
 if(n.classList.contains('rn-timeline-nav')){{
   var preview=false, timer, canHover=matchMedia('(any-hover:hover) and (any-pointer:fine)');
   n.addEventListener('pointerenter',function(e){{
     if(e.pointerType!=='mouse'||!canHover.matches)return;
     clearTimeout(timer);
     if(!n.classList.contains('{state}')){{preview=true;open(n)}}
   }});
   n.addEventListener('pointerleave',function(e){{
     if(e.pointerType!=='mouse')return;
     clearTimeout(timer);
     timer=setTimeout(function(){{
       if(preview&&!n.contains(document.activeElement)){{
         n.classList.remove('{state}');b.setAttribute('aria-expanded','false');preview=false;
       }}
     }},150);
   }});
   /* 「時間軸筆記」本身是連到入口頁的連結：點了就走，不在這裡開關選單 */
   n.addEventListener('focusin',function(e){{
     if(e.target!==b||!b.matches(':focus-visible'))return;
     clearTimeout(timer);
     if(!n.classList.contains('{state}')){{preview=true;open(n)}}
   }});
   b.addEventListener('keydown',function(e){{
     if(e.key!=='ArrowDown')return;e.preventDefault();open(n);
     var t=n.querySelector('[role="tab"][aria-selected="true"]');if(t)t.focus();
   }});
 }}else{{{start}}}''',1)
    return html.replace("if(hover){n.addEventListener('mouseenter'",skip)


def timeline_tabs(html):
    """Project existing category data to one desktop tab strip; mobile stays native details."""
    panel=re.compile(r'(<div class="(?:gn-)?mmi rn-timeline-panel">)((?:<details class="rn-timeline-cat".*?</details>){4})(</div>)',re.S)
    item=re.compile(r'<details class="rn-timeline-cat" data-cat="([a-z]+)" name="([^"]+)"( open)?><summary>([^<]+)</summary>(.*?)</details>',re.S)
    def convert(m):
        rows=item.findall(m[2])
        if len(rows)!=4:
            raise ValueError('Incomplete timeline categories')
        selected=next((i for i,r in enumerate(rows) if r[2]),0)
        tabs=[];content=[]
        for i,(cat,group,_,label,body) in enumerate(rows):
            k=group+'-'+cat
            yes=i==selected
            tabs.append(f'<button type="button" id="{k}-tab" role="tab" aria-controls="{k}-panel" data-cat="{cat}" aria-selected="{str(yes).lower()}" tabindex="{0 if yes else -1}">{label}</button>')
            content.append(f'<div class="rn-timeline-cat" data-cat="{cat}" id="{k}-panel" role="tabpanel" aria-labelledby="{k}-tab"{"" if yes else " hidden"}>{body}</div>')
        return m[1]+'<div class="rn-timeline-tabs" role="tablist" aria-label="副本分類">'+''.join(tabs)+'</div>'+''.join(content)+m[3]
    html,n=panel.subn(convert,html)
    if n:
        script=TABS_SCRIPT
        html=html.replace('</body>',script+'</body>',1) if '</body>' in html else html+script
    return html


TABS_SCRIPT = r"""<script>(()=>{
 document.querySelectorAll('.rn-timeline-tabs').forEach(list=>{
  const tabs=[...list.querySelectorAll('[role="tab"]')];
  const panels=tabs.map(t=>document.getElementById(t.getAttribute('aria-controls')));
  function focusIndex(i,move){tabs.forEach((t,j)=>{t.tabIndex=j===i?0:-1});if(move)tabs[i].focus()}
  function select(i){
   const oldPanel=panels.find(p=>!p.hidden);
   if(oldPanel!==panels[i]&&oldPanel?.contains(document.activeElement))tabs[i].focus();
   tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(j===i));panels[j].hidden=j!==i});
   focusIndex(i,false);
  }
  tabs.forEach((t,i)=>{
   t.addEventListener('click',()=>select(i));
   t.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&matchMedia('(any-hover:hover) and (any-pointer:fine)').matches)select(i)});
   t.addEventListener('keydown',e=>{
    const j=e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
    if(j>=0){e.preventDefault();focusIndex(j,true)}
   });
  });
  list.addEventListener('focusout',e=>{if(!list.contains(e.relatedTarget))focusIndex(tabs.findIndex(t=>t.getAttribute('aria-selected')==='true'),false)});
 });
})();</script>"""


def apply_ui(html, name):
    if name == 'google-privacy.html':
        return merge_timeline_nav(html)  # 只整理頂欄選單，和其他頁同一套（正式站巡檢第 2 項）
    html=merge_timeline_nav(html)
    if name not in COVERS:
        html=re.sub(r'<h1\b[^>]*>',lambda m:add_class(m,'rn-ui-title'),html,count=1)
    # First real fixed-team heading in bis.html is inside a different route; use both scoped roles.
    if name=='bis.html':
        html=html.replace('<h1>本團配裝</h1>','<h1 class="rn-ui-title">本團配裝</h1>',1)
    # On very narrow menus use the existing monogram, retaining the accessible home name.
    html=re.sub(r'(<a[^>]*class="(?:gn-logo|logo)"[^>]*>[^<]*<i[^>]*></i>)RAID NOTES(</a>)',r'\1<span class="rn-ui-brand-wordmark">RAID NOTES</span>\2',html)
    # Real section roles only; exclude table headings, notes, and result-card titles.
    if name in {'sched.html','pool.html','me.html','bis-check-legacy.html'}:
        html=re.sub(r'<h2(?=(?: class="flow-title"| id="backupCodeTitle")|>我的(?:這週|團隊|出團|揪團群組)</h2>)[^>]*>',lambda m:add_class(m,'rn-ui-section'),html)
    # Older generated blank pages use the legacy disabled future-template button.
    html=html.replace('Object.keys(TPL).forEach(function(k){var t=TPL[k];var b=btn(t.name,"",t.desc,function(){if(t.soon)return;tset(k);if(k!=="blank"&&!get())set("party");location.reload()});if(t.soon){b.disabled=true;b.style.opacity=.55;b.style.cursor="not-allowed"}o.append(b)});','Object.keys(TPL).forEach(function(k){var t=TPL[k];if(t.soon)return;var b=btn(t.name,"",t.desc,function(){tset(k);if(k!=="blank"&&!get())set("party");location.reload()});o.append(b)});')
    # Named static controls only. Do not globally redefine form and table actions.
    buttons=BUTTONS.get(name,{})
    def button(m):
        k=re.search(r'\bid="([^"]+)"',m.group(0))
        if not k or k[1] not in buttons:
            return m.group(0)
        return add_class(m,'rn-ui-button rn-ui-'+buttons[k[1]])
    html=re.sub(r'<button\b[^>]*>',button,html)
    return html.replace('</head>',LINK+'</head>',1)

def share_sheet_ui(html, name):
    if 'id="ed-import"' not in html or 'rn-note-share.js' in html:
        return html
    marker='imgLoad().then('
    if html.count(marker)!=1:
        return html
    # Old note editor stays untouched: export a projection, never change its storage key.
    bridge="""window.RaidNoteShareConfig={duty:DUTY_VALUE,demo:DEMO_VALUE};
window.RaidNoteSnapshot=async()=>{await rnShareImagesReady;return data.flatMap(group=>group.rows).map(r=>({
 id:encodeURIComponent(r._id),time:String(r.t||'—'),name:String(r.name||r.m||r.full||'時間軸'),
 plan:[...assignOf(r).map(x=>x.s+' '+x.k),r.press?'按鍵：'+r.press:''].filter(Boolean).join('、'),
 pos:posOf(r),images:(NIMG[r._id]||[]).map(NPS).filter(x=>/^data:image\\/(?:png|jpeg|webp);base64,/.test(x))
}));};
// S0: the page's own note format, fully explicit (every row, every slot) so it opens the same on the author page or a blank one.
// Private note text (custom.notes) and images are not part of it.
window.RaidNoteNative=()=>{const rows={},press={},pos={},party={};
 for(const g of data)for(const r of g.rows){rows[r._id]=assignOf(r).map(x=>({s:x.s,k:x.k,t:x.t}));const p=(r._id in custom.press)?custom.press[r._id]:r._press;if(p)press[r._id]=String(p);const v=posOf(r);if(v)pos[r._id]=v;}
 for(const sl of SLOTS)party[sl]=jobOf(sl);
 const c={party,rows,press,pos};if(custom.tags&&Object.keys(custom.tags).length)c.tags=custom.tags;const st=custom.strat??STRAT;if(st)c.strat=String(st);
 return {v:1,page:window.RN_PK||IMGK.replace(/img$/,''),custom:c};};
""".replace('DUTY_VALUE',json.dumps(name.removesuffix('.html').removesuffix('-blank'))).replace('DEMO_VALUE',str(name=='m8s-tour.html').lower())
    base=html.replace(marker,bridge+"const rnShareImagesReady="+marker,1)
    return base.replace('</head>','<link rel="stylesheet" href="rn-note-share.css?v=4"><script src="rn-note-share.js?v=10" defer></script></head>',1)


def add_usage_summary(html, name):
    if name in {'google-privacy.html','usage-privacy.html','admin-stats.html','feedback.html'}:
        return html
    # 逐步導覽已拿掉（12/18）：改在頁面上第一次要做事的地方給提示。舊的 ?tour=1 網址照常打開頁面。
    html=re.sub(r'<link rel="stylesheet" href="rn-direct-guide\.css\?v=\d+"><script src="rn-direct-guide\.js\?v=\d+" defer></script>','',html)
    entry='<script src="rn-usage.js?v=5" defer></script>'   # ?v= 只是佔位：組裝最後由 asset_version.py 換成內容 hash
    html=re.sub(r'<script src="rn-usage\.js\?v=\d+" defer></script>',entry,html)
    if entry not in html and '</head>' in html:
        html=html.replace('</head>',entry+'</head>',1)
    if name in {'index.html','index-b.html','index-c.html'} and 'href="usage-privacy.html"' not in html:
        html=html.replace('</footer>',' <a href="usage-privacy.html">使用統計說明</a> <a href="feedback.html">回報問題／提建議</a></footer>',1)
    return html


FUTURE_DUTIES = ('m9s', 'm10s', 'm11s', 'm12s', 'dmu')


def public_duty_entries(html, name):
    ids='(?:'+'|'.join(FUTURE_DUTIES)+')'
    for prefix in ('gn-', ''):
        # The whole unreleased tier is absent, including its now-empty heading.
        for group,heading in (('col','colh'),('dg','dgh')):
            opening=f'<div class="{prefix+group}"><div class="{prefix+heading}">'
            if group=='dg':
                body=r'(?:<div class="'+prefix+r'dr"><span[^>]*>[^<]*</span><span[^>]*>[^<]*</span><span[^>]*><a href="'+ids+r'\.html"[^>]*>[^<]*</a></span></div>)+</div>'
            else:
                body=r'<ul>(?:(?!</ul>).)*</ul></div>'
            html=re.sub(re.escape(opening)+r'(?:<b>)?重量級(?:</b>)?<small>HEAVYWEIGHT</small></div>'+body,'',html,flags=re.S)
        # Other unreleased encounters may share a group with released ones.
        for start,end in ((r'<li><span class="'+prefix+r'code">','</li>'),(r'<div class="'+prefix+r'dr"><span class="'+prefix+r'code">','</div>')):
            html=re.sub(start+r'[^<]+</span><span[^>]*>[^<]+</span><span[^>]*><a href="'+ids+r'\.html"[^>]*>[^<]+</a></span>'+end,'',html)
    html=re.sub(r'<div class="rg">重量級</div>(?:<a href="'+ids+r'\.html"[^>]*>[^<]*</a>)+','',html)
    html=re.sub(r'<a href="'+ids+r'\.html"[^>]*>[^<]*</a>','',html)
    if name=='sched.html':
        clause='!'+json.dumps(FUTURE_DUTIES)+'.includes({var}.id)&&'
        for var in ('x','r'):
            pattern=f'RAIDS.filter({var}=>{var}.cat===c)'
            html=html.replace(pattern,f'RAIDS.filter({var}=>'+clause.replace('{var}',var)+f'{var}.cat===c)')
    if name in ('index.html','index-b.html','index-c.html'):
        codes={'M9S','M10S','M11S','M12S','DMU'}
        html=re.sub(r'(?:M9S 致命美人|M10S 極限兄弟|M11S 霸王|M12S 林德布魯姆|DMU Dancing Mad)　✦　','',html)
        def search(m):
            rows=[row for row in json.loads(m[2]) if row['c'] not in codes]
            return m[1]+json.dumps(rows,ensure_ascii=False)+';'
        html=re.sub(r'(<script>\{const D=)(\[.*?\]);',search,html)
        data=re.search(r'<script>\{const D=(\[.*?\]);',html)
        if data:
            rows=json.loads(data[1])
            counts={'sv':'savage','ex':'ex','ul':'ult','other':'other'}
            for label,key in counts.items():
                n=sum(row['k']==key for row in rows)
                html=re.sub(r'(data-duty-count="'+label+r'"><b>)\d+',lambda m:m[1]+str(n),html)
            html=re.sub(r'(data-duty-count="total"><b>)\d+',lambda m:m[1]+str(len(rows)),html)
    return html


# 舊的分享碼流程（12/18 起介面不再提）：按鈕和對話框由 rn-backup.js 拿掉，這裡把頁面裡留下的字樣一起改掉。
# 底層解碼（dec、PALT）保留一版，舊備份檔照樣讀得到。
LEGACY_BACKUP_TEXT=[
 ('aria-label="分享碼使用說明"','aria-label="說明"'),
 ('>匯出分享碼</button>','>下載備份檔</button>'),
 ('>匯入分享碼</button>','>從備份檔還原</button>'),
 ('openModal("匯出分享碼","複製下面這段文字，貼給隊友，對方按「匯入分享碼」就會套用一樣的減傷軸和職業。"','openModal("下載備份檔","下載這份筆記的備份。"'),
 ('toastMsg("已複製分享碼")','toastMsg("已複製")'),
 ('openModal("匯入分享碼","把隊友給你的分享碼貼在下面，或選擇隊友給你的檔案。下一步可以選要匯入哪些職責。"','openModal("從備份檔還原","選擇備份檔，下一步可以選要還原哪些職責。"'),
 ('toastMsg("分享碼格式不對，請確認有完整複製（開頭是 "+P2+"）",3200)','toastMsg("格式不對，請改選備份檔",3200)'),
 ('"只有勾選的職責會被換成分享碼裡的內容，沒勾的保留你目前的版本。預設勾選分享碼裡有改過的職責。"','"只有勾選的職責會被換成備份裡的內容，沒勾的保留你目前的版本。預設勾選備份裡有改過的職責。"'),
]
def legacy_backup_text(html):
    for old,new in LEGACY_BACKUP_TEXT:
        html=html.replace(old,new)
    # 「分享碼使用說明」彈窗（全隊互傳分享碼再合併的流程）：內容清空，元素留著給頁面原本的程式用
    return re.sub(r'<h4>彙整全隊減傷軸的流程</h4>.*?</ol>\s*(?:<p class="hint2">[^<]*</p>)?','',html,count=1,flags=re.S)


# 從備份檔還原（12/18）：全站入口＋筆記頁「⋯ 備份與還原」。副本代碼表在組裝時從各筆記頁產生。
# 下面兩處的 ?v= 只是佔位：組裝最後由 asset_version.py 換成內容 hash
BACKUP_TAGS='<link rel="stylesheet" href="rn-backup.css?v=2"><script src="rn-backup-pages.js?v=1" defer></script><script src="rn-backup.js?v=1" defer></script>'
def backup_pages(output):
    """副本代碼 → 頁面、儲存前綴、圖片鍵、副本名稱。自己的代碼優先；舊代碼（PALT）只在沒有頁面自己用時才對到。"""
    own,alts={},[]
    for f in sorted(output.glob('*.html')):
        if f.name in ('m8s-tour.html','necronx.html'):   # 示範頁；necronx.html 之後換成轉址頁，它的代碼由 necronx-blank 的 PALT 接手
            continue
        t=f.read_text(encoding='utf-8-sig')
        if 'id="ed-import"' not in t:
            continue
        p1=re.search(r'const P1="([^"]+)"',t);key=re.search(r'localStorage\.getItem\("([a-z0-9]+-)custom"\)',t)
        img=re.search(r'const IMGK="([^"]+)"',t);title=re.search(r'<title>([^<｜|]+)',t)
        assert p1 and key and img and title, f.name
        assert p1.group(1) not in own, (p1.group(1), f.name, own.get(p1.group(1)))
        own[p1.group(1)]={'h':f.name,'k':key.group(1),'img':img.group(1),'name':re.sub(r'\s*時間軸筆記.*$','',title.group(1)).strip()}
        alt=re.search(r'const PALT=\[([^\]]*)\]',t)
        alts+=[(c,own[p1.group(1)]) for c in re.findall(r'"([^"]+)"',alt.group(1) if alt else '')]
    pages=dict(own)
    for c,e in alts:
        pages.setdefault(c,e)
    return pages
def add_backup(html, name):
    if 'rn-backup.js' in html or '</head>' not in html:
        return html
    if 'rn-note-share.js' in html or 'class="rn-home-notes"' in html:
        return html.replace('</head>',BACKUP_TAGS+'</head>',1)
    return html


def add_context_feedback(html, name):
    feature={'sched.html':'team','pool.html':'pool','bis-check-legacy.html':'bis','bis-compare.html':'bis','bis-set.html':'bis','bis-sources.html':'bis','bis.html':'bis',
             'guides.html':'guides','note-share.html':'shared-notes','me.html':'profile'}.get(name)
    if 'id="ed-import"' in html:
        if name!='m8s-tour.html':
            feature='timeline'
        html=legacy_backup_text(html)
        for old,new in [
          ('填好後可以匯出分享碼給隊友匯入。設定只存在你自己的瀏覽器。','填好後按「分享連結」，隊友打開就能看，也可以收藏成自己的版本。'),
          ('分享碼和檔案都會帶上標籤。','下載備份檔會保留自訂標籤。'),
          ('分享碼和檔案都會帶上站位。','分享連結與備份檔都會保留站位。'),
          ('隊友匯入時一看就知道。分享碼和檔案都會帶上。','方便你之後回頭核對；下載備份檔會保留打法來源。'),
          ('分享碼只帶文字，要連圖片一起給請用「下載成檔案」。','分享連結預設帶圖；想自己備份則用「下載備份檔」。')
        ]:html=html.replace(old,new)
    feature=feature or ('home' if name in COVERS else 'timeline' if 'class="sitenav"' in html else 'other')
    trigger="  box.querySelector('.rnu-p').innerHTML=h;"
    launch_mark='class="rnu-a rn-fb-launch"'   # 比對連結本身；只比 class 名會被 CSS 選擇器誤判（userchip 有 .rn-fb-launch 的樣式）
    if trigger in html and launch_mark not in html and launch_mark.replace('"','\\"') not in html:
        link=f'<a class="rnu-a rn-fb-launch" aria-haspopup="dialog" href="feedback.html?feature={feature}">問題回報與建議</a>'
        html=html.replace(trigger,"  h+="+json.dumps(link,ensure_ascii=False)+";\n"+trigger)
    if launch_mark in html or launch_mark.replace('"','\\"') in html:
        html=re.sub(r'<footer class="rn-context-report"[^>]*>.*?</footer>','',html,flags=re.S)
    script='<script src="rn-feedback.js?v=4" defer></script>'   # ?v= 只是佔位：組裝最後由 asset_version.py 換成內容 hash
    if name!='feedback.html' and 'src="rn-feedback.js?' not in html and re.search(r'href=(?:"|\\")feedback\.html',html):
        entry=script.replace(' defer',f' data-feedback-feature="{feature}" defer')
        html=html.replace('</head>',entry+'</head>',1) if '</head>' in html else entry+html
    return html


def admin_with_site_theme(html, source):
    if 'class="rng-page rn-admin"' in html:
        return html
    theme=(source/'theme_head.html').read_text(encoding='utf-8')
    check='if(!/^(future|pixel|crystal)$/.test(k))k="future";'
    assert theme.count(check)==1
    theme=theme.replace(check,'k="future";',1)
    pref='if(t!=="light"&&t!=="dark")t="auto";'
    assert theme.count(pref)==1
    theme=theme.replace(pref,'t="dark";try{if(localStorage.getItem("rn-admin-theme")==="light")t="light"}catch(e){}',1)
    html=html.replace('<body class="rng-page">','<body class="rng-page rn-admin">',1)
    assert 'class="rng-page rn-admin"' in html
    return html.replace('</head>',theme+'<link rel="stylesheet" href="rn-admin-theme.css?v=3"></head>',1)


def site_chrome(html, source, cur, before='</head>', extra=''):
    """全站外觀：主題設定、共用導覽樣式、頂欄。筆記頁和回報頁共用這一份。"""
    from gnav import bar
    theme=(source/'theme_head.html').read_text(encoding='utf-8')
    nav_css=(source/'nav_shared.css').read_text(encoding='utf-8')
    html=html.replace(before,theme+extra+'<style>'+nav_css+'</style>'+before,1)
    body=(source/'theme_body.html').read_text(encoding='utf-8')
    html=html.replace('</body>',body+'</body>',1)
    page=bar(html,cur)
    # A read-only visit cannot initialise legacy synchronisation or an editable sheet.
    from mynotes import EDIT_JS, SYNC_JS
    assert page.count(EDIT_JS)==1 and page.count(SYNC_JS)==1
    return page.replace(EDIT_JS,'',1).replace(SYNC_JS,'',1)


def shared_note_view(html, source, output):
    # Share the sheet's styling and navigation, but never run its saved-state editor.
    sheet=(source/'m8s.html').read_text(encoding='utf-8-sig')
    base_css=re.search(r'<style>([\s\S]*?)</style>',sheet)[1]
    (output/'rn-share-timeline.css').write_text(base_css,encoding='utf-8')
    page=site_chrome(html,source,'note-share.html',before='<link rel="stylesheet" href="rn-note-share.css',extra='<link rel="stylesheet" href="rn-share-timeline.css?v=1">')
    # 我的筆記空狀態給下一步（只加連結，不動清單與刪除邏輯）
    empty_next=('<script>addEventListener("rn-shelf-ready",function(){var p=document.querySelector(".rns-library-empty");'
                'if(!p||p.querySelector("a"))return;var a=document.createElement("a");a.href="timeline-notes.html";'
                'a.className="rn-ui-button rn-ui-secondary rns-empty-next";a.textContent="選副本開始寫";p.append(document.createElement("br"),a)})</script>')
    page=page.replace('</body>',empty_next+'</body>',1)
    return re.sub(r'(?m)^[ \t]+$', '', merge_timeline_nav(page))


NAMES_TAG='<script src="rn-names.js"></script>'   # ?v= 由 asset_version.py 補上內容 hash


def with_names(html, tier_label, copy=None):
    """每一頁 <head> 一開頭載入全站名稱表（names.json → rn-names.js），頁面自己的程式才讀得到 RNNames。
    零式分組名稱還沒定案：names.json 的 tiers.cruiser.label 換掉時，頁面上的「中重量級」跟著換。
    各頁共用的說明句（names.json 的 copy）：頁面寫 <!--rn-copy:鍵名-->，這裡換成同一句；鍵名打錯或漏換就讓組裝失敗。"""
    if tier_label and tier_label!='中重量級':
        html=html.replace('中重量級',tier_label)
    html=re.sub(r'<!--rn-copy:([a-z_]+)-->',lambda m:(copy or {})[m[1]],html)
    assert '<!--rn-copy:' not in html, '頁面有沒換掉的 <!--rn-copy:…-->'
    if 'src="rn-names.js' in html:
        return html
    m=re.search(r'<head\b[^>]*>',html)
    return html[:m.end()]+NAMES_TAG+html[m.end():] if m else NAMES_TAG+html


# L12：攻略頁每張示意圖都帶一份同名箭頭 marker（id 重複）。第一份保留原 id，之後每張圖改成自己的 id，
# 圖裡的 url(#…) 一起改；沒有自帶定義的圖仍指向第一份。
def unique_svg_ids(html):
    ids=re.findall(r'<(?:marker|linearGradient|radialGradient|clipPath|pattern|filter)\b[^>]*\bid="([^"]+)"',html)
    dup={i for i in ids if ids.count(i)>1}
    if not dup:
        return html
    seen={}
    def block(m):
        s=m[0]
        for i in sorted(dup):
            if f'id="{i}"' not in s:
                continue
            n=seen.get(i,0);seen[i]=n+1
            if n==0:
                continue
            new=f'{i}-{n+1}'
            s=s.replace(f'id="{i}"',f'id="{new}"').replace(f'url(#{i})',f'url(#{new})').replace(f'href="#{i}"',f'href="#{new}"')
        return s
    return re.sub(r'<svg\b.*?</svg>',block,html,flags=re.S)


def install(source, output):
    (output/ASSET).write_bytes((source/ASSET).read_bytes())
    (output/'rn-names.js').write_bytes((source/'rn-names.js').read_bytes())
    names=json.loads((source/'names.json').read_text(encoding='utf-8'))
    tier_label,copy=names['tiers']['cruiser']['label'],names.get('copy',{})
    for name in ("note-share.html","rn-note-share.js","rn-note-share.css","rn-usage.js","admin-stats.html","rn-stats-admin.js","rn-stats-trend.css","usage-privacy.html","feedback.html","rn-feedback.js","rn-backup.js","rn-backup.css"):
        (output/name).write_bytes((source/name).read_bytes())
    share=output/'note-share.html'
    share_template=share.read_text(encoding='utf8')
    share.write_text(shared_note_view(share_template, source, output),encoding='utf8',newline='\n')
    catalog=re.sub(r'<title>.*?</title>','<title>時間軸筆記｜Raid Notes</title>',share_template,count=1)
    catalog=catalog.replace('<meta name="robots" content="noindex,nofollow">','',1)
    (output/'timeline-notes.html').write_text(shared_note_view(catalog,source,output),encoding='utf8',newline='\n')
    feedback=output/'feedback.html'
    feedback.write_text(site_chrome(feedback.read_text(encoding='utf-8'),source,'feedback.html'),encoding='utf-8',newline='\n')
    usage=output/'usage-privacy.html'  # 使用統計說明：和回報頁一樣套全站頂欄與主題（N3）
    usage.write_text(site_chrome(usage.read_text(encoding='utf-8'),source,'usage-privacy.html'),encoding='utf-8',newline='\n')
    guides=output/'guides.html'   # B3：功能導覽用全站頂欄、跟主題（assemble.py 先複製過來）
    if guides.exists():
        guides.write_text(site_chrome(guides.read_text(encoding='utf-8'),source,'guides.html'),encoding='utf-8',newline='\n')
    admin=output/'admin-stats.html'
    admin.write_text(admin_with_site_theme(admin.read_text(encoding='utf8'), source),encoding='utf8',newline='\n')
    (output/'rn-admin-theme.css').write_bytes((source/'rn-admin-theme.css').read_bytes())
    pages=backup_pages(output)
    (output/'rn-backup-pages.js').write_text('window.RN_CODE_PAGES='+json.dumps(pages,ensure_ascii=False,sort_keys=True)+';\n',encoding='utf-8',newline='\n')
    for f in sorted(output.glob('*.html')):
        t=f.read_text(encoding='utf-8-sig')
        if LINK in t or '<link rel="stylesheet" href="rn_ui.css">' in t or re.search(r'<link rel="stylesheet" href="rn_ui\.css\?v=timeline[13456]">',t):
            new=re.sub(r'<link rel="stylesheet" href="rn_ui\.css(?:\?v=timeline[134567])?">',LINK,merge_timeline_nav(t),count=1)
            new=with_names(add_backup(add_context_feedback(public_duty_entries(add_usage_summary(share_sheet_ui(new,f.name),f.name),f.name),f.name),f.name),tier_label,copy)
            new=unique_svg_ids(new)
            if new!=t:
                f.write_text(new,encoding="utf-8",newline="\n")
            continue
        new=with_names(add_backup(add_context_feedback(public_duty_entries(add_usage_summary(share_sheet_ui(apply_ui(t,f.name),f.name),f.name),f.name),f.name),f.name),tier_label,copy)
        new=unique_svg_ids(new)
        if new!=t:
            f.write_text(new,encoding='utf-8',newline='\n')
