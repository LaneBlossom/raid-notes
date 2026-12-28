// Raid Notes BiS 換裝建議 (bis-quick.html): one screenshot in, the answer out. Pick the duty and job, drop a screenshot
// of the character window, and the 下一步 card (bis-near-card.js, the same as on 配裝比較) says what to change today,
// which materia, and how close that gets to the target: one of the site's own sets (本站建議配裝: 畢業／平衡／開荒 per GCD
// tier), by default the one that can be finished today. Nothing to compare by hand here: a link
// takes the same two sets to 配裝比較 (sessionStorage, read once there) for those who want the slot-by-slot view.
// The screenshot is read by the panel of 配裝比較 (bis-compare-photo.js on bis-shot-engine.js): this file gives it the
// host it expects (BisCompareHost: state, put, setPieces, setContext, mount), with one set, 我的裝備, on side L.
// Stored here: rn.bisquick.last (duty and job), rn.bisquick.mine.<job> (the last screenshot set, as a build),
// rn.bisquick.goal.<duty>.<job> (the target chosen here) and rn.bisquick.done.<job> (steps marked 已換上).
// Nothing is written to 配裝比較's rn.biscmp.*.
(function(root){
'use strict';
const VERSION='6';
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
// The food is the one the site's sets were worked out with (bis-own: the job's meal), so the number shown for a set is
// the one 配裝比較 and 配裝來源 show for it.
// The target brought from 配裝比較 (not one of the site's sets) keeps the food it had there.
// Brought from 配裝比較 (?from=compare, 第 12 批): the food chosen there, for this visit and this duty and job, so the same
// two sets read the same % on both pages (it is in the hand-over both ways; see handoff() here and fromQuick() there).
const cmpGoal=()=>goalTmp==='-1'&&cmpRow&&cmpRow.d===duty+'|'+job?cmpRow:null;
let visitFood=null;  // {d:'duty|job',pick,on}
const visit=()=>visitFood&&visitFood.d===duty+'|'+job?visitFood:null;
// The meal the sets are read with: 配裝比較's for this visit, else the one the site's sets were worked out with.
function baseMeal(){const v=visit();return v?(v.on?M.mealFor(duty,job,v.pick):null):ownMeal()}
function food(){
 const g=cmpGoal();if(g)return {pick:g.mealPick??'',on:!!g.m};
 const v=visit();if(v)return {pick:v.pick,on:v.on};
 const m=ownMeal();if(!m)return {pick:'',on:false};const o=M.mealOptions(duty,job);return {pick:o.def&&o.def.id===m.id?'':String(m.id),on:true};
}
const meal=()=>cmpGoal()?.m??baseMeal();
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

// ---- the targets: the site's own sets (本站建議配裝, bis-own.js: tools/bis-calc for 繁中服), one row per GCD tier with
// 畢業 / 平衡 / 開荒 (the words are M.ownWords, the same on 配裝比較 and 配裝來源). Never an outside table's set (站主
// 2026-12-23: those are for checking our answers): 對照外站原表 is a small link to 配裝來源.
// A tier without 開荒 in the file has no 開荒 card (and a job with none has no 開荒 in the legend either); 開荒 or 平衡 that is the
// 畢業 set itself is not a second card (the 畢業 card says so).
const OWN_V=['g','b','p'];
const ownJob=()=>{const o=root.RNBisOwn;return o&&o.tv===core.TC_PATCH&&o.duties?.[duty]?.jobs?.[job]?.tiers?.length?o.duties[duty].jobs[job]:null};
const ownLoading=()=>{const o=root.RNBisOwn;return !!(o&&o.tv===core.TC_PATCH&&o.has?.[duty]&&!o.duties[duty]&&!o.failed[duty])};
function ownFetch(){const o=root.RNBisOwn,d=duty;if(ownLoading())o.load(d).then(()=>{if(duty===d){setsCache.clear();C=null;linkGoal();cmpTarget();draw()}})}
// The meal the sets were worked out with, as the food menu of 配裝比較 has it; none: without food.
function ownMeal(){
 const m=ownJob()?.meal;if(!m)return null;
 const o=M.mealOptions(duty,job);return [o.def,...o.list].find(x=>x&&String(x.id)===String(m.id))||null;
}
const isTableTier=t=>t.why.some(w=>w==='本站預設配裝'||w==='預設配裝名稱標示');
const setsCache=new Map();
// 不刷光武 of a set: its own <v>n; a 畢業 that is also this tier's 開荒 (p 'g') shows 開荒's when the pack kept one (pn
// differs from gn: 開荒's stand-in needs no clear of this duty, 畢業's may).
const nrOf=(t,v)=>M.noRelicPack(t,v==='g'&&t.p==='g'?'p':v);
function allSets(){
 const m=baseMeal(),key=duty+'|'+job+'|'+!!ownJob()+'|'+(m?.id??0)+'|'+(m?.name||'');if(setsCache.has(key))return setsCache.get(key);
 const own=ownJob(),c=M.ctx(duty,job,m),rows=[];
 if(own){
  const main=own.tiers.some(isTableTier);
  own.tiers.forEach((t,ti)=>{
   for(const v of OWN_V){
    const p=v==='g'?t.g:v==='b'?t.b:(t.p==='g'?null:t.p);if(!p)continue;
    const d=c.hydrateBuild({v:1,tv:root.RNBisOwn.tv,d:duty,j:job,n:'本站建議',g:'author',c:t.gcd,p});
    if(!d||!M.full(c,d.pieces)||Object.keys(M.unwearable(c,d.pieces)).length)continue;
    const x=M.metrics(c,d.pieces,m);
    rows.push({i:ti+':'+v,ti,v,nr:nrOf(t,v)?.p||null,nrl:nrOf(t,v)?.l??null,gcdT:t.gcd,tier:!main||isTableTier(t),base:t.gcd===own.base,alsoP:v==='g'&&t.p==='g',alsoB:v==='g'&&!t.b,p:{name:'本站建議'},pieces:d.pieces,m,score:x.score,gcd:x.gcd,
     name:'GCD '+t.gcd+'・'+M.ownWords(duty)[v].name});
   }
  });
 }
 const o={rows,count:rows.length};setsCache.set(key,o);return o;
}
// The target a visit starts with (none chosen here): the set 我的裝備 can finish today (the plan leaves nothing that
// waits for savage, tomestones or a clear), the strongest of those; none: the one today's plan gets highest. Until the
// plans are in, null (the page says it is choosing). No screenshot yet: the 畢業 at the original table's GCD.
function autoGoal(){
 const A=allSets().rows;if(!A.length)return null;
 // Only the tiers shown open (the original table's GCDs): a default from under 其他 GCD 檔位 would be one the list hides.
 const R=A.some(r=>r.tier)?A.filter(r=>r.tier):A;
 const base=R.find(r=>r.base&&r.v==='g')||R.find(r=>r.v==='g')||R[0];
 if(!full())return base;
 const V=R.map(r=>({r,t:vsOf(r).today}));if(V.some(x=>x.t==null))return null;
 const live=V.filter(x=>!x.t.ahead&&!x.t.err);if(!live.length)return base;
 const fin=live.filter(x=>x.t.fin),pool=fin.length?fin:live;
 const val=x=>fin.length?x.r.score:x.r.score*(x.t.after??vsOf(x.r).pct)/100;
 return pool.slice().sort((a,b)=>val(b)-val(a)||(b.r.v==='g')-(a.r.v==='g'))[0].r;
}
const goalKey=()=>'goal.'+duty+'.'+job;
// From 配裝比較 (?from=compare): its left side is 我的裝備 for this visit (not saved over the screenshot set); its right
// side is the target when it is one of the site's sets, else a target of its own for this visit (i '-1').
let fromCmp=null,cmpRow=null,goalTmp=null;
const rowsAll=()=>cmpRow&&cmpRow.d===duty+'|'+job?[...allSets().rows,cmpRow]:allSets().rows;
function fromCompare(){
 if(askQ.get('from')!=='compare')return;
 let h=null;try{h=JSON.parse(sessionStorage.getItem('rn.bisquick.fromcmp')||'null')}catch{}
 try{sessionStorage.removeItem('rn.bisquick.fromcmp')}catch{}
 const q=new URLSearchParams(root.location.search);q.delete('from');root.history?.replaceState?.(null,'',root.location.pathname+'?'+q);
 if(!h||h.v!==1||!(Date.now()-h.at<6e5)||h.duty!==duty||h.job!==job)return;
 const c0=M.ctx(duty,job,null),a=c0.hydrateBuild(h.cur),b=c0.hydrateBuild(h.tgt);if(!a||!b)return;
 mine={pieces:a.pieces};fromCmp={name:h.cur.n,tgt:b.pieces,h};
 if(typeof h.foodOn==='boolean')visitFood={d:duty+'|'+job,pick:String(h.mealPick??''),on:h.foodOn};
}
// From 配裝來源 (第 12 批): ?goal=<GCD>:<g|b|p> makes that 本站建議 set the target, saved as if chosen here (a plain link,
// so a new tab works too). Taken off the address at once; applied once the site's sets are in. No such set: nothing changes.
let askGoal=/^\d\.\d\d:[gbp]$/.test(askQ.get('goal')||'')?askQ.get('goal'):null;
if(askQ.has('goal')){const q=new URLSearchParams(root.location.search);q.delete('goal');root.history?.replaceState?.(null,'',root.location.pathname+'?'+q)}
function linkGoal(){
 if(!askGoal||ownLoading())return;
 const [gcd,v]=askGoal.split(':');askGoal=null;
 const r=allSets().rows.find(x=>String(x.gcdT)===gcd&&x.v===v)||(v==='p'||v==='b'?allSets().rows.find(x=>String(x.gcdT)===gcd&&x.v==='g'&&(v==='p'?x.alsoP:x.alsoB)):null);
 if(r){goalTmp=null;store.set(goalKey(),{i:r.i,gcd:r.gcdT})}
}
// The right side of 配裝比較, once the site's sets are in: one of them, else its own row.
function cmpTarget(){
 if(!fromCmp?.tgt||ownLoading())return;
 const {h,tgt}=fromCmp;fromCmp.tgt=null;
 const c0=M.ctx(duty,job,null),sig=M.pieceSig(c0,tgt),hit=allSets().rows.find(r=>M.pieceSig(c0,r.pieces)===sig);
 if(hit){goalTmp=hit.i;return}
 const m=h.foodOn?M.mealFor(duty,job,h.mealPick):null,x=M.metrics(M.ctx(duty,job,m),tgt,m);
 cmpRow={d:duty+'|'+job,i:'-1',p:{name:h.tgt.n},pieces:tgt,m,mealPick:h.mealPick,score:x.score,gcd:x.gcd,name:h.tgt.n};goalTmp='-1';
}
// 第 10 批 (launch10, 2026-12-24) saved the target and the 已換上 marks by the tier's place in the list ('ti:v'). Each
// job's tier list then (its GCDs in order) as a short fingerprint: a record of that form is used only while the job's
// list is still that one. Otherwise the target is left to the page (with a line saying so) and those marks are not applied;
// nothing saved is changed or deleted. tools/bis-quick-legacy.test.mjs checks the table against 7365092's bis-own files.
const LEGACY_TIERS={"ucob":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"enf1sw","WHM":"m3len8","SCH":"1isv2pp","AST":"m3len8","SGE":"alek6h","MNK":"12uzrn6","DRG":"cay9wk","RPR":"1b9nct1","BRD":"enf1sw","MCH":"cay9wk","BLM":"34vgh2","SMN":"131afrd","RDM":"rk874f","PCT":"cay9wk","DRK":"9oz1rc","GNB":"1743n0g","NIN":"19ecx3r","SAM":"11k97cx","VPR":"19ecx3r"},"uwu":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"enf1sw","WHM":"m3len8","SCH":"1isv2pp","AST":"m3len8","SGE":"1o4c1ct","MNK":"1aancgr","DRG":"cay9wk","RPR":"1b9nct1","BRD":"3ssm3g","MCH":"cay9wk","BLM":"34vgh2","SMN":"131afrd","RDM":"rk874f","PCT":"cay9wk","DRK":"9oz1rc","GNB":"1743n0g","NIN":"19ecx3r","SAM":"11a9lny","VPR":"19ecx3r"},"tea":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"so6lwb","WHM":"t4iehd","SCH":"14wk85r","AST":"13v003x","SGE":"1waj3lx","MNK":"14hjwth","DRG":"cay9wk","RPR":"cay9wk","BRD":"rgdkmc","MCH":"cay9wk","BLM":"1wlk3o3","SMN":"1jobn81","RDM":"ra8lfg","PCT":"131afrd","DRK":"6a8ykp","GNB":"ssvpu1","NIN":"15pdbty","SAM":"tvwofn","VPR":"1wjyfqg"},"dsr":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"so6lwb","WHM":"ruv5df","SCH":"68mv6g","AST":"gnphvw","SGE":"1o4c1ct","MNK":"mxmj4z","DRG":"cay9wk","RPR":"oyh5dl","BRD":"1rliofi","MCH":"cay9wk","BLM":"fkbgfx","SMN":"131afrd","RDM":"rk874f","PCT":"rk874f","DRK":"6a8ykp","GNB":"arrh9","NIN":"19ecx3r","SAM":"1vk20oi","VPR":"19ecx3r"},"top":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"so6lwb","WHM":"f2b84h","SCH":"19sg1c3","AST":"gnphvw","SGE":"tfilyu","MNK":"1b5ary1","DRG":"cay9wk","RPR":"oyh5dl","BRD":"rgdkmc","MCH":"cay9wk","BLM":"1wv9fxv","SMN":"1jobn81","RDM":"rk874f","PCT":"rk874f","DRK":"6a8ykp","GNB":"arrh9","NIN":"19ecx3r","SAM":"1vk20oi","VPR":"19ecx3r"},"fru":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"so6lwb","WHM":"ra8lfg","SCH":"1drp5lz","AST":"ra8lfg","SGE":"ra8lfg","MNK":"mxmj4z","DRG":"cay9wk","RPR":"oyh5dl","BRD":"cay9wk","MCH":"cay9wk","BLM":"1earfu4","SMN":"131afrd","RDM":"rk874f","PCT":"ra8lfg","DRK":"sy67la","GNB":"1oq4n93","NIN":"15pdbty","SAM":"mp5n1m","VPR":"19ecx3r"},"cruiser":{"PLD":"cay9wk","DNC":"cay9wk","WAR":"so6lwb","WHM":"oeirj2","SCH":"104fd1u","AST":"3746py","SGE":"oeirj2","MNK":"1hyg21m","DRG":"cay9wk","RPR":"cay9wk","BRD":"cay9wk","MCH":"cay9wk","BLM":"14pa7qr","SMN":"ra8lfg","RDM":"ra8lfg","PCT":"ra8lfg","DRK":"sy67la","GNB":"arrh9","NIN":"15pdbty","SAM":"mp5n1m","VPR":"15ifbw6"}};
const tierPrint=ts=>{let h=0x811c9dc5;for(const ch of ts.map(t=>t.gcd).join(','))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;return h.toString(36)};
const legacyOk=()=>{const ts=ownJob()?.tiers;return !!ts&&LEGACY_TIERS[duty]?.[job]===tierPrint(ts)};
const legacyGoal=s=>typeof s==='string'&&/^\d+:[gbp]$/.test(s);
// A 第 10 批 target this list can no longer be sure of: the page picks one, and says the sets were updated.
const goalStale=()=>goalTmp==null&&legacyGoal(store.get(goalKey()))&&!!ownJob()&&!legacyOk();
// The saved goal: {i,gcd} names its tier by GCD (the tier list can change with a new file; 'ti:v' alone would then
// point at another tier), found again at that GCD, or null (no tier there: the page picks one, nothing lit). A goal saved
// before 2026-12-24 is just 'ti:v' and is read as it is.
function savedGoal(R){
 const s=store.get(goalKey());if(legacyGoal(s))return legacyOk()?s:null;if(!s||typeof s!=='object')return s;
 const v=String(s.i||'').split(':')[1],at=R.find(r=>r.ti!=null&&String(r.gcdT)===String(s.gcd));
 return at?at.ti+':'+v:null;
}
function target(){
 const A=allSets();
 if(!A.rows.length&&!cmpRow)return {none:true,loading:ownLoading()};
 // A saved 開荒 that this tier no longer has (or never had): the same tier's 畢業, not some other set.
 const R=rowsAll(),g=goalTmp??savedGoal(R),pick=R.find(r=>r.i===g)||(/^\d+:p$/.test(g||'')?R.find(r=>r.i===g.replace(/p$/,'g')):null);
 const row=pick||autoGoal();
 if(!row)return {deciding:true,...(R.find(r=>r.base&&r.v==='g')||R[0])};
 return {...row,auto:!pick};
}
const W=()=>{const m=baseMeal();return M.ownWords(duty,m&&{name:M.foodName(m)})};
const tgtLine=t=>t.i==='-1'?'逐格比較的右邊・GCD '+t.gcd.toFixed(2):'本站建議配裝・繁中服 '+root.RNBisOwn.tv;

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
 // Only while the page chooses the target, or the list is open: each is a full search.
 if(!pickOpen&&!target().deciding)return;
 const todo=rowsAll().find(r=>vsOf(r).today==null);if(!todo)return;
 vsTimer=setTimeout(()=>{
  const v=vsOf(todo),was=target().deciding;
  try{const x=M.nearBis(duty,job,todo.m,mine.pieces,todo.pieces,{mode:'today'});
   const fin=!x.left?.length;
   v.today=x.state==='plan'?{n:x.steps.length,after:x.after,fin}:x.state==='ahead'?{ahead:true}:x.state==='same'?{same:true,fin:true}:{n:0,after:x.after,fin};
  }catch{v.today={err:true}}
  if(was)draw();else drawPick();vsFill();
 },30);
}

