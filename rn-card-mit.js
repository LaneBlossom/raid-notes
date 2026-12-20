/* 絕亞攻略頁「ST 一圖流」：每張卡標出 ST 要按的技能＋打本用小卡（填滿畫面，不捲動）。
   資料只有一份：時間軸筆記（tea.html）的減傷安排。預設由 tea/card_mit_data.mjs 產生、組裝時嵌在
   #rn-card-mit-data；使用者在 tea.html 編輯過的列讀 localStorage「tea-custom」，在別的分頁改了會即時更新。
   技能圖示在 img/tea/skills/（從 XIVAPI 下載後存進 repo，不在網頁上直接連 XIVAPI），每個圖示旁邊都寫技能名稱。
   一張卡涵蓋「自己的時間～下一張卡的時間之前」的時間軸列；ST 的安排裡只取職業技能表上有的技能名稱。
   ?card=p3 / ?card=p4：只顯示打本用小卡（電腦開成小視窗放副螢幕，手機開新分頁）。 */
(function(){
'use strict';
const box=document.getElementById('rn-card-mit-data');if(!box)return;
const D=JSON.parse(box.textContent),SLOT=D.slot,KEY='tea-guide-cardmit',SRC_KEY='tea-custom';
const PNAME={4:'P3',5:'P4'},BLOCK={4:'p3-b1',5:'p4-b1'};
const MIN=12,MAX=24,TWO_COLS=900;                 // 小卡內文字級（px）下限、上限；視窗寬到 900px 分兩欄
const sec=s=>{const m=/^(\d+):(\d+)/.exec(s||'');return m?+m[1]*60+ +m[2]:null};
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
let on=true;try{on=localStorage.getItem(KEY)!=='0'}catch(e){}

function custom(){try{const t=JSON.parse(localStorage.getItem(SRC_KEY)||'null');if(t&&t.v===1)return {rows:t.rows||{},party:t.party||{}}}catch(e){}return {rows:{},party:{}}}
function ctx(){const c=custom(),job=c.party[SLOT]||D.party[SLOT],J=D.jobs[job]||{n:job,r:'tank',sk:[]};
  return {c,J,sk:[...J.sk,...(D.role[J.r]||[])],edited:D.rows.some(r=>r.id in c.rows)}}
// 一列 ST 的安排 → 技能（照出現順序；「4 下吃完退避」這種說明只取出「退避」）
function skillsIn(text,sk){const out=[];for(const [n,ty] of sk){const i=text.indexOf(n);if(i>=0)out.push({n,ty,i})}return out.sort((a,b)=>a.i-b.i)}
function mitsFor(x,pi,from,to){const got=[],seen=new Set();
  for(const r of D.rows){if(r.pi!==pi)continue;const s=sec(r.t);if(s===null||s<from||s>=to)continue;
    for(const a of (x.c.rows[r.id]||r.def))if(a.s===SLOT)for(const k of skillsIn(a.k,x.sk))if(!seen.has(k.n)){seen.add(k.n);got.push(k)}}
  return got}
// 每個技能＝遊戲圖示＋技能名稱（沒有圖檔時只顯示名稱）。外框：團減＝綠、自己的技能＝藍
function icons(list){const w=el('span','rn-cm-mit');w.setAttribute('role','img');
  w.setAttribute('aria-label','ST 要按：'+list.map(x=>x.n).join('、'));
  for(const x of list){const k=el('span','rn-cm-k rn-cm-'+x.ty);k.title=x.n+(x.ty==='team'?'（團減）':'');
    if(D.icons[x.n]){const i=el('img','rn-cm-ic');i.src=D.icons[x.n];i.alt='';i.width=i.height=40;i.decoding='async';k.append(i)}
    k.append(el('span','rn-cm-kn',x.n));w.append(k)}
  return w}
function decorate(root,pi,x){const arts=[...root.querySelectorAll('article.sp')];
  const ts=arts.map(a=>sec(a.querySelector('.st')?.textContent));
  arts.forEach((a,i)=>{a.querySelector('.rn-cm-mit')?.remove();if(ts[i]===null)return;
    const list=mitsFor(x,pi,ts[i],ts.slice(i+1).find(t=>t!==null)??1e9);if(!list.length)return;
    const h=a.querySelector('h4');h.insertBefore(icons(list),h.querySelector('.figbtn'))})}

function sw(){const b=el('button','rn-cm-sw');b.type='button';b.setAttribute('role','switch');b.setAttribute('aria-checked',String(on));
  b.innerHTML='<span class="rn-cm-knob" aria-hidden="true"></span><span><span class="rn-cm-swl">顯示</span>減傷</span>';
  b.onclick=()=>setOn(!on);return b}
function setOn(v){on=v;try{localStorage.setItem(KEY,on?'1':'0')}catch(e){}paint();if(card)fit()}
function paint(){document.documentElement.classList.toggle('rn-cm-on',on);document.querySelectorAll('.rn-cm-sw').forEach(b=>b.setAttribute('aria-checked',String(on)))}
function srcText(x){return (x.edited?'減傷照你在時間軸筆記的安排':'減傷照時間軸筆記的預設')+'（ST・'+x.J.n+'）'}
function refresh(){const x=ctx();
  for(const [id,pi] of Object.entries(D.phases)){const b=document.getElementById(id);if(!b)continue;decorate(b,pi,x);
    const s=b.querySelector('.rn-cm-src a');if(s)s.textContent=srcText(x)}
  if(card)fit()}

function cardUrl(pi){return location.pathname.replace(/[^/]*$/,'')+'tea-guide.html?card='+(pi===4?'p3':'p4')}
function openCard(pi){const u=cardUrl(pi);
  if(matchMedia('(min-width:700px)').matches){const w=window.open(u,'rn-tea-card','popup,width=560,height=900');if(w){w.focus();return}}
  location.href=u}
function bar(pi,x){const d=el('div','rn-cm-bar');
  const src=el('span','rn-cm-src'),a=el('a',null,srcText(x));a.href='tea.html#st';a.title='到時間軸筆記改 ST 的減傷';src.append(a);
  const f=el('button','rn-cm-open rn-ui-button rn-ui-secondary','打本用小卡');f.type='button';
  f.title='電腦開小視窗（可拖到副螢幕），手機開新分頁；自動縮放到一個畫面放得下';f.onclick=()=>openCard(pi);
  d.append(sw(),src,f);return d}

/* ---------- 打本用小卡 ---------- */
let card=null,cur=4,page=0,pages=[],forceFull=false;
function openView(pi){cur=pi;document.documentElement.classList.add('rn-cm-card');
  card=el('main','rn-cm-view');card.setAttribute('aria-label','絕亞 ST 一圖流：打本用小卡');
  const top=el('div','rn-cm-top'),seg=el('div','rn-cm-seg');seg.setAttribute('role','group');seg.setAttribute('aria-label','階段');
  for(const p of [4,5]){const b=el('button',null,PNAME[p]);b.type='button';b.dataset.p=p;b.onclick=()=>{cur=p;page=0;try{history.replaceState(null,'',cardUrl(p))}catch(e){}build()};seg.append(b)}
  const note=el('span','rn-cm-note'),pg=el('span','rn-cm-pg'),x=el('button','rn-cm-x','關閉');x.type='button';
  x.onclick=()=>{window.close();setTimeout(()=>{location.href='tea-guide.html#'+(cur===4?'p3':'p4')},150)};
  top.append(seg,sw(),note,pg,x);
  const body=el('div','rn-cm-body'),foot=el('p','rn-cm-foot','FINAL FANTASY XIV © SQUARE ENIX'+(Object.keys(D.icons).length?'・技能圖示取自 XIVAPI':''));
  card.append(top,body,foot);document.body.append(card);build()}
function cards(){const src=document.getElementById(BLOCK[cur]);
  return [...src.querySelectorAll('article.sp')].map(a=>{const c=a.cloneNode(true);
    c.querySelectorAll('.vsg,.figbtn,.figs,.rn-cm-detail').forEach(n=>n.remove());c.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));return c})}
