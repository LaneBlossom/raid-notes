// GCD route in a synced duty: gear at or under the item-level cap keeps its materia, so a lower piece with materia
// can beat a higher one that is synced down (and loses its materia). Case reported on 2026-12-18: FRU paladin in
// 760 savage gear, 97.70% of the reference, while the reference is i730-735 gear with materia.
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

const gear=core.gearFor('PLD'),byId=new Map(gear.map(g=>[g.id,g]));
// i735 weapon with 2 direct hit, i740 shield, i750 right ring, the rest i760.
const set={武器:[43101,[41771,41771]],盾牌:[46031],頭:[46652],身體:[46576],手:[46654],腿:[46655],腳:[46579],耳環:[46687],項鍊:[46615],手鐲:[46620],左戒:[46625],右戒:[46548]};
const pieces=Object.fromEntries(Object.entries(set).map(([k,[id,melds]])=>{assert.ok(byId.has(id),k+': item '+id+' is missing');return [k,{gear:byId.get(id),melds:melds||[]}];}));
const c=core.context({duty:'fru',job:'PLD',pieces,reference:'author'});
const start=c.setMetrics(c.gearTotals().after);
assert.equal(c.replacementTargetGcd(),2.5);
assert.equal(start.gcd,2.5);

const t0=Date.now();
const {main}=c.routeBundle();
const ms=Date.now()-t0;
assert.ok(main.reached,'the route reaches GCD 2.50');
assert.equal(main.metrics.gcd,2.5);
const gain=main.metrics.score/start.score-1;
assert.ok(gain>0.02,'swapping to under-cap gear with materia gains over 2% (got '+(gain*100).toFixed(2)+'%)');
const under=main.steps.filter(s=>s.swap&&s.edit.gear.il<=c.dutyCap()&&s.edit.melds.some(Boolean));
assert.ok(under.length>=6,'at least six pieces move to under-cap gear with materia (got '+under.length+')');
for(const s of under)assert.match(s.detail,/換 \d 顆\S+石/,s.k+': the step says which materia to meld');
for(const s of main.steps)if(s.swap)assert.ok(s.edit.gear.n&&!s.edit.gear.unverifiedTw,s.k+': only gear with a verified Traditional Chinese name');

// Already the best: the FRU paladin reference sets themselves get no steps (no forced suggestion).
const duty='fru',list=core.context({duty,job:'PLD'}).getPresets()['PLD']||[];
assert.ok(list.length>=2,'FRU paladin has reference sets');
for(const p of list){
 const c0=core.context({duty,job:'PLD'}),ref={};
 for(const k of c0.slots){const r=c0.presetPiece(k,p.slots[k]);assert.ok(r?.g,duty+' '+k+': preset piece');ref[k]={gear:r.g,melds:r.melds};}
 const cr=core.context({duty,job:'PLD',pieces:ref,reference:'author'});
 const r=cr.routeBundle().main;
 assert.ok(r.reached&&r.steps.length===0,p.name+': the reference set needs no change (got '+(r.steps||[]).map(s=>s.title).join(' / ')+')');
}
// Same rule in an older ultimate, read from its own cap (TEA i475): ninja in gear just above the cap.
{
 const duty='tea',job='NIN',c0=core.context({duty,job}),cap=c0.dutyCap(),own=core.gearFor(job),start={};
 assert.equal(cap,475);
 for(const k of c0.slots){
  const kind=k.endsWith('戒')?'戒指':k;
  const pool=own.filter(g=>g.slot===kind&&g.il>cap&&g.il<=cap+40&&/[㐀-鿿]/.test(g.n)&&!g.custom&&!g.unverifiedTw&&!c0.relicRules(g)&&!c0.requiresThisClear(g))
   .sort((a,b)=>(c0.assess(b).synced?.d||0)+(c0.assess(b).synced?.w||0)*10-(c0.assess(a).synced?.d||0)-(c0.assess(a).synced?.w||0)*10||a.il-b.il);
  assert.ok(pool.length,duty+' '+k+': gear above the cap');start[k]={gear:pool[k==='右戒'?Math.min(1,pool.length-1):0],melds:[]};
 }
 const ct=core.context({duty,job,pieces:start,reference:'author'}),r=ct.routeBundle().main;
 const melded=r.steps.filter(s=>s.swap&&s.edit.gear.il<=cap&&s.edit.melds.some(Boolean));
 assert.ok(r.reached&&melded.length>=3,'TEA ninja: at least three pieces move to gear at or under i475 with materia (got '+melded.length+')');
 for(const s of melded)for(const id of s.edit.melds.filter(Boolean))assert.ok(ct.canMeld(s.edit.gear,s.edit.melds.indexOf(id),id),s.k+': materia the item can take');
}
// Out-of-reach target (docs/bis-v2-b0.md: FRU dragoon at 1.90 took over two minutes). The search must stay quick and
// still name the closest GCD this set can reach (2.43 before; the relic speed of a non-relic weapon was assumed).
{
 const c0=core.context({duty:'fru',job:'DRG',reference:{kind:'author'}}),d=c0.referenceGearDraft();
 const cd=core.context({duty:'fru',job:'DRG',reference:{kind:'author'},target:'1.90',pieces:d.pieces});
 const t1=Date.now(),r=cd.routeBundle().main,took=Date.now()-t1;
 assert.equal(r.reached,false);
 assert.ok(r.closest?.reached&&r.closest.metrics.gcd<=2.3,'closest reachable GCD found (got '+r.closest?.metrics?.gcd+')');
 assert.ok(took<10000,'out-of-reach FRU route takes '+took+' ms');
 console.log('FRU dragoon 1.90: closest '+r.closest.metrics.gcd+' in '+took+' ms');
}
// The relic search scores candidates with routeScorer (per-stat factors, computed once each). It must give exactly
// setMetrics(sum,{only:'score'}).score, for tanks, healers, guaranteed-hit and casters, with and without food.
{
 let seed=7;const rnd=k=>{seed=(seed*1103515245+12345)%2147483648;return seed%k;};
 for(const duty of ['tea','fru','cruiser'])for(const job of ['PLD','WHM','DRG','SAM','BLM']){
  const cx=core.context({duty,job,reference:{kind:'author'}});
  for(const meal of [undefined,null]){
   const f=meal===undefined?cx.routeScorer():cx.routeScorer(job,null);
   for(let r=0;r<300;r++){
    const a={d:rnd(6000),w:r%50?rnd(200):0,c:rnd(3000),t:rnd(3000),h:rnd(3000),n:rnd(1500),s:rnd(2000)},b={c:rnd(400),t:rnd(400)},x={h:rnd(400),s:rnd(50)};
    const sum={};for(const o of [a,b,x])for(const [k,v] of Object.entries(o))sum[k]=(sum[k]||0)+v;
    const want=meal===undefined?cx.setMetrics(sum,{only:'score'}).score:cx.setMetrics(sum,{job,meal:null,only:'score'}).score;
    assert.ok(Object.is(f(a,b,x),want),duty+' '+job+' '+JSON.stringify(sum)+': '+f(a,b,x)+' vs '+want);
   }
  }
 }
}
console.log('FRU paladin 760 set: '+main.steps.length+' steps, +'+(gain*100).toFixed(2)+'% at GCD 2.50 in '+ms+' ms; '+under.length+' under-cap pieces with materia. Reference sets get no steps.');
