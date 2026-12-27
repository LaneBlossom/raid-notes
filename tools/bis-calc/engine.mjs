// Offline BiS search (tools/bis-calc): the best set per GCD tier for one duty x job, under the site's own model.
// Everything that decides a number goes through bis-core (assess for sync and materia, routeScorer for the single-hit
// estimate, setMetrics for GCD and score, routeLevelOf for how hard a piece is to get), so the result is what the site
// itself would show for that set. This file only searches: which items, which materia.
//
// Search: per slot, every item x materia mix is reduced to its synced stat vector; a mix another one beats on every
// stat at the same speed and no higher cost is dropped, and at most `per` are kept per speed value (ordered by the
// score gradient). Slots are then added one by one keeping the best `beam` partial sets per speed total. It is a beam
// search, not an exact one: tools/bis-calc/README.md says how wide is wide enough.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

export const ENGINE_VERSION='7';
export const KEYS=['d','w','c','t','h','n','s','p'];
const SPEED=KEYS.indexOf('s');

// bis-core and the data blocks of bis-check.html, read the way api/tests read them.
export function loadSite(root=new URL('../../',import.meta.url)){
 const html=readFileSync(new URL('bis-check.html',root),'utf8');
 const raw={};
 for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
 const parse=id=>JSON.parse(raw[id]);
 const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
 sandbox.window=sandbox;
 runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
 const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
  extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
 return {core:sandbox.BisCore.create(data),data};
}

// The three versions a player picks from (rules of the site owner, 2026-12-25; tools/bis-calc/rules.mjs checks them on
// the out files by the gear itself). None uses gear from a field zone, a deep dungeon, no longer handed out or without a
// known source (candidates). savage / ultimate: whether such pieces may be used (isSavage, isUltimate).
// - graduation 畢業: the strongest set at the GCD; savage, ultimate weapons (the duty's own too) and relics allowed.
// - balanced 平衡: within maxLoss of graduation, the fewest savage pieces, then the easiest to get (sum of pieceLevel). No
//   ultimate weapon; when no set without one comes within maxLoss, within maxLoss of the strongest without one. Never
//   weaker than progression of the same tier (balancedFloor; site owner, 2026-12-27).
// - progression 開荒: no savage, no ultimate weapon; within maxLoss of the strongest such set, the fewest weeks of tomestones.
export const VERSIONS={
 graduation:{label:'畢業',savage:true,ultimate:true},
 progression:{label:'開荒',savage:false,ultimate:false,tierUpgrade:false,relicPairs:true,maxLoss:.005},
 balanced:{label:'平衡',savage:true,ultimate:false,relicPairs:true,maxLoss:.005},
};
// The upgraded tomestone gear of each savage duty's own tier, by English name. Progression of that duty wears none of it
// (tierUpgrade: false; site owner, 2026-12-27): it takes ten weeks. The gear not upgraded is allowed. A new savage tier
// gets its line here and in rules.mjs.
export const TIER_UPGRADE={cruiser:/^Augmented Historia /};
// Route level of a piece (bis-core routeLevelNames: 1 easy … 5 savage / ultimate). An unknown source counts as the
// hardest, so nothing leans on a piece whose source is still to be checked.
export const UNKNOWN_ROUTE_LEVEL=5;

// Pieces a set may use. Relic weapons whose substats the player assigns (custom) come in through relicChoices.
// Under a sync cap, gear up to UNDER_CAP item levels below it still counts: it keeps its materia, which can beat the
// synced stats of better gear (TEA i475: some built-in sets wear i450 / i460 pieces).
// Without a sync cap the pool starts UNDER_CAP below the top item level: crafted i740 and tomestone i750 gear (what a set
// without savage is made of) are in it.
export const UNDER_CAP=30;
// rules: one of VERSIONS, or {savage, ultimate, relic, field} of its own. relic:false leaves relic weapons out, field:true
// lets field-zone and deep dungeon gear in (only to tell how much weaker a set is without).
export function candidates(core,ctx,duty,{savage=true,ultimate=true,relic=true,field=false,tierUpgrade=true}){
 const own=tierUpgrade?null:TIER_UPGRADE[duty],cap=core.duties[duty][2]??core.tcInfo.maxItemLevel,low=Math.min(cap,core.tcInfo.maxItemLevel)-UNDER_CAP;
 return ctx.catalog.filter(g=>core.verifiedTwGear(g)&&(!g.custom||ctx.relicRules(g))&&!g.simulated&&g.il>=low&&ctx.itemRoute(g).type!=='unknown'&&
  (field||!isField(ctx,g))&&(savage||!isSavage(core,ctx,g))&&(ultimate||!isUltimate(ctx,duty,g))&&(relic||!isRelic(ctx,g))&&!own?.test(g.en||''));
}
// The upgrade materials of this tier's tomestone gear that the TC server also sells for hunt rewards and alliance raid
// coins (official TC patch notes 7.3): armor and accessories. The weapon material, 疾雷強化藥, is there for savage books only.
// All three of the tier before (界雷…, Augmented Quetzalli i730) are sold that way too (TC notes 7.1, the weapon's 7.15).
// https://www.ffxiv.com.tw/web/special/patchnote_log/patch_7.3_notes.html  patch_7.1_notes.html  patch_7.15_notes.html
export const FREE_MATERIAL=/疾雷強化纖維|疾雷硬化藥/;
// A savage piece: drops and book gear of any savage tier, and gear upgraded with a material only savage gives.
export const isSavage=(core,ctx,g)=>acquire(core,ctx,g).kind==='savage';
// A weapon had for clearing an ultimate, this duty (its own reward) or another.
export const isUltimate=(ctx,duty,g)=>ctx.itemRoute(g).type==='ultimate'||!!ctx.requiresThisClear(g,duty);
// What the progression set may not use.
export const needsThisClear=(core,ctx,duty,g)=>isSavage(core,ctx,g)||isUltimate(ctx,duty,g);

