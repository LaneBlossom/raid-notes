// routeMeldStates (bis-core.js) against a brute force: for an item and the materia on it now, every combination of the
// stones each socket offers is melded with assess() and grouped by its synced stats. The route search must get every
// distinct result (none missed: a search cut too narrow loses better sets), each with the fewest sockets changed and
// then the fewest stones, and each result's materia must give exactly the stats it carries. Which sockets hold the
// stones among equally good lists is not checked here; tools/bis-route-diff.mjs compares that with an older bis-core.js.
// ROUTE_ROOT: run on copies in another folder (tools/bis-route-breaks.mjs).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=process.env.ROUTE_ROOT?new URL('file:///'+process.env.ROUTE_ROOT.replace(/\\/g,'/').replace(/\/?$/,'/')):new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL,performance};sandbox.window=sandbox;
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
const stones=parse('stones'),meldData=parse('meldData');
const core=sandbox.BisCore.create({catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData,stones,teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')});
const KEYS=['d','w','c','t','h','n','s','p'];
const sig=v=>KEYS.map(k=>v?.[k]||0).join(',');

function brute(c,g,prev,healer){
 const m=meldData[g.id],max=m[1]?5:m[0];
 // The stones a socket offers: what is on it now, empty, and every stone the item takes there (piety for healers only).
 const opts=Array.from({length:max},(_,i)=>{const old=Number(prev[i]||0);
  return [...new Set([old,0,...c.candidateStones(g,i).filter(id=>stones[id][0]!=='p'||healer)])].filter(id=>!id||id===old||c.canMeld(g,i,id));});
 const best=new Map(),melds=new Array(max);let n=0;
 const walk=(i,changes,full)=>{
  if(i===max){n++;const s=sig(c.assess(g,melds).synced),b=best.get(s),k=melds.filter(Boolean).length;
   if(b===undefined||changes<b.changes||changes===b.changes&&k<b.stones)best.set(s,{changes,stones:k});return}
  for(const id of opts[i]){
   // An advanced (overmeld) socket takes a stone only when every socket before it holds one.
   if(id&&i>=m[0]&&!full)continue;
   melds[i]=id;walk(i+1,changes+(id!==Number(prev[i]||0)?1:0),full&&!!id);
  }
 };
 walk(0,0,true);
 return {best,n};
}
function check(name,c,g,prev,healer){
 const {best,n}=brute(c,g,prev,healer),got=c.routeMeldStates(g,prev);
 const seen=new Map();
 for(const st of got){
  const s=sig(st.stats);
  assert.ok(!seen.has(s),name+': one result per set of stats ('+s+')');seen.set(s,st);
  // The materia gives the stats it carries (the same object assess builds, keys in the same order).
  assert.equal(JSON.stringify(c.assess(g,st.melds).synced),JSON.stringify(st.stats),name+': '+st.melds.join(',')+' gives its stats');
  const pad=i=>Number(st.melds[i]||0);
  assert.equal(st.changes,Array.from({length:Math.max(prev.length,st.melds.length)},(_,i)=>pad(i)!==Number(prev[i]||0)).filter(Boolean).length,name+': '+st.melds.join(',')+' changes counted');
 }
 const missing=[...best.keys()].filter(s=>!seen.has(s)),extra=[...seen.keys()].filter(s=>!best.has(s));
 assert.equal(missing.length,0,name+': '+missing.length+' of '+best.size+' results missing (e.g. '+missing[0]+')');
 assert.equal(extra.length,0,name+': results no combination gives (e.g. '+extra[0]+')');
 for(const [s,b] of best){
  assert.equal(seen.get(s).changes,b.changes,name+': fewest changes for '+s);
  // Then the fewest stones: no stone that adds nothing, no overmeld one stone elsewhere covers.
  assert.equal(seen.get(s).melds.filter(Boolean).length,b.stones,name+': fewest stones for '+s+' ('+seen.get(s).melds.join(',')+')');
 }
 return {results:best.size,combos:n};
}

const t0=Date.now();let items=0,results=0,combos=0;
const run=(duty,job,pickItem,prevOf)=>{
 const c=core.context({duty,job,reference:{kind:'author'}}),g=pickItem(c);assert.ok(g,duty+' '+job+': an item to test');
 const healer=['WHM','SCH','AST','SGE'].includes(job);
 for(const prev of prevOf(c,g)){const r=check(duty+' '+job+' '+g.id+' ['+prev.join(',')+']',c,g,prev,healer);items++;results+=r.results;combos+=r.combos}
};
const crafted5=c=>c.catalog.filter(g=>meldData[g.id]?.[1]&&g.il<=c.dutyCap()&&c.itemRoute(g).type==='market'&&g.slot!=='武器').sort((x,y)=>y.il-x.il||x.id-y.id)[0];
const raid2=c=>c.catalog.filter(g=>meldData[g.id]?.[0]===2&&!meldData[g.id][1]&&g.il<=c.dutyCap()).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
// Materia on the item now: empty; filled for no target (all sockets); and partly filled (advanced sockets left empty),
// so the fewest-changes count starts from something.
const prevs=(c,g)=>{const max=meldData[g.id][1]?5:meldData[g.id][0];
 // A different stone in each socket (any the socket takes), so the materia now is mixed.
 const full=Array.from({length:max},(_,i)=>{const l=c.candidateStones(g,i).filter(id=>stones[id][0]!=='p'&&c.canMeld(g,i,id));return l[(i*3)%l.length]});
 assert.ok(full.every(Boolean),g.id+': a stone for every socket');
 return [[],full,full.slice(0,meldData[g.id][0])].filter((p,i,a)=>a.findIndex(q=>q.join()===p.join())===i)};
run('cruiser','PLD',crafted5,prevs);   // five sockets: two normal, three advanced
run('cruiser','DRG',raid2,prevs);      // two normal sockets
run('cruiser','WHM',raid2,prevs);      // a healer: piety stones too
console.log('bis-route-meld: ok ('+items+' items x materia, '+results+' results from '+combos+' combinations; '+((Date.now()-t0)/1000).toFixed(1)+' s)');
