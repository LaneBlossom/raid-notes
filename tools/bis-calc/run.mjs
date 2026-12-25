// node tools/bis-calc/run.mjs [duty ...] [--jobs PLD,GNB] [--beam 120] [--per 24] [--out DIR] [--progression-only]
// （給 --jobs 時只重算這些職業，其他保留舊檔）
// --progression-only：只重算開荒，畢業和平衡沿用舊檔（engine 3 起畢業、平衡的算法沒變）；舊檔沒有的職業整個算。
// --crit-only：沿用 engine 6 的舊檔，每個檔位補「高暴擊起點」的搜尋；取得方式改過，開荒、平衡還可能更便宜的檔位再補找（critStart），有更好的才換。
// --plain-rows FILE：完全不用獨立地圖裝的搜尋結果（每行一筆 {duty,job,gcd,pool,beam,per,rows}），有的就不再搜；每套都重新計分。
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
import {loadSite,search,toBuild,pageMeal,acquire,setWeeks,noRelic,isField,rowFromBuild,avoidField,candidates,routeCost,weeksCost,VERSIONS,ENGINE_VERSION,KEYS} from './engine.mjs';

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
// Added for a balanced set that would wear field-zone armor: between 0 and .0005 lie the sets a little cheaper than
// graduation (top PCT 2.49 and DRK 2.50 were missed, 2026-12-25).
const FINE_LAMBDAS=[.00015,.00025,.00035];

