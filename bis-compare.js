// Raid Notes BiS compare page (v2). Two sets side by side: the right one is the target (= 100%), the middle column
// says how far the left one is from it. All game calculations come from bis-core.js; this file only adds the
// per-side bookkeeping (composition of each panel value, build codes, copying a piece, undo) and the drawing.
// The model part (BisCompareModel) has no DOM and is tested by api/tests/bis-compare-model.test.mjs.
// Saves use the rn.biscmp.* prefix; build codes stay format v:1, the same as bis-check.html (which is not changed).
(function(root){
'use strict';
const VERSION='26';

// ---------------------------------------------------------------- model (no DOM)
function createModel(core,data){
 const stones=data.stones,meldData=data.meldData;
 const ctxCache=new Map();
 // One context per duty + job + meal. Pieces are passed to each call, so one context serves both sides.
 function ctx(duty,job,meal){
  const key=duty+'|'+job+'|'+(meal?meal.id+':'+meal.name:'none');
  if(!ctxCache.has(key))ctxCache.set(key,core.context({duty,job,meal}));
  return ctxCache.get(key);
 }
 const statKeys=c=>['c','h','t','s',...(core.tankJob(c.job)?['n']:[])];
 const statName=(c,k)=>({c:'暴擊',h:'直擊',t:'信念',s:core.magicJob(c.job)?'詠唱速度':'技能速度',n:'堅韌'})[k];
 const full=(c,pieces)=>c.slots.every(k=>pieces?.[k]?.gear);
 // Materia that counts on each stat, and materia a synced item no longer gets (shown as 0 with the reason).
 function meldParts(c,pieces){
  const on={},off={};
  for(const k of c.slots){
   const row=pieces?.[k],g=row?.gear,melds=row?.melds||[];
   if(!g||g.simulated||g.custom&&!c.relicKnown(g)||!melds.some(Boolean))continue;
   const {applied}=c.meldInfo(g,melds),to=g.il>c.dutyCap()?off:on;
   melds.forEach((id,i)=>{if(applied[i]>0){const key=stones[id][0];to[key]=(to[key]||0)+applied[i];}});
  }
  return {on,off};
 }
 // Panel value of each stat = level base + gear (synced) + materia + food.
 function composition(c,pieces,meal){
  const after=c.gearTotals(pieces).after,{on,off}=meldParts(c,pieces),fill=c.mealFill(meal,after),out={};
  for(const k of statKeys(c)){
   const base=c.statBase(k),meld=on[k]||0,gear=(after[k]||0)-meld,line=fill.find(x=>x.key===k);
   const stat=meal?.stats.find(([id])=>core.mealStatKeys[id]===k);
   const food=!meal?{v:0,why:'off'}:!line?{v:0,why:'na',meal:meal.name}:{v:line.add,full:line.full,pct:stat?.[1],max:line.cap};
   out[k]={k,base,gear,meld,meldOff:off[k]||0,food,panel:base+(after[k]||0)+food.v};
  }
  return out;
 }
 function metrics(c,pieces,meal){
  const tot=c.gearTotals(pieces),done=full(c,pieces)&&tot.afterN===c.slots.length;
  const m=c.setMetrics(tot.after,{meal});
  const cap=c.dutyCap(),ils=c.slots.map(k=>pieces?.[k]?.gear).filter(g=>g&&!g.simulated).map(g=>Math.min(g.il,cap));
  return {full:done,n:tot.n,after:tot.after,before:tot.before,gcd:m.gcd,town:tot.n===c.slots.length?c.townGcd(tot.before,meal):null,
   score:m.score,parts:composition(c,pieces,meal),il:ils.length?Math.round(ils.reduce((a,b)=>a+b,0)/ils.length):null};
 }
 // One sentence: the value now, points to the next step up, points to the step down (same wording as bis-check.html).
 // The same, as a tooltip: {h:'暴擊率 26.0%', lines:[{dir:'up',t:'再加 11 點 →',v:'26.1%'},{dir:'down',...}]} (bis-ui.js draws it).
 function tierTip(c,k,after,meal){
  const t=c.statTierSteps(k,after[k]||0,{food:v=>c.mealDelta({...after,[k]:v},k,meal),gcdAt:v=>c.teaGcd({...after,s:v},meal)});
  if(!t||!t.up&&!t.down)return null;
  const r=p=>c.subStatRates({[k]:p});
  const v=p=>k==='c'?core.ratePct(r(p).crit):k==='h'?core.ratePct(r(p).dh):k==='t'||k==='n'?'+'+(c.statTierValue(k,p)/10).toFixed(1)+'%':p.toFixed(2);
  const name={c:'暴擊率',h:'直擊率',t:'信念加成',n:'堅韌加成',s:'進本 GCD'}[k];
  return {h:name+' '+v(t.now),name,now:v(t.now),lines:[
   t.up?{dir:'up',t:'再加 '+core.fmt(t.up)+' 點 →',v:v(t.upAt)}:null,
   t.down?{dir:'down',t:'少 '+core.fmt(t.down)+' 點 →',v:v(t.downAt)}:null].filter(Boolean)};
 }
 function tierText(c,k,after,meal){
  const t=tierTip(c,k,after,meal);if(!t)return '';
  return t.h+'：'+t.lines.map(l=>l.t.replace(' →','到 ')+l.v).join('，')+'。';
 }
 const clonePieces=p=>Object.fromEntries(Object.entries(p||{}).map(([k,r])=>[k,{gear:r.gear,choice:r.choice||'',melds:[...(r.melds||[])]}]));
 const cloneSide=s=>s&&{...s,pieces:clonePieces(s.pieces),steps:s.steps?[...s.steps]:undefined};
 // Copy one piece (gear + materia) from one side to the other. Returns the new pieces, or {error} for a unique ring worn twice.
 function copyPiece(c,from,to,k){
  const row=from?.[k];if(!row?.gear)return {error:'這一格還沒選'};
  const next=clonePieces(to);next[k]={gear:row.gear,choice:'',melds:[...(row.melds||[])]};
  if(c.uniqueRingConflict(k,row.gear,next))return {error:'這枚戒指是唯一裝備，不能兩手各戴一枚'};
  return {pieces:next};
 }
 // 等效: different pieces (or materia) whose stats after sync and caps are exactly the same, as the set's totals count them
 // (bis-core assess().synced: capped at the duty's item level, materia that overflow the cap cut off). One point apart is 不同.
 const equivPiece=(c,a,b)=>{if(!a?.gear||!b?.gear||samePiece(a,b))return false;const x=c.assess(a.gear,a.melds||[]).synced,y=c.assess(b.gear,b.melds||[]).synced;return core.equalGearStats(x,y)};
 const samePiece=(a,b)=>!a?.gear&&!b?.gear||!!(a?.gear&&b?.gear&&a.gear.id===b.gear.id&&JSON.stringify(a.gear.relicConfig||null)===JSON.stringify(b.gear.relicConfig||null)&&(a.melds||[]).map(Number).join()===(b.melds||[]).map(Number).join());
 // Build code v:1 (the shape bis-check.html writes; g 'author' with no reference key).
 function toBuild(c,pieces,name){
  return {v:1,tv:core.TC_PATCH,d:c.duty,j:c.job,n:String(name||'配裝').trim().slice(0,48)||'配裝',g:'author',r:'',c:'',p:c.slots.flatMap((k,i)=>{
   const r=pieces?.[k],g=r?.gear;if(!g)return [];
   return [[i,g.simulated?0:g.id,(r.melds||[]).map(Number),g.relicConfig?.order||g.relicConfig?.stats||null,r.choice||'']];
  })};
 }
 // 我的裝備 (第 12 批 甲, 使用者: 截圖辨識過的裝備要自己存起來): one screenshot set per job on this device, in
 // rn.bisquick.mine.<job> (我該換什麼's own key, so there is one save, not two), written by both pages when a screenshot is
 // read into it (逐格比較: the left side only) or a slot of it is fixed. at: when the screenshot was read (old saves: none).
 // Local only: nothing here is synced.
 const MINE_KEY=j=>'rn.bisquick.mine.'+j;
 function mineRaw(j){try{return localStorage.getItem(MINE_KEY(j))}catch{return null}}
 function mineSetRaw(j,raw){try{if(raw==null)localStorage.removeItem(MINE_KEY(j));else localStorage.setItem(MINE_KEY(j),raw)}catch{}}
 function mineGet(c,j){
  const raw=mineRaw(j);if(!raw)return null;let b;try{b=JSON.parse(raw)}catch{return null}
  const d=c.hydrateBuild(b);if(!d||!Object.keys(d.pieces).length)return null;
  return {pieces:d.pieces,at:Number.isFinite(b?.at)?b.at:null,raw};
 }
 // keepAt: a fixed slot is still the same screenshot (its day stays); a new screenshot gets today.
 function mineSave(c,j,pieces,keepAt){
  const b=toBuild(c,pieces,'截圖裝備');if(!b.p.length){mineSetRaw(j,null);return false}
  const old=keepAt?mineGet(c,j):null;b.at=old?.at??(keepAt?null:Date.now());if(b.at==null)delete b.at;
  mineSetRaw(j,JSON.stringify(b));return true;
 }
 const mineWhen=at=>{if(!at)return '上次的截圖';const d=new Date(at);return (d.getMonth()+1)+'月'+d.getDate()+'日的截圖'};
 // A code whose set name has a web address is not taken in (站主 2026-12-19: no adverts or phishing in set names).
 const codeNameMsg=(m,done)=>m+(m===core.NAME_URL_MSG?'：這段配裝碼的配裝名稱含有網址':'：這段配裝碼的配裝名稱太長')+'，所以沒有'+done+'。';
 // A pasted code: {build, pieces} when it fits this duty and job, {other:{d,j}} when it is for another one, {error} otherwise.
 function readCode(c,raw){
  const b=core.readBuildCode(raw);
  if(!b)return {error:/RN-Note|rn-note/i.test(String(raw))?'這是筆記碼，不是配裝碼。':'讀不出這段配裝碼，請確認整段都有貼上。'};
  if(b.v!==1||!core.supportedDuty(b.d)||!core.supportedJob(b.j))return {error:'這段配裝碼的格式比這一頁新，請重新整理後再試。'};
  {const m=core.nameProblem?.(b.n);if(m)return {error:codeNameMsg(m,'帶入')}}
  if(b.d!==c.duty||b.j!==c.job)return {other:{d:b.d,j:b.j},build:b};
  const draft=c.hydrateBuild(b);
  return draft?{build:b,pieces:draft.pieces}:{error:'這段配裝碼裡有這一頁不認得的裝備或魔晶石。'};
 }
 // ---- 我的裝備 and 我的配裝: the same localStorage entries bis-check.html (v1) reads and writes, so both pages see one copy.
 // 我的裝備 = v1's plan for one duty + job: {pieces:{slot:{gear,choice,melds}},panel,prices}.
 const mineKey=(duty,job)=>'rn.bischeck.'+duty+'.'+String(job).toLowerCase()+'.v1';
 const SAVED_KEY='rn.bischeck.builds.v1',SAVED_MAX=80;
 // Stored plan text -> pieces of this page (gear looked up again in the catalogue, as a build code would be).
 // A piece the catalogue does not take back is kept as v1 stored it. null when the text is not a plan.
 function readMine(c,text){
  let p;try{p=JSON.parse(text||'null')}catch{return null}
  if(!p||typeof p!=='object'||!p.pieces||typeof p.pieces!=='object')return null;
  const out={};
  for(const k of c.slots){
   const r=p.pieces[k],g=r?.gear;if(!g||typeof g!=='object')continue;
   const melds=Array.isArray(r.melds)?r.melds.map(Number):[],choice=['keep','skip'].includes(r.choice)?r.choice:'';
   const d=c.hydrateBuild({v:1,d:c.duty,j:c.job,n:'我的裝備',g:'author',r:'',c:'',p:[[c.slots.indexOf(k),g.simulated?0:g.id,melds,g.relicConfig?.order||g.relicConfig?.stats||null,choice]]});
   out[k]=d?.pieces[k]||{gear:g,choice,melds};
  }
  return out;
 }
 // Pieces -> plan text to store. Other fields of the stored plan stay; the panel values typed in v1 belong to the old gear,
 // so they are cleared, as v1 does when a piece changes.
 function writeMine(prevText,pieces){
  let p=null;try{p=JSON.parse(prevText||'null')}catch{}
  if(!p||typeof p!=='object'||!p.pieces)p=core.blankPlan();
  return JSON.stringify({...p,pieces:clonePieces(pieces),panel:{}});
 }
 const pieceSig=(c,pieces)=>JSON.stringify(c.slots.map(k=>{const r=pieces?.[k];return r?.gear?[r.gear.id,(r.melds||[]).map(Number),r.gear.relicConfig||null]:0}));
 // What changed between two versions of a set, for one line: '手：換成 某某、腳：改了魔晶石' (at most 2 slots named).
 function describeChange(c,before,after){
  const ks=c.slots.filter(k=>!samePiece(before?.[k],after?.[k]));
  const one=k=>{const a=before?.[k]?.gear,b=after?.[k]?.gear;return k+'：'+(!b?'拿掉了':!a||a.id!==b.id?'換成 '+b.n:'改了魔晶石')};
  return {n:ks.length,text:ks.slice(0,2).map(one).join('、')+(ks.length>2?' 等 '+ks.length+' 處':'')};
 }
 // 我的配裝 list ([{id, build}], newest first), as v1 filters it.
 function savedList(text){
  try{const x=JSON.parse(text||'[]');return Array.isArray(x)?x.filter(e=>e&&typeof e.id==='string'&&e.build?.v===1):[]}catch{return []}
 }
 const savedFor=(list,duty,job)=>list.filter(e=>e.build.d===duty&&e.build.j===job&&typeof e.build.n==='string');
 // A name not used yet by this duty + job ('名稱', '名稱 #2', ...), as v1 names a second save.
 function freeName(list,duty,job,name){
  const base=[...String(name||'配裝').trim()].slice(0,(core.NAME_MAX||32)-3).join('').trim()||'配裝',used=n=>savedFor(list,duty,job).some(e=>e.build.n===n);
  if(!used(base))return base;
  let n=2;while(used(base+' #'+n))n++;
  return base+' #'+n;
 }
 // Add a set to 我的配裝 under a free name: {list, entry} or {error}. Never replaces an entry.
 function addSaved(c,list,pieces,name,id){
  if(!c.slots.some(k=>pieces?.[k]?.gear))return {error:'這邊還沒有裝備，先放一件再另存。'};
  if(list.length>=SAVED_MAX)return {error:'這個瀏覽器的配裝已達 '+SAVED_MAX+' 套，先到配裝健檢刪掉幾套。'};
  const build=toBuild(c,pieces,freeName(list,c.duty,c.job,name));
  if(!c.hydrateBuild(build))return {error:'這套有目前無法儲存的裝備或魔晶石。'};
  const entry={id,build};
  return {list:[entry,...list],entry};
 }
 // Pieces this side cannot wear here, {slot: why}. Level is not a reason: in a synced duty higher-level gear is worn
 // and synced down (the built-in sets wear i760 gear in TEA). What is: gear this job cannot equip, or that the catalogue
 // does not know (kept from an old 我的裝備), gear in the wrong slot, and a unique ring on both hands (the right one).
 const jobIdCache=new WeakMap();
 const jobIds=c=>{if(!jobIdCache.has(c))jobIdCache.set(c,new Set((c.catalog||[]).map(g=>g.id)));return jobIdCache.get(c)};
 function unwearable(c,pieces){
  const ids=jobIds(c),out={};
  for(const k of c.slots){
   const g=pieces?.[k]?.gear;if(!g||g.simulated)continue;
   if(!ids.has(g.id))out[k]='這個職業穿不上';
   else if(g.slot!==(k==='左戒'||k==='右戒'?'戒指':k))out[k]='這一格放不了這件';
  }
  if(!out.左戒&&!out.右戒&&c.uniqueRingConflict('右戒',pieces?.右戒?.gear,pieces||{}))out.右戒='這枚戒指只能戴一枚';
  return out;
 }
 // The pieces that count: without the ones this side cannot wear.
 function wearable(c,pieces){
  const bad=unwearable(c,pieces);if(!Object.keys(bad).length)return pieces||{};
  const out={...pieces};for(const k of Object.keys(bad))delete out[k];return out;
 }
 // Food: '' = this duty's default meal, 'none' = no food, or a food id. bis-compare.html and bis-set.html share this.
 function defaultMeal(c0){
  const info=c0.presetSourceMeal(0)||c0.dutyDefaultMeal();
  return info?(c0.resolveDefaultMeal(info,{})||info).meal:null;
 }
 // The meal BiS 推薦配裝 set i is worked out with: its table's meal as 繁中服 has it (bis-core presetSourceMeal), as the
 // best one of the same kind (resolveDefaultMeal); null when the table names none. Choosing the set puts this meal on.
 function presetMealOf(c0,i){const info=c0.presetSourceMeal(i);return info?(c0.resolveDefaultMeal(info,{})||info).meal:null}
 const mealOptCache=new Map();
 function mealOptions(duty,job){
  const key=duty+'|'+job;if(mealOptCache.has(key))return mealOptCache.get(key);
  const c0=core.context({duty,job}),def=defaultMeal(c0),top=[...c0.topMealsBySig().values()];
  // A meal a set's table eats that none of the best-of-a-kind is (暴擊＋詠唱速度 for a physical job: one line counts) is
  // listed too, so choosing that set can put it on.
  for(const [i] of (core.presetsFor(duty)[job]||[]).entries()){const m=presetMealOf(c0,i);if(m&&!top.some(t=>t.id===m.id))top.push(m)}
  const o={def,list:top.sort((a,b)=>b.il-a.il||a.id-b.id).filter(m=>!def||m.id!==def.id)};
  mealOptCache.set(key,o);return o;
 }
 const presetMeal=(d,j,i)=>presetMealOf(core.context({duty:d,job:j}),i);
 // presetMeal as the food menu's value ('' is the default line); null: the set has no meal of its own.
 function presetMealPick(d,j,i){const m=presetMeal(d,j,i);if(!m)return null;const o=mealOptions(d,j);return o.def&&o.def.id===m.id?'':String(m.id)}
 // A meal with the two stats it adds, in the site's words: '高級瑪黛茶餅乾 HQ（暴擊＋信念）'. 45 / 46 are the
 // skill / spell speed versions of one food stat; whichever a meal has is named.
 const FOOD_STAT={6:'信仰',19:'堅韌',22:'直擊',27:'暴擊',44:'信念',45:'技能速度',46:'詠唱速度'};
 const foodStats=m=>[...new Set((m?.stats||[]).map(([id])=>FOOD_STAT[id]).filter(Boolean))].join('＋');
 const foodName=m=>m?m.name+(foodStats(m)?'（'+foodStats(m)+'）':''):'';
 function mealFor(duty,job,pick){
  if(pick==='none')return null;
  const o=mealOptions(duty,job);
  return pick&&o.list.find(m=>String(m.id)===String(pick))||o.def;
 }
 // Links: the one-set page (what a share link opens) and the comparator with the set put on one side.
 // Share links carry the short code without the name (bis-set.html#b=...), so they stay within 120 characters;
 // the comparator link stays on this site's pages and keeps the name.
 const shareLink=(build,href)=>new URL('bis-set.html#'+core.shareHash(build),href).href;
 const compareLink=(build,sd,href)=>new URL('bis-compare.html#put='+sd+'&rn-bis='+(core.shortCode(build,{name:true})||core.buildCode(build)),href).href;
 const iconSrc=id=>{const p=n=>String(n).padStart(6,'0');return 'https://v2.xivapi.com/api/asset?path=ui/icon/'+p(Math.floor(id/1000)*1000)+'/'+p(id)+'.tex&format=png'};
 // 站主 2026-12-25 (全部避開): what the site puts forward on its own — 推薦 in the picker, 更好拿的平替, 可再提高 — is never
 // field-zone armor or accessories (優雷卡／博茲雅／新月島; route 'field', never a weapon, so a field 光武 stays). A piece
 // the player already wears or picks from the full list is still theirs and still told 要跑獨立地圖.
 const notField=o=>o.route?.type!=='field';
 // Easier alternatives (更好拿的平替) for one slot of a complete set: bis-core easierAlternatives, easiest first.
 // Each one keeps the in-duty GCD and loses at most ALT_MAX_LOSS of single-hit damage. [] while the set is not complete.
 // eq: the same stats after sync as the piece it replaces. limit: how many (bis-core's default ALT_PER_SLOT).
 function alternatives(duty,job,meal,pieces,k,limit){
  const c=core.context({duty,job,meal,pieces,reference:{kind:'author'}});
  if(!full(c,pieces))return [];
  return c.easierAlternatives(k,{limit:(limit||core.ALT_PER_SLOT)+4}).filter(notField).slice(0,limit||core.ALT_PER_SLOT).map(o=>({g:o.g,melds:[...o.melds],level:o.level,levelName:core.routeLevelNames[o.level],
   source:o.route?.short||'',loss:Math.max(0,-o.gain),gcd:o.gcdAfter,eq:core.equalGearStats(o.sync,o.prior),stones:c.routeStoneText(o.g,[],o.melds).replace(/^換 /,'鑲 ')}));
 }
 // Recommended pieces for the picker's 推薦 list: bis-core slotPicks (keeps the in-duty GCD, more single-hit damage,
 // best first, with the materia to put in). null while the set is not complete (nothing to keep the GCD of).
 function picks(duty,job,meal,pieces,k){
  const c=core.context({duty,job,meal,pieces,reference:{kind:'author'}});
  if(!full(c,pieces))return null;
  return c.slotPicks(k,{limit:12}).filter(notField).slice(0,8).map(o=>({g:o.g,melds:[...o.melds],gain:o.gain,gcd:o.gcd,source:o.route?.short||'',
   stones:o.melds.some(Boolean)?c.routeStoneText(o.g,[],o.melds).replace(/^換 /,'鑲 '):''}));
 }
 // ---- 照差異升級: going from one side (from) to the other (to), slot by slot.
 // The rules (docs: bis-v2-only-plan README §3), each one a test in api/tests/bis-upgrade-plan.test.mjs:
 // 1. A slot differs when the gear or its materia differ; the two rings swapped count as the same.
 // 2./3. The GCD group: slots that must be changed together for the GCD to reach the target's. A slot is in it when
 //    changing every other differing slot but this one misses the target's GCD ("remove it and check again").
 // 4. Already at the target's GCD: the group holds only slots whose single change moves the GCD away.
 // 5. Every other slot on its own, with where to get the piece and its weekly limit.
 // 6. 可再提高: at most 3 pieces outside the target that add single-hit damage at the same GCD, from slots where the
 //    target piece is not a built-in set's piece.
 // 7. Nothing differs: {same:true}.
 // Single-hit and GCD only; nothing here is combined into a DPS figure.
 const SAVAGE_FLOOR={武器:'M8S',盾牌:'M8S',頭:'M6S',身體:'M7S',手:'M6S',腿:'M7S',腳:'M6S',耳環:'M5S',項鍊:'M5S',手鐲:'M5S',左戒:'M5S',右戒:'M5S'};
 const ARMOR_UP=k=>['武器','盾牌'].includes(k)?['M7S','疾雷強化藥']:['耳環','項鍊','手鐲','左戒','右戒'].includes(k)?['M6S','疾雷硬化藥']:['M7S','疾雷強化纖維'];
 // Where to get it, and the weekly limit that decides how fast: {how, cost, week}.
 function obtainText(c,k,g){
  const r=c.itemRoute(g);
  let week='',need='';
  // routeNeed: the type's usual saying is wrong for this source (an old crafted upgrade, a 24-man raid), so is its weekly
  // limit: no week then. raid = this tier's savage gear (itemRoute), so the floor holds in any duty the piece is worn in.
  if(c.routeNeed?.(g));
  else if(r.type==='raid')week='每週首次通關 '+SAVAGE_FLOOR[k]+' 才有資格分配；也能存斷章兌換';
  else if(r.type==='tokens')week='神典石每週最多 450';
  // 改良型綠咬鵑 (i730, the 7.0 tome gear): its materials are not this tier's 疾雷 ones, and since 7.1 they are sold for hunt
  // and 24-man alliance raid tokens as well (official patch notes 7.1; tools/bis-calc/engine.mjs isSavage), so it does not
  // need savage: 要素材強化, with the ways to get them. Words only: the route and its weekly count stay as they were.
  else if(r.type==='upgrade'&&/綠咬鵑/.test(r.cost||'')){week='強化材料：7.1 起也能用狩獵、24 人團本的代幣換，不一定要打零式';need='要素材強化';}
  else if(r.type==='upgrade'){const [floor,mat]=ARMOR_UP(k);week=mat+'：每週首次通關 '+floor+'，或用斷章換';}
  return {how:r.short||'',name:r.name||'',cost:r.cost||'',week,type:r.type,...(need?{need}:{})};
 }
 function upgradePlan(c,from,to,meal){
  const ks=c.slots;from=from||{};to=to||{};
  let tgt=to;
  if(ks.includes('左戒')&&!samePiece(from.左戒,to.左戒)&&samePiece(from.左戒,to.右戒)&&samePiece(from.右戒,to.左戒))tgt={...to,左戒:to.右戒,右戒:to.左戒};
  // 等效 slots (same stats after sync) are already done: nothing to change there.
  const diff=ks.filter(k=>!samePiece(from[k],tgt[k])&&!equivPiece(c,from[k],tgt[k]));
  if(!diff.length)return {same:true,n:ks.length};
  const m=p=>metrics(c,wearable(c,p),meal);
  const swap=list=>{const p=clonePieces(from);for(const k of list){if(tgt[k]?.gear)p[k]={gear:tgt[k].gear,choice:'',melds:[...(tgt[k].melds||[])].map(Number)};else delete p[k];}return p};
  const cur=m(from),fin=m(tgt),ready=cur.full&&fin.full;
  const one={};for(const k of diff)one[k]=m(swap([k]));
  const pct=(a,b)=>a&&b?100*(b/a-1):null;
  let group=[];
  if(ready){
   const need=diff.filter(k=>diff.length>1?m(swap(diff.filter(x=>x!==k))).gcd!==fin.gcd:one[k].gcd!==cur.gcd);
   group=fin.gcd===cur.gcd?need.filter(k=>one[k].gcd!==cur.gcd):need;
  }
  let partial=null;
  if(group.length>2){
   const g2=[];for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++)g2.push(m(swap([group[i],group[j]])).gcd);
   partial=[Math.min(...g2),Math.max(...g2)];
  }
  const row=k=>({k,from:from[k]||null,to:tgt[k]||null,gcd:one[k].gcd,gcdMoves:ready&&one[k].gcd!==cur.gcd,
   hit:ready?pct(cur.score,one[k].score):null,get:tgt[k]?.gear?obtainText(c,k,tgt[k].gear):null});
  const rows=diff.filter(k=>!group.includes(k)).map(row).sort((a,b)=>(b.hit??-1e9)-(a.hit??-1e9)||ks.indexOf(a.k)-ks.indexOf(b.k));
  return {same:false,ready,n:ks.length,diff:diff.length,cur:{gcd:cur.gcd,score:cur.score},fin:{gcd:fin.gcd,score:fin.score},hit:ready?pct(cur.score,fin.score):null,
   group:group.length?{keep:fin.gcd===cur.gcd,gcd:fin.gcd,rows:group.map(row),partial}:null,rows};
 }
 // ---- 下一步 (nearBis): from the left set (what you wear) toward the right one (the target), using only pieces you can
 // get now. Plan and evidence: side-session notes oneclick-near-bis-20261221. Rules, each one checked in
 // api/tests/bis-near-bis.test.mjs:
 // R1 a slot the same as the target's or 等效 (same synced stats; rings crossed count as the same) is not touched;
 // R2 pieces come only from NEAR_SRC[mode] ('today': crafted / market board; 'weeks': also tomestones, poetics, dungeons,
 //    extremes). Never savage drops, savage-material upgrades (改良型), relic quests, old raids or ultimates;
 // R3 the whole set is searched at once (bis-core route) at the target's GCD; when that GCD cannot be reached with these
 //    pieces, the nearest one that can, said so (near);
 // R4 every step is needed (putting it back loses single hit or moves the GCD);
 // R5/R6 a plan only when it adds at least NEAR_MIN of single hit; otherwise state 'best' (nothing to do today);
 // R7 run again on the result: nothing left. The search can land short of its best when it falls back to the nearest
 //    GCD, so then it runs again on its own result (at most NEAR_ROUNDS) and the steps are the merged change.
 // Percentages: single hit against the target's (the page's 單擊傷害 figure, same meal).
 const NEAR_SRC={today:{market:1},weeks:{market:1,tokens:1,poetics:1,dungeon:1,extreme:1}};
 const NEAR_POOL=8,NEAR_ROUNDS=3,NEAR_MIN=.0005,TOME_WEEK=450;
 // Candidate pieces per slot for duties without an item-level cap (the route search sees only these there; without
 // them it can only re-meld): the NEAR_POOL highest item levels from the allowed sources.
 function nearPool(c,now){
  const pool={};
  for(const k of c.slots){
   const kind=core.gearKind(k);
   pool[k]=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(c.job)&&!g.custom&&!g.simulated&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&now[c.itemRoute(g).type])
    .sort((x,y)=>y.il-x.il||x.id-y.id).slice(0,NEAR_POOL).map(g=>({g}));
  }
  return pool;
 }
 // Relic points moved between two allocations of one relic: [{k,d}] for each sub stat that changes, then its text.
 function relicMoves(c,from,to){
  const list=['c','h','t','s','n','p','d','w'].map(k=>({k,d:(to.v?.[k]||0)-(from.v?.[k]||0)})).filter(x=>x.d);
  return {list,text:list.map(x=>(statName(c,x.k)||c.labels?.[x.k]||x.k)+' '+(x.d>0?'+':'−')+Math.abs(x.d)).join('／')};
 }
 // sameOnly: just the quick answer (state 'same', 'ahead' or null), for the page to say it at once without the worker.
 function nearBis(duty,job,meal,cur,tgt,{mode='today',lock=true,rounds=NEAR_ROUNDS,sameOnly=false}={}){
  const c=ctx(duty,job,meal),now=NEAR_SRC[mode];
  if(!now||!full(c,cur)||!full(c,tgt)||Object.keys(unwearable(c,cur)).length||Object.keys(unwearable(c,tgt)).length)return {state:'incomplete',mode};
  let t=tgt;
  if(c.slots.includes('左戒')&&!samePiece(cur.左戒,tgt.左戒)&&samePiece(cur.左戒,tgt.右戒)&&samePiece(cur.右戒,tgt.左戒))t={...tgt,左戒:tgt.右戒,右戒:tgt.左戒};
  const mt=p=>c.setMetrics(c.gearTotals(p).after,{meal});
  const a=mt(cur),b=mt(t),pct=m=>b.score?100*m.score/b.score:null;
  const locked=lock?c.slots.filter(k=>samePiece(cur[k],t[k])||equivPiece(c,cur[k],t[k])):[];
  // 剩下差在這幾格: only slots where the target's piece is out of reach now (today: not crafted or bought; with tomestones:
  // not from those sources either; what is in reach the search already weighed) and really better: put alone into the
  // set, it raises the single hit by more than NEAR_MIN. Not every slot that differs (a piece better than the target's,
  // a relic with other points, a crafted piece the plan passed over).
  // The same relic with other points is not a piece to wait for: re-placing the points is a step (調光武配點), or nothing.
  const sameRelic=(x,y)=>!!(x?.gear&&y?.gear&&x.gear.id===y.gear.id&&c.relicRules(x.gear));
  const leftOf=p=>{const e=mt(p);return c.slots.filter(k=>!samePiece(p[k],t[k])&&!equivPiece(c,p[k],t[k])&&!sameRelic(p[k],t[k])&&!now[c.itemRoute(t[k].gear).type]&&
   mt({...p,[k]:t[k]}).score>e.score*(1+NEAR_MIN)).map(k=>({k,gear:t[k].gear,melds:[...(t[k].melds||[])],get:obtainText(c,k,t[k].gear)}))};
  const base={mode,now:pct(a),gcd:{now:a.gcd,target:b.gcd},locked};
  if(locked.length===c.slots.length)return {...base,state:'same',after:pct(a),left:[]};
  // Already at or above the target's single hit (another GCD, synced gear): nothing to close, nothing to list.
  if(a.score>=b.score)return {...base,state:'ahead',after:pct(a),left:[]};
  if(sameOnly)return null;
  const rc=core.context({duty,job,meal,pool:nearPool(c,now)});
  const keep=p=>{const q=clonePieces(p);for(const k of locked)q[k]={...q[k],choice:'keep'};return q};
  const ok=o=>o.kind!=='swap'||!!now[rc.itemRoute(o.gear).type];
  // route() takes the GCD as a number, as the 配裝健檢 page gives it (optimizeRelic formats it: text failed there when a
  // relic could not reach the GCD).
  const search=(p,gcd)=>rc.route({pieces:p,target:Number(gcd),levelOk:l=>l<4,optionFilter:ok,nearest:false});
  const one=p=>{
   let r=search(p,b.gcd.toFixed(2)),near=false;
   if(!r?.reached&&Number.isFinite(r?.slowest)){
    const edge=b.gcd>r.slowest?r.slowest:b.gcd<r.fastest?r.fastest:null;
    if(edge!=null){r=search(p,edge.toFixed(2));near=true}
   }
   return r?.reached?{r,near}:null;
  };
  let p=keep(cur),near=false;
  for(let i=0;i<rounds;i++){
   const x=one(p);if(!x)break;
   if(x.near)near=true;
   if(!x.r.steps.length)break;
   p=keep(x.r.pieces);
   // Another round only where one can land short of its best (tests: R7): a plan at the nearest GCD, and a set with a
   // relic (its points are placed on a coarse grid for the other slots as they were). Elsewhere one round is the answer,
   // and another costs as much as the first (seconds for an all-crafted set).
   if(!x.near&&!c.slots.some(k=>rc.relicRules(p[k]?.gear)))break;
  }
  const out={};for(const k of c.slots)out[k]={gear:p[k].gear,choice:'',melds:[...(p[k].melds||[])].map(Number)};
  const e=mt(out),changed=c.slots.filter(k=>!samePiece(out[k],cur[k]));
  if(!changed.length||!(e.score>a.score*(1+NEAR_MIN)))return {...base,state:'best',after:pct(a),near,left:leftOf(cur)};
  const steps=changed.map(k=>{
   const swap=out[k].gear.id!==cur[k].gear.id,back=mt({...out,[k]:cur[k]}),g=out[k].gear;
   // 調光武配點: the same relic with its points moved; what moves, as 暴擊 +6／堅韌 −14 (the stats before materia).
   const moved=!swap&&sameRelic(cur[k],out[k])?relicMoves(c,cur[k].gear,g):null,relic=moved?.list.length?moved:null;
   return {k,swap,gear:g,melds:out[k].melds,from:cur[k],relic,
    stones:rc.routeStoneText(g,swap?[]:(cur[k].melds||[]).map(Number),out[k].melds),
    get:swap?obtainText(c,k,g):null,
    // What this step alone is worth: the plan against the plan with this slot put back (not additive).
    alone:back.score?100*(e.score/back.score-1):0,gcdBack:back.gcd};
  });
  const tomes=steps.filter(s=>s.get?.type==='tokens').reduce((n,s)=>n+(+(String(s.get.cost||'').match(/^\d+/)||[0])[0]),0);
  return {...base,state:'plan',after:pct(e),gcd:{...base.gcd,after:e.gcd},near,steps:steps.sort((x,y)=>y.alone-x.alone||c.slots.indexOf(x.k)-c.slots.indexOf(y.k)),
   left:e.score>=b.score?[]:leftOf(out),pieces:out,tomes,weeks:tomes?Math.ceil(tomes/TOME_WEEK):0};
 }
 // 可再提高 for the target set: same GCD, more single-hit damage, one piece at a time; at most 3, best first.
 // Slot:gear ids worn by any built-in set of this duty and job (推薦配裝). A built-in set's own piece is never offered
 // an "even better" single swap as if the set were wrong (moreGains skips it; the picker says where the two differ).
 const presetMemo=new Map();
 function presetPieces(c){
  const key=c.duty+'|'+c.job;if(presetMemo.has(key))return presetMemo.get(key);
  const bis=new Set();
  (core.presetsFor(c.duty)[c.job]||[]).forEach((p,i)=>{const d=core.context({duty:c.duty,job:c.job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false});
   for(const k of c.slots)if(d?.pieces?.[k]?.gear)bis.add(k+':'+d.pieces[k].gear.id);});
  presetMemo.set(key,bis);return bis;
 }
 const presetPiece=(c,k,id)=>id!=null&&presetPieces(c).has(k+':'+id);
 function moreGains(c,to,meal,limit=3){
  if(!full(c,to))return [];
  const out=[];
  for(const k of c.slots){
   if(presetPiece(c,k,to[k].gear.id))continue;
   const best=(picks(c.duty,c.job,meal,to,k)||[])[0];
   if(best&&best.gain>=0.01)out.push({k,...best,get:obtainText(c,k,best.g)});
  }
  return out.sort((a,b)=>b.gain-a.gain).slice(0,limit);
 }
 const hitText=x=>'單擊傷害 '+(x>=0?'+':'−')+Math.abs(x).toFixed(2)+'%';
 const gainText=o=>'單擊 +'+o.gain.toFixed(2)+'%';
 // Text of the rate, single-hit and speed numbers: the same strings as v1 (bis-check.html), built from the same
 // bis-core formatters. sign: 1 better / -1 worse / 0 same; text: the number without its sign (the page adds ▲▼ words).
 // Rates: statRateText / statRateDelta (ratePct, one decimal, tenths of a percent). Single hit and speed: routePct with
 // routeSigned (two decimals), as v1's route lines (單擊傷害 +x.xx%・出手速度 +x.xx%).
 const rateText=(c,k,panel)=>c.statRateText(k,panel);
 function rateDiff(c,k,a,b){
  const r=p=>c.subStatRates({[k]:p}),one=n=>({sign:n>0?1:n<0?-1:0,text:core.ratePct(Math.abs(n))});
  if(k==='c'){const x=r(a),y=r(b),p=one(x.crit-y.crit),q=one(x.critDamage-y.critDamage);return {sign:p.sign,text:p.text+'｜'+q.text,parts:[p,q]}}
  const x=one(r(a).dh-r(b).dh);return {...x,parts:[x]};
 }
 function pctDiff(x){const t=core.routeSigned(x);return {sign:core.pctSign(x),text:t.slice(1),signed:t}}
 const hitDiff=(a,b)=>pctDiff(core.routePct(a.score,b.score));     // a's single hit against b's
 const speedDiff=(a,b)=>pctDiff(core.routePct(b.gcd,a.gcd));       // a's actions per second against b's
 const shareText=(a,b)=>(a.score/b.score*100).toFixed(2)+'%';
 const altTip=()=>({h:'更好拿的平替',lines:[{t:'比這件好拿，換上後進本 GCD 不變'},{dir:'down',t:'單擊最多少',v:(core.ALT_MAX_LOSS*100).toFixed(1)+'%'}]});
 // Where a built-in set comes from ({k:'ext', host, title, url}): the original table's site and set name, the same on every
 // page (BisUI.srcTag). A few 絕亞 sets have no address in the data; their tables are XivGear's (as 配裝來源 lists them).
 const SRC_HOSTS=[[/fuucdayo\.com/,'ふうcだよ'],[/etro\.gg/,'The Balance／Etro'],[/xivgear\.app|xiv-gear-planner/,'XivGear'],[/cycleapple\.github\.io/,'喵叔孤風行／繁中高難攻略']];
 const TEA_TABLES={PLD:['https://xivgear.app/bis/pld/ultimate/tea','PLD 80 TEA BiS (7.4)'],WAR:['https://xivgear.app/bis/war/ultimate/tea','WAR TEA'],DNC:['https://xivgear.app/bis/dnc/ultimate/tea','DNC TEA 7.55']};
 function presetSrc(d,j,i){
  const p=core.presetsFor(d)[j]?.[i];if(!p)return null;
  // 不用刷光武・市場武器: the original table's set with a market weapon; its source is that table's, said changed here.
  if(p.marketRoute){const b=presetSrc(d,j,p.marketRoute.baseline);return b&&{...b,alt:'武器改成市場 HQ（本站改）'}}
  const t=d==='tea'?TEA_TABLES[j]:null,url=p.sourceURL||t?.[0]||'';
  const host=(SRC_HOSTS.find(([re])=>re.test(url))||[])[1]||'原表';
  return {k:'ext',host,title:p.sourceSet||(t?t[1]:p.name),url};
 }
 // A built-in set's name with the GCD the page works out in place of the one the original table wrote (the table's
 // number can differ: it ate a 日服 7.4 meal 繁中服 7.3 does not have, or a piece was swapped for a 繁中服 one that is
 // slower once synced). Returns {name, orig, why}: orig is the table's number when it differs, why what makes it differ,
 // each reason checked by working the set out again (nothing written by hand). gcd: the page's number, cur: its meal.
 const GCD_IN_NAME=/(GCD\s*)?([12]\.\d{2})/;
 function gcdLabel(d,j,i,gcd,cur){
  const p=core.presetsFor(d)[j]?.[i],m=GCD_IN_NAME.exec(p?.name||'');
  if(!p||!m||!gcd)return {name:p?.name||'',orig:null,why:''};
  const shown=gcd.toFixed(2),orig=m[2];if(shown===orig)return {name:p.name,orig:null,why:''};
  const name=p.name.slice(0,m.index)+(m[1]||'')+shown+p.name.slice(m.index+m[0].length);
  const c=core.context({duty:d,job:j,reference:{kind:'preset',index:i}}),pieces=c.referenceGearDraft({allowExample:true})?.pieces||{};
  const after=c.gearTotals(wearable(c,pieces)).after,at=ml=>c.setMetrics(after,{meal:ml}).gcd.toFixed(2);
  const sm=c.presetSourceMeal(i,d,j),src=sm?.meal||null,why=[];
  if(at(src)!==orig){
   const later=sm?.later&&{...src,name:sm.later.name,stats:sm.later.stats};
   if(later)why.push('原表吃日服 7.4 食物 '+sm.later.name+'（繁中服還沒有）');
   if(p.adapted?.length&&!(later&&at(later)===orig))why.push(p.adapted.join('、')+'換成繁中服 '+core.TC_PATCH+' 的替代裝備');
  }
  if(String(cur?.id??'')!==String(src?.id??'')&&at(src)!==shown)why.push(cur?'這裡選的食物和原表不同':'這裡沒有套用食物');
  return {name,orig,why:why.join('；')};
 }
 // What 開荒 is, in words (站主 2026-12-20, savage and ultimate alike): what can be had without clearing any savage —
 // tomestone gear, crafted or bought, older gear; in an ultimate (a duty with sync) not its own clear reward either.
 // guides.html#bis-calc says the same (api/tests/bis-own.test.mjs holds the two together).
 // The three kinds of 本站建議配裝, one line each (站主 2026-12-23): the one wording for 配裝比較, 配裝來源 and
 // guides.html#bis-calc (api/tests/bis-own.test.mjs holds them together). meal: the meal the sets were worked out with.
 function ownWords(d,meal){
  const ult=core.duties[d]?.[2]!=null;
  return {g:{name:'畢業',line:'同 GCD 單擊最高；不用獨立地圖裝，光武照用'},
   b:{name:'平衡',line:'跟畢業差 0.5% 內，最好拿的組合'},
   p:{name:'開荒',line:'沒打零式也能湊齊'+(ult?'，絕本另外不用這個副本的通關獎勵':'')},
   food:meal?.name?'含'+meal.name+'算':''};
 }
 function progWords(d){
  const ult=core.duties[d]?.[2]!=null;
  return {line:ownWords(d).p.line,note:'開荒只用沒打零式也能湊齊'+(ult?'、不是這個副本獎勵':'')+'的裝備',later:ult?'有些要打零式或通關這個副本才拿得到':'有些要打零式才拿得到'};
 }
 // 不刷光武 of a 本站建議 tier (pack <v>n = {p, l, c}, tools/bis-own-pack.mjs) for the kind the set is shown as: 開荒 reads
 // pn, then gn when 開荒 is 畢業's own set (p 'g'); 畢業 gn; 平衡 bn. pn may differ from gn: 開荒's stand-in needs no clear
 // of this duty (dsr DRG／RPR 2.50, uwu MNK 1.93). One rule for 配裝來源 and 換裝建議.
 const noRelicPack=(t,kind)=>(kind==='p'?t?.pn||(t?.p==='g'?t?.gn:null):t?.[kind+'n'])||null;
 const lossText=o=>o.loss<.005?'單擊近乎相同':'單擊 −'+o.loss.toFixed(2)+'%';
 return {VERSION,mineRaw,mineSetRaw,mineGet,mineSave,mineWhen,presetSrc,presetMeal,presetMealPick,gcdLabel,ownWords,progWords,noRelicPack,equivPiece,codeNameMsg,upgradePlan,nearBis,NEAR_SRC,TOME_WEEK,moreGains,presetPiece,obtainText,hitText,unwearable,wearable,mineKey,readMine,writeMine,pieceSig,describeChange,SAVED_KEY,SAVED_MAX,savedList,savedFor,freeName,addSaved,alternatives,picks,gainText,rateText,rateDiff,pctDiff,hitDiff,speedDiff,shareText,altTip,lossText,tierTip,mealOptions,mealFor,foodStats,foodName,shareLink,compareLink,iconSrc,ctx,statKeys,statName,full,meldParts,composition,metrics,tierText,clonePieces,cloneSide,copyPiece,samePiece,toBuild,readCode,meldData};
}
// 下一步 in a worker (bis-compare.js page part, nearWorker): build rows in, plain data out (gear as {id,n,slot}: slot for the
// icon's fallback character, the card's icons need nothing else; the plan as
// build rows the page reads back with hydrateBuild).
function runNear(core,M,m){
 const meal=m.foodOn?M.mealFor(m.duty,m.job,m.mealPick):null,c=M.ctx(m.duty,m.job,meal);
 const cur=c.hydrateBuild(m.cur)?.pieces,tgt=c.hydrateBuild(m.tgt)?.pieces;
 if(!cur||!tgt)return {state:'incomplete',mode:m.mode};
 const r=M.nearBis(m.duty,m.job,meal,cur,tgt,{mode:m.mode});
 const g=x=>x?{id:x.id,n:x.n,slot:x.slot}:null;
 const out={...r,steps:r.steps?.map(s=>({...s,gear:g(s.gear),from:undefined})),left:r.left?.map(x=>({...x,gear:g(x.gear)}))};
 if(r.pieces){out.p=M.toBuild(c,r.pieces,'下一步').p;delete out.pieces}
 return JSON.parse(JSON.stringify(out));
}
root.BisCompareModel={VERSION,create:createModel,runNear};

