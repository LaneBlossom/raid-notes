// Offline BiS search (tools/bis-calc) and what it wrote to tools/bis-calc/out/.
// - The search's own copy of the single-hit estimate equals bis-core's for every duty x job.
// - Every set in out/<duty>.json reads back through bis-core (hydrateBuild) and, recomputed by bis-core (gearTotals,
//   setMetrics, with the page's default meal for the job, written as its meal), has the recorded score and GCD; it is made under the pinned TC patch (tv), uses only items
//   obtainable on that patch, the progression set never needs the duty's own clear reward (in savage: no drop or book
//   gear of the tier, no tomestone gear upgraded with its materials), and the balanced set is
//   within 0.5% of graduation at no higher cost, and never above it (graduation is the best set any run found).
// - Like for like with the site's built-in sets: at the same GCD, a built-in set made only of real pieces this patch
//   allows scores no higher than our graduation set (progression, if it needs no clear reward). A gap means the search
//   left out pieces the built-in set wears (it did: relic weapons and under-cap gear, engine 2).
// - A relic piece reads back with its substat assignment: dropping it from the record changes the score.
// - Rotation model: 60 s cooldowns do not drift at 2.50 / 2.45 / 2.40 and do at 2.46 / 2.42; the burst sizes follow
//   the rules the potency table cites.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {loadSite,nativeScorer,checkScorer,pageMeal,needsThisClear,VERSIONS,ENGINE_VERSION} from '../../tools/bis-calc/engine.mjs';
import {loadPotency,jobSpec,potencyPerSecond,drift} from '../../tools/bis-calc/rotation.mjs';

const {core}=loadSite();
const tv=core.tcInfo.patch;

// 1. Same estimate as the site.
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 if(!core.supportedJob(job))continue;
 checkScorer(core.context({duty,job,meal:null}),job,nativeScorer(core,duty,job));
 const meal=pageMeal(core.context({duty,job,meal:null}));
 if(meal)checkScorer(core.context({duty,job,meal}),job,nativeScorer(core,duty,job,meal),meal);
}
// The sets are scored with the meal the page applies by default; pageMeal copies bis-compare.js defaultMeal.
// If the page changes how it picks the meal, this fails: change pageMeal the same way and recompute.
{
 const src=readFileSync(new URL('../../bis-compare.js',import.meta.url),'utf8').replace(/\s+/g,'');
 assert.ok(src.includes('functiondefaultMeal(c0){constinfo=c0.presetSourceMeal(0)||c0.dutyDefaultMeal();returninfo?(c0.resolveDefaultMeal(info,{})||info).meal:null;}'),
  'bis-compare.js defaultMeal changed: make tools/bis-calc pageMeal pick the same meal, then recompute');
}

// Savage progression (中重量級零式 開荒) is what can be had before savage: no coffer drop or book gear of this tier
// (Babyface Champion), no tomestone gear upgraded with its materials (Augmented Historia). Checked by name here, apart
// from the engine's needsThisClear, and the check must catch one of each put in on purpose.
const savageOnly=(duty,g)=>duty==='cruiser'&&/^(Babyface Champion|Augmented Historia )/.test(g?.en||'');
{
 const ctx=core.context({duty:'cruiser',job:'PLD',meal:null});
 for(const re of [/^Babyface Champion/,/^Augmented Historia /]){
  const g=ctx.catalog.find(x=>re.test(x.en||'')&&core.verifiedTwGear(x));
  assert.ok(g&&savageOnly('cruiser',g)&&needsThisClear(core,ctx,'cruiser',g),`a ${re} piece counts as savage-only`);
 }
 const plain=ctx.catalog.find(x=>/^Historia /.test(x.en||'')&&x.il===750);
 assert.ok(plain&&!needsThisClear(core,ctx,'cruiser',plain),'plain tomestone gear stays in savage progression');
}