// How a piece is had and how soon, for the page and for the progression version.
// kind: craft 生產／市場 (today) · old 舊裝 (older content without a weekly limit: today) · tomes 詩學 N 石 (this tier's
// tomestones, TOMES_PER_WEEK a week) · savage 零式 · ultimate 絕本獎勵 · other 其他 (this tier's other content, gated in
// ways the data does not count: normal raid tokens, alliance raid upgrades, the extreme and relic weapons, field
// tokens) · unknown 來源待核對. Only tomes are counted in weeks (craft and old take none); every other kind is listed as
// not counted.
// This tier starts CURRENT_TIER_BELOW item levels under the TC top item level (7.3: i765, so i740: crafted and normal
// raid gear of the tier).
export const CURRENT_TOMES=/(\d+)\s*(?:亞拉戈)?數理神典石/;
export const TOMES_PER_WEEK=450;
export const CURRENT_TIER_BELOW=25;
// Gear bis-core has no route for (itemRoute 'unknown': not checked yet, or no longer handed out) is in no set (candidates).
export const ACQUIRE_LABELS={craft:'生產／市場',old:'舊裝',tomes:'詩學',savage:'零式',ultimate:'絕本獎勵',field:'獨立地圖',other:'其他',unknown:'來源待核對'};
export function acquire(core,ctx,g){
 const r=ctx.itemRoute(g),cost=r.cost||'',current=g.il>=core.tcInfo.maxItemLevel-CURRENT_TIER_BELOW;
 const out=kind=>({kind,label:ACQUIRE_LABELS[kind]});
 if(r.type==='market')return out('craft');
 if(r.type==='raid'&&/零式/.test(r.short||'')||r.type==='oldraid'&&/零式/.test(r.short||'')||r.type==='upgrade'&&/斷章/.test(cost)&&!FREE_MATERIAL.test(cost))return out('savage');
 // Upgraded without savage: the tomestones of the piece it is made from, and the material (not counted, as extra).
 const free=r.type==='upgrade'&&FREE_MATERIAL.exec(cost);
 if(free){const tomes=+CURRENT_TOMES.exec(core.tomeCost[g.slot])[1];return {kind:'tomes',label:`詩學 ${tomes} 石＋${free[0]}`,tomes,extra:free[0]}}
 if(r.type==='ultimate')return out('ultimate');
 // Armor of the field zones (bis-core route 'field': Occult Crescent, Eureka, Bozja): farmed on a map of their own.
 if(r.type==='field')return {kind:'field',label:`${ACQUIRE_LABELS.field}（${r.short}）`};
 if(r.type==='tokens'){
  // 劍盾整組共 500: the sword and the shield of a paladin are bought together; each piece counts half.
  const m=CURRENT_TOMES.exec(cost);
  if(m){
   const pair=/整組共/.test(cost),extra=cost.slice(m.index+m[0].length).replace(/^\s*[＋+]/,'').trim();
   return {kind:'tomes',label:`詩學 ${+m[1]} 石`+(pair?'（劍盾整組）':'')+(extra?`＋${extra}`:''),tomes:pair?+m[1]/2:+m[1],...(extra?{extra}:{})};
  }
 }
 if(r.type==='unknown')return out('unknown');
 if(!current&&['dungeon','poetics','oldraid','tokens','upgrade','extreme'].includes(r.type))return out('old');
 return out('other');
}
// The weeks of tomestones a set needs, from nothing: ceil(tomes / TOMES_PER_WEEK). uncounted: the slots whose time is
// not in the estimate (savage, ultimate, other, unknown).
export function setWeeks(core,ctx,pieces){
 let tomes=0;const uncounted=[];
 for(const p of pieces){
  const g=ctx.catalog.find(x=>x.id===p.id),a=g?acquire(core,ctx,g):{kind:'unknown'};
  if(a.kind==='tomes')tomes+=a.tomes;else if(a.kind!=='craft'&&a.kind!=='old')uncounted.push(p.slot);
 }
 return {weeks:Math.ceil(tomes/TOMES_PER_WEEK),tomes,uncounted};
}
// A paladin gets the shield of a relic step with its sword. So the shield adds nothing to what a set costs, and outside
// 畢業 it is worn with that very sword or not at all (VERSIONS relicPairs).
const relicShield=(ctx,g)=>g.slot==='盾牌'&&isRelic(ctx,g);
const relicStep=(ctx,g)=>g.il+ctx.itemRoute(g).short;
const pairFits=(ctx,sword,shield)=>!relicShield(ctx,shield)||isRelic(ctx,sword)&&relicStep(ctx,sword)===relicStep(ctx,shield);

