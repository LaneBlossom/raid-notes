import re
# ---- 1. 皇冠圖示
p = 'icons.py'; s = open(p, encoding='utf8').read()
if "'crown'" not in s:
    s = s.replace(" 'star':", " 'crown': '<path d=\"M3.5 8l4.2 4.2L12 5l4.3 7.2L20.5 8l-1.8 10.5H5.3z\"/><path d=\"M5.5 21h13\"/>',\n 'star':", 1)
    open(p, 'w', encoding='utf8').write(s)

p = 'sched.html'; s = open(p, encoding='utf8').read()
def R(a, b, n=1):
    global s
    assert s.count(a) == n, (a, s.count(a)); s = s.replace(a, b)

BAR_JS = r'''
/* ===== 時間條：按住拖過去選時段（取代兩個下拉選單） ===== */
let barFull=false;
function barRange(){return barFull?[0,SPAN]:[17*60,SPAN]}
function drawBar(el,on,from,to){const [lo,hi]=barRange(),n=(hi-lo)/STEP;
  let h='<div class="tb-cells" style="--n:'+n+'">';
  for(let i=0;i<n;i++){const m=lo+i*STEP;const sel=on&&m>=from&&m<to;h+=`<span class="tb-c${sel?' on':''}${m%60===0?' hr':''}${m===1440?' mid':''}" data-m="${m}"></span>`}
  h+='</div><div class="tb-lab" style="--n:'+n+'">';
  const every=barFull?240:120;
  for(let m=lo;m<=hi;m+=60){if((m-lo)%every===0)h+=`<span style="left:${(m-lo)/(hi-lo)*100}%">${tlabel(m).slice(0,2)}</span>`}
  h+='</div>';el.innerHTML=h;el.dataset.on=on?'1':'';el.dataset.from=from;el.dataset.to=to}
/* 綁一次：pointer 拖曳 → cb(from,to) */
function bindBar(el,cb){let a=null,b=null;
  const idx=e=>{const c=el.querySelector('.tb-cells').getBoundingClientRect();const [lo,hi]=barRange(),n=(hi-lo)/STEP;
    return Math.max(0,Math.min(n-1,Math.floor((e.clientX-c.left)/c.width*n)))};
  const paint=()=>{const lo=Math.min(a,b),hi=Math.max(a,b);el.querySelectorAll('.tb-c').forEach((c,i)=>c.classList.toggle('pv',i>=lo&&i<=hi))};
  el.addEventListener('pointerdown',e=>{if(!e.target.closest('.tb-cells'))return;e.preventDefault();el.setPointerCapture(e.pointerId);a=b=idx(e);paint()});
  el.addEventListener('pointermove',e=>{if(a===null)return;const i=idx(e);if(i!==b){b=i;paint()}});
  const end=e=>{if(a===null)return;const [lo]=barRange();let s=Math.min(a,b),t=Math.max(a,b);
    // 只點一下：已經有時段就往那格延伸，沒有就從那格起算 4 小時
    if(s===t){const on=el.dataset.on==='1',f=+el.dataset.from,to=+el.dataset.to,m=lo+s*STEP;
      if(on){if(m<f)cb(m,to);else if(m>=to)cb(f,m+STEP);else{a=null;paint();return}}else cb(m,Math.min(SPAN,m+240))}
    else cb(lo+s*STEP,lo+(t+1)*STEP);a=null};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',()=>{a=null;paint()})}
'''
R("function renderTpl(){", BAR_JS + "function renderTpl(){")

