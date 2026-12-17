"""上方選單「我的筆記」＋編輯模式的復原／放棄。
- 我的筆記：列出這台瀏覽器編輯過的小抄（個人筆記），和你加入的團隊（哪一團、打哪本、你的職位）。
- 編輯：每次改動自動存；加「↶ 復原」「放棄這次編輯」，Ctrl+Z 也能復原。"""
import json
import gnav
from pathlib import Path

PAGES = []
for k, z, e, groups in gnav.CAT:
    for gz, ge, fights in groups:
        for code, name, links in fights:
            for h, t in links:
                if h.endswith('-guide.html'):
                    continue
                lab = h[:-5]
                key = {'m8s-blank': 'm8sb-', 'tea-blank': 'teab-', 'necronx-blank': 'necronempty-', 'seiryu-un': 'seiryuun-', 'cloud-of-darkness-chaotic': 'cloudofdarknesschaotic-', 'forked-tower-blood': 'forkedtowerblood-'}.get(lab, lab + 'b-')
                PAGES.append({'k': key, 'h': h, 'c': code, 'n': name, 'id': lab.replace('-blank', '')})
PAGES += [{'k': 'm8s-', 'h': 'm8s.html', 'c': 'M8S', 'n': '呼嘯之劍（版主筆記）', 'id': 'm8s'},
          {'k': 'tea-', 'h': 'tea.html', 'c': 'TEA', 'n': '絕亞歷山大（版主筆記）', 'id': 'tea'}]

CSS = r'''<style>
[data-cat="mine"]{--c:#a855f7}
@media (max-width:1560px){.gn-nav .gn-nen,.nav .nen{display:none}}
.nav .nzh,.nav .nen,.gn-nav .gn-nzh,.gn-nav .gn-nen,a.logo,.gn-logo{white-space:nowrap}
@media (max-width:1040px){[data-cat="mine"] .nzh,[data-cat="mine"] .gn-nzh,[data-cat="mine"] .car,[data-cat="mine"] .gn-car{display:none}}
.mn-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px 22px}
.mn-sec h4{margin:0 0 6px;font-size:.8rem;letter-spacing:.06em;color:var(--muted);display:flex;align-items:center;gap:6px}
.mn-sec h4 .ic{color:#a855f7}
.mn-it{display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:center;text-decoration:none;color:var(--fg);padding:7px 10px;border-radius:10px;border:1px solid transparent}
.rn-account-versions{display:flex;flex-wrap:wrap;gap:3px 5px;width:100%;min-width:0}.rn-account-versions a{max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rn-resume-link{display:block;width:fit-content;margin-top:8px;color:var(--accent,var(--fg));font-weight:700;font-size:.88rem}.rn-resume-note{display:block;font-size:.74rem;color:var(--muted);white-space:normal}.mn-row{display:flex;align-items:center;gap:4px}.mn-row .mn-it{flex:1;min-width:0}
.mn-del{all:unset;cursor:pointer;flex:none;font-size:1rem;line-height:1;color:var(--muted);padding:4px 7px;border-radius:8px;opacity:.55}.mn-del:hover{opacity:1;color:#dc2626;background:color-mix(in srgb,#dc2626 10%,transparent)}
.mn-del.arm{opacity:1;font-size:.72rem;font-weight:700;color:#fff;background:#dc2626}
.mn-it:hover{background:color-mix(in srgb,#a855f7 10%,transparent);border-color:color-mix(in srgb,#a855f7 35%,transparent)}
.mn-it .mn-cd{grid-row:span 2;font:700 .72rem/1 ui-monospace,monospace;padding:5px 6px;border-radius:6px;background:color-mix(in srgb,#a855f7 16%,transparent);color:var(--fg);min-width:38px;text-align:center}
.mn-it b{font-size:.9rem}.mn-it small{color:var(--muted);font-size:.74rem;grid-column:2/4}
.mn-it .mn-tg{font-size:.7rem;padding:1px 7px;border-radius:999px;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.mn-empty{color:var(--muted);font-size:.82rem;line-height:1.6;margin:2px 0;padding:6px 10px}
.mn-soon{font-size:.72rem;color:var(--muted);margin:6px 10px 0}
html[data-skin="pixel"] .mn-it,html[data-skin="pixel"] .mn-it .mn-cd{border-radius:0}
.mn-dr{border:1px solid color-mix(in srgb,#a855f7 40%,var(--line));border-radius:12px;padding:8px 12px;margin:0 0 10px}.mn-dr summary{cursor:pointer;font-weight:700}.mn-dr summary .ic{color:#a855f7}.mn-dr .mn-body{margin-top:8px;grid-template-columns:1fr}
.edhist{display:inline-flex;gap:6px;align-items:center}
.edhist small{color:var(--muted);font-size:11px}
.rn-note-sync-dialog{box-sizing:border-box;width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;color:var(--fg);background:var(--panel,var(--surface));border:1px solid var(--line);padding:16px;border-radius:12px}
.rn-note-sync-dialog [hidden]{display:none!important}.rn-note-sync-dialog::backdrop{background:#0007}
.rn-note-sync-dialog button,[data-note-sync-open]{font:inherit;min-height:32px;color:var(--fg);background:var(--chip,var(--surface));border:1px solid var(--line);border-radius:6px;padding:5px 8px;cursor:pointer}
.rn-sync-actions,.rn-sync-conflict{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.rn-sync-conflict{padding:8px 0;border-top:1px solid var(--line)}.rn-sync-conflict strong{flex-basis:100%}
@media(max-width:650px){.rn-note-sync-dialog button,[data-note-sync-open]{min-height:44px}}
</style>'''


