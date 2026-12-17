(()=>{
'use strict';
const KEY='rn-usage-opt-out',VIS='rn-usage-day', local=['127.0.0.1','localhost'].includes(location.hostname);
const path=location.pathname.split('/').pop()||'index.html',q=new URLSearchParams(location.search);
// QA is tab-scoped: opening links in the same tab stays excluded.
const qa=q.get('qa')==='1'||q.get('noStats')==='1';
try{if(qa)sessionStorage.setItem('rn-usage-qa','1');if(sessionStorage.getItem('rn-usage-qa')==='1')return;}catch{}
if(qa)return;
const feature=/^index(?:-[bc])?\.html$/.test(path)?'home':path==='sched.html'?'team':path==='pool.html'?'pool':path==='bis-check.html'||path==='bis.html'?'bis':path==='me.html'?'profile':path==='guides.html'||path==='m8s-tour.html'?'guides':path==='note-share.html'?'shared-notes':/\.html$/.test(path)?'timeline':null;
if(!feature||q.has('demo')||q.has('gearDemo')||path==='admin-stats.html'||path==='usage-privacy.html'||path==='google-privacy.html'||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return;
if(!local&&location.origin!=='https://laneblossom.github.io')return;
const root=/*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();
if(!root)return;  // 本機沒設 raid-notes-api：不送統計
const endpoint=root+'/api/usage-summary/event';
const accountKey='raid-notes-sched', roleEpochKey='rn-usage-role-epoch';
// Request budget (Cloudflare free quota is shared): time is tallied locally every 30 s without network;
// the server only hears about it every few minutes, when the page is hidden or closed, or after a deliberate action.
const TALLY_MS=30000, HIDDEN_GAP_MS=60000, ELIGIBLE_MS=30*60000, DENIED_MS=6*3600000;
let heartbeatMs=5*60000, off=false;
const random=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const hour=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,13);
let page=random(),date=day(),block=hour(),seconds=0,hourSeconds=0,errors=0,hourErrors=0,mask=0,visibleAt=null,last=0,flowStats={},sent='';
const initial=Date.now();
let identity, allowed=false, validUntil=0, retryAt=0, revision=0, waiting=false;
function reset(){
 page=random();date=day();block=hour();seconds=0;hourSeconds=0;errors=0;hourErrors=0;
 mask=0;visibleAt=null;last=0;flowStats={};sent='';seen.clear();hourSeen.clear();flowsSeen.clear();
}
function refreshRole(){
 if(off)return false;
 let account;
 try {
  if(localStorage.getItem(KEY)==='1')account=false;
  else {
   const me=JSON.parse(localStorage.getItem(accountKey)||'null')?.me;
   account=typeof me?.code==='string'&&me.code?me.code:me?.id?false:null;
  }
 }catch{account=false;}
 if(account!==identity){
  identity=account;allowed=false;retryAt=0;validUntil=0;waiting=false;++revision;reset();
 }
 if(account===false)return false;
 if(account===null)return Date.now()-initial>=1200;
 if(Date.now()<validUntil)return allowed;
 if(waiting||Date.now()<retryAt)return false;
 allowed=false;waiting=true;visibleAt=null;
 const request=++revision,controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),5000);
 fetch(endpoint.replace(/event$/,'eligibility'),{method:'GET',mode:'cors',credentials:'omit',headers:{Authorization:'Bearer '+account},cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal})
 .then(async response=>response.ok?(await response.json()).allowed:null)
 .catch(()=>null)
 .then(answer=>{
  clearTimeout(timeout);if(request!==revision)return;
  waiting=false;allowed=answer===true;
  if(answer===false)reset();
  if(typeof answer==='boolean')validUntil=Date.now()+(allowed?ELIGIBLE_MS:DENIED_MS);
  else retryAt=Date.now()+5000;
  if(allowed&&document.visibilityState==='visible')emit(true);
 });
 return false;
}
function id(){
 try{
   if(localStorage.getItem(KEY)==='1')return null;
   let v=JSON.parse(localStorage.getItem(VIS)||'null');
   if(!v||v.day!==date||!(/^[a-f0-9]{32}$/.test(v.key))){v={day:date,key:random()};localStorage.setItem(VIS,JSON.stringify(v));}
   return v.key;
 }catch{return null;}
}
function snapshot(){
 return {feature,page,browser:null,audience:identity===null?'guest':'signed_in',seconds,errors,mask,hourSeconds,hourErrors,flows:flowStats,day:date,hour:block};
}
// Send one snapshot. Content-Type text/plain keeps it a CORS "simple" request (no preflight request).
function send(data,beacon){
 const browser=id();if(!browser)return false;
 data.browser=browser;
 const body=JSON.stringify(data),key=body;
 if(key===sent)return false;
 sent=key;last=Date.now();
 if(beacon&&typeof navigator.sendBeacon==='function'&&navigator.sendBeacon(endpoint,new Blob([body],{type:'text/plain'})))return true;
 fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'text/plain'},body,keepalive:true,referrerPolicy:'no-referrer'})
 .then(r=>r.ok?r.json():null).then(v=>{if(v&&v.off===true)off=true;}).catch(()=>{});
 return true;
}
function tally(){
 if(!refreshRole())return false;
 const now=Date.now();
 // Crossing midnight or the hour: report the finished period first, so its last minutes are not lost.
 if(date!==day()||block!==hour()){
  if(visibleAt!==null){const delta=Math.max(0,Math.min(45,Math.floor((now-visibleAt)/1000)));seconds=Math.min(3600,seconds+delta);hourSeconds=Math.min(3600,hourSeconds+delta);visibleAt=now;}
  if(navigator.onLine&&(seconds>0||errors>0))send(snapshot(),true);
 }
 if(date!==day()){page=random();date=day();seconds=0;errors=0;mask=0;seen.clear();flowsSeen.clear();flowStats={};last=0;visibleAt=null;sent='';}
 if(block!==hour()){block=hour();hourSeconds=0;hourErrors=0;hourSeen.clear();visibleAt=null;last=0;sent='';}
 if(visibleAt!==null){const delta=Math.max(0,Math.min(45,Math.floor((now-visibleAt)/1000)));seconds=Math.min(3600,seconds+delta);hourSeconds=Math.min(3600,hourSeconds+delta);}
 visibleAt=document.visibilityState==='visible'&&document.hasFocus()?now:null;
 return true;
}
// force: send now even if the heartbeat is not due (first open, deliberate action, page hidden/closed).
function emit(force=false,beacon=false){
 if(!tally())return;
 if(!navigator.onLine||!force&&Date.now()-last<heartbeatMs-5000||seconds===0&&errors===0&&last!==0)return;
 send(snapshot(),beacon);
}
let seen=new Set();const hourSeen=new Set(),flowsSeen=new Set();
function noteError(kind){if(!refreshRole())return;if(!hourSeen.has(kind)){hourSeen.add(kind);hourErrors=Math.min(4,hourErrors+1);}if(!seen.has(kind)){seen.add(kind);mask|=({script:1,promise:2,task:4})[kind]||0;errors=Math.min(4,errors+1);}}
window.addEventListener('error',event=>{if(event.target===window)noteError('script');});
window.addEventListener('unhandledrejection',()=>noteError('promise'));
window.addEventListener('rn-usage-error',()=>noteError('task'));
window.addEventListener('rn-flow',event=>{
 const {flow,phase}=event.detail||{};
 if(({note_share:'timeline',gear_photo:'bis'})[flow]!==feature||!['started','done','failed'].includes(phase))return;
 if(!tally())return;
 const f=flowStats[flow]??={started:0,done:0,failed:0};
 if(phase==='started'){if(f.started>=8)return;f.started++;flowsSeen.add(flow);}
 else if(flowsSeen.has(flow)&&f.done+f.failed<f.started){f[phase]++;flowsSeen.delete(flow);if(phase==='failed')noteError('task');}
 // Send a deliberate action quickly (rare: at most 8 per flow and page); later updates are idempotent.
 if(navigator.onLine)emit(true);
});
// Hidden: at most one report a minute (tab switching should not cost a request each time). Closed: always report.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){if(Date.now()-last>=HIDDEN_GAP_MS)emit(true,true);else tally();}else tally();});
window.addEventListener('blur',tally);window.addEventListener('focus',tally);window.addEventListener('pagehide',()=>emit(true,true));
window.addEventListener('storage',event=>{
 if(event.key===accountKey||event.key===KEY||event.key===roleEpochKey||event.key===null){
  if(event.key===roleEpochKey){identity=undefined;}
  refreshRole();
 }
});
// Switch without redeploying the Worker: rn-config.json on Pages ({"usage":{"enabled":false}} stops all requests).
// Unreadable config keeps the defaults.
function start(config){
 const usage=config&&typeof config==='object'?config.usage:null;
 if(usage&&usage.enabled===false){off=true;return;}
 const m=usage?usage.heartbeatMinutes:undefined;
 if(typeof m==='number'&&Number.isFinite(m))heartbeatMs=Math.min(30,Math.max(1,m))*60000;
 refreshRole();
 setTimeout(()=>{if(document.visibilityState==='visible'&&last===0)emit(true);},1300);  // one report per open (signed-in pages may already have sent it)
 setInterval(()=>{if(document.visibilityState==='visible'&&document.hasFocus())emit();else tally();},TALLY_MS);
}
let optedOut=false;try{optedOut=localStorage.getItem(KEY)==='1';}catch{}
(optedOut?Promise.resolve(null):fetch('rn-config.json',{cache:'no-cache',credentials:'omit'}).then(r=>r.ok?r.json():null).catch(()=>null)).then(start);
})();
