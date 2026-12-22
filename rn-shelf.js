// rn-shelf: a side bookmark tab and the drawer it opens, as 我的筆記 has (B 款索引邊條). window.RNShelf.
//   const sh=RNShelf.create({id, title, tabLabel, count:()=>n, badge:()=>'未存'|'', draw(body, sh), foot(el, sh)});
//   sh.open(origin) / close() / isOpen() / origin() / redraw() / refreshTab() / toast(text, undo)
// Desktop: vertical tab on the right edge; the drawer slides in from the right over a scrim. Phone (<=650px): the tab
// sits on the bottom edge and the drawer comes up from below. Esc and the scrim close it; Tab stays inside while open;
// closed, it is inert. origin: what opened it (e.g. 'L' / 'R' for a side of the compare page, null for the tab).
// RNShelf.guardLinks({pending, save, done}): in-site links ask once in place when there are unsaved edits (no browser box).
(function(root){
'use strict';
const VERSION='1';
const doc=root.document;
function mk(tag,cls,text){const e=doc.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
const phone=()=>root.matchMedia?.('(max-width:650px)').matches;
const ICON='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 3h12v18l-6-4-6 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

function create({id,title,tabLabel=title,count=()=>0,badge=()=>'',draw,foot}={}){
 const tab=mk('button','rn-shelf-tab');tab.type='button';tab.setAttribute('aria-expanded','false');tab.setAttribute('aria-controls',id);
 const tabN=mk('span','rn-shelf-n'),tabB=mk('span','rn-shelf-badge');
 tab.innerHTML=ICON;tab.append(mk('span','rn-shelf-t',tabLabel),tabN,tabB);
 const space=mk('div','rn-shelf-space');space.setAttribute('aria-hidden','true');
 const panel=mk('aside','rn-shelf');panel.id=id;panel.inert=true;panel.setAttribute('aria-hidden','true');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
 const head=mk('div','rn-shelf-head'),h=mk('h2',null,title);h.id=id+'Title';panel.setAttribute('aria-labelledby',h.id);
 const x=mk('button','rn-shelf-close');x.type='button';x.setAttribute('aria-label','關閉');x.innerHTML='<span aria-hidden="true">&#10005;</span>';
 head.append(h,x);
 const body=mk('div','rn-shelf-body'),toastBox=mk('div','rn-shelf-toast'),footEl=mk('div','rn-shelf-foot');
 toastBox.setAttribute('role','status');toastBox.hidden=true;
 panel.append(head,body,toastBox,footEl);
 const scrim=mk('div','rn-shelf-scrim');
 doc.body.append(space,scrim,panel,tab);doc.body.classList.add('rn-has-shelf');
 let open=false,from=null,lastFocus=null;
 const sh={el:panel,body,tab,head,
  isOpen:()=>open,origin:()=>from,
  open(o=null,{focus}={}){from=o;set(true,focus)},close(){set(false)},
  redraw(){if(open){body.replaceChildren();draw?.(body,sh);footEl.replaceChildren();foot?.(footEl,sh)}sh.refreshTab()},
  refreshTab(){const n=count(),b=badge();tabN.textContent=n?String(n):'';tabB.textContent=b||'';tab.classList.toggle('has-badge',!!b);
   tab.setAttribute('aria-label',tabLabel+(n?'，'+n+' 套':'')+(b?'，'+b:''))},
  toast,setTitle(t){h.textContent=t}};
 function set(on,focusSel){
  if(on===open&&!on)return;
  if(on&&!open)lastFocus=doc.activeElement;
  open=on;panel.classList.toggle('is-open',on);scrim.classList.toggle('is-open',on);panel.inert=!on;panel.setAttribute('aria-hidden',String(!on));
  doc.body.classList.toggle('rn-shelf-open',on);tab.setAttribute('aria-expanded',String(on));
  if(on){sh.redraw();const f=(focusSel&&panel.querySelector(focusSel))||panel.querySelector('.rn-shelf-body :is(button,a,input):not([disabled])')||x;f.focus({preventScroll:true})}
  else{from=null;const back=lastFocus&&lastFocus.isConnected&&lastFocus!==doc.body?lastFocus:tab;back.focus?.({preventScroll:true})}
 }
 // 10 秒內可以就地復原: one message at a time, at the bottom of the drawer (or of the page when it is closed).
 let tTimer=0;
 function toast(text,undo){
  clearTimeout(tTimer);toastBox.replaceChildren(mk('span',null,text));
  if(undo){const b=mk('button','rn-shelf-undo','復原');b.type='button';b.onclick=()=>{clearTimeout(tTimer);toastBox.hidden=true;undo();sh.redraw()};toastBox.append(b)}
  toastBox.hidden=false;toastBox.classList.toggle('is-page',!open);
  (open?panel:doc.body).append(toastBox);if(open)panel.insertBefore(toastBox,footEl);
  tTimer=setTimeout(()=>{toastBox.hidden=true},10000);
  return toastBox.querySelector('button');
 }
 tab.addEventListener('click',()=>set(!open));
 x.onclick=scrim.onclick=()=>set(false);
 doc.addEventListener('keydown',e=>{if(open&&e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();set(false)}});
 panel.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const f=[...panel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex="0"]')].filter(n=>n.offsetParent);if(!f.length)return;
  if(e.shiftKey&&doc.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&doc.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}
 });
 // Phone: the tab moves out of the way while scrolling down, back when scrolling up.
 let lastY=root.scrollY||0;
 root.addEventListener('scroll',()=>{const y=root.scrollY;if(Math.abs(y-lastY)<8)return;tab.classList.toggle('is-away',phone()&&!open&&y>lastY&&y>80);lastY=y},{passive:true});
 sh.refreshTab();
 return sh;
}

// In-site links (top bar, cards): when there are unsaved edits not asked about yet, the link does not leave at once; a small
// card opens below it. Closing the tab, Back, or typing an address are not stopped (no beforeunload box): the edits are
// kept in this browser anyway. Each edit asks once: after 先走 it is not asked again.
//   pending() -> [{key, name, n}]  edits not asked about yet; save(key) -> true when saved; done(keys) marks them asked.
function guardLinks({pending,save,done}){
 let card=null;
 const close=()=>{card?.remove();card=null};
 doc.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target.closest?.('a[href]');if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download')||a.closest('.rn-shelf,.rn-leave'))return;
  let u;try{u=new URL(a.href,root.location.href)}catch{return}
  if(u.origin!==root.location.origin||u.pathname===root.location.pathname&&u.search===root.location.search)return;
  const list=pending();if(!list.length)return;
  e.preventDefault();close();
  card=mk('div','rn-leave');card.setAttribute('role','alertdialog');card.setAttribute('aria-label','還有改動沒存');
  const one=list.length===1?list[0]:null;
  card.append(mk('p',null,one?'「'+one.name+'」還有 '+one.n+' 件改動沒存。':'有 '+list.length+' 套配裝的改動沒存。'),
   mk('p','rn-leave-sub','改動會留在這台瀏覽器，回來還在。'));
  const row=mk('div','rn-leave-btns'),go=()=>{done(list.map(x=>x.key));close();root.location.href=u.href};
  const b=(t,cls,f)=>{const x=mk('button',cls,t);x.type='button';x.onclick=f;row.append(x);return x};
  const first=one&&one.saveable?b('存回再走','rn-leave-main',()=>{if(save(one.key))go()}):null;
  const later=b('先走，改動留著',first?'':'rn-leave-main',go);
  b('留在這頁','',()=>{close();a.focus()});
  card.append(row);
  const r=a.getBoundingClientRect();
  card.style.top=Math.min(root.innerHeight-10,r.bottom+6)+root.scrollY+'px';
  card.style.left=Math.max(8,Math.min(r.left,doc.documentElement.clientWidth-328))+root.scrollX+'px';
  doc.body.append(card);
  // keep it on screen when the link is near the bottom
  const cr=card.getBoundingClientRect();if(cr.bottom>root.innerHeight-8)card.style.top=Math.max(8,r.top-cr.height-6)+root.scrollY+'px';
  (first||later).focus();
 },true);
 doc.addEventListener('keydown',e=>{if(card&&e.key==='Escape'){e.preventDefault();close()}});
 doc.addEventListener('pointerdown',e=>{if(card&&!card.contains(e.target))close()});
}
root.RNShelf={VERSION,create,guardLinks};
})(typeof window!=='undefined'?window:globalThis);