// The search cost of a piece for the progression version, in weeks: tomes / TOMES_PER_WEEK, craft and old 0, any other
// kind 1 (so the soonest set does not lean on a source whose time is not counted).
export const weeksCost=(core,ctx,g)=>{if(relicShield(ctx,g))return 0;const a=acquire(core,ctx,g);return a.kind==='tomes'?a.tomes/TOMES_PER_WEEK:a.kind==='craft'||a.kind==='old'?0:1};
// Field-zone armor (route 'field') and relic weapons (光武: route 'relic' or a custom relic) as the page names them.
export const isField=(ctx,g)=>ctx.itemRoute(g).type==='field';
export const isRelic=(ctx,g)=>['武器','盾牌'].includes(g.slot)&&(!!g.custom||ctx.itemRoute(g).type==='relic');
// The substat assignments of a relic weapon, as bis-core relicConfig inputs. Manderville ('order'): two stats get the
// large value and one the small. Bozja ('points'): every stat up to max, total points shared. For every skill speed
// in steps of RELIC_SPEED_STEP (so a GCD tier can be hit), the rest goes to two or more stats either filled one after
// another or split evenly: under a sync cap every stat is cut to the same cap, so spreading beats filling.
// Under a sync cap each substat of the weapon is cut to the cap of the slot, so a stat is filled only up to that cap
// (points past it are lost: TEA two-handed Blade's 184, not 210), and every skill speed value is tried (step 1): the cap leaves
// few values, and the exact one a GCD tier needs can be any (TEA SAM 2.14: 8).
export const RELIC_SPEED_STEP=3;
export function relicChoices(ctx,g){
 const rules=ctx.relicRules(g),keys=ctx.relicAttrs();if(!rules)return [];
 const cap=ctx.dutyCap(),synced=!!cap&&g.il>cap;
 const r=synced&&rules.mode==='points'?{...rules,max:Math.min(rules.max,ctx.caps[g.slot]?.[1]??rules.max)}:rules,step=synced?1:RELIC_SPEED_STEP;
 const out=[];
 if(r.mode==='order'){
  for(const a of keys)for(const b of keys)for(const c of keys)if(a<b&&c!==a&&c!==b)out.push([a,b,c]);
  return out;
 }
 const other=keys.filter(k=>k!=='s'),speeds=new Set([0]);
 for(let s=step;s<=r.max;s+=step)speeds.add(s);
 speeds.add(Math.min(r.max,r.total-2*r.max));speeds.add(r.max);
 const orders=[];
 const perm=(rest,acc)=>{if(acc.length>=2)orders.push(acc);for(const k of rest)perm(rest.filter(x=>x!==k),[...acc,k])};
 perm(other,[]);
 for(const s of speeds)for(const order of orders){
  const fill={},even={};let left=r.total-s,eleft=r.total-s;
  for(const k of order){const v=Math.min(r.max,left);if(v>0)fill[k]=v;left-=v}
  order.forEach((k,i)=>{const v=Math.min(r.max,Math.ceil(eleft/(order.length-i)));if(v>0)even[k]=v;eleft-=v});
  for(const q of [fill,even])out.push(s?{s,...q}:{...q});
 }
 return out;
}

// The meal the page applies by default (bis-compare.js defaultMeal, shared by 配裝比較 and 套用): the first built-in
// set's source meal for this job, else the duty default, swapped for the job's top meal with the same stat pair.
// The sets are searched with it, so the page's own suggestions agree with them. bis-calc.test checks the page still
// picks it this way.
export function pageMeal(ctx){
 const info=ctx.presetSourceMeal(0)||ctx.dutyDefaultMeal();
 return info?(ctx.resolveDefaultMeal(info,{})||info).meal:null;
}
// How hard a piece is to get, for 'the easiest' of the balanced version (site owner, 2026-12-25): the page's route level
// (bis-core routeLevelOf), but savage is 5 also when it is an upgrade, and a normal raid or a 24-man raid is as a dungeon
// (3), the chaotic alliance raid (滅暗雲) between that and savage (4). bis-core puts every upgrade at 2, every raid at 5.
export function pieceLevel(core,ctx,g){
 if(isSavage(core,ctx,g))return 5;
 if(relicShield(ctx,g))return 0;
 const r=ctx.itemRoute(g);
 if(r.type==='raid'||r.type==='oldraid')return r.short==='滅暗雲'?4:3;
 return ctx.routeLevelOf(g)??UNKNOWN_ROUTE_LEVEL;
}

