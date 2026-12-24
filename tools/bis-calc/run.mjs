// node tools/bis-calc/run.mjs [duty ...] [--jobs PLD,GNB] [--beam 120] [--per 24] [--out DIR] [--progression-only]
// （給 --jobs 時只重算這些職業，其他保留舊檔）
// --progression-only：只重算開荒，畢業和平衡沿用舊檔（engine 3 起畢業、平衡的算法沒變）；舊檔沒有的職業整個算。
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
import {loadSite,search,balanced,toBuild,pageMeal,acquire,setWeeks,noRelic,isField,rowFromBuild,GRAD_FIELD_MAX_LOSS,VERSIONS,ENGINE_VERSION,KEYS} from './engine.mjs';

// The Balance, global 7.3 (2025-08-05 to 2025-12-15), Wayback snapshots: see the shared notes
// bis-calc-validation-20261219/04-坦克GCD依據-7.3時期.md for every URL.
const TIER_HINTS={
 PLD:{tiers:['2.50'],source:'The Balance PLD（7.3 時期）：2.50 通常最理想；多數 GCD 是魔法，不吃技速'},
 GNB:{tiers:['2.50','2.45','2.40'],source:'The Balance GNB（7.3 時期）：列 2.50／2.45／2.40；全程輸出 2.50 略高（差不到 1%）'},
 WAR:{tiers:['2.50','2.45'],source:'The Balance WAR（7.3 時期）：2.50 和 2.45 兩套'},
 DRK:{tiers:['2.50','2.46'],source:'The Balance DRK（7.3 時期）：2.50 和 2.46，模擬結果很接近'},
};
// Cost weights tried for the balanced version (rank = log score - lambda * summed route level).
const LAMBDAS=[.0005,.001,.002,.004];

