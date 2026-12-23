// Raid Notes BiS 換裝建議 (bis-quick.html): one screenshot in, the answer out. Pick the duty and job, drop a screenshot
// of the character window, and the 下一步 card (bis-near-card.js, the same as on 配裝比較) says what to change today,
// which materia, and how close that gets to the strongest built-in BiS set. Nothing to compare by hand here: a link
// takes the same two sets to 配裝比較 (sessionStorage, read once there) for those who want the slot-by-slot view.
// The screenshot is read by the panel of 配裝比較 (bis-compare-photo.js on bis-shot-engine.js): this file gives it the
// host it expects (BisCompareHost: state, put, setPieces, setContext, mount), with one set, 我的裝備, on side L.
// Stored here: rn.bisquick.last (duty and job), rn.bisquick.mine.<job> (the last screenshot set, as a build),
// rn.bisquick.goal.<duty>.<job> (the target chosen here) and rn.bisquick.done.<job> (steps marked 已換上).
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
// DRAFT (preview 2026-12-23, not decided): ?draft=A|B|C picks one of three layouts for 選目標 and 已換上.
const DRAFT=['A','B','C'].includes((askQ.get('draft')||'').toUpperCase())?askQ.get('draft').toUpperCase():'A';
// The food is the target set's own (the meal its original table ate, the 繁中服 one; 配裝比較 does the same when a
// 推薦配裝 is chosen), so the number shown for a set is the one it has when chosen.
function food(){const t=target();return t.none?{pick:'',on:false}:{pick:t.mealPick??'',on:!!t.m}}
const meal=()=>{const t=target();return t.none?null:t.m};
const ctxKey=()=>duty+'|'+job+'|'+(meal()?.id||0);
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
// Every complete, wearable built-in set of this duty and job, each counted with its own table's meal.
const setsCache=new Map();
function allSets(){
 const key=duty+'|'+job;if(setsCache.has(key))return setsCache.get(key);
 const sets=core.presetsFor(duty)[job]||[];
 const rows=sets.map((p,i)=>{
  const m=M.presetMeal(duty,job,i)||null,c=M.ctx(duty,job,m);
  const d=core.context({duty,job,meal:m,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true});
  const pieces=d?.pieces;if(!pieces||!M.full(c,pieces)||Object.keys(M.unwearable(c,pieces)).length)return null;
  const x=M.metrics(c,pieces,m);
  return {i,p,pieces,m,mealPick:M.presetMealPick(duty,job,i),score:x.score,gcd:x.gcd,name:M.gcdLabel(duty,job,i,x.gcd,m).name||p.name};
 }).filter(Boolean);
 const best=[...rows].sort((a,b)=>b.score-a.score||a.i-b.i)[0];
 const o={rows,best:best?best.i:null,count:sets.length};setsCache.set(key,o);return o;
}
// The target: the set chosen here (rn.bisquick.goal.<duty>.<job>), else the one with the highest single hit.
const goalKey=()=>'goal.'+duty+'.'+job;
// From 配裝比較 (?from=compare, preview): its left side is 我的裝備 for this visit (not saved over the screenshot set);
// its right side is the target: the built-in set it is, else a target of its own for this visit (i -1).
let fromCmp=null,cmpRow=null,goalTmp=null;
const rowsAll=()=>cmpRow&&cmpRow.d===duty+'|'+job?[...allSets().rows,cmpRow]:allSets().rows;
function fromCompare(){
 if(askQ.get('from')!=='compare')return;
 let h=null;try{h=JSON.parse(sessionStorage.getItem('rn.bisquick.fromcmp')||'null')}catch{}
 try{sessionStorage.removeItem('rn.bisquick.fromcmp')}catch{}
 const q=new URLSearchParams(root.location.search);q.delete('from');root.history?.replaceState?.(null,'',root.location.pathname+'?'+q);
 if(!h||h.v!==1||!(Date.now()-h.at<6e5)||h.duty!==duty||h.job!==job)return;
 const c0=M.ctx(duty,job,null),a=c0.hydrateBuild(h.cur),b=c0.hydrateBuild(h.tgt);if(!a||!b)return;
 mine={pieces:a.pieces};fromCmp={name:h.cur.n};
 const sig=M.pieceSig(c0,b.pieces),hit=allSets().rows.find(r=>M.pieceSig(c0,r.pieces)===sig);
 if(hit){store.set(goalKey(),hit.i);return}
 const m=h.foodOn?M.mealFor(duty,job,h.mealPick):null,x=M.metrics(M.ctx(duty,job,m),b.pieces,m);
 cmpRow={d:duty+'|'+job,i:-1,p:{name:h.tgt.n},pieces:b.pieces,m,mealPick:h.mealPick,score:x.score,gcd:x.gcd,name:h.tgt.n};goalTmp=-1;
}
function target(){
 const A=allSets();if(A.best==null&&!cmpRow)return {none:true,count:A.count};
 const R=rowsAll(),g=goalTmp??store.get(goalKey()),row=R.find(r=>r.i===g)||R.find(r=>r.i===A.best);
 return {...row,count:A.count,auto:row.i===A.best&&g!==row.i,isBest:row.i===A.best,src:M.presetSrc(duty,job,row.i)};
}
const tgtLine=t=>t.i===-1?'配裝比較的右邊・GCD '+t.gcd.toFixed(2):'BiS 推薦配裝・繁中服 '+core.TC_PATCH+'・GCD '+t.gcd.toFixed(2)+(t.p.sourceLabel||t.p.sourceSet?'・'+(t.p.sourceLabel||t.p.sourceSet):'');

