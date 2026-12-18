// UI-only regression: preserve the matching gate and ensure unverified gear is not counted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('../../bis-check.html',import.meta.url),'utf8');
// The BiS calculations moved to bis-core.js; pieces of the page that call them get a core context as pageCtx().
const rawBlocks={};
for(const m of src.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))rawBlocks[m[1]||m[2]]=JSON.parse(m[3]);
const coreBox={TextEncoder,TextDecoder,btoa,atob,Intl};
runInNewContext(readFileSync(new URL('../../bis-core.js',import.meta.url),'utf8'),coreBox);
const makeCore=(over={})=>coreBox.BisCore.create({catalog:rawBlocks.catalog,dutyConfig:rawBlocks.dutyConfig,meldData:rawBlocks.meldData,stones:rawBlocks.stones,teaPresets:rawBlocks.teaPresets,
 extraDutyPresets:rawBlocks.extraDutyPresets,marketAlternatives:rawBlocks.rnMarketAlternatives,recipeResults:rawBlocks.rnRecipeResults,foods:rawBlocks.rnFoods,...over});
const core=makeCore();
const coreSrc=readFileSync(new URL('../../bis-core.js',import.meta.url),'utf8');
// Source of a calculation: bis-core.js since bis-check.html delegates to it.
const extractCore=(name,next)=>{const start=coreSrc.indexOf('function '+name+'(');assert.ok(start>=0,'bis-core.js has no '+name);return coreSrc.slice(start,coreSrc.indexOf('function '+next+'(',start+1));};
const pageCtx=(o={})=>()=>core.context({duty:'tea',job:'PLD',...o});
const dutyAtLevel={70:'ucob',80:'tea',90:'dsr',100:'fru'};
const extract=(name,next)=>{const start=src.indexOf('function '+name+'(');return src.slice(start,src.indexOf('function '+next+'(',start+1));};
const g={n:'Existing g',id:1,il:760},other={n:'Other g',id:2,il:720};
const box={innerHTML:''},frame={slot:'hand',id:null};
let drawn=0;
const ctx=runInNewContext(extract('drawPhotoSide','focusShotPanel')+';drawPhotoSide',{
 shotState:{active:'hand',manual:false,frames:{hand:frame}},photoSide:box,
 draftPhotoGear:()=>g,pendingShotFrames:()=>frame.id?[]:[frame,{slot:'body'}],
 photoLevelComparison:()=>({}),photoReviewRows:()=>[],photoLvlHint:{},document:{querySelector:()=>({dataset:{}})},esc:x=>x,
 urlArgs:new URLSearchParams(),photoResultActions:()=>"",shotPairedShield:()=>null,rankShotPicks:()=>[{item:g},{item:other}],draftRingConflict:()=>false,gearIcon:()=>'<i></i>',
 photoPick:x=>'<button>'+x.n+'</button>',shotStatusText:()=>'<p>Review</p>',
 drawManualPhotoChoices:()=>{drawn++},shotCandidateCards:xs=>xs.map(x=>'<button>'+x.item.n+'</button>').join('')
});
ctx();
assert.match(box.innerHTML,/data-photo-use-current/);
assert.match(box.innerHTML,/<details class="photo-alternatives"><summary>/);
assert.doesNotMatch(box.innerHTML,/<button>Existing g<\/button>/);
assert.match(box.innerHTML,/<button>Other g<\/button>/);
assert.equal(drawn,0);assert.equal(frame.id,null);
frame.id=1;ctx();
assert.match(box.innerHTML,/class="photo-applied"/);
assert.doesNotMatch(box.innerHTML,/data-photo-use-current|photo-alternatives/);
assert.match(extract('shotAutoCheck','shotStatusText'),/shotState\.reviewOnly\|\|shotState\.fingerprints\)return \{kind:'fragile'/);
console.log('Existing gear: visible confirmation, collapsed alternatives, no duplicate with current item; low-quality OCR remains unverified.');
const ranking=runInNewContext(extract('shotIconOrder','shotAutoCheck')+';({shotIconOrder,rankShotPicks,shotPairedShield})',{shotArtKey:g=>g.art||'',
 shotLevelWindow:()=>({steps:6,lo:700,hi:765}),shotState:{level:720,frames:{'武器':{id:40932}}},
 combinedShotScore:d=>100*(1-d/255),shotLevelOK:(g,w)=>g.il>=w.lo&&g.il<=w.hi,gearJob:'PLD',
 draftPhotoGear:()=>({id:40932}),C:[{id:40951,slot:'盾牌'}]
});
const low={id:24000,il:390}, plausible={id:3,il:750}, mand={id:40951,il:665};
const visuals={pool:[{item:low,d:11},{item:mand,d:15},{item:plausible,d:18}]};
const visually=ranking.rankShotPicks(visuals);
assert.deepEqual(Array.from(visually,x=>x.item.id),[3]);
assert.equal(visually[0].score,100*(1-18/255));
assert.deepEqual(Array.from(ranking.shotIconOrder(visuals),x=>x.item.id),[24000,40951,3]);
assert.equal(ranking.shotPairedShield({slot:'盾牌'}).id,40951);
assert.equal(ranking.shotPairedShield({slot:'手'}),null);
assert.match(extract('shotAutoCheck','shotStatusText'),/!shotLevelOK\(raw.item,w\)/);
assert.match(extract('drawManualPhotoChoices','commitPhotoGear'),/findGear\(query,kind,\(\)=>true,Infinity\)/);
const valid=runInNewContext(extract('shotIconOrder','shotAutoCheck')+';rankShotPicks',{shotArtKey:g=>g.art||'',
 shotLevelWindow:()=>({steps:6,lo:625,hi:765}),shotState:{level:720},
 combinedShotScore:d=>100*(1-d/255),shotLevelOK:(g,w)=>g.il>=w.lo&&g.il<=w.hi
});
assert.deepEqual(Array.from(valid(visuals),x=>x.item.id),[40951,3]);
assert.equal(valid({pool:[{item:low,d:11},{item:plausible,d:38}]}).length,0);
console.log('i390 fixtures excluded for an i720 screenshot; valid i665 remains while candidates continue to be image-ranked and searchable manually.');
const draftSource=src.slice(src.indexOf('function photoDraftPieces()'),src.indexOf('function recognizeCells('));
const oldPlan={pieces:{hand:{gear:g,melds:[9]}},panel:{c:100},prices:{a:3}};
const state={draft:{},frames:{hand:{slot:'hand',id:null}},applied:false};
const draftVM={shotState:state,plan:oldPlan,slotOrder:['hand'],gearKind:k=>k,uniqueRingConflict:()=>false,planForStorage:()=>draftVM.plan,swapTrial:null,relicSuggestion:null,issues:[],referenceFillUndo:null,remember(){},copyGearStatus(){},drawTracker(){},rnGearFlow(){},placeGear(k,g){draftVM.plan.pieces[k]={gear:g};return true}};
const draftTools=runInNewContext(draftSource+';({choosePhotoDraft,applyPhotoDraft})',draftVM);
assert.equal(draftTools.choosePhotoDraft(state.frames.hand,{id:8,slot:'hand'}),true);
assert.equal(draftVM.plan.pieces.hand.gear.id,1);
assert.equal(draftVM.plan.pieces.hand.melds[0],9);
assert.equal(draftTools.applyPhotoDraft(),true);
assert.equal(draftVM.plan.pieces.hand.gear.id,8);
assert.equal(draftVM.referenceFillUndo.pieces.hand.gear.id,1);
assert.equal(draftVM.plan.prices.a,3);
assert.equal(draftTools.applyPhotoDraft(),false);
console.log('New screenshot is staged separately; explicit apply replaces gear and preserves a reversible copy.');
{
 // Applying only the checked slots keeps every other slot; a duplicate unique ring left on is taken off.
 const ring={id:50,slot:'ring'},mk=(pieces)=>({pieces,panel:{c:1}});
 const st={draft:{},frames:{hand:{slot:'hand',id:null},left:{slot:'left',id:null},body:{slot:'body',id:null}},applied:false};
 let status='';
 const vm={shotState:st,plan:mk({hand:{gear:g},body:{gear:{id:7}},right:{gear:ring}}),slotOrder:['hand','body','left','right'],gearKind:k=>k==='left'||k==='right'?'ring':k,
  uniqueRingConflict:(k,x,p)=>{const o=k==='left'?'right':k==='right'?'left':null;return o&&p[o]?.gear?.id===x?.id?o:null},
  swapTrial:null,relicSuggestion:null,issues:[],referenceFillUndo:null,remember(){},copyGearStatus(t){status=t},drawTracker(){},rnGearFlow(){}};
 vm.planForStorage=()=>JSON.parse(JSON.stringify(vm.plan));
 vm.placeGear=(k,x)=>{vm.plan.pieces[k]={gear:x,choice:''};return true};vm.keptGear=()=>false;
 const tools=runInNewContext(draftSource+';({choosePhotoDraft,applyPhotoDraft})',vm);
 assert.equal(tools.choosePhotoDraft(st.frames.hand,{id:8,slot:'hand'}),true);
 assert.equal(tools.choosePhotoDraft(st.frames.left,ring),true);
 assert.equal(tools.applyPhotoDraft(),true);
 assert.deepEqual(Object.keys(vm.plan.pieces).sort(),['body','hand','left']);
 assert.equal(vm.plan.pieces.hand.gear.id,8);assert.equal(vm.plan.pieces.body.gear.id,7);assert.equal(vm.plan.pieces.left.gear.id,50);
 assert.equal(vm.referenceFillUndo.pieces.right.gear.id,50);
 assert.match(status,/已套用截圖的 2 件，其他 1 格維持原本的裝備；right和截圖的戒指重複，已取下，可復原。/);
}
console.log('Screenshot apply replaces only checked slots, keeps the rest, removes a duplicate unique ring, and stays undoable.');
{
 // Food is remembered per duty + job.
 const store=new Map();
 const mealSrc=src.slice(src.indexOf(' const mealPrefKey='),src.indexOf(' function syncMealChoice(')) ;
 const syncSrc=src.slice(src.indexOf(' function syncMealChoice('),src.indexOf('\n',src.indexOf(' function syncMealChoice(')));
 const env={dutyKey:'tea',gearJob:'GNB',rnFoodData:{foods:{46002:{}}},pagePref:k=>store.get(k)??null,profileBucket:(d=env.dutyKey,j=env.gearJob)=>d+':'+j};
 runInNewContext('var dutyKey=this.dutyKey,gearJob=this.gearJob;'+mealSrc+syncSrc+';this.api={mealPrefKey,syncMealChoice,set:v=>{mealChoice=v},setScope:(d,j)=>{dutyKey=d;gearJob=j}};',env);const m=env;
 assert.equal(m.api.syncMealChoice(),'source');
 store.set(m.api.mealPrefKey(),'46002');m.api.set('46002');
 m.api.setScope('tea','PLD');assert.equal(m.api.syncMealChoice(),'source');
 m.api.setScope('cruiser','GNB');assert.equal(m.api.syncMealChoice(),'source');
 m.api.setScope('tea','GNB');assert.equal(m.api.syncMealChoice(),'46002');
 assert.match(src,/savePagePref\(mealPrefKey\(\),mealChoice\)/);
}
console.log('Food choice is kept per duty and job; an unchosen pair uses the source sheet food.');
const allSlots=['武器','盾牌','頭','身體','手','腿','腳','耳環','項鍊','手鐲','左戒','右戒'];
const ilCtx={slotOrder:allSlots,slotGear:()=>null,dutyCap:()=>475};
const measure=runInNewContext(extract('itemLevelSlotWeight','gearFigureIlvl')+';averageGearIlvl',ilCtx);
const eq=(changes)=>k=>({il:changes[k]??720});
assert.equal(measure(eq({'頭':719})),719);
assert.equal(measure(eq({})),720);
assert.equal(measure(eq({'頭':721})),720);
assert.equal(measure(eq({'武器':740,'盾牌':700})),720);
assert.equal(measure(eq({'頭':719}),true),475);
ilCtx.slotOrder=allSlots.filter(k=>k!=='盾牌');
assert.equal(measure(eq({'武器':726})),721);
assert.equal(measure(eq({'武器':719})),719);
assert.equal(measure(k=>k==='頭'?null:{il:720}),null);
assert.equal(measure(eq({'頭':719.9})),null);
console.log('Item-level boundaries: 8639/12 -> 719, 8640/12 -> 720; sword/shield and two-handed weighting verified.');
const runs=runInNewContext(extract('shotCandidateGroups','rankShotPicks')+';shotCandidateGroups',{shotArtKey:item=>item.art});
const overlap=[{item:{id:1,art:'same'},d:5},{item:{id:2,art:'same'},d:5},{item:{id:3,art:'other'},d:8},{item:{id:4,art:'same'},d:5}];
assert.deepEqual(Array.from(runs(overlap,undefined,2),group=>Array.from(group,x=>x.item.id)),[[1,2,4],[3]]);
const visible=runInNewContext(extract('shotCellVisible','recognizeCells')+';shotCellVisible',{});
assert.equal(visible({width:300,height:400},{x:50,y:100,pitch:40}),true);
assert.equal(visible({width:300,height:400},{x:10,y:100,pitch:40}),false);
assert.equal(visible({width:300,height:400},{x:40,y:397,pitch:40}),false);
assert.match(extract('shotAutoCheck','shotStatusText'),/if\(f\.clipped\)return \{kind:'clipped'\}/);
console.log('Shared artwork uses one shortlist slot and preserves its item IDs; clipped icon is not matched.');
const refine=runInNewContext(extract('shotPreciseWeight','shotPrecisePixels')+
 extract('shotRefineOrdering','refineShotPreview').replace(/async\s*$/, '')+';({shotPreciseWeight,shotMaskedCorrelation,shotEligibleTemplate,shotRefineOrdering,shotRefinePicks})',{
 gearKind:k=>k==='左戒'?'戒指':k,actualPieceFilter:g=>g.il<=765
});
const gp={slot:'腳',il:720,jobs:['PLD']},sm={slot:'腳',il:720,jobs:['SAM']},body={slot:'身體',il:720,jobs:['PLD']};
assert.equal(refine.shotEligibleTemplate(gp,'PLD','腳'),true);
assert.equal(refine.shotEligibleTemplate(sm,'PLD','腳'),false);
assert.equal(refine.shotEligibleTemplate(body,'PLD','腳'),false);
assert.equal(refine.shotEligibleTemplate({...gp,slot:'戒指'},'PLD','左戒'),true);
const n=24, template=Array.from({length:n*n},(_,i)=>(i*37+Math.floor(i/n)*11)%173);
const sample=template.map(x=>x*.65+12);
assert.equal(refine.shotPreciseWeight(21,4,n),0);
assert.equal(refine.shotPreciseWeight(21,12,n),0);
assert.equal(refine.shotPreciseWeight(12,12,n),1);
sample[4*n+21]=255; sample[12*n+21]=255;
assert(refine.shotMaskedCorrelation(template,sample,n)>.99999);
assert.equal(refine.shotMaskedCorrelation(template,new Array(n*n).fill(40),n),null);
const wrong=template.map((x,i)=>template[(i+91)%template.length]);
assert(refine.shotMaskedCorrelation(template,wrong,n)<.75);
const first={item:{id:1}},second={item:{id:2}},items=[first,second];
assert.equal(refine.shotRefineOrdering(items,new Map([[1,.1]]),g=>g.id),items);
assert.equal(refine.shotRefineOrdering(items,new Map([[1,.1],[2,.8]]),g=>g.id)[0],second);
console.log('Slot/job prefilter verified; right overlays masked; weighted normalized score, hard-to-read and incomplete-art fallback tested.');
// Wide refinement: an icon ranked far down by the coarse pass can return to first place.
const art=g=>g.art;
const wide=Array.from({length:40},(_,i)=>[{item:{id:100+i,art:'a'+i},d:10+i}]);
wide[29].push({item:{id:500,art:'a29'},d:39}); // shared artwork keeps both items together
const shown=wide.slice(0,6).map(gr=>gr[0]);
const sc=new Map(wide.map((gr,i)=>['a'+i,i===29?.84:.5-i*.005]));
const picked=refine.shotRefinePicks(wide,sc,shown,art);
assert.deepEqual(Array.from(picked.picks.slice(0,2),x=>x.item.id),[129,500]);
assert.equal(picked.picks[0].score,84);
assert.equal(picked.close,false);
assert.equal(new Set(picked.picks.map(x=>x.item.art)).size,6);
// A missing reference for any icon the user would have seen keeps the coarse list.
const gap=new Map(sc);gap.delete('a3');
assert.equal(refine.shotRefinePicks(wide,gap,shown,art),null);
// A missing reference outside the shown six is only skipped.
const far=new Map(sc);far.delete('a20');
assert.notEqual(refine.shotRefinePicks(wide,far,shown,art),null);
// Near tie is flagged for review.
const tie=new Map(sc);tie.set('a1',.835);
assert.equal(refine.shotRefinePicks(wide,tie,shown,art).close,true);
console.log('Masked pass reads 40 icons: deep match promoted, shared art kept, missing shown art keeps old list, near tie flagged.');
// ocrMask shows a score only after the masked pass: coarse 8x8 numbers are a different scale.
const shotState={manual:false};
const scoring=runInNewContext(extract('shotRefinePending','shotStatusText')+extract('photoScoreMeter','photoPick')+
 ';({shotRefinePending,shotHideCoarseScore,shotRefinedScore,photoScoreMeter})',{shotState,shotArtKey:g=>g.art});
