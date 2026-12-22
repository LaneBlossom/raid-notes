// Raid Notes BiS 換裝建議 (bis-quick.html): one screenshot in, the answer out. Pick the duty and job, drop a screenshot
// of the character window, and the 下一步 card (bis-near-card.js, the same as on 配裝比較) says what to change today,
// which materia, and how close that gets to the strongest built-in BiS set. Nothing to compare by hand here: a link
// takes the same two sets to 配裝比較 (sessionStorage, read once there) for those who want the slot-by-slot view.
// The screenshot is read by the panel of 配裝比較 (bis-compare-photo.js on bis-shot-engine.js): this file gives it the
// host it expects (BisCompareHost: state, put, setPieces, setContext, mount), with one set, 我的裝備, on side L.
// Stored here: rn.bisquick.last (duty and job) and rn.bisquick.mine.<job> (the last screenshot set, as a build).
// Nothing is written to 配裝比較's rn.biscmp.*.
(function(root){
'use strict';
const VERSION='1';
const doc=root.document;
if(!doc||!doc.getElementById('bisQuick'))return;
const block=id=>root.RNBisData&&id in root.RNBisData?root.RNBisData[id]:JSON.parse(doc.getElementById(id)?.textContent||'null');
const data={catalog:block('catalog'),dutyConfig:block('dutyConfig'),meldData:block('meldData'),stones:block('stones'),teaPresets:block('teaPresets'),
 extraDutyPresets:block('extraDutyPresets'),marketAlternatives:block('rnMarketAlternatives'),recipeResults:block('rnRecipeResults'),foods:block('rnFoods')||{foods:{},later:{},presets:{}}};
const core=root.BisCore.create(data),M=root.BisCompareModel.create(core,data),iconIds=block('rnIconIds')||{};
const $=id=>doc.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const store={get(k){try{return JSON.parse(localStorage.getItem('rn.bisquick.'+k)||'null')}catch{return null}},
 set(k,v){try{localStorage.setItem('rn.bisquick.'+k,JSON.stringify(v));return true}catch{return false}},
 del(k){try{localStorage.removeItem('rn.bisquick.'+k)}catch{}}};
// 配裝比較 reads this key once (?from=quick) and removes it; see fromQuick() in bis-compare.js.
const HANDOFF='rn.bisquick.handoff';
const JOB_ORDER=['PLD','WAR','DRK','GNB','WHM','SCH','AST','SGE','MNK','DRG','NIN','SAM','RPR','VPR','BRD','MCH','DNC','BLM','SMN','RDM','PCT'];
const jobRank=j=>{const i=JOB_ORDER.indexOf(j);return i<0?JOB_ORDER.length:i};
const JOBS=Object.keys(core.profiles).sort((a,b)=>jobRank(a)-jobRank(b)),DUTY_KEYS=Object.keys(core.duties);
const askQ=new URLSearchParams(root.location?.search||''),last=store.get('last')||{};
let duty=DUTY_KEYS.includes(askQ.get('duty'))?askQ.get('duty'):DUTY_KEYS.includes(last.d)?last.d:'cruiser';
let job=JOBS.includes(askQ.get('job'))?askQ.get('job'):JOBS.includes(last.j)?last.j:'PLD';
let mine=null;      // {pieces}: what the screenshot gave, for this job (some slots may be missing until checked)
let reading=false;  // the screenshot panel is open on a file dropped or picked here
let C=null;
// The food is 配裝比較's own setting for this duty and job (rn.biscmp.meal.*, foodOff.*, read the way it reads them;
// this page has no food menu and writes neither), so both pages count the same set the same.
const cmpGet=k=>{try{return JSON.parse(localStorage.getItem('rn.biscmp.'+k)||'null')}catch{return null}};
function food(){const v=cmpGet('meal.'+duty+'.'+job)||'',off=cmpGet('foodOff.'+duty+'.'+job);return {pick:v==='none'?'':String(v),on:v==='none'?false:off!==true}}
const meal=()=>{const f=food();return f.on?M.mealFor(duty,job,f.pick):null};
const ctxKey=()=>{const f=food();return duty+'|'+job+'|'+f.on+'|'+f.pick};
const ctx=()=>C&&C.k===ctxKey()?C.c:(C={k:ctxKey(),c:M.ctx(duty,job,meal())}).c;
const mq=root.matchMedia?root.matchMedia('(max-width: 720px)'):null;
const setMobile=()=>doc.body.classList.toggle('mobile',!!mq?.matches);
const isMobile=()=>doc.body.classList.contains('mobile');
function icon(g){
 const id=iconIds[g?.id];
 if(!id)return '<span class="ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
 return '<img class="ic" width="30" height="30" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="'+esc((g?.slot||'裝').slice(0,1))+'" src="'+esc(M.iconSrc(id))+'">';
}

// ---- the target: the built-in set (BiS 推薦配裝) with the highest single hit for this duty and job, complete and
// wearable. None (a duty or job without built-in sets): the page says so and points to 配裝比較.
const tgtCache=new Map();
function target(){
 const key=ctxKey();if(tgtCache.has(key))return tgtCache.get(key);
 const c=ctx(),m=meal(),sets=core.presetsFor(duty)[job]||[];
 const rows=sets.map((p,i)=>{
  const d=core.context({duty,job,meal:m,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true});
  const pieces=d?.pieces;if(!pieces||!M.full(c,pieces)||Object.keys(M.unwearable(c,pieces)).length)return null;
  const x=M.metrics(c,pieces,m);return {i,p,pieces,score:x.score,gcd:x.gcd};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||a.i-b.i);
 const t=rows[0]?{...rows[0],count:sets.length,src:M.presetSrc(duty,job,rows[0].i)}:{none:true,count:sets.length};
 tgtCache.set(key,t);return t;
}
const tgtLine=t=>'BiS 推薦配裝・繁中服 '+core.TC_PATCH+'・GCD '+t.gcd.toFixed(2)+(t.p.sourceLabel||t.p.sourceSet?'・'+(t.p.sourceLabel||t.p.sourceSet):'');

// ---- 我的裝備: kept per job (the gear is the job's; another duty syncs the same set)
function loadMine(){
 const b=store.get('mine.'+job);mine=null;
 if(b){const d=ctx().hydrateBuild(b);if(d&&Object.keys(d.pieces).length)mine={pieces:d.pieces}}
}
function saveMine(){
 const c=ctx();
 if(!mine||!Object.keys(mine.pieces).length){store.del('mine.'+job);return}
 const b=M.toBuild(c,mine.pieces,'截圖裝備');if(b)store.set('mine.'+job,b);
}
const full=()=>!!mine&&M.full(ctx(),mine.pieces)&&!Object.keys(M.unwearable(ctx(),mine.pieces)).length;
const missing=()=>mine?ctx().slots.filter(k=>!mine.pieces[k]?.gear):[];

// ---- the host the screenshot panel expects (bis-compare-photo.js): one set, on side L
let photoGone=false;  // the panel reported nothing to read last time (its message is shown on the page)
root.BisCompareHost={version:1,mount:$('photoMount'),core,model:M,
 state:()=>({duty,job,meal:meal(),ctx:ctx(),L:mine?{name:'截圖裝備',kind:'photo',pieces:mine.pieces}:null,R:null}),
 enablePhoto(){},
 photoWords:{side:()=>'我的裝備',manual:'「配裝比較」手動選裝',page:'換裝建議',switchNote:j=>'我的裝備會換成'+j+'的。'},
 put(sd,pieces){if(sd!=='L'||!pieces)return false;mine={pieces:M.clonePieces(pieces)};done('已讀好截圖：'+Object.keys(pieces).length+' 格');return true},
 setPieces(sd,rows,msg){
  if(sd!=='L'||!rows)return false;
  const next=M.clonePieces(mine?.pieces||{});let n=0;
  for(const [k,r] of Object.entries(rows)){if(r){next[k]=r;n++}else if(next[k]){delete next[k];n++}}
  if(!n)return false;mine={pieces:next};done(msg);return true;
 },
 setContext(d,j,msg){
  if(j&&!JOBS.includes(j)||d&&!DUTY_KEYS.includes(d))return false;
  if(d)duty=d;if(j&&j!==job){job=j;loadMine()}
  remember();draw();say(msg);
  $('photoMount').dispatchEvent(new CustomEvent('bis-compare:context',{detail:{duty,job}}));
  return true;
 }};
function done(msg){photoGone=false;saveMine();draw();say(msg)}
function say(t){const l=$('bqLive');if(l){l.textContent='';setTimeout(()=>{l.textContent=t||''},30)}}
function remember(){store.set('last',{d:duty,j:job})}

// A screenshot from the drop zone, the file picker or the clipboard: the panel opens and reads it at once.
function readFile(file){
 if(!file)return;
 const P=root.BisComparePhoto;if(!P?.openWith){say('截圖辨識沒有載入，請重新整理頁面。');return}
 if(target().none)return;
 reading=true;photoGone=false;draw();
 P.openWith('L',file);watchPanel();
}
// When the panel closes: back to the page. Nothing was read (no equipment window, wrong file): the panel's reason stays
// on the page, with 換一張圖. Slots still to check: the page says which, with 繼續確認.
function watchPanel(){
 const dlg=$('photoMount').querySelector('dialog');if(!dlg||dlg.dataset.bq)return;dlg.dataset.bq='1';
 dlg.addEventListener('close',()=>{
  reading=false;const s=root.BisComparePhoto?.state?.();photoGone=!mine&&!!(s&&!s.busy&&s.msg&&!s.layout&&!s.gate);draw();
  if(!full())$('bqBody').querySelector('[tabindex="-1"]')?.focus({preventScroll:true});
 });
}

// ---- the card: the same component as 配裝比較, with nothing to apply (there is one set): its action is the link below.
const card=root.BisNearCard.create({el:()=>$('nearPlan'),core,M,esc,icon,isMobile,
 modelSrc:doc.querySelector('script[src*="bis-compare.js"]')?.src||'',
 read:()=>{const t=target();const f=food();return {duty,job,meal:meal(),mealPick:f.pick,foodOn:f.on,ctx:ctx(),cur:mine?.pieces||{},tgt:t.pieces||{}}},
 on:()=>!target().none&&full(),
 words:{see:'配裝比較的逐格對照',wait:'，請稍等',more:false}});

// ---- drawing
function bar(){
 const opt=(list,cur,name)=>list.map(k=>'<option value="'+esc(k)+'"'+(k===cur?' selected':'')+'>'+esc(name(k))+'</option>').join('');
 let h='<label>副本<select id="bqDuty">'+opt(DUTY_KEYS,duty,k=>core.duties[k][0])+'</select></label>'+
  '<label>職業<select id="bqJob">'+opt(JOBS,job,k=>core.profiles[k].name)+'</select></label>';
 if(mine){
  const n=Object.keys(mine.pieces).length,all=ctx().slots.length;
  h+='<div class="bq-mine"><span>我的裝備：<b>截圖 '+n+'／'+all+' 格</b></span><button type="button" class="btn" data-bq="pick">換一張截圖</button></div>';
 }
 return h;
}
function steps(at){
 const s=['選副本和職業','放截圖','看結果'];
 return '<p class="bq-steps" aria-label="步驟">'+s.map((t,i)=>'<span class="'+(i===at?'on':'')+'"'+(i===at?' aria-current="step"':'')+'>'+(i+1)+' '+t+'</span>').join('<i aria-hidden="true">→</i>')+'</p>';
}
function body(){
 const t=target(),D=core.duties[duty][0],J=core.profiles[job].name;
 if(t.none)return '<div class="bq-box warn" tabindex="-1" data-bq-state="nopreset"><h2>'+esc(D+'・'+J)+' 還沒有內建 BiS</h2>'+
  '<p>換裝建議要拿內建的 BiS 推薦配裝當目標，這個組合目前沒有'+(t.count?'可以直接用的（資料不完整）':'')+'，所以算不出換法。</p>'+
  '<p>可以換一個副本或職業，或到配裝比較自己選一套當目標。</p><div class="bq-row"><a class="btn primary" href="'+esc(cmpHref(false))+'">到配裝比較自己選目標</a></div></div>';
 if(reading)return '<div class="bq-box" data-bq-state="reading" role="status"><span class="bis-load-spin" aria-hidden="true" style="display:inline-block;vertical-align:-3px;margin-right:8px"></span><b>正在讀截圖…</b>'+
  '<p class="muted">在跳出的視窗裡逐格確認：每格都列好候選，點對的那件就好。確認完按「帶入我的裝備」。</p></div>';
 if(photoGone&&!mine){
  const msg=root.BisComparePhoto?.state?.()?.msg||'這張圖沒讀出裝備。';
  return '<div class="bq-box err" tabindex="-1" data-bq-state="failed"><h2>沒讀出裝備</h2><p>'+esc(msg)+'</p>'+
   '<p class="muted">在遊戲裡按 C 打開角色視窗，截整個視窗（左右兩排裝備都要拍到）。全螢幕也可以，不用先裁。</p>'+
   '<div class="bq-row"><button type="button" class="btn primary" data-bq="pick">換一張圖</button><a href="'+esc(cmpHref(false))+'">改到配裝比較手動選</a></div></div>';
 }
 if(mine&&!full()){
  const miss=missing();
  return '<div class="bq-box warn" tabindex="-1" data-bq-state="pending"><h2>還有 '+miss.length+' 格沒確認</h2><p>'+esc(miss.join('、'))+'：截圖上看不太清楚，選好這幾格就能算。</p>'+
   '<div class="bq-row"><button type="button" class="btn primary" data-bq="check">繼續確認</button><button type="button" class="btn" data-bq="pick">換一張截圖</button></div></div>';
 }
 if(mine)return '';
 return '<div class="bq-drop" id="bqDrop" data-bq-state="empty">'+steps(1)+
  '<p class="big">把遊戲「角色」視窗的截圖放進來</p>'+
  '<div class="bq-row" style="justify-content:center"><button type="button" class="btn primary" data-bq="pick">選擇截圖</button></div>'+
  '<p class="muted">'+(isMobile()?'用手機截的圖也可以。':'也可以直接拖進這裡，或按 Ctrl+V 貼上。')+'全螢幕截圖也行，不用先裁。</p>'+
  '<p class="muted"><small>截圖只在你的瀏覽器裡辨識，不會上傳。</small></p></div>';
}
function cmpHref(withSets){return 'bis-compare.html?'+new URLSearchParams(withSets?{duty,job,from:'quick'}:{duty,job})}
function go(){
 if(!full()||target().none)return '';
 return '<div class="bq-go"><a class="btn primary" id="bqToCmp" href="'+esc(cmpHref(false))+'">到配裝比較看逐格細節 →</a><small>帶著同一套裝備和目標過去，可以一格一格改</small></div>';
}
function draw(){
 setMobile();
 const t=target();
 $('bqBar').innerHTML=bar();
 $('bqTarget').innerHTML=t.none?'':'目標：<b>'+esc(t.p.name)+'</b>（'+esc(tgtLine(t))+'）・'+(t.count>1?'這個職業內建 '+t.count+' 套裡單擊最高的一套':'這個職業內建的那一套')+'。想換目標，到配裝比較。';
 $('bqBody').innerHTML=body();
 card.draw();
 $('bqGo').innerHTML=go();
 const a=$('cmpLink');if(a)a.href=cmpHref(false);
}

// ---- the link to 配裝比較: the same two sets, once, through sessionStorage (not 配裝比較's own storage)
function handoff(){
 const t=target();if(!full()||t.none)return false;
 const c=ctx(),cur=M.toBuild(c,mine.pieces,'截圖裝備'),tgt=M.toBuild(c,t.pieces,t.p.name);
 if(!cur||!tgt)return false;
 try{sessionStorage.setItem(HANDOFF,JSON.stringify({v:1,at:Date.now(),duty,job,cur,tgt,tgtI:t.i}));return true}catch{return false}
}

// ---- events
doc.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bq]');
 if(b){const a=b.dataset.bq;
  if(a==='pick')$('bqFile').click();
  if(a==='check'){reading=true;draw();root.BisComparePhoto?.open('L');watchPanel()}
  return}
 // To 配裝比較 in this tab: sessionStorage does not follow a link into a new tab, so a plain click hands the two sets
 // over and goes there; a new tab (middle or Ctrl click) opens 配裝比較 on this duty and job, without them.
 const to=e.target.closest?.('#bqToCmp');
 if(to&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&handoff()){e.preventDefault();root.location.assign(cmpHref(true))}
 const n=e.target.closest?.('#nearPlan [data-act="nearMode"]');if(n)card.setMode(n.dataset.mode);
});
doc.addEventListener('change',e=>{
 if(e.target.id==='bqDuty'&&DUTY_KEYS.includes(e.target.value)){duty=e.target.value;C=null;remember();draw();say('已切到 '+core.duties[duty][0])}
 if(e.target.id==='bqJob'&&JOBS.includes(e.target.value)){job=e.target.value;C=null;loadMine();photoGone=false;remember();draw();say('已切到 '+core.profiles[job].name+(mine?'，帶入上次這個職業的截圖裝備':''))}
 if(e.target.id==='bqFile'){const f=e.target.files?.[0];e.target.value='';readFile(f)}
});
// Drop anywhere on the drop zone; paste anywhere on the page (an image on the clipboard).
doc.addEventListener('dragover',e=>{const z=e.target.closest?.('#bqDrop');if(z&&[...(e.dataTransfer?.types||[])].includes('Files')){e.preventDefault();z.classList.add('over')}});
doc.addEventListener('dragleave',e=>{e.target.closest?.('#bqDrop')?.classList.remove('over')});
doc.addEventListener('drop',e=>{const z=e.target.closest?.('#bqDrop');if(!z)return;e.preventDefault();z.classList.remove('over');readFile(e.dataTransfer?.files?.[0])});
doc.addEventListener('paste',e=>{
 if(e.target.closest?.('input,textarea,dialog'))return;
 const f=[...(e.clipboardData?.files||[])].find(x=>/^image\//.test(x.type));if(f){e.preventDefault();readFile(f)}
});
mq?.addEventListener?.('change',draw);
// The food changed on 配裝比較 (another tab, or this one before going back): count again with it.
root.addEventListener('storage',e=>{if(/^rn\.biscmp\.(meal|foodOff)\./.test(e.key||'')){C=null;draw()}});
root.addEventListener('pageshow',e=>{if(e.persisted){C=null;draw()}});

loadMine();remember();draw();
root.BisQuick={VERSION,state:()=>({duty,job,meal:meal(),food:food(),mine:mine&&M.clonePieces(mine.pieces),full:full(),missing:missing(),target:target(),reading,photoGone,near:card.near}),
 targetOf:(d,j)=>{const o=[duty,job];duty=d;job=j;C=null;const t=target();[duty,job]=o;C=null;return t},core,M};
})(typeof window!=='undefined'?window:globalThis);
