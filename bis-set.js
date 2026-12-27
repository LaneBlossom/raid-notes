// BiS 單套總覽：只看一套配裝，分享連結（bis-set.html#b=<短碼>，舊連結 #rn-bis=<碼>）打開的就是這頁。
// 計算全用 bis-compare.js 的 BisCompareModel，數字和比較器一致；配裝碼維持 v:1。
// 這頁唯一會寫的存檔是「存進我的配裝」（bis-builds.js，按了才寫）。
(function(root){
'use strict';
const VERSION='12';
const doc=root.document,$=id=>doc.getElementById(id);
if(!doc||!$('bisSet'))return;
// Data: the shared file bis-data-load.js read (window.RNBisData), else a <script type="application/json"> block of that id.
const block=id=>root.RNBisData&&id in root.RNBisData?root.RNBisData[id]:JSON.parse(doc.getElementById(id)?.textContent||'null');
const data={catalog:block('catalog'),dutyConfig:block('dutyConfig'),meldData:block('meldData'),stones:block('stones'),teaPresets:block('teaPresets'),
 extraDutyPresets:block('extraDutyPresets'),marketAlternatives:block('rnMarketAlternatives'),recipeResults:block('rnRecipeResults'),foods:block('rnFoods')};
const UI=root.BisUI,core=root.BisCore.create(data),M=root.BisCompareModel.create(core,data),iconIds=block('rnIconIds')||{};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const num=x=>core.fmt(x),g2=x=>x==null?'—':x.toFixed(2);
// 我的配裝 (bis-builds.js): the old 我的裝備 is moved into it the first time any BiS page of this version opens.
const B=root.BisBuilds?root.BisBuilds.create({core,model:M}):null;
// 我的配裝 跟著帳號同步 (bis-sync.js): a set saved here goes up as on 配裝比較 (whose drawer shows the status).
const SY=B&&root.BisSync?root.BisSync.create({builds:B,core,...root.BisSync.page()}):null;
if(SY){B.watch(()=>{if(!SY.busy())SY.schedule()});root.addEventListener('pagehide',()=>SY.flush());SY.start()}
try{B?.migrate()}catch{}
let naming=null,dup=null;   // the name box of 存進我的配裝 (filled in already; Enter saves), and a same-content set found
// The comparator's food choice for this duty + job ('' default, 'none', or a food id). Read only: this page saves nothing.
const cmpGet=k=>{try{return JSON.parse(localStorage.getItem('rn.biscmp.'+k)||'null')}catch{return null}};
const comparatorMeal=(d,j)=>cmpGet('meal.'+d+'.'+j)||'';
// 「剛剛看的分享配裝」: the set on this page, offered at the top of 換來源 in 配裝比較 for a day, until it is brought in.
function markSeen(b){try{localStorage.setItem('rn.biscmp.seen',JSON.stringify({build:b,at:Date.now(),used:false}))}catch{}}

let set=null;          // {build, pieces, code}
let nameErr='',problem='',pasteRaw='',foodOn=true,foodPick='',status='',savedId=null;

function sourceLabel(b){
 // The TC patch the set was made under (tv; sets from before versions were kept read as 7.3), only when it is not the
 // current one: the line under the title (BisUI.tcLine) already names that.
 const tv=core.buildPatch(b)!==core.TC_PATCH?'・繁中服 '+core.buildPatch(b)+' 時存的':'';
 if(/^preset:/.test(b.g||''))return UI.WORDS.extTable+tv;
 return '分享的配裝碼'+tv;
}
// A built-in set (the code names it): the same source tag as 配裝比較 and 配裝來源 (外站, its table and link).
function sourceHTML(b){
 const r=b.r?(core.presetsFor(b.d)[b.j]||[]).findIndex(x=>x.key===b.r):-1,m=/^preset:(\d+)$/.exec(b.g||''),i=m?+m[1]:r;
 const src=i>=0?M.presetSrc(b.d,b.j,i):null;
 return src?UI.srcTag(src)+' '+esc(sourceLabel(b).slice(UI.WORDS.extTable.length).replace(/^・/,'')):esc(sourceLabel(b));
}
function load(raw,fromPaste){
 status='';
 const b=core.readBuildCode(raw);
 if(!b){problem=/RN-Note|rn-note/i.test(String(raw))?'這是筆記碼，不是配裝碼。':'讀不出這段配裝碼，請確認整段都有貼上。';set=null;return}
 if(b.v!==1||!core.supportedDuty(b.d)||!core.supportedJob(b.j)){problem='這段配裝碼的格式比這一頁新，請重新整理後再試。';set=null;return}
 const d=core.context({duty:b.d,job:b.j}).hydrateBuild(b);
 if(!d){problem='這段配裝碼裡有這一頁不認得的裝備或魔晶石。';set=null;return}
 // A set name over 32 characters or with a web address (站主 2026-12-19, the worker's rule): refused when pasted; from a
 // link the set still opens, an address hidden.
 let hid=false;
 {const np=core.nameProblem?.(b.n);if(np&&fromPaste){problem=M.codeNameMsg(np,'打開');set=null;return}}
 if(core.nameHasUrl?.(b.n)){b.n=core.cleanName(b.n);hid=true}
 const code=core.buildCode(b);
 set={build:b,pieces:d.pieces,code};problem='';pasteRaw='';naming=null;dup=null;savedId=null;
 markSeen(b);
 const pick=comparatorMeal(b.d,b.j);foodOn=pick!=='none'&&cmpGet('foodOff.'+b.d+'.'+b.j)!==true;foodPick=pick==='none'?'':String(pick);
 // A pasted code becomes the page address, so reloading or copying the address keeps this set.
 if(fromPaste||hid)root.history?.replaceState?.(null,'','#'+core.shareHash(b,{name:true}));
 if(hid)status='這套的名稱含有網址，已經隱藏。';
}
const meal=()=>set&&foodOn?M.mealFor(set.build.d,set.build.j,foodPick):null;

// ---- parts
function icon(g){
 const id=iconIds[g?.id];
 return id?'<img class="ic" width="30" height="30" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="'+esc((g?.slot||'裝').slice(0,1))+'" src="'+esc(M.iconSrc(id))+'">':'<span class="ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
}
// Materia as text, same stones grouped: 暴擊 XII ×2・直擊 XII
function meldText(c,ids){
 const counts=new Map();
 for(const id of ids.filter(Boolean)){const n=c.gcdGemName(id).replace(/（.*?）$/,'');counts.set(n,(counts.get(n)||0)+1)}
 return [...counts].map(([n,k])=>n+(k>1?' ×'+k:'')).join('・');
}
function gearRow(c,k){
 const row=set.pieces[k],g=row?.gear,cap=c.dutyCap();
 if(!g)return '<li><span class="slot">'+esc(k)+'</span><span class="ic" aria-hidden="true"></span><span><span class="n muted">這格沒有放裝備</span></span></li>';
 if(g.simulated)return '<li><span class="slot">'+esc(k)+'</span>'+icon(g)+'<span><span class="n">'+esc(g.n)+'</span><span class="why">屬性參考，不是可取得的裝備</span></span></li>';
 const synced=g.il>cap,ms=meldText(c,row.melds||[]);
 return '<li><span class="slot">'+esc(k)+'</span>'+icon(g)+'<span><span class="n">'+esc(g.n)+'<span class="il">i'+g.il+(synced?' → 同步 i'+cap:'')+'</span></span>'+
  (ms?'<span class="ms'+(synced?' off':'')+'">'+esc(ms)+'</span>'+(synced?'<span class="why">同步後不生效</span>':''):'<span class="ms none">沒鑲</span>')+'</span></li>';
}
function parts(q){
 return '（'+num(q.base)+'＋'+num(q.gear)+'<span class="mi">＋'+num(q.meld)+'</span><span class="fi">＋'+num(q.food.v)+'</span>）';
}
function statsCard(c,m){
 const {def,list}=M.mealOptions(set.build.d,set.build.j),mo=meal();
 const opts=(def?'<option value=""'+(foodPick===''?' selected':'')+'>'+esc(M.foodName(def))+'（預設）</option>':'')+
  list.map(x=>'<option value="'+x.id+'"'+(String(foodPick)===String(x.id)?' selected':'')+'>'+esc(M.foodName(x))+'</option>').join('');
 // The number carries the tooltip: rate or bonus now, points to the next step up and down; synced-off materia as a note.
 const rows=M.statKeys(c).map(k=>{const q=m.parts[k],t=M.tierTip(c,k,m.after,mo);
  const tip=t?{h:t.h,lines:[...t.lines,...(q.meldOff?[{dir:'note',t:'魔晶石同步後不算（原 +'+num(q.meldOff)+'）'}]:[])].slice(0,3)}:q.meldOff?{h:M.statName(c,k)+' '+num(q.panel),lines:[{dir:'note',t:'魔晶石同步後不算（原 +'+num(q.meldOff)+'）'}]}:null;
  return '<tr><th scope="row">'+esc(M.statName(c,k))+'</th><td class="v">'+UI.withTip(num(q.panel),tip,{as:'button',cls:'bui-num',attrs:'aria-label="'+esc(M.statName(c,k)+' '+q.panel+(t?'，'+t.h:''))+'"'})+'</td><td class="p">'+parts(q)+'</td></tr>'}).join('');
 return '<section class="card stats" aria-labelledby="hStats"><h2 id="hStats">總屬性</h2>'+
  '<div class="gcd"><span class="lb">GCD</span>'+UI.gcd(m.gcd,m.town,{left:true})+'</div>'+
  '<div class="food'+(foodOn?'':' off')+'">'+(opts?'<select id="foodPick" aria-label="食物"'+(foodOn?'':' disabled')+'>'+opts+'</select>'+UI.foodSwitch(foodOn):'<span class="muted">這個副本沒有可選的食物</span>')+'</div>'+
  '<table class="st">'+rows+'</table>'+
  '<p class="note">括號：基礎＋裝備＋<span class="mi">魔晶石</span>＋<span class="fi">食物</span>'+(mo?'':'（沒有套用食物）')+'</p></section>';
}

function draw(){
 const page=$('bsPage'),keep=doc.activeElement?.id;
 if(!set){
  doc.title='分享的配裝｜BiS 配裝｜Raid Notes';
  page.innerHTML='<div class="hd"><h1>分享的配裝</h1><p class="meta">貼上配裝碼或分享連結。</p>'+UI.tcLine(core)+'</div>'+
   '<section class="card paste" aria-labelledby="hPaste"><h2 id="hPaste">貼上配裝碼</h2>'+(problem?'<p class="err" role="alert">'+esc(problem)+'</p>':'')+
   '<label class="muted" for="pasteBox">RN-BiS: 開頭的碼，或整段分享網址</label><textarea id="pasteBox" spellcheck="false">'+esc(pasteRaw)+'</textarea>'+
   '<div class="row"><button type="button" class="btn primary" data-act="go">看這套</button><a href="bis-compare.html">到逐格比較自己配</a></div></section>';
  if(keep==='pasteBox'||problem)$('pasteBox')?.focus();
  return;
 }
 const b=set.build,c=M.ctx(b.d,b.j,meal()),m=M.metrics(c,set.pieces,meal()),cap=c.dutyCap();
 doc.title=b.n+'｜分享的配裝｜BiS 配裝｜Raid Notes';
 page.innerHTML='<div class="hd"><p class="kicker">'+esc(core.profiles[b.j].name)+'・'+esc(core.duties[b.d][0])+'</p><h1>'+esc(b.n)+'</h1>'+
  '<p class="meta">'+sourceHTML(b)+(m.il?'・平均 i'+m.il:'')+(Number.isFinite(cap)?'・'+UI.ICON.duty.replace('class="bui-ic"','class="bui-ic bui-inline"')+'同步 i'+cap:'')+(m.n<c.slots.length?'・缺 '+(c.slots.length-m.n)+' 件':'')+'</p>'+UI.tcLine(core)+
  // 第 12 批 乙: a set looked at here is a target: one main button puts it on the right; the left (我的裝備) is the minor one.
  '<div class="acts"><button type="button" class="btn primary" data-put="R">拿來當目標比較</button><button type="button" class="lnkb" data-put="L">放左邊（當成我的裝備）</button>'+
   '<button type="button" class="lnkb" data-act="link">複製分享連結</button></div>'+
  '<p class="acts-note">在逐格比較放右邊當目標；左邊放你的裝備。</p>'+saveRow(b)+tvRow(b)+
  (status?'<p class="status" role="status">'+esc(status)+'</p>':'')+'</div>'+
  '<div class="grid"><section class="card gear" aria-labelledby="hGear"><h2 id="hGear">裝備與魔晶石</h2><ol class="gl">'+c.view.map(k=>gearRow(c,k)).join('')+'</ol></section>'+
  statsCard(c,m)+'</div>'+
  '<section class="card altc" id="altCard" aria-labelledby="hAlts" hidden></section>';
 if(keep)$(keep)?.focus();
 UI.refresh();
 drawAlts();
}
// 更好拿的平替: searched after the page is drawn (all slots take a few hundred ms), only for a complete set.
let altTicket=0;
function drawAlts(){
 const ticket=++altTicket,host=$('altCard');if(!host||!set)return;
 setTimeout(()=>{
  if(ticket!==altTicket||!set)return;
  const b=set.build,mo=meal(),c=M.ctx(b.d,b.j,mo);if(!M.full(c,set.pieces))return;
  const rows=c.view.map(k=>[k,M.alternatives(b.d,b.j,mo,set.pieces,k)]).filter(([,l])=>l.length);
  if(ticket!==altTicket||!rows.length)return;
  const one=o=>'<b>'+esc(o.g.n)+'</b> <span class="bui-lvl" data-level="'+o.level+'">'+esc(o.levelName)+'</span> <span class="'+(o.loss<.005?'muted':'dn')+'">'+(o.loss<.005?'':'▼ ')+esc(M.lossText(o))+'</span>'+(o.stones?' <small class="muted">'+esc(o.stones)+'</small>':'');
  host.innerHTML='<h2 id="hAlts">'+UI.withTip('更好拿的平替',M.altTip(),{cls:'bui-num'})+'<small class="muted">'+rows.length+' 個部位</small></h2><ul class="al">'+
   rows.map(([k,l])=>'<li><span class="slot">'+esc(k)+'</span><span>'+esc(set.pieces[k].gear.n)+' →<br>'+one(l[0])+
    (l.length>1?'<details><summary>另 '+(l.length-1)+' 件</summary>'+l.slice(1).map(o=>'<div>'+one(o)+'</div>').join('')+'</details>':'')+'</span></li>').join('')+
   '</ul><p class="note">帶入逐格比較後，在那個部位按「換上」。</p>';
  host.hidden=false;UI.refresh();
 },30);
}

// 存進我的配裝: the name box opens in place with the set's name; Enter saves. The same content already kept: say which one.
function saveRow(b){
 if(!B)return '';
 if(naming)return '<div class="saverow naming"><label for="bsName">名稱</label><input id="bsName" value="'+esc(naming)+'" maxlength="29" autocomplete="off" enterkeyhint="done"'+(nameErr?' aria-invalid="true" aria-describedby="bsNameErr"':'')+'>'+
  '<button type="button" class="btn primary sm" data-act="saveGo">存</button><button type="button" class="btn sm" data-act="saveNo">取消</button>'+(nameErr?'<small class="nm-err" id="bsNameErr" role="alert">'+esc(nameErr)+'</small>':'<small class="muted">Enter 存、Esc 取消</small>')+'</div>';
 if(dup)return '<div class="saverow"><span>這套已經在「我的配裝」裡了：「'+esc(dup.name)+'」（內容完全一樣）</span><button type="button" class="btn sm" data-act="saveForce">仍要另存一份</button></div>';
 if(savedId&&B.entry(savedId))return '<div class="saverow"><span>已存進「我的配裝」：「'+esc(B.entry(savedId).build.n)+'」。在逐格比較右邊的「我的配裝」書籤找得到。</span></div>';
 return '<div class="saverow"><button type="button" class="btn sm" data-act="save">存進我的配裝</button><small class="muted">存在這台瀏覽器，之後在逐格比較叫得出來</small></div>';
}
function saveIt(force){
 const b=set.build,name=String($('bsName')?.value||naming||b.n).trim()||b.n;
 // A built-in set keeps its source tag (外站・table); anything else is a shared code.
 const ps=(()=>{const r=b.r?(core.presetsFor(b.d)[b.j]||[]).findIndex(x=>x.key===b.r):-1,m=/^preset:(\d+)$/.exec(b.g||'');const i=m?+m[1]:r;return i>=0?M.presetSrc(b.d,b.j,i):null})();
 const r=B.add({...b,n:name},{name,src:ps||{k:'share',from:root.location.pathname.split('/').pop()},force});
 if(r.error&&core.nameProblem?.(name)){naming=name;nameErr=r.error;draw();const i=$('bsName');i?.focus();return}
 naming=null;nameErr='';
 if(r.dup){dup={id:r.dup.id,name:r.dup.build.n};draw();doc.querySelector('[data-act=saveForce]')?.focus();return}
 if(r.error){status=r.error;draw();return}
 dup=null;savedId=r.entry.id;draw();doc.querySelector('.saverow')?.setAttribute('role','status');
}
// C: a set saved under an older 繁中服 version, next to the current BiS 推薦配裝 in 配裝比較.
function tvRow(b){
 const tv=core.buildPatch(b);if(tv===core.TC_PATCH||!(core.presetsFor(b.d)[b.j]||[]).length)return '';
 return '<div class="saverow tvline"><span>這套是 '+esc(tv)+' 時存的，目前是 '+esc(core.TC_PATCH)+'。</span><a class="btn sm" href="'+esc(M.compareLink(b,'L',root.location.href)+'&vs=preset')+'">跟 '+esc(core.TC_PATCH)+' 建議配裝比</a></div>';
}
async function copyLink(){
 const link=M.shareLink(set.build,root.location.href);
 try{await navigator.clipboard.writeText(link);status='已複製分享連結。'}catch{status='這個瀏覽器不能自動複製，請手動複製：'+link}
 draw();doc.querySelector('[data-act=link]')?.focus();
}

doc.addEventListener('click',e=>{
 const t=e.target;if(!t.closest('#bisSet'))return;
 const put=t.closest('[data-put]');if(put&&set){root.location.href=M.compareLink(set.build,put.dataset.put,root.location.href);return}
 const a=t.closest('[data-act]')?.dataset.act;
 if(a==='go'){pasteRaw=$('pasteBox')?.value||'';load(pasteRaw,true);draw();if(set)doc.querySelector('[data-put]')?.focus();return}
 if(a==='link'&&set){copyLink();return}
 if(a==='save'&&set&&B){
  // the same content already kept (the name does not count): say which one first, no name box
  const f=B.fingerprint(set.build),same=B.list().find(e=>e.build.d===set.build.d&&e.build.j===set.build.j&&B.fingerprint(e.build)===f);
  if(same){dup={id:same.id,name:same.build.n};draw();doc.querySelector('[data-act=saveForce]')?.focus();return}
  naming=B.freeName(set.build.d,set.build.j,set.build.n);dup=null;draw();const i=$('bsName');i?.focus();i?.select();return}
 if(a==='saveForce'&&set&&B&&dup&&!naming){naming=B.freeName(set.build.d,set.build.j,set.build.n);draw();const i=$('bsName');i?.focus();i?.select();return}
 if(a==='saveGo'&&set&&B){saveIt(!!dup);return}
 if(a==='saveForce'&&set&&B){saveIt(true);return}
 if(a==='saveNo'){naming=null;nameErr='';draw();doc.querySelector('[data-act=save]')?.focus();return}
 if(a==='food'&&set){foodOn=!foodOn;draw();doc.querySelector('[data-act=food]')?.focus();return}
});
doc.addEventListener('change',e=>{
 if(e.target.id==='foodPick'){foodPick=e.target.value;draw();return}
});
doc.addEventListener('input',e=>{if(e.target.id==='bsName')naming=e.target.value});
doc.addEventListener('keydown',e=>{
 if(e.target.id==='bsName'&&(e.key==='Enter'||e.key==='Escape')){e.preventDefault();if(e.key==='Enter')saveIt(!!dup);else{naming=null;nameErr='';draw();doc.querySelector('[data-act=save]')?.focus()}return}
 if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.id==='pasteBox'){e.preventDefault();doc.querySelector('[data-act=go]')?.click()}});
function fromHash(){const h=root.location.hash||'';if(/^#(?:rn-bis|b)=/.test(h))load(h,false);else{set=null;problem=''}draw()}
root.addEventListener('hashchange',fromHash);
// A short link (s/?<id>, bis-sync.js) arrives as bis-set.html?s=<id>: the set is read from the server, then the page goes on
// as with a share link (the address becomes #b=…, so reloading does not ask the server again).
async function fromShort(id){
 status='正在打開短連結…';set=null;problem='';draw();
 const r=await root.BisSync.openShare(id,{apiRoot:root.BisSync.page().apiRoot});
 const url=root.location.pathname;
 if(r.build){load('#rn-bis='+core.buildCode(r.build),false);
  if(!problem&&set)root.history?.replaceState?.(null,'',url+'#'+core.shareHash(set.build,{name:true}));draw();return}
 status='';problem=r.closed?'這則分享已關閉。分享的人或網站管理員已經關掉這個連結；可以請對方重新分享，或貼上配裝碼。':
  r.retry?r.error+'。重新整理再試一次。':'連結不存在或已關閉。請確認網址完整，或貼上配裝碼。';
 draw();
}
const shortId=new URLSearchParams(root.location.search).get('s');
if(shortId&&!/^#(?:rn-bis|b)=/.test(root.location.hash||'')&&root.BisSync)fromShort(shortId);
else fromHash();
})(typeof window!=='undefined'?window:globalThis);
