// Offline BiS search (tools/bis-calc) and what it wrote to tools/bis-calc/out/.
// - The search's own copy of the single-hit estimate equals bis-core's for every duty x job.
// - Every set in out/<duty>.json reads back through bis-core (hydrateBuild) and, recomputed by bis-core (gearTotals,
//   setMetrics, no food), has the recorded score and GCD; it is made under the pinned TC patch (tv), uses only items
//   obtainable on that patch, the progression set never needs the duty's own clear reward, and the balanced set is
//   within 0.5% of graduation at no higher cost.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {loadSite,nativeScorer,checkScorer,VERSIONS} from '../../tools/bis-calc/engine.mjs';

const {core}=loadSite();
const tv=core.tcInfo.patch;

// 1. Same estimate as the site.
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 if(!core.supportedJob(job))continue;
 checkScorer(core.context({duty,job,meal:null}),job,nativeScorer(core,duty,job));
}

// 2. The written sets.
const outDir=new URL('../../tools/bis-calc/out/',import.meta.url);
const files=existsSync(outDir)?readdirSync(outDir).filter(f=>/^[a-z]+\.json$/.test(f)):[];
let sets=0;
for(const f of files){
 const out=JSON.parse(readFileSync(new URL(f,outDir),'utf8')),duty=out.duty;
 assert.equal(out.tv,tv,`${f} was made under TC ${tv}`);
 for(const [job,j] of Object.entries(out.jobs)){
  const ctx=core.context({duty,job,meal:null});
  for(const t of j.tiers){
   if(t.unreachable)continue;
   for(const version of Object.keys(VERSIONS)){
    const s=t[version],where=`${duty} ${job} ${t.gcd} ${version}`;
    assert.ok(s,`${where} is there`);
    assert.equal(s.build.tv,tv,`${where}: tv`);
    const plan=ctx.hydrateBuild(s.build);
    assert.ok(plan,`${where} reads back through hydrateBuild`);
    const m=ctx.setMetrics(ctx.gearTotals(plan.pieces).after,{meal:null});
    assert.equal(m.gcd.toFixed(2),t.gcd,`${where}: GCD`);
    assert.ok(Math.abs(m.score-s.score)<1e-5,`${where}: score ${m.score} vs ${s.score}`);
    for(const p of Object.values(plan.pieces)){
     if(!p?.gear)continue;
     assert.ok(core.tcAllowed(p.gear),`${where}: ${p.gear.n} is past TC ${tv}`);
     if(version==='progression')assert.ok(!ctx.requiresThisClear(p.gear,duty),`${where}: ${p.gear.n} needs this duty cleared`);
    }
    sets++;
   }
   assert.ok(t.balanced.score>=t.graduation.score*(1-VERSIONS.balanced.maxLoss)-1e-9,`${duty} ${job} ${t.gcd}: balanced within 0.5%`);
   assert.ok(t.balanced.cost<=t.graduation.cost,`${duty} ${job} ${t.gcd}: balanced costs no more`);
  }
 }
}

console.log(`bis-calc: estimate matches bis-core; ${files.length} output files, ${sets} sets read back`);
