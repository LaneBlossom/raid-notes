// 下一步 (bis-compare.js nearBis): the rules in its header comment, over realistic imports.
// Imports per duty x job, target = the strongest built-in set:
//  A  every slot the best crafted / market piece (materia filled): a fresh max-level player (cruiser only: synced duties
//     have nothing to search there that B does not already cover, and A is the slow case);
//  B  the target with every other slot in crafted gear (half geared);
//  C  the target itself.
// Both modes: 'today' (crafted / market only) and 'weeks' (also tomestones and the like).
// R1 same / 等效 slots untouched; R2 only allowed sources; R3 target GCD, or the nearest one flagged; R4 every step needed;
// R5 a plan only with a gain, and C never has one; R6 the plan beats what you wear; R7 the plan run again gives nothing.
// NEAR_FULL=1: every cruiser job (slow, about 5 minutes); default: a sample that covers each GCD case.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {pathToFileURL} from 'node:url';

// NEAR_ROOT: another folder with bis-check.html, bis-core.js and bis-compare.js (tools/bis-near-bis-breaks.mjs runs this
// test on copies with a mistake put in on purpose).
const root=process.env.NEAR_ROOT?pathToFileURL(process.env.NEAR_ROOT.replace(/[\\/]?$/,'/')):new URL('../../',import.meta.url);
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

// dsr MNK: built-in sets with a relic weapon (case D, and the check after the loop). tea SAM: B above the target (R8),
// D with a step that holds the GCD.
// DRG／BRD／NIN: targets at the slowest GCD, which crafted gear cannot reach (the nearest-GCD case).
const CASES=process.env.NEAR_FULL?Object.keys(core.profiles).map(j=>['cruiser',j]):
 [['cruiser','PLD'],['cruiser','WHM'],['cruiser','DRG'],['cruiser','BRD'],['cruiser','BLM'],['tea','PLD'],['dsr','WHM'],['fru','NIN'],['top','SCH'],['dsr','MNK'],['tea','SAM']];
// The rule itself (written here, not read from the code under test): today = crafted / market board only; saving up adds
// tomestones, poetics, dungeons and extremes. Never savage drops, 改良型, relic quests, old raids, ultimates.
const ALLOWED={today:{market:1},weeks:{market:1,tokens:1,poetics:1,dungeon:1,extreme:1}};
assert.deepEqual(JSON.parse(JSON.stringify(M.NEAR_SRC)),ALLOWED,'the sources in bis-compare.js are the rule');

function imports(duty,job){
 const meal=M.mealFor(duty,job,''),c=M.ctx(duty,job,meal);
 const sets=(core.presetsFor(duty)[job]||[]).map((p,i)=>core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p)&&!Object.keys(M.unwearable(c,p)).length);
 if(!sets.length)return null;
 const sc=p=>c.setMetrics(c.gearTotals(p).after,{meal}).score;
 const tgt=sets.sort((x,y)=>sc(y)-sc(x))[0];
 const crafted=keep=>{
  const p={};
  for(const k of c.slots){
   if(keep.includes(k)){p[k]=tgt[k];continue}
   const kind=core.gearKind(k);
   const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(job)&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
   if(!g)return null;
   p[k]={gear:g,choice:'',melds:[]};
  }
  return c.fillMelds(p,{target:null}).pieces;
 };
 const out={B:crafted(c.slots.filter((k,i)=>i%2===0)),C:M.clonePieces(tgt)};
 // D: the next built-in set, as a player comparing two of them would.
 if(sets.length>1)out.D=M.clonePieces(sets[1]);
 // A is the slow case (a few seconds a run): two jobs by default, one at the target GCD and one at the nearest.
 if(duty==='cruiser'&&(process.env.NEAR_FULL||['PLD','DRG'].includes(job)))out.A=crafted([]);
 return {c,meal,tgt,cases:out,crafted};
}

