// Parity: bis-core.js must give exactly the same results as the calculations still inlined in bis-check.html (v1).
// Both sides get the same data (the JSON blocks of bis-check.html) and the same inputs; any difference fails.
// Covers every duty x job x built-in reference set (sync, materia, food, GCD, single-hit estimate, rates, tier steps,
// item sources, build codes, relic allocation), the GCD route for 3 jobs x 3 targets (reached / already met /
// out of reach), and the formatted strings the pages show.
// The results are also checked against api/tests/fixtures/bis-v1-golden.json: hashes of what v1 gave before it
// started loading bis-core.js. Once v1 calls the core, v1 and core agree by construction; the frozen answers are what
// still catches a change to the calculations. `node api/tests/bis-core-parity.test.mjs --freeze` rewrites the file:
// do that only for a deliberate calculation change, and say so in the commit.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const coreSrc=readFileSync(new URL('bis-core.js',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>{assert.ok(raw[id]!==undefined,'bis-check.html has no #'+id+' block');return JSON.parse(raw[id]);};

// ---- v1: run the whole page script with an inert DOM, then drive its page state directly. ----
function loadV1(){
 const start=/<script>\r?\n'use strict';/.exec(html);assert.ok(start,'v1 main script not found');
 const code=html.slice(start.index+8,html.indexOf('</script>',start.index));
 const inert=()=>new Proxy(function(){},{get:(t,p)=>p===Symbol.toPrimitive?()=>'':p==='textContent'||p==='value'||p==='innerHTML'?'':p==='length'?0:p===Symbol.iterator?function*(){}:p==='then'?undefined:inert(),apply:()=>inert(),set:()=>true,construct:()=>inert()});
 const block=id=>raw[id]!==undefined?{textContent:raw[id]}:null;
 const store=new Map(),noop=()=>{};
 const sandbox={
  document:{querySelector:s=>{const m=/^#([A-Za-z]+)$/.exec(s);return (m&&block(m[1]))||inert();},querySelectorAll:()=>[],getElementById:id=>block(id)||inert(),addEventListener:noop,createElement:()=>inert(),body:inert(),documentElement:inert(),referrer:''},
  location:{search:'',hash:'',href:'https://example.test/bis-check.html',pathname:'/bis-check.html',origin:'https://example.test'},
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
  sessionStorage:{getItem:()=>null,setItem:noop,removeItem:noop},
  URLSearchParams,URL:class extends URL{constructor(u,b){super(u,b??'https://example.test/bis-check.html')}},TextEncoder,TextDecoder,Intl,console,btoa,atob,crypto:globalThis.crypto,
  setTimeout:()=>0,clearTimeout:noop,requestAnimationFrame:()=>0,performance:{now:()=>Date.now()},matchMedia:()=>({matches:false,addEventListener:noop}),
  addEventListener:noop,history:{replaceState:noop,pushState:noop},navigator:{},fetch:()=>new Promise(noop),getComputedStyle:()=>inert(),innerWidth:1280,scrollTo:noop,CSS:{escape:s=>s},
  Image:function(){return inert()},ResizeObserver:function(){return {observe:noop,disconnect:noop}},IntersectionObserver:function(){return {observe:noop,disconnect:noop}},MutationObserver:function(){return {observe:noop,disconnect:noop}},HTMLElement:function(){},Element:function(){},
 };
 sandbox.window=sandbox;sandbox.self=sandbox;
 // v1 loads bis-core.js with a <script> tag before its own script.
 if(/<script src="bis-core\.js\?v=\d+"><\/script>/.test(html))runInNewContext(coreSrc,sandbox,{filename:'bis-core.js (loaded by v1)'});
 // ...and the shared UI helpers (bis-ui.js) when the page loads them.
 if(/<script src="bis-ui\.js\?v=\d+"><\/script>/.test(html))runInNewContext(readFileSync(new URL('../../bis-ui.js',import.meta.url),'utf8'),sandbox,{filename:'bis-ui.js (loaded by v1)'});
 runInNewContext(code+`
;// Switching duty/job redraws the whole page; the drawing is irrelevant here and costs ~0.3 s a switch.
for(const name of ['drawTracker','drawShotFrames','drawPhotoSide','photoStep','drawBuildShelf','togglePhotoUpload','photoStatus','updateProfileJobIcon'])eval(name+'=()=>{}');
globalThis.__v1={
 use(d,j,{goal='author',meal='none',target='',pieces={}}={}){
  switchContext(d,j,{chooseDuty:false});
  goalMode=goal;gcdOverride=target;plan={pieces,panel:{},prices:{}};
  mealChoiceBucket=profileBucket();mealChoice=meal;routeCache=null;if(typeof routeRelicMemo!=='undefined')routeRelicMemo.clear();routeExcluded().clear();
 },
 get duty(){return dutyKey},get job(){return gearJob},get slots(){return slotOrder.slice()},get labels(){return {...labels}},get caps(){return JSON.parse(JSON.stringify(caps))},get catalog(){return C},
 routeBundle:()=>{routeCache=null;return routeDrain(routeBundleGen())},
 ${["levelData", "profiles", "assess", "meldInfo", "canMeld", "candidateStones", "gearTotals", "relicRules", "relicConfig", "withRelic", "optimizeRelic", "teaGcd", "teaHitIndex", "setMetrics", "mealDelta", "mealFill", "topMealsBySig", "presetSourceMeal", "dutyDefaultMeal", "foodById", "subStatRates", "statTierSteps", "statTierText", "statRateText", "statTierValue", "itemRoute", "requiresThisClear", "blockedAsUpgrade", "getPresets", "presetPiece", "selectedGoal", "referenceGearDraft", "syncRepresentative", "replacementTargetGcd", "routeSearch", "routeDrain", "hydrateBuild", "buildCode", "readBuildCode", "makePlayerReference", "suggIlvl", "routeDamageText", "routeSigned", "routePct", "pctSign", "fmt", "ratePct", "gcdGemName", "routeStoneText"].map(n=>n+':'+(`typeof ${n}!=='undefined'?${n}:(...a)=>pageCtx().${n}(...a)`)).join(',\n ')}
};`,sandbox,{filename:'bis-check.html#script'});
 return sandbox.__v1;
}

// ---- v2 side: bis-core.js on the same data. ----
function loadCore(){
 const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl};
 runInNewContext(coreSrc,sandbox,{filename:'bis-core.js'});
 return sandbox.BisCore.create({catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
  extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')});
}

const v1=loadV1(),core=loadCore();
// Objects come from two VM realms; compare their JSON. Numbers are compared exactly.
const json=x=>JSON.stringify(x,(k,v)=>v===Infinity?'Infinity':v===-Infinity?'-Infinity':Number.isNaN(v)?'NaN':v instanceof Map?[...v]:v instanceof Set?[...v]:v);
const diffs=[];let checks=0;
// Frozen answers: one hash per group of checks (a duty/job, or one reference set of it).
const goldenFile=new URL('api/tests/fixtures/bis-v1-golden.json',root),freeze=process.argv.includes('--freeze');
const groupOf=label=>(/^\S+\/\S+ set \d+/.exec(label)||/^\S+\/\S+/.exec(label)||[label.split(' ')[0]])[0];
const hashes={v1:new Map(),core:new Map()};
const feed=(side,label,x)=>{const g=groupOf(label);let h=hashes[side].get(g);if(!h)hashes[side].set(g,h=createHash('sha256'));h.update(label+'\u0000'+x+'\u0001');};
function same(label,a,b){checks++;const x=json(a),y=json(b);feed('v1',label,x);feed('core',label,y);if(x!==y&&diffs.length<20)diffs.push(label+'\n   v1:   '+String(x).slice(0,400)+'\n   core: '+String(y).slice(0,400));else if(x!==y)diffs.push(label);}
const piecesSummary=p=>Object.fromEntries(Object.entries(p||{}).map(([k,r])=>[k,{id:r.gear?.id,il:r.gear?.il,relic:r.gear?.relicConfig||null,melds:(r.melds||[]).map(Number),choice:r.choice||''}]));
const routeSummary=r=>!r?null:r.error?{error:r.error}:{reached:r.reached,target:r.target,start:r.start&&{gcd:r.start.gcd,score:r.start.score},metrics:r.metrics&&{gcd:r.metrics.gcd,score:r.metrics.score},
 fastest:r.fastest,slowest:r.slowest,stuck:r.stuck,maxLevel:r.maxLevel,pieces:r.pieces&&piecesSummary(r.pieces),
 steps:(r.steps||[]).map(s=>({k:s.k,title:s.title,detail:s.detail,key:s.key,level:s.level,optional:!!s.optional,after:s.after&&{gcd:s.after.gcd,score:s.after.score}})),closest:routeSummary(r.closest)};

const t0=Date.now();
same('levelData',v1.levelData,core.levelData);
same('profiles',v1.profiles,core.profiles);
const duties=Object.keys(core.duties),jobs=Object.keys(core.profiles);
let sets=0,relicRuns=0;
const relicSetsByDuty=new Map(); // relic allocation is slow (~0.2 s a side): 3 sets per duty, a paladin one (sword + shield) always included

for(const duty of duties)for(const job of jobs){
 v1.use(duty,job);
 const c0=core.context({duty,job});
 const tag=duty+'/'+job;
 same(tag+' slots',v1.slots,c0.slots);same(tag+' labels',v1.labels,c0.labels);same(tag+' caps',v1.caps,c0.caps);
 same(tag+' catalog',v1.catalog.map(g=>g.id+':'+json(g.v)),c0.catalog.map(g=>g.id+':'+json(g.v)));
 // Sync of every gear of this job in this duty, no materia.
 same(tag+' assess(all gear)',v1.catalog.map(g=>v1.assess(g)),c0.catalog.map(g=>c0.assess(g)));
 same(tag+' requiresThisClear',v1.catalog.filter(g=>v1.requiresThisClear(g)).map(g=>g.id),c0.catalog.filter(g=>c0.requiresThisClear(g)).map(g=>g.id));
 if(duty==='tea')same(tag+' itemRoute(all gear)',v1.catalog.map(g=>v1.itemRoute(g)),c0.catalog.map(g=>c0.itemRoute(g)));
 // Food: the menu, each meal's stats, the duty default and each set's source meal.
 const menu1=[...v1.topMealsBySig(job).values()].map(m=>m.id),menu2=[...c0.topMealsBySig(job).values()].map(m=>m.id);
 same(tag+' food menu',menu1,menu2);
 same(tag+' duty default meal',v1.dutyDefaultMeal(duty),c0.dutyDefaultMeal(duty));
 const meals=[null,...menu2.slice(0,2)];
 const presets=v1.getPresets(duty)[job]||[];
 same(tag+' preset count',presets.length,(c0.getPresets(duty)[job]||[]).length);
 for(let i=0;i<presets.length;i++){
  sets++;
  const goal=i?'preset:'+i:'author',ptag=tag+' set '+i;
  same(ptag+' source meal',v1.presetSourceMeal(i,duty,job),c0.presetSourceMeal(i,duty,job));
  for(const [k,entry] of Object.entries(presets[i].slots))same(ptag+' presetPiece '+k,v1.presetPiece(k,entry),c0.presetPiece(k,entry));
  v1.use(duty,job,{goal});
  const c=core.context({duty,job,reference:{kind:'preset',index:i}});
  same(ptag+' selectedGoal',v1.selectedGoal().values,c.selectedGoal().values);
  const d1=v1.referenceGearDraft({allowExample:true}),d2=c.referenceGearDraft({allowExample:true});
  same(ptag+' reference draft',piecesSummary(d1?.pieces),piecesSummary(d2?.pieces));
  if(!d2)continue;
  const t1=v1.gearTotals(d1.pieces),t2=c.gearTotals(d2.pieces);
  same(ptag+' totals',t1,t2);
  same(ptag+' meld detail',Object.values(d1.pieces).map(r=>v1.meldInfo(r.gear,r.melds)),Object.values(d2.pieces).map(r=>c.meldInfo(r.gear,r.melds)));
  for(const id of meals){
   const m1=id?v1.foodById(id):null,m2=id?core.foodById(id):null,mtag=ptag+' meal '+(id||'none');
   same(mtag+' food',m1,m2);
   const s1=v1.setMetrics(t1.after,{job,meal:m1}),s2=c.setMetrics(t2.after,{job,meal:m2});
   same(mtag+' metrics',s1,s2);
   same(mtag+' score-only',v1.setMetrics(t1.after,{job,meal:m1,only:'score'}),c.setMetrics(t2.after,{job,meal:m2,only:'score'}));
   same(mtag+' food fill',v1.mealFill(m1,t1.after,job),c.mealFill(m2,t2.after,job));
   if(id){
    // The food the page has chosen, read by the calculations themselves (no meal passed in).
    v1.use(duty,job,{goal,meal:String(id)});
    same(mtag+' page food',v1.setMetrics(t1.after),core.context({duty,job,reference:{kind:'preset',index:i},meal:m2}).setMetrics(t2.after));
   }
   for(const k of ['c','h','t','s','n']){
    const food1=v=>m1?v1.mealDelta({...t1.after,[k]:v},k,m1,job):0,food2=v=>m2?c.mealDelta({...t2.after,[k]:v},k,m2,job):0;
    const r1=v1.statTierSteps(k,t1.after[k]||0,{food:food1,gcdAt:k==='s'?v=>v1.teaGcd({...t1.after,s:v},m1):null});
    const r2=c.statTierSteps(k,t2.after[k]||0,{food:food2,gcdAt:k==='s'?v=>c.teaGcd({...t2.after,s:v},m2):null});
    same(mtag+' tier '+k,r1,r2);
    same(mtag+' tier text '+k,v1.statTierText(r1),c.statTierText(r2));
    same(mtag+' rate text '+k,v1.statRateText(k,s1.fed[k]||0),c.statRateText(k,s2.fed[k]||0));
   }
  }
  // Build code: write, read back, validate.
  const p=c.slots.flatMap((k,idx)=>{const r=d2.pieces[k],g=r?.gear;if(!g||g.simulated)return [];return [[idx,g.id,(r.melds||[]).map(Number),g.relicConfig?.order||g.relicConfig?.stats||null,'']];});
  const b={v:1,d:duty,j:job,n:'對拍 '+i,g:'sync',r:duty+'-generic-v1',c:'',p};
  const code1=v1.buildCode(b),code2=core.buildCode(b);
  same(ptag+' build code',code1,code2);
  same(ptag+' read code',v1.readBuildCode('RN-BiS:'+code1),core.readBuildCode('RN-BiS:'+code2));
  same(ptag+' hydrate',piecesSummary(v1.hydrateBuild(b)?.pieces),piecesSummary(c.hydrateBuild(b)?.pieces));
  same(ptag+' hydrate bad meld',v1.hydrateBuild({...b,p:p.map(r=>[r[0],r[1],[999999],r[3],''])}),c.hydrateBuild({...b,p:p.map(r=>[r[0],r[1],[999999],r[3],''])}));
  // Relic allocation, where the set holds an allocatable relic: the set's own GCD and one tier faster.
  const relicTaken=relicSetsByDuty.get(duty)||0;
  if(Object.values(d2.pieces).some(r=>c.relicRules(r.gear))&&(relicTaken<3||job==='PLD'&&relicTaken<4)){
   relicSetsByDuty.set(duty,relicTaken+1);
   const base=c.setMetrics(t2.after,{job,meal:null}).gcd;
   for(const tg of [base,+(base-0.01).toFixed(2)]){
    relicRuns++;
    v1.use(duty,job,{goal,pieces:d1.pieces});
    const cr=core.context({duty,job,reference:{kind:'preset',index:i},pieces:d2.pieces});
    same(ptag+' optimizeRelic '+tg,v1.optimizeRelic('武器',null,{targetGcd:tg}),cr.optimizeRelic('武器',null,{targetGcd:tg}));
   }
  }
 }
}

// Build code reader on malformed input.
for(const bad of ['','RN-BiS:','RN-BiS:%%%','RN-BiS:eyJ2IjoxfQ','#rn-bis=AAAA','x'.repeat(6000)])same('readBuildCode '+JSON.stringify(bad.slice(0,20)),v1.readBuildCode(bad),core.readBuildCode(bad));

// GCD route: 3 jobs x 3 targets. Targets: the set's own GCD (already met), a faster tier, and one out of reach.
// (FRU is left out on purpose: an out-of-reach target there takes v1 over two minutes, see docs/bis-v2-b0.md.)
const routeCases=[['tea','GNB'],['tea','WHM'],['tea','DRG']];
let routeRuns=0;const kinds=new Set();
for(const [duty,job] of routeCases){
 v1.use(duty,job,{goal:'author'});
 const c=core.context({duty,job,reference:{kind:'author'}});
 const d1=v1.referenceGearDraft(),d2=c.referenceGearDraft();
 assert.ok(d2&&Object.keys(d2.pieces).length===c.slots.length,duty+'/'+job+': the author set must be complete for the route cases');
 const own=c.setMetrics(c.gearTotals(d2.pieces).after,{job,meal:null}).gcd;
 for(const target of [own.toFixed(2),(own-0.03).toFixed(2),'1.90']){
  routeRuns++;
  v1.use(duty,job,{goal:'author',target,pieces:d1.pieces});
  const cr=core.context({duty,job,reference:{kind:'author'},target,pieces:d2.pieces});
  const r1=v1.routeBundle(),r2=cr.routeBundle();
  kinds.add(!r2.main.reached?'out-of-reach':Math.round(r2.main.start.gcd*100)===Math.round(+target*100)?'met':'reached');
  same(duty+'/'+job+' route '+target,{main:routeSummary(r1.main),harder:routeSummary(r1.harder)},{main:routeSummary(r2.main),harder:routeSummary(r2.harder)});
  if(r2.main.reached&&r2.main.steps?.length){
   const end=r2.main.metrics,start=r2.main.start;
   same(duty+'/'+job+' route text '+target,v1.routeDamageText(r1.main.start,r1.main.metrics),cr.routeDamageText(start,end));
  }
 }
}
// The three kinds of target really occurred (otherwise the cases above prove less than they claim).
assert.ok(kinds.has('met')&&kinds.has('reached')&&kinds.has('out-of-reach'),'route cases must include an already-met and an out-of-reach target, got '+[...kinds]);

// Formatting helpers the pages show.
for(const x of [0,0.004,-0.004,0.005,-0.005,1.23456,-2.64,3.31,100])same('routeSigned '+x,v1.routeSigned(x),core.routeSigned(x)),same('pctSign '+x,v1.pctSign(x),core.pctSign(x));
for(const [a,b] of [[1,1],[2.42,2.5],[2.5,2.42],[9.7,9.8]])same('routePct '+a+'/'+b,v1.routePct(a,b),core.routePct(a,b));
for(const n of [0,7,1234,123456])same('fmt '+n,v1.fmt(n),core.fmt(n));
for(const n of [50,259,1400,1234])same('ratePct '+n,v1.ratePct(n),core.ratePct(n));
{
 v1.use('tea','GNB');const c=core.context({duty:'tea',job:'GNB'});
 for(const g of c.catalog.filter((g,i)=>i%97===0))same('suggIlvl '+g.id,v1.suggIlvl(g),c.suggIlvl(g));
 const stoneIds=Object.keys(parse('stones')).filter((id,i)=>i%7===0);
 for(const id of stoneIds)same('gcdGemName '+id,v1.gcdGemName(id),c.gcdGemName(id));
}

const digest=m=>Object.fromEntries([...m].map(([g,h])=>[g,h.digest('hex').slice(0,16)]));
const got={v1:digest(hashes.v1),core:digest(hashes.core)};
if(freeze){
 if(diffs.length){console.error('Not freezing: v1 and bis-core.js differ ('+diffs.length+' checks).');process.exit(1);}
 writeFileSync(goldenFile,JSON.stringify({note:'Hashes of the BiS results of bis-check.html v1 before it loaded bis-core.js; see bis-core-parity.test.mjs.',checks,groups:got.v1},null,1)+'\n');
 console.log('Froze '+Object.keys(got.v1).length+' groups ('+checks+' checks) into '+goldenFile.pathname);process.exit(0);
}
const golden=JSON.parse(readFileSync(goldenFile,'utf8'));
for(const side of ['v1','core']){
 const off=Object.keys(golden.groups).filter(g=>got[side][g]!==golden.groups[g]),extra=Object.keys(got[side]).filter(g=>!(g in golden.groups));
 if(off.length||extra.length)diffs.push((side==='v1'?'bis-check.html':'bis-core.js')+' no longer gives the frozen answers in '+(off.length+extra.length)+' groups: '+[...off,...extra].slice(0,12).join(', ')+(off.length+extra.length>12?' ...':'')
  +'\n   (if the change is intended, rerun with --freeze; to see which check moved, compare against the commit before it)');
}
if(golden.checks!==checks)diffs.push('check count '+checks+' differs from the frozen '+golden.checks);
if(diffs.length){console.error(diffs.length+' of '+checks+' checks differ between bis-check.html and bis-core.js:\n - '+diffs.join('\n - '));process.exit(1);}
console.log('bis-core.js matches bis-check.html: '+checks+' checks, '+duties.length+' duties x '+jobs.length+' jobs, '+sets+' reference sets, '+relicRuns+' relic allocations, '+routeRuns+' routes ('+((Date.now()-t0)/1000).toFixed(1)+' s).');