// ---------------------------------------------------------------- page
const doc=root.document;
if(!doc||!doc.getElementById('bisCompare'))return;
// Data: the shared file bis-data-load.js read (window.RNBisData), else a <script type="application/json"> block of that id.
const block=id=>root.RNBisData&&id in root.RNBisData?root.RNBisData[id]:JSON.parse(doc.getElementById(id)?.textContent||'null');
const data={catalog:block('catalog'),dutyConfig:block('dutyConfig'),meldData:block('meldData'),stones:block('stones'),teaPresets:block('teaPresets'),
 extraDutyPresets:block('extraDutyPresets'),marketAlternatives:block('rnMarketAlternatives'),recipeResults:block('rnRecipeResults'),foods:block('rnFoods')||{foods:{},later:{},presets:{}}};
const core=root.BisCore.create(data),M=createModel(core,data),iconIds=block('rnIconIds')||{};
// 中重量級零式各 GCD 的開荒套（assemble.py cruiser_prog_catalog，v1 的「開荒」視圖同一份）：在目標選單裡，排在推薦配裝後面。
const PROG=block('rnCruiserProg')||{};
const progCache=new Map();
function progRows(){
 if(duty!=='cruiser')return [];
 const key=job+'|'+(meal()?.id||'none');if(progCache.has(key))return progCache.get(key);
 const c=ctx(),rows=(PROG[job]||[]).flatMap((r,i)=>{
  const d=c.hydrateBuild({v:1,d:'cruiser',j:job,n:'開荒',g:'author',c:'',p:r.pieces});if(!d)return [];
  const m=M.metrics(c,M.wearable(c,d.pieces),meal());
  return [{i,pieces:d.pieces,m,name:'開荒・GCD '+(m.gcd?m.gcd.toFixed(2):r.speed),tome:r.tome||[]}];
 }).sort((a,b)=>(a.m.gcd||0)-(b.m.gcd||0));
 // Two sets at one GCD differ in which pieces are bought with tomestones: that goes into the name, so they can be told apart.
 for(const r of rows)if(r.tome.length&&rows.some(x=>x!==r&&x.m.gcd===r.m.gcd)){r.name+='・神典石換'+r.tome.join('、');r.named=true}
 progCache.set(key,rows);return rows;
}
const $=id=>doc.getElementById(id);
const UI=root.BisUI;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const store={get(k){try{return JSON.parse(localStorage.getItem('rn.biscmp.'+k)||'null')}catch{return null}},set(k,v){try{localStorage.setItem('rn.biscmp.'+k,JSON.stringify(v));return true}catch{return false}}};
// The job menu follows the game's order (tanks, healers, melee, ranged, casters), as bis-check.html's menu does;
// a job the data has but this list lacks goes last rather than missing.
const JOB_ORDER=['PLD','WAR','DRK','GNB','WHM','SCH','AST','SGE','MNK','DRG','NIN','SAM','RPR','VPR','BRD','MCH','DNC','BLM','SMN','RDM','PCT'];
const jobRank=j=>{const i=JOB_ORDER.indexOf(j);return i<0?JOB_ORDER.length:i};
const JOBS=Object.keys(core.profiles).sort((a,b)=>jobRank(a)-jobRank(b)),DUTY_KEYS=Object.keys(core.duties);
const last=store.get('last')||{};
// ?duty=&job= (the 試用 link on bis-check.html carries the duty and job open there) wins over the last one used here.
const askQ=new URLSearchParams(root.location?.search||''),askD=askQ.get('duty'),askJ=askQ.get('job');
let duty=DUTY_KEYS.includes(askD)?askD:DUTY_KEYS.includes(last.d)?last.d:'cruiser',job=JOBS.includes(askJ)?askJ:JOBS.includes(last.j)?last.j:'PLD';
// Food: mealPick = '' (this duty's default) or a food id; foodOn = whether it counts. An old stored 'none' (不吃 used to be a
// menu item) reads as the default meal with the switch off, so turning it back on gives the default meal.
const readMeal=(d,j)=>{const v=store.get('meal.'+d+'.'+j)||'',off=store.get('foodOff.'+d+'.'+j);return {pick:v==='none'?'':String(v),on:v==='none'?false:off!==true}};
let {pick:mealPick,on:foodOn}=readMeal(duty,job);
// mealNote {set, was, quick}: choosing a BiS 推薦配裝 set put its meal on (the food menu says so, with 改回); quick: 換裝建議's
// hand-over did (its food, so both pages read the same %). pendingMeal: the food before that, kept on the 復原 entry.
let mealNote=null,pendingMeal=null,pendingMine=null,pendingPark=null;  // pendingPark: {k, x} a set taken off the kept-aside list (上一步 puts it back)  // pendingMine: {j, raw} the 我的裝備 save before this step (上一步 puts it back)
let shownSel=null;  // the slot whose sheet was last drawn on a phone (scroll its row into sight only when it changes)
// only: 只看差異. Off whenever a set or a duty/job comes in (站主: all slots by default, or it looks like gear is missing);
// never stored, so a reload starts with every slot shown.
let S={L:null,R:null},hist=[],sel=null,only=false,side=0,extOn=false,OPEN=null,menu=null;
let setMenu=null;     // 'L' | 'R': the 這套 ▾ menu (actions on the set on that side) is open
let cleared=null;     // {sd, side, name}: the set 清空這一邊 just took off that side, for 復原 right there
let picker=null;      // {sd:'L'|'R', k, q}: gear list open for one slot of one side
let paste=null;       // {sd, msg, raw, build, other}
let presetMenu=null;  // 'L' | 'R'
let savedMenu=null;   // 'L' | 'R': the 我的配裝 list open for one side
let supply=null;      // {sd, off:Set('slot|socket')}: 魔晶石備料 open for one side; off = sockets not ticked
const ls={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}};
// 我的配裝 (bis-builds.js): one list for the BiS pages and its unsaved edits (暫存). The old 我的裝備 (one per duty and job)
// is moved into it once, here or on another BiS page, before anything else reads it.
const B=root.BisBuilds?root.BisBuilds.create({core,model:M}):null;
try{B?.migrate()}catch{}
let shelf=null;
// 我的配裝 跟著帳號同步（bis-sync.js）: the same list; the drawer gets a status at the top, a mark on sets that are not in the
// account, 也存到這個帳號 and 複製短連結 (signed in). A sync round follows every change of the list (relink).
const SY=B&&root.BisSync?root.BisSync.create({builds:B,core,...root.BisSync.page(),onChange:changed=>{
 if(changed){relink();draw()}
 const f=doc.activeElement;if(shelf?.isOpen()&&!(shelf.el.contains(f)&&f.matches('input,textarea')))shelf.redraw();else shelf?.refreshTab()}}):null;
B?.watch(()=>{if(!SY?.busy())SY?.schedule()});   // a change made here (not the sync's own) starts a round
let shotToShelf=null;  // {sd}: the drawer's 截圖匯入 started the screenshot reader for that side; keep what it reads   // the 我的配裝 drawer (rn-shelf.js), made at the end
const newId=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
let goal={t:'',msg:'',busy:false,closest:null},status='',refocus=null;
const isMobile=()=>doc.body.classList.contains('mobile');
// The desktop rows (#desk) and the phone panes and sheet (#p0, #p1, #sheet) are both drawn; one of them is hidden.
// Ids drawn inside the phone layout get the suffix 'M' (idSfx while drawMobile runs) so no id is on the page twice,
// and code that reads a field takes the one next to the button pressed, or liveId() = the copy that is on screen.
let idSfx='';
const liveId=base=>base+(isMobile()?'M':'');
// Focus without letting the phone's pinned summary (.mtop) cover it: scroll just enough to show it below the pin.
function focusVisible(el){if(!el)return;el.focus({preventScroll:true});const r=el.getBoundingClientRect(),pin=isMobile()?doc.querySelector('.mtop'):null;if(pin?.contains(el))return;
 const top=(pin?pin.getBoundingClientRect().bottom:0)+8,bottom=root.innerHeight-8;
 if(r.top<top)root.scrollBy(0,r.top-top);else if(r.bottom>bottom)root.scrollBy(0,r.bottom-bottom);}
const onScreen=sel=>[...doc.querySelectorAll(sel)].find(e=>e.getClientRects().length)||null;
const mq=root.matchMedia?root.matchMedia('(max-width: 720px)'):null;
const setMobile=()=>{doc.body.classList.toggle('mobile',!!mq?.matches)};
const SIDE_NAME={L:'左',R:'右'},other=sd=>sd==='L'?'R':'L';

function meal(){return foodOn?M.mealFor(duty,job,mealPick):null}
let C=null;const ctx=()=>C||(C=M.ctx(duty,job,meal()));