const t0=Date.now();let runs=0,plans=0,nears=0,steps=0,aheads=0,lefts=0;
// R9 剩下差在這幾格 (r.left, for the set p the card ends on): exactly the slots that differ from the target (not 等效)
// whose target piece is out of reach in this mode (the search weighed the rest) and, put alone into p, raises the single
// hit by more than 0.05%. None when the set already reaches the target.
function leftRule(n,r,p,mode,c,meal,tgt){
 const mt=q=>c.setMetrics(c.gearTotals(q).after,{meal}),e=mt(p);
 const sameRelic=k=>p[k].gear.id===tgt[k].gear.id&&!!c.relicRules(p[k].gear);
 const want=e.score>=mt(tgt).score?[]:c.slots.filter(k=>!M.samePiece(p[k],tgt[k])&&!M.equivPiece(c,p[k],tgt[k])&&!sameRelic(k)&&!ALLOWED[mode][c.itemRoute(tgt[k].gear).type]&&
  mt({...p,[k]:tgt[k]}).score>e.score*(1+.0005));
 for(const x of r.left){
  // R10 the same relic with other points is never a piece to wait for.
  assert.ok(!sameRelic(x.k),n+': left '+x.k+' '+x.gear.n+' is the relic you have (only its points differ)');
  assert.ok(!ALLOWED[mode][c.itemRoute(x.gear).type],n+': left '+x.k+' '+x.gear.n+' is in reach '+mode+' ('+c.itemRoute(x.gear).type+')');
  assert.ok(want.includes(x.k),n+': left '+x.k+' '+x.gear.n+' is not better than what is there');
 }
 for(const k of want)assert.ok(r.left.some(x=>x.k===k),n+': '+k+' '+tgt[k].gear.n+' is better and out of reach, so it is listed');
 lefts+=r.left.length;
}
for(const [duty,job] of CASES){
 const I=imports(duty,job);assert.ok(I,duty+' '+job+': a built-in target');
 const {c,meal,tgt}=I,mt=p=>c.setMetrics(c.gearTotals(p).after,{meal});
 for(const [cs,cur] of Object.entries(I.cases)){
  if(!cur)continue;
  for(const mode of ['today','weeks']){
   const n=duty+' '+job+' '+cs+' '+mode;runs++;
   const r=M.nearBis(duty,job,meal,cur,tgt,{mode});
   const allSame=c.slots.every(k=>M.samePiece(cur[k],tgt[k])||M.equivPiece(c,cur[k],tgt[k]));
   // sameOnly (the page's quick check, no search): the same answer as the full call.
   assert.equal(M.nearBis(duty,job,meal,cur,tgt,{mode,sameOnly:true})?.state??null,['same','ahead'].includes(r.state)?r.state:null,n+': sameOnly agrees (same / ahead at once)');
   if(cs==='C'||allSame){assert.equal(r.state,'same',n+': already the target');continue}
   assert.ok(['plan','best','ahead'].includes(r.state),n+': state '+r.state);
   // R8 already at or above the target's single hit: its own state, with nothing to do and nothing listed.
   const above=mt(cur).score>=mt(tgt).score;
   assert.equal(r.state==='ahead',above,n+': ahead exactly when the set scores at least the target (now '+r.now+')');
   if(r.state==='ahead'){assert.ok(!r.steps&&!r.left.length&&r.now>=100,n+': ahead: no steps, nothing left');aheads++;continue}
   leftRule(n,r,r.pieces||cur,mode,c,meal,tgt);
   // Savage (no item-level sync): A and B are crafted where the target is not, materia filled with no target in mind;
   // re-melding them for the target always helps, so there is always a plan (a card without its button is the mistake).
   // Ultimates sync the crafted pieces down and their materia stops counting: 已經是最好 is right there.
   if(duty==='cruiser')assert.equal(r.state,'plan',n+': crafted slots can always be re-melded for the target');
   assert.ok(r.now>0&&r.now<100,n+': now '+r.now);
   if(r.state==='best'){assert.ok(!r.steps,n+': no steps when there is nothing to do');continue}
   plans++;steps+=r.steps.length;if(r.near)nears++;
   // R6 / R5
   assert.ok(r.after>r.now*(1+.0005),n+': the plan beats what you wear ('+r.now.toFixed(2)+' → '+r.after.toFixed(2)+')');
   assert.ok(r.steps.length>0,n+': a gain comes with steps');
   // R1
   for(const k of r.locked)assert.ok(M.samePiece(r.pieces[k],cur[k]),n+': '+k+' is the same as / 等效 to the target, left alone');
   for(const k of c.slots)if(M.samePiece(cur[k],tgt[k])||M.equivPiece(c,cur[k],tgt[k]))assert.ok(r.locked.includes(k),n+': '+k+' locked');
   // R2
   for(const s of r.steps)if(s.swap)assert.ok(ALLOWED[mode][c.itemRoute(s.gear).type],n+': '+s.k+' '+s.gear.n+' comes from '+c.itemRoute(s.gear).type);
   if(mode==='today')assert.equal(r.tomes,0,n+': no tomestones today');
   // R3
   const e=mt(r.pieces);
   assert.equal(e.gcd.toFixed(2),r.gcd.after.toFixed(2),n+': GCD as reported');
   if(!r.near)assert.equal(e.gcd.toFixed(2),r.gcd.target.toFixed(2),n+': the target GCD');
   else assert.notEqual(e.gcd.toFixed(2),r.gcd.target.toFixed(2),n+': near only when the target GCD is out of reach');
   // R4: putting any step back loses single hit (more than half of ROUTE_TIE) or moves the GCD.
   for(const s of r.steps){
    const m=mt({...r.pieces,[s.k]:cur[s.k]});
    assert.ok(m.gcd.toFixed(2)!==e.gcd.toFixed(2)||m.score<e.score*(1-.00025),n+': step '+s.k+' can be dropped');
   }
   // R7
   const again=M.nearBis(duty,job,meal,r.pieces,tgt,{mode});
   assert.ok(again.state!=='plan',n+': run again on the plan: '+(again.steps||[]).map(s=>s.k+(s.swap?' '+s.gear.n:' '+s.stones)).join('；'));
   if(again.state==='best')leftRule(n+' (again)',again,r.pieces,mode,c,meal,tgt);
   // Shown figures: left = slots still not the target's, each with where to get it.
   for(const x of r.left)assert.ok(x.get&&x.gear,n+': '+x.k+' left with where to get it');
   assert.ok(r.left.every(x=>!M.samePiece(r.pieces[x.k],tgt[x.k])),n+': left lists only slots still different');
   if(mode==='weeks')assert.equal(r.weeks,Math.ceil(r.tomes/M.TOME_WEEK),n+': weeks from tomestones');
  }
 }
}
// R10 調光武配點 (tea SAM: every built-in set toward the strongest, both modes): a step that keeps the relic and moves its
// points says so, with every sub stat that moves and by how much (the stats before materia); 剩下 never lists the relic you
// hold. The sample must contain both: a relic step, and a slot where the target's points on your relic would score more.
{
 const I=imports('tea','SAM'),{c,meal,tgt}=I,mt=p=>c.setMetrics(c.gearTotals(p).after,{meal});
 const all=(core.presetsFor('tea').SAM||[]).map((p,i)=>core.context({duty:'tea',job:'SAM',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p));
 let relicSteps=0,relicBetter=0;const NAME={c:'暴擊',h:'直擊',t:'信念',s:'技能速度',n:'堅韌'};
 for(const [i,cur] of all.entries())for(const mode of ['today','weeks']){
  const n='tea SAM set '+i+' '+mode,r=M.nearBis('tea','SAM',meal,cur,tgt,{mode});runs++;
  if(r.state==='ahead'||r.state==='same')continue;
  const p=r.pieces||cur;leftRule(n,r,p,mode,c,meal,tgt);
  for(const k of c.slots)if(p[k].gear.id===tgt[k].gear.id&&c.relicRules(p[k].gear)&&!M.samePiece(p[k],tgt[k])&&mt({...p,[k]:tgt[k]}).score>mt(p).score*1.0005)relicBetter++;
  for(const s of r.steps||[]){
   const same=!s.swap&&s.from.gear.id===s.gear.id&&!!c.relicRules(s.gear);
   const moves=['c','h','t','s','n','p','d','w'].map(k=>[k,(s.gear.v?.[k]||0)-(s.from.gear.v?.[k]||0)]).filter(x=>x[1]);
   if(!same||!moves.length){assert.ok(!s.relic,n+': '+s.k+' is not a relic step');continue}
   relicSteps++;
   assert.equal(s.relic?.text,moves.map(([k,d])=>NAME[k]+' '+(d>0?'+':'−')+Math.abs(d)).join('／'),n+': '+s.k+' says how the points move');
  }
 }
 assert.ok(relicSteps>=1&&relicBetter>=1,'tea SAM: the sample has relic steps ('+relicSteps+') and a relic better with the target points ('+relicBetter+')');
}
// A relic set toward a target at a GCD its relic cannot reach (dsr MNK: the best built-in set toward all crafted). route()
// once got that GCD as text there and failed in the relic step, so the card showed an error.
for(const mode of ['today','weeks']){
 const I=imports('dsr','MNK');let r;runs++;
 try{r=M.nearBis('dsr','MNK',I.meal,I.tgt,I.crafted([]),{mode})}catch(e){assert.fail('dsr MNK built-in set toward all crafted '+mode+': '+e.message)}
 assert.ok(['plan','best'].includes(r.state),'dsr MNK built-in set toward all crafted '+mode+': state '+r.state);
}
assert.ok(plans>=8&&nears>=1&&aheads>=1&&lefts>=1,'the sample has plans ('+plans+'), a nearest-GCD case ('+nears+'), a set above the target ('+aheads+') and slots left ('+lefts+')');
console.log('bis-near-bis: ok ('+runs+' runs, '+plans+' plans, '+nears+' at the nearest GCD, '+aheads+' above the target, '+steps+' steps, '+lefts+' left; '+((Date.now()-t0)/1000).toFixed(0)+' s)');
