// 本站建議配裝 (bis-own.js, packed by tools/bis-own-pack.mjs): every set the page can offer is read back the way
// bis-compare.js reads it (hydrateBuild), fills every slot, and sits at the GCD of its row (no meal, as it was worked out);
// 畢業 is the best of the three in its row; a job is "ok" only when nothing in why says otherwise.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
sandbox.window=sandbox;
for(const f of ['bis-core.js','bis-compare.js','bis-own.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sandbox,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data);
const own=sandbox.RNBisOwn;

assert.equal(own.tv,core.TC_PATCH,'bis-own.js is for the 繁中服 version the page shows');
let sets=0,jobs=0;
for(const [d,dd] of Object.entries(own.duties)){
 assert.ok(core.duties[d],d+': a duty the page knows');
 for(const [j,o] of Object.entries(dd.jobs)){
  jobs++;
  assert.ok(core.profiles[j],d+' '+j+': a job the page knows');
  assert.equal(o.ok,o.why.length===0&&o.tiers.length>0,d+' '+j+': ok only with nothing against it');
  const c=core.context({duty:d,job:j}),mc=M.ctx(d,j,null);
  for(const t of o.tiers){
   for(const v of ['g','p','b']){
    const p=v==='p'?(t.p==='g'?t.g:t.p):v==='b'?t.b:t.g;if(!p)continue;
    const where=d+' '+j+' '+t.gcd+' '+v;
    const h=c.hydrateBuild({v:1,tv:own.tv,d,j,n:'t',g:'author',c:t.gcd,p});
    assert.ok(h&&mc.slots.every(k=>h.pieces[k]?.gear),where+': every slot filled');
    assert.equal(M.metrics(mc,M.wearable(mc,h.pieces),null).gcd.toFixed(2),t.gcd,where+': at its row\'s GCD');
    sets++;
   }
   if(t.ps!=null)assert.ok(t.ps<=0.005,d+' '+j+' '+t.gcd+': 開荒 is not better than 畢業');
   if(t.bs!=null)assert.ok(t.bs<=0&&t.bs>=-0.5,d+' '+j+' '+t.gcd+': 平衡 within 0.5% of 畢業');
  }
  if(o.base)assert.ok(o.tiers.some(t=>t.gcd===o.base)||!o.ok,d+' '+j+': the first set\'s GCD has a row');
 }
}
assert.ok(jobs>=60&&sets>=300,'cases: '+JSON.stringify({jobs,sets}));
console.log('bis-own: ok ('+jobs+' jobs, '+sets+' sets read back at their GCD)');
