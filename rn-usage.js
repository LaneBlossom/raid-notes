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
const endpoint=(local?'http://127.0.0.1:8765':'https://raid-notes-api.laneblossom-dev.workers.dev')+'/api/usage-summary/event';
const accountKey='raid-notes-sched', roleEpochKey='rn-usage-role-epoch';
const random=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const hour=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,13);
let page=random(),date=day(),block=hour(),seconds=0,hourSeconds=0,errors=0,hourErrors=0,mask=0,visibleAt=null,last=0,flowStats={};
const initial=Date.now();
let identity, allowed=false, validUntil=0, retryAt=0, revision=0, waiting=false;
function reset(){
 page=random();date=day();block=hour();seconds=0;hourSeconds=0;errors=0;hourErrors=0;
 mask=0;visibleAt=null;last=0;flowStats={};seen.clear();hourSeen.clear();flowsSeen.clear();
}
function refreshRole(){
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
  if(answer===false)reset();
  if(typeof answer==='boolean')validUntil=Date.now()+(allowed?60000:300000);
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
function tally(){
 if(!refreshRole())return false;
 const now=Date.now();
 if(date!==day()){page=random();date=day();seconds=0;errors=0;mask=0;seen.clear();flowsSeen.clear();flowStats={};last=0;visibleAt=null;}
 if(block!==hour()){block=hour();hourSeconds=0;hourErrors=0;hourSeen.clear();visibleAt=null;last=0;}
 if(visibleAt!==null){const delta=Math.max(0,Math.min(45,Math.floor((now-visibleAt)/1000)));seconds=Math.min(3600,seconds+delta);hourSeconds=Math.min(3600,hourSeconds+delta);}
 visibleAt=document.visibilityState==='visible'&&document.hasFocus()?now:null;
 return true;
}
function emit(force=false){
 if(!tally())return;
 if(!navigator.onLine||!force&&Date.now()-last<23500||seconds===0&&errors===0&&last!==0)return;
 const browser=id();if(!browser)return;
 last=Date.now();
 fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({feature,page,browser,audience:identity===null?'guest':'signed_in',seconds,errors,mask,hourSeconds,hourErrors,flows:flowStats}),keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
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
 // Send a deliberate action quickly; later heartbeats are idempotent updates.
 if(navigator.onLine)emit(true);
});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')emit(true);else tally();});
window.addEventListener('blur',()=>emit(true));window.addEventListener('focus',tally);window.addEventListener('pagehide',()=>emit(true));
window.addEventListener('storage',event=>{
 if(event.key===accountKey||event.key===KEY||event.key===roleEpochKey||event.key===null){
  if(event.key===roleEpochKey){identity=undefined;}
  refreshRole();
 }
});
refreshRole();
setTimeout(()=>{if(document.visibilityState==='visible')emit(true);},1300);
setInterval(()=>{if(document.visibilityState==='visible'&&document.hasFocus())emit();},30000);
})();