// ---- 我的裝備: kept per job (the gear is the job's; another duty syncs the same set)
// One save for both pages (M.mineGet / mineSave, 第 12 批 甲), with the day of the screenshot (mineAt; old saves: none).
// A new screenshot replaces the old one; the one before stays in this tab (sessionStorage) for 拿回上一張, as 刪除 does.
let mineAt=null;
const prevKey=()=>'rn.bisquick.prevmine.'+job;
const prevRaw=()=>{try{return sessionStorage.getItem(prevKey())}catch{return null}};
const setPrev=raw=>{try{if(raw)sessionStorage.setItem(prevKey(),raw);else sessionStorage.removeItem(prevKey())}catch{}};
function loadMine(){
 const m=M.mineGet(ctx(),job);mine=m?{pieces:m.pieces}:null;mineAt=m?.at??null;
}
// fresh: a new screenshot (today's day; the old save kept for 拿回上一張); else a fixed slot of the same one.
function saveMine(fresh){
 if(fromCmp)return;
 const c=ctx(),old=M.mineRaw(job);
 if(!mine||!Object.keys(mine.pieces).length){M.mineSetRaw(job,null);mineAt=null;return}
 if(fresh&&old)setPrev(old);
 M.mineSave(c,job,mine.pieces,!fresh);mineAt=M.mineGet(c,job)?.at??null;
}
function dropMine(){const old=M.mineRaw(job);if(old)setPrev(old);M.mineSetRaw(job,null);loadMine();draw();say('已刪除這台裝置上的截圖裝備；按「拿回上一張」可以拿回來。')}
function backMine(){const p=prevRaw();if(!p)return;const now=M.mineRaw(job);M.mineSetRaw(job,p);setPrev(now);loadMine();photoGone=false;draw();say('已拿回上一張截圖'+(mine?'：'+M.mineWhen(mineAt):''))}
const full=()=>!!mine&&M.full(ctx(),mine.pieces)&&!Object.keys(M.unwearable(ctx(),mine.pieces)).length;
const missing=()=>mine?ctx().slots.filter(k=>!mine.pieces[k]?.gear):[];