const coarse={item:{id:7,art:'x'},d:20,score:92.1},levelOnly={item:{id:8,art:'y'},d:null,score:null};
assert.equal(scoring.shotRefinePending({}),true);
assert.equal(scoring.shotRefinePending({refined:new Map()}),false); // pass ended without picks
assert.equal(scoring.shotRefinePending({id:7}),false);
assert.equal(scoring.photoScoreMeter(scoring.shotHideCoarseScore(coarse)),'');
assert.match(scoring.photoScoreMeter(scoring.shotHideCoarseScore(levelOnly)),/只符合裝等/);
assert.match(scoring.photoScoreMeter(coarse),/92\.1/);
const done={refined:new Map([['x',.731]]),refinedPicks:[coarse]};
assert.match(scoring.photoScoreMeter(scoring.shotRefinedScore(done,coarse)),/73\.1/);
assert.equal(scoring.photoScoreMeter(scoring.shotRefinedScore({refined:new Map([['x',.731]]),refinedPicks:null},coarse)),'');
assert.equal(scoring.photoScoreMeter(scoring.shotRefinedScore(done,{...coarse,item:{id:9,art:'z'}})),'');
assert.match(extract('shotStatusText','readShotLevel'),/正在細比圖示…/);
assert.match(extract('shotStatusText','readShotLevel'),/圖示細比沒完成，先照初步排序，不顯示分數/);
assert.match(extract('drawPhotoSide','focusShotPanel'),/shotRefineOrdering\(visibleCandidates,f\.refined\)\.map\(shotHideCoarseScore\)/);
console.log('Mask scores: hidden while refining and on fallback, NCC shown after refinement, level-only hint kept.');
// ocrMask: shared-art versions are picked by the screenshot's average item level.
{
 const slots=['武器','盾牌','頭','身體','手','腿','腳','耳環','項鍊','手鐲','左戒','右戒'];
 const versionSrc=src.slice(src.indexOf('const RN_SHOT_VERSION_COMBOS'),src.indexOf('function shotRefinePending('));
 let nextId=1000;
 const item=(il,art)=>({id:nextId++,il,art,n:'g'+il});
 const setup=(level,versions,confirmed={},pending=null)=>{
  const frames={},draft={};
  for(const k of slots){
   const group=(versions[k]||[760]).map(il=>item(il,'art-'+k));
   frames[k]={slot:k,refinedPicks:group.map(g=>({item:g,score:80}))};
   if(confirmed[k]!=null){const g=group.find(x=>x.il===confirmed[k]);frames[k].id=g.id;draft[k]=g;}
  }
  if(pending)frames[pending].refinedPicks=null;
  const state={level,frames};
  const vm=runInNewContext(extract('itemLevelSlotWeight','gearFigureIlvl')+extract('uniqueRingConflict','ringConflictText')+extract('shotLevelOK','combinedShotScore')+versionSrc+';shotVersionPlan',
   {pageCtx:pageCtx(),slotOrder:slots,slotGear:()=>null,dutyCap:()=>999,shotState:state,draftPhotoGear:k=>draft[k],shotArtKey:g=>g.art,shotLevelWindow:()=>null,meldData:{},plan:{pieces:{}}});
  return {plan:vm(),frames};
 };
 // Unique: every slot 760 or 750 at i760 -> only all-760 adds up (the i720 sample's shape).
 const all={};for(const k of slots)all[k]=[760,750];
 let r=setup(760,all);
 assert.equal(r.plan.size,12);
 for(const k of slots)assert.deepEqual([r.plan.get(k).state,r.plan.get(k).item.il],['pick',760]);
 // Several combinations: 頭/身體 can swap 750 and 770; 手 must be 760 in every one.
 r=setup(760,{'頭':[750,770],'身體':[750,770],'手':[760,700]});
 assert.equal(r.plan.get('頭').state,'ambiguous');
 assert.equal(r.plan.get('身體').state,'ambiguous');
 assert.deepEqual([r.plan.get('手').state,r.plan.get('手').item.il],['pick',760]);
 // No combination: the #1 art is probably wrong somewhere, so nothing is recommended.
 assert.equal(setup(800,all).plan.size,0);
 // A confirmed slot stays fixed and decides the rest.
 r=setup(760,{'頭':[750,770],'身體':[750,770]},{'頭':770});
 assert.equal(r.plan.has('頭'),false);
 assert.deepEqual([r.plan.get('身體').state,r.plan.get('身體').item.il],['pick',750]);
 // Two versions at the same item level cannot be told apart by level.
 r=setup(760,{'腳':[760,760]});
 assert.equal(r.plan.get('腳').state,'ambiguous');
 // Too many combinations falls back to no recommendation.
 const wide={};for(const k of slots)wide[k]=[700,710,720,730,740,760];
 assert.equal(setup(720,wide).plan.size,0);
 // A slot still refining (or whose pass fell back) means no plan yet.
 assert.equal(setup(760,all,{},'腿').plan.size,0);
}
assert.match(extract('photoArtCard','shotCandidateCards'),/依裝等推算/);
assert.match(extract('photoArtCard','shotCandidateCards'),/同圖示，裝等無法判斷，請核對/);
assert.match(extract('photoArtCard','shotCandidateCards'),/data-photo-pick=/);
assert.doesNotMatch(extract('photoArtCard','shotCandidateCards'),/<details/);
console.log('Shared-art versions: unique, several, none, confirmed-fixed, same-level and combination cap and unfinished slot covered; card lists every version as a button.');
// Crit / direct hit chance shown next to the totals, from the duty's sync level.
{
 const env={levelData:core.levelData};
 let lv=100;
 const ctx={core,pageCtx:()=>core.context({duty:dutyAtLevel[lv],job:'PLD'}),levelData:env.levelData,roundedLevel:()=>env.levelData[lv],fmt:n=>new Intl.NumberFormat('zh-TW').format(n),esc:s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]),labels:{d:'力量',c:'暴擊',h:'直擊',t:'信念',s:'技速',w:'物攻',n:'堅韌',p:'信仰'},statRateView:false};
 const rates=runInNewContext(extract('subStatRates','statText')+';({subStatRates,statRateDelta,ratePct,statBase,statPanelParts,statPartsWords,statCellHTML,statRateText,statTierSteps,statTierShort})',ctx);
 const L100=env.levelData[100];
 // Player panel at Lv.100: crit 3332 -> 25.9% / 160.9%, direct hit 1176 -> 14.9%.
 const p=rates.subStatRates({c:3332,h:1176},L100);
 assert.deepEqual([rates.ratePct(p.crit),rates.ratePct(p.critDamage),rates.ratePct(p.dh)],['25.9%','160.9%','14.9%']);
 // Thresholds: the floor steps exactly where 200x/2780 and 550x/2780 cross an integer.
 assert.equal(rates.subStatRates({c:3325},L100).crit,258);
 assert.equal(rates.subStatRates({c:3326},L100).crit,259);
 assert.equal(rates.subStatRates({h:1173},L100).dh,148);
 assert.equal(rates.subStatRates({h:1174},L100).dh,149);
 // Base sub-stat only: 5.0% crit, 140.0% crit damage, 0% direct hit, at every level.
 for(const l of [70,80,90,100]){const b=rates.subStatRates({c:env.levelData[l].sub,h:env.levelData[l].sub},env.levelData[l]);assert.deepEqual([b.crit,b.critDamage,b.dh],[50,1400,0]);}
 // The totals table shows gear bonus; the note adds the level's base (3332 - 420 = 2912).
 // Cells show one panel value; the composition (base + gear + materia + food) sits under it in brackets and adds up to it.
 // Only cells with a tier (my current row) are buttons; their tip is one short sentence about the next step.
 const shown=html=>(html.match(/<span aria-hidden="true">(.*?)<\/span>(?:<\/button>|<small class="stat-parts"|<span class="visually-hidden")/)||[])[1]?.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
 const parts=html=>(html.match(/<small class="stat-parts"[^>]*>(.*?)<\/small>/)||[])[1]?.replace(/<[^>]+>/g,'');
 const tip=html=>{const m=(html.match(/data-stat-tip="([^"]*)"/)||[])[1];if(!m)return m;const t=JSON.parse(m.replace(/&quot;/g,'"').replace(/&amp;/g,'&'));return t.h+'：'+t.lines.map(x=>(x.dir==='up'?'▲':'▼')+x.t+' '+x.v).join('，')};
 const num=t=>Number(t.replace(/,/g,''));
 lv=80;
 const L80=env.levelData[80];
 // The user's set: direct hit = 0 gear + 192 materia -> 572; crit bonus 1,354 -> 1,734.
 assert.equal(shown(rates.statCellHTML('h',192,{meld:192})),'572');
 assert.equal(parts(rates.statCellHTML('h',192,{meld:192})),'（380＋0＋192）');
 assert.equal(shown(rates.statCellHTML('c',1354)),'1,734');
 assert.equal(parts(rates.statCellHTML('c',1354)),'（380＋1,354）');
 assert.equal(parts(rates.statCellHTML('c',1391,{food:85})),'（380＋1,306＋85）');
 // No tier: plain text, no button and no tip.
 assert.doesNotMatch(rates.statCellHTML('h',192,{meld:192}),/<button|data-stat-tip/);
 assert.equal(shown(rates.statCellHTML('c',1354,{rate:true})),'25.8%｜160.8%');
 assert.equal(shown(rates.statCellHTML('h',192,{rate:true})),'8.1%');
 assert.equal(parts(rates.statCellHTML('c',1354,{rate:true})),undefined);
 // No panel line anywhere in a cell; one number only.
 assert.doesNotMatch(rates.statCellHTML('c',1354),/面板|stat-panel/);
 // Base only: "380 基礎", rate 0.0%, no brackets.
 assert.equal(shown(rates.statCellHTML('h',0)),'380 基礎');
 assert.equal(shown(rates.statCellHTML('h',0,{rate:true})),'0.0%');
 assert.equal(parts(rates.statCellHTML('h',0)),undefined);
 // Tooltip (shared bis-ui format): headline is the current value, then ▲ next step up and ▼ next step down.
 assert.equal(tip(rates.statCellHTML('h',26,{tier:rates.statTierSteps('h',26,{l:L80})})),'直擊率 1.1%：▲再加 3 點 → 1.2%，▼少 1 點 → 1.0%');
 assert.equal(tip(rates.statCellHTML('h',0,{tier:rates.statTierSteps('h',0,{l:L80})})),'直擊率 0.0%：▲再加 3 點 → 0.1%');
 assert.match(rates.statCellHTML('h',26,{tier:rates.statTierSteps('h',26,{l:L80})}),/aria-label="直擊 406，基礎 380＋裝備 26。直擊率 1.1%：/);
 // The "−n ＋n" numbers are no longer printed in the cell.
 assert.doesNotMatch(rates.statCellHTML('h',26,{tier:rates.statTierSteps('h',26,{l:L80})}),/stat-tier|＋3</);
 // Main number = level base + bonus; parts add up to it, for every sub stat, row and level.
 for(const level of [70,80,90,100])for(const k of ['c','h','t','s','n','p'])for(const [bonus,meld,food] of [[0,0,0],[192,192,0],[1391,0,85],[1632,16,142]]){
  const l=env.levelData[level],html=rates.statCellHTML(k,bonus,{meld,food,l}),base=k==='t'||k==='p'?l.main:l.sub;
  assert.equal(num(shown(html).replace(' 基礎','')),base+bonus);
  const words=rates.statPartsWords(rates.statPanelParts(k,bonus,meld,food,l));
  const sum=[...words.matchAll(/(?:基礎|裝備|魔晶石|食物) ([\d,]+)/g)].reduce((a,m)=>a+num(m[1]),0);
  assert.equal(sum,base+bonus,k+' '+level+' '+words);
  if(bonus){const p=parts(html);assert.equal(p.slice(1,-1).split('＋').reduce((a,x)=>a+num(x),0),base+bonus,k+' '+level+' '+p);}
 }
 // Determination and piety start at the main value; Lv.80 determination 340.
 assert.equal(rates.statBase('t',L80),340);assert.equal(rates.statBase('h',L80),380);assert.equal(rates.statBase('d',L80),0);
 // Main stat keeps the gear value (race/job bonus unknown).
 assert.equal(rates.statCellHTML('d',1309),'1,309');
 assert.equal(parts(rates.statCellHTML('d',1309,{meld:36})),'（1,273＋36）');
 // Delta row in rate mode: rate differences.
 assert.equal(rates.statRateDelta('c',1391,1384,L80),'+0.2%｜+0.2%'); // floor(200·1391/1300)=214, floor(200·1384/1300)=212
 assert.equal(rates.statRateDelta('h',176,176,L80),'＝0%');
 lv=100;
 assert.equal(shown(rates.statCellHTML('c',2912,{rate:true})),'25.9%｜160.9%');
 assert.equal(shown(rates.statCellHTML('c',2926)),'3,346');
 lv=80;assert.equal(shown(rates.statCellHTML('c',400,{rate:true})),'11.1%｜146.1%');
 // Tier steps (−n ＋n): points of gear stat before the effect moves one step; each candidate is recomputed.
 const step=(k,v,o={})=>{const t=rates.statTierSteps(k,v,{l:L80,...o});return [t.down,t.up]};
 // Crit at Lv.80 (step 6.5): 13 sits exactly on a step.
 assert.deepEqual(step('c',12),[6,1]);assert.deepEqual(step('c',13),[1,7]);assert.deepEqual(step('c',14),[2,6]);
 // Direct hit at Lv.80 (step 1300/550 ≈ 2.36): 26 sits exactly on a step.
 assert.deepEqual(step('h',25),[2,1]);assert.deepEqual(step('h',26),[1,3]);assert.deepEqual(step('h',27),[2,2]);
 // Skill speed via the real GCD: 0 -> 2.50, 10 -> 2.49, 50 -> 2.48 (no haste). Base only has no "−".
 const gcdAt=v=>Math.floor(Math.floor((1000-Math.floor(130*v/L80.div))*2.5)*100/1000)/100;
 assert.deepEqual(step('s',0,{gcdAt}),[null,10]);assert.deepEqual(step('s',10,{gcdAt}),[1,40]);assert.deepEqual(step('s',49,{gcdAt}),[40,1]);
 assert.equal(rates.statTierShort(rates.statTierSteps('s',10,{l:L80,gcdAt}),L80),'進本 GCD 2.49：再加 40 點到 2.48，少 1 點到 2.50。');
 assert.equal(rates.statTierShort(rates.statTierSteps('t',0,{l:L80}),L80),'信念加成 +0.0%：再加 10 點到 +0.1%。');
 // Food (crit 10%, cap 85): below the cap each point brings food along; at the cap it is a flat +85.
 const food=v=>Math.min(85,Math.floor((v+L80.sub)*10/100));
 assert.equal(food(469),84);assert.equal(food(470),85);
 assert.deepEqual(step('c',469,{food}),[1,5]); // 553 -> tier 85; +5 -> 474+85=559 -> 86; −1 -> 468+84=552 -> 84
 assert.deepEqual(step('c',400,{food}),[3,3]);assert.deepEqual(step('c',400),[4,3]); // below the cap food follows the stat: 478 -> 73, +3 -> 481 (74), −3 -> 474 (72)
 assert.deepEqual(step('c',600,{food}),step('c',685)); // capped: same as +85 without food
 // Lv.100 (step 13.9): 139 sits exactly on a step.
 const L100b=env.levelData[100];
 assert.deepEqual([rates.statTierSteps('c',139,{l:L100b}).down,rates.statTierSteps('c',139,{l:L100b}).up],[1,14]);
 assert.deepEqual([rates.statTierSteps('h',140,{l:L100b}).down,rates.statTierSteps('h',140,{l:L100b}).up],[4,2]); // 140 -> 27.7‰; 142 -> 28, 136 -> 26
 // Only my row gets the tier; reference and difference rows do not.
 assert.match(src,/tier:row==='total-current'\?statTierSteps\(/);
 // Header toggle and table wording.
 assert.match(src,/data-stat-rate aria-pressed="'\+statRateView\+'"/);
 assert.match(src,/savePagePref\('rateView'/);
 assert.match(src,/面板屬性<small class="stat-head-note">含等級基礎/);
 assert.match(src,/數字是角色視窗上的面板值，括號是組成：Lv\.'\+lv\+' 基礎＋裝備＋魔晶石/);
 assert.match(src,/滑過或點「我的同步後屬性」的數字，看再加幾點升一階/);
 // GCD: the chip carries the shared 進本 tag on the main number and the 城內 tag on the town (unsynced) one; my raw row uses the town GCD.
 assert.match(src,/BisUI\.tag\('duty'\)\+original/);
 assert.match(src,/BisUI\.tag\('town',true\)\+' '\+town\.toFixed\(2\)/);
 assert.match(src,/row==='total-before'\?townGcd\(amount\):teaGcd\(amount\)/);
 // Town GCD: same gear speed, Lv.100 divisor instead of the duty's. TEA (Lv.80): 400 speed -> 2.40 in the duty, 2.45 in town.
 {const c=core.context({duty:'tea',job:'PLD',meal:null});assert.equal(c.teaGcd({s:400}),2.40);assert.equal(c.townGcd({s:400}),2.45);assert.equal(c.townGcd({}),2.50);
  // Food (speed +10%, cap 100 here) reads its cap at Lv.100: (400+420)*10% = 82 -> 482 speed -> 2.45 still; 900 -> +100 capped.
  const meal={stats:[[45,10,100]]};const f=core.context({duty:'tea',job:'PLD',meal});
  assert.equal(f.townGcd({s:400}),Math.floor(Math.floor((1000-Math.floor(130*482/2780))*2.5)*100/1000)/100);
  assert.equal(f.townGcd({s:900}),Math.floor(Math.floor((1000-Math.floor(130*1000/2780))*2.5)*100/1000)/100);}
 // Unused damage helpers are gone; the one cyanRuns keeps the relaxed thresholds.
 assert.doesNotMatch(src,/function (expected|projection|panelReady)\(/);
 assert.equal(src.match(/function cyanRuns\(/g).length,1);
 assert.match(src,/function cyanRuns\(p,relaxed=false\)/);
}
console.log('Crit/DH rates: player panel example, floor thresholds, base values per level, gear-bonus totals shown as the panel value they convert, deltas.');
{
 // Meals: percentage of (gear bonus + level base), floored, then capped; the same meal applies to both sides.
 const levelData={70:{main:292,sub:364,div:900},80:{main:340,sub:380,div:1300},90:{main:390,sub:400,div:1900},100:{main:440,sub:420,div:2780}};
 let lv=80,job='GNB';
 const env={core,pageCtx:()=>core.context({duty:dutyAtLevel[lv],job}),levelData,roundedLevel:()=>levelData[lv],magicJob:j=>['SCH','WHM','BLM'].includes(j),traitHaste:()=>0,get gearJob(){return job},activeCruiserMeal:()=>null};
 const food=runInNewContext('const mealStatKeys={6:\'p\',19:\'n\',22:\'h\',27:\'c\',44:\'t\',45:\'s\',46:\'s\'};'+extract('mealDelta','mealAdjusted')+extract('mealAdjusted','mealOptionLabel')+extract('teaGcd','teaHitIndex')+';({mealDelta,mealAdjusted,teaGcd})',env);
 const mate={id:46002,stats:[[27,10,142],[3,10,246],[45,10,85]]},cookie={id:46003,stats:[[44,10,142],[3,10,246],[27,10,85]]},mollete={id:46007,stats:[[27,10,142],[3,10,246],[46,10,85]]};
 // TEA GNB "2.40 - BIS": gear skill speed 302 -> 2.42 alone; 甜瑪黛茶 HQ adds floor(682*10%)=68 -> 370 -> 2.40.
 assert.equal(food.mealDelta({s:302},'s',mate,'GNB'),68);
 assert.equal(food.teaGcd({s:302},null).toFixed(2),'2.42');
 assert.equal(food.teaGcd({s:302},mate).toFixed(2),'2.40');
 // Floor below the cap: (689+380)*10% = 106.9 -> crit cap 142 not reached -> 106.
 assert.equal(food.mealDelta({c:689},'c',mate,'GNB'),106);
 // Cap boundary on the 85-point line: 850 total -> exactly 85; 860 -> 86 capped to 85; 849 -> 84.
 assert.equal(food.mealDelta({s:850-380},'s',mate,'GNB'),85);
 assert.equal(food.mealDelta({s:860-380},'s',mate,'GNB'),85);
 assert.equal(food.mealDelta({s:849-380},'s',mate,'GNB'),84);
 // 142 line at Lv.100: 1420 total -> 142; 1430 -> capped 142; 1419 -> 141.
 lv=100;
 assert.equal(food.mealDelta({c:1420-420},'c',mate,'GNB'),142);
 assert.equal(food.mealDelta({c:1430-420},'c',mate,'GNB'),142);
 assert.equal(food.mealDelta({c:1419-420},'c',mate,'GNB'),141);
 // Determination uses the main-stat base (Lv.100: 440), not the sub-stat base.
 assert.equal(food.mealDelta({t:600},'t',cookie,'GNB'),104);
 // Skill speed lines feed physical jobs only, spell speed lines casters only; vitality is never a compared stat.
 assert.equal(food.mealDelta({s:500},'s',mate,'SCH'),0);
 assert.equal(food.mealDelta({s:500},'s',mollete,'GNB'),0);
 assert.equal(food.mealDelta({s:500},'s',mollete,'SCH'),85);
 assert.equal(food.mealDelta({c:500},'c',null,'GNB'),0);
 assert.equal(food.mealAdjusted({c:500},'c',mate),500+92);
}
{
 // Every source GCD gets its own menu group; RN-made routes are grouped apart; a source/RN gap is spelled out.
 const pres=runInNewContext(extract('presetSheetGcd','finishPresetMenu')+';({presetSheetGcd,presetSheetVariant})',{});
 for(const [name,gcd] of [['GCD2.50 RW','2.50'],['2.5 TEA PCT crit','2.50'],['召喚士｜2.48 - i535 Relic','2.48'],['TEA 2.45 No Relic','2.45'],['GCD1.94 全身シンク','1.94'],['絕槍戰士｜2.40 - BIS','2.40'],['武士｜Manderville Fast | +22 str',null],['賢者｜TEA BiS',null],['GCD2.50 絶武器＋MW盾','2.50']])assert.equal(pres.presetSheetGcd(name),gcd,name);
 assert.equal(pres.presetSheetVariant('召喚士｜2.48 - i535 Relic Full Sync'),'i535 Relic Full Sync');
 assert.equal(pres.presetSheetVariant('GCD2.50 全身シンク'),'全身シンク');
 const speeds={0:[2.50,2.50],1:[2.42,2.40],2:[2.45,2.45],3:[2.50,2.50],4:[2.33,2.32]};
 const env={dutyKey:'tea',teaGcd:(t,meal)=>speeds[t.i][meal?1:0],presetSourceMeal:i=>({meal:{id:1},later:i===4?{id:2}:null}),dutyDefaultMeal:()=>null,resolveDefaultMeal:x=>x};
 env.teaGcd=(t,meal)=>meal?.id===2?2.31:speeds[t.i][meal?1:0];
 const menu=runInNewContext(extract('presetSheetGcd','finishPresetMenu')+extract('finishPresetMenu','presetTitle')+';finishPresetMenu',env);
 const sets=[{name:'絕槍戰士｜2.50 - BIS'},{name:'絕槍戰士｜2.40 - BIS'},{name:'絕槍戰士｜2.45 - BIS'},{name:'不用刷光武・市場武器'},{name:'GCD2.31 RW'}];
 const rows=sets.map((s,i)=>({i,totals:{i},kind:'義武',speed:speeds[i][0].toFixed(2),marketRoute:i===3}));
 const out=menu(rows,rows[0],sets);
 assert.deepEqual(Array.from(out.groups,g=>g.label),['GCD 2.50','GCD 2.45','GCD 2.40','GCD 2.31','RN 替代方案（原表沒有）']);
 assert.equal(out.groups.reduce((n,g)=>n+g.rows.length,0),5); // nothing dropped
 assert.equal(rows[1].text,'2.40｜義武'); // source label, reproduced with the source meal
 assert.equal(rows[4].text,'2.31｜義武（RN 含食物算 2.32，原表用 7.4 食物）');
 assert.equal(rows[3].text,'不用刷義武｜市場武器｜GCD 2.50');
 assert.equal(out.menu.length,4);
}
console.log('Meals: source meal reproduces TEA GNB 2.40 (gear-only 2.42); floor, 85/142 caps and their edges, main-stat base for determination, speed lines by role. Menu: one group per source GCD, RN routes apart, gaps labelled.');
{
 // Meal menu: stat pairs only (no names or levels); each pair is computed with its highest-level TW HQ meal.
 const levelData={80:{main:340,sub:380,div:1300}};
 const foods={39872:['燒烤暗色茄子',640,[[44,10,103],[3,10,143],[27,10,62]]],44178:['圖萊尤拉燉沼澤鬼魚',710,[[44,10,132],[3,10,203],[27,10,79]]],46003:['高級瑪黛茶餅乾',740,[[44,10,142],[3,10,246],[27,10,85]]],46002:['甜瑪黛茶',740,[[27,10,142],[3,10,246],[45,10,85]]],46007:['烤乳酪莫雷特',740,[[27,10,142],[3,10,246],[46,10,85]]],46004:['羊駝濃湯',740,[[6,10,142],[3,10,246],[44,10,85]]]};
 const foodCore=makeCore({foods:{foods,later:{},presets:{}}});
 const env={core:foodCore,pageCtx:()=>foodCore.context({duty:'tea',job:'GNB'}),rnFoodData:{foods},cruiserMealData:{},pagePref:()=>null,dutyKey:'tea',profileBucket:()=>'tea:GNB',roundedLevel:()=>levelData[80],gearJob:'GNB',magicJob:j=>j==='SCH',healerJob:j=>j==='SCH',tankJob:j=>j==='GNB',activeCruiserMeal:()=>null};
 const code='const mealStatKeys={6:\'p\',19:\'n\',22:\'h\',27:\'c\',44:\'t\',45:\'s\',46:\'s\'};const foodCache=new Map();'+extract('foodById','cruiserMeal')+
  'const mealStatName=(key,job=gearJob)=>({c:\'暴擊\',h:\'直擊\',t:\'信念\',s:magicJob(job)?\'詠速\':\'技速\',n:\'堅韌\',p:\'信仰\'})[key];const mealCounts=(id,job=gearJob)=>!!mealStatKeys[id]&&(id!==45||!magicJob(job))&&(id!==46||magicJob(job));const mealSig=meal=>(meal?.stats||[]).filter(([id])=>mealStatKeys[id]).map(([id])=>id).join(\'-\');'+
  'const topMealCache=new Map();'+extract('topMealsBySig','resolveDefaultMeal')+extract('resolveDefaultMeal','referenceValuesForMeal')+extract('mealOptionLabel','mealControl')+
  ';({foodById,resolveDefaultMeal,topMealsBySig,mealOptionLabel})';
 const m=runInNewContext(code,env);
 assert.deepEqual(Array.from(m.topMealsBySig('GNB').values(),x=>x.id).sort(),[46002,46003]);
 assert.deepEqual(Array.from(m.topMealsBySig('SCH').values(),x=>x.id).sort(),[46003,46004,46007]);
 assert.deepEqual(Array.from(m.topMealsBySig('GNB').values(),x=>m.mealOptionLabel(x,'GNB')).sort(),['信念＋暴擊','暴擊＋技速'].sort());
 assert.equal(m.mealOptionLabel(m.foodById(46007),'SCH'),'暴擊＋詠速');
 // The sheet's i640 / i710 meal keeps its stat pair but is computed with the i740 meal of that pair.
 assert.equal(m.resolveDefaultMeal({meal:m.foodById(39872),origin:'source'},null,'GNB').meal.id,46003);
 assert.equal(m.resolveDefaultMeal({meal:m.foodById(44178),origin:'source'},null,'GNB').meal.id,46003);
 // A 7.4 sheet meal absent from TW maps through its stat pair as well.
 assert.equal(m.resolveDefaultMeal({meal:m.foodById(46002),origin:'source'},null,'GNB').meal.id,46002);
 assert.equal(m.resolveDefaultMeal({meal:{id:49240,stats:[[44,10,151],[3,10,297],[27,10,91]]},origin:'source'},null,'GNB').meal.id,46003);
}
{
 // Relic search reads GCD and damage through teaGcd/teaHitIndex defaults, i.e. with the chosen meal and its cap.
 const body=extractCore('optimizeRelic','teaGcd');
 assert.match(body,/const target=targetGcd\?\?\(gcdOverride\?Number\(gcdOverride\):setMetrics\(refGoal\)\.gcd\);/);
 assert.match(body,/setMetrics\(\{s:n\}\)\.gcd/);
 // GCD per speed total through setMetrics; the score through routeScorer, whose default meal is the chosen one
 // (routeScorer equals setMetrics(...,{only:'score'}): see bis-route-sync-melds.test.mjs).
 assert.match(body,/atSpeed===undefined\)\{const g=setMetrics\(\{s:sp\}\)\.gcd;/);
 assert.match(body,/scoreOf=routeScorer\(\)/);
 assert.match(extractCore('routeScorer','makeScorer'),/function routeScorer\(job=gearJob,meal=activeCruiserMeal\(\)\)/);
 assert.doesNotMatch(body,/teaGcd\([^)]*,\s*null\)|teaHitIndex\([^)]*,\s*null\)/);
 const levelData={80:{main:340,sub:380,div:1300}};let meal=null;
 const env={core,pageCtx:()=>core.context({duty:'tea',job:'GNB',meal:()=>meal}),roundedLevel:()=>levelData[80],magicJob:()=>false,traitHaste:()=>0,gearJob:'GNB',tankJob:()=>true,profiles:{GNB:{mod:100}},activeCruiserMeal:()=>meal};
 const f=runInNewContext('const mealStatKeys={6:\'p\',19:\'n\',22:\'h\',27:\'c\',44:\'t\',45:\'s\',46:\'s\'};'+extract('mealDelta','mealAdjusted')+extract('mealAdjusted','mealOptionLabel')+extract('teaGcd','outputBadge')+';({teaGcd,setMetrics})',env);
 // Smallest gear skill speed for 2.40: 370 without food, 302 with 暴擊＋技速 (its 10% line is still under the 85 cap there).
 const need=()=>{for(let s=0;s<1000;s++)if(f.teaGcd({s}).toFixed(2)==='2.40')return s;};
 assert.equal(need(),370);
 meal={id:46002,stats:[[27,10,142],[3,10,246],[45,10,85]]};
 { const m=f.setMetrics({s:302,c:900}),z=f.setMetrics({s:302,c:900},{meal:null});
  assert.equal(m.gcd.toFixed(2),'2.40');assert.equal(m.gearGcd.toFixed(2),'2.42');assert.equal(m.fed.s,302+68);assert.equal(m.fed.c,900+128);assert.equal(z.fed.c,900);assert.equal(z.gcd.toFixed(2),'2.42'); }
 meal={id:46002,stats:[[27,10,142],[3,10,246],[45,10,85]]};assert.equal(need(),302);
 meal={id:46003,stats:[[44,10,142],[3,10,246],[27,10,85]]};assert.equal(need(),370);
}
console.log('Meal menu: stat pairs only, highest-level TW meal per pair, sheet/7.4 meals map by pair. Relic search: GCD target, candidates and score use the chosen meal (2.40 needs 302 speed with crit/SkS food, 370 without).');

// GCD route v2: pick rule, 0.5% easy-route threshold, exclusions recompute, unreachable / already met, relic step levels.
{
 const part=(from,to)=>{const i=src.indexOf(from);assert.ok(i>=0,from);const j=src.indexOf(to,i+1);assert.ok(j>i,to);return src.slice(i,j);};
 // Page side (bundle cache, exclusions, summary text) from bis-check.html; route steps from bis-core.js, with stubs.
 const corePart=(from,to)=>{const i=coreSrc.indexOf(from);assert.ok(i>=0,from);const j=coreSrc.indexOf(to,i+1);assert.ok(j>i,to);return coreSrc.slice(i,j);};
 const code=[
  part('const {ROUTE_TIE,ROUTE_EASY}=core;','function routeRun('),
  part('function routeKey(','function routeBundle('),
  part('function routeDamageText(','function drawRouteSummary('),
  corePart('const routeLevelByType=','\n'),
  corePart('function routeLevelOf(','\n'),
  corePart('function routeSteps(','function* routeSearch('),
 ].join('\n')+';({routeBundleGen,routeDrain,routeExcluded,routePick,routeSteps,routeSummaryText,routeDamageText,cache:()=>routeCache})';
 let queue=[];const calls=[];
 const env={core,pageCtx:()=>core.context({duty:'tea',job:'GNB'}),pageCtxCache:null,dutyKey:'tea',gearJob:'GNB',slotOrder:['武器','手'],labels:{s:'技速',c:'暴擊'},stones:{1:['s',36],2:['c',36]},
  gcdPlanKey:()=>'plan',replacementTargetGcd:()=>2.42,
  relicRules:g=>g.relic?{mode:'points'}:null,itemRoute:g=>({short:g.src,name:g.src,type:g.type}),
  personalCountMelds:(a=[],b=[])=>a.filter((x,i)=>x!==b[i]).length+Math.max(0,b.length-a.length),routeStoneText:()=>'換 1 顆技速石'};
 const f=runInNewContext(code,env);
 // Set after the page code ran: its own routeSearch (a call into bis-core.js) is replaced by this scripted one.
 env.routeSearch=function*(opts={}){calls.push({opts,excluded:[...f.routeExcluded()]});yield;return queue.shift();};
 const route=(score,steps,extra={})=>({reached:true,start:{gcd:2.5,score:100},target:2.42,metrics:{gcd:2.42,score},steps:steps.map(k=>({key:k,k,edit:{melds:[],gear:{}}})),changes:steps.length,maxLevel:0,...extra});
 // Within 0.05% the route with fewer steps wins; past it the higher score wins.
 assert.equal(f.routePick([route(97.36,['a','b']),route(97.32,['a'])]).steps.length,1);
 assert.equal(f.routePick([route(97.40,['a','b']),route(97.30,['a'])]).steps.length,2);
 // A level 4+ route stays default only when the easy route is more than 0.5% worse.
 const hard=route(100,['relic-new'],{maxLevel:4});
 queue=[hard,{reached:false},route(99.6,['easy'],{maxLevel:1})];
 let b=f.routeDrain(f.routeBundleGen());
 assert.equal(b.main.steps[0].key,'easy');assert.equal(b.harder.steps[0].key,'relic-new');
 assert.equal(calls[2].opts.levelOk(3),true);assert.equal(calls[2].opts.levelOk(4),false);
 queue=[];assert.equal(f.routeDrain(f.routeBundleGen()),b,'same key reuses the cached bundle');
 // Marking something as unobtainable changes the key, so the whole route is searched again with it excluded.
 f.routeExcluded().add('swap:手:9');
 queue=[route(100,['relic-new'],{maxLevel:4}),{reached:false},route(99.4,['easy'],{maxLevel:1})];
 b=f.routeDrain(f.routeBundleGen());
 assert.equal(calls.length,6);assert.deepEqual(calls[3].excluded,['swap:手:9']);
 assert.equal(b.main.steps[0].key,'relic-new','0.6% worse easy route is not the default');assert.equal(b.harder,null);
 f.routeExcluded().clear();
 // Unreachable: say where it stops, or name the closest GCD.
 assert.equal(f.routeSummaryText({main:{reached:false,fastest:2.4,slowest:2.5}}),'到不了 2.42；這套最快 2.40、最慢 2.50。');
 assert.equal(f.routeSummaryText({main:{reached:false,closest:{metrics:{gcd:2.43}}}}),'到不了 2.42；最接近 2.43。');
 // Already met with nothing better: no steps.
 assert.equal(f.routeSummaryText({main:{reached:true,steps:[],start:{gcd:2.42,score:1},metrics:{gcd:2.42,score:1},target:2.42}}),'已達標，目前配法已是 2.42 下單擊最高的。');
 // Damage and speed are labelled apart; no combined estimate.
 assert.equal(f.routeDamageText({gcd:2.5,score:100},{gcd:2.42,score:97.36}),'單擊傷害 −2.64%・出手速度 +3.31%');
 assert.equal(f.routeDamageText({gcd:2.42,score:100},{gcd:2.42,score:100.2}),'單擊傷害 +0.20%');
 // Re-allocating the relic you have is level 1; a different relic weapon is a new relic (level 4).
 const own={id:1,relic:true,src:'現有',type:'relic',relicConfig:{stats:{c:178}}},realloc={...own,relicConfig:{stats:{s:178}}},other={id:2,relic:true,src:'光武任務',type:'relic'};
 const from={'武器':{gear:own,melds:[]},'手':{gear:{id:5,type:'dungeon'},melds:[]}};
 let steps=f.routeSteps(from,{...from,'武器':{gear:realloc,melds:[]}});
 assert.equal(steps.length,1);assert.equal(steps[0].level,1);assert.equal(steps[0].key,'relic');assert.match(steps[0].title,/改光武配點/);
 steps=f.routeSteps(from,{...from,'武器':{gear:other,melds:[]}});
 assert.equal(steps[0].level,4);assert.equal(steps[0].key,'swap:武器:2');
 console.log('GCD route: 0.05% tie picks fewer steps, 0.5% easy threshold, exclusions recompute, unreachable / met text, relic levels.');
}
// One rule everywhere: single-item picks, slot marks and trial labels follow the GCD route.
{
 const part=(from,to)=>{const i=src.indexOf(from);assert.ok(i>=0,from);const j=src.indexOf(to,i+1);assert.ok(j>i,to);return src.slice(i,j);};
 const rep=part('function replacements(','const tag={keep:');
 assert.match(rep,/setMetrics\(base\)/);assert.match(rep,/setMetrics\(after\)/);
 assert.match(rep,/if\(gcdDistance>0\|\|/,'a single swap must land on the target GCD');
 assert.doesNotMatch(rep,/teaGcd\(|teaHitIndex\(|sourceMatches\(/);
 assert.doesNotMatch(part('function bestSyncedMelds(','function upgradeGcdDistance('),/teaGcd\(|teaHitIndex\(/);
 // Slot marks: route step -> "路線 n" (△) / "可再提高" (＋, an optional step: more damage at the same speed); not on the
 // route -> ✓; nothing while the route is still computing.
 const code=part('function routeCountHTML(','function slotStatusSymbol(')+';({slotVerdict,routeCountHTML})';
 let marks=null,pending=false;
 const env={uniqueRingConflict:()=>null,assess:()=>({synced:{c:1}}),slotReference:()=>({values:{c:2}}),keptGear:()=>false,savageDestination:()=>null,
  equalGearStats:(a,b)=>a.c===b.c,gearOptionsBySlot:{手:[{}]},ringConflictText:()=>'',swapTrial:null,gcdTrial:null,slotOrder:['武器','手'],document:{}};
 const f=runInNewContext(code.replace('function routeSlotMarks(){','function routeSlotMarks(){return __marks;')
  .replace('function routeMarksPending(){','function routeMarksPending(){return __pending;'),Object.defineProperties(env,{__marks:{get:()=>marks},__pending:{get:()=>pending}}));
 const row={gear:{id:1}};
 marks=new Map([['手',{n:2,optional:false,title:'手・換裝 X'}],['武器',{n:1,optional:true,title:'武器・改光武配點'}]]);
 assert.equal(f.slotVerdict('手',row).label,'路線 2');assert.equal(f.slotVerdict('手',row).route,true);
 assert.equal(f.slotVerdict('武器',row).label,'可再提高');assert.equal(f.slotVerdict('武器',row).mark,'＋');assert.doesNotMatch(f.slotVerdict('武器',row).hint,/目標速度/);
 assert.equal(f.slotVerdict('頭',row).label,'不用換');
 assert.match(f.routeCountHTML(),/配法要改 1 處・可再提高 1/);
 // Only optional steps (e.g. already at the target GCD): 可再提高, no △ and no 配法要改.
 marks=new Map([['身體',{n:1,optional:true,title:'身體・換裝 Y'}]]);
 assert.match(f.routeCountHTML(),/^<span class="stat-optional" id="routeCount">＋ 可再提高 1 處<\/span>$/);
 marks=null;pending=true;assert.equal(f.slotVerdict('手',row).mark,'','no single-item mark while the route computes');assert.equal(f.routeCountHTML(3),'');
 pending=false;assert.equal(f.slotVerdict('手',row,{choices:[{}]}).label,'可優化','incomplete set falls back to single-item picks');
 assert.match(src,/relicConfigChanged\(a\.gear,b\.gear\)/);assert.match(src,/'改光武配點':'改魔晶石'/);
 assert.doesNotMatch(src,/id="profileMeal"/);assert.match(src,/id="gcdMeal"/);
 assert.doesNotMatch(part('function recommendationSettings(','function damageFormulaHTML('),/data-gcd-route/);
 console.log('Unified rules: single picks land on target GCD via setMetrics, slot marks and count follow the route, relic trial label, food next to target.');
}
{
 // Suggested gear rows and change colours: one rule everywhere (faster = better, less damage = worse).
 const part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return src.slice(i,j);};
 const env={core,pageCtx:()=>core.context({duty:'tea',job:'GNB'}),esc:s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]),labels:{c:'暴擊',h:'直擊',t:'信念',s:'技速',n:'堅韌',p:'信仰'},
  dutyCap:()=>475,gearIcon:g=>'<i data-icon="'+g.id+'"></i>',stones:{1:['c',36,10],2:['s',36,10]}};
 const h=runInNewContext(part('function routePct(','function routeDamageText(')+';({routePct,routeSigned,deltaHTML,pctSign,suggIlvl,suggGearHTML,suggStoneHTML,routeStoneHTML,gcdChangeHTML,routeDamageHTML})',env);
 assert.equal(h.suggIlvl({il:660}),'i660 → 同步 i475');assert.equal(h.suggIlvl({il:470}),'i470');
 const row=h.suggGearHTML({id:7,n:'測試頭盔',il:660});
 assert.match(row,/data-icon="7"/);assert.match(row,/測試頭盔/);assert.match(row,/i660 → 同步 i475/);
 // GCD faster = good, slower = bad, same = neutral; signs stay in the text.
 assert.match(h.gcdChangeHTML(2.50,2.42),/class="delta-good">2\.50 → 2\.42（−0\.08）/);
 assert.match(h.gcdChangeHTML(2.48,2.50),/class="delta-bad">2\.48 → 2\.50（\+0\.02）/);
 assert.match(h.gcdChangeHTML(2.50,2.50),/class="delta-flat"/);
 // Damage down is bad even when the speed target was the player's choice; speed up is good.
 const dmg=h.routeDamageHTML({score:100,gcd:2.50},{score:97.36,gcd:2.42});
 assert.match(dmg,/class="delta-bad">單擊傷害 −2\.64%/);assert.match(dmg,/class="delta-good">出手速度 \+3\.31%/);
 assert.match(h.routeDamageHTML({score:100,gcd:2.5},{score:100,gcd:2.5}),/class="delta-flat">單擊傷害 ±0\.00%/);
 // Materia: stat-coloured pearl, stat and count.
 assert.match(h.routeStoneHTML([0,0],[1,1]),/meld-pearl power[^]*暴擊石 ×2/);
 assert.match(h.routeStoneHTML([2],[0]),/拆 1 顆/);
 assert.match(h.suggStoneHTML('s',4),/meld-pearl speed[^]*技速石 ×4/);
 // Every suggestion surface uses the shared row / colours.
 assert.match(part('function routeStepWhat(','function routeStepHTML('),/suggGearHTML\(g\)/);
 assert.match(part('function routeNeedHTML(','function routeCardHTML('),/suggGearHTML\(s\.edit\.gear/);
 assert.match(part('function routeAltsHTML(','function gcdRoutePanel('),/routeStepWhat\(s\)/);
 assert.match(part('function optionHTML(','let gearGroups='),/suggIlvl\(g\)[^]*delta-bad/);
 assert.match(part('function inlineTrialChanges(','function swapPreviewHTML('),/suggGearHTML\(a\.gear\)[^]*suggGearHTML\(b\.gear\)/);
 assert.match(part('function swapPreviewHTML(','function '+'gcdActionButtons'),/d===0\?'delta-flat':d<0\?'delta-bad':'delta-good'/);
 console.log('Suggested gear: icon + name + item level, coloured changes with signs.');
}