def li(prefix=''):
    p = prefix
    return (f'<li class="{p}ni" data-cat="mine"><button type="button" class="{p}nb" aria-expanded="false" aria-controls="{p}mm-mine">'
            f'<i class="ic ic-book"></i><span class="{p}nzh">我的筆記</span><span class="{p}nen">MINE</span><span class="{p}car" aria-hidden="true"></span></button>'
            f'<div class="{p}mm" id="{p}mm-mine" role="region" aria-label="我的筆記"><div class="{p}mmi"><div class="mn-body"></div></div></div></li>')


JS = r'''<script>
(function(){
var P=__PAGES__;
function g(k){try{return localStorage.getItem(k)}catch(e){return null}}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ago(t){if(!t)return '';var d=(Date.now()-t)/1000;return d<90?'剛剛':d<3600?Math.round(d/60)+' 分鐘前':d<86400?Math.round(d/3600)+' 小時前':Math.round(d/86400)+' 天前'}
var SL={mt:'MT',st:'ST',h1:'H1',h2:'H2',d1:'D1',d2:'D2',d3:'D3',d4:'D4',team:'全隊'};
function mine(){var out=[];P.forEach(function(p){var c=null;try{c=JSON.parse(g(p.k+'custom')||'null')}catch(e){}
  var tpl=g(p.k+'tpl');var n=c?Object.keys(c.rows||{}).length+Object.keys(c.press||{}).length:0,m=c?Object.keys(c.notes||{}).length:0,o=c?Object.keys(c.pos||{}).length+Object.keys(c.tags||{}).length+(c.strat?1:0):0;
  if(!(n||m||o))return;   // 只有真的改過才算一份筆記；單純選底稿、開過頁面不算
  var bits=[];if(tpl==='author')bits.push('底稿：版主的版本');if(n)bits.push('改了 '+n+' 招');if(m)bits.push('筆記 '+m+' 則');if(o&&!n&&!m)bits.push('有改站位／標籤');
  out.push({p:p,t:+(g(p.k+'mt')||0),role:g(p.k+'role')||'team',bits:bits})});
  out.sort(function(a,b){return b.t-a.t});return out}
function resumeScope(){
  try{
    var me=JSON.parse(g('raid-notes-sched')||'null')?.me;
    if(me?.id&&/^[a-zA-Z0-9_-]{1,128}$/.test(me.id))return 'acct:'+me.id;
    return me?.code?null:'guest';
  }catch(e){return null}
}
function recordNote(){
  var here=location.pathname.split('/').pop(),scope=resumeScope(),p=P.find(function(x){return x.h===here});
  var q=new URLSearchParams(location.search);
  if(!scope||scope==='guest'&&initialScope!==scope||!p||!document.getElementById('tl')||q.has('demo')||q.has('tour')||q.has('preview')||q.has('qa')||q.has('noStats')||q.has('gearDemo'))return;
  try{
    var k='rn-resume:'+scope,previous=JSON.parse(g(k)||'{}'),views=previous.views&&typeof previous.views==='object'?previous.views:{};
    views[p.h]=Date.now();localStorage.setItem(k,JSON.stringify({last:p.h,views:views}));
  }catch(e){}
}
var initialScope=resumeScope(),versionsScope=null,versions=null,versionsAt=0,versionFlight=null;
function versionsAuth(){
  try{var me=JSON.parse(g('raid-notes-sched')||'null')?.me;return typeof me?.code==='string'?me.code:null}catch(e){return null}
}
function loadVersions(){
  var auth=versionsAuth(),scope=resumeScope();
  if(!auth||!scope||scope==='guest')return;
  if(versionsScope===scope&&(versionFlight||Date.now()-versionsAt<60000))return;
  versionsScope=scope;versions=null;versionsAt=0;
  var local=['localhost','127.0.0.1'].includes(location.hostname);
  var base=local?'http://127.0.0.1:8765':'https://raid-notes-api.laneblossom-dev.workers.dev';
  var req=fetch(base+'/api/saved-note-shares',{headers:{Authorization:'Bearer '+auth},credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'})
    .then(function(r){if(!r.ok)throw Error('saved notes');return r.json()})
    .then(function(data){
      if(versionFlight!==req||versionsAuth()!==auth||resumeScope()!==scope)return;
      versions=Array.isArray(data.notes)?data.notes.filter(function(n){return /^[a-f0-9]{36}$/.test(n?.id)&&typeof n.title==='string'&&typeof n.duty==='string'}):[];
      versionsAt=Date.now();resumeLinks();
    }).catch(function(){}).finally(function(){if(versionFlight===req)versionFlight=null});
  versionFlight=req;
}
function attachVersions(a,p,scope){
  if(!a.closest('.gn-lk'))return;
  var old=a.parentElement.querySelector('.rn-account-versions');
  var list=scope&&versionsScope===scope&&versions?versions.filter(function(n){return n.duty.replace(/-blank$/,'')===p.id}):[];
  if(!list.length){old?.remove();return;}
  var signature=JSON.stringify(list.map(function(n){return [n.id,n.title]}));
  if(old?.dataset.signature===signature)return;
  old?.remove();
  var group=document.createElement('span');group.className='rn-account-versions';group.dataset.signature=signature;
  group.setAttribute('aria-label','這個副本的帳號筆記');
  list.slice(0,3).forEach(function(n){
    var link=document.createElement('a');link.href='note-share.html?note='+n.id;link.title=n.title;link.textContent=n.title;group.append(link);
  });
  if(list.length>3){var all=document.createElement('a');all.href='note-share.html?mine=1';all.textContent='查看全部';group.append(all);}
  a.after(group);
}

function resumeLinks(){
  var scope=resumeScope(),allViews={};if(scope){try{allViews=JSON.parse(g('rn-resume:'+scope)||'{}')||{}}catch(e){}}
  var notes=mine().sort(function(a,b){return ((allViews.views||{})[b.p.h]||0)-((allViews.views||{})[a.p.h]||0)||b.t-a.t});
  var host=document.getElementById('home-note-search');
  var nav=document.querySelectorAll('.gn a[href],.gn-drawer a[href],#home-note-search a[href]');
  nav.forEach(function(a){
    if(a.classList.contains('rn-resume-link')||a.closest('.rn-account-versions'))return;
    var original=a.dataset.rnResumeOriginal||a.getAttribute('href');
    var p=P.find(function(x){return x.h===original&&!x.n.includes('（版主筆記）')});
    if(!p)return;
    attachVersions(a,p,scope);
    var saved=notes.find(function(x){return x.p.id===p.id});
    var badge=a.querySelector('.rn-resume-note');
    var plain=a.childElementCount===0&&a.textContent.trim()==='空白筆記';
    if(saved){
      a.dataset.rnResumeOriginal=original;
      if(plain){a.dataset.rnResumeText='空白筆記';a.textContent='繼續上次筆記';}
      else if(!a.dataset.rnResumeText&&!badge){badge=document.createElement('small');badge.className='rn-resume-note';badge.textContent='繼續上次筆記';a.append(badge);}
      if(a.getAttribute('href')!==saved.p.h)a.href=saved.p.h;
    }else if(a.dataset.rnResumeOriginal){
      a.href=original;
      delete a.dataset.rnResumeOriginal;
      if(a.dataset.rnResumeText){a.textContent=a.dataset.rnResumeText;delete a.dataset.rnResumeText;}
      else badge?.remove();
    }
  });
  if(!host)return;
  var last=P.find(function(x){return x.h===allViews.last}),link=host.querySelector('.rn-resume-link');
  var saved=scope&&scope.startsWith('acct:')&&allViews.saved&&/^[a-f0-9]{36}$/.test(allViews.saved.id)&&typeof allViews.saved.title==='string'?allViews.saved:null;
  if(!last&&!saved){link?.remove();return;}
  if(!link){link=document.createElement('a');link.className='rn-resume-link';host.append(link);}
  var title='回到上次看的筆記：'+(saved?saved.title:last.n),href=saved?'note-share.html?note='+saved.id:last.h;
  if(link.getAttribute('href')!==href)link.href=href;
  if(link.textContent!==title)link.textContent=title;
}
function teams(){var db=null;try{db=JSON.parse(g('raid-notes-sched')||'null')}catch(e){}if(!db||!db.me||!db.teams)return [];
  var r=[];Object.keys(db.teams).forEach(function(id){var t=db.teams[id];var m=(t.members||[]).filter(function(x){return x.uid===db.me.id})[0];if(!m)return;
    var p=P.filter(function(x){return x.id===t.raid&&!/（版主筆記）/.test(x.n)})[0];r.push({t:t,m:m,p:p,id:id})});return r}
function fill(box){
  var ms=mine(),ts=teams(),h='';
  h+='<div class="mn-sec"><h4><i class="ic ic-users"></i>團隊筆記</h4>';
  if(ts.length){ts.forEach(function(x){var slot=x.m.slot==='SUB'?'替補':x.m.slot,role=/^(MT|ST|H[12]|D[1-4])$/.test(x.m.slot)?'#'+x.m.slot.toLowerCase():'';
    h+=x.p?'<a class="mn-it" href="'+x.p.h+role+'"><span class="mn-cd">'+esc(x.p.c)+'</span><b>'+esc(x.t.name)+'</b><span class="mn-tg">'+esc(slot)+(x.m.job?' '+esc(x.m.job):'')+'</span><small>'+esc(x.p.n)+'</small></a>'
      :'<a class="mn-it" href="sched.html"><span class="mn-cd">—</span><b>'+esc(x.t.name)+'</b><span class="mn-tg">'+esc(slot)+'</span><small>還沒選要打的副本</small></a>'});
    h+='<p class="mn-soon">團隊共用編輯（團長排好、每人看到自己的職位）準備中，目前先連到這團要打的小抄。</p>'}
  else h+='<p class="mn-empty">還沒加入團隊。到<a href="sched.html">團練</a>建團或用邀請連結加入，這裡就會列出來。</p>';
  h+='</div><div class="mn-sec"><h4><i class="ic ic-user"></i>個人筆記</h4><p class="mn-soon"><a href="note-share.html?mine=1">查看帳號筆記</a></p>';
  if(ms.length)ms.slice(0,12).forEach(function(x){h+='<div class="mn-row"><a class="mn-it" href="'+x.p.h+(x.role!=='team'?'#'+x.role:'')+'"><span class="mn-cd">'+esc(x.p.c)+'</span><b>'+esc(x.p.n)+'</b><span class="mn-tg">'+(SL[x.role]||'全隊')+'</span><small>'+esc(x.bits.join('・'))+(x.t?'・'+ago(x.t):'')+'</small></a><button type="button" class="mn-del" data-del="'+x.p.k+'" title="刪除這份筆記">&times;</button></div>'});
  else h+='<p class="mn-empty">還沒有編輯過的筆記。打開任一副本的小抄按「編輯減傷」，改過的就會出現在這裡（常用的排前面）。</p>';
  h+='<p class="mn-soon">按 &times; 可以刪除；未啟用同步時，筆記只存在這台瀏覽器。'+(new URLSearchParams(location.search).has("demo")||location.pathname.endsWith("/m8s-tour.html")?"":' <button type="button" data-note-sync-open>筆記同步</button>')+'</p></div>';
  box.innerHTML=h}
function del(k){try{Object.keys(localStorage).filter(function(x){return x.indexOf(k)===0}).forEach(function(x){localStorage.removeItem(x)})}catch(e){}
  try{var q=indexedDB.open('raid-notes',1);q.onsuccess=function(){try{q.result.transaction('imgs','readwrite').objectStore('imgs').delete(k+'img')}catch(e){}}}catch(e){}}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.mn-del');if(!b)return;e.preventDefault();e.stopPropagation();
  if(!b.classList.contains('arm')){document.querySelectorAll('.mn-del.arm').forEach(function(x){x.classList.remove('arm');x.innerHTML='&times;'});b.classList.add('arm');b.textContent='確定刪除？';return}
  del(b.dataset.del);dispatchEvent(new CustomEvent("rn-note-delete",{detail:b.dataset.del}));all();if(location.pathname.indexOf(P.filter(function(p){return p.k===b.dataset.del})[0].h)>=0)location.reload()},true);
function all(){document.querySelectorAll('.mn-body').forEach(fill);resumeLinks()}
recordNote();all();var finder=document.getElementById('home-note-search');if(finder)new MutationObserver(resumeLinks).observe(finder,{childList:true,subtree:true});
function invalidateVersions(){versionsScope=null;versions=null;versionsAt=0;versionFlight=null;all();}
addEventListener('pageshow',all);addEventListener('storage',function(e){if(e.key==='raid-notes-sched'||!e.key)invalidateVersions();else all()});
addEventListener('rn-user-changed',invalidateVersions);
document.querySelectorAll('.gn [data-cat]:not([data-cat="team"]):not([data-cat="pool"]):not([data-cat="bis"]):not([data-cat="mine"]),.gn-drawer .gn-dc').forEach(function(n){
  n.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse'&&n.querySelector('.gn-lk'))loadVersions()});
  n.querySelector('.gn-nb,summary')?.addEventListener('click',loadVersions);
});addEventListener('rn-user-changed',all);addEventListener('rn-notes-changed',all);addEventListener('rn-notes-synced',all);
document.querySelectorAll('[data-cat="mine"] > button').forEach(function(b){b.addEventListener('mouseenter',all);b.addEventListener('click',all)});
})();
</script>'''.replace('__PAGES__', json.dumps(PAGES, ensure_ascii=False))

