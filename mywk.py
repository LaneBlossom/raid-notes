# 「我的這週」總表：團練、揪團確定要打的場次放在一起
CSS = r"""
main.sc:not([data-page="me"]),main.pl{box-sizing:border-box;width:100%;max-width:1180px;padding-inline:14px}
main.sc .rn-hub-head,main.pl .rn-hub-head{margin:0 0 14px;min-width:0}
main.sc .rn-hub-head h1,main.pl .rn-hub-head h1{display:flex;align-items:center;gap:8px;margin:0 0 5px;font-size:1.35rem;line-height:1.35;color:var(--fg)}
main.sc .rn-hub-head p,main.pl .rn-hub-head p{margin:0;color:var(--muted);font-size:.9rem;line-height:1.55}
.mywk[data-mywk]{box-sizing:border-box;min-width:0;width:100%;max-width:100%}
.mywk .wd,.mywk .ev,.mywk .nt{min-width:0;overflow-wrap:anywhere}
.mywk{border:1px solid color-mix(in srgb,var(--line) 50%,var(--fg) 25%);border-radius:14px;background:var(--surface,#fff);padding:12px 14px;margin:0 0 16px}
.mywk .wh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.mywk .wh h2{margin:0;font-size:1.1rem;display:flex;align-items:center;gap:6px}
.mywk .wh .rg{font-weight:700;font-variant-numeric:tabular-nums}
.mywk .wh .sp{flex:1}
.mywk .wh button[data-wk]{font:inherit;font-size:.82rem;padding:4px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--line) 45%,var(--fg) 30%);background-color:var(--panel,var(--bg));color:var(--fg);cursor:pointer}
.mywk .wh button.now[data-wk]{background-color:color-mix(in srgb,var(--accent,var(--fg)) 12%,var(--panel,var(--bg)));border-color:var(--accent,var(--fg));font-weight:700}
.mywk .wh button[data-wk]:focus-visible{outline:2px solid var(--accent,var(--fg));outline-offset:2px}
.mywk .wh button[disabled]{opacity:.4;cursor:default}
.mywk .wg{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
@media (max-width:760px){.mywk .wg{grid-template-columns:1fr}.mywk .wd{min-height:0}.mywk .wd.none{display:none}}
.mywk .wk-empty{margin:0;padding:10px 12px;border:1px dashed color-mix(in srgb,var(--line) 60%,transparent);border-radius:10px;color:var(--muted);font-size:.85rem}
.mywk .wd{border:1px solid color-mix(in srgb,var(--line) 60%,transparent);border-radius:10px;padding:6px;min-height:88px;display:flex;flex-direction:column;gap:4px;background:color-mix(in srgb,var(--fg) 2%,transparent)}
.mywk .wd.td{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.mywk .wd.past{opacity:.55}
.mywk .wd .dh{display:flex;justify-content:space-between;font-size:.76rem;color:var(--muted);font-weight:700}
.mywk .wd.td .dh{color:var(--accent)}
.mywk .ev{display:block;text-decoration:none;color:var(--fg);border-radius:7px;padding:4px 6px;font-size:.74rem;line-height:1.35;border-left:4px solid}
.mywk .ev b{display:block;font-variant-numeric:tabular-nums;font-size:.78rem}
.mywk .ev.tm{border-left-color:#d97706;background:color-mix(in srgb,#f59e0b 12%,transparent)}
.mywk .ev.pl{border-left-color:#0d9488;background:color-mix(in srgb,#0d9488 12%,transparent)}
.mywk .ev.warn{border-left-color:#dc2626;background:color-mix(in srgb,#dc2626 10%,transparent)}
.mywk .ev.off{opacity:.55;text-decoration:line-through}
.mywk .ev .tg2{display:inline-block;font-size:.62rem;font-weight:800;padding:0 4px;border-radius:4px;background:#dc2626;color:#fff;margin-left:3px}
.mywk .nt{font-size:.68rem;color:var(--muted);padding:2px 4px;border-radius:6px;background:color-mix(in srgb,var(--fg) 6%,transparent)}
.mywk .empty{font-size:.72rem;color:var(--muted);margin-top:auto}
.mywk .lg{display:flex;gap:12px;flex-wrap:wrap;font-size:.72rem;color:var(--muted);margin-top:8px}
.mywk .lg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
"""

