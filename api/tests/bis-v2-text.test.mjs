// BiS v2 (bis-compare.js) writes the rate, single-hit and speed numbers with exactly the strings v1 (bis-check.html) uses.
// v1's own functions are taken out of bis-check.html and run against the same numbers:
// - statRateDelta (rate column difference): v2 rateDiff gives the same digits, and the same sign.
// - statTierTip (the step up / down tooltip): v2 tierTip gives the same headline and lines.
// - routeDamageText (bis-core, the v1 route lines): v2 hitDiff / speedDiff give the same 單擊傷害 / 出手速度 numbers.
// - statRateText (rate cell): v2 rateText is the same function.
// Runs over every duty x job with two built-in sets (one against the other), and over a range of panel values.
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
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
runInNewContext(readFileSync(new URL('bis-compare.js',root),'utf8'),sandbox,{filename:'bis-compare.js'});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data);

// v1 functions, cut out of the page by name (a top-level `function name(` up to the next top-level line).
function v1fn(name){
 const at=html.indexOf('\nfunction '+name+'(');assert.ok(at>=0,'bis-check.html has function '+name);
 const rest=html.slice(at+1),end=rest.search(/\n(?:function |const |let |\/\/ |document\.)/);
 return rest.slice(0,end);
}
function v1(c,names){
 const env={subStatRates:c.subStatRates,ratePct:core.ratePct,statTierValue:c.statTierValue,fmt:core.fmt,roundedLevel:()=>c.roundedLevel()};
 const box={...env};runInNewContext(names.map(v1fn).join('\n')+'\n;this.out={'+names.join(',')+'};',box);
 return box.out;
}
const signOf=t=>t.startsWith('＝')?0:t.startsWith('+')?1:-1;

let rateChecks=0,tipChecks=0,hitChecks=0,pairs=0;
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const c=M.ctx(duty,job,null),f=v1(c,['statRateDelta','statTierTip']),l=c.roundedLevel();
 // Rate column: panel values around the level's floor, in steps that cross many rate tiers.
 for(const k of ['c','h'])for(let a=l.sub;a<=l.sub+3200;a+=137)for(const b of [l.sub,a-41,a,a+59]){
  if(b<l.sub)continue;
  const want=f.statRateDelta(k,a-l.sub,b-l.sub),got=M.rateDiff(c,k,a,b);
  assert.equal(got.parts.map(p=>p.sign===0?'＝0%':(p.sign>0?'+':'−')+p.text).join('｜'),want,duty+' '+job+' '+k+' '+a+' vs '+b+': rate difference = v1 statRateDelta');
  assert.equal(got.sign,signOf(want),duty+' '+job+' '+k+': sign');
  rateChecks++;
 }
 // Rate cell and tooltip for a few gear totals.
 for(const k of ['c','h','t','s',...(core.tankJob(job)?['n']:[])])for(const bonus of [0,312,1087,2216]){
  const after={c:0,h:0,t:0,s:0,n:0,[k]:bonus};
  const t=c.statTierSteps(k,bonus,{gcdAt:v=>c.teaGcd({...after,s:v},null)});
  const want=f.statTierTip(t),got=M.tierTip(c,k,after,null);
  assert.equal(JSON.stringify(got&&{h:got.h,lines:got.lines}),JSON.stringify(want),duty+' '+job+' '+k+' '+bonus+': tooltip = v1 statTierTip');
  if(k==='c'||k==='h')assert.equal(M.rateText(c,k,l.sub+bonus),c.statRateText(k,l.sub+bonus));
  tipChecks++;
 }
 // Two built-in sets, one against the other: 單擊傷害 / 出手速度 as v1's route line.
 const presets=core.presetsFor(duty)[job]||[];
 const sets=presets.map((p,i)=>core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true})).filter(d=>d&&M.full(c,d.pieces));
 for(let i=0;i+1<sets.length;i++){
  const a=M.metrics(c,sets[i+1].pieces,null),b=M.metrics(c,sets[i].pieces,null);if(!a.score||!b.score)continue;
  const line=c.routeDamageText(b,a),h=M.hitDiff(a,b),s=M.speedDiff(a,b);
  const v2='單擊傷害 '+h.signed+(a.gcd!==b.gcd?'・出手速度 '+s.signed:'');
  assert.equal(v2,line,duty+' '+job+' set '+(i+1)+' vs '+i+': 單擊傷害／出手速度 = v1 routeDamageText');
  hitChecks++;pairs++;
 }
}
assert.ok(rateChecks>1000&&tipChecks>500&&pairs>20,'enough cases ('+rateChecks+' rate, '+tipChecks+' tooltip, '+pairs+' set pairs)');

// The page itself keeps no number formats of its own for these: rates and single-hit / speed go through the model.
const js=readFileSync(new URL('bis-compare.js',root),'utf8');
const page=js.slice(js.indexOf('// ---------------------------------------------------------------- page'));
assert.doesNotMatch(page,/\.cr\.toFixed|\.dh\.toFixed|a\.score\*100\)\.toFixed|\.gcd\*100,100/,'page draws rates and percentages through the model');
assert.doesNotMatch(page,/'・傷害 '/,'the label is always 單擊傷害');
console.log('bis-v2-text: ok ('+rateChecks+' rate, '+tipChecks+' tooltip, '+pairs+' set pairs)');
