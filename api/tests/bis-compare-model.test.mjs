// BiS compare page (bis-compare.js) model: the parts of the page that are not drawing.
// - Each panel value's composition adds up: base + gear + materia + food = panel, and equals what bis-core gives.
// - Materia on an item synced down counts 0 and is reported separately; food shows its cap.
// - Build codes v:1 written by the page read back to the same pieces and the same numbers.
// - Copying one piece to the other side, and the unique-ring guard.
// - A pasted code for another duty / job is recognised instead of being forced in.
// - Share links (bis-set.html#rn-bis=) and comparator links (#put=L|R&rn-bis=) carry the same set, old v1 shapes included.
// Runs over every duty x job x built-in set, with the duty's default meal and with no food.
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

// The page's composition file must not be loaded with a stale ?v=.
const page=readFileSync(new URL('bis-compare.html',root),'utf8');
assert.equal(/bis-compare\.js\?v=(\d+)/.exec(page)?.[1],M.VERSION,'bis-compare.html loads bis-compare.js with the VERSION in the file');
assert.match(page,/<!--BIS-DATA-->/,'bis-compare.html keeps the data marker for assemble.py');
const setPage=readFileSync(new URL('bis-set.html',root),'utf8'),setJs=readFileSync(new URL('bis-set.js',root),'utf8');
assert.equal(/bis-compare\.js\?v=(\d+)/.exec(setPage)?.[1],M.VERSION,'bis-set.html loads bis-compare.js with the VERSION in the file');
assert.equal(/bis-set\.js\?v=(\d+)/.exec(setPage)?.[1],/const VERSION='(\d+)'/.exec(setJs)?.[1],'bis-set.html loads bis-set.js with the VERSION in the file');
assert.match(setPage,/<!--BIS-DATA-->/,'bis-set.html keeps the data marker for assemble.py');
// The comparator reads #put=L|R&rn-bis=<code> with this pattern (bis-compare.js receive()).
const PUT=/^#put=([LR])&rn-bis=([A-Za-z0-9_-]+)$/;
let links=0;

