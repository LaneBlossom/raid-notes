// 本站建議配裝 as packed (bis-own/<duty>.<hash>.json) is what bis-calc worked out (tools/bis-calc/out/<duty>.json), set by
// set (第 13 批, 企劃): every 畢業／平衡／開荒 and every 不刷光武 stand-in has the same gear and melds (the build rows), the
// same meal, the same GCD and the same single-hit score — the score as the page itself works it out from the packed set,
// not only the number carried in the file. A stand-in's loss is the out's lossPct, against the same kind of set (not
// against 畢業), as the file says. Nothing is packed that the out does not have.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sb={TextEncoder,TextDecoder,btoa,atob,Intl,URL,location:{search:''},localStorage:{getItem:()=>null}};sb.window=sb;
for(const f of ['bis-core.js','bis-compare.js','bis-own.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sb,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sb.BisCore.create(data),M=sb.BisCompareModel.create(core,data),own=sb.RNBisOwn;

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pct=(a,b)=>+((a/b-1)*100).toFixed(2);
const bad=[];let sets=0,alts=0,scored=0;
for(const [d,f] of Object.entries(own.has)){
 const pack=JSON.parse(readFileSync(new URL('bis-own/'+f,root),'utf8')),out=JSON.parse(readFileSync(new URL('tools/bis-calc/out/'+d+'.json',root),'utf8'));
 assert.equal(pack.sync,out.syncItemLevel,d+': sync');
 for(const [j,o] of Object.entries(pack.jobs)){
  const oj=out.jobs[j];if(!oj){bad.push(d+' '+j+': not in the out');continue}
  // The meal: the job's own, else the duty's (bis-own-pack), as {id}.
  const om=oj.meal!==undefined?oj.meal:out.meal,omId=om==null?null:typeof om==='object'?om.id:om;
  if(String(o.meal?.id??null)!==String(omId??null))bad.push(d+' '+j+': meal '+o.meal?.id+' is not the out\'s '+omId);
  let meal=null;if(o.meal){const mo=M.mealOptions(d,j);meal=[mo.def,...mo.list].find(x=>x&&String(x.id)===String(o.meal.id))}
  const c=core.context({duty:d,job:j,meal}),mc=M.ctx(d,j,meal);
  const score=(p,gcd,where,want)=>{ // the page's own single hit and GCD for a packed build, against the out's
   const h=c.hydrateBuild({v:1,tv:own.tv,d,j,n:'t',g:'author',c:gcd,p});
   if(!h||!mc.slots.every(k=>h.pieces[k]?.gear)){bad.push(where+': not every slot filled');return}
   const m=M.metrics(mc,M.wearable(mc,h.pieces),meal);scored++;
   if(m.gcd.toFixed(2)!==gcd)bad.push(where+': GCD '+m.gcd.toFixed(2)+' on the page, '+gcd+' in the out');
   if(Math.abs(m.score/want-1)>1e-6)bad.push(where+': single hit '+m.score+' on the page, '+want+' in the out');
  };
  const outTiers=(oj.tiers||[]).filter(t=>t.graduation);
  if(o.tiers.length!==outTiers.length)bad.push(d+' '+j+': '+o.tiers.length+' tiers packed, '+outTiers.length+' in the out');
  for(const t of o.tiers){
   const ot=outTiers.find(x=>x.gcd===t.gcd);if(!ot){bad.push(d+' '+j+' '+t.gcd+': not in the out');continue}
   const G=ot.graduation,P=ot.progression,B=ot.balanced,w=d+' '+j+' '+t.gcd;
   // 畢業 (the strongest of the three, rules.mjs: the out's graduation).
   if(!same(t.g,G.build.p))bad.push(w+' 畢業: gear or melds differ');
   if(t.gs!==G.score)bad.push(w+' 畢業: score '+t.gs+' is not '+G.score);
   score(t.g,t.gcd,w+' 畢業',G.score);sets++;
   // 開荒: 'g' when it is 畢業's set, else its own build; none only where the out has none.
   if(!P){if(t.p)bad.push(w+' 開荒: packed, not in the out')}
   else if(t.p==='g'){if(!same(P.build.p,G.build.p))bad.push(w+' 開荒: packed as 畢業\'s set, the out\'s differs')}
   else if(!same(t.p,P.build.p))bad.push(w+' 開荒: gear or melds differ'+(t.p?'':' (not packed)'));
   else{if(t.ps!==pct(P.score,G.score))bad.push(w+' 開荒: '+t.ps+'% is not '+pct(P.score,G.score)+'%');score(t.p,t.gcd,w+' 開荒',P.score);sets++}
   // 平衡: null when it is 畢業's set.
   if(!B){if(t.b)bad.push(w+' 平衡: packed, not in the out')}
   else if(same(B.build.p,G.build.p)){if(t.b)bad.push(w+' 平衡: packed apart, the out\'s is 畢業\'s')}
   else if(!same(t.b,B.build.p))bad.push(w+' 平衡: gear or melds differ');
   else{if(t.bs!==pct(B.score,G.score))bad.push(w+' 平衡: '+t.bs+'% is not '+pct(B.score,G.score)+'%');score(t.b,t.gcd,w+' 平衡',B.score);sets++}
   // 不刷光武: the out's noRelic of the set shown, or nothing when the out has none ({none: true}).
   for(const [k,x,name] of [['gn',G,'畢業'],['bn',B&&!same(B.build.p,G.build.p)?B:null,'平衡'],['pn',P&&t.p&&t.p!=='g'?P:null,'開荒']]){
    if(k==='pn'&&t.p==='g')continue; // below
    const n=t[k],nr=x?.noRelic,has=Array.isArray(nr?.build?.p);
    if(!has){if(n)bad.push(w+' '+name+'不刷光武: packed, the out has none');continue}
    if(!n){bad.push(w+' '+name+'不刷光武: the out has one, not packed');continue}
    if(!same(n.p,nr.build.p))bad.push(w+' '+name+'不刷光武: gear or melds differ');
    if(n.c!==nr.gcd)bad.push(w+' '+name+'不刷光武: GCD '+n.c+' is not '+nr.gcd);
    if(n.l!==+(+nr.lossPct||0).toFixed(2))bad.push(w+' '+name+'不刷光武: loss '+n.l+' is not '+nr.lossPct);
    if(n.g!==pct(nr.score,G.score))bad.push(w+' '+name+'不刷光武: '+n.g+'% to 畢業 is not '+pct(nr.score,G.score)+'%');
    if((n.w??null)!==(Number.isInteger(nr.weeks?.weeks)?nr.weeks.weeks:null))bad.push(w+' '+name+'不刷光武: '+n.w+' weeks is not '+nr.weeks?.weeks);
    score(n.p,n.c,w+' '+name+'不刷光武',nr.score);alts++;
   }
   // 開荒 the same set as 畢業 keeps its own stand-in only when it differs from 畢業's (bis-own-pack).
   if(t.p==='g'){const pnr=P?.noRelic;
    if(Array.isArray(pnr?.build?.p)&&!same(pnr.build.p,G.noRelic?.build?.p)){
     if(!t.pn||!same(t.pn.p,pnr.build.p))bad.push(w+' 開荒不刷光武: the out\'s own one is not packed');
     else{score(t.pn.p,t.pn.c,w+' 開荒不刷光武',pnr.score);alts++}}
    else if(t.pn)bad.push(w+' 開荒不刷光武: packed, but the out\'s is 畢業\'s');}
  }
 }
}
assert.deepEqual(bad,[],'打包和 out 不一致 '+bad.length+' 處：'+bad.slice(0,15).join('；'));
assert.ok(sets>700&&alts>300,'cases: '+JSON.stringify({sets,alts}));
console.log('bis-own-out: ok ('+sets+' sets and '+alts+' 不刷光武 stand-ins: gear, melds, meal, GCD and the page\'s own single hit equal the out; '+scored+' scored)');