// The single-hit estimate of bis-core makeScorer (no food), on a stat vector in KEYS order, without crossing into the
// vm for every partial set. checkScorer compares it with ctx.routeScorer on random vectors before every search, so the
// copy cannot drift from the site: a mismatch stops the run.
// meal: a bis-core food object or null. Each of its lines adds min(cap, floor((stat + level base) * pct / 100)), as
// bis-core mealDelta; checkScorer holds the copy to the site's scorer for the same meal.
export function nativeScorer(core,duty,job,meal=null){
 const level=core.levelData[core.duties[duty][1]],{main,div}=level,p=core.profiles[job],tank=!!p.tank,guaranteed=p.hit==='guaranteed';
 const apK=tank?level.tank:level.other,apF=Math.floor(main*p.mod/100),wdF=main*p.mod/1000;
 const lines=mealLines(meal,level);
 return v=>{
  const d=v[0],w=v[1];if(!w||!d)return 0;
  let c=v[2],t=v[3],h=v[4],n=v[5];
  for(let q=0;q<lines.length;q++){const l=lines[q],i=l[0],x=i===2?c:i===3?t:i===4?h:n,y=x+Math.min(l[2],Math.floor((x+l[3])*l[1]/100));if(i===2)c=y;else if(i===3)t=y;else if(i===4)h=y;else n=y}
  const ap=(100+Math.trunc(apK*(apF+d-main)/main))/100,wd=Math.floor(wdF+w)/100;
  const cMult=(1400+Math.floor(200*c/div))/1000,ten=tank?(1000+Math.floor(112*n/div))/1000:1;
  if(guaranteed)return ap*wd*ten*((1000+Math.floor(140*t/div))/1000+Math.floor(140*h/div)/1000)*cMult*1.25;
  const cRate=Math.min(1,Math.max(0,Math.floor(200*c/div+50)/1000)),dRate=Math.min(1,Math.max(0,Math.floor(550*h/div)/1000));
  return ap*wd*((1000+Math.floor(140*t/div))/1000)*ten*(1+cRate*(cMult-1))*(1+.25*dRate);
 };
}
// The lines of a meal that change the single-hit estimate, as [vector index, pct, cap, level base] (crit, det, DH,
// tenacity; skill / spell speed only moves the GCD and goes through setMetrics).
const MEAL_KEYS={27:2,44:3,22:4,19:5};
function mealLines(meal,level){
 if(!meal)return [];
 return (meal.stats||[]).filter(([id])=>MEAL_KEYS[id]!==undefined).map(([id,pct,cap])=>[MEAL_KEYS[id],pct,cap,id===44?level.main:level.sub]);
}
export function checkScorer(ctx,job,fast,meal=null){
 const site=ctx.routeScorer(job,meal),Z={};
 let seed=12345;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
 for(let i=0;i<3000;i++){
  const v=[rnd(6000)+1,rnd(200)+1,rnd(4000),rnd(4000),rnd(3000),rnd(2000),rnd(2000),rnd(2000)];
  const a=site(Object.fromEntries(KEYS.map((k,j)=>[k,v[j]])),Z,Z)||0,b=fast(v);
  if(Math.abs(a-b)>1e-12*Math.max(1,a))throw new Error(`nativeScorer differs from bis-core for ${job}: ${v} ${a} ${b}`);
 }
}

// A binary min-heap on rk (ties: the higher cost is the smaller), for the beam.
const less=(a,b)=>a.rk<b.rk||a.rk===b.rk&&a.c>b.c;
function heapPush(h,x){h.push(x);let i=h.length-1;while(i>0){const p=(i-1)>>1;if(!less(h[i],h[p]))break;[h[i],h[p]]=[h[p],h[i]];i=p}}
function heapReplace(h,x){h[0]=x;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<h.length&&less(h[l],h[m]))m=l;if(r<h.length&&less(h[r],h[m]))m=r;if(m===i)break;[h[i],h[m]]=[h[m],h[i]];i=m}}

// Every materia mix of one item, as {vec, cost, picks}.
// An item above the duty's sync cap loses its materia, so it has one option.
// The mixes are the same for every search of one duty and job, and listing them is most of a search's time: kept for the
// last one asked for (itemMixes); only the cost differs.
let MIXES={};
export function itemOptions(ctx,data,g,cap=null,costOf=()=>0){
 const key=ctx.duty+' '+ctx.job;if(MIXES.key!==key||MIXES.data!==data)MIXES={key,data,by:new Map(),useful:new Map()};
 let list=MIXES.by.get(g.id);if(!list)MIXES.by.set(g.id,list=itemMixes(ctx,data,g,cap));
 const cost=costOf(ctx,g);return list.map(({vec,picks})=>({vec,cost,picks}));
}
// The mixes worth trying: not those another mix of the item beats or equals on every stat at the same speed.
export function usefulOptions(ctx,data,g,cap,costOf){
 let list=(itemOptions(ctx,data,g,cap,costOf),MIXES.useful.get(g.id));
 if(!list){
  const by=new Map(),sum=o=>o.vec.reduce((a,x)=>a+x,0);list=[];
  for(const o of MIXES.by.get(g.id)){const s=o.vec[SPEED];if(!by.has(s))by.set(s,[]);by.get(s).push(o)}
  for(const arr of by.values()){const keep=[];for(const o of arr.map(o=>[sum(o),o]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]))if(!keep.some(p=>p.vec.every((x,i)=>x>=o.vec[i])))keep.push(o);list.push(...keep)}
  MIXES.useful.set(g.id,list);
 }
 const cost=costOf(ctx,g);return list.map(({vec,picks})=>({vec,cost,picks}));
}
function itemMixes(ctx,data,g,cap){
 if(g.custom){
  const out=new Map();
  for(const q of relicChoices(ctx,g)){
   const cfg=ctx.relicConfig(g,q);if(!cfg)continue;
   const v=ctx.assess(ctx.withRelic(g,cfg),[]).synced;if(!v)continue;
   const vec=KEYS.map(k=>v[k]||0),key=vec.join();
   if(!out.has(key))out.set(key,{vec,picks:[{id:g.id,melds:[],relic:q}]});
  }
  return [...out.values()];
 }
 const a=data.meldData[g.id],n=cap!==null&&g.il>cap?0:a?(a[1]?5:a[0]):0,out=new Map();
 const tried=new Set(),stones=Array.from({length:n},(_,i)=>[0,...ctx.candidateStones(g,i)]);
 const rec=(i,melds)=>{
  if(i===n){
   // The same stones in another order give the same stats.
   const same=[...melds].sort().join();if(tried.has(same))return;
   const v=ctx.assess(g,melds).synced;if(!v)return;tried.add(same);
   const vec=KEYS.map(k=>v[k]||0),key=vec.join();
   if(!out.has(key))out.set(key,{vec,picks:[{id:g.id,melds:melds.filter(Boolean).map(Number)}]});
   return;
  }
  for(const s of stones[i])rec(i+1,[...melds,s]);
 };
 rec(0,[]);return [...out.values()];
}

