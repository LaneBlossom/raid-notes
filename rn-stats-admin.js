(()=>{
'use strict';
const $=s=>document.querySelector(s), e=(tag,t)=>{const o=document.createElement(tag);if(t!==undefined)o.textContent=t;return o;};
const end=(['localhost','127.0.0.1'].includes(location.hostname)?'http://127.0.0.1:8765':'https://raid-notes-api.laneblossom-dev.workers.dev')+'/api/usage-summary';
const auth=()=>{try{return JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me?.code}catch{return ''}};
async function api(path='',body){
 const r=await fetch(end+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+auth(),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json().catch(()=>null);if(!r.ok||!d)throw Error(d?.error||'暫時無法讀取數據。');return d;
}
const labels={home:'首頁',timeline:'時間軸筆記',team:'固定團',pool:'揪團',bis:'BiS 健檢',guides:'功能導覽',profile:'個人設定','shared-notes':'共享／收藏筆記'};
const n=x=>Number(x||0).toLocaleString('zh-TW');
function table(headers,rows){const wrap=e('div');wrap.className='stats-table';const t=e('table'),head=e('thead'),hr=e('tr'),body=e('tbody');headers.forEach(k=>{const h=e('th',k);h.scope='col';hr.append(h)});head.append(hr);for(const row of rows){const tr=e('tr');row.forEach(v=>tr.append(e('td',v)));body.append(tr);}t.append(head,body);wrap.append(t);return wrap;}

const flowNames={note_share:'發布筆記連結',gear_photo:'從截圖帶入裝備'};
const periodNames={hour:'每小時',day:'每天',month:'每月'};
const metricNames={opens:'前景使用頁次',browsers:'活躍瀏覽器',seconds:'前景秒數',errors:'錯誤次數'};
function trendUI(data){
 const area=e('section'),widget=e('div'),form=e('form');area.append(e('h2','使用趨勢'));
 const select=(name,items,selected)=>{const l=e('label',name),s=e('select');s.setAttribute('aria-label',name);for(const [k,t] of Object.entries(items)){const o=e('option',t);o.value=k;o.selected=k===selected;s.append(o);}l.append(' ',s);form.append(l);return s;};
 const period=select('期間',periodNames,data.grain||'day'),feature=select('功能',{all:'全部功能',...labels},data.feature||'all');
 const metric=select('指標',metricNames,'opens');area.append(form,widget);form.onsubmit=ev=>ev.preventDefault();
 let current=data,rev=0;
 function draw(){
  widget.replaceChildren();
  const explanation=period.value==='hour'?'台灣時間，近 24 小時。只有新追蹤開始後有資料的時段會列出。':period.value==='month'?'近六個月。活躍瀏覽器以「瀏覽器日」加總，同一個瀏覽器不同天會各算一次。':'台灣日期，近 30 天。活躍瀏覽器不是獨立玩家；同一人換裝置會分開計。';
  widget.append(e('p',explanation));
  if(!current.trend?.length){widget.append(e('p','這個範圍目前還沒有紀錄。'));return;}
  const key=metric.value,max=Math.max(1,...current.trend.map(r=>Number(r[key]||0)));
  const chart=e('ol');chart.className='stats-bars';chart.setAttribute('aria-label',periodNames[period.value]+' '+metricNames[key]);
  for(const r of current.trend){
   const value=Number(r[key]||0),li=e('li'),bar=e('span');bar.className='stats-bar';bar.setAttribute('aria-hidden','true');
   const fill=e('i');fill.style.width=Math.min(100,value/max*100)+'%';bar.append(fill);
   li.append(e('span',r.day.replace('T',' ')),bar,e('strong',n(value)));chart.append(li);
  }
  const dataTable=e('details');dataTable.append(e('summary','查看表格'),table(['時間','活躍瀏覽器','使用頁次','前景秒數','錯誤'],current.trend.map(r=>[r.day.replace('T',' '),n(r.browsers),n(r.opens),n(r.seconds),n(r.errors)])));
  widget.append(chart,dataTable);
 }
 async function refresh(){const id=++rev;widget.replaceChildren(e('p','讀取趨勢…'));try{const p=new URLSearchParams({grain:period.value});if(feature.value!=='all')p.set('feature',feature.value);const next=await api('?'+p);if(id===rev){current=next;draw();}}catch(err){if(id===rev)widget.replaceChildren(e('p',err.message));}}
 period.onchange=feature.onchange=refresh;metric.onchange=()=>{if(widget.querySelector('.stats-bars'))draw()};draw();return area;
}
function flowUI(info){
 const f=e('section');f.append(e('h2','流程卡點與錯誤'),e('p','確定失敗和沒有完成分開算。沒有完成可能是看完離開、沒選到合適的裝或網路中斷，不直接當成 Bug。'));
 const recorded=new Map((info.flows||[]).map(x=>[x.flow,x]));
 const data=Object.entries(flowNames).map(([key,label])=>{const x=recorded.get(key)||{started:0,done:0,failed:0};return [label,n(x.started),n(x.done),n(x.failed),n(Math.max(0,x.started-x.done-x.failed))];});
 f.append(table(['流程（近 14 天）','開始','完成','確定失敗','未看到完成'],data));
 if(info.features.length){const err=e('details');err.append(e('summary','查看各功能的錯誤類型'),table(['功能','程式執行','非同步','操作失敗'],info.features.map(r=>[labels[r.feature]||r.feature,n(r.script_errors),n(r.async_errors),n(r.task_errors)])));f.append(err);}
 return f;
}
function directory(){
 let exact=false, initiated=false;
 const d=e('details'),form=e('form'),kind=e('select'),query=e('input'),go=e('button','查詢'),results=e('div'),msg=e('p'),nav=e('nav');
 d.className='directory';d.append(e('summary','查玩家 ID／固定團成員'),form,msg,results,nav);
 kind.setAttribute('aria-label','查詢類型');kind.append(new Option('玩家 ID','players'),new Option('固定團','teams'));
 query.type='search';query.maxLength=64;query.autocomplete='off';query.setAttribute('aria-label','玩家 ID 或團名');
 go.type='submit';form.append(kind,query,go);msg.setAttribute('role','status');nav.setAttribute('aria-label','名冊換頁');
 let rev=0;
 async function show(page=0){
   const id=++rev,teams=kind.value==='teams';
   query.placeholder=teams?'輸入團名，留空看全部':'輸入遊戲 ID，留空看全部';
   results.replaceChildren();nav.replaceChildren();msg.textContent='查詢中…';
   try{
     const {rows,more}=await api('/directory',{kind:kind.value,query:query.value,page,exact});if(id!==rev)return;
     msg.textContent=rows.length?(teams?'展開團名查看團員。':'僅列已填遊戲 ID 的帳號，同名不代表同一人。最近驗證請求以台灣時間顯示到小時，可能含背景更新，不代表正在使用網站。'):'找不到符合的資料。';
     for(const row of rows){
       const item=e('article');results.append(item);
       if(!teams){
         item.append(e('strong',row.ign),e('span',row.world?' · '+row.world:''));
         const metadata=e('p');metadata.className='directory-meta';metadata.textContent='註冊 '+(row.registeredDay||'—')+'　·　最近驗證請求 '+(row.recentHour?row.recentHour.replace('T',' ')+':00 時段':'尚無註冊後紀錄');item.append(metadata);
         const links=e('div');links.className='directory-links';
         for(const t of row.teams||[])links.append(jump('teams',t.name,t.name+' · '+t.slot));
         item.append(links.childElementCount?links:e('div','沒有固定團紀錄'));continue;
       }
       const team=e('details');team.append(e('summary',row.name+' · '+row.members.length+' 人'));item.append(team);
       if(exact)team.open=true;
       if(!row.members.length)team.append(e('p','目前沒有團員。建立固定團後，第一位玩家選定位並加入前，人數會是 0。'));
       for(const m of row.members){
         const line=e('div');line.className='directory-links';
         line.append(e('span',[m.slot,m.leader?'團長':''].filter(Boolean).join(' · ')));
         line.append(m.profile?jump('players',m.profile,m.ign||m.profile):e('span',m.ign||'未設定 ID'));team.append(line);
       }
     }
     if(page||more){
       const prev=e('button','上一頁'),next=e('button','下一頁');prev.disabled=!page;next.disabled=!more;
       prev.onclick=()=>show(page-1);next.onclick=()=>show(page+1);nav.append(prev,e('span','第 '+(page+1)+' 頁'),next);
     }
   }catch(err){if(id===rev)msg.textContent=err.message;}
 }
 function navigate(type,value='',move=true){
   exact=Boolean(value);kind.value=type;query.value=value;initiated=true;d.open=true;show();
   if(move){d.querySelector('summary').focus();d.scrollIntoView({block:'nearest'});}
 }
 function jump(type,value,label){
   const b=e('button',label);b.type='button';b.className='directory-jump';
   const tip=e('span',(type==='teams'?'查看固定團：':'查玩家 ID：')+value);tip.className='directory-tip';tip.setAttribute('aria-hidden','true');
   b.setAttribute('aria-label',tip.textContent);b.append(tip);b.onclick=()=>navigate(type,value);
   return b;
 }
 query.oninput=()=>{exact=false;rev++;results.replaceChildren();nav.replaceChildren();msg.textContent='按 Enter 或「查詢」更新結果。'};
 form.onsubmit=ev=>{ev.preventDefault();exact=false;show()};kind.onchange=()=>navigate(kind.value,'',false);
 d.ontoggle=()=>{if(d.open){if(!initiated)show();}else{initiated=false;exact=false;rev++;query.value='';results.replaceChildren();nav.replaceChildren();msg.textContent='';}};
 return {element:d,navigate};
}
async function load(){
 const root=$('#statsRoot'), status=$('#statsStatus');root.replaceChildren();
 if(!auth()){status.textContent='請先以網站管理員帳號登入。';const l=e('a','到個人設定登入');l.href='me.html#login';root.append(l);return;}
 try{
  const access=await api('/access');
  if(!access.admin){
   if(!access.canSetup){status.textContent='這個帳號沒有後台數據權限。';return;}
   status.textContent='第一次啟用：登入網站管理員帳號，再輸入後台啟用碼。啟用碼不是個人同步碼。';
   const f=e('form'),l=e('label','後台啟用碼'),i=e('input'),b=e('button','啟用');i.type='password';i.autocomplete='off';i.required=true;l.append(i);b.type='submit';f.append(l,b);root.append(f);
   f.onsubmit=async ev=>{ev.preventDefault();b.disabled=true;try{await api('/activate',{code:i.value});i.value='';await load();}catch(err){status.textContent=err.message;b.disabled=false;}};
   return;
  }
  const info=await api();status.textContent='最近 14 天（台灣日期）｜'+info.from+' 至 '+info.today;
  const a=e('section');a.append(e('h2','網站目前規模'));const cards=e('div'),lookup=directory();cards.className='stats-kpis';
  for(const [label,v,type,hint] of [['已註冊帳號',info.top.accounts,'players','查玩家 ID'],['固定團',info.top.teams,'teams',info.top.emptyTeams?'看團員 · '+n(info.top.emptyTeams)+' 團尚無團員':'看團名與團員'],['揪團群組',info.top.groups,null,'']]){
   const c=e(type?'button':'div');c.append(e('strong',n(v)),e('span',label));
   if(type){c.type='button';c.className='stats-directory-card';c.append(e('small',hint));c.onclick=()=>lookup.navigate(type);}
   cards.append(c);
  }
  a.append(cards,lookup.element);
  const b=e('section');b.append(e('h2','各功能用量（近 14 天）'),e('p','前景秒數只計前景操作。每瀏覽器日平均把同一瀏覽器同一天的多次開啟合起來；使用不同裝置不會合併成同一玩家。'));
  b.append(info.features.length?table(['功能','今天活躍瀏覽器','開啟','每次平均秒數','每瀏覽器日平均秒數','錯誤'],info.features.map(r=>[labels[r.feature]||r.feature,n(r.today_browsers),n(r.opens),n(Math.round(r.seconds/Math.max(1,r.opens))),n(Math.round(r.seconds/Math.max(1,r.browser_days))),n(r.errors)])):e('p','剛開始收集，還沒有使用紀錄。'));
  const inbox=e('section');root.append(a,trendUI(info),b,flowUI(info),inbox);
  if(window.RaidNotesFeedback?.mount)window.RaidNotesFeedback.mount(inbox,api);else inbox.append(e('h2','站內回報'),e('p','收件匣目前無法載入。'));
 }catch(error){status.textContent=error.message;}
}
window.addEventListener('storage',ev=>{if(ev.key==='raid-notes-sched'||ev.key===null){let prior;try{prior=JSON.parse(ev.oldValue)?.me?.code}catch{}if(!ev.key||prior!==auth())location.reload()}});
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
load();
})();