// ---- each set against 我的裝備: how far (single hit with that set's meal) and how many steps today (worked out one
// set at a time after drawing; the preview does it on the page, the real one would use the card's worker).
const vsCache=new Map();
const sigMine=()=>mine?M.pieceSig(M.ctx(duty,job,null),mine.pieces):'';
function vsOf(r){
 const k=duty+'|'+job+'|'+r.i+'|'+sigMine();
 if(!vsCache.has(k)){const c=M.ctx(duty,job,r.m),a=M.metrics(c,mine.pieces,r.m);vsCache.set(k,{pct:100*a.score/r.score,gcdNow:a.gcd,today:null})}
 return vsCache.get(k);
}
let vsTimer=0;
function vsFill(){
 clearTimeout(vsTimer);if(!full())return;
 const todo=rowsAll().find(r=>vsOf(r).today==null);if(!todo)return;
 vsTimer=setTimeout(()=>{
  const v=vsOf(todo);
  try{const x=M.nearBis(duty,job,todo.m,mine.pieces,todo.pieces,{mode:'today'});
   v.today=x.state==='plan'?{n:x.steps.length,after:x.after}:x.state==='ahead'?{ahead:true}:x.state==='same'?{same:true}:{n:0,after:x.after};
  }catch{v.today={err:true}}
  drawPick();vsFill();
 },30);
}

// ---- 我的裝備: kept per job (the gear is the job's; another duty syncs the same set)
function loadMine(){
 const b=store.get('mine.'+job);mine=null;
 if(b){const d=ctx().hydrateBuild(b);if(d&&Object.keys(d.pieces).length)mine={pieces:d.pieces}}
}
function saveMine(){
 if(fromCmp)return;
 const c=ctx();
 if(!mine||!Object.keys(mine.pieces).length){store.del('mine.'+job);return}
 const b=M.toBuild(c,mine.pieces,'截圖裝備');if(b)store.set('mine.'+job,b);
}
const full=()=>!!mine&&M.full(ctx(),mine.pieces)&&!Object.keys(M.unwearable(ctx(),mine.pieces)).length;
const missing=()=>mine?ctx().slots.filter(k=>!mine.pieces[k]?.gear):[];