let sets=0,synced=0,capped=0,offFood=0;
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const presets=core.presetsFor(duty)[job]||[];
 const c0=core.context({duty,job}),info=c0.presetSourceMeal(0)||c0.dutyDefaultMeal(),meal=info?(c0.resolveDefaultMeal(info,{})||info).meal:null;
 assert.equal(M.mealFor(duty,job,'')?.id,meal?.id,duty+' '+job+': default meal is the duty default');
 assert.equal(M.mealFor(duty,job,'none'),null);
 presets.forEach((p,i)=>{
  const draft=core.context({duty,job,meal,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true});
  if(!draft||!M.full(c0,draft.pieces))return;
  for(const mo of [meal,null]){
   const c=M.ctx(duty,job,mo),m=M.metrics(c,draft.pieces,mo),where=duty+' '+job+' #'+i+(mo?' '+mo.name:' no food');
   const want=c.setMetrics(c.gearTotals(draft.pieces).after,{meal:mo});
   assert.equal(m.gcd,want.gcd,where+': GCD is bis-core setMetrics');
   assert.equal(m.score,want.score,where+': single hit is bis-core setMetrics');
   for(const k of M.statKeys(c)){
    const q=m.parts[k];
    assert.equal(q.base+q.gear+q.meld+q.food.v,q.panel,where+' '+k+': base + gear + materia + food = panel');
    assert.equal(q.panel,c.statBase(k)+(m.after[k]||0)+c.mealDelta(m.after,k,mo),where+' '+k+': panel = base + synced total + food');
    assert.ok(q.gear>=0&&q.meld>=0&&q.meldOff>=0,where+' '+k+': no negative part');
    if(q.meldOff){synced++;assert.ok(Number.isFinite(c.dutyCap()),where+': materia only switched off in a synced duty');}
    if(q.food.full)capped++;
    if(!mo){assert.equal(q.food.v,0);assert.equal(q.food.why,'off');offFood++;}
   }
   assert.equal(typeof M.tierText(c,'c',m.after,mo),'string');
   for(const k of M.statKeys(c)){const t=M.tierTip(c,k,m.after,mo);if(t){assert.ok(t.h&&t.lines.length>=1&&t.lines.length<=2,'tier tip has a headline and up/down lines');assert.ok(t.lines.every(l=>l.dir==='up'||l.dir==='down'))}}
  }
  // Build code round trip: same pieces, same numbers.
  const c=M.ctx(duty,job,meal),b=M.toBuild(c,draft.pieces,p.name),code='RN-BiS:'+core.buildCode(b),back=M.readCode(c,code);
  assert.ok(back.pieces,duty+' '+job+' #'+i+': own code reads back ('+(back.error||'')+')');
  for(const k of c.slots)assert.ok(M.samePiece(draft.pieces[k],back.pieces[k]),duty+' '+job+' #'+i+' '+k+': same piece after the code');
  assert.equal(M.metrics(c,back.pieces,meal).score,M.metrics(c,draft.pieces,meal).score);
  // Share link -> bis-set.html reads it the way the page does (readBuildCode + hydrateBuild); comparator link -> receive().
  const share=new URL(M.shareLink(b,'https://example.test/raid-notes/bis-compare.html'));
  assert.equal(share.pathname,'/raid-notes/bis-set.html');
  const seen=core.context({duty:b.d,job:b.j}).hydrateBuild(core.readBuildCode(share.hash));
  assert.ok(seen,duty+' '+job+' #'+i+': share link opens');
  assert.equal(M.metrics(c,seen.pieces,meal).gcd,M.metrics(c,draft.pieces,meal).gcd);
  for(const sd of ['L','R']){
   const put=new URL(M.compareLink(b,sd,share.href)),hit=PUT.exec(put.hash);
   assert.ok(put.pathname.endsWith('/bis-compare.html')&&hit&&hit[1]===sd,'comparator link names the side');
   assert.deepEqual(JSON.parse(JSON.stringify(core.readBuildCode(hit[2]))),JSON.parse(JSON.stringify(b)),'comparator link carries the same build');
  }
  links++;
  sets++;
 });
}
assert.ok(sets>300,'checked '+sets+' built-in sets');
// Built-in ultimate sets wear exact-level gear, so build one synced case: a cruiser set worn in TOP (i635 cap).
{
 const draft=core.context({duty:'cruiser',job:'SCH',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true}).pieces;
 const c=M.ctx('top','SCH',null),pieces=Object.fromEntries(c.slots.map(k=>[k,draft[k]]));
 const melded=c.slots.filter(k=>pieces[k]?.melds?.some(Boolean)&&pieces[k].gear.il>c.dutyCap());
 assert.ok(melded.length,'test set has melded items above the cap');
 const m=M.metrics(c,pieces,null),off=M.statKeys(c).reduce((n,k)=>n+m.parts[k].meldOff,0),on=M.statKeys(c).reduce((n,k)=>n+m.parts[k].meld,0);
 assert.ok(off>0,'materia on synced items is reported as switched off');
 assert.equal(on,0,'and counts 0 in the panel');
 for(const k of M.statKeys(c))assert.equal(m.parts[k].base+m.parts[k].gear+m.parts[k].food.v,m.parts[k].panel);
}
assert.ok(capped>0,'some food line reaches its cap');
assert.ok(offFood>0);

// Copy one piece, then the two sides hold the same piece there; undo is the page keeping the old pieces (clone is deep enough).
{
 const c=M.ctx('cruiser','SCH',null),sets=core.presetsFor('cruiser').SCH;
 const draft=i=>core.context({duty:'cruiser',job:'SCH',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true}).pieces;
 const a=draft(0),b=draft(sets.length-1);
 const k=c.slots.find(x=>!M.samePiece(a[x],b[x]))||'頭';
 const before=M.clonePieces(b),r=M.copyPiece(c,a,b,k);
 assert.ok(r.pieces&&M.samePiece(r.pieces[k],a[k]),'copied piece is the same on both sides');
 for(const x of c.slots)if(x!==k)assert.ok(M.samePiece(r.pieces[x],b[x]),'other pieces untouched');
 r.pieces[k].melds.push(1);assert.notEqual(a[k].melds.length,r.pieces[k].melds.length,'copy does not share the materia array');
 for(const x of c.slots)assert.ok(M.samePiece(before[x],b[x]),'the source of an undo is not changed by copying');
 // Unique ring: wearing the same unique ring on both hands is refused.
 const ring=c.catalog.find(g=>g.slot==='戒指'&&data.meldData[g.id]?.[2]);
 if(ring){const p=M.clonePieces(a);p.左戒={gear:ring,choice:'',melds:[]};const t=M.copyPiece(c,{右戒:{gear:ring,melds:[]}},p,'右戒');assert.ok(t.error,'unique ring twice is refused');}
}

