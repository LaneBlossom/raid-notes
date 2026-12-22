(()=>{
'use strict';
const $=s=>document.querySelector(s), e=(tag,t)=>{const o=document.createElement(tag);if(t!==undefined)o.textContent=t;return o;};
const end=(['localhost','127.0.0.1'].includes(location.hostname)?'http://127.0.0.1:8765':'https://raid-notes-api.laneblossom-dev.workers.dev')+'/api/usage-summary';
const auth=()=>{try{return JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me?.code}catch{return ''}};
async function api(path='',body){
 const r=await fetch(end+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+auth(),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json().catch(()=>null);if(!r.ok||!d)throw Error(d?.error||'暫時無法讀取數據。');return d;
}
const labels={home:'首頁',timeline:'時間軸筆記',team:'固定團',pool:'揪團',bis:'BiS 配裝',guides:'功能導覽',profile:'個人設定','shared-notes':'共享／收藏筆記'};
const n=x=>Number(x||0).toLocaleString('zh-TW');
function table(headers,rows){const wrap=e('div');wrap.className='stats-table';const t=e('table'),head=e('thead'),hr=e('tr'),body=e('tbody');headers.forEach(k=>{const h=e('th',k);h.scope='col';hr.append(h)});head.append(hr);for(const row of rows){const tr=e('tr');row.forEach(v=>tr.append(e('td',v)));body.append(tr);}t.append(head,body);wrap.append(t);return wrap;}

const flowNames={note_share:'發布筆記連結',gear_photo:'從截圖帶入裝備'};
const periodNames={day:'30 天・按日',hour:'單日・按小時',month:'半年・按月'};
const metricNames={browsers:'活躍瀏覽器',opens:'使用頁次',seconds:'前景秒數',errors:'錯誤次數'};
function slots(info){
 const list=[],rows=new Map(info.trend.map(r=>[r.day,r]));
 const cursor=new Date(info.from.slice(0,10)+'T00:00:00Z');
 if(info.grain==='month')cursor.setUTCDate(1);
 for(let i=0;i<30;i++){
  const day=cursor.toISOString().slice(0,10);
  if(day>info.date)break;
  const stamp=info.grain==='hour'?day+'T'+String(i).padStart(2,'0'):info.grain==='month'?day.slice(0,7):day;
  const label=info.grain==='hour'?stamp.slice(-2):info.grain==='month'?stamp.slice(2).replace('-','/'):day.slice(5).replace('-','/');
  const missing=stamp<info.oldHour?'已過保留期限':stamp>info.currentHour?'尚未到達':'無紀錄';
  list.push({stamp,label,row:rows.get(stamp),missing:info.grain==='hour'?missing:'無紀錄'});
  if(info.grain==='hour'){if(i===23)break;}
  else if(info.grain==='month')cursor.setUTCMonth(cursor.getUTCMonth()+1);
  else cursor.setUTCDate(cursor.getUTCDate()+1);
 }
 return list;
}
const audiences={all:'全部訪客',guest:'未登入時使用',signed_in:'登入後使用',unknown:'未分類（舊紀錄）'};
function rankingUI(info){
 const block=e('div'),rank=info.ranking;
 block.className='trend-rank';
 block.append(e('h3',info.date+' 全站功能排行 · '+(audiences[info.audience]||audiences.all)));
 if(!rank.length){block.append(e('p','當天沒有使用紀錄。'));return block;}
 const best=rank.filter(r=>r.browsers===rank[0].browsers);
 const lead=best.length>2?best.length+' 個功能並列':best.map(r=>labels[r.feature]).join('、')+(best.length>1?' 並列':'');
 block.append(e('strong',lead+'第一 · '+n(best[0].browsers)+' 個活躍瀏覽器'));
 block.append(table(['功能','瀏覽器','頁次','平均前景／頁次','錯誤'],rank.map(r=>[labels[r.feature],n(r.browsers),n(r.opens),n(Math.round(r.seconds/r.opens))+' 秒',n(r.errors)])));
 return block;
}
// 已知混進統計的測試（正式資料唯讀查過）。資料不刪，只在看數字的地方標出來；之後的自動化瀏覽器前後端都不再計入。
const KNOWN_TESTS=[{day:'2026-12-19',text:'12/19 的 BiS 頁有約 34 次開頁是自動測試（2 個瀏覽器、前景都是 0 秒），當天的開頁數和 BiS 用量會偏高。'}];
function knownTests(){const p=e('p','已知的測試紀錄：'+KNOWN_TESTS.map(x=>x.text).join(' ')+'之後自動化瀏覽器（無頭 Chrome 等）不再計入。');p.className='stats-known-tests';return p;}
function trendUI(data){
 const area=e('section'),widget=e('div'),form=e('form');
 area.id='stats-trend';area.className='stats-trend';area.append(e('h2','使用趨勢'),knownTests());
 const select=(name,items,selected)=>{const l=e('label',name),s=e('select');s.setAttribute('aria-label',name);for(const [k,t] of Object.entries(items)){const o=e('option',t);o.value=k;o.selected=k===selected;s.append(o);}l.append(' ',s);form.append(l);return s;};
 const period=select('期間',periodNames,data.grain||'day');
 const date=e('input'),dateText=e('span'),dateLabel=e('label');
 date.type='date';date.required=true;date.max=data.today;date.min=data.firstRecordedDay||data.cutoff;date.value=data.date||data.today;
 dateLabel.append(dateText,date);form.append(dateLabel);
 const feature=select('功能',{all:'全部功能',...labels},data.feature||'all');
 const audience=select('使用身分',audiences,data.audience||'all');
 const metric=select('指標',metricNames,'browsers');
 area.append(form,widget);form.onsubmit=ev=>ev.preventDefault();
 let current=data,rev=0;
 if(data.firstRecordedDay===data.today&&data.grain==='day')period.value='hour';
 function caption(){dateText.textContent=period.value==='hour'?'台灣日期':'截至（台灣）';}
 function draw(){
  widget.replaceChildren();caption();
  if(!current?.ranking){widget.append(e('p','統計服務更新中，請稍後重新整理。'));return;}
  const {grain,date:day,from,trend}=current,key=metric.value;
  const since=e('p',current.firstRecordedDay?'最早紀錄（台灣）：'+current.firstRecordedDay:'目前沒有使用紀錄。');since.className='trend-range';widget.append(since);
  const valueName=grain==='month'&&key==='browsers'?'瀏覽器日':metricNames[key];
  const range=grain==='hour'?day:from+' 至 '+day;
  const title=e('h3',range+' · '+(labels[current.feature]||'全部功能')+' · '+(audiences[current.audience]||audiences.all)+' · '+valueName);
  widget.append(title);
  if(trend.length){
   const peak=Math.max(...trend.map(r=>r[key])),ties=trend.filter(r=>r[key]===peak);
   const stamp=s=>s.replace('T',' ')+(grain==='hour'?':00':'');
   const line=e('div');line.className='trend-readout';
   const tip=e('span',grain==='day'?'點日期看當天各功能與時段':'');
   const best=grain==='day'&&key==='browsers'?'最活躍日':'最高點';
   line.append(e('strong',peak?best+' '+stamp(ties[0].day)+(ties.length>1?' 等 '+ties.length+' 個時段並列':'')+' · '+n(peak):'有紀錄的時段皆為 0'),tip);
   const chart=e('div');chart.className='trend-chart';chart.setAttribute('role','group');chart.setAttribute('aria-label',title.textContent);
   for(const {label,stamp:id,row,missing} of slots(current)){
    const actionable=grain==='day'&&!!row;
    const col=e(actionable?'button':'span'),bar=e('i'),amount=e('b',row?n(row[key]):'–');
    const detail=stamp(id)+' · '+(row?valueName+' '+n(row[key]):missing);
    col.title=detail;col.setAttribute('aria-label',detail+(actionable?'，查看單日':''));
    if(row&&row[key]===peak&&peak)col.className='is-peak';
    if(actionable)col.onclick=()=>{period.value='hour';date.value=id;date.focus({preventScroll:true});refresh()};
    bar.style.height=(row&&peak?100*row[key]/peak:0)+'%';
    col.append(amount,bar,e('small',label));chart.append(col);
   }
   const dataTable=e('details');
   dataTable.append(e('summary','查看完整數值'),table(['時間',grain==='month'?'瀏覽器日':'活躍瀏覽器','使用頁次','前景秒數','錯誤'],trend.map(r=>[stamp(r.day),n(r.browsers),n(r.opens),n(r.seconds),n(r.errors)])));
   widget.append(line,chart,dataTable);
   requestAnimationFrame(()=>{if(chart.isConnected)chart.scrollLeft=chart.scrollWidth-chart.clientWidth;});
  }else widget.append(e('p',grain==='hour'&&day<current.oldHour.slice(0,10)?'逐時資料已過期，仍可查看下方的單日排行。':'所選範圍沒有紀錄。'));
  const notes=['活躍瀏覽器不等於玩家人數。'];
  if(grain==='month')notes.push('跨日分開計算，最後一個月只算到所選日期。');
  if(grain==='hour')notes.push('逐時僅保留最近 72 小時，跨時段的頁次會分開計算。');
  if(trend.length)notes.push('「–」代表沒有紀錄，不當作 0。');
  const cohorts=new Map((current.cohorts||[]).map(r=>[r.audience,r.browsers]));
  const summary=e('div');summary.className='trend-rank';
  summary.append(e('h3',day+' · 活躍瀏覽器概況'),table(['使用時的身分','瀏覽器'],['guest','signed_in','unknown'].map(k=>[audiences[k],cohorts.has(k)?n(cohorts.get(k)):'無紀錄'])),e('p','同一瀏覽器可先未登入、之後登入，因此可能在兩組各算一次。未登入不等於沒有帳號。未分類是無法辨識登入狀態的舊紀錄。'));
  widget.append(e('p',notes.join('')),summary,rankingUI(current));
 }
 async function refresh(){
  const id=++rev;current=null;caption();
  if(!date.validity.valid){widget.replaceChildren(e('p','請選 '+date.min+' 至 '+date.max+' 之間的日期。'));return;}
  widget.replaceChildren(e('p','讀取趨勢…'));
  try{
   const p=new URLSearchParams({grain:period.value,date:date.value});
   if(feature.value!=='all')p.set('feature',feature.value);
   if(audience.value!=='all')p.set('audience',audience.value);
   const next=await api('?'+p);
   if(id===rev){current=next;date.min=next.firstRecordedDay||next.cutoff;date.max=next.today;draw();}
  }catch(err){
   if(id!==rev)return;
   const retry=e('button','重試');retry.onclick=refresh;widget.replaceChildren(e('p',err.message),retry);
  }
 }
 period.onchange=feature.onchange=audience.onchange=date.onchange=refresh;metric.onchange=()=>{if(current)draw()};if(period.value===data.grain)draw();else refresh();return area;
}
function flowUI(info){
 const f=e('section');f.append(e('h2','流程卡點與錯誤'),e('p','確定失敗和沒有完成分開算。沒有完成可能是看完離開、沒選到合適的裝或網路中斷，不直接當成 Bug。'));
 const recorded=new Map((info.flows||[]).map(x=>[x.flow,x]));
 const data=Object.entries(flowNames).map(([key,label])=>{const x=recorded.get(key)||{started:0,done:0,failed:0};return [label,n(x.started),n(x.done),n(x.failed),n(Math.max(0,x.started-x.done-x.failed))];});
 f.append(table(['流程（近 14 天）','開始','完成','確定失敗','未看到完成'],data));
 if(info.features.length){const err=e('details');err.append(e('summary','查看各功能的錯誤類型'),table(['功能','程式執行','非同步','操作失敗'],info.features.map(r=>[labels[r.feature]||r.feature,n(r.script_errors),n(r.async_errors),n(r.task_errors)])));f.append(err);}
 return f;
}
// A1～A3、A7：上線後先看的四張卡。資料只有次數和位置，沒有帳號或內容。
const outcomeNames={ok:'成功',conflict:'版本衝突',notes_rate:'撞每日上限',notes_quota:'撞總數上限',bis_rate:'撞每日上限',bis_quota:'撞總數上限',bis_share_rate:'撞短連結上限',closed:'已關閉',bad:'格式錯誤',auth:'沒登入／無權限',notfound:'找不到',rate:'太頻繁',error:'伺服器錯誤',other:'其他'};
const routeNames={'PUT personal-notes/:id':'筆記同步（上傳）','GET personal-notes/:id':'筆記同步（下載）','POST note-shares':'發布分享連結','GET note-shares/:id':'打開分享連結','POST note-shares/:id/save':'收藏分享筆記'};
const pct=(a,b)=>b?Math.round(1000*a/b)/10+'%':'—';
const avg=(x,d)=>d?(Math.round(10*x/d)/10).toLocaleString('zh-TW'):'0';
function arrow(before,after){if(after>before)return ' ↑';if(after<before)return ' ↓';return '';}
function healthUI(){
 const s=e('section');s.id='stats-health';s.append(e('h2','上線後先看'),e('p','只有次數和程式位置，不含帳號、筆記內容或錯誤訊息全文。保留 90 天。'));
 const body=e('div');body.className='health-grid';body.append(e('p','讀取中…'));s.append(body);
 (async()=>{
  let build=null;try{const r=await fetch('build-info.json',{cache:'no-store'});if(r.ok)build=await r.json();}catch{}
  const version=String(build?.source?.commit||'').slice(0,7),released=build?.built_at||'';
  let h;try{h=await api('/health?'+new URLSearchParams({...(version?{version}:{}),...(released?{released}:{})}));}
  catch(err){const retry=e('button','重試');retry.onclick=()=>s.replaceWith(healthUI());body.replaceChildren(e('p',err.message),retry);return;}
  body.replaceChildren(releaseCard(h,version,released),serverCard(h),syncCard(h),clientCard(h,version));
 })();
 return s;
}
function card(title,lead){const c=e('article');c.className='health-card';c.append(e('h3',title));if(lead)c.append(lead);return c;}
function releaseCard(h,version,released){
 const r=h.release;
 if(!r){return card('最近一次發布',e('p',version?'版本 '+version+'（讀不到上線時間）':'讀不到網站版本資訊。'));}
 const when=new Date(released).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
 const c=card('最近一次發布',e('p','版本 '+version+' · 上線（台灣）'+when));
 const a=r.after,b=r.before,rows=[
  ['伺服器錯誤（每日）',avg(b.e5,b.days),avg(a.e5,a.days)+arrow(b.e5/b.days,a.e5/a.days)],
  ['前端錯誤位置（每日）',avg(b.clientErrors,b.days),avg(a.clientErrors,a.days)+arrow(b.clientErrors/b.days,a.clientErrors/a.days)],
  ['筆記同步成功率',pct(b.syncOk,b.sync),pct(a.syncOk,a.sync)],
  ['使用頁次（每日）',avg(b.opens,b.days),avg(a.opens,a.days)]];
 c.append(table(['項目','上線前 '+b.days+' 天','上線當天起 '+a.days+' 天'],rows),e('small','以台灣日期比較，上線當天只算到現在；不是精確的前後 24 小時。'));
 return c;
}
function serverCard(h){
 const days=[h.today,new Date(Date.parse(h.today)-86400000).toISOString().slice(0,10)];
 const errs=h.api.filter(x=>x.outcome==='error'),by=new Map();
 for(const x of errs){const k=x.route;const v=by.get(k)||{today:0,yesterday:0,week:0,kinds:new Map()};if(x.day===days[0])v.today+=x.n;if(x.day===days[1])v.yesterday+=x.n;if(x.day>=new Date(Date.parse(h.today)-6*86400000).toISOString().slice(0,10))v.week+=x.n;v.kinds.set(x.kind,(v.kinds.get(x.kind)||0)+x.n);by.set(k,v);}
 const total=[...by.values()].reduce((s,v)=>s+v.today,0);
 const c=card('伺服器健康',e('strong',by.size?'今天 '+n(total)+' 次伺服器錯誤':'近 14 天沒有伺服器錯誤'));
 if(by.size){
  const rows=[...by].sort((x,y)=>y[1].week-x[1].week).map(([k,v])=>[routeNames[k]||k,n(v.today),n(v.yesterday),n(v.week),[...v.kinds].map(([kk,nn])=>kk+' ×'+nn).join('、')]);
  c.append(table(['功能（路徑）','今天','昨天','近 7 天','錯誤種類'],rows),e('small','細節在 Cloudflare Workers Logs（留 3 天），搜尋 "rn":"5xx"。'));
 }
 return c;
}
function syncCard(h){
 const by=new Map();
 for(const x of h.api){if(!routeNames[x.route])continue;const v=by.get(x.route)||{};v[x.outcome]=(v[x.outcome]||0)+x.n;by.set(x.route,v);}
 const c=card('同步與分享（近 14 天）');
 if(!by.size){c.append(e('p','還沒有紀錄。'));return c;}
 const rows=Object.keys(routeNames).filter(k=>by.has(k)).map(k=>{const v=by.get(k),all=Object.values(v).reduce((a,b)=>a+b,0);
  const fails=Object.entries(v).filter(([o])=>o!=='ok').sort((a,b)=>b[1]-a[1]).map(([o,x])=>(outcomeNames[o]||o)+' '+n(x)).join('、')||'—';
  return [routeNames[k],n(all),pct(v.ok||0,all),fails];});
 const quota=(by.get('PUT personal-notes/:id')||{}),hit=(quota.notes_rate||0)+(quota.notes_quota||0);
 c.append(table(['動作','次數','成功率','沒成功的原因'],rows));
 if(hit)c.append(e('strong','有 '+n(hit)+' 次撞到筆記上限（每天 20 份或總數 100 份），可考慮調整上限。'));
 return c;
}
function clientCard(h,version){
 const c=card('前端錯誤（近 14 天）');
 if(!h.clientErrors.length){c.append(e('p','沒有收到前端錯誤位置。'));return c;}
 const f=e('label','只看目前版本 '+(version||'')),box=e('input');box.type='checkbox';box.checked=!!version&&h.clientErrors.some(x=>x.version===version);box.disabled=!version;f.prepend(box);
 const holder=e('div');
 const draw=()=>{const rows=h.clientErrors.filter(x=>!box.checked||x.version===version).map(x=>[x.page,x.file==='inline'?'頁面內程式':x.file==='external'?'外部（外掛、其他網站）':x.file,x.line?n(x.line):'—',x.kind==='unknown'?'未知':x.kind,n(x.n),x.version,x.last.slice(5)]);
  holder.replaceChildren(rows.length?table(['頁面','檔案','行','種類','次數','版本','最近'],rows):e('p','目前版本沒有錯誤。'));};
 box.onchange=draw;draw();
 const vs=h.versions.map(v=>v.version+' '+n(v.n)+' 次').join('、');
 c.append(f,holder,e('small','各版本：'+vs+'。同一頁次同一位置只算一次。'));
 return c;
}
let testChanged=false;
// A4：測試帳號名單（只顯示 ID、伺服器、標記日）。
function testList(){
 const d=e('details');d.className='stats-detail-block';d.append(e('summary','測試帳號名單'));let done=false;
 d.ontoggle=async()=>{if(!d.open||done)return;done=true;const box=e('p','讀取中…');d.append(box);
  try{const {accounts}=await api('/test-accounts');box.replaceWith(accounts.length?table(['玩家 ID','伺服器','標記日'],accounts.map(x=>[x.ign||'（已改名或刪除）',x.world||'—',x.day])):e('p','還沒有標記測試帳號。到「查玩家 ID」展開玩家後可以標記。'));}
  catch(err){box.textContent=err.message;done=false;}};
 return d;
}
// A6：從哪裡來、時間軸看哪個副本（近 14 天，新版頁面才有）。
const sourceNames={baha:'巴哈',discord:'Discord',search:'搜尋引擎',internal:'站內連結',direct:'直接開啟／書籤',other:'其他網站'};
function originsUI(info){
 const d=e('details');d.className='stats-detail-block';d.append(e('summary','從哪裡來、看哪個副本（近 14 天）'));
 const rows=info.origins||[];
 if(!rows.length){d.append(e('p','新版統計上線後才開始記錄。'));return d;}
 const sum=(key)=>{const m=new Map();for(const r of rows){if(!r[key])continue;const v=m.get(r[key])||{opens:0,days:0};v.opens+=r.opens;v.days+=r.browser_days;m.set(r[key],v);}return [...m].sort((a,b)=>b[1].opens-a[1].opens);};
 const src=sum('source'),duty=sum('duty');
 d.append(e('h3','來源（每個頁次各算一次，站內連結代表從本站其他頁點進來）'),table(['來源','頁次','瀏覽器日'],src.map(([k,v])=>[sourceNames[k]||k,n(v.opens),n(v.days)])));
 d.append(e('h3','時間軸副本排行'),duty.length?table(['副本','頁次','瀏覽器日'],duty.map(([k,v])=>[k.toUpperCase(),n(v.opens),n(v.days)])):e('p','還沒有時間軸紀錄。'));
 const baha=rows.filter(r=>r.source==='baha');
 if(baha.length){const m=new Map();for(const r of baha){const k=r.duty?r.duty.toUpperCase():labels[r.feature]||r.feature;m.set(k,(m.get(k)||0)+r.opens);}d.append(e('h3','巴哈來的頁次落在哪'),table(['頁面','頁次'],[...m].sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,n(v)])));}
 return d;
}
function directory(){
 let exact=false, opener=null;
 const d=e('dialog'),form=e('form'),kind=e('select'),query=e('input'),go=e('button','查詢'),results=e('div'),msg=e('p'),nav=e('nav');
 const frame=e('div'),header=e('header'),title=e('h2','玩家、固定團與揪團群組'),close=e('button','關閉');
 d.className='directory directory-dialog';d.id='stats-directory';
 title.id='stats-directory-title';d.setAttribute('aria-labelledby',title.id);
 close.type='button';close.onclick=()=>d.close();header.append(title,close);
 frame.className='directory-frame';results.className='directory-results';results.tabIndex=0;results.setAttribute('aria-label','查詢結果');
 frame.append(header,form,msg,results,nav);d.append(frame);
 kind.setAttribute('aria-label','查詢類型');kind.append(new Option('玩家 ID','players'),new Option('固定團','teams'),new Option('揪團群組','groups'));
 query.type='search';query.maxLength=64;query.autocomplete='off';query.setAttribute('aria-label','玩家 ID、團名或群組名稱');
 go.type='submit';form.append(kind,query,go);msg.setAttribute('role','status');nav.setAttribute('aria-label','名冊換頁');
 let rev=0;
 async function show(page=0){
   const id=++rev,teams=kind.value==='teams',groups=kind.value==='groups';
   query.placeholder=groups?'輸入群組名稱，留空看全部':teams?'輸入團名，留空看全部':'輸入遊戲 ID，留空看全部';
   results.replaceChildren();results.scrollTop=0;nav.replaceChildren();msg.textContent='查詢中…';
   try{
     const {rows,more}=await api('/directory',{kind:kind.value,query:query.value,page,exact});if(id!==rev)return;
     msg.textContent=rows.length?(groups?'展開群組查看成員。':teams?'展開團名查看團員。':'展開玩家查看帳號資料、固定團與揪團群組。同名不代表同一人。'):'找不到符合的資料。';
     const worldNames=new Map();
   if(!teams&&!groups)for(const row of rows)worldNames.set(row.ign,(worldNames.get(row.ign)||0)+1);
   let openPlayer=null;
   for(const row of rows){
       const item=e('article');results.append(item);
       if(!teams&&!groups){
         const player=e('details'),heading=e('summary');
         heading.append(e('strong',row.ign));
         if(row.world&&worldNames.get(row.ign)>1)heading.append(e('small',' · '+row.world));
         player.append(heading);item.append(player);
         if(row.test)heading.append(e('small',' · 測試帳號'));
         const metadata=e('p');metadata.className='directory-meta';metadata.textContent='註冊 '+(row.registeredDay||'—')+'　·　最近帳號活動 '+(row.recentHour?row.recentHour.replace('T',' ')+':00 時段':'尚無註冊後紀錄');metadata.title='台灣時間：網站收到有效請求的時段，可能來自背景更新，不代表在線。';player.append(metadata);
         const links=e('div');links.className='directory-links';
         for(const t of row.teams||[])links.append(jump('teams',t.name,t.name+' · '+t.slot));
         player.append(e('h3','固定團'),links.childElementCount?links:e('small','沒有固定團紀錄'));
         const pools=e('div');pools.className='directory-links';
         for(const g of row.pools||[])pools.append(jump('groups',g.name,g.name+(g.owner?' · 團主':'')));
         player.append(e('h3','揪團群組'),pools.childElementCount?pools:e('small','沒有參加揪團群組'));
         // A4：標成測試帳號後，這個帳號不計入使用統計和網站規模。用 ID＋伺服器完全相符來標。
         const mark=e('button',row.test?'取消測試帳號標記':'標成測試帳號（不計入統計）');mark.type='button';mark.className='directory-mark';
         mark.onclick=async()=>{mark.disabled=true;try{await api('/test-accounts',{ign:row.ign,world:row.world||'',test:!row.test});msg.textContent=row.ign+(row.test?' 已取消測試帳號標記。':' 已標成測試帳號，之後不計入統計。');row.test=!row.test;mark.textContent=row.test?'取消測試帳號標記':'標成測試帳號（不計入統計）';testChanged=true;}catch(err){msg.textContent=err.message;}finally{mark.disabled=false;}};
         player.append(mark);
         let pinned=false,closeTimer;
         const shut=()=>{clearTimeout(closeTimer);player.open=false;pinned=false;if(openPlayer===shut)openPlayer=null;};
         const reveal=(keep)=>{if(openPlayer&&openPlayer!==shut)openPlayer();openPlayer=shut;player.open=true;pinned=keep;};
         heading.addEventListener('pointerenter',ev=>{if(ev.pointerType!=='mouse')return;clearTimeout(closeTimer);if(!player.open)reveal(false);});
         player.addEventListener('pointerenter',ev=>{if(ev.pointerType==='mouse')clearTimeout(closeTimer);});
         player.addEventListener('pointerleave',ev=>{if(ev.pointerType==='mouse'&&!pinned)closeTimer=setTimeout(()=>{if(!pinned&&player.isConnected&&!player.contains(document.activeElement))shut();},150);});
         heading.addEventListener('click',ev=>{ev.preventDefault();if(player.open&&pinned)shut();else reveal(true);});
         if(exact&&rows.length===1&&!more)reveal(true);
         continue;
       }
       if(groups){
         const group=e('details');group.append(e('summary',row.name+' · '+row.members.length+' 人'));item.append(group);
         if(exact&&rows.length===1&&!more)group.open=true;
         const meta=e('p');meta.className='directory-meta';meta.textContent='團主 '+(row.owner||'未設定 ID')+'　·　建立 '+row.createdDay+'　·　最近場次 '+(row.lastSession||'還沒有');group.append(meta);
         const line=e('div');line.className='directory-links';
         for(const m of row.members)line.append(m.ign?jump('players',m.ign,m.ign+(m.owner?' · 團主':'')):e('span','未設定 ID'));
         group.append(line.childElementCount?line:e('p','目前沒有成員。'));
         continue;
       }
       const team=e('details');team.append(e('summary',row.name+' · '+row.members.length+' 人'));item.append(team);
       if(exact&&rows.length===1&&!more)team.open=true;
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
 function navigate(type,value='',trigger=null){
   exact=Boolean(value);kind.value=type;query.value=value;
   title.textContent=type==='players'?'查玩家 ID':type==='groups'?'查揪團群組':'查固定團';
   if(!d.open){opener=trigger;d.showModal();}
   query.focus({preventScroll:true});show();
 }
 function jump(type,value,label){
   const b=e('button',label);b.type='button';b.className='directory-jump';
   const tip=e('span',(type==='teams'?'查看固定團：':type==='groups'?'查看揪團群組：':'查玩家 ID：')+value);tip.className='directory-tip';tip.setAttribute('aria-hidden','true');
   b.setAttribute('aria-label',tip.textContent);b.append(tip);b.onclick=()=>navigate(type,value);
   return b;
 }
 query.oninput=()=>{exact=false;rev++;results.replaceChildren();nav.replaceChildren();msg.textContent='按 Enter 或「查詢」更新結果。'};
 form.onsubmit=ev=>{ev.preventDefault();exact=false;show()};kind.onchange=()=>navigate(kind.value,'',false);
 d.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();d.close();}});
 d.addEventListener('close',()=>{if(testChanged){testChanged=false;setTimeout(load,0);}exact=false;rev++;query.value='';results.replaceChildren();nav.replaceChildren();msg.textContent='';opener?.focus({preventScroll:true});opener=null;});
 return {element:d,navigate};
}
// 配裝的副本代碼 → 名稱：和 bis-check.html 的 dutyConfig 同一套（tools/admin-bis-share-ui.test.mjs 逐項對照）。
// 零式分組名稱和職業名稱從全站名稱表讀（rn-names.js）；不認得的代碼原樣顯示。
const BIS_DUTY={ucob:'絕巴哈',uwu:'絕神兵',tea:'絕亞歷山大',dsr:'絕龍詩',top:'絕歐米茄',fru:'絕伊甸',cruiser:'中重量級零式'};
const bisDuty=d=>d==='cruiser'&&window.RNNames?.tier?.('cruiser')?RNNames.tier('cruiser')+'零式':BIS_DUTY[d]||d||'—';
const bisJob=j=>j?(window.RNNames?RNNames.label(j):j):'—';
// 疑似重複帳號：同名（不分大小寫、去頭尾空白）、同伺服器的帳號列在一起，看哪個是空殼、哪個在用。只讀，不能合併。
function duplicatesUI(){
 const s=e('section'),go=e('button','列出疑似重複的帳號'),msg=e('p'),out=e('div'),nav=e('nav');
 s.id='stats-duplicates';s.className='stats-duplicates';
 s.append(e('h2','疑似重複帳號'),e('p','同一個遊戲名稱、同一個伺服器（或都沒填）有兩個以上帳號時列在這裡，常見原因是沒存同步碼又重新加入。同名不一定是同一人；這裡只能查看，不能合併或刪除。'));
 go.type='button';msg.setAttribute('role','status');nav.setAttribute('aria-label','疑似重複換頁');s.append(go,msg,out,nav);
 const count=(label,v)=>v?label+' '+n(v):null;
 async function show(page=0){
  go.disabled=true;msg.textContent='查詢中…';out.replaceChildren();nav.replaceChildren();
  try{
   const {sets,total,more}=await api('/duplicates',{page});
   msg.textContent=total?'共 '+n(total)+' 組。每組依建立日排列，最下面是最新建的帳號。':'沒有找到同名同伺服器的帳號。';
   for(const set of sets){
    const box=e('article');box.className='dup-set';
    box.append(e('h3',set.ign+'　·　'+(set.world||'沒填伺服器')+'　·　'+set.accounts.length+' 個帳號'));
    const list=e('ol');
    for(const a of set.accounts){
     const li=e('li'),when=e('p');when.className='dup-when';
     const seg=t=>{const x=e('span',t);x.className='dup-nowrap';return x};when.append(seg('建立 '+a.registeredDay),'　·　',seg('最近活動 '+(a.recentDay||'建立後沒有紀錄')));
     const tags=[a.google?'有綁 Google':'沒綁 Google',a.hasCode?null:'只靠 Google 登入'].filter(Boolean);
     const has=[count('固定團',a.teams.length),count('揪團群組',a.pools.length),count('筆記',a.notes),count('配裝',a.builds)].filter(Boolean);
     const facts=e('p',tags.join('　·　')+'　·　'+(has.length?has.join('、'):'沒有資料（空帳號）'));facts.className='dup-facts';
     li.append(when,facts);
     const names=[...a.teams.map(x=>'固定團：'+x),...a.pools.map(x=>'揪團：'+x)];
     if(names.length){const p=e('p',names.join('　'));p.className='dup-names';li.append(p);}
     list.append(li);
    }
    box.append(list);out.append(box);
   }
   if(page||more){const prev=e('button','上一頁'),next=e('button','下一頁');prev.type=next.type='button';prev.disabled=!page;next.disabled=!more;prev.onclick=()=>show(page-1);next.onclick=()=>show(page+1);nav.append(prev,e('span','第 '+(page+1)+' 頁'),next);}
   go.textContent='重新整理';
  }catch(err){msg.textContent=err.message;}
  finally{go.disabled=false;}
 }
 go.onclick=()=>show(0);
 return s;
}
// 配裝短連結的檢舉處理：貼連結 → 看名稱和狀態 → 確認後關閉（不能重新打開）。不顯示是誰分享的。
function shareModeration(){
 const s=e('section'),form=e('form'),label=e('label','短連結'),input=e('input'),go=e('button','查詢'),msg=e('p'),out=e('div');
 s.id='stats-bis-shares';s.className='bis-share-mod';
 s.append(e('h2','配裝短連結檢舉'),e('p','貼上被檢舉的短連結或最後 8 碼，先看名稱再決定要不要關。關閉後，打開連結的人會看到「這則分享已關閉」，不能重新打開。'));
 input.type='text';input.maxLength=200;input.autocomplete='off';input.spellcheck=false;input.placeholder='…/s/?Ab3dE9xQ';label.append(input);
 go.type='submit';form.append(label,go);msg.setAttribute('role','status');s.append(form,msg,out);
 const when=t=>new Date(t).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
 const show=r=>{
  out.replaceChildren();
  const rows=[['名稱',r.name||'（沒有名稱）'],['副本・職業',bisDuty(r.duty)+'・'+bisJob(r.job)],['建立',when(r.created)],
   ['狀態',r.closed?'已關閉（'+(r.closedBy==='admin'?'管理員':'分享的人')+'，'+when(r.closed)+'）':'開著']];
  const dl=e('dl');dl.className='bis-share-facts';for(const [k,v] of rows)dl.append(e('dt',k),e('dd',v));out.append(dl);
  if(r.closed)return;
  const close=e('button','關閉這則分享');close.type='button';close.className='bis-share-close';out.append(close);
  close.onclick=()=>{
   const ask=e('p','確定關閉「'+(r.name||r.id)+'」？關閉後不能重新打開。'),yes=e('button','確定關閉'),no=e('button','取消'),box=e('div');
   yes.type=no.type='button';yes.className='bis-share-close';box.className='bis-share-confirm';box.append(ask,yes,no);close.replaceWith(box);yes.focus();
   no.onclick=()=>show(r);
   yes.onclick=async()=>{yes.disabled=no.disabled=true;msg.textContent='關閉中…';
    try{const x=await api('/bis-share/close',{link:r.id});msg.textContent='已關閉。';show(x);}catch(err){msg.textContent=err.message;show(r);}};
  };
 };
 form.onsubmit=async ev=>{ev.preventDefault();go.disabled=true;msg.textContent='查詢中…';out.replaceChildren();
  try{const r=await api('/bis-share',{link:input.value});msg.textContent='';show(r);}catch(err){msg.textContent=err.message;}finally{go.disabled=false;}};
 return s;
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
   f.onsubmit=async ev=>{ev.preventDefault();b.disabled=true;try{await api('/activate',{code:i.value});try{localStorage.setItem('rn-usage-role-epoch',String(Date.now()))}catch{}i.value='';await load();}catch(err){status.textContent=err.message;b.disabled=false;}};
   return;
  }
  const info=await api();status.textContent='統計基準日（台灣）｜'+info.today;const trendJump=e('a','看統計圖表');trendJump.href='#stats-trend';status.append(' · ',trendJump);
  const a=e('section');a.append(e('h2','網站目前規模'));const cards=e('div'),lookup=directory();cards.className='stats-kpis';
  const t=info.top,extra=(k,word)=>t[k]?' · 另有 '+n(t[k])+' '+word+'（不計）':'';
  for(const [label,v,type,hint] of [['已註冊帳號',t.accounts,'players','查玩家 ID'+extra('testAccounts','個測試帳號')],['固定團',t.teams,'teams',(t.emptyTeams?'看團員 · '+n(t.emptyTeams)+' 團尚無團員':'看團名與團員')+extra('testTeams','個測試團')],['揪團群組',t.groups,'groups','看群組與成員'+extra('testGroups','個測試群組')]]){
   const c=e(type?'button':'div');c.append(e('strong',n(v)),e('span',label));
   if(!type&&hint)c.append(e('small',hint));
   if(type){c.type='button';c.className='stats-directory-card';c.append(e('small',hint));c.setAttribute('aria-haspopup','dialog');c.setAttribute('aria-controls','stats-directory');c.onclick=()=>lookup.navigate(type,'',c);}
   cards.append(c);
  }
  a.append(cards,testList());
  const b=e('section'),moreMetrics=e('details');moreMetrics.className='stats-detail-block';moreMetrics.append(e('summary','各功能用量（近 14 天）'),e('p','前景秒數只計前景操作。每瀏覽器日平均把同一瀏覽器同一天的多次開啟合起來；使用不同裝置不會合併成同一玩家。'),knownTests());
  moreMetrics.append(info.features.length?table(['功能','今天活躍瀏覽器','開啟','每次平均秒數','每瀏覽器日平均秒數','錯誤'],info.features.map(r=>[labels[r.feature]||r.feature,n(r.today_browsers),n(r.opens),n(Math.round(r.seconds/Math.max(1,r.opens))),n(Math.round(r.seconds/Math.max(1,r.browser_days))),n(r.errors)])):e('p','剛開始收集，還沒有使用紀錄。'));
  b.append(moreMetrics,originsUI(info));const inbox=e('section');root.append(healthUI(),a,duplicatesUI(),trendUI(info),b,flowUI(info),inbox,shareModeration(),lookup.element);
  if(window.RaidNotesFeedback?.mount)window.RaidNotesFeedback.mount(inbox,api);else inbox.append(e('h2','站內回報'),e('p','收件匣目前無法載入。'));
 }catch(error){status.textContent=error.message;}
}
window.addEventListener('storage',ev=>{if(ev.key==='raid-notes-sched'||ev.key===null){let prior;try{prior=JSON.parse(ev.oldValue)?.me?.code}catch{}if(!ev.key||prior!==auth())location.reload()}});
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
const themeButton=$('#adminTheme');
if(themeButton){
 const root=document.documentElement;
 const paint=()=>{themeButton.textContent=root.dataset.theme==='dark'?'切換淺色':'切換深色';};
 themeButton.onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('rn-admin-theme',root.dataset.theme)}catch{}paint();};
 paint();
}
load();
})();