// ---- 已換上: steps of the card's plan marked as done in the game, kept per job in rn.bisquick.done.<job> as
// {key: ['slot:gearId',…]}, key = duty|target|mode|screenshot set: a new screenshot or another target starts clean,
// going back to one brings its marks back. 我的裝備 (the screenshot set) is not changed by a mark.
// The target in the key is its tier by GCD and kind ('@2.43:p'), so a new tier list keeps each tier's marks its own.
// A 第 10 批 key has the tier's place ('1:p'): read only while legacyOk(), never written or removed here.
const tierId=t=>t.ti!=null?'@'+t.gcdT+':'+t.v:t.i;
const progKey=mode=>duty+'|'+tierId(target())+'|'+mode+'|'+sigMine();
const oldKey=mode=>{const t=target();return t.ti!=null&&legacyOk()?duty+'|'+t.i+'|'+mode+'|'+sigMine():null};
const progAll=()=>store.get('done.'+job)||{};
// 第 13 批: a mark names the piece the step puts on whole: slot, gear, its materia (in any order) and a relic's or an old
// weapon's own stats ('身體:46032|46032~41771.41772~~'). A mark for the slot and gear alone (rn.bisquick.done.<job>, up to
// 第 12 批) cannot show the materia were the ones asked now, so it is not applied: that step is back to do, with one line
// above the list. The same when the file of 本站建議 changes and a mark no longer meets its step. Marks are kept in
// rn.bisquick.done2.<job> as {key: {m: [ids], f: the bis-own file they were made with}}; done.<job> is read, never
// written or removed (第 12 批 reads it again after a rollback).
const progNew=()=>store.get('done2.'+job)||{};
const ownFile=()=>root.RNBisOwn?.has?.[duty]||'';
const marks=mode=>new Set(progNew()[progKey(mode)]?.m||[]);
function setMarks(mode,set){
 const all=progNew(),k=progKey(mode);delete all[k];all[k]={m:[...set],f:ownFile()};
 const keys=Object.keys(all);while(keys.length>6)delete all[keys.shift()];store.set('done2.'+job,all);
}
const pieceMark=p=>[p?.gear?.id??'',(p?.melds||[]).filter(Boolean).map(String).sort().join('.'),p?.gear?.relicConfig?JSON.stringify(p.gear.relicConfig.stats||p.gear.relicConfig):'',p?.choice||''].join('~');
const stepId=(s,r)=>{const p=r&&planPieces(r)?.[s.k];return s.k+':'+s.gear.id+'|'+(p?pieceMark(p):'')};
// Marks of this target and screenshot set that are back to do: old marks (slot and gear only, no new mark made since),
// or marks made with another bis-own file that no longer meet their step. Only a slot that has a step now counts.
function marksBack(r,mode){
 if(!r?.steps?.length)return false;
 const slots=new Set(r.steps.map(x=>x.k)),cur=new Set(r.steps.map(x=>stepId(x,r))),slot=id=>String(id).split(':')[0];
 const e=progNew()[progKey(mode)];
 if(e)return e.f!==ownFile()&&e.m.some(id=>!cur.has(id)&&slots.has(slot(id)));
 const a=progAll(),o=oldKey(mode),old=a[progKey(mode)]||(o&&a[o])||[];
 return old.some(id=>slots.has(slot(id)));
}
const planCache=new Map();
function planPieces(r){
 const k=duty+'|'+job+'|'+JSON.stringify(r.p);
 if(!planCache.has(k)){const d=r.p&&ctx().hydrateBuild({v:1,tv:core.TC_PATCH,d:duty,j:job,n:'下一步',g:'author',r:'',c:'',p:r.p});planCache.set(k,d?.pieces||null)}
 return planCache.get(k);
}
function wornNow(r,mode){
 const on=marks(mode),pl=planPieces(r);if(!pl||!mine)return null;
 const p=M.clonePieces(mine.pieces);let n=0;
 for(const s of r.steps)if(on.has(stepId(s,r))&&pl[s.k]){p[s.k]=M.clonePieces({x:pl[s.k]}).x;n++}
 return {pieces:p,n};
}
const lastPlan={r:null,mode:'today'};
// 已換上 (站主 2026-12-23, draft B): 換好了 moves the step down under 已換上, where 取消 brings it back.
const track={order:'apart',
 mark(s,r,mode){
  lastPlan.r=r;lastPlan.mode=mode;
  const m=marks(mode),on=m.has(stepId(s,r)),id=esc(stepId(s,r)),act=' data-act="mk-'+id+'" data-bq-mark="'+id+'" data-mode="'+mode+'"';
  if(on)return {on,cls:'nb-on',tail:'<button type="button" class="lnk sm nb-mk"'+act+' aria-label="取消已換上：'+esc(s.k)+'">取消</button>'};
  return {on,cls:'',tail:'<button type="button" class="btn nb-mk"'+act+'>換好了</button>'};
 },
 now(r,mode){
  const w=wornNow(r,mode);if(!w||!w.n)return null;
  const c=ctx(),x=M.metrics(c,w.pieces,meal()),b=M.metrics(c,target().pieces,meal());
  return {n:w.n,pct:100*x.score/b.score,gcd:x.gcd};
 },
 // Above the list: marks put back to do (see marksBack), until a step is marked again or a new screenshot comes.
 head(r,mode){return marksBack(r,mode)?'<p class="nb-back" role="status">推薦配裝更新過，之前按的「換好了」請再確認一次。</p>':''},
 foot(r,mode,all){
  setTimeout(drawGear);  // 每一格 follows the card's plan (it comes later than the page's own drawing)
  const n=wornNow(r,mode)?.n||0;  // marks that meet a step now, not stale ones
  if(all)return '<div class="nb-fin" role="status"><p><b>都換好了。</b>上面是照清單換完的數字；遊戲裡實際換的有出入（例如魔晶石沒鑲上），用新截圖核對最準。</p>'+
   '<div class="bq-row"><button type="button" class="btn primary" data-bq="pick">用新截圖核對</button><button type="button" class="btn" data-bq="adopt">直接用換好的算下一步</button><button type="button" class="lnk" data-bq-clear="'+mode+'">全部取消</button></div></div>';
  if(n)return '<p class="nb-recheck">遊戲裡換的和這裡不一樣（例如魔晶石鑲不上）？<button type="button" class="lnk sm" data-bq="pick">用新截圖核對</button> <button type="button" class="lnk sm" data-bq-clear="'+mode+'">全部取消</button></p>';
  return '<p class="nb-recheck muted">在遊戲裡換好一件，就按那一列的「換好了」，上面的數字會跟著變；關掉頁面再回來也會記得。</p>';
 }};

