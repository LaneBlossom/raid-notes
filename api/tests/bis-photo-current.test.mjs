// UI-only regression: preserve the matching gate and ensure unverified gear is not counted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('../../bis-check.html',import.meta.url),'utf8');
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
 extract('shotRefineOrdering','refineShotPreview').replace(/async\s*$/, '')+';({shotPreciseWeight,shotMaskedCorrelation,shotEligibleTemplate,shotRefineOrdering})',{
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
