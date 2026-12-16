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
  const a=e('section');a.append(e('h2','網站目前規模'));const cards=e('div');cards.className='stats-kpis';for(const [label,v] of [['已註冊帳號',info.top.accounts],['固定團',info.top.teams],['揪團群組',info.top.groups]]){const c=e('div');c.append(e('strong',n(v)),e('small',label));cards.append(c);}a.append(cards);
  const b=e('section');b.append(e('h2','大家用哪些功能'),e('p','停留時間只累計前景操作，平均值包含快速離開的頁面。錯誤是瀏覽器回報的類別計數，不是原始訊息。'));
  b.append(info.features.length?table(['功能','開啟','平均前景秒數','錯誤次數'],info.features.map(r=>[labels[r.feature]||r.feature,n(r.opens),n(Math.round(r.seconds/r.opens)),n(r.errors)])):e('p','剛開始收集，還沒有使用紀錄。'));
  const err=e('details');err.append(e('summary','錯誤類型統計'));err.append(table(['功能','程式執行','非同步','操作失敗'],info.features.map(r=>[labels[r.feature]||r.feature,n(r.script_errors),n(r.async_errors),n(r.task_errors)])));b.append(err);
  const c=e('section');c.append(e('h2','每日使用趨勢'),e('p','活躍瀏覽器是估計值。同一個人用不同裝置，會算成不同瀏覽器。'));
  c.append(info.trend.length?table(['台灣日期','活躍瀏覽器','頁面開啟','錯誤'],info.trend.map(r=>[r.day,n(r.browsers),n(r.opens),n(r.errors)])):e('p','還沒有每日統計。'));
  root.append(a,b,c);
 }catch(error){status.textContent=error.message;}
}
load();
})();
