// node tools/bis-calc/run.mjs [duty ...] [--jobs PLD,GNB] [--beam 120] [--per 24]（給 --jobs 時只重算這些職業，其他保留舊檔）
// Writes tools/bis-calc/out/<duty>.json: per job, per common GCD tier, the graduation / progression / balanced sets
// (engine.mjs) as site build records with tv, the TC patch of the data (dutyConfig.tc.patch).
// Common tiers of a duty x job: the job's slowest GCD, the GCD every built-in set of the site reaches under the site's
// model (and the GCD its name states, when that differs), and for tanks the tiers The Balance listed during global 7.3.
import {writeFileSync,mkdirSync,existsSync,readFileSync} from 'node:fs';
import {loadSite,search,balanced,toBuild,VERSIONS,ENGINE_VERSION,KEYS} from './engine.mjs';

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
const opt=(name,def)=>{const i=args.indexOf('--'+name);return i<0?def:args.splice(i,2)[1]};
const jobsArg=opt('jobs',''),beam=+opt('beam',120),per=+opt('per',24);
const {core,data}=loadSite();
const duties=args.length?args:Object.keys(core.duties);
const tv=core.tcInfo.patch;
const log=s=>process.stderr.write(s+'\n');

function presetTiers(ctx,duty,job){
 const sets=ctx.getPresets()[job]||[],out=[];
 sets.forEach((set,i)=>{
  const tot=Object.fromEntries(KEYS.map(k=>[k,0]));let ok=true;
  for(const k of ctx.slots){
   const entry=set.slots?.[k];if(!entry)continue;
   const piece=ctx.presetPiece(k,entry);if(!piece){ok=false;break}
   for(const key of KEYS)tot[key]+=piece.values?.[key]||0;
  }
  if(!ok)return;
  const gcd=ctx.setMetrics(tot,{meal:null}).gcd.toFixed(2),named=/(\d\.\d\d)/.exec(set.name||'')?.[1]||null;
  out.push({gcd,named,name:set.name,key:set.key||null,score:ctx.setMetrics(tot,{meal:null}).score});
 });
 return out;
}

for(const duty of duties){
 const ctx0=core.context({duty,job:'PLD',meal:null});
 const jobs=(jobsArg?jobsArg.split(','):Object.keys(core.profiles)).filter(j=>core.supportedJob(j));
 const result={tv,engine:ENGINE_VERSION,model:'bis-core 單擊期望指數（teaHitIndex），不含食物；同步與魔晶石照 bis-core assess',
  search:{beam,per,lambdas:LAMBDAS},duty,dutyName:core.duties[duty][0],syncItemLevel:core.duties[duty][2],
  versions:Object.fromEntries(Object.entries(VERSIONS).map(([k,v])=>[k,v.label])),jobs:{}};
 // --jobs 只重算指定職業：其他職業保留舊檔的結果，順序照原本
 const file=new URL('./out/'+duty+'.json',import.meta.url);
 if(jobsArg&&existsSync(file))result.jobs=JSON.parse(readFileSync(file,'utf8')).jobs;
 for(const job of jobs){
  const t0=Date.now();
  const ctx=core.context({duty,job,meal:null});
  const presets=presetTiers(ctx,duty,job);
  const gcd0=ctx.setMetrics(Object.fromEntries(KEYS.map(k=>[k,0])),{meal:null}).gcd.toFixed(2);
  const tiers=new Map();
  const add=(g,why)=>{if(!g||+g>+gcd0)return;if(!tiers.has(g))tiers.set(g,[]);if(!tiers.get(g).includes(why))tiers.get(g).push(why)};
  add(gcd0,'最慢檔位');
  for(const p of presets){add(p.gcd,'本站預設配裝');if(p.named&&p.named!==p.gcd)add(p.named,'預設配裝名稱標示');}
  for(const g of TIER_HINTS[job]?.tiers||[])add(g,'The Balance 7.3');
  const rows=[];
  for(const [gcd,why] of [...tiers].sort((a,b)=>b[0]-a[0])){
   const run=(version,lambda=0)=>search({core,data,duty,job,version,beam,per,lambda,tier:gcd}).rows;
   const first=run('graduation');
   if(!first.length){rows.push({gcd,why,unreachable:true});continue}
   // The beam keeps only part of each slot's partial sets, so it can miss the best set. The cost-weighted runs keep a
   // different part and sometimes end higher (UCoB SGE 2.44: 8.0209 vs 8.0162). Graduation is the best of all runs.
   const runs=[first,...LAMBDAS.map(l=>run('graduation',l))];
   const grad=[runs.flat().reduce((a,b)=>b.score>a.score?b:a)];
   const prog=run('progression');
   const bal=balanced({graduation:grad,runs});
   const name=v=>`${core.duties[duty][0]}・${core.profiles[job].name}・${gcd}・${VERSIONS[v].label}`;
   const pack=(v,row)=>row&&{score:+row.score.toFixed(6),cost:row.cost,totals:row.totals,build:toBuild({ctx,duty,job,tv,name:name(v),row})};
   rows.push({gcd,why,graduation:pack('graduation',grad[0]),progression:pack('progression',prog[0]),balanced:pack('balanced',bal[0])});
  }
  result.jobs[job]={name:core.profiles[job].name,slowestGcd:gcd0,hints:TIER_HINTS[job]?.source||null,
   presets:presets.map(p=>({key:p.key,name:p.name,gcd:p.gcd,named:p.named,score:+p.score.toFixed(6)})),tiers:rows};
  log(`${duty} ${job}: ${rows.length} tiers, ${((Date.now()-t0)/1000).toFixed(0)}s`);
 }
 const dir=new URL('./out/',import.meta.url);mkdirSync(dir,{recursive:true});
 writeFileSync(new URL(duty+'.json',dir),JSON.stringify(result,null,1)+'\n');
 log(`wrote out/${duty}.json`);
}