// ---- 已換上: steps of the card's plan marked as done in the game, kept per job in rn.bisquick.done.<job> as
// {key: ['slot:gearId',…]}, key = duty|target|mode|screenshot set: a new screenshot or another target starts clean,
// going back to one brings its marks back. 我的裝備 (the screenshot set) is not changed by a mark.
const progKey=mode=>duty+'|'+target().i+'|'+mode+'|'+sigMine();
const progAll=()=>store.get('done.'+job)||{};
const marks=mode=>new Set(progAll()[progKey(mode)]||[]);
function setMarks(mode,set){
 const all=progAll(),k=progKey(mode);delete all[k];if(set.size)all[k]=[...set];
 const keys=Object.keys(all);while(keys.length>6)delete all[keys.shift()];store.set('done.'+job,all);
}
const stepId=s=>s.k+':'+s.gear.id;
const planCache=new Map();
function planPieces(r){
 const k=duty+'|'+job+'|'+JSON.stringify(r.p);
 if(!planCache.has(k)){const d=r.p&&ctx().hydrateBuild({v:1,tv:core.TC_PATCH,d:duty,j:job,n:'下一步',g:'author',r:'',c:'',p:r.p});planCache.set(k,d?.pieces||null)}
 return planCache.get(k);
}
function wornNow(r,mode){
 const on=marks(mode),pl=planPieces(r);if(!pl||!mine)return null;
 const p=M.clonePieces(mine.pieces);let n=0;
 for(const s of r.steps)if(on.has(stepId(s))&&pl[s.k]){p[s.k]=M.clonePieces({x:pl[s.k]}).x;n++}
 return {pieces:p,n};
}
const lastPlan={r:null,mode:'today'};
const track={order:DRAFT==='A'?'inline':'apart',
 mark(s,r,mode){
  lastPlan.r=r;lastPlan.mode=mode;
  const m=marks(mode),on=m.has(stepId(s)),id=esc(stepId(s)),act=' data-act="mk-'+id+'" data-bq-mark="'+id+'" data-mode="'+mode+'"';
  const next=!on&&r.steps.find(x=>!m.has(stepId(x)))===s;
  if(DRAFT==='A')return {on,cls:on?'nb-on':'',tail:'<button type="button" class="nb-mk'+(on?' on':'')+'"'+act+' aria-pressed="'+on+'">'+(on?'✓ 已換上':'標成已換上')+'</button>'};
  if(on)return {on,cls:'nb-on',tail:'<button type="button" class="lnk sm nb-mk"'+act+'>取消</button>'};
  if(DRAFT==='C'&&next)return {on,cls:'nb-next',tail:'<span class="nb-nextbar"><span class="nb-nextl">先換這件</span><button type="button" class="btn primary nb-mk"'+act+'>換好了</button></span>'};
  return {on,cls:'',tail:'<button type="button" class="btn nb-mk"'+act+'>換好了</button>'};
 },
 now(r,mode){
  const w=wornNow(r,mode);if(!w||!w.n)return null;
  const c=ctx(),x=M.metrics(c,w.pieces,meal()),b=M.metrics(c,target().pieces,meal());
  return {n:w.n,pct:100*x.score/b.score,gcd:x.gcd};
 },
 foot(r,mode,all){
  const n=marks(mode).size;
  if(all)return '<div class="nb-fin" role="status"><p><b>都換好了。</b>上面是照清單換完的數字；遊戲裡實際換的有出入（例如魔晶石沒鑲上），用新截圖核對最準。</p>'+
   '<div class="bq-row"><button type="button" class="btn primary" data-bq="pick">用新截圖核對</button><button type="button" class="btn" data-bq="adopt">直接用換好的算下一步</button><button type="button" class="lnk" data-bq-clear="'+mode+'">全部取消</button></div></div>';
  if(n)return '<p class="nb-recheck">遊戲裡換的和這裡不一樣（例如魔晶石鑲不上）？<button type="button" class="lnk sm" data-bq="pick">用新截圖核對</button> <button type="button" class="lnk sm" data-bq-clear="'+mode+'">全部取消</button></p>';
  return '<p class="nb-recheck muted">在遊戲裡換好一件，就按那一列的「'+(DRAFT==='A'?'標成已換上':'換好了')+'」，上面的數字會跟著變；關掉頁面再回來也會記得。</p>';
 }};

// ---- the host the screenshot panel expects (bis-compare-photo.js): one set, on side L
let photoGone=false;  // the panel reported nothing to read last time (its message is shown on the page)
root.BisCompareHost={version:1,mount:$('photoMount'),core,model:M,
 state:()=>({duty,job,meal:meal(),ctx:ctx(),L:mine?{name:'截圖裝備',kind:'photo',pieces:mine.pieces}:null,R:null}),
 enablePhoto(){},
 photoWords:{side:()=>'我的裝備',manual:'「配裝比較」手動選裝',page:'換裝建議',switchNote:j=>'我的裝備會換成'+j+'的。'},
 put(sd,pieces){if(sd!=='L'||!pieces)return false;fromCmp=null;mine={pieces:M.clonePieces(pieces)};done('已讀好截圖：'+Object.keys(pieces).length+' 格');return true},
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
 track,redrawKey:()=>DRAFT+JSON.stringify(progAll()),
 words:{see:'配裝比較的逐格對照',wait:'，請稍等',more:false}});