// Drop options another option at the same speed beats on every stat at no higher cost; then keep `per` per speed.
// per: a number, or [least, most]: the most where the options have few speeds (share).
// sv: how many savage pieces the option is (search maxSavage), step: the relic step of a sword or shield; each kept apart.
const share=(width,total,n)=>Array.isArray(width)?Math.max(width[0],Math.min(width[1],Math.floor(total/Math.max(1,n)))):width;
function prune(list,weights,per){
 const by=new Map();
 for(const o of list){const s=o.vec[SPEED]*4+(o.sv||0)+(o.step?'|'+o.step:'');if(!by.has(s))by.set(s,[]);by.get(s).push(o)}
 per=share(per,1500,new Set(list.map(o=>o.vec[SPEED])).size);
 const lin=o=>o.vec.reduce((a,x,i)=>a+x*weights[i],0);
 const out=[];
 for(const group of by.values()){
  const seen=new Set(),keep=[],arr=group.map(o=>[lin(o),o]).sort((x,y)=>y[0]-x[0]||x[1].cost-y[1].cost).map(x=>x[1]);
  for(const o of arr){
   const key=o.vec.join()+'|'+o.cost+'|'+(o.sv||0);if(seen.has(key))continue;seen.add(key);
   if(keep.some(p=>p.cost<=o.cost&&p.vec.every((x,i)=>i===SPEED||x>=o.vec[i])))continue;
   keep.push(o);if(keep.length>=per)break;
  }
  out.push(...keep);
 }
 return out;
}