function build(){card.querySelectorAll('.rn-cm-seg button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.p===cur)));
  document.title='ST 一圖流 '+PNAME[cur]+'｜絕亞小卡';page=0;fit()}
function layout(list,fs,cols){const body=card.querySelector('.rn-cm-body');body.replaceChildren(...list);
  body.style.fontSize=fs+'px';body.style.columnCount=cols;
  return body.scrollWidth<=body.clientWidth+1&&body.scrollHeight<=body.clientHeight+1}
function fitOne(list,cols){if(!layout(list,MIN,cols))return null;let lo=MIN,hi=MAX,best=MIN;
  for(let i=0;i<9;i++){const m=(lo+hi)/2;if(layout(list,m,cols)){best=m;lo=m}else hi=m}return best}
function fit(){if(!card)return;const cols=innerWidth>=TWO_COLS?2:1,body=card.querySelector('.rn-cm-body');
  body.classList.remove('rn-cm-compact');let compact=false,all=cards(),fs=fitOne(all,cols);
  if(fs===null&&!forceFull){body.classList.add('rn-cm-compact');compact=true;all=cards();fs=fitOne(all,cols)}   // 第二步：收起示意圖和截圖
  if(fs!==null)pages=[all];
  else{pages=[];let p=[];                                                                                      // 第三步：照時間分段
    for(const c of all){const t=[...p,c];if(p.length&&!layout(t.map(n=>n.cloneNode(true)),MIN,cols)){pages.push(p);p=[c]}else p=t}
    if(p.length)pages.push(p)}
  page=Math.min(page,pages.length-1);
  const note=card.querySelector('.rn-cm-note');note.replaceChildren();
  if(compact||forceFull){const t=el('span','rn-cm-nt',compact?'示意圖已收起，才放得進'+(pages.length>1?' '+pages.length+' 段':'一個畫面'):'示意圖分段顯示');
    const b=el('button',null,compact?'顯示示意圖':'收起示意圖');b.type='button';b.setAttribute('aria-pressed',String(!compact));
    b.onclick=()=>{forceFull=!forceFull;page=0;fit()};note.append(t,b)}
  card.dataset.compact=compact?'1':'0';show(cols)}
function show(cols){const fs=fitOne(pages[page].map(n=>n.cloneNode(true)),cols)??MIN;layout(pages[page],fs,cols);
  const pg=card.querySelector('.rn-cm-pg');pg.replaceChildren();
  if(pages.length>1){const prev=el('button'),next=el('button');prev.type=next.type='button';
    prev.innerHTML='‹<span class="rn-cm-pl"> 上一段</span>';next.innerHTML='<span class="rn-cm-pl">下一段 </span>›';
    prev.setAttribute('aria-label','上一段');next.setAttribute('aria-label','下一段');prev.disabled=page===0;next.disabled=page===pages.length-1;
    prev.onclick=()=>go(-1);next.onclick=()=>go(1);pg.append(prev,el('span',null,(page+1)+'／'+pages.length),next)}
  const b=card.querySelector('.rn-cm-body');
  card.dataset.fs=fs.toFixed(1);card.dataset.pages=pages.length;card.dataset.cols=cols;
  card.dataset.over=String(b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1)}
function go(d){const n=page+d;if(n<0||n>=pages.length)return;page=n;show(+card.dataset.cols)}
let rz=0;const refit=()=>{if(!card)return;cancelAnimationFrame(rz);rz=requestAnimationFrame(fit)};addEventListener('resize',refit);
// 網頁字型載入後字寬會變：照新字型重算一次，不然最後一張卡會被擠到畫面外（手機最明顯）
document.fonts?.ready.then(refit);document.fonts?.addEventListener?.('loadingdone',refit);
addEventListener('keydown',e=>{if(!card||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,textarea,select'))return;
  if(['ArrowRight','PageDown',' '].includes(e.key)&&pages.length>1){e.preventDefault();go(1)}
  else if(['ArrowLeft','PageUp'].includes(e.key)&&pages.length>1){e.preventDefault();go(-1)}});
// 別的分頁改了時間軸筆記的減傷，或切了開關：這裡跟著更新（副螢幕的小卡不用重新整理）
addEventListener('storage',e=>{if(e.key===SRC_KEY||e.key===null)refresh();if(e.key===KEY){on=e.newValue!=='0';paint();if(card)fit()}});

const x0=ctx();
for(const [id,pi] of Object.entries(D.phases)){const b=document.getElementById(id);if(!b)continue;decorate(b,pi,x0);
  const g=b.querySelector('.spgrid');if(g)g.parentElement.insertBefore(bar(pi,x0),g)}
paint();
const want=new URLSearchParams(location.search).get('card');
if(want==='p3'||want==='p4')openView(want==='p3'?4:5);
window.RN_CARD_MIT={state:()=>card&&{compact:card.dataset.compact==='1',over:card.dataset.over==='true',fs:+card.dataset.fs,pages:+card.dataset.pages,cols:+card.dataset.cols,page}};
})();
