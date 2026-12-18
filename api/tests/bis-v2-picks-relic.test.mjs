// BiS v2: the picker's 推薦 list (bis-core slotPicks through BisCompareModel.picks) and 光武配點 editing.
// 推薦: every piece keeps the in-duty GCD, beats the worn piece by more than a tie, with the materia it lists; best first;
//       the worn piece and items that cannot be worn there are not listed; nothing while the set is not complete.
// 光武配點: the editor's rules are bis-core relicConfig (points: each 0..max, sum 1..total; order: three different stats);
//       an edited relic keeps its points through a build code and changes the numbers.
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

let slots=0,listed=0,worst=0,relics={points:0,order:0};
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const presets=core.presetsFor(duty)[job]||[];if(!presets.length)continue;
 const draft=core.context({duty,job,reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true});
 const c=M.ctx(duty,job,null);
 if(!draft||!M.full(c,draft.pieces))continue;
 const pieces=draft.pieces,start=M.metrics(c,pieces,null);
 // 推薦
 for(const k of c.slots){
  const t=Date.now(),list=M.picks(duty,job,null,pieces,k);worst=Math.max(worst,Date.now()-t);slots++;
  assert.ok(Array.isArray(list),duty+' '+job+' '+k+': a list for a complete set');
  let prev=Infinity;
  for(const o of list){
   const where=duty+' '+job+' '+k+' '+o.g.n;
   assert.notEqual(o.g.id,pieces[k].gear.id,where+': not the worn piece');
   assert.equal(o.g.slot,core.gearKind(k),where+': same kind of slot');
   const next=M.clonePieces(pieces);next[k]={gear:o.g,choice:'',melds:[...o.melds]};
   assert.equal(c.uniqueRingConflict(k,o.g,next),null,where+': can be worn there');
   const m=M.metrics(c,next,null);
   assert.equal(Math.round(m.gcd*100),Math.round(start.gcd*100),where+': keeps the GCD');
   assert.ok(m.score>start.score*(1+core.ROUTE_TIE),where+': more single-hit damage than the worn piece');
   assert.ok(Math.abs(100*(m.score/start.score-1)-o.gain)<1e-9,where+': gain is what wearing it gives');
   assert.ok(o.gain<=prev+1e-12,where+': best first');prev=o.gain;
   assert.equal(M.gainText(o),'單擊 +'+o.gain.toFixed(2)+'%');
   listed++;
  }
 }
 // Not complete: no 推薦 (the picker opens on 全部).
 const part=M.clonePieces(pieces);delete part[c.slots[1]];
 assert.equal(M.picks(duty,job,null,part,c.slots[0]),null,duty+' '+job+': no 推薦 while a slot is empty');
 // 光武配點
 for(const k of ['武器','盾牌']){
  const g=pieces[k]?.gear,r=g&&c.relicRules(g);if(!r)continue;
  const keys=c.relicAttrs(),where=duty+' '+job+' '+k;
  let cfg;
  if(r.mode==='points'){
   relics.points++;
   assert.equal(c.relicConfig(g,Object.fromEntries(keys.map(x=>[x,0]))),null,where+': nothing at all is refused');
   assert.equal(c.relicConfig(g,{[keys[0]]:r.max+1}),null,where+': over the per-stat limit is refused');
   const over=Object.fromEntries(keys.map(x=>[x,r.max]));if(keys.length*r.max>r.total)assert.equal(c.relicConfig(g,over),null,where+': over the total is refused');
   cfg=c.relicConfig(g,{[keys[1]]:r.max,[keys[2]]:Math.min(r.max,r.total-r.max)});
   assert.notEqual(JSON.stringify(cfg?.stats),JSON.stringify(g.relicConfig?.stats||null),where+': the test config differs from the preset');
  }else{
   relics.order++;
   assert.equal(c.relicConfig(g,[keys[0],keys[0],keys[1]]),null,where+': the same stat twice is refused');
   const cur=JSON.stringify(g.relicConfig?.stats||null);
   for(const x of keys)for(const y of keys)for(const z of keys){const t=c.relicConfig(g,[x,y,z]);if(!cfg&&t&&JSON.stringify(t.stats)!==cur)cfg=t;}
  }
  assert.ok(cfg,where+': a valid config');
  const next=M.clonePieces(pieces);next[k]={...next[k],gear:c.withRelic(g,cfg)};
  const back=M.readCode(c,core.buildCode(M.toBuild(c,next,'光武')));
  assert.equal(JSON.stringify(back.pieces?.[k]?.gear?.relicConfig?.stats),JSON.stringify(cfg.stats),where+': points survive a build code');
  assert.ok(!M.samePiece(pieces[k],next[k]),where+': an edited relic is a different piece (copy / compare see it)');
 }
}
assert.ok(slots>1000&&listed>50,'enough cases ('+slots+' slots, '+listed+' recommended)');
assert.ok(relics.points>5&&relics.order>5,'both relic kinds checked '+JSON.stringify(relics));
assert.ok(worst<1500,'推薦 for one slot under 1.5 s (worst '+worst+' ms)');
console.log('bis-v2-picks-relic: ok ('+slots+' slots, '+listed+' recommended, relics '+JSON.stringify(relics)+', worst '+worst+' ms)');