// Search one duty x job x version. One row per GCD from the job's slowest down to minGcd (default 0.12 faster).
// lambda > 0 trades score for acquisition cost: rank = log(score) - lambda * cost.
// tier: one GCD ('2.50'): only sets at exactly that GCD (a narrower, faster search).
// version: a key of VERSIONS, or rules for candidates. cost: 'level' (pieceLevel) or 'weeks' (weeksCost, progression).
// maxSavage: at most that many savage pieces, and the best set of every count is returned (row.savage), not only the
// best of all: partial sets of different counts do not push each other out. minSavage: partial sets that cannot come to
// that many any more are dropped (much faster when most pieces are savage).
// beam, per: how many partial sets per speed total and options per speed; [least, most] shares a fixed amount of work out
// among the speeds, so a tier with few of them is searched wide and one with many is not (it needs it less).
// start: 'crit' ranks from a set with the most crit in every slot. Crit raises both its rate and its damage, so sets with
// almost none and sets with a lot can both be peaks; the default start leads to one of them only (DSR DNC 2.50 ended
// 0.14% low, 2026-12-25). It is a second run, not a better one: it can end lower too (DSR BLM 2.31).
export function search({core,data,duty,job,version='graduation',beam:width=2000,per=40,lambda=0,minGcd=null,tier=null,meal=null,cost='level',maxSavage=null,minSavage=0,start=null,log=()=>{}}){
 const rules=typeof version==='string'?VERSIONS[version]:version;if(!rules)throw new Error('unknown version '+version);
 const ctx=core.context({duty,job,meal});
 const pool=candidates(core,ctx,duty,rules);
 const cap=core.duties[duty][2]??null;
 const score=nativeScorer(core,duty,job,meal);checkScorer(ctx,job,score,meal);
 const joined=rules.relicPairs&&ctx.slots.includes('盾牌'),slots=ctx.slots.filter(k=>k!=='右戒');
 // The shield right after the sword: a relic shield goes with the sword of its own step (o.step, relicPairs).
 if(joined)slots.splice(1,0,slots.splice(slots.indexOf('盾牌'),1)[0]);
 const costOf=pieceCost(core,cost),track=maxSavage!==null;
 const options=g=>{const list=usefulOptions(ctx,data,g,cap,costOf);if(track&&isSavage(core,ctx,g))for(const o of list)o.sv=1;if(joined&&(g.slot==='武器'||g.slot==='盾牌')&&isRelic(ctx,g)){const s=relicStep(ctx,g);for(const o of list)o.step=s}return list};
 const kindOf=k=>k==='左戒'?'戒指':k;
 const of=k=>pool.filter(g=>g.slot===kindOf(k)).flatMap(options);
 const raw=slots.map(k=>k==='左戒'?[]:of(k));
 const ringRaw=pool.filter(g=>g.slot==='戒指').map(g=>({g,o:options(g)}));
 // Gradient weights at a typical full set (each slot's best by score, speed ignored).
 const CRIT=KEYS.indexOf('c');
 let value=start==='crit'?v=>v[CRIT]*1e6+score(v):score;
 const bestOf=list=>list.reduce((b,o)=>!b||value(o.vec)>value(b.vec)?o:b,null);
 const ringBest=bestOf(ringRaw.flatMap(r=>r.o));
 const typical=KEYS.map((_,i)=>raw.reduce((a,list,si)=>{const b=slots[si]==='左戒'?ringBest:bestOf(list);return a+(b?b.vec[i]*(slots[si]==='左戒'?2:1):0)},0));
 const base=score(typical);
 const weights=KEYS.map((k,i)=>i===SPEED?0:(score(typical.map((x,j)=>j===i?x+100:x))-base)/100);
 if(start)value=v=>v.reduce((a,x,i)=>a+x*weights[i],0);
 const opts=slots.map((k,si)=>{
  if(k!=='左戒')return prune(raw[si],weights,per);
  // Two rings as one slot: the same unique ring cannot be worn twice.
  const rings=ringRaw.map(r=>({g:r.g,o:prune(r.o,weights,per)}));
  const pairs=[];
  for(let i=0;i<rings.length;i++)for(let j=i;j<rings.length;j++){
   if(i===j&&data.meldData[rings[i].g.id]?.[2])continue;
   for(const x of rings[i].o)for(const y of rings[j].o)pairs.push({vec:x.vec.map((v,q)=>v+y.vec[q]),cost:x.cost+y.cost,sv:(x.sv||0)+(y.sv||0),picks:[...x.picks,...y.picks]});
  }
  return prune(pairs,weights,per);
 });
 const zero=Object.fromEntries(KEYS.map(k=>[k,0]));
 const gcd0=ctx.setMetrics(zero,{meal}).gcd;
 const floor=minGcd??Math.round((gcd0-.12)*100)/100;
 const range=tier?ctx.routeSpeedRange(+tier):null;
 if(tier&&!range)return {ctx,rows:[],gcd0};
 const sMax=range?range[1]:(ctx.routeSpeedRange(floor)||[0,4000])[1];
 // Partial sets are ranked as if each remaining slot took its best option by score (speed ignored): comparing bare
 // partial sums would favour whatever stat the first slots happen to carry, since the score is not additive.
 const rest=opts.map((_,si)=>KEYS.map((__,i)=>opts.slice(si+1).reduce((a,list)=>a+(bestOf(list)?.vec[i]||0),0)));
 let states=[{vec:KEYS.map(()=>0),cost:0,sv:0,link:null}];
 // The most speed the slots still to come can add: a set of one tier that cannot reach its speed any more is dropped.
 const sMin=range?range[0]:-Infinity,most=opts.map((_,si)=>opts.slice(si+1).reduce((a,list)=>a+list.reduce((m,o)=>Math.max(m,o.vec[SPEED]),0),0));
 const svLeft=opts.map((_,si)=>opts.slice(si+1).reduce((a,list)=>a+list.reduce((m,o)=>Math.max(m,o.sv||0),0),0));
 const tmp=new Array(KEYS.length);
 for(let si=0;si<slots.length;si++){
  // Per speed total, a min-heap of the best `beam` extensions by rank (no array per candidate: most are dropped).
  const heaps=new Map(),R=rest[si];
  // Options of the same speed, savage count and relic step go to the same heap: looked up once for each state.
  const groups=new Map();
  for(const o of opts[si]){const k=o.vec[SPEED]+'|'+(o.sv||0)+'|'+(o.step||'');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)}
  const from=new Set(states.map(s=>s.vec[SPEED])),to=new Set();
  for(const s of new Set(opts[si].map(o=>o.vec[SPEED])))for(const f of from)if(f+s<=sMax&&f+s+most[si]>=sMin)to.add(f+s);
  const beam=share(width,16000,to.size),sword=slots[si]==='武器',shield=slots[si]==='盾牌',lists=[...groups.values()],sr=new Array(KEYS.length);
  for(const st of states){
   const sv=st.vec;for(let i=0;i<sr.length;i++)sr[i]=sv[i]+R[i];
   for(const list of lists){
    const {vec,step,sv:s=0}=list[0],sp=sv[SPEED]+vec[SPEED],n=st.sv+s;
    if(sp>sMax||sp+most[si]<sMin||track&&(n>maxSavage||n+svLeft[si]<minSavage)||step&&shield&&step!==st.link.o.step)continue;
    const at=step&&sword?sp*16+n+step:sp*16+n;let h=heaps.get(at);if(!h)heaps.set(at,h=[]);
    for(const o of list){
     const ov=o.vec;for(let i=0;i<tmp.length;i++)tmp[i]=sr[i]+ov[i];
     const c=st.cost+o.cost,sc=score(tmp)||1e-9,rk=lambda?Math.log(sc)-lambda*c:sc;
     if(h.length<beam)heapPush(h,{rk,c,st,o});
     else if(rk>h[0].rk||rk===h[0].rk&&c<h[0].c)heapReplace(h,{rk,c,st,o});
    }
   }
  }
  states=[];
  for(const h of heaps.values()){
   // The same stats at a higher cost never helps: keep the cheapest of equal vectors.
   const seen=new Map();
   for(const e of h){
    const vec=e.st.vec.map((x,i)=>x+e.o.vec[i]),key=vec.join(),cur=seen.get(key);
    if(!cur||e.c<cur.cost)seen.set(key,{vec,cost:e.c,sv:e.st.sv+(e.o.sv||0),link:{o:e.o,prev:e.st.link}});
   }
   states.push(...seen.values());
  }
  log(`${slots[si]} options=${opts[si].length} states=${states.length}`);
 }
 const unroll=l=>{const r=[];while(l){r.unshift(...l.o.picks);l=l.prev}return r};
 const best=new Map();
 for(const s of states){
  const totals=Object.fromEntries(KEYS.map((k,i)=>[k,s.vec[i]])),m=ctx.setMetrics(totals,{meal});
  if(tier?m.gcd.toFixed(2)!==tier:m.gcd<floor-1e-9)continue;
  const g=m.gcd.toFixed(2),at=g+'|'+s.sv,cur=best.get(at),r=Math.log(m.score)-lambda*s.cost;
  if(!cur||r>cur.r+1e-12||Math.abs(r-cur.r)<=1e-12&&s.cost<cur.cost)best.set(at,{r,gcd:g,score:m.score,cost:s.cost,totals,link:s.link});
 }
 const rows=[...best.values()].sort((a,b)=>b.gcd-a.gcd);
 for(const r of rows){r.pieces=placePieces(ctx.slots,slots,unroll(r.link));r.savage=savageCount(core,ctx,r.pieces);delete r.link;delete r.r}
 return {ctx,rows,gcd0};
}