// Pasted codes: another job / duty is recognised; garbage and note codes get their own message.
{
 const c=M.ctx('cruiser','WHM',null),pld=core.context({duty:'cruiser',job:'PLD',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true}).pieces;
 const code='RN-BiS:'+core.buildCode(M.toBuild(M.ctx('cruiser','PLD',null),pld,'騎士'));
 const r=M.readCode(c,code);assert.deepEqual({...r.other},{d:'cruiser',j:'PLD'},'a PLD code on the WHM page is recognised as another job');
 assert.match(M.readCode(c,'hello').error,/讀不出/);
 assert.match(M.readCode(c,'RN-Note:abc').error,/筆記碼/);
}
// An old v1 share address (bis-check.html#rn-bis=...) and a v1 code naming a built-in set still open.
{
 const draft=core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true}).pieces;
 const b={...M.toBuild(M.ctx('cruiser','WHM',null),draft,'舊連結'),g:'preset:1'};
 const old='https://laneblossom.github.io/raid-notes/bis-check.html#rn-bis='+core.buildCode(b);
 assert.ok(core.context({duty:'cruiser',job:'WHM'}).hydrateBuild(core.readBuildCode(old)),'an old bis-check.html share address opens');
}
// 更好拿的平替: one set per duty (all slots). Easier source only, same in-duty GCD, loss within ALT_MAX_LOSS, easiest first.
let alts=0;
{
 for(const duty of Object.keys(core.duties)){
  const job=Object.keys(core.profiles).find(j=>(core.presetsFor(duty)[j]||[]).length);if(!job)continue;
  const meal=M.mealFor(duty,job,''),c=M.ctx(duty,job,meal);
  const pieces=core.context({duty,job,meal,reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true})?.pieces;
  if(!pieces||!M.full(c,pieces)||c.slots.some(k=>pieces[k].gear.simulated))continue;
  const gcd=M.metrics(c,pieces,meal).gcd;
  for(const k of c.slots){
   const list=M.alternatives(duty,job,meal,pieces,k),own=c.routeLevelOf(pieces[k].gear);
   assert.ok(list.length<=core.ALT_PER_SLOT,duty+' '+k+': at most ALT_PER_SLOT');
   list.forEach((o,i)=>{
    const where=duty+' '+job+' '+k+' '+o.g.n;alts++;
    assert.ok(o.level<own,where+': easier source than the current piece');
    assert.ok(o.loss>=0&&o.loss<=core.ALT_MAX_LOSS*100+1e-9,where+': loss within ALT_MAX_LOSS');
    assert.equal(o.levelName,core.routeLevelNames[o.level]);
    const next=M.clonePieces(pieces);next[k]={gear:o.g,choice:'',melds:o.melds};
    assert.equal(M.metrics(c,next,meal).gcd,gcd,where+': in-duty GCD unchanged after 換上');
    if(i)assert.ok(list[i-1].level<=o.level,where+': easiest first');
   });
  }
  const part=M.clonePieces(pieces);delete part[c.slots[0]];
  assert.deepEqual([...M.alternatives(duty,job,meal,part,c.slots[1])],[],duty+': no alternatives for an incomplete set');
 }
 assert.ok(alts>0,'some duty has easier alternatives');
 const tip=M.altTip();assert.ok(tip.h&&tip.lines.length<=3&&tip.lines.some(l=>l.dir==='down'),'alternatives tooltip: headline and a down line');
}
// Shared UI (bis-ui.js): tooltip text is escaped, at most 3 lines, and up/down lines carry a text sign, not only colour.
{
 const ui={};ui.window=ui;runInNewContext(readFileSync(new URL('bis-ui.js',root),'utf8'),ui,{filename:'bis-ui.js'});
 const h=ui.BisUI.tipHTML({h:'<x>',lines:[{dir:'up',t:'a'},{dir:'down',t:'b'},{t:'c'},{t:'d'}]});
 assert.ok(!h.includes('<x>')&&h.includes('&lt;x&gt;'));
 assert.equal((h.match(/bui-tip-l/g)||[]).length,3);
 assert.match(h,/bui-up">▲ a/);assert.match(h,/bui-down">▼ b/);
 const g=ui.BisUI.gcd(2.45,2.5);assert.match(g,/進本/);assert.match(g,/城內/);assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(g),'no emoji');
 for(const f of ['bis-compare.html','bis-set.html']){const t=readFileSync(new URL(f,root),'utf8');
  assert.equal(/bis-ui\.js\?v=(\d+)/.exec(t)?.[1],ui.BisUI.VERSION,f+' loads bis-ui.js with its VERSION');
  assert.equal(/bis-ui\.css\?v=(\d+)/.exec(t)?.[1],ui.BisUI.VERSION,f+' loads bis-ui.css with the same version');}
}
console.log('bis-compare model: '+sets+' built-in sets, composition / codes / copy / '+links+' share and comparator links / '+alts+' easier alternatives all pass');
