// Before/after comparison for changes to the GCD route search in bis-core.js (routeSearch, routeSlotOptions,
// routeMeldStates, routeTidy): runs an older bis-core.js (git ref, default the parent of the change) and the working
// copy on the same inputs and lists every difference. Not part of check.py: a full run takes tens of minutes.
//   node tools/bis-route-diff.mjs [ref] [--part=meld,bundle,near] [--shard=i/n] [--duty=cruiser]
// What it compares, for every duty x job:
//   meld   routeMeldStates for the 8 highest meldable items per slot and every item of the sets, empty and with each reference set's materia:
//          the set of synced results, the fewest changes for each, and the materia picked for each.
//   bundle routeBundle (main + easier route, the 配裝健檢 page) from each reference set and an all-crafted set, at the
//          set's own GCD, one and three tiers faster, and two tiers slower.
//   near   nearBis (配裝比較 下一步), today and with tomestones, from the other reference sets and the all-crafted set
//          toward the best one.
// A result that differs is printed with both sides' scores; "better" means the new one scores higher at the same
// target and is checked against the route rules (GCD in range, only allowed sources and slots).
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';

const root=new URL('../',import.meta.url);
const args=process.argv.slice(2),opt=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1];
const ref=args.find(a=>!a.startsWith('--'))||process.env.ROUTE_DIFF_REF||'299d455';
const parts=new Set((opt('part')||'meld,bundle,near').split(','));
const [shard,shards]=(opt('shard')||'0/1').split('/').map(Number);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const git=p=>execFileSync('git',['show',ref+':'+p],{cwd:root,encoding:'utf8',maxBuffer:1<<27});
function load(coreSrc,compareSrc){
 const P=id=>JSON.parse(raw[id]);
 const sb={TextEncoder,TextDecoder,btoa,atob,Intl,URL,performance};sb.window=sb;
 runInNewContext(coreSrc,sb);runInNewContext(compareSrc,sb);
 const data={catalog:P('catalog'),dutyConfig:P('dutyConfig'),meldData:P('meldData'),stones:P('stones'),teaPresets:P('teaPresets'),extraDutyPresets:P('extraDutyPresets'),marketAlternatives:P('rnMarketAlternatives'),recipeResults:P('rnRecipeResults'),foods:P('rnFoods')};
 const core=sb.BisCore.create(data);return {core,M:sb.BisCompareModel.create(core,data),meldData:data.meldData};
}
// Both sides run the working copy's bis-compare.js: only bis-core.js differs.
const compareSrc=readFileSync(new URL('bis-compare.js',root),'utf8');
const A=load(git('bis-core.js'),compareSrc);
const B=load(readFileSync(new URL('bis-core.js',root),'utf8'),compareSrc);
const duties=opt('duty')?opt('duty').split(','):Object.keys(B.core.duties),jobs=Object.keys(B.core.profiles);
const cases=[];for(const duty of duties)for(const job of jobs)cases.push([duty,job]);
const mine=cases.filter((_,i)=>i%shards===shard);

const ids=p=>p&&Object.fromEntries(Object.entries(p).map(([k,r])=>[k,r?.gear?r.gear.id+':'+(r.melds||[]).map(Number).join(','):null]));
const sum=r=>!r?null:r.error?{error:r.error}:{reached:!!r.reached,gcd:r.metrics?.gcd,score:r.metrics?.score,maxLevel:r.maxLevel,pieces:ids(r.pieces),steps:(r.steps||[]).map(s=>s.key+'|'+s.k+'|'+(s.optional?'o':'')),closest:r.closest?sum(r.closest):null};
const nearSum=r=>!r?null:{state:r.state,after:r.after,gcd:r.gcd,near:r.near,steps:(r.steps||[]).map(s=>s.k+'|'+(s.gear?.id??'')+'|'+(s.melds||[]).map(Number).join(',')),left:r.left?.length};
const J=x=>JSON.stringify(x);
const out={meld:{runs:0,diff:[]},bundle:{runs:0,diff:[]},near:{runs:0,diff:[]}};
const t0=Date.now();const ms={A:0,B:0};
const timed=(side,f)=>{const t=performance.now();const r=f();ms[side]+=performance.now()-t;return r};