# ---- 2. 每週範本：時間條
a = s.index("function renderTpl(){"); b = s.index("\n}\n", a) + 3
s = s[:a] + r'''function renderTpl(){
  const w=mine().weekly;
  $('#tpl').innerHTML=`<div class="tb-top"><span class="hint">按住拖過去選時段；點一下格子可以往那邊延伸。</span><span class="tb-pre">快速套用到勾選的日子：<button type="button" data-pre="1140|1380">19–23</button><button type="button" data-pre="1200|1440">20–24</button><button type="button" data-pre="1260|1560">21–02</button><button type="button" data-pre="0|1440">整天</button></span><label class="tb-full"><input type="checkbox" id="tbFull"${barFull?' checked':''}> 顯示整天（白天也能排）</label></div>`
   +WD.map((n,k)=>{const x=w[k];return `<div class="tbr${x.on?' on':''}"><label class="tb-d"><input type="checkbox" data-tk="${k}"${x.on?' checked':''}>週${n}</label><div class="tbar" data-bar="${k}"></div><span class="tb-t">${x.on?tlabel(x.from)+'–'+tlabelL(x.to):'沒空'}</span><select class="tb-cp" data-cp="${k}" aria-label="把週${n}複製到…"${x.on?'':' disabled'}><option value="">複製到…</option><option value="wd">平日</option><option value="we">週末</option><option value="all">每天</option></select></div>`}).join('');
  WD.forEach((_,k)=>{const el=$(`[data-bar="${k}"]`);drawBar(el,w[k].on,w[k].from,w[k].to);bindBar(el,(f,t)=>{w[k]={on:true,from:f,to:t};save();renderTpl();renderMonth();dcAuto(null)})});
}
'''.lstrip() + s[b:]
# 預設與複製
R("  const al=e.target.closest(\"[data-allday]\");",
  "  const pr=e.target.closest('[data-pre]'); if(pr){const [f,t]=pr.dataset.pre.split('|').map(Number);const w=mine().weekly;let any=false;Object.keys(w).forEach(k=>{if(w[k].on){w[k].from=f;w[k].to=t;any=true}});if(!any){toast('先勾要套用的日子');return}save();renderTpl();renderMonth();dcAuto(null);return}\n  const al=e.target.closest(\"[data-allday]\");")
R("  if(t.dataset.tk!=null){w[t.dataset.tk].on=t.checked}",
  "  if(t.dataset.tk!=null){w[t.dataset.tk].on=t.checked}\n  else if(t.id==='tbFull'){barFull=t.checked;renderTpl();if($('#dayDlg').open)drawDayBar();return}\n  else if(t.dataset.cp!=null){const src=w[t.dataset.cp],to=t.value==='wd'?[0,1,2,3,4]:t.value==='we'?[5,6]:[0,1,2,3,4,5,6];to.forEach(k=>{w[k]={on:true,from:src.from,to:src.to}})}")
# 樣式
R(".sc .allics{", r""".sc .tb-top{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin-bottom:8px}
.sc .tb-pre{font-size:.8rem;color:var(--muted);display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap}
.sc .tb-pre button{font-size:.78rem;padding:2px 9px}
.sc .tb-full{font-size:.8rem;color:var(--muted);margin-left:auto}
.sc .tbr{display:grid;grid-template-columns:4.2em 1fr 8.5em 6em;gap:8px;align-items:center;padding:4px 0}
.sc .tbr .tb-t{font-size:.82rem;font-variant-numeric:tabular-nums;color:var(--fg)}.sc .tbr:not(.on) .tb-t{color:var(--muted)}
.sc .tb-cp{font-size:.78rem;padding:3px 4px}
.sc .tbar{position:relative;touch-action:none;user-select:none;cursor:crosshair;padding-bottom:14px}
.sc .tb-cells{display:grid;grid-template-columns:repeat(var(--n),1fr);height:26px;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:color-mix(in srgb,var(--fg) 4%,transparent)}
.sc .tb-c{border-left:1px solid color-mix(in srgb,var(--line) 45%,transparent)}.sc .tb-c.hr{border-left-color:var(--line)}.sc .tb-c.mid{border-left:2px solid color-mix(in srgb,var(--fg) 40%,transparent)}
.sc .tb-c:first-child{border-left:0}
.sc .tb-c.on{background:color-mix(in srgb,#22c55e 70%,transparent)}
.sc .tb-c.pv{background:color-mix(in srgb,var(--accent,#3b82f6) 55%,transparent)}
.sc .tb-lab{position:absolute;left:0;right:0;bottom:0;height:12px;font-size:.62rem;color:var(--muted)}.sc .tb-lab span{position:absolute;transform:translateX(-50%)}
.sc .tbr:not(.on) .tbar{opacity:.75}
@media (max-width:640px){.sc .tbr{grid-template-columns:3.6em 1fr;row-gap:2px}.sc .tbr .tb-t{grid-column:2}.sc .tbr .tb-cp{grid-column:2;justify-self:start}.sc .tb-full{margin-left:0}}
.sc .leadtag{display:inline-flex;align-items:center;gap:3px;font-size:.72rem;font-weight:700;padding:1px 8px;border-radius:999px;color:#b45309;background:color-mix(in srgb,#f59e0b 18%,transparent);border:1px solid color-mix(in srgb,#f59e0b 50%,transparent)}
.sc .nm .ic-crown{color:#d97706;margin-left:3px;vertical-align:-2px}
.sc .allics{""")
R(".sc .tpl{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}", ".sc .tpl{display:block}")
R(" .sc .tpl{grid-template-columns:repeat(4,1fr)}", "")
R('<p class="hint">勾選的日子每週都會自動套用這個時間，填一次就好。</p>', '<p class="hint">勾選的日子每週都會自動套用這個時間，填一次就好；某天臨時不行，再到下面月曆點那天。</p>')