# 編輯模式：復原上一步／放棄這次編輯（小抄頁才有）
EDIT_JS = r'''<script>
(function(){
if(typeof saveCustom!=="function"||!document.getElementById("edbar"))return;
var KM=String(saveCustom).match(/"([a-z0-9]+-)custom"/);var PFX=KM?KM[1]:null;
var raw=saveCustom,cur=JSON.stringify(custom),stack=[],snap=null,muted=false;
function set(c){muted=true;custom=JSON.parse(c);cur=c;raw();muted=false;try{applyAssign()}catch(e){}render();ui()}
saveCustom=function(){var nx=JSON.stringify(custom);if(!muted&&nx!==cur){stack.push(cur);if(stack.length>80)stack.shift()}cur=nx;raw();
  if(PFX){try{localStorage.setItem(PFX+"mt",Date.now())}catch(e){}}dispatchEvent(new Event("rn-notes-changed"));ui()};
var bx=document.querySelector("#edbar .edbtns"),dn=document.getElementById("ed-done");
var w=document.createElement("span");w.className="edhist";
var u=document.createElement("button");u.type="button";u.textContent="↶ 復原";u.title="復原上一步（Ctrl+Z）";
var d=document.createElement("button");d.type="button";d.textContent="放棄這次編輯";
w.append(u,d);
function editGroup(label,items,cls){
  var group=document.createElement("div");group.className="rn-ed-group "+(cls||"");group.setAttribute("role","group");group.setAttribute("aria-label",label);
  var h=document.createElement("strong");h.textContent=label;
  var tools=document.createElement("div");tools.className="rn-ed-actions";items.filter(Boolean).forEach(function(x){tools.append(x)});
  group.append(h,tools);return group;
}
var importButton=document.getElementById("ed-import"),exportButton=document.getElementById("ed-export"),reset=document.getElementById("ed-reset"),q=document.getElementById("sop-q");
bx.append(
  editGroup("分享與備份",[importButton,exportButton,q?.closest(".sophelp")||q],"rn-ed-share"),
  editGroup("復原與重設",[w,reset],"rn-ed-history"),
  editGroup("結束編輯",[dn],"rn-ed-finish")
);bx.classList.add("rn-ed-groups");
var editorText=document.querySelector("#edbar .edtxt");
if(editorText)for(var child of editorText.childNodes)if(child.nodeType===Node.TEXT_NODE)child.textContent=child.textContent.replace("改動只存在你自己的瀏覽器。","改動會先存到這台瀏覽器。");
var tip=document.createElement("small");tip.style.cssText="display:block;margin-top:4px;color:var(--muted)";tip.textContent="每改一格都會自動存。改錯按「↶ 復原」，整個不要按「放棄這次編輯」。";
document.querySelector("#edbar .edtxt").append(tip);
function ui(){u.disabled=!stack.length;d.disabled=snap===null||snap===cur;u.style.opacity=u.disabled?.45:1;d.style.opacity=d.disabled?.45:1}
u.onclick=function(){if(stack.length)set(stack.pop())};
d.onclick=function(){if(snap===null||snap===cur)return;openModal("放棄這次編輯","會回到你按「編輯減傷」之前的樣子，這次改的都不會留下。","放棄修改",null,false,function(){stack=[];set(snap);modal.hidden=true;toastMsg("已回到編輯前的樣子")})};
var eb=document.getElementById("edit-btn");
new MutationObserver(function(){var on=eb.getAttribute("aria-pressed")==="true";if(on&&snap===null){snap=cur;stack=[];ui()}if(!on)snap=null}).observe(eb,{attributes:true,attributeFilter:["aria-pressed"]});
document.addEventListener("keydown",function(e){if(!editing)return;var t=e.target;if(t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.isContentEditable))return;
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&(e.key==="z"||e.key==="Z")){e.preventDefault();u.click()}});
addEventListener("rn-note-reload",function(e){if(PFX!==e.detail||editing)return;location.reload()});
dn.textContent="儲存並結束編輯";ui();
})();
</script>'''

SYNC_JS = "<script>" + Path(__file__).with_name("notes_sync.js").read_text(encoding="utf-8").replace("__RN_SYNC_PAGES__", json.dumps(PAGES, ensure_ascii=False)) + "</script>"
