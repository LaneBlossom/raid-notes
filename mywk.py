# 「我的這週」總表：團練、揪團確定要打的場次放在一起
CSS = r"""
.mywk{border:1px solid color-mix(in srgb,var(--line) 50%,var(--fg) 25%);border-radius:14px;background:var(--surface,#fff);padding:12px 14px;margin:0 0 16px}
.mywk .wh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.mywk .wh h2{margin:0;font-size:1.1rem;display:flex;align-items:center;gap:6px}
.mywk .wh .rg{font-weight:700;font-variant-numeric:tabular-nums}
.mywk .wh .sp{flex:1}
.mywk .wh button{font:inherit;font-size:.82rem;padding:4px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--line) 45%,var(--fg) 30%);background:color-mix(in srgb,var(--fg) 5%,var(--surface,#fff));color:var(--fg);cursor:pointer}
.mywk .wh button.now{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:700}
.mywk .wh button[disabled]{opacity:.4;cursor:default}
.mywk .wg{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
@media (max-width:760px){.mywk .wg{grid-template-columns:1fr}}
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
const mon=d=>{const x=new Date(d);x.setHours(0,0,0,0);return addD(x,-wdi(x))};
const tl=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
/* 團練：有雲端資料用雲端，沒有就用試用版 */
function teamData(){for(const k of ['raid-notes-sched','raid-notes-sched-demo6','raid-notes-sched-demo5']){const d=J(k);if(d&&d.teams&&Object.values(d.teams).some(t=>(t.members||[]).some(m=>m.uid===d.me?.id)))return d}return null}
function poolData(){for(const k of ['raid-notes-pool','raid-notes-pool-demo12']){const d=J(k);if(d&&d.groups)return d}return null}
function events(ws){const out={},put=(date,e)=>{(out[date]=out[date]||[]).push(e)},we=iso(addD(ws,6)),wsI=iso(ws);
  const T=teamData();
  if(T){const me=T.me.id,ov=(T.users?.[me]?.ov)||{};
    Object.entries(T.teams).forEach(([id,t])=>{if(!(t.members||[]).some(m=>m.uid===me))return;
      (t.conf||[]).forEach(c=>{if(c.date<wsI||c.date>we)return;const off=ov[c.date]&&ov[c.date].off;
        put(c.date,{from:c.from,to:c.to,name:t.name,what:'團練',kind:'tm',off,warn:!!c.warn,href:'sched.html#t='+id})})})}
  const Pd=poolData();
  if(Pd){const me=Pd.me;
    Object.entries(Pd.groups).forEach(([id,g])=>{if(!(g.members||[]).includes(me))return;
      (g.sess||[]).forEach(s=>{if(s.state!=='lock'||s.date<wsI||s.date>we)return;if(!(s.lu||[]).some(x=>x&&x.uid===me))return;
        const off=(s.no||[]).includes(me),n=(s.lu||[]).filter(x=>x&&!(s.no||[]).includes(x.uid)).length,wait=!(s.ok||[]).includes(me)&&!off;
        put(s.date,{from:s.from,to:s.from+120,name:g.name,what:s.rn||s.raid,kind:'pl',off,warn:n<8,wait,href:'pool.html#g='+id})});
      const st=g.st?.[me];if(st&&st.k!=='free'){const lab={busy:'暫停',today:'今天不排',week:'這週不排'}[st.k];
        for(let i=0;i<7;i++){const d=iso(addD(ws,i));if(st.k==='busy'||d<=st.until&&(st.k!=='today'||d===st.until))(out['_n'+d]=out['_n'+d]||[]).push(lab+'（'+g.name+'）')}}})}
  return out}
let shown=null;
function render(el){const now=mon(new Date());if(!shown)shown=now;const ws=shown,ev=events(ws),td=iso(new Date());
  const isNow=iso(ws)===iso(now);
  let h=`<div class="wh"><h2>我的這週</h2><span class="rg">${ws.getMonth()+1}/${ws.getDate()} – ${addD(ws,6).getMonth()+1}/${addD(ws,6).getDate()}</span><span class="sp"></span>
    <button type="button" data-wk="-1">◀ 上一週</button><button type="button" class="now" data-wk="0"${isNow?' disabled':''}>回到這週</button><button type="button" data-wk="1">下一週 ▶</button></div><div class="wg">`;
  let any=false;
  for(let i=0;i<7;i++){const d=addD(ws,i),k=iso(d),es=(ev[k]||[]).sort((a,b)=>a.from-b.from),ns=ev['_n'+k]||[];if(es.length)any=true;
    h+=`<div class="wd${k===td?' td':''}${k<td?' past':''}"><div class="dh"><span>週${WD[i]}</span><span>${d.getMonth()+1}/${d.getDate()}</span></div>`+
      es.map(e=>`<a class="ev ${e.kind}${e.warn?' warn':''}${e.off?' off':''}" href="${e.href}"><b>${tl(e.from)}–${tl(e.to)}${e.warn?'<span class="tg2">缺人</span>':''}${e.wait?'<span class="tg2" style="background:#d97706">待確認</span>':''}</b>${esc(e.name)}・${esc(e.what)}${e.off?'（你不打）':''}</a>`).join('')+
      ns.map(n=>`<span class="nt">${esc(n)}</span>`).join('')+(es.length?'':'<span class="empty">沒有排</span>')+'</div>'}
  h+=`</div><div class="lg"><span><i style="background:#d97706"></i>固定團團練</span><span><i style="background:#0d9488"></i>揪團</span><span><i style="background:#dc2626"></i>缺人</span>${any?'':'<span>這週還沒有確定的場次</span>'}</div>`;
  el.innerHTML=h;
  el.onclick=e=>{const b=e.target.closest('[data-wk]');if(!b)return;const n=+b.dataset.wk;shown=n===0?mon(new Date()):addD(shown,7*n);render(el)}}
function mount(){document.querySelectorAll('[data-mywk]').forEach(render)}
return {mount,render};})();
"""
