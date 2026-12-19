// 補上推薦魔晶石 (bis-core fillMelds) and 魔晶石備料 (supplySockets / meldSupplyList), over the first built-in set of every
// duty x job, its materia taken off, with the duty's default meal:
// 1. only empty sockets that count are filled (none on pieces above the duty's item level; overmeld only when asked),
//    each with a stone that piece can take;
// 2. with the set's own GCD as the target (target null), no speed stone is added and the GCD does not change;
// 3. with the original set's GCD as the target, the GCD ends no further from it than it started;
//    and in practice it gets back to that GCD, with damage close to the author's materia (see the counts at the end);
// 4. filling again finds nothing to add, and the set it was given is not changed; no piety or tenacity is added;
// 5. 備料: safe sockets need one stone each; overmeld sockets at least one, and the 90% count is no less than the average.
// It also prints how far the filled sets are from the original ones (single-hit damage), for the record.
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


const bare=p=>{const o=M.clonePieces(p);for(const k of Object.keys(o))if(o[k]?.gear)o[k]={...o[k],melds:[]};return o};
let sets=0,withEmpty=0,filled=0,stones=0,reached=0,worse=[];
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 if(!(core.presetsFor(duty)[job]||[]).length)continue;
 const meal=M.mealFor(duty,job,''),c=core.context({duty,job,meal,reference:{kind:'preset',index:0}});
 const orig=c.referenceGearDraft({allowExample:false})?.pieces;if(!orig||!M.full(c,M.wearable(c,orig)))continue;
 const p=M.wearable(c,bare(orig)),before=JSON.stringify(p),at=M.metrics(c,orig,meal),start=M.metrics(c,p,meal);sets++;
 const where=duty+'・'+job;
 // 1, 2
 const own=c.fillMelds(p,{meal});
 for(const {k,i,id} of own.changes){
  const g=p[k].gear;
  assert.ok(g.il<=c.dutyCap(),where+'：'+k+' 同步後不生效，不該補');
  assert.ok(c.canMeld(g,i,id),where+'：'+k+' 第 '+(i+1)+' 孔鑲不上 '+id);
  assert.ok(i<data.meldData[g.id][0],where+'：沒勾含禁斷，不該補禁斷孔');
  assert.notEqual(data.stones[id][0],'s',where+'：GCD 跟著自己時不該補速度');
  assert.ok(!['p','n'].includes(data.stones[id][0]),where+'：另一邊沒有，不該補信仰或堅韌');
 }
 assert.equal(M.metrics(c,own.pieces,meal).gcd,start.gcd,where+'：GCD 跟著自己時 GCD 不該變');
 // 3
 const r=c.fillMelds(p,{meal,target:at.gcd});
 const gap=g=>Math.abs(Math.round(g*100)-Math.round(at.gcd*100)),end=M.metrics(c,r.pieces,meal);
 assert.ok(gap(end.gcd)<=gap(start.gcd),where+'：GCD '+start.gcd+' → '+end.gcd+'，離目標 '+at.gcd+' 更遠');
 if(end.gcd===at.gcd)reached++;
 const empty=c.slots.reduce((n,k)=>n+c.emptyMeldSockets(p[k]).length,0);
 if(empty){withEmpty++;assert.ok(r.changes.length>0,where+'：有 '+empty+' 孔可生效的空孔，卻一顆都沒補')}
 if(r.changes.length)filled++;stones+=r.changes.length;
 if(end.gcd===at.gcd&&end.score<at.score*0.995)worse.push(where+' '+((end.score/at.score-1)*100).toFixed(2)+'%');
 // 4
 assert.equal(c.fillMelds(r.pieces,{meal,target:at.gcd}).changes.length,0,where+'：補完再補一次應該沒有東西可補');
 assert.equal(JSON.stringify(p),before,where+'：原本那套被改到');
 // 5
 const socks=c.supplySockets(orig),list=core.meldSupplyList(socks);
 for(const x of list.rows){
  if(!x.over)assert.equal(x.count,x.n,where+'：安全孔一孔一顆');
  else assert.ok(x.count>=x.n&&x.count>=Math.floor(x.mean),where+'：禁斷備料 '+x.count+' 少於平均 '+x.mean);
 }
 assert.equal(list.rows.reduce((n,x)=>n+x.n,0)+list.unknown,socks.length,where+'：每一孔都要算到');
}
assert.ok(sets>=40&&withEmpty>=40,'套數太少：'+sets+'／'+withEmpty);
assert.ok(reached>=sets*0.95,'補完回到原本 GCD 的太少：'+reached+'／'+sets);
assert.ok(worse.length<=3,'補完比原作者低 0.5% 以上的太多：'+worse.join('、'));
console.log('bis-meld-fill: ok ('+sets+' sets ('+withEmpty+' with sockets that count), '+stones+' stones filled, '+reached+' back at the set\'s GCD; more than 0.5% below the original at that GCD: '+worse.length+(worse.length?' — '+worse.slice(0,6).join('、'):'')+')');