function sets(X,duty,job){
 const c0=X.core;
 const refs=(c0.presetsFor(duty)[job]||[]).map((p,i)=>c0.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(Boolean);
 const c=c0.context({duty,job,reference:{kind:'author'}});
 const p={};
 for(const k of c.slots){const kind=c0.gearKind(k);const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(job)&&c0.tcAllowed(g)&&c0.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];if(!g)return {refs,crafted:null};p[k]={gear:g,choice:'',melds:[]};}
 return {refs,crafted:c.fillMelds(p,{target:null}).pieces};
}
for(const [duty,job] of mine){
 let SA,SB;
 try{SA=sets(A,duty,job);SB=sets(B,duty,job);}catch(e){console.log('skip',duty,job,e.message);continue;}
 if(J(SA.refs.map(ids))!==J(SB.refs.map(ids))||J(ids(SA.crafted))!==J(ids(SB.crafted))){out.bundle.diff.push({duty,job,what:'start sets differ'});continue;}
 if(parts.has('meld')){
  const cA=A.core.context({duty,job,reference:{kind:'author'}}),cB=B.core.context({duty,job,reference:{kind:'author'}});
  const prevs=[[]];for(const s of [...SB.refs,SB.crafted].filter(Boolean))for(const r of Object.values(s))if(r?.melds?.some(Boolean))prevs.push({id:r.gear.id,melds:r.melds.map(Number)});
  // Per slot the 8 highest meldable items (what the search offers outside synced duties) and every item of the sets.
  const gA=new Map(cA.catalog.map(g=>[g.id,g])),meldable=cB.catalog.filter(g=>B.meldData[g.id]?.[0]&&g.il<=cB.dutyCap()&&!g.custom);
  const pick=new Set(prevs.filter(p=>p.id).map(p=>p.id));for(const s of [...SB.refs,SB.crafted].filter(Boolean))for(const r of Object.values(s))if(r?.gear)pick.add(r.gear.id);
  const bySlot=new Map();for(const g of meldable){if(!bySlot.has(g.slot))bySlot.set(g.slot,[]);bySlot.get(g.slot).push(g);}
  for(const l of bySlot.values())for(const g of l.sort((x,y)=>y.il-x.il||x.id-y.id).slice(0,8))pick.add(g.id);
  const list=meldable.filter(g=>pick.has(g.id));
  for(const g of list){
   for(const pv of prevs){
    if(pv.id&&pv.id!==g.id)continue;const prev=pv.melds||[];
    const a=timed('A',()=>cA.routeMeldStates(gA.get(g.id),prev)),b=timed('B',()=>cB.routeMeldStates(g,prev));out.meld.runs++;
    // Stats compared by value (key order follows the materia, so it moves when the materia does).
    const key=s=>J(s.stats&&Object.entries(s.stats).filter(([,v])=>v).sort());
    const mA=new Map(a.map(s=>[key(s),s])),mB=new Map(b.map(s=>[key(s),s]));
    const miss=[...mA.keys()].filter(k=>!mB.has(k)),extra=[...mB.keys()].filter(k=>!mA.has(k));
    const ch=[...mA].filter(([k,s])=>mB.has(k)&&mB.get(k).changes!==s.changes).length;
    // Same stats and changes, other materia: count the new list's stones against the old one's.
    const nst=x=>x.melds.filter(Number).length,same=[...mA].filter(([k,s])=>mB.has(k)&&mB.get(k).changes===s.changes&&J(mB.get(k).melds.map(Number))!==J(s.melds.map(Number)));
    const md=same.length,fewer=same.filter(([k,s])=>nst(mB.get(k))<nst(s)).length,more=same.filter(([k,s])=>nst(mB.get(k))>nst(s)).length;
    const order=!miss.length&&!extra.length&&J([...mA.keys()])!==J([...mB.keys()]);
    if(miss.length||extra.length||ch||md||order)out.meld.diff.push({duty,job,id:g.id,prev:prev.join(','),results:[a.length,b.length],missing:miss.length,extra:extra.length,changes:ch,melds:md,fewerStones:fewer,moreStones:more,order});
   }
  }
 }
 const meal=B.M.mealFor(duty,job,'');
 const all=[...SB.refs.map((p,i)=>['ref'+i,p,SA.refs[i]]),...(SB.crafted?[['crafted',SB.crafted,SA.crafted]]:[])];
 if(parts.has('bundle'))for(const [name,pB,pA] of all){
  const cB0=B.core.context({duty,job,reference:{kind:'author'}});
  const own=cB0.setMetrics(cB0.gearTotals(pB).after,{job,meal:null}).gcd;
  for(const d of [0,-.01,-.03,.02]){
   const target=(own+d).toFixed(2);
   const a=timed('A',()=>A.core.context({duty,job,reference:{kind:'author'},target,pieces:pA}).routeBundle());
   const b=timed('B',()=>B.core.context({duty,job,reference:{kind:'author'},target,pieces:pB}).routeBundle());
   out.bundle.runs++;
   for(const part of ['main','harder']){
    const x=sum(a[part]),y=sum(b[part]);
    if(J(x)!==J(y))out.bundle.diff.push({duty,job,set:name,target,part,score:[x?.score,y?.score],gcd:[x?.gcd,y?.gcd],reached:[x?.reached,y?.reached],a:x,b:y});
   }
  }
 }
 if(parts.has('near')&&all.length>1){
  const sc=p=>{const c=B.M.ctx(duty,job,meal);return c.setMetrics(c.gearTotals(p).after,{meal}).score};
  const order=all.map((x,i)=>[i,sc(x[1])]).sort((x,y)=>y[1]-x[1]);const tgtI=order[0][0];
  for(const [i] of order.slice(1))for(const mode of ['today','weeks']){
   const [name,pB,pA]=all[i];
   const a=timed('A',()=>A.M.nearBis(duty,job,meal,pA,all[tgtI][2],{mode})),b=timed('B',()=>B.M.nearBis(duty,job,meal,pB,all[tgtI][1],{mode}));
   out.near.runs++;
   const x=nearSum(a),y=nearSum(b);
   if(J(x)!==J(y))out.near.diff.push({duty,job,set:name,mode,after:[x?.after,y?.after],a:x,b:y});
  }
 }
 process.stderr.write(duty+' '+job+' '+Math.round((Date.now()-t0)/1000)+'s\n');
}
const msum=k=>out.meld.diff.reduce((x,d)=>x+(d[k]||0),0);
console.log(JSON.stringify({ref,shard,shards,parts:[...parts],ms:{old:Math.round(ms.A),new:Math.round(ms.B)},meld:{runs:out.meld.runs,diffs:out.meld.diff.length,missing:msum('missing'),extra:msum('extra'),changes:msum('changes'),melds:msum('melds'),fewerStones:msum('fewerStones'),moreStones:msum('moreStones')},bundle:{runs:out.bundle.runs,diffs:out.bundle.diff.length},near:{runs:out.near.runs,diffs:out.near.diff.length}}));
for(const k of ['meld','bundle','near'])for(const d of out[k].diff)console.log(k,JSON.stringify(d));
