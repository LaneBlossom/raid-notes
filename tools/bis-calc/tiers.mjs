// node tools/bis-calc/tiers.mjs <duty> <job> [--beam 120] [--per 24] [--versions graduation,progression]
// Which GCD tier is best for a job, from the job's rotation (rotation.mjs) and each tier's best set (engine.mjs):
//   relative damage = single-hit index of the tier's best set x potency per second at that GCD (with the set's skill
//   speed multiplier on DoTs and autos), relative to the slowest tier.
// Writes tools/bis-calc/out/<duty>-<job>-tiers.json. Only jobs with a rotation in the potency table (tanks for now).
import {writeFileSync,mkdirSync} from 'node:fs';
import {loadSite,search,KEYS} from './engine.mjs';
import {loadPotency,jobSpec,potencyPerSecond,speedMultiplier} from './rotation.mjs';

const args=process.argv.slice(2);
const opt=(name,def)=>{const i=args.indexOf('--'+name);return i<0?def:args.splice(i,2)[1]};
const beam=+opt('beam',120),per=+opt('per',24),versions=opt('versions','graduation,progression').split(',');
const [duty,job]=args;
const {core,data}=loadSite();
const tv=core.tcInfo.patch,table=loadPotency(tv),spec=jobSpec(table,job);
if(!spec)throw new Error(`no rotation for ${job} in tools/bis-potency/${tv}.json`);
const ctx=core.context({duty,job,meal:null});
const div=core.levelData[core.duties[duty][1]].div;
const gcd0=ctx.setMetrics(Object.fromEntries(KEYS.map(k=>[k,0])),{meal:null}).gcd;
const tiers=[];for(let g=Math.round(gcd0*100);g>=Math.round(gcd0*100)-12;g--)tiers.push((g/100).toFixed(2));
const out={tv,duty,job,model:{hit:'bis-core 單擊期望指數（不含食物）',rotation:'tools/bis-calc/rotation.mjs 120 秒循環模型；不含團輔、停手、轉場、延遲',potency:`tools/bis-potency/${tv}.json`},versions:{}};
for(const version of versions){
 const rows=[];
 for(const gcd of tiers){
  const best=search({core,data,duty,job,version,beam,per,tier:gcd}).rows[0];
  if(!best){rows.push({gcd,unreachable:true});continue}
  const spd=speedMultiplier(best.totals.s||0,div),rot=potencyPerSecond(spec,{gcd:+gcd,spd});
  rows.push({gcd,hit:+best.score.toFixed(6),speed:best.totals.s||0,spdMult:spd,potencyPerSecond:+rot.perSecond.toFixed(4),
   burstGcds:rot.burstGcds,drift:rot.drift,damage:best.score*rot.perSecond});
  process.stderr.write(`${duty} ${job} ${version} ${gcd}\n`);
 }
 const base=rows.find(r=>!r.unreachable);
 const baseDamage=base.damage;
 for(const r of rows)if(!r.unreachable){r.hitVsSlowest=+((r.hit/base.hit-1)*100).toFixed(3);r.rotationVsSlowest=+((r.potencyPerSecond/base.potencyPerSecond-1)*100).toFixed(3);r.damageVsSlowest=+((r.damage/baseDamage-1)*100).toFixed(3)}
 for(const r of rows)delete r.damage;
 const top=rows.filter(r=>!r.unreachable).reduce((a,b)=>b.damageVsSlowest>a.damageVsSlowest?b:a);
 out.versions[version]={best:top.gcd,rows};
}
const dir=new URL('./out/',import.meta.url);mkdirSync(dir,{recursive:true});
writeFileSync(new URL(`${duty}-${job}-tiers.json`,dir),JSON.stringify(out,null,1)+'\n');
for(const [v,{best,rows}] of Object.entries(out.versions)){
 console.log(`${duty} ${job} ${v}: best ${best}`);
 for(const r of rows)if(!r.unreachable)console.log(`  ${r.gcd}  hit ${r.hitVsSlowest.toFixed(2)}%  rotation +${r.rotationVsSlowest.toFixed(2)}%  damage ${r.damageVsSlowest.toFixed(2)}%  burst ${r.burstGcds} drift ${r.drift}`);
}
