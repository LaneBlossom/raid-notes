// 照差異升級 (bis-compare.js upgradePlan / moreGains): the rules in its header comment, checked over every duty x job
// that has two or more built-in sets, going from one set to the other both ways, with the duty's default meal.
// 1. differing slots: gear or materia; rings swapped count as the same.
// 2./3. GCD group: each member is needed (changing every other differing slot misses the target GCD); every slot left
//    out is not (changing all but it still reaches the target GCD).
// 4. same GCD on both sides: the group holds only slots whose single change moves the GCD.
// 5. every other slot has where to get it.
// 6. 可再提高: at most 3, more single-hit damage, at the target's GCD.
// 7. nothing differs: same.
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

const swapAll=(from,to,list)=>{const p=M.clonePieces(from);for(const k of list)p[k]={gear:to[k].gear,choice:'',melds:[...(to[k].melds||[])].map(Number)};return p};
let presetChecked=0,pairs=0,groups=0,keeps=0,partials=0,more=0,rows=0;
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const presets=core.presetsFor(duty)[job]||[];
 const meal=M.mealFor(duty,job,''),c=M.ctx(duty,job,meal);
 const sets=presets.map((p,i)=>core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p));
 if(!sets.length)continue;
 // 7 and 1.
 assert.equal(M.upgradePlan(c,sets[0],sets[0],meal).same,true,duty+' '+job+': same set');
 if(c.slots.includes('左戒')&&!M.samePiece(sets[0].左戒,sets[0].右戒)){
  const crossed={...sets[0],左戒:sets[0].右戒,右戒:sets[0].左戒};
  assert.equal(M.upgradePlan(c,sets[0],crossed,meal).same,true,duty+' '+job+': rings swapped are the same');
 }
 // C-2 (first-visit walk): a built-in set as the target is never told it can do better. 可再提高 is empty, and every
 // piece of it is known as a 推薦配裝 piece, so the picker shows where the site's single-hit ranking differs.
 for(const [i,set] of sets.entries()){
  assert.deepEqual([...M.moreGains(c,set,meal)],[],duty+' '+job+' set '+i+': no 可再提高 for a built-in set');
  for(const k of c.slots)assert.ok(M.presetPiece(c,k,set[k].gear.id),duty+' '+job+' set '+i+' '+k+': a 推薦配裝 piece');
  presetChecked++;
 }
 let here=0;
 for(let a=0;a<sets.length;a++)for(let b=0;b<sets.length;b++){
  if(a===b||here>=4)continue;
  const from=sets[a],to=sets[b],where=duty+' '+job+' #'+a+'→#'+b,u=M.upgradePlan(c,from,to,meal);
  if(u.same)continue;
  pairs++;here++;
  assert.ok(u.ready,where+': both sets are complete');
  const g=u.group?.rows.map(r=>r.k)||[],all=[...g,...u.rows.map(r=>r.k)];
  assert.equal(new Set(all).size,u.diff,where+': every differing slot once');
  const m=p=>M.metrics(c,M.wearable(c,p),meal);
  const cur=m(from);
  if(u.group){
   groups++;if(u.group.keep)keeps++;
   assert.equal(u.group.keep,u.fin.gcd===u.cur.gcd,where+': keep = already at the target GCD');
   for(const k of g){
    if(all.length>1)assert.notEqual(m(swapAll(from,to,all.filter(x=>x!==k))).gcd,u.fin.gcd,where+' '+k+': needed in the group');
    if(u.group.keep)assert.notEqual(m(swapAll(from,to,[k])).gcd,cur.gcd,where+' '+k+': its single change moves the GCD');
   }
   if(g.length>2){partials++;assert.ok(u.group.partial&&u.group.partial[0]<=u.group.partial[1],where+': range for two of them');}
   else assert.equal(u.group.partial,null,where+': no range for 2 or fewer');
  }
  for(const r of u.rows){
   rows++;
   if(u.fin.gcd!==u.cur.gcd&&all.length>1)assert.equal(m(swapAll(from,to,all.filter(x=>x!==r.k))).gcd,u.fin.gcd,where+' '+r.k+': not needed for the GCD');
   assert.ok(r.get&&typeof r.get.how==='string',where+' '+r.k+': where to get it');
   assert.equal(r.gcd,m(swapAll(from,to,[r.k])).gcd,where+' '+r.k+': its own GCD');
  }
  const more3=M.moreGains(c,to,meal);
  assert.ok(more3.length<=3,where+': at most 3 to add');
  for(const x of more3){more++;assert.ok(x.gain>0&&Math.abs(x.gcd-u.fin.gcd)<1e-9,where+': '+x.k+' adds damage at the same GCD');}
 }
 // 6 with a target that is not all BiS: one slot holds an easier piece; 可再提高 offers a piece back for it.
 if(duty==='cruiser'||duty==='fru'){
  const k=c.slots.find(k=>M.alternatives(duty,job,meal,sets[0],k).length);
  if(k){
   const alt=M.alternatives(duty,job,meal,sets[0],k)[0],to={...M.clonePieces(sets[0]),[k]:{gear:alt.g,choice:'',melds:alt.melds}};
   const more3=M.moreGains(c,to,meal),t=M.metrics(c,to,meal);
   assert.ok(more3.length<=3,duty+' '+job+' '+k+': at most 3 to add');
   for(const x of more3){more++;assert.ok(x.gain>0&&Math.abs(x.gcd-t.gcd)<1e-9&&x.get?.how!==undefined,duty+' '+job+': '+x.k+' adds damage at the same GCD');}
  }
 }
}
assert.match(M.hitText(0.456),/^單擊傷害 \+0\.46%$/);
assert.match(M.hitText(-1.2),/^單擊傷害 −1\.20%$/);
assert.ok(presetChecked>=100,'built-in sets checked: '+presetChecked);
assert.ok(pairs>=100&&groups>0&&keeps>0&&more>0,'cases: '+JSON.stringify({pairs,groups,keeps,more}));
console.log('bis-upgrade-plan: ok ('+pairs+' set pairs, '+groups+' GCD groups ('+keeps+' keep the GCD, '+partials+' with a range), '+rows+' single rows, '+more+' 可再提高)');