JS = r"""
window.RNWeek=(()=>{
const WD=['一','二','三','四','五','六','日'];
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const wdi=d=>(d.getDay()+6)%7;
const resetWeek=d=>{const x=new Date(d);x.setHours(0,0,0,0);return addD(x,-((wdi(x)+6)%7))};
// Dates/minutes in saved rows always mean Taipei, including minutes beyond 24:00.
const Taipei='Asia/Taipei';
const displayZone=()=>window.RNTimeZone?.zone||Intl.DateTimeFormat().resolvedOptions().timeZone||Taipei;
const zoneLabel=()=>window.RNTimeZone?.badge(displayZone())||(displayZone()===Taipei?'台灣時間（UTC+8）':displayZone());
const fmt=z=>new Intl.DateTimeFormat('en-CA',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const ft=fmt(Taipei),fmts=new Map([[Taipei,ft]]);
function viewFormat(){const z=displayZone();if(!fmts.has(z))fmts.set(z,fmt(z));return fmts.get(z)}
function parts(f,when){const o=Object.fromEntries(f.formatToParts(when).map(p=>[p.type,p.value]));
  return {date:`${o.year}-${o.month}-${o.day}`,clock:`${o.hour}:${o.minute}`,minutes:+o.hour*60+(+o.minute)}}
const instant=(date,m)=>Date.parse(date+'T00:00:00+08:00')+m*60000;
const at=(date,m)=>parts(viewFormat(),instant(date,m));
const viewNow=()=>parts(viewFormat(),Date.now());
function dayAxis(date,m){const a=at(date,m); return (a.date===date?'':a.date>date?'隔日 ':'前日 ')+a.clock}
const nowTaipei=(when=Date.now())=>parts(ft,when);
const parseDay=date=>{const [y,m,d]=date.split('-').map(Number);return new Date(y,m-1,d)};
const weeklyDay=n=>iso(addD(resetWeek(parseDay(nowTaipei().date)),(n+6)%7));
const weekText=date=>WD[wdi(parseDay(date))];
const dateText=date=>{const d=parseDay(date);return `週${weekText(date)} ${d.getMonth()+1}/${d.getDate()}`};
function clockEnd(a,b){return a.date===b.date?b.clock:`週${weekText(b.date)} ${b.clock}`}
function range(date,from,to){const a=at(date,from),b=at(date,to);return `${dateText(a.date)} ${a.clock}–${clockEnd(a,b)}`}
function weekRange(n,from,to){const date=weeklyDay(n),a=at(date,from),b=at(date,to);
  return `${a.date===date?'':`週${weekText(a.date)} `}${a.clock}–${clockEnd(a,b)}`}
function axis(n,m){return dayAxis(weeklyDay(n),m)}
const time={get label(){return zoneLabel()},get zone(){return displayZone()},Taipei,at,instant,nowTaipei,parseDay,range,weekRange,axis,dayAxis};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const demo=new URLSearchParams(location.search).has('demo');
let feedTeam=null,feedPool=null,feedKey='',feeding=false,lastFeed=0;
function teamData(){
  if(!demo)return feedTeam||J('raid-notes-sched');
  return J('raid-notes-sched-demo6')||J('raid-notes-sched-demo5');
}
function poolData(){
  if(window.RNPoolData)return window.RNPoolData;
  return demo?J('raid-notes-pool-demo12'):feedPool;
}
const signedCode=()=>J('raid-notes-sched')?.me?.code;
function renderHomeJoined(){
  const buckets=document.querySelectorAll('[data-home-joined]');if(!buckets.length)return;
  const code=signedCode(),ready=!!code&&feedKey===code&&!demo;
  const T=ready?feedTeam:null,P=ready?feedPool:null;
  const joined={
    fixed:Object.entries(T?.teams||{}).filter(([id,t])=>/^[\w-]+$/.test(id)&&(t.members||[]).some(m=>m.uid===T.me?.id))
      .map(([id,t])=>({name:t.name,href:'sched.html#t='+id})),
    pool:Object.entries(P?.groups||{}).filter(([id,g])=>/^[\w-]+$/.test(id)&&(g.members||[]).includes(P.me))
      .map(([id,g])=>({name:g.name,href:'pool.html#g='+id})),
  };
  buckets.forEach(el=>{
    const items=joined[el.dataset.homeJoined]||[];
    el.hidden=!items.length;
    el.innerHTML=items.length?`<div class="rn-home-joined-label">已加入 ${items.length}</div><div class="rn-home-joined-scroll">`+
      items.map(g=>`<a href="${g.href}" title="${esc(g.name)}"><span>${esc(g.name)}</span><span aria-hidden="true">→</span></a>`).join('')+'</div>':'';
  });
}
async function fetchWeek(){
  const code=signedCode();
  if(demo||!code||feeding||feedKey===code&&Date.now()-lastFeed<25000)return;
  if(feedKey!==code){feedTeam=feedPool=null;feedKey=code;lastFeed=0}
  try{
    const local=['localhost','127.0.0.1'].includes(location.hostname);
    const root=/*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();
    if(!root)return;
    const api=new URL(root);
    if(api.origin!=='https://raid-notes-api.laneblossom-dev.workers.dev'&&!(local&&['localhost','127.0.0.1'].includes(api.hostname)))return;
    feeding=true;
    const get=async path=>{const r=await fetch(api.origin+path,{cache:'no-store',headers:{Authorization:'Bearer '+code}});return r.ok?r.json():null};
    const [t,p]=await Promise.allSettled([get('/api/state'),window.RNPoolData?Promise.resolve(null):get('/api/pool')]);
    if(J('raid-notes-sched')?.me?.code!==code)return;
    if(t.status==='fulfilled'&&t.value)feedTeam=t.value;
    if(p.status==='fulfilled'&&p.value)feedPool=p.value;
    lastFeed=Date.now();
    document.querySelectorAll('[data-mywk]').forEach(render);
    renderHomeJoined();
  }catch{}finally{
    feeding=false;
    if(document.querySelector('[data-home-joined]')&&signedCode()!==code)mount();
  }
}
function events(ws,home=false){const out={},put=(date,e)=>{(out[date]=out[date]||[]).push(e)},we=iso(addD(ws,6)),wsI=iso(ws);
  const addEvent=(date,e)=>{const a=at(date,e.from),b=at(date,e.to);if(a.date>=wsI&&a.date<=we)put(a.date,{...e,start:a.clock,end:clockEnd(a,b),sort:a.minutes})};
  const sameHomeAccount=!!signedCode()&&feedKey===signedCode();
  const T=home?(sameHomeAccount?feedTeam:null):teamData();
  if(T?.me?.id){const me=T.me.id;
    Object.entries(T.teams||{}).forEach(([id,t])=>{if(!(t.members||[]).some(m=>m.uid===me))return;
      (t.conf||[]).forEach(c=>{const off=t.avail?.[me]?.ov?.[c.date]?.off;
        addEvent(c.date,{from:c.from,to:c.to,name:t.name,what:'團練',kind:'tm',off,warn:!!c.warn,href:'sched.html'+(demo?'?demo':'')+'#t='+encodeURIComponent(id)})})})}
  const Pd=home?(sameHomeAccount?feedPool:null):poolData();
  if(Pd){const me=Pd.me;
    Object.entries(Pd.groups||{}).forEach(([id,g])=>{if(!(g.members||[]).includes(me))return;
      (g.sess||[]).forEach(s=>{if(s.state!=='lock')return;if(!(s.lu||[]).some(x=>x&&x.uid===me))return;
        const off=(s.no||[]).includes(me),n=(s.lu||[]).filter(x=>x&&!(s.no||[]).includes(x.uid)).length,wait=!(s.ok||[]).includes(me)&&!off;
        addEvent(s.date,{from:s.from,to:s.from+(s.duration??120),name:g.name,what:s.rn||s.raid,kind:'pl',off,warn:n<8,wait,href:'pool.html'+(demo?'?demo':'')+'#g='+encodeURIComponent(id)})});
      const st=g.st?.[me];if(st&&st.k!=='free'){const lab={busy:'暫停',today:'今天不排',week:'這週不排'}[st.k];
        for(let i=0;i<7;i++){const d=iso(addD(ws,i));if(st.k==='busy'||d<=st.until&&(st.k!=='today'||d===st.until))(out['_n'+d]=out['_n'+d]||[]).push(lab+'（'+g.name+'）')}}})}
  return out}
let shown=null;
// 有加入任何固定團或揪團群組，「我的這週」才有東西可看
function joinedAny(){
  const T=teamData(),P=poolData();
  return !!(T?.me?.id&&Object.values(T.teams||{}).some(t=>(t.members||[]).some(m=>m.uid===T.me.id))||
    P&&Object.values(P.groups||{}).some(g=>(g.members||[]).includes(P.me)));
}
function render(el){
  const home=el.hasAttribute('data-home-week'),code=signedCode();
  if(!home){const show=joinedAny();el.hidden=!show;if(!show){el.innerHTML='';return}}
  if(home&&!demo){
    if(!code){el.innerHTML='<p>加入固定團或揪團後，這裡會列出你的場次。<a href="me.html#login">登入或建立帳號</a></p>';return}
    if(feedKey!==code||!lastFeed){
      el.innerHTML='<p role="status">正在讀取本週場次…</p>';return;
    }
    if(!feedTeam&&!feedPool){
      el.innerHTML='<p>目前讀不到本週場次。<button type="button" data-week-retry>重試</button></p>';
      el.querySelector('[data-week-retry]').onclick=()=>{lastFeed=0;mount()};return;
    }
  }
  const td=viewNow().date,now=resetWeek(parseDay(td));if(!shown)shown=now;const ws=shown,ev=events(ws,home&&!demo);
  const isNow=iso(ws)===iso(now);
  let h=`<div class="wh">${el.hasAttribute('data-home-week')?'':'<h2>我的這週</h2>'}<span class="rg">${ws.getMonth()+1}/${ws.getDate()} – ${addD(ws,6).getMonth()+1}/${addD(ws,6).getDate()}</span><span class="sp"></span><small class="rn-tz-badge">${esc(zoneLabel())}</small>
    <button type="button" data-wk="-1">◀ 上一週</button><button type="button" class="now" data-wk="0"${isNow?' disabled':''}>回到這週</button><button type="button" data-wk="1">下一週 ▶</button></div><div class="wg">`;
  let any=false,anyNote=false,days='';
  for(let i=0;i<7;i++){const d=addD(ws,i),k=iso(d),es=(ev[k]||[]).sort((a,b)=>a.sort-b.sort),ns=ev['_n'+k]||[];if(es.length)any=true;if(ns.length)anyNote=true;
    days+=`<div class="wd${k===td?' td':''}${k<td?' past':''}${es.length||ns.length?'':' none'}"><div class="dh"><span>週${WD[wdi(d)]}</span><span>${d.getMonth()+1}/${d.getDate()}</span></div>`+
      es.map(e=>`<a class="ev ${e.kind}${e.warn?' warn':''}${e.off?' off':''}" href="${e.href}"><b>${e.start}–${e.end}${e.warn?'<span class="tg2">缺人</span>':''}${e.wait?'<span class="tg2" style="background:#d97706">待確認</span>':''}</b>${esc(e.name)}・${esc(e.what)}${e.off?'（你不打）':''}</a>`).join('')+
      ns.map(n=>`<span class="nt">${esc(n)}</span>`).join('')+(es.length?'':'<span class="empty">沒有排</span>')+'</div>'}
  // 整週沒有場次也沒有狀態：收成一行，不擺 7 張空卡把下面的操作推走
  if(!any&&!anyNote){el.innerHTML=h.slice(0,-'<div class="wg">'.length)+'<p class="wk-empty">這週沒有排定的場次</p>';
    el.onclick=e=>{const b=e.target.closest('[data-wk]');if(!b)return;const n=+b.dataset.wk;shown=n===0?resetWeek(parseDay(viewNow().date)):addD(shown,7*n);render(el)};return}
  h+=days+`</div><div class="lg"><span><i style="background:#d97706"></i>固定團團練</span><span><i style="background:#0d9488"></i>揪團</span><span><i style="background:#dc2626"></i>缺人</span>${any?'':'<span>這週還沒有確定的場次</span>'}</div>`;
  el.innerHTML=h;
  el.onclick=e=>{const b=e.target.closest('[data-wk]');if(!b)return;const n=+b.dataset.wk;shown=n===0?resetWeek(parseDay(viewNow().date)):addD(shown,7*n);render(el)}}
function mount(){const els=document.querySelectorAll('[data-mywk]');els.forEach(render);renderHomeJoined();if(els.length)fetchWeek()}
for(const type of ['rn-user-changed','storage','pageshow']){
  addEventListener(type,()=>{if(document.querySelector('[data-home-joined]'))mount()});
}
addEventListener('rn-time-zone-changed',()=>{shown=null;mount()});
return {mount,render,time};})();
"""
