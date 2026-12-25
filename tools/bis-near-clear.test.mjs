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

// 下一步 (配裝比較 and 換裝建議, one card): an ultimate's own clear reward (core requiresThisClear, the rule bis-calc's
// needsThisClear keeps too) is never a step of 今天就能做完的 nor of 存神典石的: you get it only by clearing that duty.
// 1. Every such piece in the catalog, in its own duty: its route is not one of the sources of either plan.
// 2. Each ultimate with PLD (the job a player asked about, 2026-12-23) and one more job: from crafted gear to the built-in
//    set that wears the reward, neither plan swaps it in; where the target wears it, 剩下 lists it.
// Checked by breaking it (2026-12-23): 1 goes red when a reward's route is called market (絕龍詩 weapons) or when
// NEAR_SRC.today takes ultimate. 2 stays green even with nearBis's source filter, its route level and core's
// requiresThisClear guards all off: the synced route search only swaps a piece of the same speed, so these samples never
// reach the reward; 2 is a smoke check over the real plans, 1 is what holds the rule.
const ULT=['ucob','uwu','tea','dsr','top','fru'];
let pieces=0;
for(const d of ULT){
 const seen=new Set();for(const j of Object.keys(core.profiles)){const c=core.context({duty:d,job:j});
 for(const g of c.catalog)if(c.requiresThisClear(g,d)&&!seen.has(g.id)){seen.add(g.id);pieces++;
  const t=c.itemRoute(g).type;
  for(const mode of ['today','weeks'])assert.ok(!M.NEAR_SRC[mode][t],d+' '+g.n+'（'+g.id+'）要打過這個絕本才拿得到，卻是「'+mode+'」的來源：'+t);
 }}
}
assert.ok(pieces>=100,'clear rewards found: '+pieces);
let plans=0,lefts=0;
for(const d of ULT)for(const job of ['PLD','WHM']){
 const sets=core.presetsFor(d)[job]||[];
 sets.forEach((p,i)=>{
  const m=M.presetMeal(d,job,i),c=M.ctx(d,job,m);
  const tgt=core.context({duty:d,job,meal:m,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces;
  if(!tgt||!M.full(c,tgt)||Object.keys(M.unwearable(c,tgt)).length)return;
  const wears=c.slots.filter(k=>c.requiresThisClear(tgt[k].gear,d));if(!wears.length)return;
  // what you wear: the target with its reward slots on the best crafted／market piece, materia off elsewhere
  const cur=M.clonePieces(tgt);
  for(const k of wears){const kind=core.gearKind(k);
   const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(job)&&core.tcAllowed(g)&&c.itemRoute(g).type==='market').sort((x,y)=>y.il-x.il||x.id-y.id)[0];
   if(!g)return;cur[k]={gear:g,choice:'',melds:[]}}
  for(const mode of ['today','weeks']){
   const r=M.nearBis(d,job,m,c.fillMelds(cur,{target:null}).pieces,tgt,{mode});
   for(const s of r.steps||[])assert.ok(!c.requiresThisClear(s.gear,d),d+' '+job+' '+p.name+'（'+mode+'）：'+s.k+' 換成 '+s.gear.n+'，要打過這個絕本才拿得到');
   if(r.state==='plan')plans++;
   for(const k of wears)if(r.left?.some(x=>x.k===k&&c.requiresThisClear(x.gear,d)))lefts++;
  }
 });
}
assert.ok(lefts>0,'剩下 lists the reward somewhere');
console.log('bis-near-clear: ok ('+pieces+' clear rewards; '+plans+' plans, reward in 剩下 '+lefts+' times)');