const args=process.argv.slice(2);
const flag=name=>{const i=args.indexOf('--'+name);if(i<0)return false;args.splice(i,1);return true};
const progressionOnly=flag('progression-only');
// --reannotate: keep every set of an older out file, only recompute acquire / weeks / noRelic (for jobs whose sets the
// new engine would find the same way; the others are run with --jobs).
const reannotate=flag('reannotate');
// The engines whose graduation and balanced sets this engine would find the same way (--progression-only reuses them).
const SAME_GRADUATION=[ENGINE_VERSION];
const opt=(name,def)=>{const i=args.indexOf('--'+name);return i<0?def:args.splice(i,2)[1]};
const jobsArg=opt('jobs',''),beam=+opt('beam',120),per=+opt('per',24),outArg=opt('out','');
const outDir=outArg?pathToFileURL(resolve(outArg)+'/'):new URL('./out/',import.meta.url);
const {core,data}=loadSite();
const duties=args.length?args:Object.keys(core.duties);
const tv=core.tcInfo.patch;
const log=s=>process.stderr.write(s+'\n');
// 斷點的身分：程式、頁面資料、搜尋參數任何一個變了，舊斷點就不能混進來
const stamp=createHash('sha1').update(JSON.stringify({engine:ENGINE_VERSION,tv,beam,per,lambdas:LAMBDAS,progressionOnly,reannotate}));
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
 const ctx0=core.context({duty,job:'PLD',meal:null});
 const jobs=(jobsArg?jobsArg.split(','):Object.keys(core.profiles)).filter(j=>core.supportedJob(j));
 const result={tv,engine:ENGINE_VERSION,model:'bis-core 單擊期望指數（teaHitIndex），含頁面預設食物（各職業的 meal）；同步與魔晶石照 bis-core assess；開荒＝不靠零式，在最佳的 0.5% 內選神典石週數最少的一套',
  search:{beam,per,lambdas:LAMBDAS},duty,dutyName:core.duties[duty][0],syncItemLevel:core.duties[duty][2],
  versions:Object.fromEntries(Object.entries(VERSIONS).map(([k,v])=>[k,v.label])),jobs:{}};
 // --jobs 只重算指定職業：其他職業保留舊檔的結果，順序照原本
 mkdirSync(new URL('.partial/',outDir),{recursive:true});
 const file=new URL(duty+'.json',outDir),partial=new URL('.partial/'+duty+'.json',outDir);
 // （舊檔是別版引擎算的就不保留，免得同一個檔混了兩種算法）
 const old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
 if(jobsArg&&old){if(old.engine===ENGINE_VERSION)result.jobs=old.jobs;else log(`out/${duty}.json is engine ${old.engine}: only the jobs given are written`)}
 const reuse=(progressionOnly&&old&&SAME_GRADUATION.includes(old.engine)||reannotate&&old)&&old.tv===tv?old:null;
 if(reannotate&&!reuse)throw new Error(`${duty}: --reannotate needs an out file of TC ${tv}`);
 if(progressionOnly&&!reuse)log(`${duty}: no out file of engine ${SAME_GRADUATION.join('/')} to reuse: every version is searched`);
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
  // A packed set, with how each piece is had and the weeks of tomestones the set needs (for the page).
  const annotate=(packed,version)=>{
   if(!packed)return packed;
   const pieces=packed.build.p.map(([i,id,melds,relic])=>({slot:ctx.slots[i],id,melds,relic}));
   packed.acquire=pieces.map(p=>({slot:p.slot,...acquire(core,ctx,ctx.catalog.find(x=>x.id===p.id))}));
   packed.weeks=setWeeks(core,ctx,pieces);
   // 沒有光武的話: the set with a non-relic weapon instead (engine noRelic), as a build the page can apply.
   const alt=noRelic({core,data,ctx,duty,version,pieces,gcd:packed.build.c,meal});
   if(alt)packed.noRelic={score:+alt.score.toFixed(6),gcd:alt.gcd,sameGcd:alt.sameGcd,lossPct:+alt.lossPct.toFixed(4),swapped:alt.swapped,fix:alt.fix,
    build:toBuild({ctx,duty,job,tv,name:name({gcd:alt.gcd,version})+'・沒有光武',row:{gcd:alt.gcd,pieces:alt.pieces}}),
    acquire:alt.pieces.map(p=>({slot:p.slot,...acquire(core,ctx,ctx.catalog.find(x=>x.id===p.id))})),weeks:setWeeks(core,ctx,alt.pieces)};
   else delete packed.noRelic;
   return packed;
  };
  const pack=(version,gcd,row)=>row&&annotate({score:+row.score.toFixed(6),cost:row.cost,totals:row.totals,build:toBuild({ctx,duty,job,tv,name:name({gcd,version}),row})},version);
  // Progression: the best set without savage, then the one within maxLoss of it that needs the fewest weeks.
  // Warm start: the sets of the old out file at this GCD, as rows of a version (rowFromBuild keeps only valid ones).
  const oldTier=gcd=>old?.tv===tv?old.jobs?.[job]?.tiers?.find(t=>t.gcd===gcd&&!t.unreachable):null;
  const seeds=(gcd,version,opts={})=>{const t=oldTier(gcd);if(!t)return [];
   return ['graduation','progression','balanced'].map(v=>rowFromBuild({core,ctx,duty,version,build:t[v]?.build,gcd,meal,...opts})).filter(Boolean)};
  const progression=gcd=>{
   const runs=[0,...LAMBDAS].map(lambda=>search({core,data,duty,job,version:'progression',beam,per,lambda,tier:gcd,meal,cost:'weeks'}).rows);
   runs.push(seeds(gcd,'progression',{cost:'weeks'}));
   const all=runs.flat();if(!all.length)return null;
   const best=all.reduce((a,b)=>b.score>a.score?b:a);
   const out=pack('progression',gcd,balanced({graduation:[best],runs,maxLoss:VERSIONS.progression.maxLoss})[0]);
   out.best=+best.score.toFixed(6);
   return out;
  };
  const kept=reuse?.jobs[job];
  if(reannotate&&kept){
   const rows=kept.tiers.map(t=>t.unreachable?t:{...t,graduation:annotate(t.graduation,'graduation'),progression:annotate(t.progression,'progression'),balanced:annotate(t.balanced,'balanced')});
   result.jobs[job]={...kept,tiers:rows};
   done[job]=result.jobs[job];
   writeAtomic(partial,JSON.stringify({stamp:STAMP,duty,jobs:done}));
   log(`${duty} ${job}: reannotated ${rows.length} tiers, ${((Date.now()-t0)/1000).toFixed(0)}s`);
   continue;
  }
  if(kept&&(kept.meal?.id??null)===(meal?.id??null)){
   const rows=kept.tiers.map(t=>t.unreachable?t:{...t,graduation:annotate(t.graduation,'graduation'),progression:progression(t.gcd),balanced:annotate(t.balanced,'balanced')});
   result.jobs[job]={...kept,tiers:rows};
   done[job]=result.jobs[job];
   writeAtomic(partial,JSON.stringify({stamp:STAMP,duty,jobs:done}));
   log(`${duty} ${job}: progression of ${rows.length} tiers, ${((Date.now()-t0)/1000).toFixed(0)}s`);
   continue;
  }
  if(reuse)log(`${duty} ${job}: not in the old file with this meal: every version is searched`);
  const presets=presetTiers(ctx,duty,job,meal);
  const gcd0=ctx.setMetrics(Object.fromEntries(KEYS.map(k=>[k,0])),{meal}).gcd.toFixed(2);
  const tiers=new Map();
  const add=(g,why)=>{if(!g||+g>+gcd0)return;if(!tiers.has(g))tiers.set(g,[]);if(!tiers.get(g).includes(why))tiers.get(g).push(why)};
  add(gcd0,'最慢檔位');
  for(const p of presets){add(p.gcd,'本站預設配裝');if(p.named&&p.named!==p.gcd)add(p.named,'預設配裝名稱標示');}
  for(const g of TIER_HINTS[job]?.tiers||[])add(g,'The Balance 7.3');
  const rows=[];
  for(const [gcd,why] of [...tiers].sort((a,b)=>b[0]-a[0])){
   const run=(version,lambda=0)=>search({core,data,duty,job,version,beam,per,lambda,tier:gcd,meal}).rows;
   const first=run('graduation');
   if(!first.length){rows.push({gcd,why,unreachable:true});continue}
   // The beam keeps only part of each slot's partial sets, so it can miss the best set. The cost-weighted runs keep a
   // different part and sometimes end higher (UCoB SGE 2.44: 8.0209 vs 8.0162). Graduation is the best of all runs.
   const runs=[first,...LAMBDAS.map(l=>run('graduation',l)),seeds(gcd,'graduation')];
   let grad=[runs.flat().reduce((a,b)=>b.score>a.score?b:a)],withField=null;
   // Field-zone armor only when nothing without it comes within GRAD_FIELD_MAX_LOSS (2026-12-23).
   if(grad[0].pieces.some(p=>isField(ctx,ctx.catalog.find(x=>x.id===p.id)))){
    const plain=[...[0,...LAMBDAS].map(l=>search({core,data,duty,job,version:'graduation',beam,per,lambda:l,tier:gcd,meal,exclude:isField}).rows),seeds(gcd,'graduation',{exclude:isField})];
    const alt=plain.flat().reduce((a,b)=>!a||b.score>a.score?b:a,null);
    if(alt&&alt.score>=grad[0].score*(1-GRAD_FIELD_MAX_LOSS)){withField=+grad[0].score.toFixed(6);grad=[alt];runs.push(...plain)}
   }
   const bal=balanced({graduation:grad,runs});
   const g=pack('graduation',gcd,grad[0]);if(withField!==null)g.withField=withField;
   rows.push({gcd,why,graduation:g,progression:progression(gcd),balanced:pack('balanced',gcd,bal[0])});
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
