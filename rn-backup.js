/* 從備份檔還原（12/18）：只給「自己下載的備份檔」用；拿別人的筆記走分享連結。
   - 全站入口：首頁「我的筆記」區、右下「我的筆記」面板、我的筆記管理頁、時間軸筆記入口頁的「我的筆記」分頁。
     選檔 → 用檔案裡的副本代碼（code）找到副本 → 確認 → 直接存成那個副本的筆記 → 打開那一頁顯示結果。
   - 筆記頁的次要入口：工具列「⋯ 備份與還原」（下載備份檔、從備份檔還原、換回還原前的筆記）。
   - 預設整份取代；取代前自動留一份（<前綴>import-undo＋IndexedDB <IMGK>-undo），打開頁面可「換回還原前的筆記」。
   - 不進編輯模式：編輯模式中帳號同步會暫停，所以還原後一定在非編輯狀態。
   副本代碼表 window.RN_CODE_PAGES 由 rn_ui.install 組裝時產生（rn-backup-pages.js）。 */
(()=>{
'use strict';
const MAP=window.RN_CODE_PAGES||{};
const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const button=(t,fn,cls)=>{const b=mk('button',cls,t);b.type='button';b.onclick=fn;return b};
const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return (d.getMonth()+1)+'/'+d.getDate()+' '+p(d.getHours())+':'+p(d.getMinutes())};
const count=o=>Object.keys(o||{}).length;
const imgCount=m=>Object.values(m||{}).reduce((a,b)=>a+(Array.isArray(b)?b.length:0),0);
const EMPTY=()=>({v:1,party:{},rows:{},press:{},notes:{},pos:{},tags:{}});
// 比內容用：拿掉空物件、鍵排序
const canon=x=>!x||typeof x!=='object'?x:Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().filter(k=>!(x[k]&&typeof x[k]==='object'&&!Array.isArray(x[k])&&!Object.keys(x[k]).length)).map(k=>[k,canon(x[k])]));
const same=(a,b)=>JSON.stringify(canon(a||EMPTY()))===JSON.stringify(canon(b||EMPTY()));
const synced=()=>{const me=read('raid-notes-sched')?.me;return !!(me?.id&&localStorage.getItem('rn-note-sync-owner')===me.id)};
const syncLine=()=>synced()?'帳號會自動同步，換裝置也看得到。':'目前存在這台瀏覽器；登入後會同步到帳號。';

/* 摘要：keep(id) 決定哪些行算數（筆記頁用頁面的 ROWBYID；其他頁不知道有哪些行，全部算） */
function facts(c,imgs,keep=()=>true,jobName=null){
  const out=[];if(!c)return out;const ids=o=>Object.keys(o||{}).filter(keep);
  if(ids(c.rows).length)out.push('減傷 '+ids(c.rows).length+' 招');
  const party=Object.entries(c.party||{});
  if(party.length)out.push(jobName?'職業：'+party.map(([s,j])=>s+' '+jobName(j)).join('、')+(party.length<8?'（其他照預設）':''):'職業 '+party.length+' 人');
  const n=new Set([...ids(c.notes),...ids(imgs)]).size,ni=imgCount(imgs);
  if(n)out.push('筆記 '+n+' 則'+(ni?'（'+ni+' 張圖）':''));
  if(ids(c.tags).length)out.push('標籤 '+ids(c.tags).length+' 行');
  if(ids(c.pos).length)out.push('站位 '+ids(c.pos).length+' 行');
  if(typeof c.strat==='string'&&c.strat)out.push('打法：'+c.strat);
  return out;
}