// ---- 我的裝備｜目標, each slot (第 12 批; 使用者：怎麼看自己現在是哪一套／好像差一件衣服／魔晶石): closed by default,
// opened from the 我的裝備 row. Each slot says in words what today's plan does with it: the same, 已換上 (換好了), 今天
//換 (and when today's piece is not the target's: 今天先換 A，目標是 B), 之後換 (out of reach today), or 和目標幾乎一樣，不用換
// (differs, but too little to be a step). A piece with empty sockets says 魔晶石沒讀到; 改這格 opens the screenshot panel
// on that slot (the screenshot of this visit), else asks for the screenshot again.
let gearOpen=false;
const missMelds=(c,p)=>!!p?.gear&&c.emptyMeldSockets(p).length>0;
// 我的裝備 as the % reads it: 截圖裝備 (or 逐格比較's left side), ＋已換上 N 件 when steps are marked.
function mineName(){
 const base=fromCmp?'逐格比較的左邊「'+fromCmp.name+'」':'截圖裝備',r=card.near?.res?.[lastPlan.mode],w=r?.steps&&lastPlan.r?wornNow(lastPlan.r,lastPlan.mode):null;
 return base+(w&&w.n?'＋已換上 '+w.n+' 件':'');
}
function gearRows(){
 const t=target();if(!mine||t.none||t.deciding)return '';
 const c=ctx(),mode=lastPlan.mode,r=card.near?.res?.[mode],on=marks(mode),ready=!!r&&r.state!=='error';
 const nm=p=>p?.gear?esc(p.gear.n):'<span class="muted">還沒選</span>';
 // The materia as stat ＋ value (the stones block has no Chinese names): 暴擊 +54・直擊 +54.
 const meldTxt=p=>{const t=(p?.melds||[]).filter(Boolean).map(id=>{const s=data.stones?.[id];return s?(M.statName(c,s[0])||s[0])+' +'+s[1]:''}).filter(Boolean).join('・');return t?'<small>魔晶石 '+esc(t)+'</small>':''};
 const cellP=(p,lab)=>'<div class="bg-p"><span class="lab">'+lab+'</span>'+icon(p?.gear)+'<span class="bg-n">'+nm(p)+meldTxt(p)+'</span></div>';
 return '<div class="bg-h"><span>部位</span><span>我的裝備</span><span>目標</span></div><ol>'+c.view.map(k=>{
  const a=mine.pieces[k],b=t.pieces[k],same=M.samePiece(a,b),eq=!same&&M.equivPiece(c,a,b),miss=missMelds(c,a);
  const s=(r?.steps||[]).find(x=>x.k===k),left=(r?.left||[]).find(x=>x.k===k);
  let st;
  if(same)st='<span class="bg-same">＝ 相同</span>';
  else if(eq)st='<span class="bg-same">＝ 等效（名稱不同、屬性一樣）</span>';
  else if(s&&on.has(stepId(s,r)))st='<span class="bg-tag on">✓ 已換上</span> '+esc(s.gear.n)+(s.gear.id!==b?.gear?.id?'，目標是 '+esc(b?.gear?.n||''):'');
  else if(s)st=s.gear.id===a?.gear?.id?'<b>今天：</b>調整魔晶石或配點':s.gear.id===b?.gear?.id?'<b>今天換：</b>目標這件':'<b>今天先換：</b>'+esc(s.gear.n)+'，之後的目標是 '+esc(b?.gear?.n||'');
  else if(left)st='<b>之後換：</b>目標這件今天還拿不到';
  else if(!ready)st='<span class="muted">計算中…</span>';
  else st='和目標幾乎一樣，不用換';
  if(miss)st='<span class="bg-tag miss">! 魔晶石沒讀到</span> '+st+' <button type="button" class="lnk sm" data-bq-fix="'+esc(k)+'">補魔晶石</button>';
  else if(!same&&!eq)st+=' <button type="button" class="lnk sm" data-bq-fix="'+esc(k)+'" aria-label="'+esc(k)+'讀錯了：改這格">讀錯了？改這格</button>';
  return '<li class="'+(same||eq?'same':'diff')+'"><span class="bg-k">'+esc(k)+'</span>'+cellP(a,'我的')+cellP(b,'目標')+'<div class="bg-s">'+st+'</div></li>';
 }).join('')+'</ol>';
}
function drawGear(){
 const el=$('bqGear');if(!el)return;
 const h=gearOpen?gearRows():'';el.hidden=!h;if(h)el.innerHTML=h;
 clearTimeout(drawGear.t);if(h&&!card.near?.res?.[lastPlan.mode])drawGear.t=setTimeout(drawGear,400);  // the plan still on its way
 const b=$('bqBar')?.querySelector('[data-bq="gear"]');if(b){b.setAttribute('aria-expanded',String(!!h));b.textContent=h?'收起每一格':'看每一格（我的｜目標）'}
 const n=$('bqMineName');if(n)n.textContent=mineName();
}
// 改這格 / 補魔晶石: the screenshot panel on that slot while this visit still has the screenshot; else pick it again.
function fixSlot(k){
 const s=root.BisComparePhoto?.state?.();
 if(s?.eng&&s.job===job){reading=true;draw();root.BisComparePhoto.open('L',k);watchPanel();return}
 say('要改「'+k+'」，請再放一次同一張截圖，確認視窗會一格一格列出來。');$('bqFile').click();
}

