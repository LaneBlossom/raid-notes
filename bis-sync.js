// 我的配裝 跟著帳號同步，和配裝短連結（第 4 批前端）: window.BisSync.create({builds, core, session, apiRoot}).
//
// The backend is api/bis-builds.js (/api/bis-builds, /api/bis-shares). The list stays in rn.bischeck.builds.v1 as before;
// what this device knows of each account is kept apart, by account, so a second account on the same browser never takes
// the first one's sets by itself:
//   rn.bischeck.sync.v1   {<uid>: {bound, since, at, items:{<id>:{rev, fp, n}}, gone:{<id>:first seen missing},
//                                  waiting:{<id>:'name'|'quota'|'rate'|'bad'}, full, rate, more}}
//     bound: this browser's sets were moved to the account (the card's 存到帳號, or nothing to move); from then on new
//            and changed sets go up by themselves. items: the sets of this account as last agreed (rev on the server,
//            fp of the content, the name). A set in no account's items is this browser's own (free).
//     full: when the account was last found full (80 sets). Until a set of the account is gone (deleted here, or a
//            delete seen from another device), a new set is not sent: the account would only answer 409 again. A day
//            later it is tried once more anyway (the account may have changed in a way this browser did not see).
//     rate: the Taiwan day (2026-12-20) the account answered 429 bis_rate (40 new sets a day). That day a new set is not
//            sent; the first round on a later day tries again (the worker counts days the same way, twDay).
// Conflicts (another device changed the same set): both are kept, never asked. The account's version keeps the set and
// this device's goes on as a new set named 「…（這台的版本）」 (bis-builds.js keepCopy). Only a name changed on the other
// device: that name is taken. Deleted here but changed there: not deleted.
// A delete is sent 10 seconds after it was made (the drawer's 復原 lasts 10 seconds), or when the page is left.
// One tab at a time sends (a lock in localStorage, 20 seconds).
(function(root){
'use strict';
const VERSION='1';
const KEY='rn.bischeck.sync.v1',LOCK='rn.bischeck.sync.lock',GRACE=10000,LOCK_MS=20000,FULL_MS=86400000;
const NET='連不上伺服器，請確認網路後再試';
const twDay=at=>new Date(at+8*3600000).toISOString().slice(0,10);   // as api/bis-builds.js

function create({builds:B,core,session,apiRoot,storage=root.localStorage,fetch:F=(...a)=>root.fetch(...a),now=()=>Date.now(),
 tab=Math.random().toString(36).slice(2),onChange=()=>{},pageBase=()=>root.location?.href||''}={}){
 if(!B||!core)throw new Error('BisSync.create: builds and core');
 const read=(k,f)=>{try{const t=storage.getItem(k);return t==null?f:JSON.parse(t)}catch{return f}};
 const write=(k,v)=>{try{storage.setItem(k,JSON.stringify(v));return true}catch{return false}};
 const all=()=>{const x=read(KEY,{});return x&&typeof x==='object'&&!Array.isArray(x)?x:{}};
 const rec=uid=>{const r=all()[uid];return {items:{},gone:{},waiting:{},...(r&&typeof r==='object'?r:{})}};
 const saveRec=(uid,r)=>{const x=all();x[uid]=r;return write(KEY,x)};
 const acct=()=>{const a=session();return a&&a.id&&a.code?a:null};
 const problem=n=>core.nameProblem?core.nameProblem(n):'';

 // fp: SHA-256 of the content (the list's fingerprint: the name does not count), first 16 hex. The worker keeps it to
 // see that two ids are the same set (import 'dup', short links of the same content).
 const fpCache=new Map();
 async function fp(build){
  const t=B.fingerprint(build);if(fpCache.has(t))return fpCache.get(t);
  const h=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));
  const v=[...new Uint8Array(h)].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('');
  fpCache.set(t,v);return v;
 }
 async function api(a,method,path,body,{keepalive=false}={}){
  const base=apiRoot();if(!base)throw Object.assign(new Error('本機預覽沒有連到後端'),{status:0});
  let r;
  try{r=await F(base+path,{method,keepalive,cache:'no-store',headers:{...(a?{Authorization:'Bearer '+a.code}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})}
  catch{throw Object.assign(new Error(NET),{status:0})}
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error(j.error||'暫時無法同步'),{status:r.status,code:j.code,data:j});
  return j;
 }
 // Which account a set is in: 'mine' (this account), 'other' (only another account on this browser), 'free' (none).
 function kindIn(x,uid,id){
  if(x[uid]?.items?.[id])return 'mine';
  for(const [u,r] of Object.entries(x))if(u!==uid&&r?.items?.[id])return 'other';
  return 'free';
 }
 // Deleted while this account is signed in: it goes from this account only. Another account on this browser that had it
 // too only forgets it here (its own copy stays in that account and on its other devices).
 function unlink(uid,id){const x=all();let ch=false;for(const [u,r] of Object.entries(x))if(u!==uid&&r?.items?.[id]){delete r.items[id];ch=true}if(ch)write(KEY,x)}
 const kind=id=>{const a=acct();return a?kindIn(all(),a.id,id):'free'};

 // ---- the lock: one tab sends at a time
 function lock(){
  const l=read(LOCK,null);if(l&&l.tab!==tab&&now()-l.at<LOCK_MS)return false;
  return write(LOCK,{tab,at:now()});
 }
 function unlock(){const l=read(LOCK,null);if(l?.tab===tab)try{storage.removeItem(LOCK)}catch{}}

 let busy=false,msg='',last=null,notes=[],timer=null;
 const say=(m)=>{msg=m;onChange()};

 // Both changed: this device's version goes on as a new set. When it cannot (80 sets here) nothing is overwritten:
 // the set stays as it is here and the account's change waits (the next round tries again).
 function copied(local,out){
  if(B.keepCopy(local.build,local.src).entry){out.conflict++;return true}
  out.note.push('「'+core.cleanName(local.build.n)+'」在另一台也改過，這台已經有 '+B.MAX+' 套，沒辦法另存這台的版本；先刪掉幾套再同步。');return false;
 }
 // A set as the account has it, against this device's copy. r: the account's record (changed in place).
 async function applyRow(r,row,out){
  const local=B.stored().find(e=>e.id===row.id),m=r.items[row.id];
  if(row.deleted){
   if(r.full){r.full=0;out.freed=true}                // the account has room again
   if(!m)return;
   delete r.items[row.id];delete r.gone[row.id];
   if(!local)return;
   const changed=(await fp(local.build))!==m.fp||local.build.n!==m.n||!!B.draft(row.id);
   if(changed&&!copied(local,out)){r.items[row.id]=m;return}
   B.forget(row.id);out.changed=true;return;
  }
  const cloudFp=await fp(row.build),set=()=>{r.items[row.id]={rev:row.rev,fp:cloudFp,n:row.build.n}};
  if(!local){
   if(m&&m.rev===row.rev)return;                       // deleted here; the delete goes up after its 10 seconds
   if(m)out.note.push('「'+core.cleanName(row.build.n)+'」在另一台剛改過，所以沒有刪。');
   if(B.adopt(row.id,row.build,row.src)){set();delete r.gone[row.id];out.changed=true}else{out.more++;delete r.items[row.id]}
   return;
  }
  const localFp=await fp(local.build);
  if(!m){                                              // the same id here but never agreed with this account
   if(localFp!==cloudFp){if(!copied(local,out))return;B.adopt(row.id,row.build,row.src);out.changed=true}
   else if(local.build.n!==row.build.n){B.adopt(row.id,row.build,row.src);out.changed=true}   // the same set: the account's name
   set();return;
  }
  if(m.rev===row.rev)return;
  const contentHere=localFp!==m.fp,nameHere=local.build.n!==m.n;
  if(!contentHere&&!nameHere){B.adopt(row.id,row.build,row.src);set();out.changed=true;return}
  if(localFp===cloudFp){                               // the same content: only the names can differ
   if(local.build.n!==row.build.n&&!nameHere){B.adopt(row.id,row.build,row.src);out.changed=true}
   else if(local.build.n!==row.build.n){B.adopt(row.id,row.build,row.src);out.changed=true;out.note.push('另一台把這套改名成「'+core.cleanName(row.build.n)+'」。')}
   set();return;
  }
  if(cloudFp===m.fp){                                  // only renamed there, content changed here: this content, their name
   if(!nameHere&&local.build.n!==row.build.n){B.adopt(row.id,{...local.build,n:row.build.n},local.src);out.changed=true}
   r.items[row.id]={rev:row.rev,fp:m.fp,n:row.build.n};return;   // the content goes up next
  }
  if(!contentHere){                                    // renamed here, content changed there: their content, this name
   B.adopt(row.id,{...row.build,n:local.build.n},row.src);r.items[row.id]={rev:row.rev,fp:cloudFp,n:row.build.n};out.changed=true;return;
  }
  if(!copied(local,out))return;                        // both changed: both kept
  B.adopt(row.id,row.build,row.src);set();out.changed=true;
 }
 async function pull(a,r,out,full){
  const q=!full&&Number.isSafeInteger(r.since)?'?since='+r.since:'';
  const j=await api(a,'GET','/api/bis-builds'+q);
  const rows=[...(j.items||[])].sort((x,y)=>x.updated-y.updated);
  for(const row of rows){await applyRow(r,row,out);if(row.updated>(r.since||0))r.since=row.updated}
  return rows;
 }
 const outcome=()=>({conflict:0,more:0,changed:false,note:[],up:0,failed:0,freed:false});
 // The sets of this browser that are no one's yet and can go up (name allowed).
 const freeSets=x=>{const a=acct();return B.stored().filter(e=>kindIn(x,a.id,e.id)==='free')};

 // ---- one round: what changed there comes down, what changed here goes up, deletes (after 10 s) go up.
 async function run({force=false}={}){
  const a=acct();if(!a||busy||!apiRoot())return null;
  let r=rec(a.id);if(!r.bound)return null;
  if(!lock())return null;
  busy=true;say('正在同步…');const out=outcome();
  try{
   await pull(a,r,out,force);
   const x0=all();x0[a.id]=r;
   for(const e of B.stored()){
    const k=kindIn(x0,a.id,e.id);if(k==='other'){delete r.waiting[e.id];continue}   // another account took it
    const m=r.items[e.id];delete r.gone[e.id];
    const p=problem(e.build.n);if(p){r.waiting[e.id]='name';continue}
    const f=await fp(e.build);
    if(m&&m.fp===f&&m.n===e.build.n){delete r.waiting[e.id];continue}
    if(!m&&r.full&&now()-r.full<FULL_MS){r.waiting[e.id]='quota';continue}   // still full: not sent, no 409
    if(!m&&r.rate===twDay(now())){r.waiting[e.id]='rate';continue}             // 40 new today already: tomorrow, no 429
    try{
     const x=await api(a,'PUT','/api/bis-builds/'+encodeURIComponent(e.id),{base:m?m.rev:0,build:e.build,src:e.src??null,fp:f});
     r.items[e.id]={rev:x.rev,fp:f,n:e.build.n};delete r.waiting[e.id];out.up++;
    }catch(err){
     if(err.code==='bis_conflict'){const cur=err.data?.current;if(cur)await applyRow(r,cur,out);else delete r.items[e.id]}
     else if(err.code==='bis_quota'){r.waiting[e.id]='quota';r.full=now()}
     else if(err.code==='bis_rate'){r.waiting[e.id]='rate';r.rate=twDay(now())}
     else if(err.code==='bis_name')r.waiting[e.id]='name';
     else if(err.status===400||err.status===413)r.waiting[e.id]='bad';
     else{out.failed++;if(err.status===0||err.status===401)throw err}
    }
   }
   const here=new Set(B.stored().map(e=>e.id));
   for(const id of Object.keys(r.waiting))if(!here.has(id))delete r.waiting[id];
   for(const [id,m] of Object.entries(r.items)){
    if(here.has(id))continue;
    if(!r.gone[id]){r.gone[id]=now();unlink(a.id,id)}
    const seen=r.gone[id];
    if(now()-seen<GRACE)continue;
    await sendDelete(a,r,id,m,out);
   }
   r.at=now();saveRec(a.id,r);last=out;
   notes=out.note;
   say(out.failed?'有 '+out.failed+' 套這次沒有同步，下次會再試；這台的配裝都還在。':'');
   if(out.conflict||Object.keys(r.gone).length)schedule(GRACE+500);
   else if(out.freed&&Object.values(r.waiting).includes('quota'))schedule(500);   // room again: the waiting set goes now
   return out;
  }catch(e){saveRec(a.id,r);say(e.status===401?'登入已失效，請重新登入；這台的配裝都還在。':(e.message||'暫時無法同步')+'；這台的配裝都還在。');return null}
  finally{busy=false;unlock();onChange(!!out.changed)}
 }
 async function sendDelete(a,r,id,m,out,opt){
  try{await api(a,'PUT','/api/bis-builds/'+encodeURIComponent(id),{base:m.rev,build:null},opt);delete r.items[id];delete r.gone[id];if(r.full){r.full=0;out.freed=true}}   // room again: the round's end schedules the waiting set
  catch(err){
   if(err.code==='bis_conflict'){
    const cur=err.data?.current;delete r.gone[id];
    if(!cur||cur.deleted){delete r.items[id];return}
    // deleted here, changed there: not deleted (theirs comes back)
    if(B.adopt(id,cur.build,cur.src)){r.items[id]={rev:cur.rev,fp:await fp(cur.build),n:cur.build.n};out.note.push('「'+core.cleanName(cur.build.n)+'」在另一台剛改過，所以沒有刪。');out.changed=true}
    else delete r.items[id];
   }else if(err.status===404)delete r.items[id];
   else out.failed++;
  }
 }

 // ---- the first time on this browser for an account: the card's 存到帳號 (or by itself when there is nothing to move)
 async function move(){
  const a=acct();if(!a||busy||!apiRoot())return null;
  if(!lock())return {error:'另一個分頁正在同步，等一下再按。'};
  busy=true;say('正在存到帳號…');
  const r=rec(a.id),out=outcome(),res={added:0,dup:0,skipped:{}};
  try{
   // 1. what the account has: the same content here under another id takes the account's id (not two copies)
   const j=await api(a,'GET','/api/bis-builds');
   const rows=[...(j.items||[])].sort((x,y)=>x.updated-y.updated),x0=all();
   const byFp=new Map();for(const e of B.stored())if(kindIn(x0,a.id,e.id)==='free')byFp.set(await fp(e.build),e.id);
   for(const row of rows){
    if(!row.deleted&&!B.stored().some(e=>e.id===row.id)){
     const f=await fp(row.build),mineHere=byFp.get(f);
     if(mineHere&&B.rekey(mineHere,row.id)){byFp.delete(f);res.dup++}
    }
    await applyRow(r,row,out);if(row.updated>(r.since||0))r.since=row.updated;
   }
   // 2. this browser's own sets go up in one import (newest first, at most 80); a name to change waits
   const x1=all();x1[a.id]=r;
   const items=[];
   for(const e of B.stored()){
    if(kindIn(x1,a.id,e.id)!=='free')continue;
    if(problem(e.build.n)){r.waiting[e.id]='name';res.skipped.name=(res.skipped.name||0)+1;continue}
    items.push({id:e.id,build:e.build,src:e.src??null,fp:await fp(e.build),at:e.at||undefined});
   }
   const send=items.slice(0,B.MAX);for(const it of items.slice(B.MAX)){r.waiting[it.id]='quota';res.skipped.quota=(res.skipped.quota||0)+1;r.full=now()}
   if(send.length){
    const k=await api(a,'POST','/api/bis-builds/import',{items:send});
    const byId=new Map(send.map(it=>[it.id,it]));
    for(const ad of k.added||[]){const it=byId.get(ad.id);r.items[ad.id]={rev:ad.rev,fp:it.fp,n:it.build.n};delete r.waiting[ad.id];res.added++}
    for(const sk of k.skipped||[]){
     const why=sk.reason;
     if(why==='dup'&&sk.cloudId){if(B.entry(sk.cloudId))B.forget(sk.id);else B.rekey(sk.id,sk.cloudId);res.dup++;continue}
     if(why==='exists'){res.skipped.exists=(res.skipped.exists||0)+1;continue}   // another device just moved it: the next round settles it
     r.waiting[sk.id]=why==='name'?'name':why==='quota'?'quota':'bad';res.skipped[r.waiting[sk.id]]=(res.skipped[r.waiting[sk.id]]||0)+1;
     if(why==='quota')r.full=now();
    }
   }
   r.bound=true;r.at=now();if(res.skipped.exists)r.since=0;saveRec(a.id,r);last=out;notes=out.note;
   say('');
   return {...res,conflict:out.conflict,more:out.more};
  }catch(e){saveRec(a.id,r);say((e.message||'暫時無法存到帳號')+'；這台的配裝都還在。');return {error:e.message||'暫時無法存到帳號'}}
  finally{busy=false;unlock();onChange(true)}
 }
 // 也存到這個帳號: sets of another account on this browser, into this one too (never by itself).
 async function alsoSave(ids){
  const a=acct();if(!a||busy||!apiRoot())return null;
  const r=rec(a.id);busy=true;onChange();
  try{
   const items=[];
   for(const id of ids){const e=B.stored().find(x=>x.id===id);if(!e)continue;
    if(problem(e.build.n))return {error:core.nameProblem(e.build.n)+'。改好名稱再存。'};
    items.push({id:e.id,build:e.build,src:e.src??null,fp:await fp(e.build),at:e.at||undefined})}
   if(!items.length)return {error:'找不到這一套。'};
   const k=await api(a,'POST','/api/bis-builds/import',{items});
   const byId=new Map(items.map(it=>[it.id,it]));let added=0,dup=0,quota=0;
   for(const ad of k.added||[]){const it=byId.get(ad.id);r.items[ad.id]={rev:ad.rev,fp:it.fp,n:it.build.n};added++}
   for(const sk of k.skipped||[]){if(sk.reason==='dup')dup++;else if(sk.reason==='quota'){quota++;r.full=now()}else if(sk.reason==='exists')r.since=0}
   saveRec(a.id,r);
   return {added,dup,quota};
  }catch(e){return {error:e.message||'暫時無法存到帳號'}}
  finally{busy=false;onChange()}
 }
 // Leaving the page: deletes waiting for their 10 seconds go now (the 復原 went with the page).
 function flush(){
  const a=acct();if(!a||!apiRoot())return;
  const r=rec(a.id);if(!r.bound)return;
  const here=new Set(B.stored().map(e=>e.id));
  for(const [id,m] of Object.entries(r.items))if(!here.has(id)){unlink(a.id,id);api(a,'PUT','/api/bis-builds/'+encodeURIComponent(id),{base:m.rev,build:null},{keepalive:true}).catch(()=>{})}
 }
 function schedule(ms=1500){clearTimeout(timer);timer=setTimeout(()=>{timer=null;const a=acct();if(a&&rec(a.id).bound)run()},ms)}

 // ---- what the drawer shows
 function status(){
  const a=acct();
  if(!a)return {mode:'out'};
  if(!apiRoot())return {mode:'local'};
  const x=all(),r=rec(a.id),sets=B.stored();
  const by=k=>sets.filter(e=>kindIn(x,a.id,e.id)===k);
  const others=by('other').map(e=>e.id);
  if(!r.bound){
   const free=by('free');
   // from: of these, the ones another account on this browser tried to send and could not ({quota:1}): the card
   // says where they come from (they were not saved signed out).
   const from={};for(const e of free){const w=Object.entries(x).find(([u,o])=>u!==a.id&&o?.waiting?.[e.id])?.[1].waiting[e.id];if(w)from[w]=(from[w]||0)+1}
   return {mode:'move',busy,msg,n:free.length,rename:free.filter(e=>problem(e.build.n)).map(e=>e.id),others,from};
  }
  const waiting={};for(const [id,w] of Object.entries(r.waiting||{}))if(sets.some(e=>e.id===id)&&kindIn(x,a.id,id)!=='other')(waiting[w]||(waiting[w]=[])).push(id);
  return {mode:'on',busy,msg,at:r.at||0,waiting,others,notes,conflicts:sets.filter(e=>e.conflict&&kindIn(x,a.id,e.id)!=='other').map(e=>e.id),more:last?.more||0};
 }
 // Per set, for its row: 'other' | 'name' | 'quota' | 'rate' | 'bad' | 'conflict' | ''.
 function badge(id){
  const a=acct();if(!a||!apiRoot())return '';
  const x=all(),r=rec(a.id),e=B.stored().find(s=>s.id===id);if(!e)return '';
  const k=kindIn(x,a.id,id);if(k==='other')return 'other';   // another account's conflict is that account's
  if(e.conflict)return 'conflict';
  if(r.bound&&problem(e.build.n))return 'name';
  return r.bound?r.waiting?.[id]||'':'';
 }
 // Nothing to move: no card, the account's sets come down and new ones go up.
 async function start(){
  const a=acct();if(!a||!apiRoot())return;
  const r=rec(a.id);
  if(r.bound)return run();
  const st=status();if(st.mode==='move'&&st.n===0)return move();
  onChange();
 }

 // ---- short links (/api/bis-shares): signed in only. The link is <site>/s/?<id>.
 const shareUrl=id=>{try{return new URL('s/?'+id,pageBase()).href}catch{return 's/?'+id}};
 async function share(build){
  const a=acct();if(!a)return {error:'登入後才能產生短連結；沒有登入可以用一般的分享連結。'};
  const p=problem(build.n);if(p)return {error:p+'。改好名稱再產生短連結。'};
  try{const j=await api(a,'POST','/api/bis-shares',{build,fp:await fp(build)});return {id:j.id,url:shareUrl(j.id),existing:!!j.existing}}
  catch(e){return {error:e.message||'暫時無法產生短連結'}}
 }
 async function shares(){
  const a=acct();if(!a)return {error:'登入後才看得到你的短連結。'};
  try{const j=await api(a,'GET','/api/bis-shares');return {shares:(j.shares||[]).map(s=>({...s,url:shareUrl(s.id)}))}}
  catch(e){return {error:e.message||'暫時無法讀取短連結'}}
 }
 async function closeShare(id){
  const a=acct();if(!a)return {error:'登入後才能關閉短連結。'};
  try{await api(a,'DELETE','/api/bis-shares/'+encodeURIComponent(id));return {ok:true}}
  catch(e){return {error:e.message||'暫時無法關閉'}}
 }

 return {VERSION,KEY,fp,kind,status,badge,start,run,move,alsoSave,flush,schedule,share,shares,closeShare,shareUrl,
  signedIn:()=>!!acct()&&!!apiRoot(),busy:()=>busy};
}
// The short link page (s/index.html): the set behind ?<id>. {build} | {closed:true, error} | {error}.
async function openShare(id,{apiRoot,fetch:F=(...a)=>root.fetch(...a)}){
 if(!/^[A-Za-z0-9]{8}$/.test(String(id||'')))return {error:'連結不存在或已關閉'};
 const base=apiRoot();if(!base)return {error:'本機預覽沒有連到後端'};
 let r;try{r=await F(base+'/api/bis-shares/'+id,{cache:'no-store'})}catch{return {error:NET,retry:true}}
 const j=await r.json().catch(()=>({}));
 if(r.status===410)return {closed:true,error:j.error||'這則分享已關閉'};
 if(!r.ok)return {error:j.error||'連結不存在或已關閉',retry:r.status>=500};
 return {build:j.build,created:j.created};
}
// On a page: who is signed in (the site's login, sched_google.js) and where the API is.
function page(){
 const session=()=>{try{return JSON.parse(root.localStorage.getItem('raid-notes-sched')||'null')?.me||null}catch{return null}};
 const apiRoot=()=>/*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();
 return {session,apiRoot};
}
root.BisSync={VERSION,create,openShare,page,KEY};
})(typeof window!=='undefined'?window:globalThis);
