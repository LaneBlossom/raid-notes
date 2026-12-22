// BiS 推薦配裝 whose name carries a GCD (fuucdayo's 'GCD2.30 RW', 'GCD2.31 MW', …). The list in 配裝比較 shows the GCD the
// page works out as the main number; when the original table wrote another one, it shows that number marked 原表 with why.
// (arch 2026-12-22, gcd19-rootcause: 19 sets were named with a 日服 7.4 meal 繁中服 7.3 does not have, or with a piece
// swapped for a slower 繁中服 one; the formula and its rounding are right.)
// 1. Every named set, with the page's default meal, with food off and with its own table's meal: the name shown carries
//    the worked-out GCD; a different table number comes with a reason, and the reason holds when worked out again here
//    (the table's 7.4 meal gives the table's number, or pieces were swapped, or the page's meal is not the table's).
// 2. Golden sample: the speed the original table pages show (read by arch from fuucdayo), put into the page's formula,
//    gives the number in the set's name. This holds the formula and its rounding.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const P=id=>JSON.parse(raw[id]);
const sb={TextEncoder,TextDecoder,btoa,atob,Intl,URL};sb.window=sb;sb.location={search:''};sb.localStorage={getItem:()=>null};
for(const f of ['bis-core.js','bis-compare.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sb,{filename:f});
const data={catalog:P('catalog'),dutyConfig:P('dutyConfig'),meldData:P('meldData'),stones:P('stones'),teaPresets:P('teaPresets'),
 extraDutyPresets:P('extraDutyPresets'),marketAlternatives:P('rnMarketAlternatives'),recipeResults:P('rnRecipeResults'),foods:P('rnFoods')};
const core=sb.BisCore.create(data),M=sb.BisCompareModel.create(core,data);
const NAMED=/(?:GCD\s*)?([12]\.\d{2})/;

// 2. Golden sample: the table page's speed (with its meal), level base taken off, no meal added again.
const GOLD=[['tea','WHM','GCD2.30 RW',1150],['dsr','SCH','GCD2.31 MW',1469],['top','WHM','GCD2.43 全身シンク',782],['top','SCH','GCD2.31 MW',1467],
 ['top','SCH','GCD2.31 全身シンク',1472],['top','AST','GCD2.41 全身シンク',885],['top','SGE','GCD2.44 全身シンク',711],['top','SMN','GCD2.46 全身シンク',590]];
// The 8 above sit on whole steps, so rounding up would pass them too. These 7 do not: speed the page worked out (with the
// table's own meal) for sets whose name it matches, fixed here on 2026-12-22. Rounding the speed step up breaks all 7.
GOLD.push(['ucob','SGE','GCD2.44 全身シンク',534],['ucob','SMN','GCD2.48 RW',425],['uwu','BRD','GCD2.47 RW',449],['uwu','BLM','GCD2.41 クリ型 全身シンク',614],
 ['tea','SMN','召喚士｜2.48 - i535 Relic Full Sync',468],['dsr','RPR','GCD2.48 全身シンク',529],['dsr','SMN','GCD2.48 全身シンク',529]);
for(const [d,j,name,speed] of GOLD){
 const c=core.context({duty:d,job:j});
 assert.ok((core.presetsFor(d)[j]||[]).some(p=>p.name===name),d+' '+j+': the set 「'+name+'」 is still there');
 const g=c.teaGcd({s:speed-c.roundedLevel().sub},null).toFixed(2);
 assert.equal(g,NAMED.exec(name)[1],d+' '+j+' 「'+name+'」: the table\'s speed '+speed+' gives '+g);
}

// 1. The list's label.
let named=0,differ=0,byTable=0;const why=new Set();
for(const d of Object.keys(core.duties))for(const j of Object.keys(core.presetsFor(d)||{})){
 const def=M.mealFor(d,j,''),c=M.ctx(d,j,def);
 (core.presetsFor(d)[j]||[]).forEach((p,i)=>{
  const orig=NAMED.exec(p.name||'')?.[1];if(!orig)return;
  const cx=core.context({duty:d,job:j,reference:{kind:'preset',index:i}}),pieces=cx.referenceGearDraft({allowExample:true})?.pieces||{};
  if(!Object.keys(pieces).length)return;named++;
  const after=cx.gearTotals(M.wearable(cx,pieces)).after,at=ml=>cx.setMetrics(after,{meal:ml}).gcd;
  const sm=cx.presetSourceMeal(i,d,j),src=sm?.meal||null,later=sm?.later&&{...src,name:sm.later.name,stats:sm.later.stats};
  // What makes the table's number differ from the one worked out with the table's own meal, checked here.
  const tableWhy=at(src).toFixed(2)===orig?'':later&&at(later).toFixed(2)===orig?'7.4':p.adapted?.length?'adapted':'';
  for(const [tag,ml] of [['default',def],['off',null],['table',src]]){
   const g=at(ml),shown=g.toFixed(2),l=M.gcdLabel(d,j,i,g,ml),where=d+' '+j+' 「'+p.name+'」 ('+tag+' meal)';
   assert.equal(NAMED.exec(l.name)?.[1],shown,where+': the name shown carries the worked-out GCD '+shown+', not '+NAMED.exec(l.name)?.[1]);
   if(shown===orig){assert.equal(l.orig,null,where+': no 原表 note when the numbers agree');continue;}
   differ++;if(tag==='table')byTable++;
   assert.equal(l.orig,orig,where+': the table\'s '+orig+' is kept, marked 原表');
   assert.ok(l.why,where+': '+orig+' → '+shown+' says why');
   // The page's meal is not the table's and changes the number: said. Otherwise the table's own number needs a cause.
   const mealDiff=String(ml?.id??'')!==String(src?.id??'')&&at(src).toFixed(2)!==shown;
   assert.equal(/這裡(選的食物|沒有套用食物)/.test(l.why),mealDiff,where+': says the page\'s meal differs only when it does ('+l.why+')');
   if(at(src).toFixed(2)!==orig){
    assert.ok(tableWhy,where+': '+orig+' is neither the table\'s 7.4 meal nor a swapped piece (worked out again: 7.4 meal gives '+(later?at(later).toFixed(2):'—')+', adapted '+JSON.stringify(p.adapted||[])+')');
    if(tableWhy==='7.4')assert.match(l.why,/日服 7\.4 食物/,where+': names the 7.4 meal');
    if(tableWhy==='adapted')assert.match(l.why,/替代裝備/,where+': names the swapped pieces');
   }
   why.add(l.why);
  }
 });
}
assert.ok(named>=100,'named sets checked: '+named);
assert.ok(byTable>=19,'sets whose table number differs even with the table\'s own meal (arch found 19): '+byTable);

// 3. The list as choosing a set gives it (使用者 2026-12-22): each set with its own table's meal as 繁中服 has it (presetMeal,
//    what usePreset puts on). 絕亞白魔 GCD2.30 RW is 2.31; with the job's first set's meal 61 named sets read another number than
//    their name, with their own meal 19 (arch's gcd19) and none of them for the meal; each meal is one the food menu offers.
let own=0,firstMeal=0;
for(const d of Object.keys(core.duties))for(const j of Object.keys(core.presetsFor(d)||{})){
 const def=M.mealFor(d,j,''),o=M.mealOptions(d,j);
 (core.presetsFor(d)[j]||[]).forEach((p,i)=>{
  const ml=M.presetMeal(d,j,i),pk=M.presetMealPick(d,j,i);
  if(ml){assert.ok([o.def,...o.list].some(m=>m?.id===ml.id),d+' '+j+' 「'+p.name+'」: its meal '+ml.name+' is in the food menu');
   assert.equal(M.mealFor(d,j,pk)?.id,ml.id,d+' '+j+' 「'+p.name+'」: the food menu value '+JSON.stringify(pk)+' gives its meal');}
  const orig=NAMED.exec(p.name||'')?.[1];if(!orig)return;
  const cx=core.context({duty:d,job:j,reference:{kind:'preset',index:i}}),pieces=cx.referenceGearDraft({allowExample:true})?.pieces||{};
  if(!Object.keys(pieces).length)return;
  const after=cx.gearTotals(M.wearable(cx,pieces)).after,at=m=>cx.setMetrics(after,{meal:m}).gcd;
  if(at(def).toFixed(2)!==orig)firstMeal++;
  const g=at(ml||def),l=M.gcdLabel(d,j,i,g,ml||def);
  if(d==='tea'&&j==='WHM'&&p.name==='GCD2.30 RW')assert.equal(g.toFixed(2),'2.31','絕亞白魔 GCD2.30 RW with its own meal');
  if(!l.orig)return;own++;
  assert.doesNotMatch(l.why,/這裡(選的食物|沒有套用食物)/,d+' '+j+' 「'+p.name+'」: with its own meal the reason is not the meal ('+l.why+')');
  assert.match(l.why,/日服 7\.4 食物|替代裝備/,d+' '+j+' 「'+p.name+'」: names the 7.4 meal or the swapped pieces ('+l.why+')');
 });
}
assert.equal(firstMeal,61,'named sets off their name with the job\'s first set\'s meal');
assert.equal(own,19,'named sets off their name with their own meal (the list after choosing)');

console.log('bis-preset-gcd-label: ok ('+named+' named sets; own meal '+own+' off (first set\'s meal '+firstMeal+'); '+differ+' labels differ, '+byTable+' with the table\'s own meal, all with a reason; golden '+GOLD.length+')');