// ---- 選目標: every built-in set of this duty and job, by GCD, with how far 我的裝備 is from each.
let pickOpen=false;
const shortName=r=>r.name.replace(/(GCD\s*)?[12]\.\d{2}\s*/,'').trim()||r.p.name;
function vsText(r){
 if(!full())return '';
 const v=vsOf(r),t=v.today;
 const now='目前是這套的 <b>'+v.pct.toFixed(1)+'%</b>';
 const td=t==null?'<span class="muted">今天能做幾件：計算中…</span>':t.err?'':t.ahead?'你已經比這套高':t.same?'和這套一樣':t.n?'今天能做 <b>'+t.n+' 件</b> → '+t.after.toFixed(1)+'%':'今天沒有能做的';
 return now+'<br>'+td;
}
function pickRow(r,t){
 const on=r.i===t.i,tags=(r.i===-1?'<span class="bq-tag">配裝比較的右邊</span>':'')+(r.i===allSets().best?'<span class="bq-tag">單擊最高</span>':'')+(on?'<span class="bq-tag on">目前目標</span>':'');
 return '<button type="button" class="bq-set'+(on?' on':'')+'" data-bq-goal="'+r.i+'" aria-pressed="'+on+'"><span class="bq-gcd">GCD <b>'+r.gcd.toFixed(2)+'</b></span>'+
  '<span class="bq-sn">'+esc(shortName(r))+tags+'</span><span class="bq-vs">'+vsText(r)+'</span></button>';
}
const byGcd=()=>rowsAll().slice().sort((a,b)=>a.gcd-b.gcd||b.score-a.score);
function drawPick(){
 const el=$('bqPick');if(!el)return;
 const t=target();
 if(t.none||DRAFT==='C'||rowsAll().length<2){el.innerHTML='';el.hidden=true;return}
 el.hidden=false;
 if(DRAFT==='A'){
  el.innerHTML=pickOpen?'<div class="bq-pickbox" role="group" aria-label="選目標"><p class="bq-pickh">選一套當目標 <small>每套用它原表的食物算</small></p>'+byGcd().map(r=>pickRow(r,t)).join('')+'</div>':'';
  return;
 }
 // B: one chip per GCD, always there; a GCD with more sets lists them under the chips once it is the target's.
 const groups=new Map();for(const r of byGcd()){const g=r.gcd.toFixed(2);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(r)}
 const tg=t.gcd.toFixed(2);
 let h='<div class="bq-chips" role="group" aria-label="目標 GCD">';
 for(const [g,rs] of groups){
  const lead=rs.find(r=>r.i===t.i)||rs.slice().sort((a,b)=>b.score-a.score)[0],on=g===tg,v=full()?vsOf(lead):null,td=v?.today;
  h+='<button type="button" class="bq-chip'+(on?' on':'')+'" data-bq-goal="'+lead.i+'" aria-pressed="'+on+'"><b>GCD '+g+'</b>'+(lead.i===allSets().best?'<span class="bq-tag">單擊最高</span>':'')+
   (v?'<small>目前 '+v.pct.toFixed(1)+'%・'+(td==null?'計算中':td.ahead?'已比它高':td.same?'一樣':td.n?'今天 '+td.n+' 件':'今天沒有')+'</small>':'')+(rs.length>1?'<small>'+rs.length+' 套</small>':'')+'</button>';
 }
 h+='</div>';
 const same=groups.get(tg)||[];
 if(same.length>1)h+='<p class="bq-same">GCD '+tg+' 有 '+same.length+' 套：'+same.map(r=>'<button type="button" class="lnk'+(r.i===t.i?' on':'')+'" data-bq-goal="'+r.i+'" aria-pressed="'+(r.i===t.i)+'">'+esc(shortName(r))+'</button>').join(' ')+'</p>';
 el.innerHTML=h;
}
function setGoal(i){
 const r=rowsAll().find(x=>x.i===i);if(!r)return;
 const was=meal();if(i===-1)goalTmp=-1;else{goalTmp=null;store.set(goalKey(),i)}C=null;pickOpen=false;draw();
 say('目標換成「'+r.name+'」（GCD '+r.gcd.toFixed(2)+'）'+(was?.id!==r.m?.id?'，食物也換成這套原表的 '+(r.m?M.foodName(r.m):'不套用'):'')+'。下一步重算中。');
 $('bqTarget')?.querySelector('[data-bq="goal"],select')?.focus({preventScroll:true});
}

