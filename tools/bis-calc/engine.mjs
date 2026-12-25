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

// The three versions a player picks from.
// - graduation 畢業: everything obtainable on the pinned TC patch, the duty's own clear reward included.
// - progression 開荒 (decided 2026-12-20 by the site owner, who may change it): what a player has before setting foot in
//   savage: no savage drop or book gear, no tomestone gear upgraded with savage materials, not the duty's own clear
//   reward (needsThisClear). Among those, the set that is ready soonest: the fewest weeks of tomestones within maxLoss of
//   the best such set at the same GCD (acquire / setWeeks).
// - balanced 平衡: within maxLoss of graduation at the same GCD, at the lowest acquisition cost (sum of route levels).
export const VERSIONS={
 graduation:{label:'畢業',clearReward:true},
 progression:{label:'開荒',clearReward:false,maxLoss:.005},
 balanced:{label:'平衡',clearReward:true,maxLoss:.005},
};
// Route level of a piece (bis-core routeLevelNames: 1 easy … 5 savage / ultimate). An unknown source counts as the
// hardest, so the balanced version never leans on a piece whose source is still to be checked.
export const UNKNOWN_ROUTE_LEVEL=5;

// Pieces a set may use. Relic weapons whose substats the player assigns (custom) come in through relicChoices.
// Under a sync cap, gear up to UNDER_CAP item levels below it still counts: it keeps its materia, which can beat the
// synced stats of better gear (TEA i475: some built-in sets wear i450 / i460 pieces).
// Without a sync cap the graduation pool starts 10 below the top item level; the progression pool starts UNDER_CAP below,
// so crafted i740 and tomestone i750 gear (what a set without savage is made of) are in it.
export const UNDER_CAP=30;
export function candidates(core,ctx,duty,{clearReward}){
 const cap=core.duties[duty][2]??core.tcInfo.maxItemLevel;
 const low=Math.min(cap,core.tcInfo.maxItemLevel)-(core.duties[duty][2]||!clearReward?UNDER_CAP:10);
 return ctx.catalog.filter(g=>core.verifiedTwGear(g)&&(!g.custom||ctx.relicRules(g))&&!g.simulated&&g.il>=low&&(clearReward||!needsThisClear(core,ctx,duty,g)));
}
// What the progression set may not use (decided 2026-12-20 by the site owner, who may change it): the duty's own clear
// reward (bis-core requiresThisClear: an ultimate's weapon), and for a savage tier and an ultimate alike anything that
// needs savage (acquire kind 'savage': coffer drops and book gear of any savage tier, tomestone gear upgraded with
// savage materials). Plain tomestone gear, crafted gear, old gear and other sources stay, as the source sheet's
// 開荒配裝（零式過渡目標）: what can be had before setting foot in savage.
export function needsThisClear(core,ctx,duty,g){
 return !!ctx.requiresThisClear(g,duty)||acquire(core,ctx,g).kind==='savage';
}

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
// Old savage and ultimate gear bis-core has no route for yet (itemRoute 'unknown'), by English name: Pandæmonium
// Anabaseios savage (i640), Alphascape savage (Omega, i400 / i405), and every ultimate weapon (Ultimate ...). Other
// unknown series stay unknown: allowed in progression, not counted in weeks, listed as 來源待核對.
export const UNROUTED_SAVAGE=/^(Anabaseios|Omega) /,UNROUTED_ULTIMATE=/^Ultimate /;
export const ACQUIRE_LABELS={craft:'生產／市場',old:'舊裝',tomes:'詩學',savage:'零式',ultimate:'絕本獎勵',field:'獨立地圖',other:'其他',unknown:'來源待核對'};
export function acquire(core,ctx,g){
 const r=ctx.itemRoute(g),cost=r.cost||'',current=g.il>=core.tcInfo.maxItemLevel-CURRENT_TIER_BELOW;
 const out=kind=>({kind,label:ACQUIRE_LABELS[kind]});
 if(r.type==='market')return out('craft');
 if(r.type==='raid'&&/零式/.test(r.short||'')||r.type==='oldraid'&&/零式/.test(r.short||'')||r.type==='upgrade'&&/斷章/.test(cost))return out('savage');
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
 if(r.type==='unknown')return out(UNROUTED_SAVAGE.test(g.en||'')?'savage':UNROUTED_ULTIMATE.test(g.en||'')?'ultimate':'unknown');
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
// The search cost of a piece for the progression version, in weeks: tomes / TOMES_PER_WEEK, craft and old 0, field
// FIELD_WEEKS (decided 2026-12-23: as hard as savage, used only when nothing else comes within maxLoss), any other kind 1
// (so the soonest set does not lean on a source whose time is not counted).
export const FIELD_WEEKS=10;
export const weeksCost=(core,ctx,g)=>{const a=acquire(core,ctx,g);return a.kind==='tomes'?a.tomes/TOMES_PER_WEEK:a.kind==='craft'||a.kind==='old'?0:a.kind==='field'?FIELD_WEEKS:1};
// Field-zone armor (route 'field') and relic weapons (光武: route 'relic' or a custom relic) as the page names them.
export const isField=(ctx,g)=>ctx.itemRoute(g).type==='field';
export const isRelic=(ctx,g)=>['武器','盾牌'].includes(g.slot)&&(!!g.custom||ctx.itemRoute(g).type==='relic');
// When the best set without any field-zone armor is at most this much weaker than the strongest set of the version,
// only sets without any are used (avoidField). One value for the three versions. 0.6%, decided 2026-12-25 by the
// site owner so that no set wears any: the largest gap found was 0.585% (UwU NIN); bis-calc.test fails if one does.
export const FIELD_MAX_LOSS=.006;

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
export const routeCost=(ctx,g)=>ctx.routeLevelOf(g)??UNKNOWN_ROUTE_LEVEL;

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
  if(lines.length){const a=[0,0,c,t,h,n];for(const [i,pct,cap,base] of lines)a[i]+=Math.min(cap,Math.floor((a[i]+base)*pct/100));c=a[2];t=a[3];h=a[4];n=a[5];}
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
export function itemOptions(ctx,data,g,cap=null,costOf=routeCost){
 if(g.custom){
  const out=new Map(),c=costOf(ctx,g);
  for(const q of relicChoices(ctx,g)){
   const cfg=ctx.relicConfig(g,q);if(!cfg)continue;
   const v=ctx.assess(ctx.withRelic(g,cfg),[]).synced;if(!v)continue;
   const vec=KEYS.map(k=>v[k]||0),key=vec.join();
   if(!out.has(key))out.set(key,{vec,cost:c,picks:[{id:g.id,melds:[],relic:q}]});
  }
  return [...out.values()];
 }
 const a=data.meldData[g.id],n=cap!==null&&g.il>cap?0:a?(a[1]?5:a[0]):0,out=new Map(),c=costOf(ctx,g);
 const rec=(i,melds)=>{
  if(i===n){
   const v=ctx.assess(g,melds).synced;if(!v)return;
   const vec=KEYS.map(k=>v[k]||0),key=vec.join();
   if(!out.has(key))out.set(key,{vec,cost:c,picks:[{id:g.id,melds:melds.filter(Boolean).map(Number)}]});
   return;
  }
  for(const s of [0,...ctx.candidateStones(g,i)])rec(i+1,[...melds,s]);
 };
 rec(0,[]);return [...out.values()];
}

// Drop options another option at the same speed beats on every stat at no higher cost; then keep `per` per speed.
function prune(list,weights,per){
 const by=new Map();
 for(const o of list){const s=o.vec[SPEED];if(!by.has(s))by.set(s,[]);by.get(s).push(o)}
 const lin=o=>o.vec.reduce((a,x,i)=>a+x*weights[i],0);
 const out=[];
 for(const arr of by.values()){
  const seen=new Set(),keep=[];
  arr.sort((x,y)=>lin(y)-lin(x)||x.cost-y.cost);
  for(const o of arr){
   const key=o.vec.join()+'|'+o.cost;if(seen.has(key))continue;seen.add(key);
   if(keep.some(p=>p.cost<=o.cost&&p.vec.every((x,i)=>i===SPEED||x>=o.vec[i])))continue;
   keep.push(o);if(keep.length>=per)break;
  }
  out.push(...keep);
 }
 return out;
}

// Search one duty x job x version. One row per GCD from the job's slowest down to minGcd (default 0.12 faster).
// lambda > 0 trades score for acquisition cost: rank = log(score) - lambda * cost (used for the balanced version).
// tier: one GCD ('2.50'): only sets at exactly that GCD (a narrower, faster search, used to refine the common tiers).
// cost: 'route' (route levels, bis-core routeLevelOf) or 'weeks' (weeksCost, for the progression version).
// exclude: a predicate (ctx, g) for pieces this run may not use (graduation without field-zone armor).
// start: 'crit' ranks from a set with the most crit in every slot. Crit raises both its rate and its damage, so sets with
// almost none and sets with a lot can both be peaks; the default start leads to one of them only (DSR DNC 2.50 ended
// 0.14% low, 2026-12-25). It is a second run, not a better one: it can end lower too (DSR BLM 2.31).
export function search({core,data,duty,job,version='graduation',beam=2000,per=40,lambda=0,minGcd=null,tier=null,meal=null,cost='route',exclude=null,start=null,log=()=>{}}){
 const rules=VERSIONS[version];if(!rules)throw new Error('unknown version '+version);
 const ctx=core.context({duty,job,meal});
 const pool=candidates(core,ctx,duty,rules).filter(g=>!exclude?.(ctx,g));
 const cap=core.duties[duty][2]??null;
 const score=nativeScorer(core,duty,job,meal);checkScorer(ctx,job,score,meal);
 const slots=ctx.slots.filter(k=>k!=='右戒');
 const costOf=cost==='weeks'?(c,g)=>weeksCost(core,c,g):routeCost;
 const kindOf=k=>k==='左戒'?'戒指':k;
 const raw=slots.map(k=>k==='左戒'?[]:pool.filter(g=>g.slot===kindOf(k)).flatMap(g=>itemOptions(ctx,data,g,cap,costOf)));
 const ringRaw=pool.filter(g=>g.slot==='戒指').map(g=>({g,o:itemOptions(ctx,data,g,cap,costOf)}));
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
   for(const x of rings[i].o)for(const y of rings[j].o)pairs.push({vec:x.vec.map((v,q)=>v+y.vec[q]),cost:x.cost+y.cost,picks:[...x.picks,...y.picks]});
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
 let states=[{vec:KEYS.map(()=>0),cost:0,link:null}];
 const tmp=new Array(KEYS.length);
 for(let si=0;si<slots.length;si++){
  // Per speed total, a min-heap of the best `beam` extensions by rank (no array per candidate: most are dropped).
  const heaps=new Map(),R=rest[si];
  for(const st of states){
   const sv=st.vec;
   for(const o of opts[si]){
    const ov=o.vec,sp=sv[SPEED]+ov[SPEED];if(sp>sMax)continue;
    for(let i=0;i<tmp.length;i++)tmp[i]=sv[i]+ov[i]+R[i];
    const c=st.cost+o.cost,rk=Math.log(score(tmp)||1e-9)-lambda*c;
    let h=heaps.get(sp);if(!h)heaps.set(sp,h=[]);
    if(h.length<beam)heapPush(h,{rk,c,st,o});
    else if(rk>h[0].rk||rk===h[0].rk&&c<h[0].c)heapReplace(h,{rk,c,st,o});
   }
  }
  states=[];
  for(const h of heaps.values()){
   // The same stats at a higher cost never helps: keep the cheapest of equal vectors.
   const seen=new Map();
   for(const e of h){
    const vec=e.st.vec.map((x,i)=>x+e.o.vec[i]),key=vec.join(),cur=seen.get(key);
    if(!cur||e.c<cur.cost)seen.set(key,{vec,cost:e.c,link:{o:e.o,prev:e.st.link}});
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
  const g=m.gcd.toFixed(2),cur=best.get(g),r=Math.log(m.score)-lambda*s.cost;
  if(!cur||r>cur.r+1e-12||Math.abs(r-cur.r)<=1e-12&&s.cost<cur.cost)best.set(g,{r,gcd:g,score:m.score,cost:s.cost,totals,link:s.link});
 }
 const rows=[...best.values()].sort((a,b)=>b.gcd-a.gcd);
 for(const r of rows){r.pieces=placePieces(slots,unroll(r.link));delete r.link;delete r.r}
 return {ctx,rows,gcd0};
}

// The picks in slot order, the two rings split back to 左戒 / 右戒.
function placePieces(slots,picks){
 const out=[];let i=0;
 for(const k of slots){
  if(k==='左戒'){out.push({slot:'左戒',...picks[i++]});out.push({slot:'右戒',...picks[i++]});}
  else out.push({slot:k,...picks[i++]});
 }
 return out;
}

// The set of a version, without field-zone armor where the rule asks for it.
// rows: what the runs found. wears(row): it has field-zone armor. plain(): the rows of a search that may not use any,
// asked for only when the set the version would take wears some. maxLoss 0 = the strongest set (graduation), else the
// cheapest within maxLoss of the strongest (balanced, progression). top: the score of a stronger set known from elsewhere.
// - The best plain set is within `limit` of the strongest: only plain sets count, and the cheapest is taken no further
//   from the strongest than maxLoss, or than the best plain set itself when that is further (the two never add up).
// - It is not: the plain rows still compete under the version's normal rule (the first runs can miss a cheap plain set).
// Returns {row, withField}: withField = the score of the set given up, when that was the stronger one.
export function avoidField({rows,wears,plain,maxLoss=0,top=0,limit=FIELD_MAX_LOSS}){
 const best=list=>list.reduce((a,b)=>!a||b.score>a.score?b:a,null);
 const take=(list,floor)=>maxLoss?list.filter(r=>r.score>=floor).sort((a,b)=>a.cost-b.cost||b.score-a.score)[0]:best(list);
 const first=best(rows);if(!first)return {row:null,withField:null};
 let high=Math.max(top,first.score);
 const pick=take(rows,high*(1-maxLoss))||first;
 if(!wears(pick))return {row:pick,withField:null};
 const without=[...rows.filter(r=>!wears(r)),...plain()],bare=best(without);
 if(!bare)return {row:pick,withField:null};
 high=Math.max(high,bare.score);
 const row=bare.score>=high*(1-limit)?take(without,Math.min(high*(1-maxLoss),bare.score)):take([...rows,...without],high*(1-maxLoss))||pick;
 return {row,withField:!wears(row)&&pick.score>row.score?pick.score:null};
}

// A set from an earlier out file as a search row of `version` at `gcd` (a warm start: the beam can lose a set an
// earlier run found, TEA SAM 1.89). Null unless every piece is in the version's pool (exclude applied) and the set is
// still at that GCD; score and cost are recomputed under the current model.
export function rowFromBuild({core,ctx,duty,version,build,gcd,meal,cost='route',exclude=null}){
 if(!build?.p)return null;
 const pool=new Set(candidates(core,ctx,duty,VERSIONS[version]).filter(g=>!exclude?.(ctx,g)).map(g=>g.id));
 const costOf=cost==='weeks'?(g=>weeksCost(core,ctx,g)):(g=>routeCost(ctx,g));
 const pieces=[],tot=Object.fromEntries(KEYS.map(k=>[k,0]));let c=0;
 for(const [si,id,melds,relic] of build.p){
  const g=ctx.catalog.find(x=>x.id===id);if(!g||!pool.has(id))return null;
  if(g.custom&&!relic)return null;
  const v=relic?ctx.assess(ctx.withRelic(g,ctx.relicConfig(g,relic)),[]).synced:ctx.assess(g,melds||[]).synced;if(!v)return null;
  for(const k of KEYS)tot[k]+=v[k]||0;
  c+=costOf(g);pieces.push({slot:ctx.slots[si],id,melds:melds||[],...(relic?{relic}:{})});
 }
 const m=ctx.setMetrics(tot,{meal});
 return m.gcd.toFixed(2)===gcd?{gcd,score:m.score,cost:c,totals:tot,pieces}:null;
}

// 沒有光武的話: the same set with every relic weapon (and PLD shield) swapped for the best piece of the slot that is not a
// relic and not field-zone armor (any materia), from the version's own pool. If the GCD moves off the tier, one more
// slot is changed to win it back (the best such change). Not a new search: a set built around the weapon could do a
// little better. pieces: [{slot, id, melds, relic}]; returns null when the set wears no relic.
export function noRelic({core,data,ctx,duty,version,pieces,gcd,meal}){
 const cap=core.duties[duty][2]??null,pool=candidates(core,ctx,duty,VERSIONS[version]);
 const vecOf=p=>{const g=ctx.catalog.find(x=>x.id===p.id);const v=p.relic?ctx.assess(ctx.withRelic(g,ctx.relicConfig(g,p.relic)),[]).synced:ctx.assess(g,p.melds||[]).synced;return KEYS.map(k=>v?.[k]||0)};
 let cur=pieces.map(p=>({...p,g:ctx.catalog.find(x=>x.id===p.id),vec:vecOf(p)}));
 const idx=cur.map((p,i)=>isRelic(ctx,p.g)?i:-1).filter(i=>i>=0);if(!idx.length)return null;
 const sum=list=>Object.fromEntries(KEYS.map((k,i)=>[k,list.reduce((a,p)=>a+p.vec[i],0)]));
 const base=ctx.setMetrics(sum(cur),{meal});
 const cache=new Map();
 const opts=slot=>{const kind=slot==='左戒'||slot==='右戒'?'戒指':slot;
  if(!cache.has(kind))cache.set(kind,pool.filter(g=>g.slot===kind&&!isRelic(ctx,g)&&!isField(ctx,g)&&!g.custom).flatMap(g=>itemOptions(ctx,data,g,cap).map(o=>({g,vec:o.vec,melds:o.picks[0].melds}))));
  return cache.get(kind)};
 const swapped=[];
 for(const i of idx){
  let best=null,same=null;
  for(const o of opts(cur[i].slot)){const m=ctx.setMetrics(sum(cur.map((p,j)=>j===i?o:p)),{meal});
   if(!best||m.score>best.m.score)best={o,m};if(m.gcd.toFixed(2)===gcd&&(!same||m.score>same.m.score))same={o,m}}
  const pick=same||best;if(!pick)return null;
  cur[i]={slot:cur[i].slot,id:pick.o.g.id,melds:pick.o.melds,relic:null,g:pick.o.g,vec:pick.o.vec};swapped.push(cur[i].slot);
 }
 let m=ctx.setMetrics(sum(cur),{meal}),fix=null;
 if(m.gcd.toFixed(2)!==gcd){
  let best=null;
  cur.forEach((p,j)=>{if(idx.includes(j)||p.relic)return;for(const o of opts(p.slot)){const mm=ctx.setMetrics(sum(cur.map((q,k)=>k===j?o:q)),{meal});if(mm.gcd.toFixed(2)===gcd&&(!best||mm.score>best.mm.score))best={j,o,mm}}});
  if(best){fix={slot:cur[best.j].slot,from:cur[best.j].id,to:best.o.g.id};cur[best.j]={slot:cur[best.j].slot,id:best.o.g.id,melds:best.o.melds,relic:null,g:best.o.g,vec:best.o.vec};m=best.mm}
 }
 return {gcd:m.gcd.toFixed(2),sameGcd:m.gcd.toFixed(2)===gcd,score:m.score,lossPct:100*(1-m.score/base.score),swapped,fix,
  pieces:cur.map(({slot,id,melds,relic})=>({slot,id,melds:melds||[],relic:relic??null}))};
}

// One set as a site build record (bis-core hydrateBuild / buildCode read it); tv = the TC patch it was made under.
export function toBuild({ctx,duty,job,tv,name,row}){
 return {v:1,tv,d:duty,j:job,n:name,g:'author',c:row.gcd,p:row.pieces.map(p=>[ctx.slots.indexOf(p.slot),p.id,p.melds,p.relic??null,''])};
}