// ---- the host the screenshot panel expects (bis-compare-photo.js): one set, on side L
let photoGone=false;  // the panel reported nothing to read last time (its message is shown on the page)
root.BisCompareHost={version:1,mount:$('photoMount'),core,model:M,
 state:()=>({duty,job,meal:meal(),ctx:ctx(),L:mine?{name:'截圖裝備',kind:'photo',pieces:mine.pieces}:null,R:null}),
 enablePhoto(){},
 photoWords:{undo:'',side:()=>'我的裝備',manual:'「逐格比較」手動選裝',page:'我該換什麼',switchNote:j=>'我的裝備會換成'+j+'的。'},
 put(sd,pieces){if(sd!=='L'||!pieces)return false;fromCmp=null;mine={pieces:M.clonePieces(pieces)};done('已讀好截圖：'+Object.keys(pieces).length+' 格，已自動存在這台裝置',true);return true},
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
function done(msg,fresh){photoGone=false;saveMine(!!fresh);draw();say(msg)}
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
const nrCache=new Map();
const card=root.BisNearCard.create({el:()=>$('nearPlan'),core,M,esc,icon,isMobile,
 modelSrc:doc.querySelector('script[src*="bis-compare.js"]')?.src||'',
 relicAlt:k=>{const t=target();if(!t.nr)return null;const key=duty+'|'+job+'|'+t.i;let ps=nrCache.get(key);
  if(!ps){const d=ctx().hydrateBuild({v:1,tv:root.RNBisOwn?.tv,d:duty,j:job,n:'不刷光武',g:'author',c:t.gcdT,p:t.nr});ps=d?.pieces||{};nrCache.set(key,ps)}
  const g=ps[k]?.gear;return g&&g.id!==t.pieces[k]?.gear?.id?{gear:g,loss:t.nrl}:null},
 read:()=>{const t=target();const f=food();return {duty,job,meal:meal(),mealPick:f.pick,foodOn:f.on,ctx:ctx(),cur:mine?.pieces||{},tgt:t.pieces||{}}},
 on:()=>{const t=target();return !t.none&&!t.deciding&&full()},
 track,redrawKey:()=>target().i+JSON.stringify(progNew()),
 words:{see:'逐格比較的對照',wait:'，請稍等',more:false}});

// ---- 選目標 (站主 2026-12-23, draft A): under 換目標, every site set of this duty and job by GCD tier, each saying how
// far 我的裝備 is from it and how far today's steps get; one click makes it the target.
let pickOpen=false;
function vsText(r){
 if(!full())return '';
 const v=vsOf(r),t=v.today;
 const now='目前是這套的 <b>'+v.pct.toFixed(1)+'%</b>';
 const td=t==null?'<span class="muted">今天能做幾件：計算中…</span>':t.err?'':t.ahead?'你已經比這套高':t.same?'和這套一樣':t.n?'今天能做 <b>'+t.n+' 件</b>就到 <b>'+t.after.toFixed(1)+'%</b>':'今天沒有能做的';
 return now+'，'+td;
}
// A card says only what tells the sets apart: the kind, how far 我的裝備 is and what today's steps do, and the exception
// (this tier's 平衡 is the 畢業 set). What each kind means is said once, above the list (站主 2026-12-23: the same line
// under every card is repetition).
function pickRow(r,t,rec){
 const w=W(),on=r.i===t.i,td=full()?vsOf(r).today:null;
 const tags=(rec&&rec.i===r.i?'<span class="bq-tag rec">推薦</span>':'')+(td?.fin&&!td.ahead&&!td.same?'<span class="bq-tag ok">今天能做完</span>':'')+(on?'<span class="bq-tag on">目前目標</span>':'');
 const also=r.alsoP&&r.alsoB?'這檔的開荒、平衡也是這套':r.alsoP?'這檔的開荒也是這套':r.alsoB?'這檔的平衡也是這套':'';
 const nm=r.i==='-1'?esc(r.name):'<b class="bq-kind">'+esc(w[r.v].name)+'</b>';
 const line=r.i==='-1'?'逐格比較的右邊':also;
 return '<button type="button" class="bq-set'+(on?' on':'')+'" data-bq-goal="'+esc(r.i)+'" aria-pressed="'+on+'">'+
  '<span class="bq-sn">'+nm+tags+'</span>'+(line?'<small class="bq-line">'+esc(line)+'</small>':'')+'<span class="bq-vs">'+vsText(r)+'</span></button>';
}
function drawPick(){
 const el=$('bqPick');if(!el)return;
 const t=target();
 if(t.none||!pickOpen||rowsAll().length<2){el.innerHTML='';el.hidden=true;return}
 el.hidden=false;
 const R=rowsAll(),tiers=[...new Set(R.filter(r=>r.ti!=null).map(r=>r.ti))],rec=autoGoal(),w=W();
 const tierHTML=ti=>{const rs=R.filter(r=>r.ti===ti);return '<div class="bq-tier"><p class="bq-tierh">GCD <b>'+esc(rs[0].gcdT)+'</b></p><div class="bq-tierv">'+rs.map(r=>pickRow(r,t,rec)).join('')+'</div></div>'};
 // Open: the target's tier and the recommended one (the page's own pick); the rest under 其他 GCD 檔位, so 下一步 stays near.
 const cur=R.find(r=>r.i===t.i),main=tiers.filter(ti=>ti===cur?.ti||ti===rec?.ti),rest=tiers.filter(ti=>!main.includes(ti));
 const kinds=['g','b','p'].filter(v=>R.some(r=>r.v===v));
 el.innerHTML='<div class="bq-pickbox" role="group" aria-label="選目標"><p class="bq-pickh">選一套當目標 <small>本站照繁中服 '+esc(root.RNBisOwn?.tv||'')+' 算的配裝'+(w.food?'，'+esc(w.food):'')+'</small></p>'+
  '<ul class="bq-legend">'+kinds.map(v=>'<li><b>'+esc(w[v].name)+'</b>'+esc(w[v].line)+'</li>').join('')+'</ul>'+
  (cmpRow&&cmpRow.d===duty+'|'+job?pickRow(cmpRow,t,rec):'')+main.map(tierHTML).join('')+
  (rest.length?'<details class="bq-more"'+(cur&&rest.includes(cur.ti)?' open':'')+'><summary>其他 GCD 檔位（'+rest.length+'）</summary>'+rest.map(tierHTML).join('')+'</details>':'')+
  '<p class="bq-ref"><a href="'+esc('bis-sources.html?'+new URLSearchParams({duty,job}))+'">對照'+esc(root.BisUI.WORDS.extTable)+'</a></p></div>';
}
function setGoal(i){
 const r=rowsAll().find(x=>x.i===i);if(!r)return;
 if(i==='-1')goalTmp='-1';else{goalTmp=null;store.set(goalKey(),r.ti!=null?{i,gcd:r.gcdT}:i)}C=null;pickOpen=false;draw();
 say('目標換成「'+r.name+'」。下一步重算中。');
 $('bqTarget')?.querySelector('[data-bq="goal"]')?.focus({preventScroll:true});
}

// ---- drawing
function bar(){
 const opt=(list,cur,name)=>list.map(k=>'<option value="'+esc(k)+'"'+(k===cur?' selected':'')+'>'+esc(name(k))+'</option>').join('');
 let h='<label>副本<select id="bqDuty">'+opt(DUTY_KEYS,duty,k=>core.duties[k][0])+'</select></label>'+
  '<label>職業<select id="bqJob">'+opt(JOBS,job,k=>core.profiles[k].name)+'</select></label>';
 if(mine){
  const n=Object.keys(mine.pieces).length,all=ctx().slots.length;
  const g=full()&&!target().none?'<button type="button" class="btn" data-bq="gear" aria-controls="bqGear" aria-expanded="'+gearOpen+'">'+(gearOpen?'收起每一格':'看每一格（我的｜目標）')+'</button>':'';
  h+=fromCmp?'<div class="bq-mine"><span>我的裝備：<b id="bqMineName">'+esc(mineName())+'</b>（這次用，沒有存成你的截圖裝備）</span>'+g+'<button type="button" class="btn" data-bq="dropcmp">改用我的截圖裝備</button></div>':
   '<div class="bq-mine"><span>我的裝備：<b id="bqMineName">'+esc(mineName())+'</b>（'+n+'／'+all+' 格）<small class="bq-saved">已自動存在這台裝置・'+esc(M.mineWhen(mineAt))+'</small></span>'+g+'<button type="button" class="btn" data-bq="pick">換一張截圖</button><button type="button" class="btn" data-bq="dropmine">刪除</button>'+(prevRaw()?'<button type="button" class="btn" data-bq="backmine">拿回上一張</button>':'')+'</div>';
 }else if(prevRaw())h+='<div class="bq-mine"><span class="muted">剛刪除了截圖裝備</span><button type="button" class="btn" data-bq="backmine">拿回上一張</button></div>';
 return h;
}
function steps(at){
 const s=['選副本和職業','放截圖','看結果'];
 return '<p class="bq-steps" aria-label="步驟">'+s.map((t,i)=>'<span class="'+(i===at?'on':'')+'"'+(i===at?' aria-current="step"':'')+'>'+(i+1)+' '+t+'</span>').join('<i aria-hidden="true">→</i>')+'</p>';
}
function body(){
 const t=target(),D=core.duties[duty][0],J=core.profiles[job].name;
 if(t.none&&t.loading)return '<div class="bq-box" data-bq-state="loading" role="status"><span class="bis-load-spin" aria-hidden="true" style="display:inline-block;vertical-align:-3px;margin-right:8px"></span>正在讀本站建議配裝…</div>';
 if(t.none)return '<div class="bq-box warn" tabindex="-1" data-bq-state="nopreset"><h2>'+esc(D+'・'+J)+' 還沒有本站建議配裝</h2>'+
  '<p>「我該換什麼」拿本站照繁中服算的配裝當目標，這個組合目前沒有，所以算不出換法。</p>'+
  '<p>可以換一個副本或職業，或到逐格比較自己選一套當目標。</p><div class="bq-row"><a class="btn primary" href="'+esc(cmpHref(false))+'">到逐格比較自己選目標</a></div></div>';
 if(reading)return '<div class="bq-box" data-bq-state="reading" role="status"><span class="bis-load-spin" aria-hidden="true" style="display:inline-block;vertical-align:-3px;margin-right:8px"></span><b>正在讀截圖…</b>'+
  '<p class="muted">在跳出的視窗裡逐格確認：每格都列好候選，點對的那件就好。確認完按「帶入我的裝備」。</p></div>';
 if(photoGone&&!mine){
  const msg=root.BisComparePhoto?.state?.()?.msg||'這張圖沒讀出裝備。';
  return '<div class="bq-box err" tabindex="-1" data-bq-state="failed"><h2>沒讀出裝備</h2><p>'+esc(msg)+'</p>'+
   '<p class="muted">在遊戲裡按 C 打開角色視窗，截整個視窗（左右兩排裝備都要拍到）。全螢幕也可以，不用先裁。</p>'+
   '<div class="bq-row"><button type="button" class="btn primary" data-bq="pick">換一張圖</button><a href="'+esc(cmpHref(false))+'">改到逐格比較手動選</a></div></div>';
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
// What 到配裝比較 takes along: redrawn with the card when a step is marked (the card alone is redrawn then).
const goNote=()=>'帶著'+(lastPlan.r&&wornNow(lastPlan.r,lastPlan.mode)?.n?'標好已換上的':'目前的')+'裝備和目標過去',
 syncGo=()=>{const n=$('bqGoNote');if(n)n.textContent=goNote();drawGear()};
// The one way to 配裝比較 on this page (站主 2026-12-24: not again at the top). Before a screenshot it is a plain link.
function go(){
 if(target().none)return '';
 if(!full())return '<div class="bq-go"><span class="bq-goq">還沒有截圖，想自己挑兩套比？</span><a class="btn" id="bqToCmp" href="'+esc(cmpHref(false))+'">到逐格比較 →</a></div>';
 return '<div class="bq-go"><span class="bq-goq">想看兩套逐格差在哪、自己調配裝？</span><a class="btn" id="bqToCmp" href="'+esc(cmpHref(false))+'">逐格比較這兩套 →</a><small id="bqGoNote">'+goNote()+'</small></div>';
}
function draw(){
 setMobile();root.BisUI.pageLinks(duty,job);
 const t=target();
 $('bqBar').innerHTML=bar();
 const many=!t.none&&rowsAll().length>1,fd=t.none?'':(t.m?'含'+M.foodName(t.m)+'算':'不含食物');
 if(t.deciding){const R=allSets().rows,n=R.filter(r=>vsOf(r).today!=null).length;
  $('bqTarget').innerHTML='<span class="bis-load-spin" aria-hidden="true"></span>正在挑目標：本站建議的 '+R.length+' 套裡，先找今天能做完的那套（'+n+'／'+R.length+'）…';}
 else{
  const why=t.i==='-1'?'從逐格比較帶來的':goalTmp===t.i?'逐格比較右邊那套':!t.auto?'你選的':!full()?'還沒放截圖，先用原表 GCD 的畢業':vsOf(t).today?.fin?'今天能做完的那套（先幫你挑的）':'今天能做到最高的那套（先幫你挑的，沒有今天能做完的）';
  $('bqTarget').innerHTML=t.none?'':(goalStale()?'<span class="bq-stale">推薦配裝更新了，請重新選目標。</span>':'')+'目標：<b>'+esc(t.name)+'</b>（'+esc(tgtLine(t))+'・'+esc(fd)+'）・'+esc(why)+'。'+
   (many?' <button type="button" class="lnk" data-bq="goal" aria-expanded="'+pickOpen+'" aria-controls="bqPick">'+(pickOpen?'收起':'換目標（'+rowsAll().length+' 套）')+'</button>':'');
 }
 drawPick();
 $('bqBody').innerHTML=body();
 card.draw();vsFill();drawGear();
 // A state that already says where to go on 配裝比較 (辨識失敗: 改到配裝比較手動選) keeps that one link.
 $('bqGo').innerHTML=$('bqBody').querySelector('a[href^="bis-compare.html"]')?'':go();
}

// ---- the link to 配裝比較: the same two sets, once, through sessionStorage (not 配裝比較's own storage)
// via: 'tab' (the tab row on top) or 'button' (逐格比較這兩套): back by the tab, 逐格比較 keeps a left side not saved.
function handoff(via){
 const t=target();if(!full()||t.none||t.deciding)return false;
 const c=ctx(),w=lastPlan.r?wornNow(lastPlan.r,lastPlan.mode):null,base=fromCmp?fromCmp.name:'截圖裝備',cur=M.toBuild(c,w&&w.n?w.pieces:mine.pieces,w&&w.n?base+'＋已換上':base),tgt=M.toBuild(c,t.pieces,t.ti!=null?core.profiles[job].name+' '+t.gcdT+'・'+W()[t.v].name+'（本站建議）':t.name);
 if(!cur||!tgt)return false;
 const f=food();
 try{sessionStorage.setItem(HANDOFF,JSON.stringify({v:1,at:Date.now(),duty,job,cur,tgt,own:t.ti!=null?t.i:null,photo:!fromCmp,via,mealPick:f.pick,foodOn:f.on}));return true}catch{return false}
}

// ---- events
doc.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bq]');
 if(b){const a=b.dataset.bq;
  if(a==='pick')$('bqFile').click();
  if(a==='dropmine'){dropMine();return}
  if(a==='backmine'){backMine();return}
  if(a==='check'){reading=true;draw();root.BisComparePhoto?.open('L');watchPanel()}
  if(a==='dropcmp'){fromCmp=null;cmpRow=null;goalTmp=null;C=null;loadMine();draw();say(mine?'改用你的截圖裝備':'改用你的截圖裝備：還沒有，放一張截圖進來')}
  if(a==='gear'){gearOpen=!gearOpen;drawGear();if(gearOpen)$('bqGear').querySelector('li')?.scrollIntoView?.({block:'nearest'});return}
  if(a==='goal'){pickOpen=!pickOpen;draw();$('bqTarget').querySelector('[data-bq="goal"]')?.focus({preventScroll:true});if(pickOpen)$('bqPick').querySelector('.bq-set.on')?.focus({preventScroll:true})}
  if(a==='adopt'&&lastPlan.r){const w=wornNow(lastPlan.r,lastPlan.mode);if(w){setMarks(lastPlan.mode,new Set());mine={pieces:w.pieces};done('已把換好的 '+w.n+' 件當成我的裝備，重新算下一步。')}}
  return}
 const g=e.target.closest?.('[data-bq-goal]');if(g){setGoal(g.dataset.bqGoal);return}
 const fx=e.target.closest?.('[data-bq-fix]');if(fx){fixSlot(fx.dataset.bqFix);return}
 const mk=e.target.closest?.('[data-bq-mark]');
 if(mk&&lastPlan.r){
  // Saved with only the marks that meet a step now: a stale one goes, and so does the line about them.
  const R=lastPlan.r,now=new Set(R.steps.map(x=>stepId(x,R))),mode=mk.dataset.mode,m=new Set([...marks(mode)].filter(x=>now.has(x))),id=mk.dataset.bqMark,on=!m.has(id);on?m.add(id):m.delete(id);setMarks(mode,m);
  card.draw();syncGo();
  const s=lastPlan.r.steps.find(x=>stepId(x,R)===id),x=track.now(lastPlan.r,mode);
  say((on?'已換上：':'已取消：')+(s?s.k+' '+s.gear.n:'')+'。'+(x?'目前單擊 '+x.pct.toFixed(2)+'%，GCD '+x.gcd.toFixed(2)+'。':'')+(x&&x.n===lastPlan.r.steps.length?'全部換好了。':''));
  return}
 const cl=e.target.closest?.('[data-bq-clear]');if(cl){setMarks(cl.dataset.bqClear,new Set());card.draw();syncGo();say('已全部取消，回到截圖時的裝備。');return}
 // To 配裝比較 in this tab: sessionStorage does not follow a link into a new tab, so a plain click hands the two sets
 // over and goes there; a new tab (middle or Ctrl click) opens 配裝比較 on this duty and job, without them.
 // The 配裝比較 tab on top (nav.bis-pages) does the same (第 12 批): both pages then show the same two sets and food.
 const to=e.target.closest?.('#bqToCmp,nav.bis-pages a[data-page="bis-compare.html"]');
 if(to&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&handoff(to.id==='bqToCmp'?'button':'tab')){e.preventDefault();root.location.assign(cmpHref(true))}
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
root.addEventListener('pageshow',e=>{if(e.persisted){C=null;draw()}});

loadMine();fromCompare();ownFetch();linkGoal();cmpTarget();remember();draw();
root.BisQuick={VERSION,state:()=>({duty,job,meal:meal(),food:food(),mine:mine&&M.clonePieces(mine.pieces),full:full(),missing:missing(),target:target(),reading,photoGone,near:card.near,marks:progNew()}),
 targetOf:(d,j)=>{const o=[duty,job];duty=d;job=j;C=null;const t=target();[duty,job]=o;C=null;return t},
 rowsOf:(d,j)=>{const o=[duty,job];duty=d;job=j;C=null;const r=allSets().rows;[duty,job]=o;C=null;return r},core,M};
})(typeof window!=='undefined'?window:globalThis);