/* IndexedDB：跟筆記頁同一個資料庫（raid-notes / imgs） */
function db(){return new Promise((res,rej)=>{const q=indexedDB.open('raid-notes',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('imgs'))q.result.createObjectStore('imgs')};q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbGet(k){const d=await db();return new Promise(r=>{const g=d.transaction('imgs').objectStore('imgs').get(k);g.onsuccess=()=>{r(g.result||null);d.close()};g.onerror=()=>{r(null);d.close()}})}
async function idbPut(k,v){const d=await db();return new Promise((r,j)=>{const t=d.transaction('imgs','readwrite');v==null?t.objectStore('imgs').delete(k):t.objectStore('imgs').put(v,k);t.oncomplete=()=>{d.close();r()};t.onerror=t.onabort=()=>{d.close();j(t.error)}})}

/* 對話框：不依賴其他樣式檔，首頁、管理頁、筆記頁都能用 */
function dialog(title){
  const d=mk('dialog','rnb-dialog'),h=mk('div','rnb-head'),hd=mk('h2',null,title);
  hd.id='rnb-h-'+Math.random().toString(36).slice(2);
  h.append(hd,button('關閉',()=>d.close(),'rnb-btn'));d.setAttribute('aria-labelledby',hd.id);d.append(h);document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});return d;
}
function chooser(onFile){const fi=mk('input');fi.type='file';fi.accept='.json,application/json';fi.hidden=true;fi.onchange=()=>{const f=fi.files[0];fi.value='';if(f)onFile(f)};return fi}
async function parse(f){
  let j;try{j=JSON.parse(await f.text())}catch(e){throw Error('這個檔案讀不出來。請選從 Raid Notes 下載的備份檔（.json）。')}
  if(j?.app!=='raid-notes'||!j.data||typeof j.data!=='object'||j.data.v!==1)throw Error('這不是 Raid Notes 的筆記備份檔，沒有做任何變更。');
  if(!j.code)throw Error('這個備份檔沒有記錄是哪個副本，沒辦法自動放回。請打開那個副本的筆記頁，用「⋯ 備份與還原」選這個檔。');
  return j;
}

/* 同一件事一個入口：舊的「編輯減傷 → 從備份復原／下載備份檔」整組拿掉（筆記頁改用工具列「⋯ 備份與還原」；示範頁不需要） */
document.querySelector('.rn-ed-share')?.remove();
for(const id of ['ed-import','ed-export'])document.getElementById(id)?.remove();