// ---- drawing
function bar(){
 const opt=(list,cur,name)=>list.map(k=>'<option value="'+esc(k)+'"'+(k===cur?' selected':'')+'>'+esc(name(k))+'</option>').join('');
 let h='<label>副本<select id="bqDuty">'+opt(DUTY_KEYS,duty,k=>core.duties[k][0])+'</select></label>'+
  '<label>職業<select id="bqJob">'+opt(JOBS,job,k=>core.profiles[k].name)+'</select></label>';
 // C: the target is a third menu beside 副本 and 職業.
 const t=target();
 if(DRAFT==='C'&&!t.none&&rowsAll().length>1){
  const A=allSets();
  h+='<label class="bq-goalsel">目標（'+rowsAll().length+' 套）<select id="bqGoal">'+byGcd().map(r=>{const v=full()?vsOf(r):null;
   return '<option value="'+r.i+'"'+(r.i===t.i?' selected':'')+'>'+esc('GCD '+r.gcd.toFixed(2)+'・'+shortName(r)+(r.i===A.best?'（單擊最高）':'')+(v?'・目前 '+v.pct.toFixed(1)+'%':''))+'</option>'}).join('')+'</select></label>';
 }
 if(mine){
  const n=Object.keys(mine.pieces).length,all=ctx().slots.length;
  h+=fromCmp?'<div class="bq-mine"><span>我的裝備：<b>配裝比較的左邊</b>（「'+esc(fromCmp.name)+'」，這次用，沒有存成你的截圖裝備）</span><button type="button" class="btn" data-bq="dropcmp">改用我的截圖裝備</button></div>':
   '<div class="bq-mine"><span>我的裝備：<b>截圖 '+n+'／'+all+' 格</b></span><button type="button" class="btn" data-bq="pick">換一張截圖</button></div>';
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
 return '<div class="bq-go"><span class="bq-goq">想看兩套逐格差在哪、自己調配裝？</span><a class="btn" id="bqToCmp" href="'+esc(cmpHref(false))+'">到配裝比較 →</a><small>帶著'+(lastPlan.r&&marks(lastPlan.mode).size?'標好已換上的':'目前的')+'裝備和目標過去</small></div>';
}
function draw(){
 setMobile();
 const t=target();
 $('bqBar').innerHTML=bar();
 const many=!t.none&&rowsAll().length>1,fd=t.none?'':(t.m?'食物：'+M.foodName(t.m):'不套用食物');
 const why=t.none?'':(!many?'這個職業內建的那一套':t.auto?'內建 '+t.count+' 套裡單擊最高的一套（先幫你挑的）':t.i===-1?'從配裝比較帶來的':'你選的'+(t.isBest?'，也是單擊最高的一套':''));
 $('bqTarget').innerHTML=t.none?'':DRAFT==='A'?'目標：<b>'+esc(t.name)+'</b>（'+esc(tgtLine(t))+'・'+esc(fd)+'）・'+esc(why)+'。'+
   (many?' <button type="button" class="lnk" data-bq="goal" aria-expanded="'+pickOpen+'" aria-controls="bqPick">'+(pickOpen?'收起':'換目標（'+rowsAll().length+' 套）')+'</button>':''):
  DRAFT==='B'?'目標：<b>'+esc(t.name)+'</b>・'+esc(fd)+'・'+esc(why)+(many?'。點下面的 GCD 就地換：':'。'):
  '目標：<b>'+esc(t.name)+'</b>（'+esc(tgtLine(t))+'・'+esc(fd)+'）・'+esc(why)+(many?'。在上面的「目標」選單換。':'。');
 drawPick();
 $('bqBody').innerHTML=body();
 card.draw();vsFill();
 $('bqGo').innerHTML=go();
 const a=$('cmpLink');if(a)a.href=cmpHref(false);
}

// ---- the link to 配裝比較: the same two sets, once, through sessionStorage (not 配裝比較's own storage)
function handoff(){
 const t=target();if(!full()||t.none)return false;
 const c=ctx(),w=lastPlan.r?wornNow(lastPlan.r,lastPlan.mode):null,cur=M.toBuild(c,w&&w.n?w.pieces:mine.pieces,w&&w.n?'截圖裝備＋已換上':'截圖裝備'),tgt=M.toBuild(c,t.pieces,t.p.name);
 if(!cur||!tgt)return false;
 try{sessionStorage.setItem(HANDOFF,JSON.stringify({v:1,at:Date.now(),duty,job,cur,tgt,tgtI:t.i>=0?t.i:null}));return true}catch{return false}
}

// ---- events
doc.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bq]');
 if(b){const a=b.dataset.bq;
  if(a==='pick')$('bqFile').click();
  if(a==='check'){reading=true;draw();root.BisComparePhoto?.open('L');watchPanel()}
  if(a==='dropcmp'){fromCmp=null;cmpRow=null;goalTmp=null;C=null;loadMine();draw();say(mine?'改用你的截圖裝備':'改用你的截圖裝備：還沒有，放一張截圖進來')}
  if(a==='goal'){pickOpen=!pickOpen;draw();$('bqTarget').querySelector('[data-bq="goal"]')?.focus({preventScroll:true});if(pickOpen)$('bqPick').querySelector('.bq-set.on')?.focus({preventScroll:true})}
  if(a==='adopt'&&lastPlan.r){const w=wornNow(lastPlan.r,lastPlan.mode);if(w){setMarks(lastPlan.mode,new Set());mine={pieces:w.pieces};done('已把換好的 '+w.n+' 件當成我的裝備，重新算下一步。')}}
  return}
 const g=e.target.closest?.('[data-bq-goal]');if(g){setGoal(+g.dataset.bqGoal);return}
 const mk=e.target.closest?.('[data-bq-mark]');
 if(mk&&lastPlan.r){
  const mode=mk.dataset.mode,m=marks(mode),id=mk.dataset.bqMark,on=!m.has(id);on?m.add(id):m.delete(id);setMarks(mode,m);
  card.draw();
  const s=lastPlan.r.steps.find(x=>stepId(x)===id),x=track.now(lastPlan.r,mode);
  say((on?'已換上：':'已取消：')+(s?s.k+' '+s.gear.n:'')+'。'+(x?'目前單擊 '+x.pct.toFixed(2)+'%，GCD '+x.gcd.toFixed(2)+'。':'')+(x&&x.n===lastPlan.r.steps.length?'全部換好了。':''));
  return}
 const cl=e.target.closest?.('[data-bq-clear]');if(cl){setMarks(cl.dataset.bqClear,new Set());card.draw();say('已全部取消，回到截圖時的裝備。');return}
 // To 配裝比較 in this tab: sessionStorage does not follow a link into a new tab, so a plain click hands the two sets
 // over and goes there; a new tab (middle or Ctrl click) opens 配裝比較 on this duty and job, without them.
 const to=e.target.closest?.('#bqToCmp');
 if(to&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&handoff()){e.preventDefault();root.location.assign(cmpHref(true))}
 const n=e.target.closest?.('#nearPlan [data-act="nearMode"]');if(n)card.setMode(n.dataset.mode);
});
doc.addEventListener('change',e=>{
 if(e.target.id==='bqDuty'&&DUTY_KEYS.includes(e.target.value)){duty=e.target.value;C=null;remember();draw();say('已切到 '+core.duties[duty][0])}
 if(e.target.id==='bqJob'&&JOBS.includes(e.target.value)){job=e.target.value;C=null;loadMine();photoGone=false;remember();draw();say('已切到 '+core.profiles[job].name+(mine?'，帶入上次這個職業的截圖裝備':''))}
 if(e.target.id==='bqGoal')setGoal(+e.target.value);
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
root.addEventListener('pageshow',e=>{if(e.persisted){C=null;draw()}});

loadMine();fromCompare();remember();draw();
root.BisQuick={VERSION,state:()=>({duty,job,meal:meal(),food:food(),mine:mine&&M.clonePieces(mine.pieces),full:full(),missing:missing(),target:target(),reading,photoGone,near:card.near,draft:DRAFT,marks:progAll()}),
 targetOf:(d,j)=>{const o=[duty,job];duty=d;job=j;C=null;const t=target();[duty,job]=o;C=null;return t},core,M};
})(typeof window!=='undefined'?window:globalThis);
