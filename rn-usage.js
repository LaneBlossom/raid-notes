(()=>{
'use strict';
const KEY='rn-usage-opt-out',VIS='rn-usage-day', local=['127.0.0.1','localhost'].includes(location.hostname);
const path=location.pathname.split('/').pop()||'index.html',q=new URLSearchParams(location.search);
const feature=/^index(?:-[bc])?\.html$/.test(path)?'home':path==='sched.html'?'team':path==='pool.html'?'pool':path==='bis-check.html'||path==='bis.html'?'bis':path==='me.html'?'profile':path==='guides.html'||path==='m8s-tour.html'?'guides':path==='note-share.html'?'shared-notes':/\.html$/.test(path)?'timeline':null;
if(!feature||q.has('demo')||q.has('gearDemo')||path==='admin-stats.html'||path==='usage-privacy.html'||path==='google-privacy.html'||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return;
if(!local&&location.origin!=='https://laneblossom.github.io')return;
const endpoint=(local?'http://127.0.0.1:8765':'https://raid-notes-api.laneblossom-dev.workers.dev')+'/api/usage-summary/event';
const random=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
let page=random(),date=day(),seconds=0,errors=0,mask=0,visibleAt=null,last=0;
function id(){
 try{
   if(localStorage.getItem(KEY)==='1')return null;
   let v=JSON.parse(localStorage.getItem(VIS)||'null');
   if(!v||v.day!==date||!(/^[a-f0-9]{32}$/.test(v.key))){v={day:date,key:random()};localStorage.setItem(VIS,JSON.stringify(v));}
   return v.key;
 }catch{return null;}
}
function tally(){
 const now=Date.now();
 if(date!==day()){page=random();date=day();seconds=0;errors=0;mask=0;seen.clear();last=0;visibleAt=null;}
 if(visibleAt!==null)seconds=Math.min(3600,seconds+Math.min(45,Math.floor((now-visibleAt)/1000)));
 visibleAt=document.visibilityState==='visible'&&document.hasFocus()?now:null;
}
function emit(force=false){
 tally();
 if(!navigator.onLine||!force&&Date.now()-last<23500||seconds===0&&errors===0&&last!==0)return;
 const browser=id();if(!browser)return;
 last=Date.now();
 fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({feature,page,browser,seconds,errors,mask}),keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
}
let seen=new Set();
function noteError(kind){if(!seen.has(kind)){seen.add(kind);mask|=({script:1,promise:2,task:4})[kind]||0;errors=Math.min(4,errors+1);}}
window.addEventListener('error',event=>{if(event.target===window)noteError('script');});
window.addEventListener('unhandledrejection',()=>noteError('promise'));
window.addEventListener('rn-usage-error',()=>noteError('task'));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')emit(true);else tally();});
window.addEventListener('blur',()=>emit(true));window.addEventListener('focus',tally);window.addEventListener('pagehide',()=>emit(true));
tally();if(document.visibilityState==='visible')emit(true);
setInterval(()=>{if(document.visibilityState==='visible'&&document.hasFocus())emit();},30000);
})();
