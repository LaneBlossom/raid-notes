// BiS 單套總覽：只看一套配裝，分享連結（bis-set.html#b=<短碼>，舊連結 #rn-bis=<碼>）打開的就是這頁。
// 計算全用 bis-compare.js 的 BisCompareModel，數字和比較器一致；配裝碼維持 v:1，這頁不寫任何存檔。
(function(root){
'use strict';
const VERSION='9';
const doc=root.document,$=id=>doc.getElementById(id);
if(!doc||!$('bisSet'))return;
// Data: the shared file bis-data-load.js read (window.RNBisData), else a <script type="application/json"> block of that id.
const block=id=>root.RNBisData&&id in root.RNBisData?root.RNBisData[id]:JSON.parse(doc.getElementById(id)?.textContent||'null');
const data={catalog:block('catalog'),dutyConfig:block('dutyConfig'),meldData:block('meldData'),stones:block('stones'),teaPresets:block('teaPresets'),
 extraDutyPresets:block('extraDutyPresets'),marketAlternatives:block('rnMarketAlternatives'),recipeResults:block('rnRecipeResults'),foods:block('rnFoods')};
const UI=root.BisUI,core=root.BisCore.create(data),M=root.BisCompareModel.create(core,data),iconIds=block('rnIconIds')||{};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const num=x=>core.fmt(x),g2=x=>x==null?'—':x.toFixed(2);
// The comparator's food choice for this duty + job ('' default, 'none', or a food id). Read only: this page saves nothing.
const cmpGet=k=>{try{return JSON.parse(localStorage.getItem('rn.biscmp.'+k)||'null')}catch{return null}};
const comparatorMeal=(d,j)=>cmpGet('meal.'+d+'.'+j)||'';
// 「剛剛看的分享配裝」: the set on this page, offered at the top of 換來源 in 配裝比較 for a day, until it is brought in.
function markSeen(b){try{localStorage.setItem('rn.biscmp.seen',JSON.stringify({build:b,at:Date.now(),used:false}))}catch{}}

let set=null;          // {build, pieces, code}
let problem='',pasteRaw='',foodOn=true,foodPick='',status='';

function sourceLabel(b){
 // The TC patch the set was made under (tv; sets from before versions were kept read as 7.3), only when it is not the
 // current one: the line under the title (BisUI.tcLine) already names that.
 const tv=core.buildPatch(b)!==core.TC_PATCH?'・繁中服 '+core.buildPatch(b)+' 時存的':'';
 if(/^preset:/.test(b.g||''))return 'BiS 推薦配裝'+tv;
 return '分享的配裝碼'+tv;
}
function load(raw,fromPaste){
 status='';
 const b=core.readBuildCode(raw);
 if(!b){problem=/RN-Note|rn-note/i.test(String(raw))?'這是筆記碼，不是配裝碼。':'讀不出這段配裝碼，請確認整段都有貼上。';set=null;return}
 if(b.v!==1||!core.supportedDuty(b.d)||!core.supportedJob(b.j)){problem='這段配裝碼的格式比這一頁新，請重新整理後再試。';set=null;return}
 const d=core.context({duty:b.d,job:b.j}).hydrateBuild(b);
 if(!d){problem='這段配裝碼裡有這一頁不認得的裝備或魔晶石。';set=null;return}
 const code=core.buildCode(b);
 set={build:b,pieces:d.pieces,code};problem='';pasteRaw='';
 markSeen(b);
 const pick=comparatorMeal(b.d,b.j);foodOn=pick!=='none'&&cmpGet('foodOff.'+b.d+'.'+b.j)!==true;foodPick=pick==='none'?'':String(pick);
 // A pasted code becomes the page address, so reloading or copying the address keeps this set.
 if(fromPaste)root.history?.replaceState?.(null,'','#'+core.shareHash(b,{name:true}));
}
const meal=()=>set&&foodOn?M.mealFor(set.build.d,set.build.j,foodPick):null;

// ---- parts
function icon(g){
 const id=iconIds[g?.id];
 return id?'<img class="ic" width="30" height="30" alt="" loading="lazy" referrerpolicy="no-referrer" src="'+esc(M.iconSrc(id))+'">':'<span class="ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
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
   '<div class="row"><button type="button" class="btn primary" data-act="go">看這套</button><a href="bis-compare.html">到配裝比較自己配</a></div></section>';
  if(keep==='pasteBox'||problem)$('pasteBox')?.focus();
  return;
 }
 const b=set.build,c=M.ctx(b.d,b.j,meal()),m=M.metrics(c,set.pieces,meal()),cap=c.dutyCap();
 doc.title=b.n+'｜分享的配裝｜BiS 配裝｜Raid Notes';
 page.innerHTML='<div class="hd"><p class="kicker">'+esc(core.profiles[b.j].name)+'・'+esc(core.duties[b.d][0])+'</p><h1>'+esc(b.n)+'</h1>'+
  '<p class="meta">'+esc(sourceLabel(b))+(m.il?'・平均 i'+m.il:'')+(Number.isFinite(cap)?'・'+UI.ICON.duty.replace('class="bui-ic"','class="bui-ic bui-inline"')+'同步 i'+cap:'')+(m.n<c.slots.length?'・缺 '+(c.slots.length-m.n)+' 件':'')+'</p>'+UI.tcLine(core)+
  '<div class="acts"><button type="button" class="btn primary" data-put="L">帶入配裝比較左邊</button><button type="button" class="btn primary" data-put="R">帶入配裝比較右邊</button>'+
   '<button type="button" class="lnkb" data-act="link">複製分享連結</button></div>'+
  '<p class="acts-note">另一邊保留你原本的那套。</p>'+
  (status?'<p class="status" role="status">'+esc(status)+'</p>':'')+'</div>'+
  '<div class="grid"><section class="card gear" aria-labelledby="hGear"><h2 id="hGear">裝備與魔晶石</h2><ol class="gl">'+c.slots.map(k=>gearRow(c,k)).join('')+'</ol></section>'+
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
  const rows=c.slots.map(k=>[k,M.alternatives(b.d,b.j,mo,set.pieces,k)]).filter(([,l])=>l.length);
  if(ticket!==altTicket||!rows.length)return;
  const one=o=>'<b>'+esc(o.g.n)+'</b> <span class="bui-lvl" data-level="'+o.level+'">'+esc(o.levelName)+'</span> <span class="'+(o.loss<.005?'muted':'dn')+'">'+(o.loss<.005?'':'▼ ')+esc(M.lossText(o))+'</span>'+(o.stones?' <small class="muted">'+esc(o.stones)+'</small>':'');
  host.innerHTML='<h2 id="hAlts">'+UI.withTip('更好拿的平替',M.altTip(),{cls:'bui-num'})+'<small class="muted">'+rows.length+' 個部位</small></h2><ul class="al">'+
   rows.map(([k,l])=>'<li><span class="slot">'+esc(k)+'</span><span>'+esc(set.pieces[k].gear.n)+' →<br>'+one(l[0])+
    (l.length>1?'<details><summary>另 '+(l.length-1)+' 件</summary>'+l.slice(1).map(o=>'<div>'+one(o)+'</div>').join('')+'</details>':'')+'</span></li>').join('')+
   '</ul><p class="note">帶入配裝比較後，在那個部位按「換上」。</p>';
  host.hidden=false;UI.refresh();
 },30);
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
 if(a==='food'&&set){foodOn=!foodOn;draw();doc.querySelector('[data-act=food]')?.focus();return}
});
doc.addEventListener('change',e=>{
 if(e.target.id==='foodPick'){foodPick=e.target.value;draw();return}
});
doc.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.id==='pasteBox'){e.preventDefault();doc.querySelector('[data-act=go]')?.click()}});
function fromHash(){const h=root.location.hash||'';if(/^#(?:rn-bis|b)=/.test(h))load(h,false);else{set=null;problem=''}draw()}
root.addEventListener('hashchange',fromHash);
fromHash();
})(typeof window!=='undefined'?window:globalThis);
