// BiS v2 pages (bis-compare.html, bis-set.html): read the shared equipment data file, then start the page.
// assemble.py writes the data blocks of bis-check.html once, as bis-data.<content hash>.json, and puts that name in this
// script's data-src; the hash in the name means a browser can keep the file and use it for both pages until the data
// changes. The page's own scripts sit in <template id="rnBisRun"> (inert) and run in order once the data is here; they
// read it from window.RNBisData by block id, the same ids as the <script type="application/json"> blocks of bis-check.html.
// The file is a little smaller than the blocks: no Japanese names (v2 does not search them) and each item's job list
// is an index into one shared table of job lists.
(function(root){
'use strict';
const VERSION='1';
const doc=root.document,me=doc.currentScript,src=me&&me.dataset.src;
const box=doc.getElementById('bisLoad');
const TIMEOUT=30000;

function show(state){
 if(!box)return;
 box.hidden=false;box.dataset.state=state;
 if(state==='loading'){box.innerHTML='<span class="bis-load-spin" aria-hidden="true"></span>讀取裝備資料中…';return}
 box.innerHTML='<span>裝備資料沒有讀到，可能是網路不穩或剛好在更新。</span> <button type="button" class="btn" id="bisLoadRetry">重試</button>';
 const b=doc.getElementById('bisLoadRetry');b.addEventListener('click',()=>root.RNBisData||gone?root.location.reload():start());b.focus();
}

// The data file as the pages read it: catalog items get their job list back (shared arrays: nothing writes to them).
function unpack(file){
 const table=file.jobs||[],blocks=file.blocks||{};
 for(const g of blocks.catalog||[])if(typeof g.jobs==='number')g.jobs=table[g.jobs];
 return blocks;
}

function runPage(){
 const tpl=doc.getElementById('rnBisRun');
 const list=tpl?[...tpl.content.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')):[];
 return new Promise((resolve,reject)=>{
  let left=list.length;if(!left)return resolve();
  for(const url of list){
   const s=doc.createElement('script');s.src=url;s.async=false;  // async=false: run in the listed order
   s.onload=()=>{if(!--left)resolve()};s.onerror=()=>reject(new Error('script '+url));
   doc.body.appendChild(s);
  }
 });
}

// gone: the file is not there (404): after a new release the page itself is older than the data, so 重試 reloads it.
let busy=false,gone=false;
async function start(){
 if(busy)return;busy=true;show('loading');
 const ctl=typeof AbortController==='function'?new AbortController():null,timer=ctl&&setTimeout(()=>ctl.abort(),TIMEOUT);
 try{
  if(!src)throw new Error('no data-src');
  const res=await fetch(src,ctl?{signal:ctl.signal}:undefined);
  if(!res.ok){gone=res.status===404;throw new Error('HTTP '+res.status)}
  root.RNBisData=unpack(await res.json());
  clearTimeout(timer);
  await runPage();
  if(box)box.remove();
 }catch(e){
  clearTimeout(timer);busy=false;
  // No data: 重試 fetches again. Data here but a page script did not load: 重試 reloads the page (no script runs twice).
  show('error');
  try{console.warn('BiS 資料讀取失敗',e)}catch{}
 }
}
root.RNBisDataLoad={VERSION};
start();
})(typeof window!=='undefined'?window:globalThis);
