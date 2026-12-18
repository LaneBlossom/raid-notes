// BiS compare page (bis-compare.js): 我的裝備 and 我的配裝 are the same localStorage entries bis-check.html (v1) uses.
// - The keys are v1's keys (read from bis-check.html, so a rename there fails here).
// - Every built-in set stored as v1 stores 我的裝備 reads back to the same pieces, relic points included; writing back
//   keeps v1's other fields (prices) and clears the typed panel values, as v1 does when a piece changes.
// - A piece the catalogue does not take back stays as stored; text that is not a plan is null.
// - The one-line change description used when another tab updates 我的裝備.
// - 我的配裝: v1's filter, a free name ('#2'), add-only (never replaces), the 80 limit, and the saved build reads back.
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

// v1's keys: rn.bischeck.<duty>.<job lower case>.v1 and rn.bischeck.builds.v1 (outside the tour).
assert.match(html,/const rnBiSTourKey=new URLSearchParams\(location\.search\)\.get\('tour'\)==='1'\?'rn\.bis-tour\.':'rn\.bischeck\.';/,'v1 prefix');
assert.match(html,/const trackerKey=\(\)=>\(rnBiSTourKey\+''\)\+dutyKey\+'\.'\+gearJob\.toLowerCase\(\)\+'\.v1';/,'v1 my-gear key');
assert.match(html,/const savedBuildsKey=\(rnBiSTourKey\+'builds\.v1'\)/,'v1 saved builds key');
assert.equal(M.mineKey('tea','PLD'),'rn.bischeck.tea.pld.v1');
assert.equal(M.SAVED_KEY,'rn.bischeck.builds.v1');

// v1 stores the plan object as JSON: full gear objects, materia, choice; plus panel and prices.
const asV1=pieces=>JSON.stringify({pieces:JSON.parse(JSON.stringify(pieces)),panel:{c:2500},prices:{x:1}});
let sets=0,relics=0;
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const presets=core.presetsFor(duty)[job]||[];
 presets.forEach((p,i)=>{
  const d=core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true});
  if(!d||!Object.keys(d.pieces).length)return;
  const c=M.ctx(duty,job,null),pieces=M.clonePieces(d.pieces);
  const back=M.readMine(c,asV1(pieces));
  assert.equal(M.pieceSig(c,back),M.pieceSig(c,pieces),duty+' '+job+' '+p.name+': my gear reads back');
  if(c.slots.some(k=>pieces[k]?.gear?.relicConfig))relics++;
  const text=M.writeMine(asV1(pieces),back),obj=JSON.parse(text);
  assert.deepEqual(obj.prices,{x:1},'prices kept');assert.deepEqual(obj.panel,{},'typed panel values cleared');
  assert.equal(M.pieceSig(c,M.readMine(c,text)),M.pieceSig(c,pieces),'written back, read again: same');
  sets++;
 });
}
assert.ok(sets>400&&relics>0,'every built-in set, relics included ('+sets+' / '+relics+')');

{
 const c=M.ctx('tea','PLD',null);
 assert.equal(M.readMine(c,null),null);assert.equal(M.readMine(c,'oops'),null);assert.equal(M.readMine(c,'{"a":1}'),null);
 assert.deepEqual({...M.readMine(c,'{"pieces":{},"panel":{},"prices":{}}')},{});
 // A piece the catalogue does not take back (custom, unknown id) is kept as v1 stored it.
 const odd={pieces:{頭:{gear:{id:987654321,n:'自訂頭',il:470,slot:'頭',v:{c:10}},melds:[],choice:''}},panel:{},prices:{}};
 const got=M.readMine(c,JSON.stringify(odd));assert.equal(got.頭.gear.n,'自訂頭');
 // A fresh plan when nothing was stored.
 const fresh=JSON.parse(M.writeMine(null,got));assert.ok(fresh.pieces.頭&&fresh.prices&&fresh.panel);
}

// The one line shown when another tab changed 我的裝備.
{
 const c=M.ctx('tea','PLD',null),d=core.context({duty:'tea',job:'PLD',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true});
 const a=M.clonePieces(d.pieces),b=M.clonePieces(a);
 const alt=data.catalog.find(g=>g.slot==='手'&&g.id!==a.手.gear.id&&g.j?.includes?.('PLD'))||data.catalog.find(g=>g.slot==='手'&&g.id!==a.手.gear.id);
 b.手={gear:alt,choice:'',melds:[]};
 assert.deepEqual({...M.describeChange(c,a,b)},{n:1,text:'手：換成 '+alt.n});
 const m=M.clonePieces(a);m.腳.melds=[0,0];assert.equal(M.describeChange(c,a,m).text,'腳：改了魔晶石');
 const r=M.clonePieces(a);delete r.頭;delete r.身體;delete r.腿;
 assert.equal(M.describeChange(c,a,r).text,'頭：拿掉了、身體：拿掉了 等 3 處');
 assert.equal(M.describeChange(c,a,M.clonePieces(a)).n,0);
}

