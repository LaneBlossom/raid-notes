// 站主 2026-12-25 (全部避開): what the site puts forward on its own — 推薦 in the picker (M.picks), 更好拿的平替
// (M.alternatives) and 可再提高 (M.moreGains, 換裝建議 and 配裝比較) — is never field-zone armor or accessories
// (優雷卡／博茲雅／新月島: the page's route type 'field', which never covers a weapon or shield, so a field 光武 stays).
// bis-core itself still finds them (the legacy page and the full lists keep them): the test first shows it does on these
// sets, so the model's filter is what keeps them out. A piece already worn is not touched here (the card still says
// 要跑獨立地圖 for it: tools/bis-quick-ui.test.mjs).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};sandbox.window=sandbox;
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
runInNewContext(readFileSync(new URL('bis-compare.js',root),'utf8'),sandbox,{filename:'bis-compare.js'});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data);

// The original tables of the two ultimates engine 6 changed most: their sets, as the page reads them.
const DUTIES=['ucob','uwu'];
let coreField=0,sets=0;const bad=[];
for(const d of DUTIES)for(const [j,list] of Object.entries(core.presetsFor(d))){
 list.forEach((p,i)=>{
  const pieces=core.context({duty:d,job:j,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces;
  if(!pieces)return;
  const c=core.context({duty:d,job:j,meal:null,pieces,reference:{kind:'author'}});
  if(!c.slots.every(k=>pieces[k]?.gear))return;
  sets++;
  const isField=g=>c.itemRoute(g).type==='field';
  for(const k of c.slots){
   coreField+=c.slotPicks(k,{limit:12}).filter(o=>isField(o.g)).length+c.easierAlternatives(k,{limit:12}).filter(o=>isField(o.g)).length;
   for(const o of M.picks(d,j,null,pieces,k)||[])if(isField(o.g))bad.push(d+' '+j+' 「'+p.name+'」 '+k+' 推薦 '+o.g.n);
   for(const o of M.alternatives(d,j,null,pieces,k,6))if(isField(o.g))bad.push(d+' '+j+' 「'+p.name+'」 '+k+' 平替 '+o.g.n);
  }
  for(const o of M.moreGains(c,pieces,null))if(isField(o.g))bad.push(d+' '+j+' 「'+p.name+'」 可再提高 '+o.g.n);
 });
}
assert.ok(sets>20,'original-table sets read: '+sets);
assert.ok(coreField>0,'bis-core still finds field-zone pieces for these sets (else this test checks nothing)');
assert.deepEqual(bad,[],'本站主動推薦的單件不能是獨立地圖的防具飾品：'+bad.join('；'));
console.log('bis-no-field-suggest: ok ('+sets+' original-table sets of '+DUTIES.join('/')+'; bis-core finds '+coreField+' field pieces, 推薦／平替／可再提高 show none)');