// ---- saving: one entry per duty + job, both sides, as build codes v:1
// 已改 N 件 is how many slots differ from the set as it came in (base), not how many changes were made: changing a piece
// and putting it back is 0 again. base is taken when a side starts or is saved (base:null); a hand-picked set has none.
function settle(){
 const ks=ctx().slots;
 for(const sd of ['L','R']){const s=S[sd];if(!s)continue;if(!s.base)s.base=M.clonePieces(s.pieces);
  s.edited=s.kind==='manual'?0:ks.filter(k=>!M.samePiece(s.base[k],s.pieces[k])).length;}
}
// One side as kept (localStorage for the two sides, sessionStorage for the 上一步 steps) and back.
function sideOut(c,s){return s?{name:s.name,kind:s.kind,src:s.src,savedId:s.savedId,linked:s.linked||0,edited:s.edited||0,steps:s.steps||null,own:s.own||null,from:s.from||null,mine:s.mine||0,auto:s.auto||0,build:M.toBuild(c,s.pieces,s.name),base:s.base?M.toBuild(c,s.base,s.name):null}:null}
function sideIn(c,x){
 if(!x?.build)return null;
 // An empty manual set has no pieces; hydrateBuild needs at least one, so keep it as an empty set.
 const d=x.build.p?.length?c.hydrateBuild(x.build):{pieces:{}};if(!d)return null;
 const b=x.base?.p?.length?c.hydrateBuild(x.base):x.base?{pieces:{}}:null;
 return {name:x.name||x.build.n,kind:x.kind||'manual',src:x.src||'',savedId:x.savedId,linked:x.linked||0,edited:x.edited||0,steps:Array.isArray(x.steps)?x.steps:undefined,own:typeof x.own==='string'?x.own:undefined,from:okFrom(x.from),mine:x.mine?1:0,auto:x.auto?1:0,pieces:d.pieces,base:b?b.pieces:null};
}
// 上一步 (第 12 批): the last steps of this duty + job survive a reload in the same tab (sessionStorage: this tab only, gone
// when it closes, like the undo of any page); 10 steps at most there, 50 while the page is open.
const HIST_KEEP=10,histKey=()=>'rn.biscmp.hist.'+duty+'.'+job;
function saveHist(){try{const c=ctx();sessionStorage.setItem(histKey(),JSON.stringify(hist.slice(-HIST_KEEP).map(h=>({L:sideOut(c,h.L),R:sideOut(c,h.R),msg:h.msg,meal:h.meal||null,mine:h.mine||null,park:h.park||null}))))}catch{}}
function loadHist(){try{const c=ctx(),a=JSON.parse(sessionStorage.getItem(histKey())||'[]');hist=Array.isArray(a)?a.map(h=>({L:sideIn(c,h.L),R:sideIn(c,h.R),msg:String(h.msg||''),...(h.meal?{meal:h.meal}:{}),...(h.mine?{mine:h.mine}:{}),...(h.park?{park:h.park}:{})})):[]}catch{hist=[]}}
function persist(){
 const c=ctx(),out={};settle();
 for(const sd of ['L','R'])out[sd]=sideOut(c,S[sd]);
 saveHist();
 store.set('sets.'+duty+'.'+job,out);store.set('last',{d:duty,j:job});store.set('meal.'+duty+'.'+job,mealPick);store.set('foodOff.'+duty+'.'+job,!foodOn);
 syncDrafts();
}
// Where a side's set comes from (BisUI.srcTag): {k:'rn', tv} worked out by this site, {k:'ext', host, title, url, alt?} an
// original table elsewhere. Kept with the side, and with the set when it is saved to 我的配裝 (always keep the source tag).
function okFrom(v){
 if(!v||typeof v!=='object')return undefined;
 const t=x=>typeof x==='string'?x.slice(0,120):undefined;
 if(v.k==='rn')return {k:'rn',tv:t(v.tv)||core.TC_PATCH};
 if(v.k==='ext'){const u=t(v.url)||'';return {k:'ext',host:t(v.host)||'',title:t(v.title)||'',url:/^https:\/\//.test(u)?u:'',...(v.alt?{alt:t(v.alt)}:{})}}
 return undefined;
}
const fromTag=s=>{const f=s?.from||(s?.kind==='saved'?okFrom(B?.entry(s.savedId)?.src):null);return f?UI.srcTag(f)+' ':''};
const mineCut=()=>store.set('minecut.'+duty+'.'+job,Date.now());
function restore({park=false}={}){
 only=false;
 const c=ctx(),got=store.get('sets.'+duty+'.'+job)||{};
 for(const sd of ['L','R']){
  S[sd]=sideIn(c,got[sd]);
 }
 for(const sd of ['L','R'])if(S[sd])S[sd]=linkSaved(S[sd]);
 // 我的裝備 read again since (a new screenshot on either page, or deleted there): the left side follows the save.
 // An empty left side takes it too when the screenshot was read after the left side was left empty here (minecut: when;
 // 我該換什麼 read one after this page was left).
 {const m=mineSide(),c=ctx();
  if(S.L?.mine){if(!m)S.L=null;else if(M.pieceSig(c,m.pieces)!==M.pieceSig(c,S.L.base||S.L.pieces))S.L=m;else S.L.src=m.src}
  else if(!S.L&&m&&(M.mineGet(c,job)?.at||0)>(store.get('minecut.'+duty+'.'+job)||0)&&store.get('sets.'+duty+'.'+job)!=null)S.L=m;}
 if(park)parkOld();
 loadHist();
}
// A side from 我的配裝 (or the old 目前身上裝備, now a set of its own): what was saved is its base, and its unsaved
// edit, kept for every BiS page, is what it shows. A set deleted meanwhile stays on the side as it is, no longer linked.
function linkSaved(s){
 const c=ctx();
 if(s.kind==='mine'){const m=B?.migrated()?.from?.[M.mineKey(duty,job)],e=m&&B.entry(m.id);s=e?{...s,kind:'saved',savedId:e.id,name:e.build.n}:{...s,kind:'manual',src:'手動選裝'}}
 if(s.kind!=='saved')return s;
 const e=B?.entry(s.savedId);
 if(!e)return {...s,kind:'code',src:'這套已從「我的配裝」刪掉',deletedId:s.savedId,savedId:undefined};
 const base=e.build.p?.length?c.hydrateBuild(e.build):{pieces:{}},d=B.draft(e.id),dr=d?.build?.p?.length?c.hydrateBuild(d.build):null;
 if(!base)return s;
 // A side stored before 暫存 existed (no linked mark) keeps the edits it had; they become its 暫存 at the next save.
 return {...s,linked:1,name:e.build.n,src:savedSrc(e),base:M.clonePieces(base.pieces),pieces:dr?dr.pieces:!s.linked?s.pieces:M.clonePieces(base.pieces)};
}
// The drawer (or another tab) saved, dropped or deleted something: the sides follow, and that is stored.
function relink(){for(const sd of ['L','R'])if(S[sd])S[sd]=linkSaved({...S[sd],linked:1});persist()}
const savedSrc=e=>'我的配裝'+(B?.srcLabel(e)?'・'+B.srcLabel(e):'')+(e.src?.edited?'・匯入後改過':'');
const changedSlots=s=>ctx().slots.filter(k=>!M.samePiece(s.base?.[k],s.pieces?.[k]));
// Edits of a 我的配裝 side are kept as its 暫存 (rn.bischeck.drafts.v1) at once; none left: the 暫存 goes.
function syncDrafts(){
 if(!B)return;const c=ctx();
 for(const sd of ['L','R']){const s=S[sd];if(s?.kind!=='saved'||!s.savedId||!B.entry(s.savedId))continue;
  const d=B.draft(s.savedId);
  if(s.edited){const build=M.toBuild(c,s.pieces,s.name);if(!d||core.buildCode(d.build)!==core.buildCode(build))B.putDraft(s.savedId,{build,changed:changedSlots(s)})}
  else if(d)B.dropDraft(s.savedId);
 }
 shelf?.refreshTab();
}
let photoLabel='';  // set by bis-compare-photo.js through BisCompareHost.enablePhoto(): adds that source to both sides
function photoEvent(type,detail){$('photoMount')?.dispatchEvent(new CustomEvent(type,{bubbles:true,detail}))}
function switchContext(d,j){
 persist();duty=d;job=j;ownFetch();({pick:mealPick,on:foodOn}=readMeal(d,j));C=null;hist=[];mealNote=null;sel=null;OPEN=null;picker=null;paste=null;presetMenu=null;savedMenu=null;supply=null;goal={t:'',msg:'',busy:false,closest:null};status='';genRun++;
 naming=null;conflict=null;shotToShelf=null;restore({park:true});firstLook();store.set('last',{d,j});shelf?.refreshTab();legacyHref?.();
 photoEvent('bis-compare:context',{duty:d,job:j});
}
// First look at a duty + job on this device (nothing kept for it yet; 第 12 批 乙, 使用者: 第一次切到比較就有兩邊的裝備，
// 不是只選了一種參考目標嗎): the left side is 我的裝備 only — the stored screenshot set of this job, or empty (leading with
// 放我的裝備截圖) — never a set from 我的配裝 put there unasked; the right side is the first BiS set, said to be one put
// there for you (auto: 先幫你放的目標，可以換).
function firstLook({target=true}={}){
 if(store.get('sets.'+duty+'.'+job)!=null||S.L||S.R)return;
 const m=mineSide();if(m)S.L=m;else mineCut();
 const r=target&&firstTarget();if(r)S.R={...r,auto:1};
 hist=[];status='';if(S.L||S.R)persist();
}
// 我的裝備 as a side: the stored screenshot set of this job (M.mineGet), named so, with the day it was read.
function mineOf(pieces,at){return {name:'我的裝備',kind:'photo',src:M.mineWhen(at)+'・已自動存在這台裝置',mine:1,edited:0,pieces}}
function mineSide(){const m=M.mineGet(ctx(),job);return m?mineOf(m.pieces,m.at):null}
// A new visit (this tab has not opened this duty + job yet): the left side kept from last time is 我的裝備 again; a left
// side that was something else is not lost but kept aside (parked, in localStorage) with 上次留下的：… 繼續用. Refreshing,
// the same visit, 我該換什麼's hand-over, links and the team page go on as before (they set their own sides after this).
let parkedFor=null;  // the left side put in place of the parked one (the line shows only while it is still there)
const seenKey=()=>'rn.biscmp.seen.'+duty+'.'+job;
// Kept aside: a list (rn.biscmp.parked.<duty>.<job>; one object before), so a second set kept aside never covers the first
// (arch launch12). Each stays until 繼續用 or 不用了; the line offers the latest. The team page (編輯我的實穿) keeps its left
// side as in 第 11 批. An empty left side is not kept. The left side changes only once its copy is written, and the stored
// sides follow at once, so a reload shows the same.
const parkKey=()=>'parked.'+duty+'.'+job;
function parkList(){const x=store.get(parkKey());return (Array.isArray(x)?x:x?[x]:[]).filter(e=>e?.build)}
const parkSig=x=>JSON.stringify(x?.build?.p||[]);
const hasGear=s=>!!s&&ctx().slots.some(k=>s.pieces?.[k]?.gear);
// Adds a side to the list (once). false: not written (the caller then leaves the left side as it is).
function parkSide(s){const out=sideOut(ctx(),s),list=parkList();return list.some(e=>parkSig(e)===parkSig(out))||store.set(parkKey(),[...list,out])}
function parkOld(){
 let seen=false;try{seen=!!sessionStorage.getItem(seenKey());sessionStorage.setItem(seenKey(),'1')}catch{}
 if(seen||!S.R&&!S.L||TEAM)return;
 const c=ctx(),L=S.L;let m=mineSide();
 // A screenshot left from before 我的裝備 was kept per job: it becomes 我的裝備 (no day known: 上次的截圖).
 if(L?.kind==='photo'&&!m){M.mineSave(c,job,L.base||L.pieces,true);m=mineSide()}
 if(L&&m&&L.kind==='photo'&&M.pieceSig(c,L.pieces)===M.pieceSig(c,m.pieces)){S.L=m;parkedFor=S.L;return}
 if(hasGear(L)&&!parkSide(L))return;  // not written: the left side stays
 const got=store.get('sets.'+duty+'.'+job);
 S.L=m;parkedFor=S.L;
 if(got){got.L=sideOut(c,S.L);store.set('sets.'+duty+'.'+job,got)}
}
function parked(){
 const list=parkList();if(!list.length)return null;
 if(S.L&&S.L!==parkedFor&&!S.L.mine&&hasGear(S.L))return null;
 return list.at(-1);
}
function parkedLine(){
 const x=parked();if(!x)return '';
 const more=parkList().length-1;
 return '<span class="parked" role="note">上次留下的：<b>'+esc(x.name||x.build?.n||'配裝')+'</b>'+(more>0?'（還有 '+more+' 套）':'')+' <button type="button" class="lnk sm" data-act="unpark">繼續用</button><button type="button" class="lnk sm" data-act="dropPark">不用了</button></span>';
}
// Takes the set the line offers off the list (only that one).
function unparkTake(){const list=parkList(),x=list.at(-1);if(!x)return null;store.set(parkKey(),list.slice(0,-1));return x}
function unpark(){
 const x=parked(),s=x&&sideIn(ctx(),x);
 if(!s){draw();return}
 unparkTake();pendingPark={k:parkKey(),x};startSide('L',linkSaved(s),'已放回上次留下的「'+s.name+'」');persist();draw();
}
function remember(msg){hist.push({L:M.cloneSide(S.L),R:M.cloneSide(S.R),msg,...(pendingMeal?{meal:pendingMeal}:{}),...(pendingMine?{mine:pendingMine}:{}),...(pendingPark?{park:pendingPark}:{})});pendingMeal=null;pendingMine=null;pendingPark=null;if(hist.length>50)hist.shift();}
function changed(msg){status=msg||'';persist();draw();}

// ---- numbers
function mx(s){return s&&Object.keys(s.pieces).length?M.metrics(ctx(),M.wearable(ctx(),s.pieces),meal()):null}
// Pieces that cannot be worn here, refreshed on each draw; item() strikes them through.
let BAD=new WeakMap();
const badOf=sd=>S[sd]?M.unwearable(ctx(),S[sd].pieces):{};
function markBad(){BAD=new WeakMap();for(const sd of ['L','R']){const b=badOf(sd);for(const k of Object.keys(b))BAD.set(S[sd].pieces[k],b[k]);}}
// '還缺 2 件' / '1 件穿不上，沒算進總計' for one side ('' when the side counts in full).
function lack(sd,m){
 const c=ctx(),s=S[sd];if(!s)return '';
 const nb=Object.keys(badOf(sd)).length,miss=c.slots.filter(k=>!s.pieces[k]?.gear).length;
 return [miss?'還缺 '+miss+' 件':'',nb?nb+' 件穿不上，沒算進總計':''].filter(Boolean).join('、');
}
const cmp=()=>{const a=S.L&&mx(S.L),b=S.R&&mx(S.R);return !!(a&&b&&a.full&&b.full)};
const g2=x=>x==null?'—':x.toFixed(2);
const num=x=>core.fmt(x);
// Slots not the same piece on both sides (for 全部套用), and the ones still different: not the same and not 等效.
function anyDiffs(){if(!S.L||!S.R)return [];return ctx().slots.filter(k=>!M.samePiece(S.L.pieces[k],S.R.pieces[k]))}
function diffs(){if(!S.L||!S.R)return [];return ctx().slots.filter(k=>isDiff(diffKind(k)))}
const isDiff=kind=>!!kind&&kind!=='eq';

// ---- gear item
function icon(g){
 const id=iconIds[g?.id];
 if(!id)return '<span class="ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
 return '<img class="ic" width="30" height="30" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="'+esc((g?.slot||'裝').slice(0,1))+'" src="'+esc(M.iconSrc(id))+'">';
}
function dots(c,row){
 const g=row?.gear,ms=(row?.melds||[]).filter(Boolean);if(!g||!ms.length)return '';
 const off=g.il>c.dutyCap();
 // Colour says which stat each materia is; the same in words for hover and screen readers (not colour alone).
 const n={};for(const id of ms){const k=data.stones[id]?.[0];const lb=c.labels[k]||'其他';n[lb]=(n[lb]||0)+1}
 const said='鑲：'+Object.entries(n).map(([k,v])=>k+(v>1?' ×'+v:'')).join('、')+(off?'（同步後不生效）':'');
 return '<span class="dots" title="'+esc(said)+'">'+ms.map(id=>'<span class="dot s-'+(data.stones[id]?.[0]||'x')+(off?' off':'')+'" aria-hidden="true"></span>').join('')+'<span class="sr">'+esc(said)+'</span></span>';
}
function item(row,cls='',tag='div'){
 const c=ctx(),g=row?.gear;
 if(!g)return '<'+tag+' class="it empty">未選</'+tag+'>';
 const cap=c.dutyCap();
 const bad=BAD.get(row);
 return '<'+tag+' class="it'+(cls?' '+cls:'')+(bad?' bad':'')+'">'+icon(g)+'<span class="tx"><span class="n" title="'+esc(g.n)+'">'+(bad?'<s>'+esc(g.n)+'</s>':esc(g.n))+'</span><span class="m">'+
  (bad?'<span class="badw">'+esc(bad)+'，沒算進總計</span>':(g.simulated?'同步屬性示例':'i'+g.il+(g.il>cap?' → 同步 i'+cap:''))+' '+dots(c,row))+'</span></span></'+tag+'>';
}
function chg(a,b,better,f,upW,downW){const d=b-a;if(Math.abs(d)<1e-9||f(Math.abs(d))===f(0))return '<span class="same">不變</span>';const good=better==='up'?d>0:d<0;return '<span class="'+(good?'up':'down')+'">'+(good?'▲':'▼')+' '+(good?upW:downW)+f(Math.abs(d))+'</span>'}
function pchg(d,upW,downW){return !d.sign?'<span class="same">不變</span>':'<span class="'+(d.sign>0?'up':'down')+'">'+(d.sign>0?'▲ '+upW:'▼ '+downW)+d.text+'</span>'}
// What the base side gets by taking piece k from the other side: GCD faster / slower, damage up / down.
function effect(k,base,oth){
 const c=ctx(),mo=meal();
 if(!oth.pieces[k]?.gear)return '<span class="muted">另一邊這格還沒選</span>';
 if(M.unwearable(c,oth.pieces)[k])return '<span class="muted">另一邊這件這裡穿不上</span>';
 if(!M.full(c,M.wearable(c,base.pieces)))return '<span class="muted">這邊選齊後才算得出影響</span>';
 const t=M.copyPiece(c,oth.pieces,base.pieces,k);if(t.error)return '<span class="down">'+esc(t.error)+'</span>';
 const a=M.metrics(c,M.wearable(c,base.pieces),mo),b=M.metrics(c,M.wearable(c,t.pieces),mo);
 if(!a.score||!b.score)return '<span class="muted">算不出傷害</span>';
 if(a.gcd===b.gcd&&Math.abs(b.score/a.score-1)<5e-4)return '<span class="same">沒有差別</span>';
 return '單擊傷害 '+pchg(M.hitDiff(b,a),'','')+'・GCD '+chg(a.gcd,b.gcd,'down',x=>x.toFixed(2),'快 ','慢 ');
}

// ---- summary (the desktop table and the mobile fixed area share it)
// The three main rows (單擊傷害, GCD, 出手速度) differ by little: a centred gap bar, the left set's relative gap to the
// target (right = 100%), better to the right, ±5%. The panel values use mirrored data bars instead (see sv below).
// 單擊傷害・GCD・出手速度 lines: the target sits at half the line and the scale is target ±5% (GCD ±0.05 s).
const KEY_PCT=5,KEY_GCD=0.05;
let partsOn=false;   // 看組成: the panel values' breakdown (基礎＋裝備＋魔晶石＋食物) shown small on the same line
function keyNote(){return '組成：基礎＋裝備＋<span class="mi">魔晶石</span>＋<span class="fi">食物</span>；機率不含團輔'}
function partsTag(q){if(q.panel<=q.base)return '';return '<small class="stat-parts">（'+num(q.base)+'＋'+num(q.gear)+(q.meld?'<span class="mi">＋'+num(q.meld)+'</span>':'')+(q.food.v?'<span class="fi">＋'+num(q.food.v)+'</span>':'')+'）</small>'}
function breakdown(m,k){
 const c=ctx();if(!m)return '<div class="bk muted">還空著</div>';
 const q=m.parts[k],li=(a,v,note)=>'<span class="k">'+a+'</span><span class="v">'+v+'</span><span class="nt">'+(note||'')+'</span>';
 const meldL=q.meldOff?li('＋魔晶石',0,'同步後不算（原 +'+num(q.meldOff)+'）'):li('＋魔晶石',num(q.meld));
 const f=q.food,foodL=f.why==='off'?li('＋食物',0,'沒有套用食物'):f.why==='na'?li('＋食物',0,'這餐不加'):li('＋食物',num(f.v),f.full?'已達上限':'+'+f.pct+'%');
 const tt=M.tierTip(c,k,m.after,meal());
 return '<div class="bk">'+li('基礎',num(q.base))+li('＋裝備',num(q.gear))+meldL+foodL+'<span class="k tot">＝面板</span><span class="v tot">'+num(q.panel)+'</span><span class="nt tot"></span>'+
  (tt?'<div class="eff2">'+UI.inline(tt)+'</div>':'')+'</div>';
}
// The rate line under a crit / direct hit value: '爆率 22.1%・爆傷 157.1%', '直擊率 18.3%'.
function rateLine(c,k,panel){
 const r=c.subStatRates({[k]:panel});
 if(k==='c')return '爆率 '+core.ratePct(r.crit)+'・爆傷 '+core.ratePct(r.critDamage);
 if(k==='h')return '直擊率 '+core.ratePct(r.dh);
 return '';
}
function summary(mob){
 const c=ctx(),A=S.L&&mx(S.L),B=S.R&&mx(S.R),b=A&&B&&A.full&&B.full&&A.score&&B.score?B:null,a=A;
 const ddz=d=>!d.sign?'<span class="same">＝ 一樣</span>':'<span class="'+(d.sign>0?'up':'down')+'">'+(d.sign>0?'▲ 高出 ':'▼ 還差 ')+d.text+'</span>';
 function dd(x,y,better,f,kind){const d=x-y;if(Math.abs(d)<1e-9||f(Math.abs(d))===f(0))return '<span class="same">＝ 一樣</span>';const good=better==='up'?d>0:d<0;
  return '<span class="'+(good?'up':'down')+'">'+(good?'▲':'▼')+' '+(kind==='g'?(good?'快 ':'慢 '):(good?'高出 ':'還差 '))+f(Math.abs(d))+'</span>'}
 const gv=(m,left)=>UI.gcd(m.gcd,m.town,{left,compact:mob});
 const dash='<span class="muted">—</span>';
 // 項目｜左｜差距｜右: the name first, the two values mirrored on either side of a fixed-width middle column.
 const row=(lb,va,vb,dv,cls)=>'<tr class="'+(cls||'')+'"><th class="nm" scope="row">'+lb+'</th><td class="l">'+va+'</td><td class="dd">'+dv+'</td><td class="r'+(b?' isbase':'')+'">'+vb+'</td></tr>';
 const P=(m,v)=>m===b?'<span class="basetag">目標</span> 100%':(v*100).toFixed(2)+'%';
 // Panel values as mirrored thin lines under the numbers: the larger of the two values is a full line; the left (me)
 // grows from the middle to the left, the right (target) from the middle to the right.
 // Left: amber below the target, teal at or above it; the target is always neutral grey.
 const sv=(m,k,side)=>{if(!m)return dash;const q=m.parts[k],rl=rateLine(c,k,q.panel);
  const pa=A?.parts[k].panel,pb=B?.parts[k].panel,mxv=Math.max(pa||0,pb||0)||1,w=(q.panel/mxv*100).toFixed(1);
  const tone=side==='R'?'tgt':A&&B?(pa<pb?'under':'ok'):'tgt';
  const desc=M.statName(c,k)+' '+q.panel+'，基礎 '+q.base+'＋裝備 '+q.gear+'＋魔晶石 '+q.meld+'＋食物 '+q.food.v+'。按一下看組成';
  const tip=M.tierTip(c,k,m.after,meal());
  return '<span class="mbar '+side+'"><i class="'+tone+'" style="width:'+w+'%"></i><span class="sv"><button type="button" class="stv'+(tip?' bui-has-tip':'')+'"'+(tip?' data-tip data-tip-touch="off"':'')+' data-stat="'+k+'" aria-expanded="'+(OPEN===k)+'" aria-label="'+esc(desc)+'"><span aria-hidden="true">'+num(q.panel)+'</span>'+(tip?'<span class="bui-tip-src" hidden>'+UI.tipHTML(tip)+'</span>':'')+'</button>'+
   '</span></span>'+(partsOn?partsTag(q):'')+(rl?'<small class="rate">'+rl+'</small>':q.panel<=q.base?'<small class="rate">基礎值</small>':'')};
 const srow=k=>{
  // 我－目標 in words: ▼ 少 176 / ▲ 多 481 / ＝ 一樣 (no plus or minus signs).
  const g=A&&B?Math.round(A.parts[k].panel-B.parts[k].panel):null;
  const d=g==null?dash:!g?'<span class="same">＝ 一樣</span>':'<span class="'+(g>0?'up':'down')+'">'+(g>0?'▲ 多 ':'▼ 少 ')+num(Math.abs(g))+'</span>';
  return row(M.statName(c,k),sv(A,k,'L'),sv(B,k,'R'),d,'ext st')+
   (!mob&&OPEN===k?'<tr class="ext bkrow"><th class="nm" scope="row">'+M.statName(c,k)+'的組成</th><td class="l">'+breakdown(A,k)+'</td><td class="dd"><button type="button" class="lnk sm" data-stat="'+k+'">收起</button></td><td class="r">'+breakdown(B,k)+'</td></tr>':'')};
 const ext=(A||B)?'<tr class="ext sub"><th colspan="4">面板值<span class="scale">細線：兩邊較大的值為滿格；中間是左減右</span>'+
   (mob?'':'<label class="ptg"><input type="checkbox" data-act="parts"'+(partsOn?' checked':'')+'> 看組成</label>')+'</th></tr>'+M.statKeys(c).map(srow).join('')+(mob?'':'<tr class="ext keynote"><td colspan="4">'+keyNote()+'</td></tr>'):'';
 const gcdRow=row('GCD',A?gv(A,false):dash,B?gv(B,true):dash,dash,'key gcdrow');
 // The target fills half the line and the scale runs target ±5% (GCD ±0.05 s), so 101.31% and 100% look
 // different (from 0 they would be the same length). The length follows the number shown; the colour follows better or
 // worse (GCD: shorter is faster). Past the scale the bar is full or empty and an arrow says it goes further.
 const kbar=(side,text,v,t,span,good,label)=>{const raw=(v-(t-span))/(2*span),w=Math.max(0,Math.min(1,raw)),tone=side==='R'?'tgt':good?'ok':'under';
  const over=raw>1?'<b class="kover out" title="超出刻度" aria-hidden="true">'+(side==='L'?'◀':'▶')+'</b>':raw<0?'<b class="kover in" title="低於刻度" aria-hidden="true">'+(side==='L'?'▶':'◀')+'</b>':'';
  return '<span class="mbar kb '+side+'" aria-label="'+esc(label)+'"><i class="'+tone+'" style="width:'+(w*100).toFixed(1)+'%"></i>'+over+'<span class="sv">'+text+'</span></span>'};
 const gcdText=(m,left)=>gv(m,left);
 let body;
 if(b){
  const hit=a.score/b.score*100,spd=b.gcd/a.gcd*100,gfast=a.gcd<=b.gcd+1e-9;
  // What the % is against, by the numbers (第 12 批, 使用者：兩頁 % 不一樣): the right side's set (a 本站建議 set by its GCD
  // and kind, as 換裝建議 names its target) and the food; 換裝建議 says the same above its %.
  const ro=String(S.R?.own||'').split(':'),rt=S.R?.own&&ownJob()?.tiers[+ro[0]],vsName=rt&&OWN_V[ro[1]]?'GCD '+rt.gcd+'・'+OWN_V[ro[1]]:S.R?.name||'右邊',mm=meal();
  const vsRow='<tr class="sub keyscale keyvs"><th colspan="4">百分比對照<span class="scale">右邊「'+esc(vsName)+'」＝ 100%，'+esc(mm?'含'+M.foodName(mm)+'算':'不含食物')+'</span></th></tr>';
  const scaleRow=vsRow+'<tr class="sub keyscale"><th colspan="4">細線刻度<span class="scale">單擊傷害、出手速度 ±'+KEY_PCT+'%，GCD ±'+KEY_GCD+' 秒；目標在一半，超出就畫到底加箭頭。GCD 越短越快</span></th></tr>';
  body=scaleRow+row('單擊傷害',kbar('L',P(a,a.score/b.score),hit,100,KEY_PCT,hit>=100-1e-9,'左 單擊傷害 '+hit.toFixed(2)+'%'),kbar('R',P(b,1),100,100,KEY_PCT,true,'目標 100%'),ddz(M.hitDiff(a,b)),'key')+
   row('GCD',kbar('L',gcdText(A,false),a.gcd,b.gcd,KEY_GCD,gfast,'左 GCD '+a.gcd.toFixed(2)),kbar('R',gcdText(B,true),b.gcd,b.gcd,KEY_GCD,true,'目標 GCD '+b.gcd.toFixed(2)),dd(a.gcd,b.gcd,'down',x=>x.toFixed(2),'g'),'key gcdrow')+
   row('出手速度',kbar('L',P(a,b.gcd/a.gcd),spd,100,KEY_PCT,spd>=100-1e-9,'左 出手速度 '+spd.toFixed(2)+'%'),kbar('R',P(b,1),100,100,KEY_PCT,true,'目標 100%'),ddz(M.speedDiff(a,b)),'key')+ext;
 }else{
  const miss=['L','R'].map(sd=>{const t=lack(sd);return t?SIDE_NAME[sd]+'邊'+t:''}).filter(Boolean).join('；');
  const hint=!A&&!B?'兩邊各放一套就會比出差距。':miss?miss+'；選齊才比傷害。':!B?'右邊放一套就會比出差距。':'左邊放上你現在身上的裝備，就會列出還差哪幾件。';
  body='<tr class="hint"><td colspan="4">'+hint+'</td></tr>'+((A||B)?gcdRow:'')+ext;
 }
 const line=!b?(A?'左 '+UI.tag('duty')+' GCD '+g2(A.gcd):'左邊還空著'):'左是目標的 '+M.shareText(a,b)+'（'+ddz(M.hitDiff(a,b))+'）・'+UI.tag('duty')+' GCD '+g2(a.gcd)+'／'+g2(b.gcd);
 const headTip=UI.withTip('差距',{h:'左比右（目標）',lines:[{t:'細線從中線往兩邊長；單擊傷害、出手速度刻度 ±'+KEY_PCT+'%，GCD ±'+KEY_GCD+' 秒，目標在一半'},{dir:'up',t:'往右：比目標好'},{dir:'down',t:'往左：比目標差'}]},{cls:'bui-num'});
 const tog=(A||B)?'<div class="tog"><button type="button" class="rn-ui-button rn-ui-secondary exttog" data-act="ext" aria-expanded="'+extOn+'"><span class="chev" aria-hidden="true">'+(extOn?'▴':'▾')+'</span>'+(extOn?'收起暴擊、直擊與面板值':'展開暴擊、直擊與面板值')+'</button>'+
  '</div>':'';
 // Phones: the table (and 展開暴擊…) scrolls with the page; only this one line is pinned (mob==='line'), with the
 // 左／右 switcher and the side's actions, so the pinned part stays small however much is expanded.
 if(mob==='line')return (A||B)?'<div class="sum mline"><div class="line">'+line+'</div></div>':'';
 // Phones, the left side empty: no table yet (nothing to compare), so bringing in the gear is on the first screen.
 if(mob===true&&!A)return '';
 return '<div class="sum'+(extOn?'':' ext-off')+'"><table><colgroup><col class="cn"><col><col class="cd"><col></colgroup><thead><tr><th class="nm" scope="col">項目</th><th class="l" scope="col">左</th><th class="dd" scope="col">'+(b?headTip:'差距')+'</th><th class="r" scope="col">'+(b?'右（目標）':'右')+'</th></tr></thead><tbody>'+body+'</tbody></table><div class="line">'+line+'</div>'+tog+'</div>';
}

// ---- heads: 換來源 ▾ (ways to get a set), 這套 ▾ (things to do with the set on that side), 清空這一邊 (trash icon)
// One entry per job: changing a piece is done on the slot rows (click a slot), not from either menu.
const LOCAL_ONLY=()=>SY?.status().mode==='on'?'跟著帳號同步':'只存在這台裝置';   // signed in and moved: synced
// Narrow desktop widths (under 1200) show only the icon; the name stays in aria-label and title.
const IC_SRC='<svg class="bui-ic hic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2v7.5M5 6.6 8 9.6l3-3M2.5 10.5v2.6h11v-2.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const IC_SET='<svg class="bui-ic hic" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="3.5" cy="8" r="1.4" fill="currentColor"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="12.5" cy="8" r="1.4" fill="currentColor"/></svg>';
function menuBtn(sd){return '<button type="button" class="hbtn" aria-haspopup="menu" aria-expanded="'+(menu===sd)+'" data-menu="'+sd+'" aria-label="換來源" title="換來源">'+IC_SRC+'<span class="bl">換來源</span> <span aria-hidden="true">▾</span></button>'+(menu===sd?srcMenu(sd):'')}
function setBtn(sd){return '<button type="button" class="hbtn" aria-haspopup="menu" aria-expanded="'+(setMenu===sd)+'" data-setmenu="'+sd+'" aria-label="這套" title="這套：另存、複製連結或配裝碼">'+IC_SET+'<span class="bl">這套</span> <span aria-hidden="true">▾</span></button>'+(setMenu===sd?setMenuHTML(sd):'')}
function trashBtn(sd){return '<button type="button" class="hbtn trash" data-act="clear" data-sd="'+sd+'" aria-label="清空這一邊" title="清空這一邊">'+UI.TRASH+'</button>'}
// 把這套全部套到右邊／左邊: WinMerge's 'copy all' sits on the side it copies from, pointing at the other side.
function allBtn(sd){const to=other(sd),lab='把這套全部套到'+SIDE_NAME[to]+'邊',none=!anyDiffs().length;
 return '<button type="button" class="hbtn allto'+(sd==='R'?' bui-flipwrap':'')+'" data-act="all'+to+'" data-sd="'+sd+'" aria-label="'+lab+(none?'（兩邊已經一樣）':'')+'" title="'+lab+(none?'（兩邊已經一樣）':'')+'"'+(none?' disabled':'')+'>'+UI.TO_SIDE+'</button>'}
function headTools(sd){return '<span class="htools">'+(S[sd]?menuBtn(sd)+setBtn(sd)+(S.L&&S.R?allBtn(sd):'')+trashBtn(sd):'')+'</span>'}
// Right after 把這套全部套到…, the side it came from says so in place; undoing it is 上一步, like every other step.
let applied=null;
function appliedLine(sd){return applied?.sd===sd&&hist.length===applied.n?'<span class="cleared" role="status">已套用到'+SIDE_NAME[other(sd)]+'邊・按「上一步」可復原</span>':''}
// Right after 清空這一邊: the message stays where the set was; 上一步 brings it back.
function clearedLine(sd){return cleared?.sd===sd&&!S[sd]?'<span class="cleared" role="status">已清空'+SIDE_NAME[sd]+'邊（'+esc(cleared.name)+'）・按「上一步」可復原</span>':''}
// 上一步 (第 12 批, one entry for every undo on this page): always in the same place, whatever is scrolled (desktop: the
// pinned head of the list; phone: the pinned area on top), with what it will undo beside it. Nothing to undo: the same
// button, disabled, so nothing moves. 我的配裝's own delete undo (10 s) is apart: it is not a step of the two sides.
const SVG_UNDO='<svg class="uic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
function undoBtn(){
 const m=hist.at(-1)?.msg||'',t=m.replace(/^已/,'');
 return '<span class="undo1"><button type="button" class="undoB" data-act="undo"'+(m?' aria-label="上一步：復原「'+esc(t)+'」"':' disabled')+'>'+SVG_UNDO+'上一步</button><span class="undo1t" aria-live="polite">'+(m?esc(t):'還沒有可以復原的步驟')+'</span></span>';
}
// ---- 魔晶石: 補上推薦 (empty sockets that count, after sync) and 備料 (how many stones to have).
// The GCD to keep: the other side's when filling the left one and the right one is complete (the target), else this set's own.
function meldGoal(sd){
 const o=S[other(sd)],c=ctx();
 return sd==='L'&&o&&M.full(c,M.wearable(c,o.pieces))?mx(o).gcd:null;
}
function emptySockets(sd){
 const s=S[sd],c=ctx();if(!s)return 0;
 return c.slots.reduce((n,k)=>n+c.emptyMeldSockets(s.pieces[k]).length,0);
}
// The line in the side's head: only while sockets are empty, with the one button that fills them.
function meldLine(sd){
 const n=emptySockets(sd);if(!n||!S[sd])return '';
 // The left side while 下一步 is on the page: its plan already says what to meld (for the target), so no second way.
 if(sd==='L'&&nearOn())return '<span class="meldfill">還有 '+n+' 孔沒鑲（上面「下一步」的換法已經算進去）</span>';
 return '<span class="meldfill">還有 '+n+' 孔沒鑲<button type="button" class="lnk sm" data-act="fillMelds" data-sd="'+sd+'">補上推薦魔晶石</button></span>';
}
function fillMelds(sd){
 const s=S[sd],c=ctx(),o=S[other(sd)];if(!s)return;
 const ref={};if(o)for(const k of c.slots){const a=s.pieces[k],b=o.pieces[k];if(a?.gear&&b?.gear&&a.gear.id===b.gear.id)ref[k]=b.melds||[]}
 const goal=meldGoal(sd),r=c.fillMelds(M.wearable(c,s.pieces),{target:goal,meal:meal(),ref});
 if(!r.changes.length){status=SIDE_NAME[sd]+'邊的空孔沒有能加數值的魔晶石（已到上限，或速度不能再動）。';draw();return}
 remember('已在'+SIDE_NAME[sd]+'邊補上 '+r.changes.length+' 顆推薦魔晶石');
 const next=M.clonePieces(s.pieces);for(const {k,i,id} of r.changes){const ms=next[k].melds=[...(next[k].melds||[])];while(ms.length<i)ms.push(0);ms[i]=id}
 S[sd].pieces=next;const g=mx(S[sd])?.gcd;refocus='.undoB';
 changed(hist.at(-1).msg+(g?'・GCD '+g.toFixed(2)+(goal?(g===goal?'（和右邊相同）':'（右邊 '+goal.toFixed(2)+'）'):''):''));
}
// 魔晶石備料: every socket of the set that counts, ticked unless the other side already has that stone in the same
// piece and socket (it is already on). The list adds up the ticked ones; nothing here changes the set.
function supplyRows(sd){
 const c=ctx(),s=S[sd];return s?c.supplySockets(M.wearable(c,s.pieces)):[];
}
function supplyOpen(sd){
 const o=S[other(sd)],off=new Set();
 if(o)for(const r of supplyRows(sd)){const b=o.pieces[r.k];if(b?.gear?.id===S[sd].pieces[r.k]?.gear?.id&&Number(b.melds?.[r.i])===r.id)off.add(r.k+'|'+r.i)}
 supply={sd,off,auto:off.size,pickOpen:false};presetMenu=null;savedMenu=null;paste=null;refocus='.supply .pbh b';draw();
}
function supplyPanel(sd){
 const c=ctx(),rows=supplyRows(sd),o=other(sd);
 const top='<div class="pbh"><b tabindex="-1">'+SIDE_NAME[sd]+'邊：魔晶石備料</b><button type="button" class="lnk sm" data-act="closePanel">關閉</button></div>';
 if(!rows.length)return '<div class="panelbox" role="group" aria-label="'+SIDE_NAME[sd]+'邊魔晶石備料">'+top+'<p class="muted small">這套還沒有鑲魔晶石；先鑲好，或用「補上推薦魔晶石」。</p></div>';
 const on=rows.filter(r=>!supply.off.has(r.k+'|'+r.i)),list=core.meldSupplyList(on);
 const bySlot=new Map();for(const r of rows){if(!bySlot.has(r.k))bySlot.set(r.k,[]);bySlot.get(r.k).push(r)}
 const name=id=>c.gcdGemName(id);
 const res='<div class="sres" aria-live="polite">'+(!on.length?'<p class="muted small">沒有勾選的孔。</p>':
   '<table><thead><tr><th scope="col">魔晶石</th><th scope="col">孔數</th><th scope="col">建議備料</th></tr></thead><tbody>'+
   list.rows.map(x=>'<tr><th scope="row">'+esc(name(x.id))+'</th><td>'+x.n+'</td><td><b>'+x.count+'</b>'+(x.over?' <small>平均用 '+Number(x.mean.toFixed(1))+'</small>':'')+'</td></tr>').join('')+'</tbody></table>'+
   '<p class="muted small">'+(list.over?'禁斷依 HQ 成功率估算，照建議數量備料，整批約 90% 機會夠用，不是保證。':'安全孔一孔一顆。')+
   (list.unknown?' 另有 '+list.unknown+' 孔禁斷沒有成功率資料（不是生產裝或魔晶石等級太低），沒算進去。':'')+'</p>')+'</div>';
 // The answer first; which sockets count is below it, collapsed when nothing has to be unticked yet.
 return '<div class="panelbox supply" role="group" aria-label="'+SIDE_NAME[sd]+'邊魔晶石備料">'+top+
  '<p class="muted small">已勾 '+on.length+'／'+rows.length+' 孔'+(supply.auto?'（一開始先不勾'+SIDE_NAME[o]+'邊同一件同一孔已經鑲好的 '+supply.auto+' 孔）':'')+'・只算數量，不改配裝。</p>'+res+
  '<details class="spick"'+(supply.pickOpen?' open':'')+'><summary>選要算的孔（已經鑲好的取消勾選）</summary>'+
  '<div class="acts"><button type="button" class="btn" data-supplyall="1">全部勾選</button><button type="button" class="btn" data-supplyall="0">全部取消</button></div>'+
  '<div class="sgrid">'+[...bySlot].map(([k,rs])=>'<fieldset><legend>'+esc(k)+'</legend>'+rs.map(r=>
   '<label><input type="checkbox" data-supply="'+esc(r.k+'|'+r.i)+'"'+(supply.off.has(r.k+'|'+r.i)?'':' checked')+'> '+esc(name(r.id))+(r.over?' <small>禁斷</small>':'')+'</label>').join('')+'</fieldset>').join('')+'</div></details></div>';
}
function head(sd){
 const s=S[sd],c=ctx(),label=SIDE_NAME[sd];
 const tag=sd==='R'&&cmp()?'<span class="basetag">目標 100%</span>':'';
 if(!s)return '<div class="ch"><span class="hname"><span class="side">'+label+'</span><span class="nm muted">還空著</span>'+clearedLine(sd)+'</span>'+headTools(sd)+'</div>';
 const m=mx(s);
 return '<div class="ch"><span class="hname"><span class="nl"><span class="side">'+label+'</span><span class="nm" title="'+esc(s.name)+'">'+esc(s.name)+'</span></span>'+modTag(sd)+
  '<span class="src">'+tag+fromTag(s)+esc(s.src)+(m?.il?'・平均 i'+m.il+(Number.isFinite(c.dutyCap())?'（同步後）':''):'')+(lack(sd)?'・'+lack(sd):'')+'</span>'+whoLine(sd)+meldLine(sd)+appliedLine(sd)+staleLine(sd)+(sd==='L'?parkedLine():'')+'</span>'+headTools(sd)+saveRow(sd)+'</div>';
}
// 第 12 批 甲／乙: the left side is 我的裝備 (换一張截圖, 刪除; the save is this device's), the right side the target, said
// to be the one you picked or one put there for you.
function whoLine(sd){
 const s=S[sd];if(!s)return '';
 if(sd==='L'&&s.mine)return '<span class="who2"><button type="button" class="btn sm" data-act="minePick">換一張截圖</button><button type="button" class="btn sm" data-act="mineDel">刪除</button></span>';
 if(sd==='R')return '<span class="who2 tgtwho">'+(s.auto?'先幫你放的目標，可以換':'你選的目標')+'</span>';
 return '';
}
// A side holding a 本站建議 set as it was when picked (kept whole, 第 12 批): when the list now has another set at that GCD
// and kind (a new file), say so and offer the new one in one click. A side changed here (已改 N 件) is the user's: no line.
function staleNew(sd){
 const s=S[sd];if(!s||s.kind!=='preset'||!s.own||s.edited)return null;
 const at=ownNow(s);if(!at)return null;const [ti,v]=at.split(':'),r=ownSide(+ti,v);
 return r&&M.pieceSig(ctx(),r.pieces)!==M.pieceSig(ctx(),s.pieces)?at:null;
}
function staleLine(sd){
 const at=staleNew(sd);if(!at)return '';
 return '<span class="stale" role="note"><b>這是更新前的推薦配裝</b>・本站已有新版 <button type="button" class="lnk sm" data-act="ownNew" data-sd="'+sd+'" data-own="'+at+'">換成新版</button></span>';
}
// 未儲存 (a 我的配裝 side changed here: kept as its 暫存, not yet saved) or 已改 N 件 on any other set. Always in words,
// not only the amber colour.
function modTag(sd){
 const s=S[sd];if(!s||!s.edited)return '';
 const ks=changedSlots(s),names=ks.slice(0,3).join('、')+(ks.length>3?' 等':'');
 if(s.kind==='saved')return '<span class="mod draft"><b>● 未儲存</b>・改了 '+s.edited+' 件（'+esc(names)+'）<small>已暫存在這台瀏覽器；按「存回這套」才會更新「我的配裝」裡的這套</small></span>';
 return '<span class="mod">已改 '+s.edited+' 件（'+esc(names)+'）</span>';
}
// 我的配裝 of this job, every duty: the gear list is per job, so any of them can be compared here.
function savedCount(){return B?B.list().filter(e=>e.build.j===job).length:0}
const savedNote=()=>{const n=savedCount();return (n?n+' 套・'+core.profiles[job].name:'還沒有存過配裝')+'・'+LOCAL_ONLY()};
// The set last opened on bis-set.html (分享的配裝), until it is put on a side here: {build, at}.
function seenSet(){
 const x=store.get('seen');if(!x?.build||x.used)return null;
 if(!(Date.now()-(x.at||0)<864e5))return null;
 const b=x.build;if(!core.supportedDuty(b.d)||!core.supportedJob(b.j))return null;
 const code=core.buildCode(b);if(['L','R'].some(sd=>S[sd]&&core.buildCode({...M.toBuild(ctx(),S[sd].pieces,b.n)})===code))return null;
 return x;
}
// The ways to get a set, the same list in the menu and on an empty side: [act, name, small text, disabled].
function sources(sd){
 const o=other(sd),seen=seenSet(),n=(core.presetsFor(duty)[job]||[]).length,out=[];
 if(seen){const b=seen.build,elsewhere=b.d!==duty||b.j!==job;out.push(['seen','剛剛看的分享配裝：'+b.n,elsewhere?'會切到 '+core.duties[b.d][0]+'・'+core.profiles[b.j].name:'放到'+SIDE_NAME[sd]+'邊'])}
 const np=duty==='cruiser'?(PROG[job]||[]).length:0;
 const own=ownJob();
 // The kinds this job really has (開荒 only where the file has it: 站主, a 開荒 that cannot be picked is not listed at all).
 if(own)out.push(['preset','本站建議配裝',own.tiers.length+' 個 GCD 檔位・'+ownKinds(own).map(v=>OWN_V[v]).join('／')+'・'+core.duties[duty][0]+'・'+core.profiles[job].name]);
 else if(ownLoading())out.push(['preset','本站建議配裝','讀取中…・'+core.duties[duty][0]+'・'+core.profiles[job].name]);
 else if(ownFailed())out.push(['preset','本站建議配裝','沒有讀到・可以重新讀取，或先看'+UI.WORDS.extTable]);
 else out.push(['preset',UI.WORDS.extTable,n||np?(n?n+' 套':'')+(np?(n?'＋':'')+'開荒 '+np+' 套':'')+'・'+core.duties[duty][0]+'・'+core.profiles[job].name:'這個副本和職業還沒有']);
 if(B)out.push(['shelf','我的配裝',savedNote()]);
 out.push(['paste','貼配裝碼','RN-BiS: 開頭的碼或分享連結']);
 if(photoLabel)out.push(['photo','截圖辨識','在這台裝置上讀，不會傳出去']);
 if(!S[sd])out.push(['manual','手動選裝','從空白開始，一格一格選']);
 if(S[o])out.push(['copyOther','複製'+SIDE_NAME[o]+'邊那套','放過來再自己改']);
 return out;
}
function srcMenu(sd){
 return '<div class="menu" role="menu" aria-label="'+SIDE_NAME[sd]+'邊換來源">'+sources(sd).map(([a,t,note,off],i,all)=>
  (a==='copyOther'||a==='preset'&&all[0][0]==='seen'?'<hr>':'')+'<button type="button" role="menuitem" data-src="'+a+'" data-sd="'+sd+'"'+(off?' disabled':'')+'>'+esc(t)+(note?'<small>'+esc(note)+'</small>':'')+'</button>').join('')+'</div>';
}
// 這套 ▾: save, share. A set that came from 已存的配裝 and was changed here can update that entry or be saved as a new one.
function setMenuHTML(sd){
 const s=S[sd],items=[];
 if(B&&s.kind==='saved')items.push(['saveAs','另存一套',s.edited?'原本那套不動，改過的另外存一套':'這套已在「我的配裝」，可再另存一份']);
 else if(B)items.push(['saveAs','存成一套','存進「我的配裝」・'+LOCAL_ONLY()]);
 items.push(['supply','魔晶石備料清單','這套要準備幾顆魔晶石，禁斷含失敗的量']);
 items.push(['copyLink','複製分享連結','打開只看這一套（分享的配裝）'],['copyCode','複製配裝碼','RN-BiS: 開頭，可以貼到別頁']);
 return '<div class="menu" role="menu" aria-label="'+SIDE_NAME[sd]+'邊這套">'+items.map(([a,t,note])=>'<button type="button" role="menuitem" data-setact="'+a+'" data-sd="'+sd+'">'+esc(t)+'<small>'+esc(note)+'</small></button>').join('')+'</div>';
}
// BiS 推薦配裝 (the built-in sets) with what tells them apart: GCD, where the weapon comes from, average item level,
// and against the set next to it in GCD order the two stats that differ most (worked out, so nothing is guessed).
const presetCache=new Map();
function presetInfo(){
 const key=duty+'|'+job+'|'+(meal()?.id||'none');if(presetCache.has(key))return presetCache.get(key);
 const sets=core.presetsFor(duty)[job]||[],c=ctx();
 const rows=sets.map((p,i)=>{
  // Each set as choosing it gives it: with its own table's meal (usePreset puts that on), the page's meal when it has none.
  const ml=M.presetMeal(duty,job,i)||meal();
  const cx=core.context({duty,job,meal:ml,reference:{kind:'preset',index:i}}),d=cx.referenceGearDraft({allowExample:true});
  const pieces=d?.pieces||{},m=Object.keys(pieces).length?M.metrics(c,M.wearable(c,pieces),ml):null,w=pieces['武器']?.gear;
  return {i,p,m,ml,lab:M.gcdLabel(duty,job,i,m?.gcd,ml),weapon:w&&!w.simulated?(c.itemRoute(w).short||''):'',src:p.sourceLabel||p.sourceSet||''};
 });
 const byGcd=[...rows].filter(r=>r.m?.gcd).sort((a,b)=>a.m.gcd-b.m.gcd||a.i-b.i);
 for(let j=0;j<byGcd.length;j++){
  const r=byGcd[j],n=byGcd[j-1]||byGcd[j+1];if(!n)continue;
  const ds=M.statKeys(c).map(k=>[k,r.m.parts[k].panel-n.m.parts[k].panel]).filter(([,d])=>Math.abs(d)>=1).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,2);
  const who=n.m.gcd!==r.m.gcd?'GCD '+n.m.gcd.toFixed(2)+' 那套':'「'+n.lab.name+'」';
  r.vs=ds.length?'比 '+who+'：'+ds.map(([k,d])=>M.statName(c,k)+(d>0?' +':' −')+core.fmt(Math.abs(Math.round(d)))).join('、'):'和'+who+'屬性相同';
 }
 presetCache.set(key,rows);return rows;
}
// The line that names a built-in set wherever it is shown: 'BiS 推薦配裝・GCD 2.50・零式武器・繁中原表'.
const presetLine=r=>[UI.WORDS.extTable+'・繁中服 '+core.TC_PATCH,r.m?.gcd?'GCD '+r.m.gcd.toFixed(2):'',r.weapon?r.weapon+'武器':'',r.src].filter(Boolean).join('・');
function useProg(sd,i){
 const r=progRows().find(x=>x.i===i);if(!r)return;presetMenu=null;
 startSide(sd,{name:r.name,kind:'preset',from:{k:'rn',tv:core.TC_PATCH},src:'開荒配裝・繁中服 '+core.TC_PATCH,edited:0,pieces:M.clonePieces(r.pieces)},'已把「'+r.name+'」放到'+SIDE_NAME[sd]+'邊');
}
function presetList(sd){
 const own=ownJob();if(own)return ownList(sd,own);
 const wait=ownLoading(),bad=!wait&&ownFailed();
 if(!wait&&!bad)return tableList(sd);
 const top='<div class="pbh"><b>'+SIDE_NAME[sd]+'邊：選一套本站建議配裝</b><button type="button" class="lnk sm" data-act="closePanel">關閉</button></div>';
 const msg=wait?'<p class="muted" role="status">本站建議配裝讀取中…</p>':
  '<p class="msg" role="alert">本站建議配裝沒有讀到，可能是網路不穩。<button type="button" class="btn sm" data-act="ownReload">重新讀取</button></p>';
 const n=(core.presetsFor(duty)[job]||[]).length+progRows().length;
 return '<div class="panelbox" role="group" aria-label="'+SIDE_NAME[sd]+'邊：選一套本站建議配裝">'+top+msg+
  (n?'<details class="own-ref"'+(bad?' open':'')+'><summary>對照：'+UI.WORDS.extTable+' '+n+' 套</summary>'+tableList(sd,true)+'</details>':'')+'</div>';
}
// The original tables of the sets listed, each once, with its link (a link cannot sit inside the set's button).
function tableLinks(rows){
 const srcs=[...new Map(rows.map(r=>M.presetSrc(duty,job,r.i)).filter(x=>x?.url).map(x=>[x.url,x])).values()];
 return srcs.length?'<p class="plinks small">'+srcs.map(x=>UI.srcTag(x)).join('　')+'</p>':'';
}
// One set in the list: its name with the GCD the page works out; when the original table wrote another number, that
// number and why sit under the source, marked 原表, so one line never shows two GCDs.
// The source tag names the table's set; when that name holds the table's other GCD, the tag keeps the site only and the
// 原表 line under it gives that number.
const presetHead=(sd,r)=>{
 const src=M.presetSrc(duty,job,r.i),shown=/[12]\.\d{2}/.exec(r.lab.name)?.[0]||r.m?.gcd?.toFixed(2),t=/[12]\.\d{2}/.exec(src?.title||'')?.[0];
 const orig=r.lab.orig||(t&&t!==shown?t:null),why=r.lab.orig?r.lab.why:src?.alt||'';
 return '<button type="button" class="preset" data-preset="'+r.i+'" data-sd="'+sd+'"><span><b>'+esc(r.lab.name)+'</b>'+
 UI.srcTag(t&&t!==shown?{...src,title:''}:src,{link:false})+(orig?'<small class="porig">原表標 GCD '+esc(orig)+(why?'：'+esc(why):'')+'</small>':'');};
const metaGcd=r=>r.m?.gcd&&!/[12]\.\d{2}/.test(r.lab.name)?'GCD '+r.m.gcd.toFixed(2):'';
// The list's foot: the GCD shown is with each set's own table's meal, and choosing a set puts that meal on.
const mealFoot=(rows,lead)=>{const t=lead+(rows.some(r=>M.presetMeal(duty,job,r.i))?'GCD 照那套原表的食物算（繁中服沒有的換同類）；選下去，食物會跟著換。':'');return t?'<p class="muted small">'+t+'</p>':''};
function tableList(sd,inner){
 const rows=presetInfo();
 const top='<div class="pbh"><b>'+SIDE_NAME[sd]+'邊：選一套'+UI.WORDS.extSet+'</b><button type="button" class="lnk sm" data-act="closePanel">關閉</button></div>';
 const prog=progRows();
 const progHTML=prog.length?'<h4 class="psec">開荒配裝（還沒打完零式時的過渡目標）</h4><div class="plist">'+prog.map(r=>'<button type="button" class="preset" data-prog="'+r.i+'" data-sd="'+sd+'"><span><b>'+esc(r.name)+'</b>'+UI.srcTag({k:'rn',tv:core.TC_PATCH},{link:false})+
  '<small class="pmeta">'+[r.m?.il?'平均 i'+r.m.il:'',r.tome.length&&!r.named?'神典石換：'+r.tome.join('、'):'','繁中服 '+core.TC_PATCH].filter(Boolean).map(esc).join('・')+'</small></span></button>').join('')+'</div>':'';
 if(inner)return '<div class="plist">'+rows.map(r=>presetHead(sd,r)+'<small class="pmeta">'+[metaGcd(r)].filter(Boolean).map(esc).join('・')+'</small></span></button>').join('')+'</div>'+tableLinks(rows)+mealFoot(rows,'')+progHTML;
 if(!rows.length)return '<div class="panelbox">'+top+(prog.length?progHTML:'<p class="muted">這個副本和職業還沒有'+UI.WORDS.extSet+'。</p>')+'</div>';
 return '<div class="panelbox" role="group" aria-label="'+SIDE_NAME[sd]+'邊：選一套'+UI.WORDS.extSet+'">'+top+'<div class="plist">'+
  rows.map(r=>presetHead(sd,r)+
   '<small class="pmeta">'+[metaGcd(r),r.weapon?r.weapon+'武器':'',r.m?.il?'平均 i'+r.m.il:''].filter(Boolean).map(esc).join('・')+'</small>'+
   (r.vs?'<small class="pvs">'+esc(r.vs)+'</small>':'')+'</span></button>').join('')+'</div>'+
  tableLinks(rows)+mealFoot(rows,rows.length>1?'各套照原表作者的配法；差別是和 GCD 相鄰那套比的面板值。':'')+progHTML+'</div>';
}
// ---- 本站建議配裝 (prototype): sets the site worked out itself (tools/bis-calc, packed into bis-own.js by
// tools/bis-own-pack.mjs). One row per GCD tier, 畢業 / 平衡 / 開荒 side by side; the original table stays under 對照.
// 開荒 is there only where the file has it (t.p; 'g' = the 畢業 set itself, still a 開荒): no 開荒 cell, column or word
// when it has none (站主: a 開荒 that cannot be picked is taken away, or it reads as not out yet). From the data, so a
// duty's 開荒 shows by itself once its file has them.
// A job whose numbers do not yet match the original table (own.ok false) keeps the table first and says why.
const OWN_V={g:'畢業',p:'開荒',b:'平衡'};
const ownKinds=own=>['g','b',...(own.tiers.some(t=>t.p)?['p']:[])];
const TABLE_TIER=t=>t.why.some(w=>w==='本站預設配裝'||w==='預設配裝名稱標示');
const OWN_WHY={'最慢檔位':'最慢檔位','本站預設配裝':'原表配裝的檔位','預設配裝名稱標示':'原表名稱寫的檔位','The Balance 7.3':'The Balance 7.3 列的檔位'};
const ownJob=()=>{const o=root.RNBisOwn;return o&&o.tv===core.TC_PATCH&&o.duties?.[duty]?.jobs?.[job]?.tiers?.length?o.duties[duty].jobs[job]:null};
// The meal this job's 本站建議 was worked out with ({id,name} from the packed file; none: without food), named the
// way the food menu names it when the page knows that meal.
function ownMeal(){
 const m=ownJob()?.meal;if(!m)return null;
 const o=M.mealOptions(duty,job),known=[o.def,...o.list].find(x=>x&&String(x.id)===String(m.id));
 return {id:m.id,name:known?M.foodName(known):m.name||'食物 '+m.id};
}
// A duty with a file not read yet (another duty picked here): read it, then draw again so 本站建議配裝 shows.
// bis-own.js starts the file only from ?duty= or the last duty used: a link without them (配裝來源's #put=, a share
// link, a first visit) reads it here, so the list never stays on the outside sets alone. Drawn again when it is in or failed.
function ownFetch(){const o=root.RNBisOwn,d=duty;if(o&&o.has?.[d]&&!o.duties[d]&&!o.failed[d])o.load(d).then(()=>{if(duty===d)draw()})}
const ownFailed=()=>{const o=root.RNBisOwn;return !!(o&&o.tv===core.TC_PATCH&&o.has?.[duty]&&o.failed[duty])};
const presetWord=()=>ownJob()?UI.WORDS.own:UI.WORDS.extSet;
function ownSide(ti,v){
 const own=ownJob(),t=own?.tiers[ti];if(!t)return null;
 const p=v==='p'?(t.p==='g'?t.g:t.p):v==='b'?t.b:t.g;if(!p)return null;
 const name=core.profiles[job].name+' '+t.gcd+'・'+OWN_V[v]+'（本站建議）';
 const d=ctx().hydrateBuild({v:1,tv:root.RNBisOwn.tv,d:duty,j:job,n:name,g:'author',c:t.gcd,p});
 if(!d||!Object.keys(d.pieces).length)return null;
 return {name,kind:'preset',own:ti+':'+v,from:{k:'rn',tv:root.RNBisOwn.tv},src:'本站建議配裝・繁中服 '+root.RNBisOwn.tv+'・GCD '+t.gcd+'・'+OWN_V[v],edited:0,pieces:M.clonePieces(d.pieces)};
}
// The target a first visit gets: the site's 畢業 at the GCD of the original table's first set (the slowest tier when
// that GCD has no row), or the original table's first set when this job has no 本站建議 yet or it does not match.
// The duty's file not read yet (bis-own.js started it with the page): no target for now; once it is in, the right side
// gets it, unless something was put there meanwhile or the duty or job changed.
let ownPending='';
const ownLoading=()=>{const o=root.RNBisOwn;return !!(o&&o.tv===core.TC_PATCH&&o.has?.[duty]&&!o.duties[duty]&&!o.failed[duty])};
function firstTarget(){
 if(ownLoading()){
  const key=duty+'|'+job;ownPending=key;
  root.RNBisOwn.load(duty).then(()=>{if(ownPending!==key||duty+'|'+job!==key)return;ownPending='';if(S.R)return;const r=firstTarget();if(r){S.R={...r,auto:1};persist();draw()}});
  return null;
 }
 const own=ownJob();
 if(own?.ok){const ti=Math.max(0,own.tiers.findIndex(t=>t.gcd===own.base));const r=ownSide(ti,'g');if(r)return r}
 return presetSide(0);
}
function useOwn(sd,ti,v){
 const r=ownSide(ti,v);if(!r){status='這套本站建議配裝讀不出來，先換別套。';draw();return}
 presetMenu=null;startSide(sd,r,'已把「'+r.name+'」放到'+SIDE_NAME[sd]+'邊');
}
// The 換這件 note under a 本站建議 piece: food is mentioned only when the page's meal is not the one the set was worked
// out with (then the better single pieces may come from the food alone); with the same meal they are what the search missed.
// 平衡 and 開荒 leave better pieces out on purpose (easier to get / not this duty's rewards), so under those the note says
// that instead of calling them missed.
function ownMealNote(sd,g){
 const om=ownMeal(),cur=meal(),same=String(om?.id??'')===String(cur?.id??''),v=(S[sd]?.own||'').split(':')[1];
 const food='建議配裝是'+(om?'含'+esc(om.name):'不含食物')+'算的';
 if(v==='b'||v==='p')return (v==='b'?'平衡選的是比較好拿的組合；下面這些單換後 GCD 維持'+g+'、單擊略高，通常比較難拿。':
  progWords().note+'；下面這些單換後 GCD 維持'+g+'、單擊略高，'+progWords().later+'。')+(same?'':food+'，和目前的食物不同。');
 if(same)return '下面這些單換後 GCD 維持'+g+'、單擊略高，是本站計算沒有選到的。';
 return food+'；'+(!cur?'沒有套用食物時':om?'換成目前的食物後':'套用食物後')+'，下面這些在 GCD 維持'+g+' 時單擊略高。';
}
// What 開荒 is, in words: the model's (one wording for this page and guides.html#bis-calc).
const progWords=()=>M.progWords(duty);
const ownWords=()=>M.ownWords(duty,ownMeal());
// The 本站建議 set a side came from, as listed now ('tier:version'), or null. S[sd].own is the tier's place in the list
// when it was picked, and the list can change with a new file; the tier is found again by the GCD the side's source line
// keeps ('…・GCD 2.43・開荒', ownSide). No tier at that GCD (or no GCD to go by): null, so no cell lights up.
function ownNow(s){
 const own=ownJob(),v=String(s?.own||'').split(':')[1],g=/・GCD ([0-9.]+)・/.exec(s?.src||'')?.[1];if(!own||!v||!g)return null;
 const ti=own.tiers.findIndex(t=>String(t.gcd)===g);return ti<0?null:ti+':'+v;
}
// This slot still holds the piece of the 本站建議 set the side came from.
const ownMemo=new Map();
function ownPieceOf(sd,k,id){
 const s=S[sd],at=ownNow(s);if(!at||id==null)return false;
 const key=duty+'|'+job+'|'+at;if(!ownMemo.has(key)){const [ti,v]=at.split(':');ownMemo.set(key,ownSide(+ti,v))}
 return ownMemo.get(key)?.pieces?.[k]?.gear?.id===id;
}
function ownList(sd,own){
 const cur=ownNow(S[sd]),top='<div class="pbh"><b>'+SIDE_NAME[sd]+'邊：選一套本站建議配裝</b><button type="button" class="lnk sm" data-act="closePanel">關閉</button></div>';
 // Each version: its name, how far from 畢業, one line on getting it. A version that is the 畢業 set itself is text, not
 // a second button for the same set.
 // What each kind is (W.g/b/p.line) is said once above the list; a cell keeps only what is this tier's own (note).
 const cell=(name,diff,note)=>'<b class="ov-n">'+name+'</b><span class="ov-d">'+esc(diff)+'</span>'+(note?'<small class="ov-t">'+esc(note)+'</small>':'');
 const btn=(ti,v,diff,note)=>'<button type="button" class="ov" data-own="'+ti+':'+v+'" data-sd="'+sd+'" aria-pressed="'+(cur===ti+':'+v)+'">'+cell(OWN_V[v],diff,note)+'</button>';
 const same=(v,note)=>'<span class="ov same">'+cell(OWN_V[v],'和畢業相同',note)+'</span>';
 const pctTxt=x=>Math.abs(x)<0.005?'單擊相同':(x<0?'−':'+')+Math.abs(x).toFixed(2)+'%';
 const W=ownWords(),kinds=ownKinds(own),rows=own.tiers.map((t,ti)=>{
  const why=[...new Set(t.why.map(w=>OWN_WHY[w]||w))].join('・');
  // No 開荒 for this tier: no cell (開荒 is last, so the other tiers' 開荒 column just has nothing under it here).
  const prog=!t.p?'':t.p==='g'?same('p',''):btn(ti,'p',pctTxt(t.ps),'');
  const bal=t.b?btn(ti,'b',pctTxt(t.bs),''):same('b','畢業就是最好拿的');
  return '<div class="otier"><p class="otier-h"><b>GCD '+esc(t.gcd)+'</b>'+(why?'<small>・'+esc(why)+'</small>':'')+'</p><div class="otier-v" style="--ovn:'+kinds.length+'">'+btn(ti,'g','基準','')+bal+prog+'</div></div>';
 });
 // The original table's tiers open; the rest (slowest tier, The Balance's) under 其他 GCD 檔位, open when the set on
 // this side is one of them. A job whose table tiers are not marked shows them all.
 const main=own.tiers.map((t,ti)=>TABLE_TIER(t)?ti:-1).filter(i=>i>=0),show=main.length?main:own.tiers.map((t,ti)=>ti);
 const rest=own.tiers.map((t,ti)=>ti).filter(ti=>!show.includes(ti)),curTi=cur?+cur.split(':')[0]:-1;
 const tiers=show.map(ti=>rows[ti]).join('')+(rest.length?'<details class="own-more"'+(rest.includes(curTi)?' open':'')+'><summary>其他 GCD 檔位（'+rest.length+'）</summary><div class="otiers">'+rest.map(ti=>rows[ti]).join('')+'</div></details>':'');
 const lead='<p class="own-lead">'+UI.srcTag({k:'rn',tv:root.RNBisOwn.tv},{link:false})+' 照繁中服 '+esc(root.RNBisOwn.tv)+' 的裝備自己算。百分比是和同一檔的畢業比單擊傷害'+(W.food?'，'+esc(W.food):'')+'。<a href="guides.html#bis-calc">怎麼算的</a></p>'+
  '<ul class="own-kinds">'+kinds.map(v=>'<li><b>'+W[v].name+'</b>'+esc(W[v].line)+'</li>').join('')+'</ul>';
 const gone=own.gone?.length?'<p class="muted small">GCD '+own.gone.map(esc).join('、')+(core.duties[duty]?.[2]==null?'：用目前拿得到的裝備配不出來，沒有列出。':'：這個副本同步後到不了，沒有列出。')+'</p>':'';
 // 對照: the original table, and the hand-made 開荒配裝 (savage) when the duty has them.
 const n=(core.presetsFor(duty)[job]||[]).length,np=progRows().length;
 const ref=n||np?'<details class="own-ref"><summary>對照：'+[n?'原表 '+n+' 套':'',np?'開荒配裝 '+np+' 套':''].filter(Boolean).join('、')+'</summary>'+tableList(sd,true)+'</details>':'';
 if(!own.ok)return '<div class="panelbox" role="group" aria-label="'+SIDE_NAME[sd]+'邊：選一套配裝">'+top+
  '<p class="msg">本站算的和原表還對不上（'+esc(own.why.join('；'))+'），先用原表。</p>'+tableList(sd,true)+
  '<details class="own-ref"><summary>本站算的（核對中）</summary>'+lead+'<div class="otiers">'+tiers+'</div>'+gone+'</details></div>';
 return '<div class="panelbox" role="group" aria-label="'+SIDE_NAME[sd]+'邊：選一套本站建議配裝">'+top+lead+'<div class="otiers">'+tiers+'</div>'+gone+ref+'</div>';
}
function pastePanel(sd){
 const p=paste;
 return '<div class="panelbox" role="group" aria-label="'+SIDE_NAME[sd]+'邊：貼配裝碼"><div class="pbh"><b>'+SIDE_NAME[sd]+'邊：貼配裝碼</b><button type="button" class="lnk sm" data-act="closePanel">關閉</button></div>'+
  '<label class="pl">配裝碼（RN-BiS: 開頭，或含 #rn-bis= 的網址）<textarea id="pasteBox'+idSfx+'" class="pastebox" rows="3" spellcheck="false">'+esc(p.raw||'')+'</textarea></label>'+
  '<div class="acts"><button type="button" class="btn primary" data-act="pasteGo" data-sd="'+sd+'">帶入'+SIDE_NAME[sd]+'邊</button>'+
  (p.other?'<button type="button" class="btn" data-act="pasteSwitch" data-sd="'+sd+'">切到 '+esc(core.duties[p.other.d][0])+'・'+esc(core.profiles[p.other.j].name)+' 再帶入</button>':'')+'</div>'+
  (p.msg?'<p class="msg" role="status">'+esc(p.msg)+'</p>':'')+'</div>';
}
function sidePanel(sd){return presetMenu===sd?presetList(sd):paste?.sd===sd?pastePanel(sd):supply?.sd===sd&&S[sd]?supplyPanel(sd):''}

// ---- detail of one slot for one side, with the gear list and materia
function detailSide(sd,k,on){
 const c=ctx(),s=S[sd],row=s?.pieces[k],g=row?.gear;
 const open=picker&&picker.sd===sd&&picker.k===k;
 let h='<div class="dside'+(on?' on':'')+'"><div class="lab">'+SIDE_NAME[sd]+'</div>';
 if(!s)return h+'<div class="it empty">還空著</div></div>';
 h+=item(row);
 if(g&&!g.simulated){
  const r=c.assess(g,row.melds||[]),raw=c.meldedValues(g,row.melds||[]),keys=['d','w','c','t','h','s','n'].filter(x=>raw[x]||r.synced?.[x]);
  const syncd=g.il>c.dutyCap();
  h+='<div class="dl"><table>'+keys.map(x=>'<tr><td>'+esc(c.labels[x])+'</td><td>'+(syncd&&r.synced&&r.synced[x]!==raw[x]?num(raw[x]||0)+' → '+num(r.synced[x]||0):num(raw[x]||0))+'</td></tr>').join('')+'</table>'+meldEditor(sd,k,row)+
   relicEditor(sd,k,row)+'<div class="mel">來源：'+esc(c.itemRoute(g).short||'—')+'</div></div>'+(sd==='R'?'':S.R?'':altsHTML(sd,k));
 }else if(g?.simulated)h+='<p class="mel">這格是屬性參考，不是可取得的裝備。</p>';
 // The right side is the target: no recommendations there; its piece can still be set by hand (改目標這件).
 h+='<div class="acts1"><button type="button" class="lnk" data-act="pick" data-sd="'+sd+'" data-k="'+k+'" aria-expanded="'+!!open+'">'+(sd==='R'&&S.L?(g?'改目標這件':'選目標這件'):g?'換這件':'選一件')+'</button></div>';
 if(open)h+=pickerHTML(sd,k);
 if(sd==='L'&&S.R&&!isMobile())h+=findAltHTML(k);  // phones: under both sides, full width
 return h+'</div>';
}
// 更好拿的平替 for this side's piece: computed when the slot is opened, kept until the set or the context changes.
const altCache=new Map();
function altsFor(sd,k){
 const s=S[sd];if(!s)return [];
 const key=[duty,job,meal()?.id||'none',sd,k,JSON.stringify(M.toBuild(ctx(),s.pieces,'').p)].join('|');
 if(!altCache.has(key)){if(altCache.size>200)altCache.clear();altCache.set(key,Object.keys(badOf(sd)).length?[]:M.alternatives(duty,job,meal(),s.pieces,k));}
 return altCache.get(key);
}
// 推薦 for the picker, cached like the alternatives. null = the set is not complete.
const pickCache=new Map();
function picksFor(sd,k){
 const s=S[sd];if(!s)return null;
 const key=[duty,job,meal()?.id||'none',sd,k,JSON.stringify(M.toBuild(ctx(),s.pieces,'').p)].join('|');
 if(!pickCache.has(key)){if(pickCache.size>200)pickCache.clear();pickCache.set(key,Object.keys(badOf(sd)).length?null:M.picks(duty,job,meal(),s.pieces,k));}
 return pickCache.get(key);
}
function altsHTML(sd,k){
 const list=altsFor(sd,k);if(!list.length)return '';
 return '<div class="alts"><div class="alth">'+UI.withTip('更好拿的平替',M.altTip(),{cls:'bui-num'})+'</div><ul>'+list.map(o=>
  '<li><div class="altn"><b>'+esc(o.g.n)+'</b> <small>i'+o.g.il+'</small></div>'+
  '<div class="altm"><span class="bui-lvl" data-level="'+o.level+'">'+esc(o.levelName)+'</span>'+(o.source?' <span class="muted">'+esc(o.source)+'</span>':'')+
  ' <span class="'+(o.loss<.005?'muted':'down')+'">'+(o.loss<.005?'':'▼ ')+esc(M.lossText(o))+'</span>'+(o.stones?'<br><small class="muted">'+esc(o.stones)+'</small>':'')+'</div>'+
  '<button type="button" class="lnk" data-alt="'+o.g.id+'" data-sd="'+sd+'" data-k="'+esc(k)+'" aria-label="把'+SIDE_NAME[sd]+'邊的'+esc(k)+'換成 '+esc(o.g.n)+'">換上</button></li>').join('')+'</ul></div>';
}
// 找平替 (left side, against the right side's target): pieces easier to get than the target's that keep its GCD and lose
// at most ALT_MAX_LOSS of single-hit damage (bis-core easierAlternatives on the target set), plus the target's own piece.
// 等效 (same stats after sync) first, then the easier source, then the smaller gap.
const tgtCache=new Map();
function targetAlts(k){
 const r=S.R,c=ctx();if(!r?.pieces[k]?.gear)return null;
 if(Object.keys(badOf('R')).length||!M.full(c,r.pieces))return null;
 const key=[duty,job,meal()?.id||'none',k,JSON.stringify(M.toBuild(c,r.pieces,'').p)].join('|');
 if(!tgtCache.has(key)){if(tgtCache.size>200)tgtCache.clear();
  tgtCache.set(key,M.alternatives(duty,job,meal(),r.pieces,k,6).sort((a,b)=>(b.eq-a.eq)||a.level-b.level||a.loss-b.loss));}
 return tgtCache.get(key);
}
function findAltHTML(k){
 const c=ctx(),t=S.R.pieces[k],tg=t?.gear,cur=S.L.pieces[k];
 const head='<div class="talts" id="talt'+idSfx+'" tabindex="-1" role="group" aria-label="左邊'+esc(k)+'：找平替"><div class="alth"><b>找平替</b> <small class="muted">和右邊目標比；換上後頁首的「還差目標」會跟著變</small></div>';
 if(!tg)return head+'<p class="muted small">右邊目標這格還沒選。</p></div>';
 const list=targetAlts(k);
 const wear=g=>cur?.gear?.id===g.id;
 const how=(g,melds)=>{const r=c.itemRoute(g),st=c.routeStoneText(g,[],melds||[]).replace(/^換 /,'鑲 ');return '<span class="how">'+esc(r.short||'—')+'</span>'+(st?' <small class="muted">'+esc(st)+'</small>':'')};
 const btn=(g,attr,lab)=>wear(g)?'<span class="muted small">左邊現在穿這件</span>':'<button type="button" class="lnk" '+attr+' aria-label="'+lab+'">換上</button>';
 const row=(g,gap,cls,tag,act,lab,melds)=>'<li><div class="altn"><b>'+esc(g.n)+'</b> <small>i'+g.il+(g.il>c.dutyCap()?' → 同步 i'+c.dutyCap():'')+'</small>'+tag+'</div>'+
  '<div class="altm">'+how(g,melds)+' <span class="'+cls+'">'+gap+'</span></div>'+btn(g,act,lab)+'</li>';
 let h=head+'<ul>'+row(tg,'＝ 目標這件','same','','data-copy="'+esc(k)+'" data-to="L"','把右邊的'+esc(k)+'套用到左邊',t.melds);
 if(list===null)h+='</ul><p class="muted small">右邊目標每一格都選好、算得出屬性（光武要有配點）後，才排得出平替。</p>';
 else{
  h+=list.map(o=>row(o.g,o.eq?'和目標等效':'單擊 −'+o.loss.toFixed(2)+'%・GCD 不變',o.eq?'eqt':'down',o.eq?' <span class="dtag eq">等效</span>':' <span class="bui-lvl" data-level="'+o.level+'">'+esc(o.levelName)+'</span>',
   'data-talt="'+o.g.id+'" data-k="'+esc(k)+'"','把左邊的'+esc(k)+'換成 '+esc(o.g.n),o.melds)).join('')+'</ul>';
  if(!list.length)h+='<p class="muted small">沒有比目標這件更好拿、又保持 GCD 的單件。</p>';
 }
 return h+'</div>';
}
function useTargetAlt(k,id){
 const o=(targetAlts(k)||[]).find(x=>x.g.id===id);if(!o||!S.L)return;
 const next=M.clonePieces(S.L.pieces);next[k]={gear:o.g,choice:'',melds:[...o.melds]};
 const clash=ctx().uniqueRingConflict(k,o.g,next);if(clash){status='這枚戒指是唯一裝備，'+clash+'已經戴了同一枚。';draw();return}
 remember('已把左邊的'+k+'換成 '+o.g.n+'（平替）');
 S.L.pieces=next;picker=null;refocus='#talt'+idSfx;
 changed(hist.at(-1).msg);
}
function useAlt(sd,k,id){
 const o=altsFor(sd,k).find(x=>x.g.id===id);if(!o||!S[sd])return;
 const next=M.clonePieces(S[sd].pieces);next[k]={gear:o.g,choice:'',melds:[...o.melds]};
 remember('已把'+SIDE_NAME[sd]+'邊的'+k+'換成 '+o.g.n+'（平替）');
 S[sd].pieces=next;picker=null;
 changed(hist.at(-1).msg);
}
// 光武配點: the relic's points (or, for the Mandervillous kind, which stats are main / secondary). Editing is a draft
// (relicEdit) until 套用配點, which is one undo step; the build code already keeps the points (toBuild).
let relicEdit=null;   // {sd,k,id,input}
function relicInput(c,g){
 const r=c.relicRules(g),cur=g.relicConfig,keys=c.relicAttrs();
 return r.mode==='order'?[0,1,2].map(i=>cur?.order?.[i]||''):Object.fromEntries(keys.map(x=>[x,cur?.stats?.[x]||0]));
}
function relicState(sd,k){
 const c=ctx(),g=S[sd]?.pieces[k]?.gear,r=g&&c.relicRules(g);if(!r)return null;
 const keys=c.relicAttrs(),cur=g.relicConfig,ed=relicEdit&&relicEdit.sd===sd&&relicEdit.k===k&&relicEdit.id===g.id?relicEdit.input:relicInput(c,g);
 const cfg=c.relicConfig(g,ed),same=!!(cfg&&cur&&keys.every(x=>(cfg.stats[x]||0)===(cur.stats[x]||0)));
 const sum=r.mode==='points'?keys.reduce((a,x)=>a+(Number(ed[x])||0),0):0;
 const hint=r.mode==='order'?'選三個不同屬性：主要各 +'+r.large+'，次要 +'+r.small+'。':
  '每項 0～'+r.max+'，合計最多 '+r.total+'（目前 '+sum+(sum>r.total?'，超過 '+(sum-r.total):'')+'）。';
 const bad=r.mode==='points'&&keys.some(x=>{const v=Number(ed[x]);return !Number.isInteger(v)||v<0||v>r.max});
 return {c,g,r,keys,cur,input:ed,cfg,same,hint,bad,sum};
}
function relicEditor(sd,k,row){
 const st=relicState(sd,k);if(!st)return '';
 const {c,r,keys,cur,input}=st,id='rl'+sd+k+idSfx;
 const fields=r.mode==='order'?[0,1,2].map(i=>'<label>'+(i===2?'次要':'主要 '+(i+1))+'<select data-relic-o="'+i+'" data-sd="'+sd+'" data-k="'+esc(k)+'"><option value="">請選擇</option>'+
   keys.map(x=>'<option value="'+x+'"'+(input[i]===x?' selected':'')+(input.includes(x)&&input[i]!==x?' disabled':'')+'>'+esc(c.labels[x])+'</option>').join('')+'</select></label>').join(''):
  keys.map(x=>'<label>'+esc(c.labels[x])+'<input type="number" inputmode="numeric" min="0" max="'+r.max+'" step="1" data-relic-s="'+x+'" data-sd="'+sd+'" data-k="'+esc(k)+'" value="'+(Number(input[x])||0)+'"></label>').join('');
 return '<div class="relic" role="group" aria-labelledby="'+id+'"><div class="relh" id="'+id+'">光武配點'+(cur?'':' <span class="down">還沒配點，這件的副屬性先不算</span>')+'</div>'+
  '<div class="relf'+(r.mode==='order'?' o3':'')+'">'+fields+'</div>'+relicFoot(st,sd,k)+'</div>';
}
function relicFoot(st,sd,k){
 const ok=st.cfg&&!st.same,why=st.same?'和目前相同':!st.cfg?(st.r.mode==='order'?'三格都要選':st.bad?'有一項超出範圍':st.sum>st.r.total?'合計超過上限':'至少要配 1 點'):'';
 return '<div class="relft"><p class="muted small" data-relic-hint aria-live="polite">'+esc(st.hint)+(why&&!st.same?'<br><span class="down">'+esc(why)+'</span>':'')+'</p>'+
  '<button type="button" class="lnk" data-relic-apply data-sd="'+sd+'" data-k="'+esc(k)+'"'+(ok?'':' disabled')+'>套用配點</button></div>';
}
// Typing in a number field: keep the field (and the caret), only redraw the hint and the button under it.
function relicTyped(t){
 const sd=t.dataset.sd,k=t.dataset.k,g=S[sd]?.pieces[k]?.gear;if(!g)return;
 if(!relicEdit||relicEdit.sd!==sd||relicEdit.k!==k||relicEdit.id!==g.id)relicEdit={sd,k,id:g.id,input:relicInput(ctx(),g)};
 if(t.dataset.relicS)relicEdit.input[t.dataset.relicS]=t.value===''?0:Number(t.value);
 else{relicEdit.input[+t.dataset.relicO]=t.value;draw();refocus=null;onScreen('[data-relic-o="'+t.dataset.relicO+'"][data-sd="'+sd+'"]')?.focus();return}
 const box=t.closest('.relic'),st=relicState(sd,k);if(!box||!st)return;
 box.querySelector('.relft').outerHTML=relicFoot(st,sd,k);
}
function applyRelic(sd,k){
 const st=relicState(sd,k);if(!st||!st.cfg||st.same)return;
 const next=M.clonePieces(S[sd].pieces);next[k]={...next[k],gear:st.c.withRelic(st.g,st.cfg)};
 remember('已改'+SIDE_NAME[sd]+'邊'+k+'的光武配點');
 S[sd].pieces=next;relicEdit=null;
 refocus=':is([data-relic-s],[data-relic-o])[data-sd="'+sd+'"][data-k="'+k+'"]';changed(hist.at(-1).msg);
}
function useRec(sd,k,id){
 const o=picksFor(sd,k)?.find(x=>x.g.id===id);if(!o||!S[sd])return;
 const next=M.clonePieces(S[sd].pieces);next[k]={gear:o.g,choice:'',melds:[...o.melds]};
 remember('已把'+SIDE_NAME[sd]+'邊的'+k+'換成 '+o.g.n+'（推薦）');
 S[sd].pieces=next;picker=null;
 changed(hist.at(-1).msg);
}
function meldEditor(sd,k,row){
 const c=ctx(),g=row.gear,m=M.meldData[g.id];if(!m||!m[0]||g.custom)return '';
 const max=m[1]?5:m[0],melds=row.melds||[],syncd=g.il>c.dutyCap();
 const one=i=>{const cur=Number(melds[i]||0),opts=c.candidateStones(g,i);
  return '<label class="ms">'+(i<m[0]?'洞 '+(i+1):'禁斷 '+(i+1))+' <select data-meld="'+i+'" data-sd="'+sd+'" data-k="'+k+'"><option value="0">未鑲嵌</option>'+
   opts.map(id=>'<option value="'+id+'"'+(id===cur?' selected':'')+'>'+esc(c.gcdGemName(id))+'</option>').join('')+(cur&&!opts.includes(cur)?'<option value="'+cur+'" selected>'+esc(c.gcdGemName(cur))+'</option>':'')+'</select></label>'};
 return '<div class="mel'+(syncd?' off':'')+'"><div class="mrow">'+Array.from({length:max},(_,i)=>one(i)).join('')+'</div></div>'+(syncd?'<div class="melnote">同步後不生效，沒算進數值</div>':'');
}
// 搜尋結果的孔數：「2 孔」，能禁斷再加「・可禁斷」；同步後孔位不生效的寫「孔位同步後不生效」。
function socketText(c,g){
 const m=M.meldData[g.id];if(!m||!m[0])return '・沒有孔';
 if(g.il>c.dutyCap())return '・'+m[0]+' 孔（同步後不生效）';
 return '・'+m[0]+' 孔'+(m[1]?'・可禁斷':'');
}
function candidates(k,q){
 const c=ctx(),kind=core.gearKind(k),words=core.searchKey(q);
 return c.catalog.filter(g=>g.slot===kind&&!g.custom&&core.verifiedTwGear(g)&&(!words||core.searchKey(g.n).includes(words)||String(g.il).includes(words)))
  .sort((a,b)=>b.il-a.il||a.id-b.id);
}
function pickerHTML(sd,k){
 const target=sd==='R'&&!!S.L,c=ctx(),cur=S[sd].pieces[k]?.gear?.id,recs=target?null:picksFor(sd,k);
 // 推薦 first when the set is complete (the list then has something to keep); 全部 = every item, searchable.
 // The target side (right, with a left set to compare) has no 推薦: recommendations are made on the left, against it.
 const view=target?'all':picker.view||(recs?'picks':'all');
 const tabs=target?'':'<div class="ptabs" role="group" aria-label="清單">'+[['picks','推薦'],['all','全部']].map(([v,t])=>
  '<button type="button" data-pview="'+v+'" aria-pressed="'+(view===v)+'">'+t+'</button>').join('')+'</div>';
 const head='<div class="picker" role="group" aria-label="'+SIDE_NAME[sd]+'邊'+k+'：選裝備">'+tabs;
 if(view==='picks'){
  const gcd=mx(S[sd])?.gcd;
  return head+'<div class="plist">'+(!recs?'<p class="muted small">整套 '+c.slots.length+' 格都有裝備後，才排得出推薦（要保持整套的 GCD）。先用「全部」選。</p>':
   !recs.length?'<p class="muted small">沒有 GCD 維持'+(gcd?' '+gcd.toFixed(2):'')+'、單擊又更高的單件。這件已經是這格最好的選擇；要換速度請用「配到目標速度」。</p>':
   (ownPieceOf(sd,k,cur)?'<p class="muted small pick-src">這件是本站建議配裝的選擇。'+ownMealNote(sd,gcd?' '+gcd.toFixed(2):'')+'差距小的照建議配裝穿就好。</p>':
    M.presetPiece(c,k,cur)?'<p class="muted small pick-src">這件是推薦配裝原表的選擇。下面是本站只算單擊傷害、GCD 維持'+(gcd?' '+gcd.toFixed(2):'')+' 時更高的單件；原表可能另有考量，差距小的照原表穿就好。</p>':
    '<p class="muted small">GCD 維持'+(gcd?' '+gcd.toFixed(2):'')+'、單擊更高的單件，好的在前；換上會一起鑲好魔晶石。</p>')+
   recs.map(o=>'<button type="button" data-rec="'+o.g.id+'" data-sd="'+sd+'" data-k="'+esc(k)+'">'+icon(o.g)+'<span><b>'+esc(o.g.n)+'</b><small>i'+o.g.il+(o.g.il>c.dutyCap()?' → 同步 i'+c.dutyCap():'')+(o.source?'・'+esc(o.source):'')+'</small>'+
    '<small><span class="up">▲ '+esc(M.gainText(o))+'</span>'+(o.stones?'・'+esc(o.stones):'')+'</small></span></button>').join(''))+'</div></div>';
 }
 const list=candidates(k,picker.q);
 return head+'<label class="pl">搜尋名稱或品級<input type="search" id="pickQ'+idSfx+'" class="pickq" value="'+esc(picker.q||'')+'" autocomplete="off"></label>'+
  '<div class="plist">'+list.slice(0,40).map(g=>'<button type="button" data-gear="'+g.id+'" data-sd="'+sd+'" data-k="'+k+'"'+(g.id===cur?' aria-current="true"':'')+'>'+icon(g)+'<span><b>'+esc(g.n)+'</b><small>i'+g.il+(g.il>c.dutyCap()?' → 同步 i'+c.dutyCap():'')+'・'+esc(c.itemRoute(g).short||'')+socketText(c,g)+'</small></span></button>').join('')+
  (list.length>40?'<p class="muted small">還有 '+(list.length-40)+' 件，請輸入名稱縮小範圍。</p>':'')+(!list.length?'<p class="muted small">沒有符合的裝備。</p>':'')+'</div></div>';
}

// ---- empty side: sources, or generate it from the other side with a target GCD
// The left side is "what I wear now": empty, it leads with bringing that in (a screenshot of the game's gear window, or
// a code from the old 配裝健檢 or a share link); every other source is still there, one entry each, below it.
const LEAD=['photo','shelf','manual'];
function emptyCol(sd){
 const o=other(sd),from=S[o],c=ctx(),src=sources(sd),srcBtn=([a,t,note,off],cls)=>'<button type="button"'+(cls?' class="'+cls+'"':'')+' data-src="'+a+'" data-sd="'+sd+'"'+(off?' disabled':'')+'>'+esc(t)+(note?'<small>'+esc(note)+'</small>':'')+'</button>';
 let h;
 if(sd==='L'){
  // The left side is 我的裝備 (第 12 批 乙): one main way in (the screenshot, kept on this device), then 我的配裝 and
  // picking by hand; the rest (pasting a code, a site set …) under 或者.
  const lead=src.filter(x=>LEAD.includes(x[0])).sort((a,b)=>LEAD.indexOf(a[0])-LEAD.indexOf(b[0])),rest=src.filter(x=>!LEAD.includes(x[0]));
  const lab={photo:['放我的裝備截圖','遊戲裡打開裝備畫面截圖；在這台裝置上讀，讀好會自動存在這台裝置'],shelf:['從我的配裝選',''],manual:['自己選','一格一格選']};
  h='<div class="emptycol lead"><h3>左邊放你的裝備</h3>'+parkedLine()+'<p class="small">'+(S.R?'右邊是目標（'+esc(S.R.name)+'）。':'')+'放上你現在穿的，就會列出還差哪幾件、去哪拿。</p>'+
   '<div class="srcs leadsrcs">'+lead.map((x,i)=>srcBtn([x[0],...(lab[x[0]]||[x[1],x[2]]),x[3]],i?'':'primary')).join('')+'</div>'+
   (rest.length?'<p class="small muted orsrc">或者：</p><div class="srcs restsrcs">'+rest.map(x=>srcBtn(x,'')).join('')+'</div>':'')+sidePanel(sd);
 }else h='<div class="emptycol"><h3>'+SIDE_NAME[sd]+'邊放什麼？</h3><p class="muted small">兩邊各自選來源；例如兩邊都選「'+presetWord()+'」的不同套，就能直接比。</p><div class="srcs">'+
  src.map(x=>srcBtn(x,'')).join('')+'</div>'+sidePanel(sd);
 // 設目標 GCD 從另一邊配出來 makes a set, not your gear: offered on the right side only (the left is 我的裝備).
 if(from&&sd==='R'){
  const ok=M.full(c,M.wearable(c,from.pieces))&&!c.slots.some(k=>from.pieces[k]?.gear?.simulated);
  const top=Math.round(c.teaGcd({})*100),opts=Array.from({length:21},(_,i)=>((top-i)/100).toFixed(2));
  const cur=ok?mx(from).gcd.toFixed(2):'',ref=(()=>{try{return c.teaGcd(c.selectedGoal().values).toFixed(2)}catch{return ''}})();
  const def=opts.includes(goal.t)?goal.t:opts.includes(ref)&&ref!==cur?ref:opts.find(x=>x!==cur);
  h+='<div class="goal"><b>或設目標 GCD，從'+SIDE_NAME[o]+'邊配出來</b>'+
   (ok?'<label>目標 GCD <select id="goalT'+idSfx+'" class="goalt">'+opts.map(x=>'<option'+(x===def?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
    '<button type="button" class="btn primary" data-act="gen" data-sd="'+sd+'"'+(goal.busy?' disabled':'')+'>'+(goal.busy?'配裝中…':'從'+SIDE_NAME[o]+'邊配出來')+'</button>'+
    '<div class="small muted">'+SIDE_NAME[o]+'邊現在 '+UI.tag('duty')+' '+cur+'</div>':
    '<div class="small muted">'+SIDE_NAME[o]+'邊要先選齊整套，不能有屬性示例'+(Object.keys(badOf(o)).length?'或穿不上的裝備':'')+'。</div>')+
   (goal.msg?'<div class="msg" role="status">'+esc(goal.msg)+'</div>':'')+
   (goal.closest?'<button type="button" class="btn" data-act="useClosest" data-sd="'+sd+'">改用最接近的 GCD '+goal.closest.metrics.gcd.toFixed(2)+'</button>':'')+'</div>';
 }
 return h+'</div>';
}

// ---- slot rows, compared like WinMerge: a row that differs gets the diff background on the whole row, and inside it
// only the cell that really differs gets the stronger one — the item name when the piece differs, the one materia that
// differs when only materia do. Rows that are the same look normal. The words 不同 / 魔晶石不同 stay (not colour alone).
const STONE_SHORT=k=>({c:'暴擊',h:'直擊',t:'信念',s:'速度',n:'堅韌',p:'信仰',d:'主屬',w:'攻擊'})[k]||'其他';
function diffKind(k){
 if(!S.L||!S.R)return '';const a=S.L.pieces[k],b=S.R.pieces[k];
 if(M.samePiece(a,b))return '';
 // 等效: names (or materia) differ, stats after sync are the same — this slot already meets the target.
 if(!BAD.get(a)&&!BAD.get(b)&&M.equivPiece(ctx(),a,b))return 'eq';
 if(a?.gear&&b?.gear&&a.gear.id===b.gear.id&&JSON.stringify(a.gear.relicConfig||null)===JSON.stringify(b.gear.relicConfig||null))return 'meld';
 return 'gear';
}
// Materia as short words ('暴擊', '直擊'), each marked when the other side has a different one in that socket.
function meldChips(c,row,oth,mark){
 const g=row?.gear,ms=(row?.melds||[]).map(Number);if(!g||!ms.some(Boolean))return '';
 const off=g.il>c.dutyCap(),om=(oth?.melds||[]).map(Number);
 return '<span class="mcs'+(off?' off':'')+'">'+ms.map((id,i)=>{if(!id)return '';const k=data.stones[id]?.[0],hit=mark&&om[i]!==id;
  return '<span class="mc s-'+(k||'x')+(hit?' hit':'')+'"'+(hit?' title="這一顆和另一邊不同"':'')+'>'+STONE_SHORT(k)+(hit?'<span class="sr">（和另一邊不同）</span>':'')+'</span>'}).join('')+(off?'<span class="sr">（同步後不生效）</span>':'')+'</span>';
}
// One side's piece in a compared row. mirror: the left side's text is right-aligned with the icon toward the middle.
function cell(sd,k,kind){
 const c=ctx(),row=S[sd].pieces[k],g=row?.gear,oth=S[other(sd)].pieces[k];
 if(!g)return '<div class="it empty'+(sd==='L'?' mir':'')+'">未選</div>';
 const bad=BAD.get(row),cap=c.dutyCap();
 const name='<span class="n'+(kind==='gear'?' hit':'')+'" title="'+esc(g.n)+'">'+(bad?'<s>'+esc(g.n)+'</s>':esc(g.n))+'</span>';
 const meta=bad?'<span class="badw">'+esc(bad)+'，沒算進總計</span>':(g.simulated?'同步屬性示例':'i'+g.il+(g.il>cap?' → 同步 i'+cap:''))+' '+meldChips(c,row,oth,kind==='meld');
 return '<div class="it'+(sd==='L'?' mir':'')+(bad?' bad':'')+'">'+icon(g)+'<span class="tx">'+name+'<span class="m">'+meta+'</span></span></div>';
}
// Which materia differ, in words: '第 2 顆：暴擊 → 直擊'.
function meldDiffText(k){
 const a=(S.L.pieces[k]?.melds||[]).map(Number),b=(S.R.pieces[k]?.melds||[]).map(Number),n=Math.max(a.length,b.length),out=[];
 for(let i=0;i<n;i++)if((a[i]||0)!==(b[i]||0))out.push('第 '+(i+1)+' 顆：'+(a[i]?STONE_SHORT(data.stones[a[i]]?.[0]):'空')+' → '+(b[i]?STONE_SHORT(data.stones[b[i]]?.[0]):'空'));
 return out.join('、');
}
// The words of a 等效 slot: the tag, and why it counts as done.
function eqWhy(k){const a=S.L?.pieces[k]?.gear,b=S.R?.pieces[k]?.gear;return a&&b&&a.id===b.id?'魔晶石不同、同步後屬性一樣':'名稱不同、屬性一樣'}
const eqTag=k=>'<span class="dtag eq">等效</span><small class="eqw">'+eqWhy(k)+'</small>';
function eqCount(){return S.L&&S.R?ctx().slots.filter(k=>diffKind(k)==='eq').length:0}
function rowsSummary(ds,total,undo){
 const eq=eqCount(),done=total-ds;
 return '<div class="rsum'+(undo?' pin':'')+'">'+(undo?undoBtn():'')+'<span><b>'+total+' 格：'+done+' 格已達目標'+(eq?'（含 '+eq+' 格等效）':'')+'、'+ds+' 格還不同</b></span><label class="tg"><input type="checkbox" data-act="only" '+(only?'checked':'')+'> 只看差異</label>'+
  (only&&total>ds?'<span class="hidn" role="status">已隱藏 '+done+' 格'+(eq?'相同或等效':'相同')+' <button type="button" class="lnk sm" data-act="showAll">顯示全部</button></span>':'')+
  '<span class="rhint">點裝備可換裝、找平替</span><span class="rnote muted">中間寫的是：左邊換成右邊那件的影響</span></div>';
}

// ---- desktop
function genSide(){return S.R?.kind==='gen'&&S.R.steps?S.R:S.L?.kind==='gen'&&S.L.steps?S.L:null}
function order(){const ks=ctx().view,st=genSide()?.steps;return st?[...st.filter(k=>ks.includes(k)),...ks.filter(k=>!st.includes(k))]:ks}
function stepNo(k){const st=genSide()?.steps;return st?st.indexOf(k)+1:0}
// Right after clearing a side, the 復原 sits in that side's head (where the set was), so the bar does not show a second one.
const undoable=()=>hist.length>0;
function statusLine(){return status&&!(hist.length&&hist.at(-1).msg===status)?'<span class="stmsg" role="status">'+esc(status)+'</span>':''}
function drawDesk(){
 const c=ctx(),both=S.L&&S.R,ds=diffs();
 // With both sides the 上一步 sits in the list's pinned head; with one side, in the bar on top (pinned too).
 const st=statusLine()+(both?'':undoBtn());
 $('bar').className=both?'bar grid4':'bar'+(st?' bar1':'');
 $('bar').innerHTML=st?'<div class="bs1" aria-live="polite">'+st+'</div>':'';
 if(!both){
  const col=sd=>S[sd]?'<div>'+sidePanel(sd)+'<div class="rows">'+c.view.map(k=>{const on=sel===k;return '<div class="r1" data-sel="'+k+'" aria-current="'+on+'"><div class="r1h"><span class="slot"><b>'+esc(k)+'</b></span>'+item(S[sd].pieces[k])+'</div>'+(on?'<div class="detail">'+detailSide(sd,k,false)+'</div>':'')+'</div>'}).join('')+'</div></div>':emptyCol(sd);
  $('desk').innerHTML='<div class="solo">'+col('L')+'<div></div>'+col('R')+'</div>';return;
 }
 const gen=genSide();
 let h=sidePanel('L')||sidePanel('R')?'<div class="grid4 panels"><div>'+sidePanel('L')+'</div><div></div><div>'+sidePanel('R')+'</div></div>':'';
 if(gen)h+='<p class="genmsg">'+(gen===S.R?'右':'左')+'邊換 '+gen.steps.length+' 處，照編號換。</p>';
 // 找平替 is in the panel a row opens (one entry; 第 12 批 took the second one off each row). All slots different: the
 // heavy fill and 12 「不同」 say nothing the head's 「12 格還不同」 does not (class alldiff, lighter; the edge stays).
 h+='<div class="rows cmp'+(ds.length===c.slots.length?' alldiff':'')+'">'+rowsSummary(ds.length,c.slots.length,true)+order().map(k=>{
  const kind=diffKind(k),d=isDiff(kind),eq=kind==='eq';if(only&&!d&&sel!==k)return '';const n=stepNo(k),on=sel===k,lb=esc(k),hasL=!!S.L.pieces[k]?.gear,hasR=!!S.R.pieces[k]?.gear;
  const tag=eq?eqTag(k):kind==='meld'?'<span class="dtag">魔晶石不同</span>':kind?'<span class="dtag">不同</span>':'';
  const eff=eq?'<span class="eqt">＝ 等效</span>':!d?'<span class="same">＝ 相同</span>':!hasR?'<span class="muted">右邊這格還沒選</span>':effect(k,S.L,S.R);
  const why=kind==='meld'?'<div class="mdiff">同裝備・'+esc(meldDiffText(k))+'</div>':'';
  const btn=(to,ok,arrow,lab)=>ok?'<button type="button" class="ib" aria-label="'+lab+'" title="'+lab+'" data-copy="'+k+'" data-to="'+to+'">'+arrow+'</button>':'<span class="ib0"></span>';
  return '<div class="r '+(d?'diff':eq?'eqv':'same')+'" data-sel="'+k+'" aria-current="'+on+'"><div class="grid4">'+cell('L',k,kind)+
   '<div class="mid"><div class="slot">'+(n?'<span class="step">'+n+'</span>':'')+'<b>'+lb+'</b>'+tag+'</div>'+
   '<div class="eff">'+(d?btn('L',hasR,'←','把右邊的'+lb+'套用到左邊'):'')+'<span class="efft">'+eff+'</span>'+(d?btn('R',hasL,'→','這格不換：右邊（目標）的'+lb+'改用左邊這件'):'')+'</div>'+why+
'</div>'+
   cell('R',k,kind)+'</div>'+
   (on?'<div class="detail grid4">'+detailSide('L',k,false)+'<div class="slot c"><b>'+lb+'</b><br>詳細<br><button type="button" class="lnk sm" data-act="close">收起</button></div>'+detailSide('R',k,false)+'</div>':'')+'</div>'}).join('')+'</div>';
 $('desk').innerHTML=h;
}

// ---- mobile: fixed numbers on top, swipe between the two sets, one shared sheet for details
function pane(sd,i){
 const s=S[sd],c=ctx(),o=other(sd),nm=SIDE_NAME[sd],both=S.L&&S.R;
 // The side's actions (換來源, 這套, ⇥／⇤, 清空) and their 復原 lines are in the pinned area (mtools), not here: one entry
 // each, and they stay reachable however far the list is scrolled.
 if(!s)return '<div class="paneh"><span class="who">'+nm+'邊（'+(i+1)+'／2）<br><b>還空著</b></span></div>'+emptyCol(sd);
 const ds=both?diffs().length:0;
 return '<div class="paneh"><span class="who">'+nm+'邊（'+(i+1)+'／2）'+modTag(sd)+'<b class="pnm">'+esc(s.name)+'</b><span class="src">'+fromTag(s)+esc(s.src)+'</span>'+whoLine(sd)+meldLine(sd)+staleLine(sd)+(sd==='L'?parkedLine():'')+saveRow(sd)+'</span></div>'+sidePanel(sd)+
  (both?rowsSummary(ds,c.slots.length).replace('左邊換成右邊那件的影響','換成'+SIDE_NAME[o]+'邊那件的影響'):'')+
  '<div class="list'+(both&&ds===c.slots.length?' alldiff':'')+'">'+(both?order():c.view).map(k=>{const kind=both?diffKind(k):'',d=isDiff(kind),eq=kind==='eq';if(both&&only&&!d&&sel!==k)return '';const n=stepNo(k);
   const oth=both&&(d||eq)?S[o].pieces[k]:null,og=oth?.gear;
   const otherLine=d?'<span class="oth">'+SIDE_NAME[o]+'邊：'+(og?(kind==='meld'?'同一件・'+esc(meldDiffText(k)):'<span class="hit">'+esc(og.n)+'</span>'):'還沒選')+'</span>':
    eq&&og?'<span class="oth">'+SIDE_NAME[o]+'邊：'+esc(og.n)+'</span>':'';
   return '<button type="button" class="sb '+(both?(d?'diff':eq?'eqv':'same'):'')+'" data-sel="'+k+'" aria-current="'+(sel===k)+'"><span class="slot">'+(n?'<span class="step">'+n+'</span>':'')+esc(k)+(d?'<span class="dtag">'+(kind==='meld'?'魔晶石不同':'不同')+'</span>':eq?eqTag(k):'')+'</span><span>'+
    (both?cell(sd,k,kind).replace('<div class="it mir','<div class="it').replace(/^<div/,'<span').replace(/<\/div>$/,'</span>'):item(s.pieces[k],'','span'))+otherLine+(d?'<span class="ef">換'+SIDE_NAME[o]+'邊的：'+effect(k,s,S[o])+'</span>':'')+'</span></button>'}).join('')+'</div>';
}
// Phones: the actions of the side being looked at, pinned under the 左／右 switcher (the pane heads scroll away under
// the pinned summary). Swiping to the other side redraws this row for that side.
function mtools(){const sd=side===0?'L':'R',t=S[sd]?headTools(sd):'',msg=appliedLine('L')+appliedLine('R')+clearedLine('L')+clearedLine('R');  // either side: they name it, and 復原 must not vanish
 return t||msg?'<div class="mtools" role="group" aria-label="'+SIDE_NAME[sd]+'邊這套的動作"><span class="mlab">'+SIDE_NAME[sd]+'邊</span>'+t+msg+'</div>':''}
// Phones: 未儲存 on the pinned 左／右 switch too, so it shows however far the page is scrolled.
function unsaved(sd){const s=S[sd];return s?.kind==='saved'&&s.edited?'<span class="unsv">● 未儲存</span>':''}
function drawMobile(){
 const c=ctx(),both=S.L&&S.R,ds=diffs(),nm=sd=>S[sd]?esc(S[sd].name):'還空著・選來源或設目標';
 {const t=summary(true),m=$('msum');m.innerHTML=t;m.hidden=!t}
 $('mtop').innerHTML=summary('line')+'<div class="sw" role="group" aria-label="切換看哪一邊"><button type="button" data-side="0" aria-label="看左邊：'+nm('L')+(side===0?'（目前在看）':'')+(unsaved('L')?'，未儲存':'')+'" aria-pressed="'+(side===0)+'"><b>左'+unsaved('L')+'</b><span>'+nm('L')+'</span></button>'+
  (both?'<button type="button" class="swapm" data-act="swap" aria-label="左右兩套互換">⇄</button>':'')+'<button type="button" data-side="1" aria-label="看右邊：'+nm('R')+(side===1?'（目前在看）':'')+(unsaved('R')?'，未儲存':'')+'" aria-pressed="'+(side===1)+'"><b>右'+(cmp()?'<span class="basetag">目標</span>':'')+unsaved('R')+'</b><span>'+nm('R')+'</span></button></div>'+
  '<div class="swmeta"><span class="pips" aria-hidden="true"><i class="'+(side===0?'on':'')+'"></i><i class="'+(side===1?'on':'')+'"></i></span><span>'+(both?ds.length+'／'+c.slots.length+' 件不同・左右滑動切換':'左右滑動也能切換')+'</span>'+
'</div>'+'<div class="mundo">'+undoBtn()+'</div>'+mtools()+(statusLine()?'<div class="mstatus">'+statusLine()+'</div>':'');
 idSfx='M';
 try{drawMobileInner(c,both)}finally{idSfx=''}
 UI.refresh();
}
function drawMobileInner(c,both){
 $('p0').innerHTML=pane('L',0);$('p1').innerHTML=pane('R',1);
 const sh=$('sheet');
 if(!isMobile()){sh.hidden=true;$('bcPage').classList.remove('sheet-open');return}
 if(OPEN){
  const A=S.L&&mx(S.L),B=S.R&&mx(S.R);
  sh.hidden=false;
  sh.innerHTML='<div class="sh"><b>'+M.statName(c,OPEN)+'<small>左右組成・在看'+(side===0?'左':'右')+'邊</small></b><button type="button" data-act="sprev" aria-label="上一個屬性">↑</button><button type="button" data-act="snext" aria-label="下一個屬性">↓</button><button type="button" class="shx" data-act="sclose" aria-label="關閉組成">關閉 ✕</button></div><div class="two"><div class="'+(side===0?'on':'')+'"><div class="lab">左</div>'+breakdown(A,OPEN)+'</div><div class="'+(side===1?'on':'')+'"><div class="lab">右'+(cmp()?'（目標）':'')+'</div>'+breakdown(B,OPEN)+'</div></div><p class="keynote">'+keyNote()+'</p>';
  $('bcPage').classList.add('sheet-open');
 }else if(sel&&(S.L||S.R)){
  const n=stepNo(sel),d=both&&isDiff(diffKind(sel));
  sh.hidden=false;
  sh.innerHTML='<div class="sh"><b>'+(n?'<span class="step">'+n+'</span>':'')+esc(sel)+'<small>左右對照・在看'+(side===0?'左':'右')+'邊</small></b><button type="button" data-act="prev" aria-label="上一件">↑</button><button type="button" data-act="next" aria-label="下一件">↓</button><button type="button" class="shx" data-act="close" aria-label="關閉對照">關閉 ✕</button></div>'+
      (both?(d?'<div class="eff">左換成右邊的：'+effect(sel,S.L,S.R)+'</div><div class="acts">'+(S.R.pieces[sel]?.gear?'<button type="button" data-copy="'+sel+'" data-to="L">← 用右邊的</button>':'<span></span>')+(S.L.pieces[sel]?.gear?'<button type="button" data-copy="'+sel+'" data-to="R" aria-label="這格不換：右邊（目標）改用左邊這件">這格不換 →</button>':'')+'</div>':diffKind(sel)==='eq'?'<div class="eff eqt">等效：'+eqWhy(sel)+'</div>':'<div class="eff same">兩邊相同</div>'):'')+
   '<div class="two">'+detailSide('L',sel,side===0)+detailSide('R',sel,side===1)+'</div>'+(both?findAltHTML(sel):'');
  $('bcPage').classList.add('sheet-open');
 }else{sh.hidden=true;$('bcPage').classList.remove('sheet-open')}
 // A slot just opened: its row stays in sight between the pinned top and the sheet (the sheet says the slot and side too).
 // Measured again for a few frames: scrolling can pin the summary (and shrink it), which moves the row again.
 if(sel&&!sh.hidden&&sel!==shownSel){const fit=n=>{const cur=onScreen('.pane .sb[aria-current=true]');if(!cur||sh.hidden)return;
  // where the pinned area ends once it is pinned (it may still be scrolling with the page): nav offset + its height
  const pin=doc.querySelector('.mtop'),gn=parseFloat(root.getComputedStyle(doc.documentElement).getPropertyValue('--gn-off'))||0;
  const r=cur.getBoundingClientRect(),top=gn+(pin?pin.getBoundingClientRect().height:0)+4,bottom=sh.getBoundingClientRect().top-4;
  const dy=r.bottom>bottom?Math.min(r.bottom-bottom,r.top-top):r.top<top?r.top-top:0;
  if(Math.abs(dy)>1){root.scrollBy(0,dy);if(n>0)requestAnimationFrame(()=>fit(n-1))}};
  requestAnimationFrame(()=>fit(4))}
 shownSel=sh.hidden?null:sel;
}

// ---- conditions row
// Food: the menu picks the meal (each with the two stats it adds), the switch next to it says whether it counts.
// Off keeps the pick (greyed out) so turning it on again brings the same meal back. bis-set.html draws the same control.
function foodCtl(){
 const {def,list}=M.mealOptions(duty,job),cur=M.mealFor(duty,job,mealPick);
 if(!def&&!list.length)return '<span class="food muted">食物：這個副本沒有可選的食物</span>';
 const opts=(def?'<option value=""'+(mealPick===''?' selected':'')+'>'+esc(M.foodName(def))+'（預設）</option>':'')+
  list.map(m=>'<option value="'+m.id+'"'+(mealPick===String(m.id)?' selected':'')+'>'+esc(M.foodName(m))+'</option>').join('');
 return '<span class="food'+(foodOn?'':' off')+'"><label><span class="fl">食物</span><select data-act="meal" aria-label="食物（兩邊同一餐）'+(foodOn?'':'，目前不套用')+'"'+(foodOn?'':' disabled')+'>'+opts+'</select></label>'+
  UI.foodSwitch(foodOn,cur?M.foodName(cur):'')+'</span>'+mealNoteHTML();
}
// After a BiS 推薦配裝 set put its meal on: which set, what was on before, and one 改回 (the set stays).
function mealNoteHTML(){
 if(!mealNote||!foodOn&&!mealNote.quick)return '';
 return '<span class="cleared mealnote" role="status">'+(mealNote.quick?(foodOn?'已換成「我該換什麼」用的食物':'已照「我該換什麼」不套用食物'):'已換成「'+esc(mealNote.set)+'」原表的食物')+'・原本'+(mealNote.was.on?'：'+esc(mealNote.was.name):'不套用食物')+
  ' <button type="button" class="lnk sm" data-act="mealBack">改回</button></span>';
}
function drawCond(){
 const c=ctx(),{def,list:meals}=M.mealOptions(duty,job);
 const cap=c.dutyCap();
 $('cond').innerHTML='<label>職業 <select data-act="job">'+JOBS.map(j=>'<option value="'+j+'"'+(j===job?' selected':'')+'>'+esc(core.profiles[j].name)+'</option>').join('')+'</select></label>'+
  '<label>副本 <select data-act="duty">'+DUTY_KEYS.map(d=>'<option value="'+d+'"'+(d===duty?' selected':'')+'>'+esc(core.duties[d][0])+'</option>').join('')+'</select></label>'+
  '<span class="muted cap">'+UI.withTip(UI.ICON.duty+(Number.isFinite(cap)?'同步 i'+cap:'不同步'),{h:Number.isFinite(cap)?'進本同步到 i'+cap:'零式不同步裝等',lines:[{t:Number.isFinite(cap)?'Lv.'+core.duties[duty][1]+'，高於 i'+cap+' 的裝備會壓下來':'用裝備原本的裝等算'}]},{cls:'bui-st bui-st-duty'})+'</span>'+
  foodCtl();
}

function draw(){
 const keep=doc.activeElement?.id;markBad();
 drawCond();drawTeam();drawNear();
 $('heads').innerHTML=head('L')+'<div class="swapc">'+(S.L&&S.R?'<button type="button" class="lnk" data-act="swap" aria-label="左右兩套互換">⇄ 左右互換</button>':'')+'</div>'+head('R');
 $('deskSum').innerHTML=summary(false);
 drawDesk();drawMobile();
 if(/^pickQM?$/.test(keep||'')){const q=$(liveId('pickQ'));if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}}
 else if(/^pasteBoxM?$/.test(keep||''))$(liveId('pasteBox'))?.focus();
 else if(refocus){const rf=refocus==='#pickQ'||refocus==='#pasteBox'?'#'+liveId(refocus.slice(1)):refocus;
  const el=onScreen(rf)||(refocus==='#pickQ'?onScreen('.picker [data-pview][aria-pressed=true]'):null)||(refocus.startsWith('[data-copy')?onScreen('.undoB'):null);focusVisible(el);}
 refocus=null;UI.refresh();
 // The name box opens with the name filled in and selected: typing replaces it, Enter keeps it.
 const nb=doc.activeElement;if(nb?.matches?.('[data-name-input]')&&!nb.dataset.sel){nb.dataset.sel='1';nb.select()}
}

// ---- actions
function startSide(sd,s,msg){only=false;remember(msg);S[sd]=s;if(cleared?.sd===sd)cleared=null;if(naming?.sd===sd)naming=null;if(conflict?.sd===sd)conflict=null;goal={t:'',msg:'',busy:false,closest:null};presetMenu=null;savedMenu=null;paste=null;picker=null;changed(msg);}
function copyOne(k,to){
 const from=other(to),r=M.copyPiece(ctx(),S[from].pieces,S[to].pieces,k);
 if(r.error){status=r.error;draw();return}
 remember('已把'+k+'從'+SIDE_NAME[from]+'邊套用到'+SIDE_NAME[to]+'邊');
 S[to].pieces=r.pieces;refocus='[data-copy="'+k+'"][data-to="'+to+'"]';changed(hist.at(-1).msg);
}
function copyAll(to){
 const from=other(to),ds=anyDiffs();if(!ds.length)return;
 remember('已把'+SIDE_NAME[from]+'邊全部套用到'+SIDE_NAME[to]+'邊');
 S[to].pieces=M.clonePieces(S[from].pieces);changed(hist.at(-1).msg);return true;
}
function pickGear(sd,k,id){
 const c=ctx(),g=c.catalog.find(x=>x.id===id);if(!g)return;
 const next=M.clonePieces(S[sd].pieces);next[k]={gear:g,choice:'',melds:[]};
 const clash=c.uniqueRingConflict(k,g,next);if(clash){status='這枚戒指是唯一裝備，'+clash+'已經戴了同一枚。';draw();return}
 remember('已把'+SIDE_NAME[sd]+'邊的'+k+'換成 '+g.n);
 S[sd].pieces=next;picker=null;
 // Picking a set by hand: move on to the next empty slot, so a whole set is picked in one go.
 if(S[sd].kind==='manual'){const nx=c.view.find(x=>!next[x]?.gear);if(nx){sel=nx;picker={sd,k:nx,q:''};refocus='#pickQ';}}
 changed(hist.at(-1).msg);
}
function setMeld(sd,k,i,id){
 const row=S[sd].pieces[k];if(!row)return;
 remember('已改'+SIDE_NAME[sd]+'邊'+k+'的魔晶石');
 const next=M.clonePieces(S[sd].pieces),ms=next[k].melds,safe=M.meldData[row.gear.id]?.[0]||0;while(ms.length<=i)ms.push(0);ms[i]=id;
 // An overmeld socket cannot stay filled after an earlier socket is emptied.
 if(!id)for(let j=Math.max(i+1,safe);j<ms.length;j++)ms[j]=0;
 while(ms.length&&!ms.at(-1))ms.pop();
 S[sd].pieces=next;refocus='[data-meld="'+i+'"][data-sd="'+sd+'"]';changed(hist.at(-1).msg);
}
function doPaste(sd,switchTo,btn){
 if(switchTo&&paste?.other){
  const b=paste.build,want=paste.other;switchContext(want.d,want.j);
  const d=ctx().hydrateBuild(b);if(!d){paste={sd,msg:'這段配裝碼裡有這一頁不認得的裝備或魔晶石。'};draw();return}
  startSide(sd,{name:b.n,kind:'code',src:'配裝碼',edited:0,pieces:d.pieces},'已切到 '+core.duties[want.d][0]+'・'+core.profiles[want.j].name+'，並用配裝碼帶入'+SIDE_NAME[sd]+'邊');return;
 }
 const raw=(btn?.closest('.panelbox')?.querySelector('.pastebox')||$(liveId('pasteBox')))?.value||'';
 const r=M.readCode(ctx(),raw);
 if(r.error){paste={sd,msg:r.error,raw};draw();return}
 if(r.other){paste={sd,raw,build:r.build,other:r.other,msg:'這段配裝碼是 '+core.duties[r.other.d][0]+'・'+core.profiles[r.other.j].name+' 的，現在比的是 '+core.duties[duty][0]+'・'+core.profiles[job].name+'。'};draw();return}
 startSide(sd,{name:r.build.n,kind:'code',src:'配裝碼',edited:0,pieces:r.pieces},'已用配裝碼帶入'+SIDE_NAME[sd]+'邊');
}
// A set from 我的配裝 on one side: its unsaved edit, if it has one, comes with it (still marked 未儲存).
function useSaved(sd,id,msg){
 const e=B?.entry(id);
 if(!e){status='找不到這套，可能剛在另一個分頁刪掉了。';draw();return false}
 const c=ctx(),d=e.build.p?.length?c.hydrateBuild(e.build):{pieces:{}};
 if(!d){status='這套裡有這一頁不認得的裝備或魔晶石，沒有帶入。';draw();return false}
 const s=linkSaved({name:e.build.n,kind:'saved',src:'',from:okFrom(e.src),savedId:e.id,edited:0,pieces:M.clonePieces(d.pieces)});
 startSide(sd,s,msg||'已把「'+e.build.n+'」放到'+SIDE_NAME[sd]+'邊'+(B.draft(e.id)?'（含還沒存的改動）':''));
 B.setLast(duty,job,e.id);return true;
}
// Put a set from the drawer. Opened from a side: that side. From the tab: the empty side, or ask in its row which one to
// replace when both have a set. Another duty or job: switch to it first (the gear list is per job). Replacing a side
// loses nothing: its unsaved edit stays in 未儲存的改動, and 復原 brings the side back.
function putEntry(id,sd){
 const e=B?.entry(id);if(!e)return {error:'找不到這套。'};
 if(e.build.d!==duty||e.build.j!==job){switchContext(e.build.d,e.build.j);status='已切到 '+core.duties[duty][0]+'・'+core.profiles[job].name}
 if(!sd){if(!S.L)sd='L';else if(!S.R)sd='R';else return {ask:true}}
 const was=S[sd]?.kind==='saved'&&S[sd].edited&&S[sd].savedId!==id?S[sd].name:'';
 if(!useSaved(sd,id))return {error:status};
 if(was){status='已把「'+e.build.n+'」放到'+SIDE_NAME[sd]+'邊。「'+was+'」的改動留在「未儲存的改動」';draw()}
 side=sd==='L'?0:1;return {sd};
}
const todayName=()=>{const d=new Date();return core.duties[duty][0]+'・'+core.profiles[job].name+'・'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const GENERIC=new Set(['手動選裝','截圖辨識','目前身上裝備']);
// Where a set came from, kept on it for good.
function srcOf(s){
 if(s.from)return {...s.from};
 if(s.kind==='gen')return {k:'rn'};
 if(s.kind==='photo')return {k:'shot'};
 if(s.name==='固定團的畢業目標')return {k:'team'};
 if(s.kind==='code')return {k:'share'};
 return null;
}
let naming=null;    // {sd, mode:'new'|'asNew', value}: the name box, in place on that side, filled in already
let conflict=null;  // {sd}: 存回 found the set changed in another tab since this edit began
// 存成一套 / 另存一套: the name box opens right there with a name filled in; Enter saves.
function saveAs(sd){
 const s=S[sd];if(!s||!B)return;
 if(!ctx().slots.some(k=>s.pieces[k]?.gear)){status='這邊還沒有裝備，先放一件再存。';draw();return}
 const mode=s.kind==='saved'?'asNew':'new',base=s.kind==='saved'?s.name:GENERIC.has(s.name)?todayName():s.name;
 naming={sd,mode,value:B.freeName(duty,job,base)};conflict=null;refocus='[data-name-input="'+sd+'"]';draw();
}
function commitName(sd,value){
 const s=S[sd];if(!s||!naming||naming.sd!==sd)return;
 const name=String(value||'').trim()||naming.value,c=ctx(),build=M.toBuild(c,s.pieces,name);
 if(!c.hydrateBuild(build)){status='這套有目前無法儲存的裝備或魔晶石。';draw();return}
 const r=B.add(build,{name,src:s.kind==='saved'?(B.entry(s.savedId)?.src||null):srcOf(s),force:true});
 if(r.error){if(core.nameProblem?.(name)){naming={...naming,value:String(value||''),err:r.error};refocus='[data-name-input="'+sd+'"]'}else status=r.error;draw();return}
 // The edit (if any) went into the new set; the old one stays as it was.
 if(s.kind==='saved'&&s.savedId)B.dropDraft(s.savedId);
 naming=null;
 S[sd]=linkSaved({...s,kind:'saved',savedId:r.entry.id,edited:0,base:null,steps:s.steps});
 B.setLast(duty,job,r.entry.id);
 status='已存進「我的配裝」：'+r.entry.build.n;refocus='[data-setmenu="'+sd+'"]';persist();draw();shelf?.refreshTab();
}
// 存回這套 / 另存一套 / 捨棄改動, and their answers, on the side's own row.
function saveAct(a,sd){
 const s=S[sd];if(!s)return;
 if(a==='nameGo'){commitName(sd,onScreen('[data-name-input="'+sd+'"]')?.value);return}
 if(a==='nameNo'){naming=null;refocus='[data-act=saveNew][data-sd="'+sd+'"],[data-act=saveAsk][data-sd="'+sd+'"],[data-setmenu="'+sd+'"]';draw();return}
 if(a==='saveNew'||a==='saveAsk'){saveAs(sd);return}
 if(a==='vsPreset'){vsPreset(sd);return}
 if(s.kind!=='saved'||!s.savedId)return;
 const e=B.entry(s.savedId);if(!e){status='找不到原本那套，可能剛在另一個分頁刪掉了；可以改按「另存一套」。';draw();return}
 if(a==='saveBack'||a==='overwrite'){
  if(a==='saveBack'&&B.stale(s.savedId)){conflict={sd};naming=null;refocus='[data-act=overwrite][data-sd="'+sd+'"]';draw();return}
  const build=M.toBuild(ctx(),s.pieces,e.build.n);if(!ctx().hydrateBuild(build)){status='這套有目前無法儲存的裝備或魔晶石。';draw();return}
  const r=B.update(s.savedId,build);if(r.error){status=r.error;draw();return}
  B.dropDraft(s.savedId);conflict=null;
  S[sd]=linkSaved({...s,edited:0,base:null});
  status='已存回「'+e.build.n+'」';refocus='[data-setmenu="'+sd+'"]';persist();draw();return;
 }
 if(a==='dropEdits'){
  remember('已捨棄「'+e.build.n+'」的改動');
  B.dropDraft(s.savedId);S[sd]={...s,pieces:M.clonePieces(s.base||{}),edited:0,steps:undefined};conflict=null;naming=null;
  refocus='.undoB';changed(hist.at(-1).msg);
 }
}
// The row under a side's name: what can be done with its edits (or with a set not saved yet), and the name box.
function saveRow(sd){
 const s=S[sd];if(!s||!B)return '';
 const btn=(a,t,cls='')=>'<button type="button" class="btn sm'+(cls?' '+cls:'')+'" data-act="'+a+'" data-sd="'+sd+'">'+t+'</button>';
 if(naming?.sd===sd)return '<span class="saverow naming"><label for="nm'+sd+idSfx+'">名稱</label><input id="nm'+sd+idSfx+'" data-name-input="'+sd+'" value="'+esc(naming.value)+'" maxlength="29" autocomplete="off" enterkeyhint="done"'+(naming.err?' aria-invalid="true" aria-describedby="nmErr'+sd+idSfx+'"':'')+'>'+
  btn('nameGo','存','primary')+btn('nameNo','取消')+(naming.err?'<small class="nm-err" id="nmErr'+sd+idSfx+'" role="alert">'+esc(naming.err)+'</small>':'<small class="muted">Enter 存、Esc 取消</small>')+'</span>';
 if(conflict?.sd===sd)return '<span class="saverow ask" role="alert">這套在別的分頁改過了。'+btn('overwrite','仍要蓋過')+btn('saveAsk','另存一套')+'</span>';
 const e=s.kind==='saved'&&s.savedId?B.entry(s.savedId):null;
 let out='';
 if(e&&s.edited)out='<span class="saverow">'+btn('saveBack','存回這套','primary')+btn('saveAsk','另存一套')+btn('dropEdits','捨棄改動')+'</span>';
 else if(!e&&s.kind!=='preset'&&ctx().slots.some(k=>s.pieces[k]?.gear))out='<span class="saverow">'+btn('saveNew','存成一套',s.mine||s.from?'':'primary')+'<small class="muted">'+(s.mine?'截圖裝備已自動存著；要另外留一份才存進「我的配裝」':'存進「我的配裝」，之後在任何 BiS 頁都叫得出來')+'</small></span>';
 else if(!e&&s.kind==='preset'&&s.edited)out='<span class="saverow">'+btn('saveNew','存成一套')+'<small class="muted">改過的推薦配裝，存起來才會留在「我的配裝」</small></span>';
 // C: a set saved under an older 繁中服 version.
 const tv=e?core.buildPatch(e.build):null;
 if(tv&&tv!==core.TC_PATCH)out+='<span class="saverow tvline">這套是 '+esc(tv)+' 時存的，目前是 '+esc(core.TC_PATCH)+'。'+((core.presetsFor(duty)[job]||[]).length?btn('vsPreset','跟 '+esc(core.TC_PATCH)+' 建議配裝比'):'')+'</span>';
 return out;
}
// 跟 7.x 建議配裝比: this set on the left, the first BiS 推薦配裝 of this duty and job on the right.
function vsPreset(sd){
 const s=M.cloneSide(S[sd]),r=firstTarget();if(!s)return;
 if(!r){status='這個副本和職業的建議配裝資料不完整。';draw();return}
 remember('已把「'+s.name+'」和 '+core.TC_PATCH+' 建議配裝並排');
 S.L=s;S.R=r;
 presetMenu=null;picker=null;side=0;changed(hist.at(-1).msg);
}
// BiS 推薦配裝 number i as a side, or null when its data is not complete.
function presetSide(i){
 const p=core.presetsFor(duty)[job]?.[i];if(!p)return null;
 const c=core.context({duty,job,meal:meal(),reference:{kind:'preset',index:i}}),d=c.referenceGearDraft({allowExample:true});
 if(!d||!Object.keys(d.pieces).length)return null;
 const info=presetInfo().find(r=>r.i===i);
 return {name:p.name,kind:'preset',from:M.presetSrc(duty,job,i),src:info?presetLine(info):UI.WORDS.extTable+'・繁中服 '+core.TC_PATCH,edited:0,pieces:M.clonePieces(d.pieces)};
}
// Choosing a BiS 推薦配裝 set (its menu, here only) puts that set's meal on, so the set reads as its table worked it out and
// as the menu showed it (使用者 2026-12-22). The food menu says so with 改回; 復原 takes the food back with the set.
// 我的配裝, share links, codes and 換裝建議's hand-over never change the food.
function usePreset(sd,i){
 const p=core.presetsFor(duty)[job]?.[i];if(!p)return;
 const c=core.context({duty,job,meal:meal(),reference:{kind:'preset',index:i}}),d=c.referenceGearDraft({allowExample:true});
 if(!d||!Object.keys(d.pieces).length){status='這套'+UI.WORDS.extSet+'資料不完整，先換別套。';draw();return}
 const pk=M.presetMealPick(duty,job,i),was={d:duty,j:job,pick:mealPick,on:foodOn,name:foodOn?M.foodName(meal()):''};
 const swap=pk!==null&&(pk!==mealPick||!foodOn);
 const info=presetInfo().find(r=>r.i===i);
 if(swap){mealPick=pk;foodOn=true;C=null}
 mealNote=swap?{set:p.name,was}:null;
 if(swap)pendingMeal=was;
 startSide(sd,{name:p.name,kind:'preset',from:M.presetSrc(duty,job,i),src:info?presetLine(info):UI.WORDS.extTable+'・繁中服 '+core.TC_PATCH,edited:0,pieces:M.clonePieces(d.pieces)},'已把「'+p.name+'」放到'+SIDE_NAME[sd]+'邊');
}
// 清空這一邊: no confirm box; the message and 復原 stay in that side's head (and 復原 is also in the undo list).
function clearSide(sd){
 if(!S[sd])return;
 cleared={sd,side:M.cloneSide(S[sd]),name:S[sd].name};
 remember('已清空'+SIDE_NAME[sd]+'邊');S[sd]=null;if(sd==='L')mineCut();if(naming?.sd===sd)naming=null;if(conflict?.sd===sd)conflict=null;sel=null;picker=null;menu=null;setMenu=null;
 refocus='.undoB';changed(hist.at(-1).msg);
}
function unclear(sd){
 if(cleared?.sd!==sd||S[sd])return;
 remember('已復原'+SIDE_NAME[sd]+'邊');S[sd]=cleared.side;cleared=null;refocus='[data-act=clear][data-sd="'+sd+'"]';changed('已復原'+SIDE_NAME[sd]+'邊的「'+S[sd].name+'」');
}
// 剛剛看的分享配裝: put that set on this side (switching duty / job first when it is for another one).
function useSeen(sd){
 const x=seenSet();if(!x)return;
 const b={...x.build};hideUrlName(b);if(b.d!==duty||b.j!==job)switchContext(b.d,b.j);
 const d=ctx().hydrateBuild(b);if(!d){status='這套裡有這一頁不認得的裝備或魔晶石，沒有帶入。';draw();return}
 store.set('seen',{...x,used:true});
 startSide(sd,{name:b.n,kind:'code',src:'從分享的配裝帶入',edited:0,pieces:d.pieces},'已把「'+b.n+'」放到'+SIDE_NAME[sd]+'邊');
}
async function copyLink(sd){
 const b=M.toBuild(ctx(),S[sd].pieces,S[sd].name),link=M.shareLink(b,root.location.href);
 try{await navigator.clipboard.writeText(link);status='已複製'+SIDE_NAME[sd]+'邊的分享連結，打開只看這一套。連結不含名稱；要連名稱一起給，請改用「複製配裝碼」。'}catch{status='這個瀏覽器不能自動複製，請手動複製：'+link}
 draw();
}
async function copyCode(sd){
 const code=core.pasteCode(M.toBuild(ctx(),S[sd].pieces,S[sd].name));
 try{await navigator.clipboard.writeText(code);status='已複製'+SIDE_NAME[sd]+'邊的配裝碼。'}catch{status='這個瀏覽器不能自動複製，請手動複製：'+code}
 draw();
}
// Long searches run in 40 ms slices. The next slice is queued with a MessageChannel message, not setTimeout(…,0):
// a hidden tab delays chained timers to about one per second, which made a 1 s route take 7–12 s there.
const nextTask=(()=>{let c=null;const q=[];return f=>{if(typeof MessageChannel!=='function')return setTimeout(f,0);if(!c){c=new MessageChannel();c.port1.onmessage=()=>q.shift()?.()}q.push(f);c.port2.postMessage(0)}})();
let genRun=0;
function generate(sd,t){
 const o=other(sd),from=S[o];if(!from)return;
 const c=core.context({duty,job,pieces:from.pieces,meal:meal(),target:t,reference:{kind:'author'}});
 const run=++genRun,gen=c.routeBundleGen();goal={t,msg:'配裝中…',busy:true,closest:null};draw();
 const step=()=>{
  if(run!==genRun)return;
  const t0=performance.now();let r;
  try{do{r=gen.next()}while(!r.done&&performance.now()-t0<40)}catch{goal={t,msg:'配裝時出錯了，請重新整理再試。',busy:false,closest:null};draw();return}
  if(!r.done){nextTask(step);return}
  const main=r.value?.main;
  if(!main||main.error){goal={t,msg:main?.error||'這個目標配不出來。',busy:false,closest:null};draw();return}
  // main.fastest/slowest are bounds that count every relic at its limit; the search may not build them, so they are not shown.
 if(!main.reached){const c2=main.closest;goal={t,msg:'用目前能取得的裝備配不到 GCD '+t+(c2?'，最接近的是 '+c2.metrics.gcd.toFixed(2)+'。':'，也找不到更接近的組合。'),busy:false,closest:c2||null};draw();return}
  if(!main.steps.length){goal={t,msg:SIDE_NAME[o]+'邊已經是 GCD '+t+'，不用換。',busy:false,closest:null};draw();return}
  putGenerated(sd,main,t);
 };
 nextTask(step);
}
function putGenerated(sd,route,t){
 const o=other(sd);
 remember('已從'+SIDE_NAME[o]+'邊配出 GCD '+t+' 放到'+SIDE_NAME[sd]+'邊');
 S[sd]={name:'配到 GCD '+t,kind:'gen',src:'從'+SIDE_NAME[o]+'邊配出來・可再改',edited:0,pieces:M.clonePieces(route.pieces),steps:[...new Set(route.steps.map(s=>s.k))]};
 goal={t:'',msg:'',busy:false,closest:null};sel=isMobile()?null:S[sd].steps[0]||null;changed(hist.at(-1).msg);
}
// Draw first, then scroll: redrawing the panes while a smooth scroll runs stops it half way.
// Draw first, then scroll. While this scroll runs, the swipe listener must not read the half-way position as a swipe back.
let steering=null,steerTimer=0;
function goSide(i){side=i;drawMobile();const d=$('deck');steering=i;clearTimeout(steerTimer);const x=i*d.clientWidth,calm=root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 d.scrollTo({left:x,behavior:calm?'instant':'smooth'});
 // Some browsers skip the smooth scroll (hidden tab, scroll-snap quirks): land on the side anyway.
 steerTimer=setTimeout(()=>{if(Math.abs(d.scrollLeft-x)>2)d.scrollLeft=x;steering=null},450)}

doc.addEventListener('change',e=>{
 const t=e.target;
 if(t.matches('[data-meld]')){setMeld(t.dataset.sd,t.dataset.k,+t.dataset.meld,+t.value);return}
 if(t.matches('[data-relic-o]')){relicTyped(t);return}
 if(t.matches('[data-supply]')&&supply){const x=t.dataset.supply;t.checked?supply.off.delete(x):supply.off.add(x);refocus='[data-supply="'+x+'"]';draw();return}
 const a=t.dataset?.act;
 if(a==='job'){switchContext(duty,t.value);refocus='[data-act=job]';draw()}
 if(a==='duty'){switchContext(t.value,job);refocus='[data-act=duty]';draw()}
 if(a==='meal'){mealPick=t.value;C=null;mealNote=null;persist();refocus='[data-act=meal]';draw()}
 if(t.matches?.('.goalt'))goal.t=t.value;
});
// 注音／倉頡: a search box is not redrawn while a word is being composed (that would drop the word); it is read when the
// composition ends.
doc.addEventListener('compositionend',e=>{if(e.target.matches?.('.pickq')&&picker){picker.q=e.target.value;draw()}});
doc.addEventListener('input',e=>{if(e.target.matches?.('[data-name-input]')&&naming){naming.value=e.target.value;return}if(e.target.matches?.('.pickq')&&picker){if(e.isComposing)return;picker.q=e.target.value;draw();return}if(e.target.matches('[data-relic-s]'))relicTyped(e.target)});
doc.addEventListener('click',e=>{
 const t=e.target;if(!t.closest('#bisCompare'))return;
 const mb=t.closest('[data-menu]');if(mb){menu=menu===mb.dataset.menu?null:mb.dataset.menu;setMenu=null;draw();if(menu)onScreen('.menu button')?.focus();return}
 const sb=t.closest('[data-setmenu]');if(sb){setMenu=setMenu===sb.dataset.setmenu?null:sb.dataset.setmenu;menu=null;draw();if(setMenu)onScreen('.menu button')?.focus();return}
 if((menu||setMenu)&&!t.closest('.menu')){menu=null;setMenu=null;draw()}
 const sall=t.closest('[data-supplyall]');
 const sp=t.closest('.spick>summary');if(sp&&supply){supply.pickOpen=!sp.parentElement.open}
 if(sall&&supply){supply.off=new Set(sall.dataset.supplyall==='1'?[]:supplyRows(supply.sd).map(r=>r.k+'|'+r.i));refocus='[data-supplyall="'+sall.dataset.supplyall+'"]';draw();return}
 const sa=t.closest('[data-setact]');
 if(sa){const sd=sa.dataset.sd,a=sa.dataset.setact;setMenu=null;
  if(a==='saveAs')saveAs(sd);if(a==='copyLink')copyLink(sd);if(a==='copyCode')copyCode(sd);if(a==='supply')supplyOpen(sd);return}
 const src=t.closest('[data-src]');
 if(src){const sd=src.dataset.sd,a=src.dataset.src;menu=null;shotToShelf=null;
  if(a==='manual'){
   if(S[sd]){const k=sel||ctx().slots[0];picker={sd,k,q:''};sel=k;side=sd==='L'?0:1;refocus='#pickQ';draw();return}
   startSide(sd,{name:'手動選裝',kind:'manual',src:'手動選裝',edited:0,pieces:{}},'已開始手動選'+SIDE_NAME[sd]+'邊');
   picker={sd,k:ctx().slots[0],q:''};sel=picker.k;refocus='#pickQ';draw();return}
  if(a==='paste'){paste={sd,msg:''};presetMenu=null;savedMenu=null;refocus='#pasteBox';draw();return}
  if(a==='preset'){presetMenu=sd;savedMenu=null;paste=null;refocus=ownJob()?'[data-own]':'[data-preset]';draw();return}
  if(a==='shelf'){presetMenu=null;paste=null;draw();shelf?.open(sd);return}
  if(a==='photo'){presetMenu=null;savedMenu=null;paste=null;draw();photoEvent('bis-compare:photo',{sd});return}
  if(a==='seen'){useSeen(sd);return}
  if(a==='copyOther'){const o=other(sd);startSide(sd,{...M.cloneSide(S[o]),name:S[o].name+'（複製）',kind:'manual',src:'複製'+SIDE_NAME[o]+'邊',edited:0,steps:undefined,base:null},'已把'+SIDE_NAME[o]+'邊複製到'+SIDE_NAME[sd]+'邊');return}
 }
 const ow=t.closest('[data-own]');if(ow){const [ti,v]=ow.dataset.own.split(':');useOwn(ow.dataset.sd,+ti,v);return}
 const pr=t.closest('[data-preset]');if(pr){usePreset(pr.dataset.sd,+pr.dataset.preset);return}
 const pg=t.closest('[data-prog]');if(pg){useProg(pg.dataset.sd,+pg.dataset.prog);return}
 const al=t.closest('[data-alt]');if(al){useAlt(al.dataset.sd,al.dataset.k,+al.dataset.alt);return}
 const ta=t.closest('[data-talt]');if(ta){useTargetAlt(ta.dataset.k,+ta.dataset.talt);return}
 const fa=t.closest('[data-find]');if(fa){sel=fa.dataset.find;picker=null;refocus='#talt'+idSfx;draw();return}
 const ra=t.closest('[data-relic-apply]');if(ra){applyRelic(ra.dataset.sd,ra.dataset.k);return}
 const rc=t.closest('[data-rec]');if(rc){useRec(rc.dataset.sd,rc.dataset.k,+rc.dataset.rec);return}
 const pv=t.closest('[data-pview]');if(pv&&picker){picker.view=pv.dataset.pview;refocus='[data-pview="'+picker.view+'"]';draw();return}
 const gr=t.closest('[data-gear]');if(gr){pickGear(gr.dataset.sd,gr.dataset.k,+gr.dataset.gear);return}
 const cp=t.closest('[data-copy]');if(cp){copyOne(cp.dataset.copy,cp.dataset.to);return}
 const stt=t.closest('[data-stat]');if(stt){OPEN=OPEN===stt.dataset.stat?null:stt.dataset.stat;if(OPEN&&isMobile())sel=null;draw();return}
 const sd=t.closest('[data-side]');if(sd){goSide(+sd.dataset.side);return}
 const b=t.closest('button[data-act],input[data-act=only],input[data-act=parts]');
 if(b){const a=b.dataset.act;
  if(a==='only'){only=b.checked;draw()}
  if(a==='showAll'){only=false;refocus='input[data-act=only]';draw()}
  if(a==='undo'){const h=hist.pop();if(h){S.L=h.L;S.R=h.R;if(h.mine&&h.mine.j===job)M.mineSetRaw(job,h.mine.raw);if(h.park&&h.park.k===parkKey()&&h.park.x?.build){const l=parkList();if(!l.some(e=>parkSig(e)===parkSig(h.park.x)))store.set(parkKey(),[...l,h.park.x])}status='已復原：'+h.msg;refocus='.undoB:not([disabled])';cleared=null;applied=null;if(h.meal&&h.meal.d===duty&&h.meal.j===job){mealPick=h.meal.pick;foodOn=h.meal.on;C=null;mealNote=null;status+='（食物也換回'+(h.meal.on?h.meal.name:'不套用')+'）'}persist();draw()}}
  if(a==='swap'){remember('已把左右互換');[S.L,S.R]=[S.R,S.L];sel=null;changed(hist.at(-1).msg)}
  if(a==='nearApply'){nearApply(b.dataset.mode);return}
  if(a==='nearOpen'){nearOpen=!nearOpen;drawNear();$('nearPlan').querySelector('[data-act=nearOpen]')?.focus({preventScroll:true});return}
  if(a==='nearMode'){nearCard.setMode(b.dataset.mode);return}
 if(a==='allR'||a==='allL'){const to=a.slice(3),from=other(to);if(copyAll(to)){applied={sd:from,n:hist.length};draw();focusVisible(onScreen('.undoB'))}}
  if(a==='ext'){extOn=!extOn;refocus='[data-act=ext]';draw()}
  if(a==='parts'){partsOn=b.checked;draw()}
  if(a==='food'){foodOn=!foodOn;C=null;mealNote=null;persist();refocus='[data-act=food]';draw()}
  if(a==='mealBack'&&mealNote){const w=mealNote.was;mealPick=w.pick;foodOn=w.on;C=null;mealNote=null;status='食物已改回'+(w.on?w.name:'不套用食物')+'，配裝不變。';persist();refocus='[data-act=meal]';draw()}
  if(a==='clear')clearSide(b.dataset.sd);
  if(a==='unclear')unclear(b.dataset.sd);
  if(a==='gen')generate(b.dataset.sd,(b.closest('.goal')?.querySelector('.goalt')||$(liveId('goalT'))).value);
  if(a==='useClosest'&&goal.closest)putGenerated(b.dataset.sd,goal.closest,goal.closest.metrics.gcd.toFixed(2));
  if(a==='pick'){const p=b.dataset;picker=picker&&picker.sd===p.sd&&picker.k===p.k?null:{sd:p.sd,k:p.k,q:''};refocus=picker?'#pickQ':null;draw()}
  if(a==='pasteGo')doPaste(b.dataset.sd,false,b);
  if(a==='pasteSwitch')doPaste(b.dataset.sd,true,b);
  if(a==='minePick'){photoEvent('bis-compare:photo',{sd:'L'});return}
  if(a==='mineDel'){pendingMine={j:job,raw:M.mineRaw(job)};remember('已刪除截圖裝備（我的裝備）');M.mineSetRaw(job,null);S.L=null;mineCut();refocus='.undoB';changed('已刪除這台裝置上的截圖裝備，按「上一步」可以拿回來');return}
  if(a==='unpark'){unpark();return}
  if(a==='dropPark'){unparkTake();draw();return}
  if(a==='ownNew'){const [ti,v]=b.dataset.own.split(':');useOwn(b.dataset.sd,+ti,v);return}
  if(a==='closePanel'){paste=null;presetMenu=null;savedMenu=null;supply=null;draw()}
  if(a==='ownReload'){root.location.reload();return}
  if(a==='fillMelds'){fillMelds(b.dataset.sd);return}
  if(['saveBack','saveNew','saveAsk','dropEdits','overwrite','nameGo','nameNo','vsPreset'].includes(a)){saveAct(a,b.dataset.sd);return}
  if(a==='close'){sel=null;picker=null;draw()}
  if(a==='sclose'){OPEN=null;draw()}
  if(a==='sprev'||a==='snext'){const ks=M.statKeys(ctx());OPEN=ks[(ks.indexOf(OPEN)+(a==='snext'?1:-1)+ks.length)%ks.length];refocus='[data-act='+a+']';draw()}
  if(a==='prev'||a==='next'){const both=S.L&&S.R,ks=order().filter(x=>!both||!only||isDiff(diffKind(x))||x===sel);const i=ks.indexOf(sel)+(a==='next'?1:-1);sel=ks[(i+ks.length)%ks.length];picker=null;refocus='[data-act='+a+']';draw()}
  return}
 const s=t.closest('[data-sel]');
 if(s&&!t.closest('.detail,.picker,select,label')){OPEN=isMobile()?null:OPEN;const k=s.dataset.sel;sel=sel===k&&!isMobile()?null:k;if(!sel||picker?.k!==sel)picker=null;draw()}
});
// Phones: a tap outside the bottom sheet closes it (as ✕ and Esc do). Taps on a slot row, the 左／右 switcher or a stat
// change what the sheet shows instead, so they are left alone.
doc.addEventListener('click',e=>{
 if(!isMobile()||$('sheet').hidden||!(sel||OPEN))return;
 const t=e.target;if(!(t instanceof Element)||!t.isConnected||t.closest('#sheet,[data-sel],[data-side],[data-stat]'))return;
 // State only, drawn after this click is handled: drawing now would replace the button just tapped (e.g. 貼配裝碼)
 // before its own handler runs.
 if(OPEN)OPEN=null;else{sel=null;picker=null}setTimeout(draw,0);
},true);
doc.addEventListener('keydown',e=>{
 const nb=e.target.closest?.('[data-name-input]');
 if(nb&&(e.key==='Enter'||e.key==='Escape')){e.preventDefault();e.stopPropagation();saveAct(e.key==='Enter'?'nameGo':'nameNo',nb.dataset.nameInput);return}
},true);
doc.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 if(menu){const m=menu;menu=null;draw();onScreen('[data-menu="'+m+'"]')?.focus();return}
 if(setMenu){const m=setMenu;setMenu=null;draw();onScreen('[data-setmenu="'+m+'"]')?.focus();return}
 if(picker){picker=null;draw();return}
 if(paste||presetMenu||savedMenu){paste=null;presetMenu=null;savedMenu=null;draw();return}
 if(OPEN&&isMobile()){OPEN=null;draw();return}
 if(sel&&isMobile()){sel=null;draw()}
});
$('deck').addEventListener('scroll',()=>{const d=$('deck'),i=Math.round(d.scrollLeft/Math.max(1,d.clientWidth));if(steering!==null){if(Math.abs(d.scrollLeft-steering*d.clientWidth)<2)steering=null;return}if(i!==side){side=i;drawMobile()}},{passive:true});
mq?.addEventListener?.('change',()=>{setMobile();draw()});
// ---- 下一步 (M.nearBis): the card is bis-near-card.js, shared with 換裝建議 (bis-quick.html). Left = what you wear now,
// right = the target. This page gives it both sides, its undo line (已照這套換 … 復原) and 照這套換, which puts the plan on
// the left as one undo step.
// 下一步 is shown when both sides are complete and wearable.
function nearOn(){const c=ctx();return !!(S.L&&S.R&&M.full(c,S.L.pieces)&&M.full(c,S.R.pieces)&&!Object.keys(M.unwearable(c,S.L.pieces)).length&&!Object.keys(M.unwearable(c,S.R.pieces)).length)}
// 下一步 here is one line under the comparison with 看換裝建議 → (站主 2026-12-23, draft X): the card itself, with 換好了
// and the choice of target, lives on 換裝建議.
const toQuickA=()=>'<a class="btn" id="toQuick" href="'+esc('bis-quick.html?'+new URLSearchParams({duty,job}))+'">看我該換什麼 →</a>';
// To 換裝建議 with these two sets, once, in this tab (sessionStorage rn.bisquick.fromcmp, read and removed there).
function toQuick(){
 if(!nearOn())return false;
 const c=ctx(),cur=M.toBuild(c,S.L.pieces,S.L.name||'左邊'),tgt=M.toBuild(c,S.R.pieces,S.R.name||'右邊');
 try{sessionStorage.setItem('rn.bisquick.fromcmp',JSON.stringify({v:1,at:Date.now(),duty,job,cur,tgt,mealPick,foodOn}));return true}catch{return false}
}
// The 換裝建議 tab on top (nav.bis-pages) takes the same two sets and food (第 12 批); without both sides it is a plain link.
doc.addEventListener('click',e=>{const a=e.target.closest?.('#toQuick,nav.bis-pages a[data-page="bis-quick.html"]');
 if(a&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&toQuick()){e.preventDefault();root.location.assign('bis-quick.html?'+new URLSearchParams({duty,job,from:'compare'}))}});
const nearCard=root.BisNearCard.create({el:()=>$('nearPlan'),core,M,esc,icon,isMobile,modelSrc:doc.currentScript?.src||'',
 read:()=>({duty,job,meal:meal(),mealPick,foodOn,ctx:ctx(),cur:S.L.pieces,tgt:S.R.pieces}),on:nearOn,redrawKey:()=>String(hist.length),
 line:()=>true,lineAct:toQuickA});
const near=nearCard.near;
function drawNear(fromWorker){
 // The line sits right under the comparison's summary (desk: the summary row; phone: the summary under the sets).
 {const el=$('nearPlan'),at=$(isMobile()?'msum':'deskSum');if(el&&at&&at.nextElementSibling!==el)at.after(el)}
 nearCard.draw(fromWorker);
}
function nearApply(mode){
 const r=near.res[mode];if(r?.state!=='plan'||!r.p)return;
 const c=ctx(),d=c.hydrateBuild({v:1,tv:core.TC_PATCH,d:duty,j:job,n:'下一步',g:'author',r:'',c:'',p:r.p});if(!d)return;
 remember('已照「下一步」換 '+r.steps.length+' 格');
 const h=hist.at(-1);
 const next=M.clonePieces(S.L.pieces);for(const k of c.slots)if(d.pieces[k])next[k]={...d.pieces[k],choice:next[k]?.choice||''};
 S.L.pieces=next;near.done={h,n:r.steps.length,from:r.now,to:r.after};
 refocus='#nearPlan [data-act=undo]';changed(h.msg);
}
// ---- 固定團: the team page (sched_loot.js「編輯我的實穿」) opens this page in a new tab with
// ?duty=cruiser&job=<job>&teamGear=<team id>[&teamGoal=<the team's target rows>].
// 目前身上裝備 goes on the left and the team's target on the right. 存回固定團 stores 目前身上裝備 in localStorage
// under rn.bis.team-return:<team id>; the team page picks it up when its tab is shown again (or on the storage event)
// and offers 同步 N 件到本團, which is what shares it with the team. bis-check.html's old flow (sessionStorage) still works.
const TEAM=/^[a-zA-Z0-9_-]{1,64}$/.test(askQ.get('teamGear')||'')?askQ.get('teamGear'):'',TEAM_JOB=JOBS.includes(askJ)?askJ:'';
const teamKey=()=>'rn.bis.team-return:'+TEAM;
// The side with the member's own set: the one the team's target is not on (left when neither is).
const teamSide=()=>S.L?.name==='固定團的畢業目標'?'R':'L';
let teamMsg='',teamMsgSig='';  // the message after 存回, for the set it was about (gone once that changes)
function teamStart(){
 if(!TEAM||!TEAM_JOB||LEGACY==='trial'||LEGACY==='prog')return;
 if(duty!=='cruiser'||job!==TEAM_JOB){duty='cruiser';job=TEAM_JOB;({pick:mealPick,on:foodOn}=readMeal(duty,job));C=null;mealNote=null;restore();}
 const ts=teamSide();
 // The member's own set: the one looked at last from 我的配裝; nothing saved yet: an empty side to fill in, one slot at a time.
 if(!S[ts]&&ts==='L'&&parkList().length){const x=parkList().at(-1),s=sideIn(ctx(),x);if(s){S.L=linkSaved(s);unparkTake();persist()}}
 if(!S[ts]){const id=B?.last('cruiser',job)||B?.forJob('cruiser',job)[0]?.id;if(!id||!useSaved(ts,id)){S[ts]={name:'我現在穿的',kind:'manual',src:'手動選裝・改好可以「存成一套」',edited:0,pieces:{}};persist()}}
 let rows=null;try{rows=JSON.parse(askQ.get('teamGoal')||'null')}catch{}
 if(!Array.isArray(rows)||!rows.length)return;
 const c=ctx(),d=c.hydrateBuild({v:1,d:'cruiser',j:job,n:'固定團的畢業目標',g:'author',r:'',c:'',p:rows});if(!d)return;
 const sd=other(ts);
 if(S[sd]&&M.pieceSig(c,S[sd].pieces)===M.pieceSig(c,d.pieces))return;
 startSide(sd,{name:'固定團的畢業目標',kind:'code',src:'固定團選的畢業目標',edited:0,pieces:d.pieces},'已把固定團的畢業目標放到'+SIDE_NAME[sd]+'邊');
}
function drawTeam(){
 const el=$('teamBar');if(!el)return;
 if(!TEAM||!TEAM_JOB){el.hidden=true;el.innerHTML='';return}
 el.hidden=false;
 const here=duty==='cruiser'&&job===TEAM_JOB,ts=teamSide(),mine=here?S[ts]?.pieces||{}:{},n=Object.keys(mine).length;
 if(teamMsg&&(!here||M.pieceSig(ctx(),mine)!==teamMsgSig))teamMsg='';
 el.innerHTML='<p><b>從固定團打開</b>　'+(here?'把你現在穿的那套放在'+SIDE_NAME[ts]+'邊（從「我的配裝」選，或一格一格選），改好後按「存回固定團」，再回固定團的分頁按「同步到本團」，隊友才看得到。':
   '固定團用的是 '+esc(core.duties.cruiser[0])+'・'+esc(core.profiles[TEAM_JOB].name)+'，切回去才能存回。')+'</p>'+
  (here?'<button type="button" class="btn" data-act="teamSave">存回固定團'+(n?'（'+n+' 件）':'')+'</button>':'')+
  (teamMsg?'<p class="teammsg" role="status">'+esc(teamMsg)+'</p>':'');
}
function teamSave(){
 const ts=teamSide(),p=S[ts]?.pieces||{},b=M.toBuild(ctx(),p,'團隊實穿');
 if(!b.p.length||b.p.some(r=>r[1]<=0))teamMsg=SIDE_NAME[ts]+'邊還沒有選好真實裝備，先選好再存回。';
 else{
  try{localStorage.setItem(teamKey(),JSON.stringify(b));teamMsg='已存回 '+b.p.length+' 件，可以關掉這個分頁。回到固定團的分頁，按「同步 '+b.p.length+' 件到本團」才會給隊友看。'}
  catch{teamMsg='這個瀏覽器不讓暫存，沒有存回。'}
 }
 teamMsgSig=M.pieceSig(ctx(),p);drawTeam();$('teamBar')?.querySelector('[data-act=teamSave]')?.focus();
}
$('teamBar')?.addEventListener('click',e=>{if(e.target.closest('[data-act=teamSave]'))teamSave()});
// A set sent from bis-set.html (#put=L|R&rn-bis=<code>) goes on that side; the other side keeps what the user had, and 復原 brings back the old one.
// &vs=preset (跟 7.x 建議配裝比, for a set saved under an older 繁中服 version): the current BiS 推薦配裝 goes on the other side.
// ---- old links (bis-check.html now forwards here with its query and hash as they were): a set code in the hash without
// #put=. From the team page: ownLoot + lootTrial = 試穿比較 (left: the member's synced set, right: the same with the tried
// pieces), progStart = 試用開荒配裝 (right: that 開荒 set as the target). Any other: the member's own set, on the left.
// ---- From 換裝建議 (bis-quick.html, ?from=quick): its screenshot set on the left and its target on the right, as one
// undo step, saved as usual (like the links above: the two sides it replaces come back with 復原 in this visit).
// The sets come once, in the same tab, through sessionStorage rn.bisquick.handoff {v:1,at,duty,job,cur,tgt,tgtI,photo}
// (cur, tgt: build codes; tgtI: the built-in set it is; photo:false when cur is this page's left side): removed on reading, and from=quick off the address. Nothing
// older than ten minutes, of another duty or job than the address, or with gear this page does not know is put in.
// Runs before the first look (LEGACY='quick'). The food comes too (mealPick, foodOn; 第 12 批): put on here, with the food
// menu's 改回 and 復原 taking it back, so the % reads as it did there. A side that is already that set stays as it is.
function fromQuick(){
 if(askQ.get('from')!=='quick')return;
 let h=null;try{h=JSON.parse(sessionStorage.getItem('rn.bisquick.handoff')||'null')}catch{}
 try{sessionStorage.removeItem('rn.bisquick.handoff')}catch{}
 const q=new URLSearchParams(root.location?.search||'');q.delete('from');
 const qs=q.toString();root.history?.replaceState?.(null,'',root.location.pathname+(qs?'?'+qs:'')+root.location.hash);
 if(!h||h.v!==1||!(Date.now()-h.at<6e5)||h.at>Date.now()+6e4||h.duty!==duty||h.job!==job)return;
 const c=ctx(),a=c.hydrateBuild(h.cur),b=c.hydrateBuild(h.tgt);
 if(!a||!b){status='「我該換什麼」帶過來的裝備有這一頁不認得的裝備或魔晶石，逐格比較沒有變動。';return}
 // The target is shown as the built-in set it names when it is that set, so the right side reads BiS 推薦配裝 with its source.
 const [oti,ov]=String(h.own||'').split(':'),keepR=S.R?.pieces&&M.pieceSig(c,S.R.pieces)===M.pieceSig(c,b.pieces)?S.R:null,ps=h.own&&ownJob()?ownSide(+oti,ov):Number.isInteger(h.tgtI)?presetSide(h.tgtI):null,right=keepR||(ps&&M.pieceSig(c,ps.pieces)===M.pieceSig(c,b.pieces)?ps:null)||
  {name:h.tgt.n,kind:'code',src:'從「我該換什麼」帶入',edited:0,pieces:b.pieces};
 const fd=typeof h.foodOn==='boolean'&&(h.foodOn!==foodOn||h.foodOn&&String(h.mealPick??'')!==mealPick)?{pick:String(h.mealPick??''),on:h.foodOn}:null;
 // 換裝建議 used this page's left side (not a screenshot): unchanged, it stays as it was; with steps marked 已換上 it is
 // that set＋已換上 under its own name. Only a screenshot comes back as 截圖裝備 (one already here stays).
 const photo=h.photo!==false,was=S.L,same=!!was?.pieces&&(!photo||was.kind==='photo')&&M.pieceSig(c,was.pieces)===M.pieceSig(c,a.pieces);
 // Both sides and the food already as 換裝建議 had them (back and forth by the tabs): nothing to change, no 復原 step.
 if(same&&keepR&&!fd){LEGACY='quick';return}
 const wasMeal={d:duty,j:job,pick:mealPick,on:foodOn,name:foodOn?M.foodName(meal()):''};
 if(fd)pendingMeal=wasMeal;
 remember('已帶入「我該換什麼」的那套');
 if(fd){mealPick=fd.pick;foodOn=fd.on;C=null;mealNote={set:'我該換什麼',was:wasMeal,quick:true}}
 // The left side it replaces (not 我的裝備, not empty) goes on the kept-aside list first, as on a new visit (arch launch12):
 // 上一步 is this tab only. Not written: the left side stays.
 const keepL=!same&&hasGear(was)&&!was.mine&&!parkSide(was);
 LEGACY='quick';S.L=same||keepL?was:photo?{name:'截圖裝備',kind:'photo',src:'截圖辨識',edited:0,pieces:a.pieces}:{name:String(h.cur.n||'「我該換什麼」帶回').slice(0,48),kind:'code',src:'從「我該換什麼」帶入',edited:0,pieces:a.pieces};S.R=right;side=0;
 if(!same&&!keepL&&hasGear(was)&&!was.mine)parkedFor=S.L;
 status='已帶入「我該換什麼」的那套：左邊是'+(photo?'截圖裝備':'「'+S.L.name+'」')+'，右邊是「'+right.name+'」。原本的兩邊可以按「上一步」拿回來。';
 persist();
 // The site's sets not read yet: once they are, the right side reads as the 本站建議 set it is (unless changed meanwhile).
 if(h.own&&right.kind==='code'&&ownLoading())root.RNBisOwn.load(duty).then(()=>{
  const ps=ownJob()&&ownSide(+oti,ov),c2=ctx();
  if(ps&&S.R&&S.R.kind==='code'&&M.pieceSig(c2,S.R.pieces)===M.pieceSig(c2,ps.pieces)){S.R=ps;persist();draw()}});
}
// A set brought by a link whose name has a web address: it still opens (the address is hidden, not the set).
const HID_NOTE='這套的名稱含有網址，已經隱藏。';
const hideUrlName=b=>{if(!core.nameHasUrl?.(b.n))return false;b.n=core.cleanName(b.n);return true};
let LEGACY='';  // 'own' | 'trial' | 'prog' | 'quick': what the old link (or 換裝建議) put on the page (no first look; no team target over a trial)
function legacyStart(){
 const h=root.location?.hash||'';if(!/^#(?:rn-bis|b)=[A-Za-z0-9_-]+$/.test(h))return;
 root.history?.replaceState?.(null,'',root.location.pathname+root.location.search);
 const b=core.readBuildCode(h);
 if(!b||b.v!==1||!core.supportedDuty(b.d)||!core.supportedJob(b.j)){status='連結裡的配裝碼讀不出來，逐格比較沒有變動。';return}
 if(b.d!==duty||b.j!==job){duty=b.d;job=b.j;({pick:mealPick,on:foodOn}=readMeal(duty,job));C=null;mealNote=null;restore();}
 const c=ctx(),d=c.hydrateBuild(b);if(!d){status='連結裡的配裝有這一頁不認得的裝備或魔晶石，逐格比較沒有變動。';return}
 const hid=hideUrlName(b);
 if(askQ.has('progStart')){
  LEGACY='prog';S.R={name:b.n,kind:'code',src:'固定團的開荒配裝',edited:0,pieces:d.pieces};
  if(!S.L){const id=B?.last(duty,job);if(id)useSaved('L',id)}
  status='右邊是開荒配裝「'+b.n+'」'+(S.L?'，和左邊比還差哪幾件。':'；左邊放上你現在穿的就能比。');
 }else{
  const team=askQ.has('teamGear')||askQ.has('ownLoot');
  LEGACY='own';S.L={name:askQ.has('ownLoot')?'本團已同步的實穿':b.n,kind:'code',src:team?'固定團帶來的實穿':'從連結帶入',edited:0,pieces:d.pieces};
  let rows=null;try{rows=JSON.parse(askQ.get('lootTrial')||'null')}catch{}
  if(Array.isArray(rows)&&rows.length){
   const at=new Set(rows.map(r=>r?.[0])),t=c.hydrateBuild({...b,n:'試穿',p:[...(b.p||[]).filter(r=>!at.has(r[0])),...rows]});
   const got=t?c.slots.filter(k=>t.pieces[k]?.gear&&t.pieces[k].gear.id!==d.pieces[k]?.gear?.id).map(k=>t.pieces[k].gear.n):[];
   if(t&&got.length){LEGACY='trial';S.R={name:'試穿：'+got.slice(0,2).join('、')+(got.length>2?' 等':''),kind:'code',src:'固定團的試穿比較',edited:0,pieces:t.pieces};
    status='左邊是你在本團同步的實穿，右邊是換上 '+got.join('、')+' 之後。'}
   else status='試穿的裝備這一頁不認得，只帶入了實穿。';
  }
  if(!S.R){const r=firstTarget();if(r)S.R=r}
 }
 if(hid)status=(status?status+' ':'')+HID_NOTE;
 hist=[];persist();
}
// ?openGear=1 (old 配裝健檢 links, 功能導覽): open bringing in the gear on the left, as 配裝健檢 opened its gear step. The
// screenshot reader loads after this file, so this waits for enablePhoto(); without it, the left side's lead stays.
let gearAsk=askQ.has('openGear');
function openGear(){if(!gearAsk||S.L||!photoLabel)return;gearAsk=false;setTimeout(()=>{if(!S.L)photoEvent('bis-compare:photo',{sd:'L'})},0)}  // after the reader's file has finished loading
function receive(){
 const m=/^#put=([LR])&rn-bis=([A-Za-z0-9_-]+)(&vs=preset)?(?:&from=(own|preset\.\d{1,2}))?$/.exec(root.location?.hash||'');if(!m)return;
 root.history?.replaceState?.(null,'',root.location.pathname+root.location.search);
 const b=core.readBuildCode(m[2]);
 if(!b||b.v!==1||!core.supportedDuty(b.d)||!core.supportedJob(b.j)){status='帶過來的配裝碼讀不出來，逐格比較沒有變動。';return}
 if(b.d!==duty||b.j!==job){duty=b.d;job=b.j;({pick:mealPick,on:foodOn}=readMeal(duty,job));C=null;mealNote=null;restore();}
 const d=ctx().hydrateBuild(b);if(!d){status='帶過來的配裝裡有這一頁不認得的裝備或魔晶石，逐格比較沒有變動。';return}
 const hid=hideUrlName(b),sd=m[1];remember('已把「'+b.n+'」帶入'+SIDE_NAME[sd]+'邊');
 // From 配裝來源: the set keeps its source (本站計算 or the original table), as if picked from the list here.
 const fr=m[4]==='own'?{k:'rn',tv:root.RNBisOwn?.tv||core.TC_PATCH}:m[4]?M.presetSrc(b.d,b.j,+m[4].slice(7)):null;
 S[sd]={name:b.n,kind:'code',src:fr?(fr.k==='rn'?'本站建議配裝・繁中服 '+fr.tv:UI.WORDS.extTable+'・繁中服 '+core.TC_PATCH)+'・從 BiS 推薦帶入':'從分享的配裝帶入',...(fr?{from:fr}:{}),edited:0,pieces:d.pieces};
 // On a phone the side shown is the one it went to, unless that is the target with nothing on the left yet: then the
 // left, where 放我的裝備截圖 is the next step (第 12 批 乙).
 side=sd==='L'||!S.L?0:1;
 if(m[3]){const r=firstTarget();if(r){S[other(sd)]=r;status='左邊是這套（'+core.buildPatch(b)+' 時存的），右邊是 '+core.TC_PATCH+' 的'+presetWord()}}
 if(hid)status=(status&&status!=='已把「'+b.n+'」帶入'+SIDE_NAME[sd]+'邊'?status+' ':'')+HID_NOTE;
 persist();
 const seen=store.get('seen');if(seen?.build&&core.buildCode(seen.build)===core.buildCode(b))store.set('seen',{...seen,used:true});
}
// Another tab changed 我的配裝 or its unsaved edits: the drawer and the sides follow (a side keeps what is on it when its
// set is deleted there).
function otherTab(e){
 if(!B||e.key!==null&&e.key!==B.KEY.saved&&e.key!==B.KEY.drafts)return;
 relink();draw();shelf?.redraw();
}
root.addEventListener?.('storage',otherTab);
// ---- 截圖辨識 lives in its own file (bis-compare-photo.js). It draws inside #photoMount, which this page never redraws,
// listens there for 'bis-compare:photo' {sd} (the source was chosen for side L or R) and 'bis-compare:context'
// {duty, job}, and writes a side only through these calls, so 復原, 我的裝備 write-back and saving work as for any source.
root.BisCompareHost={version:1,mount:$('photoMount'),core,model:M,
 state:()=>({duty,job,meal:meal(),ctx:ctx(),L:M.cloneSide(S.L),R:M.cloneSide(S.R)}),
 enablePhoto(label){photoLabel=String(label||'截圖辨識').slice(0,12);openGear();draw()},
 // A whole set on one side (one 復原 step). pieces: {slot:{gear, melds, choice}} with gear from ctx().catalog.
 put(sd,pieces,name){
  if(sd!=='L'&&sd!=='R'||!pieces||typeof pieces!=='object')return false;
  // The left side is 我的裝備: the screenshot is also stored (one save per job, 我該換什麼 reads it too); the right side not.
  if(sd==='L'){pendingMine={j:job,raw:M.mineRaw(job)};startSide('L',mineOf(M.clonePieces(pieces),Date.now()),'已讀好截圖，放在左邊（我的裝備），已自動存在這台裝置');M.mineSave(ctx(),job,S.L.pieces,false)}
  else startSide(sd,{name:String(name||'截圖辨識').slice(0,48),kind:'photo',src:'截圖辨識',edited:0,pieces:M.clonePieces(pieces)},'已把截圖讀出的裝備放到'+SIDE_NAME[sd]+'邊');
  if(shotToShelf?.sd===sd&&B){
   shotToShelf=null;const r=B.add(M.toBuild(ctx(),S[sd].pieces,todayName()),{src:{k:'shot'}});
   const e=r.entry||r.dup;
   if(e&&useSaved(sd,e.id,r.entry?'已把截圖讀出的裝備存進「我的配裝」：「'+e.build.n+'」，放在'+SIDE_NAME[sd]+'邊':'一樣的配裝已經在「我的配裝」：「'+e.build.n+'」，放在'+SIDE_NAME[sd]+'邊'))hist.pop();  // one 復原 step
   else if(r.error){status=r.error;draw()}
   shelf?.redraw();
  }
  return true;
 },
 // Several slots of a side that is already there, as ONE 復原 step: rows {slot: row|null} (null clears the slot).
 // On 我的裝備 this is stored back. false (nothing changed) when the side is empty or a slot is not one of ctx().slots.
 setPieces(sd,rows,msg){
  const s=S[sd],slots=ctx().slots,ks=Object.keys(rows||{});
  if(!s||!ks.length||ks.some(k=>!slots.includes(k)))return false;
  const next=M.clonePieces(s.pieces);
  for(const k of ks){const row=rows[k];if(row?.gear)next[k]={gear:row.gear,choice:row.choice||'',melds:[...(row.melds||[])].map(Number)};else delete next[k];}
  const n=ks.filter(k=>!M.samePiece(s.pieces[k],next[k])).length;if(!n)return false;
  // 我的裝備 fixed in the photo panel: the save takes those slots (only those: what was tried on here stays out of it).
  const mineFix=sd==='L'&&s.kind==='photo';
  if(mineFix)pendingMine={j:job,raw:M.mineRaw(job)};
  remember(msg||'已改'+SIDE_NAME[sd]+'邊 '+n+' 件');
  // A photo side is the screenshot as fixed in the photo panel: that is still the set as it came in.
  s.pieces=next;if(s.kind==='photo')s.base=null;
  if(mineFix){const c=ctx(),kept=M.mineGet(c,job),base=M.clonePieces(kept?.pieces||s.pieces);for(const k of ks){if(next[k]?.gear)base[k]=M.clonePieces({x:next[k]}).x;else delete base[k]}M.mineSave(c,job,base,!!kept);s.mine=1;s.name='我的裝備';s.src='截圖・'+M.mineWhen(M.mineGet(c,job)?.at)}
  changed(hist.at(-1).msg);return true;
 },
 setPiece(sd,k,row,msg){return root.BisCompareHost.setPieces(sd,{[k]:row||null},msg||'已改'+SIDE_NAME[sd]+'邊的'+k)},
 // Switch the duty and / or job shown (as the selects at the top do). Like those selects it starts a fresh 復原 list for
 // that pair; 'bis-compare:context' follows. Returns false for an unknown duty or job.
 setContext(d,j,msg){
  d=d||duty;j=j||job;if(!core.duties[d]||!core.profiles[j])return false;
  if(d!==duty||j!==job)switchContext(d,j);
  status=msg||'已切到 '+core.duties[d][0]+'・'+core.profiles[j].name;draw();return true;
 },
 redraw:()=>draw()
};
// ---- 我的配裝 drawer (rn-shelf.js): every set kept in this browser, its unsaved edits first.
// Opened from a side (換來源 ▸ 我的配裝): a set goes on that side. From the tab: on the empty side, or it asks in the row.
const SH={all:false,q:'',more:null,ren:null,renErr:'',renVal:'',ask:null,imp:false,impMsg:'',dup:null,flash:null,later:false,moved:null,alsoMsg:'',links:null,closing:null};
const shortDate=t=>{const d=new Date(t||0);return d.getMonth()+1+'/'+d.getDate()};
const jobName=j=>core.profiles[j]?.name||j,dutyName=d=>core.duties[d]?.[0]||d;
function shelfRows(){
 const L=B.list().filter(e=>core.supportedDuty(e.build.d)&&core.supportedJob(e.build.j));
 const mine=SH.all?L:L.filter(e=>e.build.j===job),q=core.searchKey(SH.q);
 return q?mine.filter(e=>core.searchKey(e.build.n+dutyName(e.build.d)+jobName(e.build.j)).includes(q)):mine;
}
function shelfDrafts(){
 return Object.entries(B.drafts()).flatMap(([k,d])=>{const e=d.base&&B.entry(d.base);if(!e||!SH.all&&e.build.j!==job)return [];return [{k,d,e}]});
}
const onSide=id=>['L','R'].filter(sd=>S[sd]?.kind==='saved'&&S[sd].savedId===id);
function shelfRow(e){
 const id=esc(e.id),b=e.build,sides=onSide(e.id),tv=core.buildPatch(b),dr=B.draft(e.id),lab=B.srcLabel(e);
 const fr=okFrom(e.src),meta=[fr?'':lab,b.p.length+' 件',SH.all||b.d!==duty?dutyName(b.d)+(SH.all?'・'+jobName(b.j):''):'',b.c?'目標 GCD '+esc(b.c):'',
  e.at?shortDate(e.at)+' 存':'',tv!==core.TC_PATCH?tv+' 時存的':'',dr?'● 有未儲存的改動':''].filter(Boolean).join('・');
 const tag=SY?SY_TAG[SY.badge(e.id)]||'':'';
 const main=SH.ren===e.id?'<span class="bs-ren"><label class="sr" for="bsRen">新名稱</label><input id="bsRen" data-bren="'+id+'" value="'+esc(SH.renErr?SH.renVal:b.n)+'" maxlength="29" autocomplete="off" enterkeyhint="done"'+(SH.renErr?' aria-invalid="true" aria-describedby="bsRenErr"':'')+'>'+(SH.renErr?'<small class="nm-err" id="bsRenErr" role="alert">'+esc(SH.renErr)+'</small>':'<small>Enter 存、Esc 取消</small>')+'</span>':
  '<button type="button" class="bs-main" data-bput="'+id+'"><b>'+esc(b.n)+(sides.length?'<span class="bs-on">'+sides.map(sd=>SIDE_NAME[sd]+'邊').join('、')+'正在看</span>':'')+(tag?'<span class="bs-sy">'+tag+'</span>':'')+'</b>'+(fr?UI.srcTag(fr,{link:false}):'')+'<small>'+esc(meta)+'</small></button>';
 const more='<button type="button" class="bs-more" data-bmore="'+id+'" aria-haspopup="menu" aria-expanded="'+(SH.more===e.id)+'" aria-label="'+esc(b.n)+' 的更多動作"><span aria-hidden="true">⋯</span></button>';
 let under='';
 if(SH.more===e.id){  // 圖示按鈕：滑鼠移上或鍵盤 focus 顯示名稱（data-tip）；「複製」類加短字，一眼分得出來；刪除靠右、警示色（仍是 10 秒內可復原）
 // 分「存／改」「複製」兩組，組內不拆開：放得下就一排（沒登入 5 顆）；登入後 6～7 顆放不下時，「複製」和刪除一起換到第二排，不會超出抽屜，刪除也不會單獨落單
 const acts=[
  ['ren','改名','','<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'],
  ['dup','另存一份','','<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'],
  ['link','複製分享連結','連結','<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'],
  ...(SY?.signedIn()?[['slink','複製短連結','短連結','<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/><path d="M19 16v6M16 19h6"/>']]:[]),
  ['code','複製配裝碼','配裝碼','<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>'],
  ...(SY?.badge(e.id)==='other'?[['also','也存到這個帳號','存到帳號','<path d="M17.5 19H8a6 6 0 1 1 5.7-7.9A4.5 4.5 0 1 1 17.5 19Z"/><path d="M12 17v-5M9.5 14.5 12 12l2.5 2.5"/>']]:[]),
  ['del','刪除（10 秒內可復原）','','<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>']]
  .map(([a,t,short,svg])=>[a,'<button type="button" role="menuitem" data-bact="'+a+'" data-bid="'+id+'" aria-label="'+t+'" data-tip="'+t+'"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+svg+'</svg>'+(short?'<span aria-hidden="true">'+short+'</span>':'')+'</button>']);
 const grp=(label,keys)=>'<span class="bs-grp" role="group" aria-label="'+label+'">'+acts.filter(([a])=>keys.includes(a)).map(x=>x[1]).join('')+'</span>';
 under='<div class="bs-menu" role="menu" aria-label="'+esc(b.n)+'">'+grp('存或改名',['ren','dup','also'])+'<span class="bs-tail">'+grp('複製',['link','slink','code'])+acts.find(([a])=>a==='del')[1]+'</span></div>';
}
 if(SH.ask===e.id)under='<div class="bs-ask" role="group" aria-label="要取代哪一邊"><p>兩邊都有配裝了，要取代哪一邊？</p>'+
  '<button type="button" class="btn primary" data-bside="R" data-bid="'+id+'">取代右邊：'+esc(S.R?.name)+'</button><button type="button" class="btn" data-bside="L" data-bid="'+id+'">取代左邊：'+esc(S.L?.name)+'</button></div>';
 return '<li class="bs-row'+(SH.flash===e.id?' is-new':'')+'"><div class="bs-line">'+main+(SH.ren===e.id?'':more)+'</div>'+under+'</li>';
}
function drawShelf(body,sh){
 const o=sh.origin(),drafts=shelfDrafts(),rows=shelfRows(),all=B.list(),h=[];
 sh.setTitle(o?'我的配裝：放到'+SIDE_NAME[o]+'邊':'我的配裝');
 syncBlock(h);
 const moved=B.migrated()?.n||0;
 if(moved&&!store.get('shelfIntro'))h.push('<div class="bs-note" role="note"><p>以前的「我的裝備」已經各存成一套（'+moved+' 套），名稱像「我的裝備（'+esc(dutyName(duty))+'・'+esc(jobName(job))+'）」，標「舊版搬來」。內容沒有刪任何東西，可以改名或刪掉不要的。改裝備不會自動存：改完按「存回這套」。</p><button type="button" class="btn sm" data-bintro>知道了</button></div>');
 if(all.length>B.MAX)h.push('<p class="bs-warn">超過 '+B.MAX+' 套：要再存新的，先刪掉幾套。</p>');
 for(const x of B.legacyChanges())h.push('<div class="bs-note" role="note"><p>舊版配裝健檢有新的改動，要更新「'+esc(x.name)+'」嗎？</p><button type="button" class="btn sm primary" data-blegacy="1" data-bkey="'+esc(x.key)+'">更新</button><button type="button" class="btn sm" data-blegacy="0" data-bkey="'+esc(x.key)+'">略過</button></div>');
 h.push('<div class="bs-filter" role="group" aria-label="顯示哪些"><button type="button" data-ball="0" aria-pressed="'+!SH.all+'">'+esc(jobName(job))+'</button><button type="button" data-ball="1" aria-pressed="'+SH.all+'">全部職業（'+all.length+'）</button></div>');
 if(SH.imp)h.push('<div class="bs-imp"><label for="bsImp">貼上配裝碼或分享連結</label><textarea id="bsImp" rows="3" placeholder="RN-BiS: 開頭的碼，或 bis-set.html 的連結"'+(SH.impMsg?' aria-invalid="true"':'')+'>'+esc(SH.raw||'')+'</textarea>'+
  (SH.impMsg?'<p class="bs-msg" role="status">'+esc(SH.impMsg)+'</p>':'')+
  (SH.dup?'<p class="bs-msg" role="status">這套已經在「我的配裝」裡了：「'+esc(SH.dup.name)+'」（內容完全一樣）</p><button type="button" class="btn sm primary" data-bput="'+esc(SH.dup.id)+'">選這套</button><button type="button" class="btn sm" data-bimpforce>仍要另存一份</button>':'')+
  '<div class="bs-impbtn"><button type="button" class="btn primary" data-bimpgo>存進我的配裝</button><button type="button" class="btn" data-bimp>取消</button></div></div>');
 if(drafts.length){
  h.push('<h3 class="bs-sec draft">未儲存的改動（'+drafts.length+'）</h3><ul class="bs-list">');
  for(const {k,d,e} of drafts){const n=d.changed?.length||0;
   h.push('<li class="bs-row draft"><div class="bs-line"><button type="button" class="bs-main" data-bput="'+esc(e.id)+'"><b>'+esc(e.build.n)+'<span class="bs-un">● 未儲存</span></b><small>改了 '+n+' 件'+(n?'（'+esc(d.changed.slice(0,3).join('、'))+(n>3?' 等':'')+'）':'')+'・'+shortDate(d.at)+(SH.all?'・'+esc(jobName(e.build.j)):'')+'</small></button></div>'+
    '<div class="bs-acts"><button type="button" class="btn sm primary" data-bdraft="back" data-bkey="'+esc(k)+'">存回這套</button><button type="button" class="btn sm" data-bdraft="new" data-bkey="'+esc(k)+'">另存一套</button><button type="button" class="btn sm" data-bdraft="drop" data-bkey="'+esc(k)+'">捨棄改動</button></div></li>');}
  h.push('</ul>');
 }
 const total=SH.all?all.length:savedCount();
 if(total>8)h.push('<input type="search" class="bs-q" id="bsQ" aria-label="搜尋配裝名稱或副本" placeholder="搜尋名稱或副本" value="'+esc(SH.q)+'">');
 if(!rows.length){
  h.push(SH.q?'<p class="bs-empty">找不到「'+esc(SH.q)+'」</p>':'<p class="bs-empty">'+(SH.all?'還沒有存過配裝。':esc(jobName(job))+' 還沒有存過配裝。')+'在比較頁放好一套後按「存成一套」，或用下面的「＋ 匯入配裝」。</p>');
 }else{
  // grouped by duty (this duty first); with 全部職業, by job then duty
  const key=e=>(SH.all?e.build.j+'|':'')+e.build.d,groups=new Map();
  for(const e of rows){const k=key(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e)}
  const rank=k=>{const [j,d]=SH.all?k.split('|'):[job,k];return (j===job?0:1e4+jobRank(j)*100)+(d===duty?0:1+DUTY_KEYS.indexOf(d))};
  for(const k of [...groups.keys()].sort((a,b)=>rank(a)-rank(b))){
   const [j,d]=SH.all?k.split('|'):[job,k];
   h.push('<h3 class="bs-sec">'+esc(dutyName(d))+(SH.all?'・'+esc(jobName(j)):'')+'</h3><ul class="bs-list">'+groups.get(k).map(shelfRow).join('')+'</ul>');
  }
 }
 if(SY)h.push('<p class="bs-priv">登入後會跟著帳號同步（最多 '+B.MAX+' 套）；截圖和未儲存的改動只留在這台。<a href="google-privacy.html#bis">資料怎麼用</a></p>');
 body.innerHTML=h.join('');
}
// ---- the account: status, the first move, another account's sets, short links
const SY_TAG={other:'另一個帳號的配裝',name:'名稱要先改才會同步',quota:'先存在這台（帳號已滿）',rate:'先存在這台（明天補上）',bad:'只存在這台',conflict:'同步衝突：這台的版本'};
const SY_WHY={name:'名稱要先改',quota:'帳號已滿 '+(B?.MAX||80)+' 套',rate:'今天新增已達上限，明天自動補上',bad:'格式帳號不收'};
// The first-login card: sets another account on this browser tried to send and could not (st.from), said as such.
const SY_FROM={quota:'當時那個帳號已滿',rate:'當時那個帳號當天新增已達上限',name:'名稱要先改',bad:'格式帳號不收'};
function fromOther(st){
 const f=Object.entries(st.from||{}).filter(([w])=>SY_FROM[w]),k=f.reduce((a,[,c])=>a+c,0);if(!k)return null;
 return {k,text:'是另一個帳號登入時沒存上去的（'+(f.length===1?SY_FROM[f[0][0]]:f.map(([w,c])=>c+' 套'+SY_FROM[w]).join('、'))+'）'};
}
function signedName(){try{const g=JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me?.prof?.ign;return g?'「'+g+'」':''}catch{return ''}}
function syncBlock(h){
 const st=SY?SY.status():{mode:'none'};
 if(st.mode==='none'){h.push('<p class="bs-where">存在這台瀏覽器。未儲存的改動只在這台。</p>');return}
 if(st.mode==='out'){h.push('<p class="bs-where">存在這台瀏覽器。<a href="me.html#login">登入</a>後，換裝置也看得到。</p>');return}
 if(st.mode==='local'){h.push('<p class="bs-where">存在這台瀏覽器（本機預覽沒有連到後端，不會同步）。</p>');return}
 const who=signedName()||'這個帳號';
 const links=' <button type="button" class="bs-lk" data-bsync="links" aria-expanded="'+!!SH.links+'">我的短連結</button>';
 if(SH.moved){const m=SH.moved,sk=m.skipped||{},why=Object.entries(SY_WHY).filter(([k])=>sk[k]).map(([k,t])=>sk[k]+' 套'+t);
  h.push('<div class="bs-note bs-sync" role="status"><p><b>已存到帳號'+esc(who)+'：'+m.added+' 套。</b>'+(m.dup?m.dup+' 套帳號裡已經有一樣的，沒有重複存。':'')+'</p>'+
   (why.length?'<p>'+why.join('、')+'，這些先存在這台（列表裡有標示）。'+(sk.name?'改好名稱會自動存上去。':'')+'</p>':'')+
   (m.conflict?'<p>同步衝突：兩套都留下了。這台改的那份另存成「…（這台的版本）」。</p>':'')+
   '<button type="button" class="btn sm" data-bsync="ok">知道了</button></div>');
 }
 if(st.mode==='move'){
  if(!st.n&&!st.others.length){h.push('<p class="bs-where">'+(st.msg?esc(st.msg):'正在讀取帳號'+esc(who)+'的配裝…')+'</p>');return}
  if(st.n&&SH.later)h.push('<p class="bs-where">這台有 '+st.n+' 套配裝還沒存到帳號。<button type="button" class="bs-lk" data-bsync="show">存到帳號…</button></p>');
  else if(st.n){
   const ren=st.rename.map(id=>B.entry(id)).filter(Boolean);
   const fo=fromOther(st);
   h.push('<div class="bs-note bs-sync" role="region" aria-label="存到帳號"><p><b>'+(fo&&fo.k===st.n?'這台有 '+st.n+' 套配裝'+fo.text+'。要存到帳號'+esc(who)+'嗎？':'要把這台的 '+st.n+' 套配裝存到帳號'+esc(who)+'嗎？')+'</b>'+
    (fo&&fo.k<st.n?'其中 '+fo.k+' 套'+fo.text+'。':'')+'存了之後，換裝置登入也看得到，之後新增、修改都會自動同步。</p>'+
    (ren.length?'<p>'+(ren.length===st.n?'這 '+ren.length+' 套的名稱含有網址或超過 32 字，要先改名才會存上去：':'其中 '+ren.length+' 套的名稱含有網址或超過 32 字，要先改名才會存上去（其他的照樣存）：')+'</p><ul class="bs-renlist">'+
     ren.map(e=>'<li><span>'+esc(e.build.n)+'</span><button type="button" class="btn sm" data-bsync="ren" data-bid="'+esc(e.id)+'">改名</button></li>').join('')+'</ul>':'')+
    '<button type="button" class="btn sm primary" data-bsync="move"'+(st.busy?' disabled':'')+'>'+(st.busy?'正在存…':'存到帳號')+'</button><button type="button" class="btn sm" data-bsync="later">先不要</button>'+
    (st.msg&&!st.busy?'<p class="bs-msg" role="status">'+esc(st.msg)+'</p>':'')+'</div>');
  }
 }else{
  const w=st.waiting||{},n=Object.values(w).reduce((a,v)=>a+v.length,0);
  h.push('<p class="bs-where" role="status">'+(st.busy?'正在同步…':st.msg?esc(st.msg):'已同步到帳號'+esc(who)+'。')+(n?' <span class="bs-wait">'+n+' 套先存在這台'+(Object.keys(w).length===1?'（'+SY_WHY[Object.keys(w)[0]]+'）':'：'+Object.entries(w).map(([k,v])=>v.length+' 套'+SY_WHY[k]).join('、'))+'。</span>':'')+links+'</p>');
  if(st.conflicts.length)h.push('<div class="bs-note" role="status"><p>同步衝突：兩套都留下了。另一台裝置也改了同一套，這台改的那份另存成「…（這台的版本）」，看過後可以刪掉不要的，或改個名字。</p></div>');
  for(const t of st.notes)h.push('<p class="bs-where" role="status">'+esc(t)+'</p>');
 }
 if(st.others.length)h.push('<div class="bs-note"><p>這台還有 '+st.others.length+' 套是另一個帳號的配裝（列表裡有標示），不會同步到'+esc(who)+'。</p>'+
  '<button type="button" class="btn sm" data-bsync="also"'+(st.busy?' disabled':'')+'>也存到這個帳號</button>'+(SH.alsoMsg?'<p class="bs-msg" role="status">'+esc(SH.alsoMsg)+'</p>':'')+'</div>');
 else if(SH.alsoMsg)h.push('<p class="bs-where" role="status">'+esc(SH.alsoMsg)+'</p>');
 if(SH.links)shortLinks(h);
}
function shortLinks(h){
 const L=SH.links;
 h.push('<div class="bs-imp bs-links" role="region" aria-label="我的短連結"><p class="bs-lh"><b>我的短連結</b><small>打開的人不用登入；關閉後會顯示「這則分享已關閉」。</small></p>');
 if(L.loading)h.push('<p class="bs-msg">正在讀取…</p>');
 else if(L.error)h.push('<p class="bs-msg" role="status">'+esc(L.error)+'</p>');
 else if(!L.shares.length)h.push('<p class="bs-msg">還沒有短連結。在一套配裝的「⋯」選「複製短連結」就會產生。</p>');
 else h.push('<ul class="bs-list">'+L.shares.map(x=>'<li class="bs-row"><div class="bs-line bs-link"><span class="bs-main"><b>'+esc(core.cleanName?core.cleanName(x.name||''):x.name)+'</b><small>'+esc(dutyName(x.duty))+'・'+esc(jobName(x.job))+'・'+shortDate(x.created)+' 產生・'+esc(x.url.replace(/^https?:\/\//,''))+'</small></span>'+
  (SH.closing===x.id?'<span class="bs-acts"><button type="button" class="btn sm primary" data-bsync="lclose2" data-bid="'+esc(x.id)+'">確定關閉</button><button type="button" class="btn sm" data-bsync="lkeep">取消</button></span>':
   '<span class="bs-acts"><button type="button" class="btn sm" data-bsync="lcopy" data-bid="'+esc(x.id)+'">複製</button><button type="button" class="btn sm" data-bsync="lclose" data-bid="'+esc(x.id)+'">關閉</button></span>')+'</div></li>').join('')+'</ul>');
 if(L.msg)h.push('<p class="bs-msg" role="status">'+esc(L.msg)+'</p>');
 h.push('</div>');
}
async function loadLinks(msg,focus){SH.links={loading:true};shelfDraw();const r=await SY.shares();SH.links=r.error?{error:r.error}:{shares:r.shares,msg};
 shelfDraw(focus?'[data-bsync="lcopy"][data-bid="'+focus+'"]':'[data-bsync="links"]');if(focus)shelf.el.querySelector('[data-bsync="lcopy"][data-bid="'+focus+'"]')?.scrollIntoView({block:'nearest'})}
function copyText(t,ok,fail){const no=fail||(()=>shelf.toast('這個瀏覽器不能自動複製，請手動複製：'+t));if(!navigator.clipboard)return no();navigator.clipboard.writeText(t).then(()=>shelf.toast(ok),no)}
async function syncClick(x){
 const a=x.dataset.bsync,id=x.dataset.bid;
 if(a==='later'){SH.later=true;return shelfDraw('[data-bsync="show"]')}
 if(a==='show'){SH.later=false;return shelfDraw('[data-bsync="move"]')}
 if(a==='ok'){SH.moved=null;return shelfDraw('[data-ball="0"]')}
 if(a==='ren'){SH.all=true;SH.ren=id;SH.renErr='';return shelfDraw('#bsRen')}
 if(a==='move'){const r=await SY.move();if(r&&!r.error){SH.moved=r;SH.later=false}relink();draw();return shelfDraw('[data-bsync="ok"],[data-ball="0"]')}
 if(a==='also'){const st=SY.status(),r=await SY.alsoSave(st.others);SH.alsoMsg=r?.error||(r?'已存到這個帳號：'+r.added+' 套'+(r.dup?'；'+r.dup+' 套帳號裡已經有一樣的':'')+(r.quota?'；'+r.quota+' 套因為帳號已滿沒有存':'')+'。':'');SY.schedule(300);return shelfDraw()}
 if(a==='links'){if(SH.links){SH.links=null;return shelfDraw('[data-bsync="links"]')}return loadLinks()}
 if(a==='lcopy'){const x2=SH.links?.shares?.find(s=>s.id===id);if(x2)copyText(x2.url,'已複製短連結');return}
 if(a==='lclose'){SH.closing=id;return shelfDraw('[data-bsync="lclose2"]')}
 if(a==='lkeep'){SH.closing=null;return shelfDraw('[data-bsync="links"]')}
 if(a==='lclose2'){SH.closing=null;const r=await SY.closeShare(id);if(r.error){SH.links={...SH.links,msg:r.error};return shelfDraw()}
  SH.links={shares:SH.links.shares.filter(s=>s.id!==id),msg:'已關閉。打開這個連結的人會看到「這則分享已關閉」。'};return shelfDraw('[data-bsync="links"]')}
}
function shelfFoot(el){
 el.innerHTML='<button type="button" class="btn" data-bimp aria-expanded="'+SH.imp+'">＋ 貼碼匯入</button>'+(photoLabel?'<button type="button" class="btn" data-bshot>＋ 截圖匯入</button>':'');
}
function shelfImport(force){
 const raw=shelf.el.querySelector('#bsImp')?.value||SH.raw||'';SH.raw=raw;SH.dup=null;
 const b=core.readBuildCode(raw);
 if(!b){SH.impMsg=/RN-Note|rn-note/i.test(raw)?'這是筆記碼，不是配裝碼。':'讀不出這段配裝碼，請確認整段都有貼上。';return shelfDraw('#bsImp')}
 if(b.v!==1||!core.supportedDuty(b.d)||!core.supportedJob(b.j)){SH.impMsg='這段配裝碼的格式比這一頁新，請重新整理後再試。';return shelfDraw('#bsImp')}
 if(!core.context({duty:b.d,job:b.j}).hydrateBuild(b)){SH.impMsg='這套裡有這一頁不認得的裝備或魔晶石。';return shelfDraw('#bsImp')}
 {const m=core.nameProblem?.(b.n);if(m){SH.impMsg=M.codeNameMsg(m,'存進「我的配裝」');return shelfDraw('#bsImp')}}
 const r=B.add(b,{src:{k:'share'},force:!!force});
 if(r.dup){SH.dup={id:r.dup.id,name:r.dup.build.n};SH.impMsg='';return shelfDraw('[data-bput="'+r.dup.id+'"]')}
 if(r.error){SH.impMsg=r.error;return shelfDraw('#bsImp')}
 SH.imp=false;SH.impMsg='';SH.raw='';SH.flash=r.entry.id;if(r.entry.build.j!==job)SH.all=true;
 shelfDraw('[data-bput="'+r.entry.id+'"]');shelf.toast('已存進「我的配裝」：'+r.entry.build.n+'，點它就能放到比較頁');
}
function shelfDraw(focus){shelf.redraw();if(focus)(shelf.el.querySelector(focus)||shelf.el.querySelector('.rn-shelf-close'))?.focus({preventScroll:false})}
function shelfPut(id,sd){
 SH.ask=null;SH.more=null;const r=putEntry(id,sd||shelf.origin());
 if(r.ask){SH.ask=id;return shelfDraw('[data-bside="R"]')}
 if(r.error){SH.impMsg='';return shelfDraw()}
 shelf.close();
}
// One click handler for the drawer (it is outside #bisCompare).
function shelfClick(e){
 const t=e.target;
 const g=(sel)=>t.closest(sel);
 if(SH.more&&!g('.bs-menu,[data-bmore]')){SH.more=null;shelfDraw()}
 let x;
 if(x=g('[data-bsync]')){syncClick(x);return}
 if(x=g('[data-bintro]')){store.set('shelfIntro',1);return shelfDraw('[data-ball="0"]')}
 if(x=g('[data-ball]')){SH.all=x.dataset.ball==='1';SH.ask=null;return shelfDraw('[data-ball="'+x.dataset.ball+'"]')}
 if(x=g('[data-bimpgo]'))return shelfImport(false);
 if(x=g('[data-bimpforce]'))return shelfImport(true);
 if(x=g('[data-bshot]')){const o=shelf.origin();const sd=o==='L'||o==='R'?o:!S.L?'L':!S.R?'R':'L';shotToShelf={sd};shelf.close();photoEvent('bis-compare:photo',{sd});return}
 if(x=g('[data-bimp]')){SH.imp=!SH.imp;SH.impMsg='';if(!SH.imp)SH.raw='';SH.dup=null;return shelfDraw(SH.imp?'#bsImp':'[data-bimp]')}
 if(x=g('[data-blegacy]')){const r=B.resolveLegacy(x.dataset.bkey,x.dataset.blegacy==='1');relink();draw();shelfDraw('[data-ball="0"]');if(r?.error)shelf.toast(r.error);else if(x.dataset.blegacy==='1')shelf.toast('已更新「'+(r.entry?.build.n||'')+'」');return}
 if(x=g('[data-bside]'))return shelfPut(x.dataset.bid,x.dataset.bside);
 if(x=g('[data-bput]'))return shelfPut(x.dataset.bput);
 if(x=g('[data-bmore]')){SH.more=SH.more===x.dataset.bmore?null:x.dataset.bmore;SH.ask=null;return shelfDraw(SH.more?'[data-bact="ren"][data-bid="'+SH.more+'"]':'[data-bmore="'+x.dataset.bmore+'"]')}
 if(x=g('[data-bdraft]')){
  const k=x.dataset.bkey,d=B.draft(k),e=d&&B.entry(d.base);if(!e)return shelfDraw();
  if(x.dataset.bdraft==='back'){
   if(B.stale(k)){shelf.toast('「'+e.build.n+'」在別的分頁改過了，先打開它再決定要不要蓋過。');return}
   const r=B.saveDraft(k);if(r.error)return shelf.toast(r.error);relink();draw();shelfDraw('[data-bput="'+k+'"]');shelf.toast('已存回「'+r.entry.build.n+'」');return}
  if(x.dataset.bdraft==='new'){const r=B.saveDraft(k,{asNew:true});if(r.error)return shelf.toast(r.error);relink();draw();SH.ren=r.entry.id;SH.flash=r.entry.id;return shelfDraw('#bsRen')}
  if(x.dataset.bdraft==='drop'){const tok=B.dropDraft(k);relink();draw();shelfDraw('[data-bput="'+e.id+'"]');
   shelf.toast('已捨棄「'+e.build.n+'」的改動',()=>{B.undo(tok);relink();draw()});return}
 }
 if(x=g('[data-bact]')){
  const id=x.dataset.bid,e=B.entry(id);SH.more=null;if(!e)return shelfDraw();
  const a=x.dataset.bact;
  if(a==='ren'){SH.ren=id;return shelfDraw('#bsRen')}
  if(a==='dup'){const r=B.add(e.build,{src:e.src,force:true,name:B.freeName(e.build.d,e.build.j,e.build.n)});if(r.error)return shelf.toast(r.error);SH.ren=r.entry.id;SH.flash=r.entry.id;return shelfDraw('#bsRen')}
  if(a==='link'||a==='code'){const t2=a==='link'?M.shareLink(e.build,root.location.href):core.pasteCode(e.build);
   navigator.clipboard?.writeText(t2).then(()=>shelf.toast(a==='link'?'已複製「'+e.build.n+'」的分享連結（連結不含名稱）':'已複製「'+e.build.n+'」的配裝碼'),()=>shelf.toast('這個瀏覽器不能自動複製，請手動複製：'+t2));
   return shelfDraw('[data-bmore="'+id+'"]')}
  if(a==='slink'){
   const raw=B.stored().find(r=>r.id===id);shelfDraw('[data-bmore="'+id+'"]');
   SY.share(raw?raw.build:e.build).then(r=>{if(r.error)return shelf.toast(r.error);
    copyText(r.url,'已複製「'+e.build.n+'」的短連結'+(r.existing?'（之前產生過，是同一條）':'')+'。打開的人會看到配裝名稱。',
     ()=>loadLinks('短連結已經產生，按「複製」把它複製下來。',r.id));if(SH.links)loadLinks()});
   return}
  if(a==='also'){SY.alsoSave([id]).then(r=>{shelf.toast(r?.error||(r?.added?'已存到這個帳號：'+e.build.n:r?.dup?'帳號裡已經有一樣的配裝':'帳號已滿，沒有存'));SY.schedule(300);shelfDraw()});return shelfDraw('[data-bmore="'+id+'"]')}
  if(a==='del'){
   const tok=B.remove(id);if(!tok)return shelf.toast('這個瀏覽器目前無法刪除。');
   relink();draw();shelfDraw('.bs-main,[data-ball="0"]');
   const back=shelf.toast('已刪除「'+e.build.n+'」'+(tok.draft?'（連同還沒存的改動）':''),()=>{B.undo(tok);for(const sd of ['L','R'])if(S[sd]?.deletedId===id)S[sd]={...S[sd],kind:'saved',savedId:id,deletedId:undefined};relink();draw()});
   back?.focus();return}
 }
}
function shelfKey(e){
 const t=e.target;
 if(t.matches?.('[data-bren]')){
  if(e.key==='Enter'){e.preventDefault();const r=B.rename(t.dataset.bren,t.value);if(r.error&&core.nameProblem?.(t.value)){SH.renErr=r.error;SH.renVal=t.value;return shelfDraw('#bsRen')}SH.ren=null;SH.renErr='';if(r.error)shelf.toast(r.error);relink();draw();shelfDraw('[data-bput="'+t.dataset.bren+'"]')}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();const id=t.dataset.bren;SH.ren=null;SH.renErr='';shelfDraw('[data-bput="'+id+'"]')}
  return}
 if(e.key==='Escape'&&(SH.more||SH.ask)){e.preventDefault();e.stopPropagation();const f=SH.more?'[data-bmore="'+SH.more+'"]':'[data-bput="'+SH.ask+'"]';SH.more=null;SH.ask=null;shelfDraw(f)}
}
function makeShelf(){
 if(!B||!root.RNShelf)return;
 shelf=root.RNShelf.create({id:'rnBuildsShelf',title:'我的配裝',count:()=>savedCount(),
  badge:()=>{const n=Object.values(B.drafts()).filter(d=>d.base&&B.entry(d.base)).length;return n?(isMobile()?'未存 '+n:'未存'):''},
  draw:(body,sh)=>drawShelf(body,sh),foot:el=>shelfFoot(el)});
 shelf.el.addEventListener('click',shelfClick);
 shelf.el.addEventListener('keydown',shelfKey,true);
 shelf.el.addEventListener('compositionend',e=>{if(e.target.id==='bsQ')e.target.dispatchEvent(new Event('input',{bubbles:true}))});
 shelf.el.addEventListener('input',e=>{if(e.target.id==='bsQ'&&!e.isComposing){SH.q=e.target.value;const at=e.target.selectionStart;shelf.redraw();const q=shelf.el.querySelector('#bsQ');q?.focus();q?.setSelectionRange(at,at)}});
 // Blur on the rename box keeps the name typed (as Enter does): the name box never loses what was typed.
 shelf.el.addEventListener('focusout',e=>{const t=e.target;if(t.matches?.('[data-bren]')&&SH.ren===t.dataset.bren&&shelf.el.contains(e.relatedTarget)&&!e.relatedTarget.matches('.rn-shelf-close')){const r=B.rename(t.dataset.bren,t.value);SH.ren=null;SH.renErr='';if(!r.error){relink();draw()}else shelf.toast(r.error+'名稱沒有改。');setTimeout(()=>shelf.redraw(),0)}});
 root.RNShelf.guardLinks({
  pending:()=>Object.entries(B.drafts()).flatMap(([k,d])=>{const e=!d.warned&&d.base&&B.entry(d.base);return e?[{key:k,name:e.build.n,n:d.changed?.length||1,saveable:!B.stale(k)}]:[]}),
  save:k=>{const r=B.saveDraft(k);return !!r.entry},
  done:keys=>keys.forEach(k=>B.markWarned(k))});
}
$('tcVer').innerHTML=UI.tcLine(core);
const legacyHref=()=>{const a=$('legacyLink');if(a)a.href='bis-check-legacy.html?'+new URLSearchParams({duty,job});UI.pageLinks(duty,job)};
makeShelf();
if(SY){
 SY.start();
 addEventListener('pagehide',()=>SY.flush());
 for(const ev of ['rn-user-changed','focus','online'])addEventListener(ev,()=>SY.start());
 addEventListener('storage',e=>{if(e.key==='raid-notes-sched'){SH.moved=null;SH.later=false;SH.links=null;SH.alsoMsg='';SY.start();shelf?.redraw()}});
}
setMobile();restore({park:true});
const FIRST=store.get('sets.'+duty+'.'+job)==null&&!S.L&&!S.R;
legacyStart();fromQuick();if(FIRST&&!S.L&&!S.R&&!LEGACY)firstLook({target:!(TEAM&&askQ.get('teamGoal'))});  // the team's target goes on the right instead
teamStart();receive();ownFetch();openGear();legacyHref();draw();
if(side)requestAnimationFrame(()=>{const d=$('deck');d.scrollLeft=d.clientWidth});
})(typeof window!=='undefined'?window:globalThis);