/* ================= 筆記頁 ================= */
const NOTE=typeof custom!=='undefined'&&typeof IMGK!=='undefined'&&typeof saveCustom==='function'&&!!document.getElementById('rn-share-link')&&!(window.RaidNoteShareConfig||{}).demo;
const PK=NOTE?IMGK.replace(/img$/,''):null;
let note=null;
if(NOTE)note=(()=>{
  const UNDO=PK+'import-undo',UNDO_IMG=IMGK+'-undo';
  const ids=o=>Object.keys(o||{}).filter(id=>ROWBYID[id]);
  const jobName=j=>JOBS[j]?.s||j;
  const here=(c,imgs)=>facts(c,imgs,id=>!!ROWBYID[id],jobName);
  const ready=()=>typeof rnShareImagesReady!=='undefined'?rnShareImagesReady:Promise.resolve();
  const editing=()=>document.getElementById('edit-btn')?.getAttribute('aria-pressed')==='true';
  const undoInfo=()=>read(UNDO);
  const share=document.getElementById('rn-share-link');

  async function download(c=custom,imgs=NIMG,suffix=''){
    await ready();
    const d=new Date(),pad=n=>String(n).padStart(2,'0');
    const a=mk('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'raid-notes',code:P1,v:1,data:c,imgs})],{type:'application/json'}));
    a.download=document.title.split('｜')[0].replace(/\s+/g,'').replace(/[<>:"/\\|?*]/g,'_')+suffix+'_'+d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'.json';
    document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
  }
  async function keepBefore(file){
    await ready();
    localStorage.setItem(UNDO,JSON.stringify({at:stamp(),file,custom,setup:localStorage.getItem(PK+'setup')}));
    await idbPut(UNDO_IMG,NIMG);
  }
  function leaveEditing(){if(editing())document.getElementById('ed-done')?.click()}   // 編輯模式中同步會暫停：還原後回到一般畫面
  async function undo(){
    const u=undoInfo();if(!u)return;
    const imgs=await idbGet(UNDO_IMG).catch(()=>null);
    custom=Object.assign(EMPTY(),u.custom||{});NIMG=imgs||{};
    try{u.setup?localStorage.setItem(PK+'setup',u.setup):localStorage.removeItem(PK+'setup')}catch(e){}
    await imgSave();saveCustom();
    localStorage.removeItem(UNDO);await idbPut(UNDO_IMG,null).catch(()=>{});
    if(!u.setup){sessionStorage.setItem('rn-restore-undone',JSON.stringify({k:PK,at:u.at}));location.reload();return}   // 回到還沒設定過的空白頁：重新整理，讓「開始前先設定一下」回來
    applyAssign();render();leaveEditing();
    result(['已換回還原前的筆記（'+u.at+'）。'],false);refreshMenu();
  }
  function setupDone(){
    // 備份帶了職業，就不用再問「開始前先設定一下」；「尚未編輯」那句也不對了
    try{if(!localStorage.getItem(PK+'setup'))localStorage.setItem(PK+'setup','party')}catch(e){}
    const bn=document.querySelector('.blanknote');if(bn)bn.hidden=true;
    const box=document.getElementById('setup');
    if(box&&!box.classList.contains('mini')){box.classList.add('mini');box.textContent='';const p=mk('p');p.append(mk('span','chip','全隊視角'),document.createTextNode(' 職業已從備份帶入'));box.append(p);}
  }
  function restoreAll(o,imgs){
    const c=EMPTY();
    for(const k of ['party','press'])for(const [id,v] of Object.entries(o[k]||{}))c[k][id]=v;
    for(const k of ['rows','notes','pos','tags'])for(const id of ids(o[k]))c[k][id]=o[k][id];
    if(typeof o.strat==='string'&&o.strat!==STRAT)c.strat=o.strat;
    custom=c;NIMG={};if(imgs)for(const id of ids(imgs))if(Array.isArray(imgs[id]))NIMG[id]=imgs[id].slice(0,8);
  }
  function mergePart(o,imgs,pick,opt){
    // 只還原部分：沿用原本的合併規則（沒勾的職責保留目前版本，筆記接在後面）
    mergeImport(o,pick,opt.press);
    if(opt.strat){if(o.strat===STRAT)delete custom.strat;else custom.strat=o.strat}
    if(opt.tags){custom.tags=custom.tags||{};for(const id of ids(o.tags))if(Array.isArray(o.tags[id])){if(sameL(o.tags[id],hintsOf(ROWBYID[id])))delete custom.tags[id];else custom.tags[id]=o.tags[id].slice(0,6)}}
    if(opt.pos){custom.pos=custom.pos||{};for(const id of ids(o.pos)){if(o.pos[id]===(ROWBYID[id].pos||''))delete custom.pos[id];else custom.pos[id]=o.pos[id]}}
    if(opt.notes){for(const id of ids(o.notes))custom.notes[id]=custom.notes[id]&&custom.notes[id]!==o.notes[id]?custom.notes[id]+'\n'+o.notes[id]:o.notes[id];
      if(imgs)for(const id of ids(imgs))if(Array.isArray(imgs[id]))NIMG[id]=(NIMG[id]||[]).concat(imgs[id].filter(x=>!(NIMG[id]||[]).some(y=>NPS(y)===NPS(x)))).slice(0,8)}
  }
  async function apply(o,imgs,file,part){
    await keepBefore(file);
    if(part)mergePart(o,imgs,part.pick,part.opt);else restoreAll(o,imgs);
    await imgSave();saveCustom();applyAssign();render();leaveEditing();
    if(count(custom.party))setupDone();
    done(file);refreshMenu();
  }
  function done(file){result(['已從「'+file+'」還原並存好：'+(here(custom,NIMG).join('、')||'這頁現在是空白的')+'。',syncLine()],true)}

  let bar=null;
  function result(lines,canUndo){
    bar?.remove();bar=mk('div','rnb-result');bar.setAttribute('role','status');
    const txt=mk('p');txt.append(mk('b',null,'✓ '),document.createTextNode(lines[0]));if(lines[1])txt.append(mk('small',null,lines[1]));
    const acts=mk('div','rnb-acts');
    if(canUndo&&undoInfo())acts.append(button('換回還原前的筆記',undo,'rnb-btn'));
    acts.append(button('關閉',()=>{bar.remove();bar=null},'rnb-btn rnb-quiet'));
    bar.append(txt,acts);
    (share.closest('section')||share.parentElement).after(bar);bar.scrollIntoView({block:'nearest'});
  }
  function partPicker(o,imgs){
    const det=mk('details','rnb-adv');det.append(mk('summary',null,'只還原部分（進階）'),mk('p','rnb-muted','沒勾的職責保留這頁目前的版本；筆記會接在原本的後面。'));
    const grid=mk('div','rnb-grid'),cbs=[],{cnt}=diffSlots(o);
    for(const sl of SLOTS){const l=mk('label'),cb=mk('input');cb.type='checkbox';cb.value=sl;cb.checked=true;
      const j=JOBS[(o.party||{})[sl]||DEF_PARTY[sl]];l.append(cb,document.createTextNode(' '+sl+' '+(j?j.s:'')),mk('small',null,cnt[sl]?' 改了 '+cnt[sl]+' 招':' 沒有改動'));cbs.push(cb);grid.append(l)}
    const extra=[['notes','筆記',new Set([...ids(o.notes),...ids(imgs)]).size],['tags','標籤',ids(o.tags).length],['pos','站位',ids(o.pos).length],['press','按鍵時間',ids(o.press).length],['strat','打法',typeof o.strat==='string'&&o.strat!==stratOf()?1:0]];
    const ex=mk('div','rnb-grid');for(const [k,t,n] of extra){if(!n)continue;const l=mk('label'),cb=mk('input');cb.type='checkbox';cb.checked=true;cb.dataset.k=k;l.append(cb,document.createTextNode(' '+t));ex.append(l)}
    det.append(grid,ex);
    det.read=()=>{if(!det.open)return null;const opt={};for(const cb of ex.querySelectorAll('input'))opt[cb.dataset.k]=cb.checked;return {pick:new Set(cbs.filter(c=>c.checked).map(c=>c.value)),opt}};
    return det;
  }
  async function confirmHere(o,imgs,file){
    await ready();
    const d=dialog('從備份檔還原'),have=here(o,imgs),now=here(custom,NIMG);
    d.append(mk('p','rnb-muted','檔案：'+file));
    if(now.length&&same(o,custom)&&!imgCount(imgs)===!imgCount(NIMG)){
      d.append(mk('p',null,'✓ 這份備份跟這頁目前的內容一樣，不用再還原。'));
      const ok=button('關閉',()=>d.close(),'rnb-btn rnb-primary'),a=mk('div','rnb-acts');a.append(ok);d.append(a);d.showModal();ok.focus();return;
    }
    const ul=mk('ul','rnb-facts');have.forEach(t=>ul.append(mk('li',null,t)));
    d.append(mk('h3',null,'這份備份有'),have.length?ul:mk('p',null,'這份備份是空的。'));
    if(now.length){
      const w=mk('div','rnb-warn');
      w.append(mk('h3',null,'⚠ 這頁已經有筆記'),mk('p',null,'目前：'+now.join('、')+'。'),
        mk('p',null,'還原後這頁會換成備份裡的內容。還原前會自動留一份目前的筆記，之後可以按「換回還原前的筆記」回來。'),
        button('先下載目前的內容',()=>download(custom,NIMG,'_還原前'),'rnb-link'));
      d.append(w);
    }else d.append(mk('p','rnb-muted','這頁目前沒有筆記，還原後就是這份備份的內容。'));
    const adv=partPicker(o,imgs),st=mk('p','rnb-err');st.setAttribute('role','alert');
    const label=()=>adv.open?'還原勾選的項目':now.length?'還原並取代目前筆記':'還原';
    const go=button(label(),async()=>{
      const part=adv.read();if(part&&!part.pick.size&&!Object.values(part.opt).some(Boolean)){st.textContent='請至少勾一項。';return}
      go.disabled=true;try{await apply(o,imgs,file,part);d.close()}catch(e){st.textContent='存不進去（瀏覽器空間不足或被封鎖），請再試一次。';go.disabled=false}
    },'rnb-btn rnb-primary');
    adv.ontoggle=()=>{go.textContent=label()};
    const a=mk('div','rnb-acts');a.append(go,button('取消',()=>d.close(),'rnb-btn'));
    d.append(adv,st,a);d.showModal();go.focus();
  }
  function problem(msg){const d=dialog('沒有還原');const ok=button('知道了',()=>d.close(),'rnb-btn rnb-primary');d.append(mk('p',null,msg),ok);d.showModal();ok.focus()}
  const fi=chooser(async f=>{
    let j;try{j=await parse(f)}catch(e){problem(e.message);return}
    if(!PFX.includes(j.code)){
      const t=MAP[j.code];
      if(t){choose(j,t,f.name);return}   // 別的副本的備份：照全站流程放回那個副本
      problem('認不出這是哪個副本的備份（代碼 '+String(j.code).replace(/:$/,'')+'），可能已下架或改名，沒有做任何變更。');return;
    }
    confirmHere(j.data,j.imgs||null,f.name);
  });
  // 工具列「⋯ 備份與還原」
  const wrap=mk('span','rnb-wrap'),mb=button('⋯ 備份與還原',()=>toggle(menu.hidden),'rns-share-entry rnb-menu-btn');
  mb.setAttribute('aria-haspopup','menu');mb.setAttribute('aria-expanded','false');mb.setAttribute('aria-controls','rnb-menu');
  const menu=mk('div','rnb-menu');menu.id='rnb-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','備份與還原');menu.hidden=true;
  function item(t,sub,fn){const b=button('',()=>{toggle(false);fn()});b.setAttribute('role','menuitem');b.tabIndex=-1;b.append(mk('span',null,t));if(sub)b.append(mk('small',null,sub));return b}
  function refreshMenu(){
    menu.textContent='';
    menu.append(item('下載備份檔','減傷、職業、筆記、圖片、標籤全部',()=>download()),
      item('從備份檔還原…','選 .json 檔，還原前會先讓你確認',()=>fi.click()));
    const u=undoInfo();if(u)menu.append(item('換回還原前的筆記','回到 '+u.at+' 還原前的樣子',undo));
  }
  const items=()=>[...menu.querySelectorAll('[role=menuitem]')];
  function toggle(on){
    if(on)(matchMedia('(max-width:650px)').matches?document.body:wrap).append(menu);   // 手機從底部滑出：放到 body 才不會被頂欄、浮動按鈕蓋住
    menu.hidden=!on;mb.setAttribute('aria-expanded',String(on));if(on){refreshMenu();items()[0]?.focus()}
  }
  menu.addEventListener('keydown',e=>{
    const l=items(),i=l.indexOf(document.activeElement);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();l[(i+(e.key==='ArrowDown'?1:l.length-1))%l.length]?.focus()}
    else if(e.key==='Home'){e.preventDefault();l[0]?.focus()}else if(e.key==='End'){e.preventDefault();l[l.length-1]?.focus()}
    else if(e.key==='Tab'){toggle(false)}
  });
  document.addEventListener('click',e=>{if(!menu.hidden&&!wrap.contains(e.target)&&!menu.contains(e.target))toggle(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){toggle(false);mb.focus()}});
  wrap.append(mb,fi);share.after(wrap);refreshMenu();

  try{const r=JSON.parse(sessionStorage.getItem('rn-restore-undone')||'null');
    if(r&&r.k===PK){sessionStorage.removeItem('rn-restore-undone');result(['已換回還原前的筆記（'+r.at+'）。'],false)}}catch(e){}
  // 從全站入口過來：內容已經存好，這裡只顯示結果
  try{const r=JSON.parse(sessionStorage.getItem('rn-restore-result')||'null');
    if(r&&r.k===PK){sessionStorage.removeItem('rn-restore-result');ready().then(()=>{if(count(custom.party))setupDone();done(r.file)})}}catch(e){}
  return {confirmHere};
})();

/* ================= 全站入口 ================= */
function choose(j,t,file){
  if(note&&t.k===PK){note.confirmHere(j.data,j.imgs||null,file);return}   // 就是這一頁：在這頁還原，不用重新整理
  const d=dialog('還原到「'+t.name+'」'),now=read(t.k+'custom'),have=facts(j.data,j.imgs),cur=facts(now,null);
  d.append(mk('p','rnb-muted','檔案：'+file));
  if(cur.length&&same(j.data,now)){
    d.append(mk('p',null,'✓ 這份備份跟「'+t.name+'」目前的筆記一樣，不用再還原。'));
    const a=mk('div','rnb-acts'),open=mk('a','rnb-btn rnb-primary','打開這份筆記');open.href=t.h;a.append(open,button('關閉',()=>d.close(),'rnb-btn'));d.append(a);d.showModal();open.focus();return;
  }
  const ul=mk('ul','rnb-facts');have.forEach(x=>ul.append(mk('li',null,x)));
  d.append(mk('h3',null,'這份備份有'),have.length?ul:mk('p',null,'這份備份是空的。'));
  if(cur.length){
    const w=mk('div','rnb-warn');
    w.append(mk('h3',null,'⚠ 這個副本已經有筆記'),mk('p',null,'目前：'+cur.join('、')+'。'),
      mk('p',null,'還原後會換成備份裡的內容。還原前會自動留一份目前的筆記，打開頁面後可以按「換回還原前的筆記」回來。'));
    d.append(w);
  }else d.append(mk('p','rnb-muted','這個副本目前沒有筆記，還原後就是這份備份的內容。'));
  const st=mk('p','rnb-err');st.setAttribute('role','alert');
  const go=button(cur.length?'還原並取代目前筆記':'還原',async()=>{
    go.disabled=true;try{await save(j,t,file)}catch(e){st.textContent='存不進去（瀏覽器空間不足或被封鎖），沒有做任何變更。';go.disabled=false}
  },'rnb-btn rnb-primary');
  const a=mk('div','rnb-acts');a.append(go,button('取消',()=>d.close(),'rnb-btn'));
  d.append(st,a);d.showModal();go.focus();
}
async function save(j,t,file){
  const k=t.k,before=localStorage.getItem(k+'custom'),setup=localStorage.getItem(k+'setup');
  // 帳號同步：這個瀏覽器還沒有任何筆記、也還沒綁帳號時，先綁上登入中的帳號（跟 notes_sync 的 bindEmptyBrowser 一樣），
  // 否則還原進來的筆記會被當成「登入前留在這台的舊筆記」，要另外確認才會同步。
  const me=read('raid-notes-sched')?.me;
  if(me?.id&&me.code&&!localStorage.getItem('rn-note-sync-owner')&&!Object.values(MAP).some(p=>{const c=read(p.k+'custom');return c&&facts(c,null).length}))
    localStorage.setItem('rn-note-sync-owner',me.id);
  const oldImgs=await idbGet(t.img);
  await idbPut(t.img+'-undo',oldImgs||{});
  localStorage.setItem(k+'import-undo',JSON.stringify({at:stamp(),file,custom:before?JSON.parse(before):EMPTY(),setup}));
  try{
    await idbPut(t.img,j.imgs&&typeof j.imgs==='object'?j.imgs:{});
    localStorage.setItem(k+'custom',JSON.stringify(j.data));
  }catch(e){   // 寫一半失敗：放回原樣
    try{before==null?localStorage.removeItem(k+'custom'):localStorage.setItem(k+'custom',before);await idbPut(t.img,oldImgs||{})}catch(x){}
    localStorage.removeItem(k+'import-undo');throw e;
  }
  localStorage.setItem(k+'mt',String(Date.now()));
  if(count(j.data.party)&&!setup)localStorage.setItem(k+'setup','party');
  sessionStorage.setItem('rn-restore-result',JSON.stringify({k,file}));
  const q=new URLSearchParams(location.search);q.delete('mine');q.delete('share');q.delete('note');
  location.assign(t.h+(q.toString()?'?'+q:''));
}
function start(){
  const d=dialog('從備份檔還原');
  const st=mk('p','rnb-err');st.setAttribute('role','alert');
  const fi=chooser(async f=>{
    st.textContent='';let j;try{j=await parse(f)}catch(e){st.textContent=e.message;return}
    const t=MAP[j.code];
    if(!t){st.textContent='認不出這是哪個副本的備份（代碼 '+String(j.code).replace(/:$/,'')+'），可能已下架或改名，沒有做任何變更。';return}
    d.close();choose(j,t,f.name);
  });
  const pick=button('選擇備份檔',()=>fi.click(),'rnb-btn rnb-primary'),a=mk('div','rnb-acts');a.append(pick,fi);
  d.append(mk('p',null,'選你之前從 Raid Notes 下載的備份檔（.json）。會自動放回對的副本，不用先打開那一頁。'),a,st,
    mk('p','rnb-muted','拿到隊友的筆記？直接打開對方給的分享連結就好，不用下載檔案。'));
  d.showModal();pick.focus();
}
const entry=cls=>{const b=button('從備份檔還原',start,'rn-ui-button rn-ui-secondary rnb-entry'+(cls?' '+cls:''));return b};
// A6：還沒有任何筆記的人（多半是第一次來）不需要在顯眼的地方看到還原；改成空狀態下方一行小連結，有筆記後才回到按鈕
const quiet=(tag='p')=>{const p=mk(tag,'rnb-quiet rnb-entry'),b=button('從備份檔還原',start,'rnb-link');p.append('有之前下載的備份檔？',b);return p};
// 首頁的倒數每秒會改畫面、觸發下面的 mount()，所以結果留 5 秒，不要每秒都把所有筆記讀一遍
let notesAt=0,notesHas=false;
const anyNotes=()=>{const t=Date.now();if(t-notesAt>5000){notesAt=t;notesHas=Object.keys(localStorage).some(k=>k.endsWith('custom')&&facts(read(k),null).length)}return notesHas};
function mount(){
  if(new URLSearchParams(location.search).has('demo')||location.pathname.endsWith('/m8s-tour.html'))return;
  const head=new URLSearchParams(location.search).has('mine')&&document.querySelector('.rns-library-title');   // 我的筆記管理頁：標題旁（入口頁的同名標題不放，入口頁用「我的筆記」分頁裡那顆）
  const none=head&&document.querySelector('.rns-library-empty');          // 清單是空的：放在空狀態「選副本開始寫」下面
  if(head){const hb=head.querySelector('.rnb-entry');if(none)hb?.remove();else if(!hb)head.append(entry())}
  if(none&&!none.querySelector('.rnb-entry'))none.append(quiet('span'));
  const foot=document.querySelector('.rn-np-foot');                       // 右下「我的筆記」面板底部
  if(foot&&!foot.querySelector('.rnb-entry'))foot.append(entry('rnb-wide'));
  const home=document.querySelector('.rn-home-notes .mn-body');           // 首頁「我的筆記」區：清單下面
  if(home){const has=anyNotes(),r=home.nextElementSibling?.classList.contains('rnb-row')?home.nextElementSibling:null;
    if(!r||r.dataset.has!==String(has)){const n=mk('div','rnb-row');n.dataset.has=String(has);n.append(has?entry():quiet());r?r.replaceWith(n):home.after(n)}}
  const cat=document.querySelector('.rn-mine-foot');                      // 時間軸筆記入口頁的「我的筆記」分頁
  if(cat&&!cat.querySelector('.rnb-entry'))cat.append(entry());
}
mount();
addEventListener('rn-shelf-ready',mount);
// 面板、入口頁的清單會重畫：有變動時（每個畫格最多一次）把入口補回去
let queued=false;
new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;mount()})}).observe(document.body,{childList:true,subtree:true});
})();