// 2. The written sets.
const outDir=new URL('../../tools/bis-calc/out/',import.meta.url);
const files=existsSync(outDir)?readdirSync(outDir).filter(f=>/^[a-z]+\.json$/.test(f)):[];
let sets=0,compared=0,skipped=0,relics=0;
for(const f of files){
 const out=JSON.parse(readFileSync(new URL(f,outDir),'utf8')),duty=out.duty;
 assert.equal(out.tv,tv,`${f} was made under TC ${tv}`);
 assert.equal(out.engine,ENGINE_VERSION,`${f} was made by engine ${out.engine}, not ${ENGINE_VERSION}: recompute`);
 for(const [job,j] of Object.entries(out.jobs)){
  const meal=pageMeal(core.context({duty,job,meal:null})),ctx=core.context({duty,job,meal});
  assert.equal(j.meal?.id??null,meal?.id??null,`${duty} ${job}: the meal written is the page's default meal`);
  for(const t of j.tiers){
   if(t.unreachable)continue;
   for(const version of Object.keys(VERSIONS)){
    const s=t[version],where=`${duty} ${job} ${t.gcd} ${version}`;
    assert.ok(s,`${where} is there`);
    assert.equal(s.build.tv,tv,`${where}: tv`);
    const plan=ctx.hydrateBuild(s.build);
    assert.ok(plan,`${where} reads back through hydrateBuild`);
    const m=ctx.setMetrics(ctx.gearTotals(plan.pieces).after,{meal});
    assert.equal(m.gcd.toFixed(2),t.gcd,`${where}: GCD`);
    assert.ok(Math.abs(m.score-s.score)<1e-5,`${where}: score ${m.score} vs ${s.score}`);
    for(const p of Object.values(plan.pieces)){
     if(!p?.gear)continue;
     assert.ok(core.tcAllowed(p.gear),`${where}: ${p.gear.n} is past TC ${tv}`);
     if(version==='progression'){
      assert.ok(!ctx.requiresThisClear(p.gear,duty),`${where}: ${p.gear.n} needs this duty cleared`);
      assert.ok(!savageOnly(duty,p.gear),`${where}: ${p.gear.n} needs this savage tier`);
     }
    }
    sets++;
   }
   assert.ok(t.balanced.score>=t.graduation.score*(1-VERSIONS.balanced.maxLoss)-1e-9,`${duty} ${job} ${t.gcd}: balanced within 0.5%`);
   assert.ok(t.balanced.cost<=t.graduation.cost,`${duty} ${job} ${t.gcd}: balanced costs no more`);
   assert.ok(t.balanced.score<=t.graduation.score+1e-9,`${duty} ${job} ${t.gcd}: balanced ${t.balanced.score} beats graduation ${t.graduation.score}; graduation must be the best set found`);
   const relicRow=t.graduation.build.p.find(r=>r[3]!==null);
   if(relicRow){
    const bare={...t.graduation.build,p:t.graduation.build.p.map(r=>r===relicRow?[r[0],r[1],r[2],null,r[4]]:r)};
    const plan=ctx.hydrateBuild(bare);
    const m=plan&&ctx.setMetrics(ctx.gearTotals(plan.pieces).after,{meal});
    assert.ok(!m||Math.abs(m.score-t.graduation.score)>1e-6,`${duty} ${job} ${t.gcd}: the relic assignment is part of the score`);
    relics++;
   }
  }
  const presets=ctx.getPresets()[job]||[];
  for(const set of presets){
   const pieces=ctx.slots.map(k=>set.slots?.[k]&&[k,ctx.presetPiece(k,set.slots[k])]).filter(Boolean);
   const real=pieces.every(([,p])=>p?.g&&!p.g.simulated&&core.verifiedTwGear(p.g)&&core.tcAllowed(p.g));
   if(!real){skipped++;continue}
   const tot={};for(const [,p] of pieces)for(const [k,v] of Object.entries(p.values||{}))tot[k]=(tot[k]||0)+v;
   const m=ctx.setMetrics(tot,{meal}),t=j.tiers.find(x=>x.gcd===m.gcd.toFixed(2)&&!x.unreachable);
   if(!t){skipped++;continue}
   const clear=pieces.some(([,p])=>needsThisClear(core,ctx,duty,p.g)),ours=t[clear?'graduation':'progression'];
   assert.ok(ours.score>=m.score-1e-6,`${duty} ${job} ${t.gcd}: built-in "${set.name}" ${m.score} beats our ${clear?'graduation':'progression'} ${ours.score}`);
   compared++;
  }
 }
}

// 3. Rotation model.
for(const g of [2.5,2.45,2.4])assert.ok(drift(g)<.05,`${g} does not drift`);
for(const g of [2.46,2.42])assert.ok(drift(g)>.2,`${g} drifts`);
const table=loadPotency(tv);
assert.equal(table.tv,tv,'potency table is for the pinned patch');
const gnb=jobSpec(table,'GNB'),pld=jobSpec(table,'PLD');
assert.equal(potencyPerSecond(gnb,{gcd:2.5}).burstGcds,8,'GNB 2.50: 8 GCDs in No Mercy');
assert.equal(potencyPerSecond(gnb,{gcd:2.45}).burstGcds,9,'GNB 2.45: 9 GCDs in No Mercy (late weave)');
assert.equal(potencyPerSecond(gnb,{gcd:2.46}).burstGcds,8,'GNB 2.46: 8 GCDs in No Mercy');
assert.equal(potencyPerSecond(pld,{gcd:2.5}).burstGcds,8,'PLD 2.50: 8 GCDs in Fight or Flight');
assert.equal(potencyPerSecond(pld,{gcd:2.43}).burstGcds,9,'PLD 2.43: 9 GCDs in Fight or Flight');
console.log(`bis-calc: estimate matches bis-core; ${files.length} output files, ${sets} sets read back, ${relics} relic sets keep their substats; ${compared} built-in sets no better than ours at the same GCD (${skipped} not comparable: simulated or not-allowed pieces, or no such tier); rotation rules ok`);