// The picks in slot order, the two rings split back to 左戒 / 右戒.
function placePieces(all,slots,picks){
 const out=[];let i=0;
 for(const k of slots){
  if(k==='左戒'){out.push({slot:'左戒',...picks[i++]});out.push({slot:'右戒',...picks[i++]});}
  else out.push({slot:k,...picks[i++]});
 }
 return out.sort((a,b)=>all.indexOf(a.slot)-all.indexOf(b.slot));
}

export const pieceCost=(core,cost)=>cost==='weeks'?(ctx,g)=>weeksCost(core,ctx,g):(ctx,g)=>pieceLevel(core,ctx,g);
export const savageCount=(core,ctx,pieces)=>pieces.filter(p=>isSavage(core,ctx,ctx.catalog.find(x=>x.id===p.id))).length;
// Which of two sets a version takes, among sets at or above its floor. Graduation: the stronger. Balanced: fewer savage
// pieces, then the easier. Progression: fewer weeks of tomestones. Equal: the stronger, then the
// cheaper, then the lower summed pieceLevel (level, where the caller has it).
export const better=version=>(a,b)=>{
 const level=(a.level??0)-(b.level??0);
 const strong=Math.abs(a.score-b.score)>1e-9?b.score-a.score:0;
 if(version==='graduation')return strong||a.savage-b.savage||a.cost-b.cost||level;
 return (version==='balanced'?a.savage-b.savage:0)||(Math.abs(a.cost-b.cost)>1e-9?a.cost-b.cost:0)||strong||level;
};
export const take=(version,rows,floor=0)=>rows.filter(r=>r.score>=floor-1e-9).sort(better(version))[0]||null;

// The least a balanced set may score, before the fewest savage pieces are looked for: within maxLoss of the strongest set,
// or of the strongest without an ultimate weapon when that one is itself out of reach; and never under progression.
export function balancedFloor(top,noUltimate,progression){
 const near=1-VERSIONS.balanced.maxLoss;
 return Math.max((noUltimate>=top*near?top:noUltimate)*near,progression??0);
}

// The materia mixes of one item with what `better` compares.
const slotOptions=(core,data,ctx,g,cap,costOf)=>{
 const level=pieceLevel(core,ctx,g),savage=isSavage(core,ctx,g)?1:0;
 return usefulOptions(ctx,data,g,cap,costOf).map(o=>({vec:o.vec,cost:o.cost,level,savage,pick:o.picks[0]}));
};

