// BiS 頁共用的介面零件：進本／城內圖示與短標籤、滑過（手機點一下）顯示的說明框。
// 樣式在 bis-ui.css。bis-compare.html、bis-set.html 都載入這一份；之後 bis-check.html 也改用這一份。
(function(root){
'use strict';
const VERSION='7';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

// ---- 兩種數值狀態：進本（副本同步後，主要）和城內（沒同步的角色面板，次要）。圖示一律配兩個字的標籤。
const ICON={
 // 進本：往下壓到一條線，像遊戲的同步裝等符號
 duty:'<svg class="bui-ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2.2v7.6M4.6 6.6 8 10l3.4-3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 13.6h10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 // 城內：房子
 town:'<svg class="bui-ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.4 7.6 8 3l5.6 4.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 7v6.6h8V7M6.7 13.6v-3.3h2.6v3.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
};
const STATE={
 duty:{label:'進本',tip:{h:'進本',lines:[{t:'進副本、裝等同步後的數值'}]}},
 town:{label:'城內',tip:{h:'城內',lines:[{t:'城裡角色面板，還沒同步裝等'}]}}
};
// 說明框內容：h 粗體重點；lines 最多 3 行，dir 'up' / 'down' 會加 ▲▼ 和顏色，'note' 是灰色補充。
function tipHTML(tip){
 if(!tip)return '';
 const sign={up:'▲ ',down:'▼ '};
 return '<b class="bui-tip-h">'+esc(tip.h)+'</b>'+(tip.lines||[]).slice(0,3).map(l=>
  '<span class="bui-tip-l'+(l.dir?' bui-'+l.dir:'')+'">'+(sign[l.dir]||'')+esc(l.t)+(l.v!=null?' <b>'+esc(l.v)+'</b>':'')+'</span>').join('');
}
// 說明框的來源放在 host 裡（不顯示），開啟時複製到頁面上唯一的浮動框，不會被表格或抽屜裁掉。
const src=tip=>tip?'<span class="bui-tip-src" hidden>'+tipHTML(tip)+'</span>':'';
// 狀態標籤：圖示＋兩個字。small=true 給次要（城內）用。
function tag(kind,small){
 const s=STATE[kind];
 return '<span class="bui-st bui-st-'+kind+(small?' bui-small':'')+'" data-tip>'+ICON[kind]+'<span>'+s.label+'</span>'+src(s.tip)+'</span>';
}
// GCD：進本是主數字，城內是下一行的小字。town 為 null 時不顯示城內。
function gcd(main,town,opts={}){
 const f=x=>x==null?'—':Number(x).toFixed(2);
 return '<span class="bui-gcd'+(opts.compact?' bui-compact':'')+(opts.left?' bui-left':'')+'"><span class="bui-gcd-main">'+tag('duty')+'<b class="bui-gcd-v">'+f(main)+'</b></span>'+
  (town!=null?'<span class="bui-gcd-town">'+tag('town',true)+'<span>'+f(town)+'</span></span>':'')+'</span>';
}
// 套用食物開關：按鈕本身是 switch，文字寫「開／關」（不只靠顏色），整顆至少 44px 高，空白鍵與 Enter 都能切換。
// data-act="food"；頁面自己處理點擊。name 是目前選的食物（含加哪兩個屬性），只放在讀屏文字裡。
function foodSwitch(on,name){
 return '<button type="button" class="bui-switch" role="switch" aria-checked="'+!!on+'" data-act="food" aria-label="套用食物'+(name?'：'+esc(name):'')+'">'+
  '<span class="bui-switch-track" aria-hidden="true"><span class="bui-switch-knob"></span></span><span class="bui-switch-t">套用食物<b>'+(on?'開':'關')+'</b></span></button>';
}
// 清空這一邊：小垃圾桶圖示（SVG）。
// ⇥: an arrow ending at a bar, pointing right ('把這套全部套到右邊'); .bui-flip mirrors it for the left (⇤).
const TO_SIDE='<svg class="bui-ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 8h9.2M7.8 4.4 11.4 8l-3.6 3.6M13.6 3.2v9.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TRASH='<svg class="bui-ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 4.2h11M6.2 4.2V2.6h3.6v1.6M4 4.2l.7 9.2h6.6l.7-9.2M6.7 6.6v4.6M9.3 6.6v4.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// 一個帶說明框的數字或文字。as='button' 可以用鍵盤聚焦（焦點時也會開）。
function withTip(inner,tip,{as='span',cls='',attrs=''}={}){
 if(!tip)return '<'+as+(cls?' class="'+cls+'"':'')+(attrs?' '+attrs:'')+'>'+inner+'</'+as+'>';
 return '<'+as+' class="bui-has-tip'+(cls?' '+cls:'')+'" data-tip'+(as==='button'?' type="button"':'')+(attrs?' '+attrs:'')+'>'+inner+src(tip)+'</'+as+'>';
}
// 同一份內容直接顯示（手機抽屜、展開的組成列），樣式和浮動框一樣。
const inline=tip=>tip?'<div class="bui-tip-inline">'+tipHTML(tip)+'</div>':'';

// ---- 浮動說明框
let box=null,host=null;
const doc=root.document;
const canHover=()=>!!root.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
function ensureBox(){
 if(box||!doc)return box;
 box=doc.createElement('div');box.className='bui-tipbox';box.id='bui-tipbox';box.setAttribute('role','tooltip');box.hidden=true;
 doc.body.appendChild(box);return box;
}
function place(){
 if(!box||!host)return;
 const r=host.getBoundingClientRect(),vw=doc.documentElement.clientWidth,vh=doc.documentElement.clientHeight;
 box.style.left='0px';box.style.top='0px';
 const w=box.offsetWidth,h=box.offsetHeight,gap=6;
 let x=r.left+r.width/2-w/2;x=Math.max(8,Math.min(x,vw-w-8));
 let y=r.bottom+gap;if(y+h>vh-8&&r.top-gap-h>8)y=r.top-gap-h;
 box.style.left=Math.round(x)+'px';box.style.top=Math.round(y)+'px';
}
function open(h){
 const s=h.querySelector(':scope > .bui-tip-src');if(!s)return;
 ensureBox();if(host&&host!==h)host.removeAttribute('aria-describedby');
 host=h;box.innerHTML=s.innerHTML;box.hidden=false;h.setAttribute('aria-describedby','bui-tipbox');h.classList.add('bui-tip-on');place();
}
function close(){
 if(host){host.removeAttribute('aria-describedby');host.classList.remove('bui-tip-on')}
 host=null;if(box){box.hidden=true;box.innerHTML=''}
}
// 頁面重畫後呼叫：原本的 host 被換掉就關掉說明框。
function refresh(){if(host&&!host.isConnected)close();else place()}
const hostOf=t=>t?.closest?.('[data-tip]');
if(doc){
 doc.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse'||!canHover())return;const h=hostOf(e.target);if(h&&h!==host)open(h)});
 doc.addEventListener('pointerout',e=>{if(e.pointerType!=='mouse'||!host)return;const to=e.relatedTarget;if(!to||!host.contains(to))close()});
 doc.addEventListener('focusin',e=>{const h=hostOf(e.target);if(h&&h.matches(':focus-visible'))open(h)});
 doc.addEventListener('focusout',e=>{if(host&&host.contains(e.target))close()});
 // 手機（不能滑過）：點一下開、再點一下或點旁邊關。data-tip-touch="off" 的 host 點了做自己的事（例如開抽屜）。
 doc.addEventListener('click',e=>{
  if(canHover())return;
  const h=hostOf(e.target);
  if(h&&h.dataset.tipTouch!=='off'){if(host===h)close();else open(h);return}
  if(host&&!box?.contains(e.target))close();
 },true);
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&host){const h=host;close();if(h.matches('button,[tabindex]'))h.focus()}});
 root.addEventListener?.('scroll',()=>{if(host)place()},{passive:true,capture:true});
 root.addEventListener?.('resize',()=>{if(host)place()});
}
// The line under a BiS page's title: the TC patch the sets are for (one place: bis-core TC_PATCH) and that the
// recommendations follow it. core: the page's BisCore instance.
function tcLine(core){
 const p=core.TC_PATCH;
 return '<p class="bui-tcver"><a href="'+core.tcPatchURL(p)+'" target="_blank" rel="noopener noreferrer">繁中服 '+p+'</a><span>推薦配裝依繁中服目前版本計算</span></p>';
}
// Where a set comes from, the same tag on every BiS page (配裝來源, 配裝比較, 分享的配裝, 我的配裝): the word and the
// border tell the two apart (not colour alone). src: {k:'rn', tv} worked out by this site; {k:'ext', host, title, url}
// an original table elsewhere. link: false inside a button (no link in a link); the link goes next to it there.
// What the BiS pages call where a set comes from: one list (配裝來源, 配裝比較, 換裝建議, 分享的配裝, 我的配裝).
// 本站算的是主角，外站的套只拿來對答案（站主 2026-12-23）。
const WORDS={rn:'本站計算',own:'本站建議配裝',ext:'外站',extTable:'外站原表',extSet:'外站原表的配裝'};
const SRC_ESC=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function srcText(src){
 if(src?.k==='rn')return WORDS.rn+'・繁中服 '+(src.tv||'');
 if(src?.k==='ext')return [src.host,src.title].filter(Boolean).join('・');
 return '';
}
function srcTag(src,{link=true}={}){
 if(src?.k==='rn')return '<span class="bui-src own"><b>'+WORDS.rn+'</b><span>繁中服 '+SRC_ESC(src.tv||'')+'</span></span>'+(link?' <a class="bui-src-a" href="guides.html#bis-calc">怎麼算的</a>':'');
 if(src?.k==='ext')return '<span class="bui-src ext"><b>'+WORDS.ext+'</b><span>'+SRC_ESC([src.host,src.title].filter(Boolean).join('・'))+'</span></span>'+
  (link&&src.url?' <a class="bui-src-a" href="'+SRC_ESC(src.url)+'" target="_blank" rel="noopener noreferrer">原表 ↗</a>':'');
 return '';
}
// Item icons come from another site (xivapi). One that fails to load (404, offline, blocked) becomes the same placeholder
// a piece without an icon has: the first character of its slot (data-ph), decorative like the image (alt="" ↔ aria-hidden).
// While it is still loading nothing changes. error does not bubble: caught on the way down. The pages draw icons only
// after this file has run (it is first in their script list).
root.document?.addEventListener('error',e=>{
 const t=e.target;if(!t||t.tagName!=='IMG'||t.dataset.ph==null||!t.isConnected)return;
 const s=root.document.createElement('span');s.className=t.className;s.setAttribute('aria-hidden','true');s.dataset.iconFailed='1';s.textContent=t.dataset.ph;
 t.replaceWith(s);
},true);
// The row on top of the three BiS pages (gnav.bis_pages): each link takes the duty and job open here, so the next page
// opens on them. Nothing else is carried: each page keeps its own sides, target and 已換上 per duty and job.
function pageLinks(duty,job){
 for(const a of root.document?.querySelectorAll?.('nav.bis-pages a[data-page]')||[])a.href=a.dataset.page+(duty&&job?'?'+new URLSearchParams({duty,job}):'');
}
root.BisUI={VERSION,WORDS,pageLinks,srcTag,srcText,tcLine,ICON,STATE,TRASH,TO_SIDE,foodSwitch,tag,gcd,tipHTML,withTip,inline,refresh,close,isOpen:()=>!!host};
})(typeof window!=='undefined'?window:globalThis);