const args=process.argv.slice(2);
const flag=name=>{const i=args.indexOf('--'+name);if(i<0)return false;args.splice(i,1);return true};
const progressionOnly=flag('progression-only');
// --reannotate: keep every set of an older out file, only recompute acquire / weeks / noRelic (for jobs whose sets the
// new engine would find the same way; the others are run with --jobs).
const reannotate=flag('reannotate');
const critOnly=flag('crit-only');
// The engine whose sets only lack the search from the crit side.
const CRIT_ONLY_FROM=['6'];
// The engines whose graduation and balanced sets this engine would find the same way (--progression-only reuses them).
const SAME_GRADUATION=[ENGINE_VERSION];
const opt=(name,def)=>{const i=args.indexOf('--'+name);return i<0?def:args.splice(i,2)[1]};
const jobsArg=opt('jobs',''),beam=+opt('beam',120),per=+opt('per',24),outArg=opt('out',''),plainArg=opt('plain-rows','');
const plainText=plainArg?readFileSync(plainArg,'utf8'):'';
const plainFile=plainText.split('\n').filter(l=>l.trim()).map(l=>JSON.parse(l));
const outDir=outArg?pathToFileURL(resolve(outArg)+'/'):new URL('./out/',import.meta.url);
const {core,data}=loadSite();
const duties=args.length?args:Object.keys(core.duties);
const tv=core.tcInfo.patch;
const log=s=>process.stderr.write(s+'\n');
// 斷點的身分：程式、頁面資料、搜尋參數任何一個變了，舊斷點就不能混進來
const stamp=createHash('sha1').update(JSON.stringify({engine:ENGINE_VERSION,tv,beam,per,lambdas:LAMBDAS,fine:FINE_LAMBDAS,progressionOnly,reannotate,critOnly,plainText}));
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
  search:{beam,per,lambdas:LAMBDAS,fineLambdas:FINE_LAMBDAS,starts:['default','crit']},duty,dutyName:core.duties[duty][0],syncItemLevel:core.duties[duty][2],
  versions:Object.fromEntries(Object.entries(VERSIONS).map(([k,v])=>[k,v.label])),jobs:{}};
 // --jobs 只重算指定職業：其他職業保留舊檔的結果，順序照原本
 mkdirSync(new URL('.partial/',outDir),{recursive:true});
 const file=new URL(duty+'.json',outDir),partial=new URL('.partial/'+duty+'.json',outDir);
 // （舊檔是別版引擎算的就不保留，免得同一個檔混了兩種算法）
 const old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
 if(jobsArg&&old){if(old.engine===ENGINE_VERSION)result.jobs=old.jobs;else log(`out/${duty}.json is engine ${old.engine}: only the jobs given are written`)}
 if(critOnly&&!jobsArg&&old?.engine===ENGINE_VERSION&&jobs.every(j=>old.jobs[j])){log(`${duty}: already on engine ${ENGINE_VERSION}: skipped`);L?.finish(duty);continue}
 const reuse=(progressionOnly&&old&&SAME_GRADUATION.includes(old.engine)||reannotate&&old||critOnly&&old&&CRIT_ONLY_FROM.includes(old.engine))&&old.tv===tv?old:null;
 if(critOnly&&!reuse)throw new Error(`${duty}: --crit-only needs an out file of engine ${CRIT_ONLY_FROM.join('/')} and TC ${tv}`);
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
  const wears=row=>row.pieces.some(p=>isField(ctx,ctx.catalog.find(x=>x.id===p.id)));
  // The search without field-zone armor (or its rows from --plain-rows), once per GCD, pool and set of weights.
  const plainRuns=new Map();
  const plain=(gcd,version,lambdas=[0,...LAMBDAS],start=null)=>{
   const cost=version==='progression'?'weeks':'route',key=[gcd,version,lambdas,start].join();
   if(!plainRuns.has(key)){
    const saved=!start&&plainFile.find(r=>r.duty===duty&&r.job===job&&r.gcd===gcd&&r.pool===version&&r.beam===beam&&r.per===per&&lambdas.every(l=>r.rows.some(x=>x.lambda===l)));
    plainRuns.set(key,saved?saved.rows.map(x=>rowFromBuild({core,ctx,duty,version,build:x,gcd,meal,cost,exclude:isField})).filter(Boolean)
     :[...lambdas.flatMap(lambda=>search({core,data,duty,job,version,beam,per,lambda,tier:gcd,meal,cost,exclude:isField,start}).rows),...(start?[]:seeds(gcd,version,{cost,exclude:isField}))]);
   }
   return plainRuns.get(key);
  };
  const packed=(version,gcd,{row,withField})=>{const p=pack(version,gcd,row);if(withField!==null)p.withField=+withField.toFixed(6);return p};
  // The balanced set from the rows of the runs, never above the graduation set taken (grad, a score).
  const pickBalanced=(gcd,rows,grad,top=0)=>avoidField({rows,wears,top,maxLoss:VERSIONS.balanced.maxLoss,
   plain:()=>[...plain(gcd,'graduation'),...plain(gcd,'graduation',FINE_LAMBDAS)].filter(r=>r.score<=grad+1e-6)});
  const progression=gcd=>{
   const runs=[0,...LAMBDAS].map(lambda=>search({core,data,duty,job,version:'progression',beam,per,lambda,tier:gcd,meal,cost:'weeks'}).rows);
   runs.push(seeds(gcd,'progression',{cost:'weeks'}));
   const all=runs.flat();if(!all.length)return null;
   const best=all.reduce((a,b)=>b.score>a.score?b:a);
   const out=packed('progression',gcd,avoidField({rows:all,wears,maxLoss:VERSIONS.progression.maxLoss,plain:()=>plain(gcd,'progression')}));
   out.best=Math.max(+best.score.toFixed(6),out.score);
   return out;
  };
  const kept=reuse?.jobs[job];
  // A second search from the crit side for every tier (engine 7), added to what the tier already has:
  // - progression and graduation take the better of the two; a progression set is a candidate for graduation too.
  // - a set stays as it is unless a better pick turned up. What each piece costs is read anew (the sources of 5000 old
  //   pieces were filled in after engine 6), so an old set may no longer be allowed (savage in progression: not read).
  // - balanced and progression: when some armor piece of the pick is not the cheapest its slot has, a cheaper set is
  //   looked for (cheaper); from both starts when the old pick is gone or out of maxLoss.
  // Only sets without field-zone armor are searched and kept.
  const critStart=t=>{
   if(t.unreachable)return t;
   const gcd=t.gcd,asBuild=r=>({p:r.pieces.map(p=>[ctx.slots.indexOf(p.slot),p.id,p.melds,p.relic??null])});
   const read=(pool,build)=>rowFromBuild({core,ctx,duty,version:pool,build,gcd,meal,cost:pool==='progression'?'weeks':'route',exclude:isField});
   const strongest=list=>list.reduce((a,b)=>b.score>a.score?b:a);
   const have=pool=>['graduation','balanced','progression'].map(v=>read(pool,t[v].build)).filter(Boolean);
   // Armor pieces of a set that are not the cheapest of their slot (the weapon is left out: a relic is worth its cost).
   const costOf=pool=>pool==='progression'?g=>weeksCost(core,ctx,g):g=>routeCost(ctx,g);
   const overFloor=(pool,row)=>{
    const cost=costOf(pool),low=cheapest(pool,cost);
    return row.pieces.some(p=>{const g=ctx.catalog.find(x=>x.id===p.id);return !['武器','盾牌'].includes(g.slot)&&cost(g)>low[g.slot]+1e-9});
   };
   // A heavier weight gives a cheaper and weaker set: go up while the set stays above `floor`, down while it does not.
   const cheaper=(pool,floor,start)=>{
    const run=l=>plain(gcd,pool,[l],start),fits=rows=>rows.some(r=>r.score>=floor),out=run(.002);
    if(fits(out))return [...out,...run(.004)];
    const light=run(.001);
    return [...out,...light,...(fits(light)?[]:run(.0005))];
   };
   const choose=(version,pool,rows,top)=>{
    const mine=read(pool,t[version].build),maxLoss=VERSIONS[version].maxLoss,pick=()=>avoidField({rows,wears,top,maxLoss,plain:()=>[]}).row;
    if(maxLoss){
     const floor=Math.max(top,strongest(rows).score)*(1-maxLoss),lost=!mine||mine.score<floor;
     if(overFloor(pool,pick()))for(const start of lost?[null,'crit']:[null])rows.push(...cheaper(pool,floor,start));
    }
    const got=pick();
    return mine&&Math.abs(got.score-mine.score)<1e-6&&got.cost===mine.cost?{row:mine,same:true}:{row:got,gone:!mine};
   };
   const put=(version,{row,same,gone})=>{
    if(same)return annotate({...t[version],cost:row.cost},version);
    changed++;let w=t[version].withField;
    // The old set may not be worn any more, so neither may the one with field-zone armor behind withField: look again.
    if(gone&&w)w=Math.max(0,...search({core,data,duty,job,version,beam,per,lambda:0,tier:gcd,meal,cost:version==='progression'?'weeks':'route'}).rows.map(r=>r.score));
    return packed(version,gcd,{row,withField:w>row.score?w:null});
   };
   const P=[...have('progression'),...plain(gcd,'progression',[0],'crit')],stronger=Math.max(t.graduation.score,t.graduation.withField||0);
   // The best progression set is not in the file, only its score, and it may have worn what is savage now: find it again.
   if(!P.length||strongest(P).score<t.progression.best-1e-6)P.push(...plain(gcd,'progression',[0]));
   const progression=put('progression',choose('progression','progression',P,0));
   progression.best=Math.max(+strongest(P).score.toFixed(6),progression.score);
   const G=[...have('graduation'),...plain(gcd,'graduation',[0],'crit'),...P.map(r=>read('graduation',asBuild(r))).filter(Boolean)];
   const cheap=choose('balanced','graduation',G,stronger),grad=choose('graduation','graduation',G,0);
   return {...t,graduation:put('graduation',grad),progression,balanced:put('balanced',cheap)};
  };
  let changed=0;
  const lows=new Map();
  const cheapest=(pool,cost)=>{
   if(!lows.has(pool)){const low={};for(const g of candidates(core,ctx,duty,VERSIONS[pool])){if(isField(ctx,g))continue;const c=cost(g);if(!(low[g.slot]<=c))low[g.slot]=c}lows.set(pool,low)}
   return lows.get(pool);
  };
  if(critOnly){
   if(!kept||(kept.meal?.id??null)!==(meal?.id??null))throw new Error(`${duty} ${job}: not in the old file with this meal`);
   result.jobs[job]={...kept,tiers:kept.tiers.map(critStart)};
   done[job]=result.jobs[job];
   writeAtomic(partial,JSON.stringify({stamp:STAMP,duty,jobs:done}));
   log(`${duty} ${job}: ${changed} sets changed in ${kept.tiers.length} tiers, ${((Date.now()-t0)/1000).toFixed(0)}s`);
   continue;
  }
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
   // Field-zone armor only when nothing without it comes within FIELD_MAX_LOSS (avoidField).
   const all=runs.flat(),grad=avoidField({rows:all,wears,plain:()=>plain(gcd,'graduation')});
   rows.push(critStart({gcd,why,graduation:packed('graduation',gcd,grad),progression:progression(gcd),balanced:packed('balanced',gcd,pickBalanced(gcd,all,grad.row.score))}));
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