# ---- 3. 單日：時間條
R('<div class="row" id="dayTimes"><label>時間</label><select id="dFrom"></select> 到 <select id="dTo"></select> <button type="button" id="dAll">整天</button></div>',
  '<div id="dayTimes"><div class="row"><label>時間</label><b id="dLab"></b><span class="sp"></span><button type="button" id="dAll">整天</button><label class="tb-full" style="margin-left:6px"><input type="checkbox" id="dFull"> 顯示整天</label></div><div class="tbar" id="dBar"></div><select id="dFrom" hidden></select><select id="dTo" hidden></select></div>')
R("function openDay(k){", "function drawDayBar(){const f=+$('#dFrom').value,t=+$('#dTo').value;$('#dFull').checked=barFull;drawBar($('#dBar'),true,f,t);$('#dLab').textContent=tlabel(f)+' – '+tlabelL(t)}\nbindBar($('#dBar'),(f,t)=>{$('#dFrom').value=f;$('#dTo').value=t;drawDayBar()});\n$('#dFull').addEventListener('change',e=>{barFull=e.target.checked;drawDayBar()});\nfunction openDay(k){")
R("$('#dAll').addEventListener('click',()=>{$('#dFrom').value=0;$('#dTo').value=1440});", "$('#dAll').addEventListener('click',()=>{$('#dFrom').value=0;$('#dTo').value=1440;drawDayBar()});")
R("  setDayMode(o?(o.off?'off':'custom'):'tpl'); $('#dayDlg').showModal();", "  setDayMode(o?(o.off?'off':'custom'):'tpl'); if((a.from!=null&&a.from<17*60))barFull=true; drawDayBar(); $('#dayDlg').showModal();")

# ---- 4. 團長標示（不用 emoji）
R("${team().leader===db.me.id?' <span class=\"hint\">（團長）</span>':''}", "${team().leader===db.me.id?' <span class=\"leadtag\"><i class=\"ic ic-crown\"></i>團長</span>':''}")
R("<span class=\"nm\">${esc(m.ign||(m.uid===db.me.id?prof().ign:'')||m.job)}</span></div>`;",
  "<span class=\"nm\">${esc(m.ign||(m.uid===db.me.id?prof().ign:'')||m.job)}${m.uid===t.leader?'<i class=\"ic ic-crown\" title=\"團長\"></i>':''}</span></div>`;")
R("<span class=\"nm\">${esc(nameOf(m))}<small class=\"cov\">", "<span class=\"nm\">${esc(nameOf(m))}${m.uid===t.leader?'<i class=\"ic ic-crown\" title=\"團長\"></i>':''}<small class=\"cov\">")
R("'<span class=\"hint\">等團長確定</span>'", "'<span class=\"hint\"><i class=\"ic ic-crown\"></i> 等團長確定</span>'")
open(p, 'w', encoding='utf8').write(s)
print('ok')