// 我的配裝
{
 const c=M.ctx('dsr','WAR',null),d=core.context({duty:'dsr',job:'WAR',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true});
 const pieces=M.clonePieces(d.pieces);
 assert.equal(M.savedList('[{"id":1,"build":{"v":1}},{"id":"a","build":{"v":2}},null,{"id":"b","build":{"v":1,"d":"dsr","j":"WAR","n":"x","p":[]}}]').length,1,'v1 filter');
 assert.deepEqual([...M.savedList('nope')],[]);
 let list=[];
 const r1=M.addSaved(c,list,pieces,'我的 DSR',  'id1');assert.ok(!r1.error);list=r1.list;
 const r2=M.addSaved(c,list,pieces,'我的 DSR','id2');assert.equal(r2.entry.build.n,'我的 DSR #2','second save gets #2, the first stays');
 list=r2.list;assert.equal(list.length,2);assert.equal(list[1].build.n,'我的 DSR');assert.equal(list[0].id,'id2','newest first, like v1');
 assert.equal(M.freeName(list,'dsr','WAR','我的 DSR'),'我的 DSR #3');
 assert.equal(M.freeName(list,'tea','WAR','我的 DSR'),'我的 DSR','names are per duty + job');
 const back=c.hydrateBuild(list[0].build);assert.equal(M.pieceSig(c,back.pieces),M.pieceSig(c,pieces),'saved set reads back');
 const v1=list[0].build;assert.ok(v1.v===1&&v1.d==='dsr'&&v1.j==='WAR'&&typeof v1.n==='string'&&v1.g==='author'&&v1.c===''&&Array.isArray(v1.p),'v1 build shape');
 assert.match(M.addSaved(c,list,{},'空','id3').error,/還沒有裝備/);
 assert.match(M.addSaved(c,Array.from({length:M.SAVED_MAX},(_,i)=>({id:'x'+i,build:v1})),pieces,'滿','id4').error,/80 套/);
}

// 擋下的狀況: pieces this side cannot wear here are named and left out of the numbers; built-in sets have none.
let clean=0;
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 (core.presetsFor(duty)[job]||[]).forEach((p,i)=>{
  const d=core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true});
  if(!d||!Object.keys(d.pieces).length)return;
  assert.deepEqual({...M.unwearable(M.ctx(duty,job,null),d.pieces)},{},duty+' '+job+' '+p.name+': nothing flagged');clean++;
 });
}
{
 const c=M.ctx('tea','PLD',null),d=core.context({duty:'tea',job:'PLD',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:true});
 const base=M.clonePieces(d.pieces),full=M.metrics(c,base,null);assert.ok(full.full);
 // gear of another job (here a dancer weapon), as an old 我的裝備 could hold
 const dnc=data.catalog.find(g=>g.slot==='武器'&&g.jobs?.length===1&&g.jobs[0]==='DNC');
 const a=M.clonePieces(base);a.武器={gear:dnc,choice:'',melds:[]};
 assert.deepEqual({...M.unwearable(c,a)},{武器:'這個職業穿不上'});
 assert.ok(!('武器' in M.wearable(c,a)));assert.equal(M.metrics(c,M.wearable(c,a),null).full,false,'not counted: the set is not complete');
 const stored=M.readMine(c,JSON.stringify({pieces:a,panel:{},prices:{}}));assert.equal(stored.武器.gear.id,dnc.id,'kept from storage, so it can be shown and replaced');
 // a piece in the wrong slot
 const b=M.clonePieces(base);b.手={gear:base.頭.gear,choice:'',melds:[]};
 assert.equal(M.unwearable(c,b).手,'這一格放不了這件');
 // a unique ring on both hands: the right one does not count
 const ring=data.catalog.find(g=>g.slot==='戒指'&&data.meldData[g.id]?.[2]&&c.catalog.some(x=>x.id===g.id));
 const r=M.clonePieces(base);r.左戒={gear:ring,choice:'',melds:[]};r.右戒={gear:ring,choice:'',melds:[]};
 assert.deepEqual({...M.unwearable(c,r)},{右戒:'這枚戒指只能戴一枚'});
 assert.equal(M.wearable(c,r).左戒.gear.id,ring.id);
}

// The page loads this file with its VERSION.
for(const f of ['bis-compare.html','bis-set.html'])
 assert.equal(/bis-compare\.js\?v=(\d+)/.exec(readFileSync(new URL(f,root),'utf8'))?.[1],M.VERSION,f+' loads bis-compare.js with its VERSION');
console.log('bis-compare my gear / my builds / cannot wear: '+clean+' built-in sets with nothing flagged; '+sets+' built-in sets round-trip through v1\'s storage ('+relics+' with relic points); change lines; saved builds add-only with free names');
