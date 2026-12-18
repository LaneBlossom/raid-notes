// GCD route is a fixed point: run the route, apply it, run it again at the same target; the second run has no steps.
// Before the tidy pass (routeTidy in bis-core.js) about a quarter of sampled routes still had steps on the second run
// (a "+1 speed stone" step, or a better mix one slot away), so 「同速度可再提高」 showed right after applying a route.
// The cases below all failed that way before; each one starts from the author's reference set at a faster target.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=JSON.parse(m[3]);
const box={TextEncoder,TextDecoder,btoa,atob,Intl};
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),box);
const core=box.BisCore.create({catalog:raw.catalog,dutyConfig:raw.dutyConfig,meldData:raw.meldData,stones:raw.stones,teaPresets:raw.teaPresets,
 extraDutyPresets:raw.extraDutyPresets,marketAlternatives:raw.rnMarketAlternatives,recipeResults:raw.rnRecipeResults,foods:raw.rnFoods});

const cases=[['fru','SCH','2.25'],['fru','PLD','2.44'],['fru','WHM','2.44'],['fru','NIN','2.04'],['top','PLD','2.42'],['top','BRD','2.45'],
 ['top','RDM','2.43'],['tea','SCH','2.34'],['tea','BLM','2.18'],['dsr','DRG','2.44'],['dsr','NIN','2.06'],['dsr','RDM','2.48']];
for(const [duty,job,target] of cases){
 const name=duty+' '+job+' '+target;
 const ref=core.context({duty,job,reference:{kind:'author'}}).referenceGearDraft();
 assert.ok(ref,name+': reference set');
 const first=core.context({duty,job,reference:{kind:'author'},target,pieces:ref.pieces}).routeBundle().main;
 assert.ok(first?.reached&&first.steps.length,name+': the route reaches the target with steps');
 assert.equal(first.metrics.gcd.toFixed(2),target,name+': route GCD');
 // Every step is needed: putting any one back leaves the target, or loses real damage. The tidy pass drops steps
 // while the total loss stays within ROUTE_TIE (.05%) of the best mix it found, so the budget is shared: a step
 // just under .05% can stay when an earlier drop used part of it. Hence half of ROUTE_TIE here.
 // (A step the target does not need is still listed as optional when it adds damage at the same speed.)
 const c=core.context({duty,job,reference:{kind:'author'},target,pieces:ref.pieces});
 for(const s of first.steps){
  const p={...first.pieces,[s.k]:ref.pieces[s.k]},m=c.setMetrics(c.gearTotals(p).after);
  if(m.gcd.toFixed(2)!==target)continue;
  assert.ok(m.score<first.metrics.score*(1-.00025),name+': step '+s.title+' can be dropped ('+((first.metrics.score/m.score-1)*100).toFixed(3)+'%)');
 }
 // No tiny materia (I to III) in the route.
 for(const s of first.steps)for(const id of s.edit.melds||[])if(id)assert.ok(raw.stones[id][1]>3,name+': step '+s.title+' uses a tiny stone');
 const again=core.context({duty,job,reference:{kind:'author'},target,pieces:first.pieces}).routeBundle().main;
 assert.ok(!again?.steps?.length,name+': the second run still has '+(again?.steps?.length||0)+' steps ('+(again?.steps||[]).map(s=>s.title).join('；')+')');
}
console.log('bis-route-fixpoint: ok ('+cases.length+' cases)');
