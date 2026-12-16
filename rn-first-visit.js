(()=>{
'use strict';
const card=document.querySelector('#rn-welcome'),btn=document.querySelector('#rn-welcome-skip');
if(!card||!btn)return;
const key='rn-welcome-dismissed-v1';
let localDismissed=false;
const update=()=>{
 let a=null,dismissed=false;
 try{dismissed=localStorage.getItem(key)==='1';a=JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me}catch{}
 card.hidden=localDismissed||dismissed||Boolean(a?.code&&a?.prof?.ign&&a?.prof?.main);
};
btn.onclick=()=>{localDismissed=true;try{localStorage.setItem(key,'1')}catch{}update();document.querySelector('#home-note-search input')?.focus({preventScroll:true})};
window.addEventListener('storage',update);
window.addEventListener('pageshow',update);
window.addEventListener('focus',update);
update();
})();
