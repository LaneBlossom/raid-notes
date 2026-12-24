// Two recompute lanes at once (overnight), opt-in: only when <out>/.lanes/ exists; without it run.mjs is unchanged.
// - Each duty is claimed with <out>/.lanes/<duty>.lock ({pid,lane}); a lock whose process is gone is stale and taken over.
// - When a duty's out file is written, <out>/.lanes/<duty>.done holds the run's stamp: any lane skips that duty after.
// - Lane 1 (default) waits for a duty another lane holds, then skips it if done or resumes it from .partial if not.
//   Lane 2 (BIS_LANE=2) skips a held duty: the other lane is on it.
// - Stop (BIS_STOP_AT_EPOCH = ms, BIS_STOP_FILE = path): checked before each job that is not done yet. Once due, the
//   lane starts no new job: the last job is already in .partial, the lock is released, the process exits with 3.
import {existsSync,readFileSync,writeFileSync,rmSync,openSync,closeSync} from 'node:fs';

const alive=pid=>{try{process.kill(pid,0);return true}catch(e){return e.code==='EPERM'}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export const STOPPED_EXIT=3;

export function lanes({outDir,stamp,log}){
 const dir=new URL('.lanes/',outDir);
 if(!existsSync(dir))return null;
 const lane=process.env.BIS_LANE||'1',stopAt=+process.env.BIS_STOP_AT_EPOCH||0,stopFile=process.env.BIS_STOP_FILE||'';
 const lock=d=>new URL(d+'.lock',dir),done=d=>new URL(d+'.done',dir);
 const isDone=d=>existsSync(done(d))&&readFileSync(done(d),'utf8').trim()===stamp;
 const holder=d=>{try{return JSON.parse(readFileSync(lock(d),'utf8'))}catch{return null}};
 const tryLock=d=>{
  try{const fd=openSync(lock(d),'wx');writeFileSync(fd,JSON.stringify({pid:process.pid,lane,since:new Date().toISOString()}));closeSync(fd);return true}
  catch(e){if(e.code!=='EEXIST')throw e}
  const h=holder(d);
  if(h&&alive(h.pid)&&h.pid!==process.pid)return false;
  log(`lane ${lane}: ${d} lock of pid ${h?.pid} is stale: taking it over`);rmSync(lock(d),{force:true});return tryLock(d);
 };
 return {
  lane,
  // true: this process now owns the duty; false: skip it.
  async claim(d){
   for(let said=false;;){
    if(isDone(d)){log(`lane ${lane}: ${d} is already done by a lane: skipped`);return false}
    if(tryLock(d)){if(isDone(d)){this.release(d);log(`lane ${lane}: ${d} is already done by a lane: skipped`);return false}return true}
    if(lane!=='1'){log(`lane ${lane}: ${d} is on lane ${holder(d)?.lane}: skipped`);return false}
    if(!said){log(`lane ${lane}: ${d} is on lane ${holder(d)?.lane} (pid ${holder(d)?.pid}): waiting`);said=true}
    await sleep(+process.env.BIS_LANE_POLL_MS||60000);
   }
  },
  stopDue(){return stopAt&&Date.now()>=stopAt?`it is past ${new Date(stopAt).toLocaleString()}`:stopFile&&existsSync(stopFile)?`stop file ${stopFile}`:''},
  finish(d){writeFileSync(done(d),stamp);this.release(d)},
  release(d){const h=holder(d);if(h?.pid===process.pid)rmSync(lock(d),{force:true})},
 };
}
