// "更好拿的平替": for a piece from a hard source, items from an easier source that, with their best materia, keep the
// in-duty GCD and lose at most ALT_MAX_LOSS. Asked for on 2026-12-18 (FRU paladin: the Clouddark body is hard to get).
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
assert.equal(core.ALT_MAX_LOSS,.005);assert.equal(core.ALT_PER_SLOT,3);

function presetSet(duty,job,index){
 const c0=core.context({duty,job}),p=c0.getPresets()[job][index],pieces={};
 for(const k of c0.slots){const r=c0.presetPiece(k,p.slots[k]);assert.ok(r?.g,duty+'/'+job+' '+k);pieces[k]={gear:r.g,melds:r.melds};}
 return core.context({duty,job,pieces,reference:{kind:'preset',index}});
}
function checkSlot(c,k,list){
 const own=c.routeLevelOf(owner[k].gear);
 const start=c.setMetrics(c.gearTotals().after);
 assert.ok(list.length<=3,k+': at most three');
 for(let i=0;i<list.length;i++){
  const o=list[i];
  assert.ok(o.level<own,k+': '+o.g.n+' is easier than the current piece');
  assert.ok(o.gain<=.05+1e-9&&o.gain>=-.5-1e-9,k+': '+o.g.n+' loses at most 0.5% (got '+o.gain.toFixed(2)+'%)');
  assert.equal(Math.round(o.gcdAfter*100),Math.round(start.gcd*100),k+': GCD stays');
  for(const [j,id] of o.melds.entries())if(id)assert.ok(c.canMeld(o.g,j,id),k+': materia fits');
  if(i)assert.ok(list[i-1].level<o.level||list[i-1].level===o.level&&list[i-1].gain>=o.gain,k+': easiest first, then smallest loss');
 }
}
let owner=null;

// FRU paladin reference set (100%): the Clouddark body (ultimate/savage-level source) gets easier alternatives.
{
 const c=presetSet('fru','PLD',0);owner=Object.fromEntries(c.slots.map(k=>[k,{gear:c.referenceGearDraft().pieces[k].gear}]));
 const body=c.easierAlternatives('身體');
 assert.match(owner['身體'].gear.n,/黯雲/);
 assert.ok(body.length>=2,'body: alternatives listed');
 checkSlot(c,'身體',body);
 let slots=0;for(const k of c.slots){const l=c.easierAlternatives(k);if(l.length)slots++;checkSlot(c,k,l);}
 assert.ok(slots>=5,'several slots have alternatives');
 console.log('FRU PLD body: '+body.map(o=>o.g.n+' i'+o.g.il+' '+o.gain.toFixed(2)+'%').join(' / ')+'; '+slots+' slots with alternatives');
}
// Savage (no item-level cap): materia always counts; a savage head has an easier tomestone head with materia.
{
 const c=presetSet('cruiser','PLD',0);owner=Object.fromEntries(c.slots.map(k=>[k,{gear:c.referenceGearDraft().pieces[k].gear}]));
 const head=c.easierAlternatives('頭');
 assert.ok(head.some(o=>o.melds.some(Boolean)),'savage head: an easier piece with materia');
 checkSlot(c,'頭',head);
}
// Nothing qualifies: no slot of this TEA warrior set has an easier piece within the limit, so nothing is shown.
{
 const c=presetSet('tea','WAR',2);
 assert.equal(JSON.stringify(c.slots.filter(k=>c.easierAlternatives(k).length)),'[]');
 console.log('TEA WAR synced set: no alternatives');
}
