// node tools/bis-calc/run.mjs [duty ...] [--jobs PLD,GNB] [--beam 800] [--per 60] [--out DIR]
// （給 --jobs 時只重算這些職業；舊檔是同一版引擎的話，其他職業保留）
// 三種配裝的規則在 engine.mjs VERSIONS；寫出來的檔案用 rules.mjs 檢查。舊檔（不分引擎）的配裝照新規則還能用的，當候選一起比。
// 斷點續跑：每算完一個職業就存到 <out>/.partial/<duty>.json；中斷後下同一個指令，已算完的職業直接沿用。
// 引擎、程式、頁面資料或搜尋參數有變，舊斷點就不用（會印一行說明）。整個副本寫完後刪掉斷點。
// Writes tools/bis-calc/out/<duty>.json: per job, per common GCD tier, the graduation / progression / balanced sets
// (engine.mjs) as site build records with tv, the TC patch of the data (dutyConfig.tc.patch).
// Common tiers of a duty x job: the job's slowest GCD, the GCD every built-in set of the site reaches under the site's
// model (and the GCD its name states, when that differs), and for tanks the tiers The Balance listed during global 7.3.
import {writeFileSync,mkdirSync,existsSync,readFileSync,renameSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {lanes,STOPPED_EXIT} from './lanes.mjs';
import {balancedFloor,loadSite,search,polish,take,toBuild,pageMeal,acquire,setWeeks,isRelic,isField,rowFromBuild,candidates,VERSIONS,ENGINE_VERSION,KEYS} from './engine.mjs';

// The Balance, global 7.3 (2025-08-05 to 2025-12-15), Wayback snapshots: see the shared notes
// bis-calc-validation-20261219/04-坦克GCD依據-7.3時期.md for every URL.
const TIER_HINTS={
 PLD:{tiers:['2.50'],source:'The Balance PLD（7.3 時期）：2.50 通常最理想；多數 GCD 是魔法，不吃技速'},
 GNB:{tiers:['2.50','2.45','2.40'],source:'The Balance GNB（7.3 時期）：列 2.50／2.45／2.40；全程輸出 2.50 略高（差不到 1%）'},
 WAR:{tiers:['2.50','2.45'],source:'The Balance WAR（7.3 時期）：2.50 和 2.45 兩套'},
 DRK:{tiers:['2.50','2.46'],source:'The Balance DRK（7.3 時期）：2.50 和 2.46，模擬結果很接近'},
};
// Cost weights tried for the cheapest set within maxLoss (rank = log score - lambda * summed cost).
const LAMBDAS=[.00025,.0005,.001,.002,.004];

// How wide the search is, [beam, options per speed] as engine.mjs search takes them, by the duty's sync cap. Under a low
// cap very many old pieces give nearly the same stats, and at a tier with few speeds a narrow search stops short (TEA PLD
// 2.50 畢業: 9.9749 at 120/24, 9.9846 from 800/60 on; UwU NIN 2.12: 9.2185 and 9.2227).
const WIDTHS={low:[[60,800],[16,60]],high:[[60,120],[16,24]]},LOW_CAP=475;

const args=process.argv.slice(2);
const opt=(name,def)=>{const i=args.indexOf('--'+name);return i<0?def:args.splice(i,2)[1]};
const jobsArg=opt('jobs',''),beamArg=+opt('beam',0),perArg=+opt('per',0),outArg=opt('out','');
const outDir=outArg?pathToFileURL(resolve(outArg)+'/'):new URL('./out/',import.meta.url);
const {core,data}=loadSite();
const duties=args.length?args:Object.keys(core.duties);
const tv=core.tcInfo.patch;
const log=s=>process.stderr.write(s+'\n');
// 斷點的身分：程式、頁面資料、搜尋參數任何一個變了，舊斷點就不能混進來
const stamp=createHash('sha1').update(JSON.stringify({engine:ENGINE_VERSION,tv,widths:WIDTHS,beamArg,perArg,lambdas:LAMBDAS}));
for(const f of ['./engine.mjs','./run.mjs','../../bis-core.js','../../bis-check.html'])stamp.update(readFileSync(new URL(f,import.meta.url)));
const STAMP=stamp.digest('hex');
// Overnight second lane (lanes.mjs): only when <out>/.lanes/ exists.
const L=lanes({outDir,stamp:STAMP,log});
const writeAtomic=(url,text)=>{const tmp=new URL(url.href+'.tmp');writeFileSync(tmp,text);renameSync(tmp,url)};

function presetTiers(ctx,duty,job,meal){
 const sets=ctx.getPresets()[job]||[],out=[];
 sets.forEach((set,i)=>{
  const tot=Object.fromEntries(KEYS.map(k=>[k,0]));let ok=true;
  for(const k of ctx.slots){
   const entry=set.slots?.[k];if(!entry)continue;
   const piece=ctx.presetPiece(k,entry);if(!piece){ok=false;break}
   for(const key of KEYS)tot[key]+=piece.values?.[key]||0;
  }
  if(!ok)return;
  const m=ctx.setMetrics(tot,{meal}),gcd=m.gcd.toFixed(2),named=/(\d\.\d\d)/.exec(set.name||'')?.[1]||null;
  out.push({gcd,named,name:set.name,key:set.key||null,score:m.score});
 });
 return out;
}

for(const duty of duties){
 if(L&&!await L.claim(duty))continue;
 const cap=core.duties[duty][2],wide=WIDTHS[cap&&cap<=LOW_CAP?'low':'high'],beam=beamArg||wide[0],per=perArg||wide[1];
 const jobs=(jobsArg?jobsArg.split(','):Object.keys(core.profiles)).filter(j=>core.supportedJob(j));
 const result={tv,engine:ENGINE_VERSION,model:'bis-core 單擊期望指數（teaHitIndex），含頁面預設食物（各職業的 meal）；同步與魔晶石照 bis-core assess；三種都不用獨立地圖和深層迷宮的裝備。畢業＝最強；平衡＝畢業 0.5% 內零式最少、再選最好拿的，不用絕本武器；開荒＝不用零式和絕本武器，最佳的 0.5% 內選神典石週數最少的一套',
  search:{beam,per,lambdas:LAMBDAS,starts:['default','crit']},duty,dutyName:core.duties[duty][0],syncItemLevel:core.duties[duty][2],
  versions:Object.fromEntries(Object.entries(VERSIONS).map(([k,v])=>[k,v.label])),jobs:{}};
 // --jobs 只重算指定職業：其他職業保留舊檔的結果，順序照原本
 mkdirSync(new URL('.partial/',outDir),{recursive:true});
 const file=new URL(duty+'.json',outDir),partial=new URL('.partial/'+duty+'.json',outDir);
 // （舊檔是別版引擎算的就不保留，免得同一個檔混了兩種算法）
 const old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
 if(jobsArg&&old){if(old.engine===ENGINE_VERSION)result.jobs=old.jobs;else log(`out/${duty}.json is engine ${old.engine}: only the jobs given are written`)}
 let done={};
 if(existsSync(partial)){
  try{const p=JSON.parse(readFileSync(partial,'utf8'));
   if(p.stamp===STAMP){done=p.jobs;log(`${duty}: resuming, ${Object.keys(done).length} jobs already done (${Object.keys(done).join(',')})`)}
   else log(`${duty}: checkpoint is from other code, data or search settings: starting over`)}
  catch(e){log(`${duty}: checkpoint unreadable (${e.message}): starting over`)}
 }
 for(const job of jobs){
  if(done[job]){result.jobs[job]=done[job];continue}
  const stop=L?.stopDue();
  if(stop){log(`lane ${L.lane}: ${duty}: ${stop}: no new job; ${Object.keys(done).length} jobs are in .partial`);L.release(duty);process.exit(STOPPED_EXIT)}
  const t0=Date.now();
  const meal=pageMeal(core.context({duty,job,meal:null}));
  const ctx=core.context({duty,job,meal});
  const name=v=>`${core.duties[duty][0]}・${core.profiles[job].name}・${v.gcd}・${VERSIONS[v.version].label}`;
  // A packed set, with its savage count, how each piece is had and the weeks of tomestones it needs (for the page).
  const pack=(row,label)=>{
   const pieces=row.pieces.map(({slot,id,melds,relic})=>({slot,id,melds:melds||[],relic:relic??null}));
   return {score:+row.score.toFixed(6),savage:row.savage,cost:row.cost,totals:row.totals,build:toBuild({ctx,duty,job,tv,name:label,row}),
    acquire:pieces.map(p=>({slot:p.slot,...acquire(core,ctx,gearOf(p.id))})),weeks:setWeeks(core,ctx,pieces)};
  };
  const gearOf=id=>ctx.catalog.find(x=>x.id===id),wearsRelic=row=>row.pieces.some(p=>isRelic(ctx,gearOf(p.id)));
  const oldTier=gcd=>old?.tv===tv?old.jobs?.[job]?.tiers?.find(t=>t.gcd===gcd&&!t.unreachable):null;
  const noField=!candidates(core,ctx,duty,{field:true}).some(g=>isField(ctx,g));
  // The three sets of one GCD tier (engine.mjs VERSIONS) as rows, or null when no set reaches it. relic:false: the same
  // rules with no relic weapon at all (沒有光武的話); its sets are candidates of the other. Every pool is searched from both
  // starts; the sets of the old file still allowed are candidates too; the ones taken are improved one slot at a time.
  const tierRows=(gcd,seeds,relic,more=[])=>{
   const R=v=>({...VERSIONS[v],relic});
   const S=(version,o={})=>search({core,data,duty,job,version:typeof version==='string'?R(version):version,beam,per,tier:gcd,meal,...o}).rows;
   const both=(version,o={})=>[...S(version,o),...S(version,{...o,start:'crit'})];
   const asBuild=x=>({p:x.pieces.map(p=>[ctx.slots.indexOf(p.slot),p.id,p.melds,p.relic??null])});
   const read=(version,builds,cost='level')=>builds.map(build=>rowFromBuild({core,ctx,duty,version:R(version),build,gcd,meal,cost})).filter(Boolean);
   const strongest=(pool,rows,cost)=>polish({core,data,ctx,duty,job,version:'graduation',pool:R(pool),row:take('graduation',rows),meal,cost});
   seeds=[...seeds,...more.map(asBuild)];
   const near=version=>1-VERSIONS[version].maxLoss;
   // 開荒.
   const P=[...both('progression',{cost:'weeks'}),...read('progression',seeds,'weeks')];
   if(!P.length)return null;
   const pTop=strongest('progression',P,'weeks');P.push(pTop);
   const pFloor=pTop.score*near('progression');
   // (A relic weapon counts 1; sets without one, which may count 0, are among the seeds. At the least already: one search,
   // for a stronger set at that count.)
   const soon=take('progression',P,pFloor);
   P.push(...(soon.cost>(wearsRelic(soon)?1:0)+1e-9?LAMBDAS:[.001]).flatMap(lambda=>S('progression',{cost:'weeks',lambda})));
   const prog=polish({core,data,ctx,duty,job,version:'progression',pool:R('progression'),row:take('progression',P,pFloor),floor:pFloor,meal,cost:'weeks'});
   // 畢業, and the strongest without an ultimate weapon: the same one when 畢業 wears none.
   const G=[...both('graduation'),...read('graduation',[...seeds,...P.map(asBuild)])];let grad=strongest('graduation',G);
   const U=read('balanced',[...seeds,...P.map(asBuild),...G.map(asBuild),asBuild(grad)]);
   if(!read('balanced',[asBuild(grad)]).length)U.push(...both('balanced'));
   const uTop=strongest('balanced',U);U.push(uTop);
   if(uTop.score>grad.score+1e-9)grad=strongest('graduation',read('graduation',[asBuild(uTop)]));
   // 平衡: no weaker than 開荒; the fewest savage pieces within reach, then the easiest set with no more of them.
   const floor=balancedFloor(grad.score,uTop.score,prog.score),B=[...U];
   const fewest=()=>take('balanced',B,floor).savage;
   // Down three counts at a time, on only while the lowest of them was within reach.
   for(let max=fewest()-1;max>=0;){const min=Math.max(0,max-2);B.push(...both('balanced',{maxSavage:max,minSavage:min}));if(fewest()>min||!min)break;max=min-1}
   const k=fewest();
   B.push(...LAMBDAS.flatMap(lambda=>k?S('balanced',{lambda,maxSavage:k,minSavage:k}):S({...R('balanced'),savage:false},{lambda})));
   const bal=polish({core,data,ctx,duty,job,version:'balanced',pool:R('balanced'),row:take('balanced',B,floor),floor,meal});
   // The last searches can come on a set stronger than 畢業: the tier is chosen again with it among the candidates
   // (UwU MNK 1.94 without a relic: 8.3825 beside a 平衡 of 8.3833, 2026-12-28).
   const late=take('graduation',[...B,bal]);
   if(late.score>grad.score+1e-9)return tierRows(gcd,seeds,relic,[late]);
   return {graduation:grad,progression:prog,balanced:bal,best:pTop.score,noUltimate:uTop.score};
  };
  const tierSets=gcd=>{
   const olds=oldTier(gcd)?['graduation','progression','balanced'].map(v=>oldTier(gcd)[v]).filter(Boolean):[];
   const alone=tierRows(gcd,olds.map(x=>x.noRelic?.build).filter(Boolean),false);
   const R=tierRows(gcd,olds.map(x=>x.build).filter(Boolean),true,alone?['graduation','balanced','progression'].map(v=>alone[v]):[]);if(!R)return null;
   const vs=['graduation','progression','balanced'],out={};
   for(const v of vs){
    out[v]=pack(R[v],name({gcd,version:v}));
    if(!wearsRelic(R[v]))continue;
    const a=alone?.[v];out[v].noRelic=a?{gcd,sameGcd:true,lossPct:+(100*(1-a.score/R[v].score)).toFixed(4),...pack(a,name({gcd,version:v})+'・沒有光武')}:{none:true};
   }
   for(const v of ['progression','balanced'])out[v].lossPct=+(100*(1-out[v].score/out.graduation.score)).toFixed(4);
   // What each is measured against: the strongest 開荒 set, the strongest without an ultimate weapon.
   for(const [p,b,r] of [[out.progression,out.balanced,R],[out.progression.noRelic,out.balanced.noRelic,alone]]){
    if(r&&p?.build)p.best=Math.max(+r.best.toFixed(6),p.score);
    if(r&&b?.build)b.noUltimate=Math.max(+r.noUltimate.toFixed(6),b.score);
   }
   // How strong a set with field-zone or deep dungeon gear would be, where that is stronger: none is worn, the gap is told.
   if(!noField)for(const [v,top] of [['graduation',R.graduation.score],['progression',R.best]]){
    const w=Math.max(0,...search({core,data,duty,job,version:{...VERSIONS[v],field:true},beam,per,tier:gcd,meal}).rows.map(x=>x.score));if(w>top+1e-6)out[v].withField=+w.toFixed(6);
   }
   return out;
  };
  const presets=presetTiers(ctx,duty,job,meal);
  const gcd0=ctx.setMetrics(Object.fromEntries(KEYS.map(k=>[k,0])),{meal}).gcd.toFixed(2);
  const tiers=new Map();
  const add=(g,why)=>{if(!g||+g>+gcd0)return;if(!tiers.has(g))tiers.set(g,[]);if(!tiers.get(g).includes(why))tiers.get(g).push(why)};
  add(gcd0,'最慢檔位');
  for(const p of presets){add(p.gcd,'本站預設配裝');if(p.named&&p.named!==p.gcd)add(p.named,'預設配裝名稱標示');}
  for(const g of TIER_HINTS[job]?.tiers||[])add(g,'The Balance 7.3');
  const rows=[];
  for(const [gcd,why] of [...tiers].sort((a,b)=>b[0]-a[0])){
   const sets=tierSets(gcd);
   rows.push(sets?{gcd,why,...sets}:{gcd,why,unreachable:true});
  }
  result.jobs[job]={name:core.profiles[job].name,meal:meal&&{id:meal.id,name:meal.name},slowestGcd:gcd0,hints:TIER_HINTS[job]?.source||null,
   presets:presets.map(p=>({key:p.key,name:p.name,gcd:p.gcd,named:p.named,score:+p.score.toFixed(6)})),tiers:rows};
  done[job]=result.jobs[job];
  writeAtomic(partial,JSON.stringify({stamp:STAMP,duty,jobs:done}));
  log(`${duty} ${job}: ${rows.length} tiers, ${((Date.now()-t0)/1000).toFixed(0)}s`);
 }
 writeAtomic(file,JSON.stringify(result,null,1)+'\n');
 rmSync(partial,{force:true});
 L?.finish(duty);
 log(`wrote ${outArg?file.pathname:'out/'+duty+'.json'}`);
}