// Change one slot at a time (another item, other materia) while that makes a better set of the version at the same GCD, at
// or above `floor`: the beam can stop one change short. pool: the rules it may take pieces from.
export function polish({core,data,ctx,duty,job,version,pool=version,row,floor=0,meal,cost='level'}){
 const cap=core.duties[duty][2]??null,range=ctx.routeSpeedRange(+row.gcd),score=nativeScorer(core,duty,job,meal),costOf=pieceCost(core,cost),better_=better(version);
 const rules=typeof pool==='string'?VERSIONS[pool]:pool,items=candidates(core,ctx,duty,rules),cache=new Map();
 const opts=slot=>{const kind=/戒/.test(slot)?'戒指':slot;
  if(!cache.has(kind))cache.set(kind,items.filter(g=>g.slot===kind).flatMap(g=>slotOptions(core,data,ctx,g,cap,costOf)));
  return cache.get(kind)};
 const gearOf=id=>ctx.catalog.find(x=>x.id===id);
 let cur={...row,level:row.pieces.reduce((a,p)=>a+pieceLevel(core,ctx,gearOf(p.id)),0)};
 for(let round=0;round<40;round++){
  let best=null;
  cur.pieces.forEach((p,i)=>{
   const mine=pieceVec(ctx,p),g=ctx.catalog.find(x=>x.id===p.id),bare=KEYS.map((k,q)=>cur.totals[k]-mine[q]),other=/戒/.test(p.slot)?cur.pieces.find((q,j)=>j!==i&&/戒/.test(q.slot)).id:null;
   const c0=cur.cost-costOf(ctx,g),s0=cur.savage-(isSavage(core,ctx,g)?1:0),l0=cur.level-pieceLevel(core,ctx,g);
   const mate=rules.relicPairs&&cur.pieces.find(q=>q.slot===({武器:'盾牌',盾牌:'武器'})[p.slot]);
   for(const o of opts(p.slot)){
    if(mate){const a=gearOf(o.pick.id),b=gearOf(mate.id);if(!(p.slot==='武器'?pairFits(ctx,a,b):pairFits(ctx,b,a)))continue}
    if(o.pick.id===other&&data.meldData[other]?.[2])continue;
    const v=bare.map((x,q)=>x+o.vec[q]);if(v[SPEED]<range[0]||v[SPEED]>range[1])continue;
    const n={score:score(v),cost:c0+o.cost,savage:s0+o.savage,level:l0+o.level};
    if(n.score>=floor-1e-9&&better_(n,best||cur)<0)best={...n,i,o,v};
   }
  });
  if(!best)break;
  const totals=Object.fromEntries(KEYS.map((k,q)=>[k,best.v[q]])),m=ctx.setMetrics(totals,{meal});
  if(m.gcd.toFixed(2)!==row.gcd)throw new Error(`polish: ${duty} ${job} ${row.gcd}: the speed range gives ${m.gcd}`);
  cur={gcd:row.gcd,score:m.score,cost:best.cost,savage:best.savage,level:best.level,totals,pieces:cur.pieces.map((p,i)=>i===best.i?{slot:p.slot,...best.o.pick}:p)};
 }
 return cur;
}
const pieceVec=(ctx,p)=>{const g=ctx.catalog.find(x=>x.id===p.id),v=p.relic?ctx.assess(ctx.withRelic(g,ctx.relicConfig(g,p.relic)),[]).synced:ctx.assess(g,p.melds||[]).synced;return KEYS.map(k=>v?.[k]||0)};

// A set from an earlier out file as a search row of `version` at `gcd` (a warm start: the beam can lose a set an
// earlier run found, TEA SAM 1.89). Null unless every piece is in the version's pool and the set is
// still at that GCD; score and cost are recomputed under the current model.
export function rowFromBuild({core,ctx,duty,version,build,gcd,meal,cost='level'}){
 if(!build?.p)return null;
 const pool=new Set(candidates(core,ctx,duty,typeof version==='string'?VERSIONS[version]:version).map(g=>g.id)),costOf=pieceCost(core,cost);
 const rules=typeof version==='string'?VERSIONS[version]:version,pieces=[],tot=Object.fromEntries(KEYS.map(k=>[k,0]));let c=0;
 for(const [si,id,melds,relic] of build.p){
  const g=ctx.catalog.find(x=>x.id===id);if(!g||!pool.has(id))return null;
  if(g.custom&&!relic)return null;
  const v=relic?ctx.assess(ctx.withRelic(g,ctx.relicConfig(g,relic)),[]).synced:ctx.assess(g,melds||[]).synced;if(!v)return null;
  for(const k of KEYS)tot[k]+=v[k]||0;
  c+=costOf(ctx,g);pieces.push({slot:ctx.slots[si],id,melds:melds||[],...(relic?{relic}:{})});
 }
 const gearIn=slot=>ctx.catalog.find(x=>x.id===pieces.find(p=>p.slot===slot)?.id),sword=gearIn('武器'),shield=gearIn('盾牌');
 if(rules.relicPairs&&sword&&shield&&!pairFits(ctx,sword,shield))return null;
 const m=ctx.setMetrics(tot,{meal});
 return m.gcd.toFixed(2)===gcd?{gcd,score:m.score,cost:c,savage:savageCount(core,ctx,pieces),totals:tot,pieces}:null;
}

// One set as a site build record (bis-core hydrateBuild / buildCode read it); tv = the TC patch it was made under.
export function toBuild({ctx,duty,job,tv,name,row}){
 return {v:1,tv,d:duty,j:job,n:name,g:'author',c:row.gcd,p:row.pieces.map(p=>[ctx.slots.indexOf(p.slot),p.id,p.melds,p.relic??null,''])};
}
