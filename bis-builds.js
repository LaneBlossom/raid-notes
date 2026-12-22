// 我的配裝 (the shelf) and its unsaved edits, kept in this browser: window.BisBuilds.create({core, model, storage}).
//
// One list for every BiS page. The data stays in the keys bis-check.html (v1) already reads, so v1 and the new pages see
// the same list while v1 is still up:
//   rn.bischeck.builds.v1    [{id, build, src?, rev?, at?, legacy?}], newest first; build = build code v:1 (+ tv).
//                            v1 reads {id, build} and writes entries back whole, so the extra fields stay.
//                            src: where it came from (null: saved here); rev: +1 on each save (for sync, 第 4 批).
//   rn.bischeck.drafts.v1    {v:1, items:{key:{base, baseRev, build, changed:[slot], at, warned?}}}: edits not saved yet.
//                            key = the entry id, or 'new-<job>' for a set that is not saved anywhere (at most one a job).
//                            Never synced: only on this device (the shelf says so).
//   rn.bischeck.last.v1      {'<duty>|<job>': entry id}: the set looked at last.
//   rn.bischeck.gcd.v1       {'<duty>|<job>': '2.50'}: the target GCD, a preference of the duty and job, not of a set.
//   rn.bischeck.migrated.v1  {v:1, at, n, from:{<old key>:{id, sig, asked?}}}: 我的裝備 moved once (migrate()).
// The old 我的裝備 keys (rn.bischeck.<duty>.<job>.v1) are read, never written or removed here: v1 still uses them.
(function(root){
'use strict';
const VERSION='1';
const KEY={saved:'rn.bischeck.builds.v1',drafts:'rn.bischeck.drafts.v1',last:'rn.bischeck.last.v1',gcd:'rn.bischeck.gcd.v1',migrated:'rn.bischeck.migrated.v1'};
const MAX=80;
// Where a set came from, shown on it for good. null / missing: saved here by hand (no label).
const SRC={rn:'本站計算',ext:'外站原表',share:'分享連結',shot:'截圖匯入',legacy:'舊版搬來',team:'固定團帶入'};
const OLD_MINE=/^rn\.bischeck\.([a-z0-9]+)\.([a-z]+)\.v1$/;

function create({core,model,storage=root.localStorage,now=()=>Date.now(),newId}={}){
 if(!core||!model)throw new Error('BisBuilds.create: core and model');
 const id=newId||(()=>root.crypto?.randomUUID?.()||now().toString(36)+Math.random().toString(36).slice(2));
 const read=(k,fallback)=>{try{const t=storage.getItem(k);return t==null?fallback:JSON.parse(t)}catch{return fallback}};
 const write=(k,v)=>{try{storage.setItem(k,JSON.stringify(v));return true}catch{return false}};
 const pair=(d,j)=>d+'|'+j;

 // ---- the list
 function list(){
  const x=read(KEY.saved,[]);
  return Array.isArray(x)?x.filter(e=>e&&typeof e.id==='string'&&e.build?.v===1&&typeof e.build.n==='string').map(shown):[];
 }
 // Names: a name over 32 characters or with a web address is refused when typed or imported (urlName); one kept from before is not changed,
 // only shown with the address hidden (list() and entry() give that copy; raw() has what is stored).
 // The rule is the worker's (bis-core.js nameProblem): a set it would refuse is not added here either.
 const cleanName=core.cleanName||(n=>n),problem=core.nameProblem||(()=>'');
 const urlName=n=>{const m=problem(n);return m?{error:m+'。',name:m}:null};
 const shown=e=>{const n=cleanName(e.build.n);return n===e.build.n?e:{...e,build:{...e.build,n}}};
 // Everything stored, also what list() leaves out (written back untouched).
 const raw=()=>{const x=read(KEY.saved,[]);return Array.isArray(x)?x:[]};
 const entry=i=>list().find(e=>e.id===i)||null;
 const forJob=(d,j)=>list().filter(e=>e.build.d===d&&e.build.j===j);
 // 外站原表 names the table (site・set name) as the source tag does on the BiS pages.
 const srcLabel=e=>e?.src?.k==='ext'&&(e.src.host||e.src.title)?'外站・'+[e.src.host,e.src.title].filter(Boolean).join('・'):SRC[e?.src?.k]||'';
 // Same content: duty, job, the pieces as stored and the target GCD; the name does not count.
 const fingerprint=b=>JSON.stringify([b.d,b.j,(b.p||[]).map(r=>[r[0],r[1],(r[2]||[]).map(Number),r[3]||null,r[4]||'']).sort((a,b)=>a[0]-b[0]),b.c||'']);
 function freeName(d,j,name,except){
  const base=[...String(name||'配裝').trim()].slice(0,(core.NAME_MAX||32)-3).join('').trim()||'配裝',used=n=>forJob(d,j).some(e=>e.id!==except&&e.build.n===n);
  if(!used(base))return base;
  let n=2;while(used(base+' #'+n))n++;
  return base+' #'+n;
 }
 // Every change of the list goes through here; watch(fn) hears it (bis-sync.js starts a round).
 let onWrite=null;
 const store=rows=>{const ok=write(KEY.saved,rows);if(ok)try{onWrite?.()}catch{}return ok};
 const watch=fn=>{onWrite=fn};
 // Add a set: {entry} | {dup: the entry with the same content} | {error}. force: add it even when it is a duplicate.
 function add(build,{src=null,name,force=false}={}){
  if(!build||build.v!==1)return {error:'這不是配裝碼。'};
  const bad=urlName(name??build.n);if(bad)return bad;
  const rows=list();
  if(!force){const f=fingerprint(build),dup=rows.find(e=>e.build.d===build.d&&e.build.j===build.j&&fingerprint(e.build)===f);if(dup)return {dup}}
  if(rows.length>=MAX)return {error:'這台裝置的配裝已經有 '+MAX+' 套，先刪掉幾套再存。'};
  const b={...build,n:freeName(build.d,build.j,name??build.n)};
  const e={id:id(),build:b,src:src?{...src,at:src.at||now()}:null,rev:1,at:now()};
  return store([e,...raw()])?{entry:e}:{error:'這個瀏覽器目前無法儲存配裝。'};
 }
 // Save over an entry (its name stays unless given): {entry} | {error}.
 function update(i,build,{name}={}){
  const rows=raw(),k=rows.findIndex(e=>e?.id===i);if(k<0)return {error:'找不到這一套，可能剛在另一個分頁刪掉了。'};
  if(name!=null){const bad=urlName(name);if(bad)return bad}
  const old=rows[k],n=name!=null?freeName(old.build.d,old.build.j,name,i):old.build.n;
  const e={...old,build:{...build,n},rev:(old.rev||1)+1,at:now()};
  delete e.conflict;
  if(old.src&&old.src.k!=='legacy')e.src={...old.src,edited:true};  // 「匯入後改過」
  rows[k]=e;
  return store(rows)?{entry:shown(e)}:{error:'這個瀏覽器目前無法儲存配裝。'};
 }
 const rename=(i,name)=>{const e=entry(i);return e?update(i,e.build,{name}):{error:'找不到這一套。'}};
 // Delete at once; the token puts it back where it was (with its unsaved edits) for 復原.
 function remove(i){
  const rows=raw(),k=rows.findIndex(e=>e?.id===i);if(k<0)return null;
  const dr=drafts(),draft=dr[i]||null,[e]=rows.splice(k,1);
  if(!store(rows))return null;
  if(draft){delete dr[i];writeDrafts(dr)}
  return {kind:'entry',e,index:k,draft};
 }
 function undo(token){
  if(!token)return false;
  if(token.kind==='entry'){
   const rows=raw();if(rows.some(e=>e?.id===token.e.id))return true;
   rows.splice(Math.min(token.index,rows.length),0,token.e);if(!store(rows))return false;
   if(token.draft){const dr=drafts();dr[token.e.id]=token.draft;writeDrafts(dr)}
   return true;
  }
  if(token.kind==='draft'){const dr=drafts();dr[token.key]=token.draft;return writeDrafts(dr)}
  return false;
 }

 // ---- account sync (bis-sync.js): the list as stored (names not hidden), and changes that come from the account.
 const stored=()=>raw().filter(e=>e&&typeof e.id==='string'&&e.build?.v===1&&typeof e.build.n==='string');
 // The account's version of a set: over this one (saved on another device) or a new one (made there). The local rev
 // goes up, so an unsaved edit begun on the old content asks before 存回 (stale()). false: the list is full / not written.
 function adopt(i,build,src){
  const rows=raw(),k=rows.findIndex(e=>e?.id===i);
  if(k>=0){const o=rows[k];rows[k]={...o,build,src:src??null,rev:(o.rev||1)+1,at:now()};delete rows[k].conflict}
  else{if(list().length>=MAX)return false;rows.unshift({id:i,build,src:src??null,rev:1,at:now()})}
  return store(rows);
 }
 // Deleted on another device: gone here too, with its unsaved edit.
 function forget(i){
  const rows=raw(),k=rows.findIndex(e=>e?.id===i);if(k<0)return false;
  rows.splice(k,1);const dr=drafts();if(dr[i]){delete dr[i];writeDrafts(dr)}
  return store(rows);
 }
 // The account has this set under another id (the same content): this device uses that id from now on.
 function rekey(from,to){
  const rows=raw(),k=rows.findIndex(e=>e?.id===from);if(k<0||rows.some(e=>e?.id===to))return false;
  rows[k]={...rows[k],id:to};if(!store(rows))return false;
  const dr=drafts();if(dr[from]){dr[to]={...dr[from],base:to};delete dr[from];writeDrafts(dr)}
  const m=getMap(KEY.last);let ch=false;for(const p of Object.keys(m))if(m[p]===from){m[p]=to;ch=true}if(ch)write(KEY.last,m);
  return true;
 }
 // Both changed: the account's version keeps the set, this device's goes on as a new set 「（這台的版本）」, marked
 // conflict (shown as 同步衝突：兩套都留下了 until it is saved or renamed). {entry} | {error}.
 const COPY='（這台的版本）';
 function keepCopy(build,src){
  const base=[...cleanName(build.n)].slice(0,(core.NAME_MAX||32)-COPY.length-3).join('').trim()||'配裝';
  const r=add({...build},{name:base+COPY,src:src??null,force:true});
  if(r.entry){const rows=raw(),k=rows.findIndex(e=>e?.id===r.entry.id);if(k>=0){rows[k]={...rows[k],conflict:true};store(rows)}}
  return r;
 }

 // ---- unsaved edits
 const drafts=()=>{const x=read(KEY.drafts,null);return x&&x.v===1&&x.items&&typeof x.items==='object'?{...x.items}:{}};
 const writeDrafts=items=>write(KEY.drafts,{v:1,items});
 const newKey=j=>'new-'+j;
 const draftKey=(entryId,job)=>entryId||newKey(job);
 const draft=k=>drafts()[k]||null;
 // Keep an edit: build = the set as it is now, changed = slots that differ from the saved one.
 function putDraft(k,{build,changed=[]}){
  const dr=drafts(),base=k.startsWith('new-')?null:k,e=base?entry(base):null;
  if(base&&!e)return false;
  dr[k]={base,baseRev:e?.rev||(e?1:0),build,changed:[...changed],at:now(),warned:dr[k]?.warned||false};
  return writeDrafts(dr);
 }
 // Drop an edit (捨棄改動, or after it was saved): the token brings it back (10 秒內 復原).
 function dropDraft(k){
  const dr=drafts(),d=dr[k];if(!d)return null;
  delete dr[k];if(!writeDrafts(dr))return null;
  return {kind:'draft',key:k,draft:d};
 }
 // 離開頁面時，每份暫存只提醒一次.
 function markWarned(k){const dr=drafts();if(!dr[k])return false;dr[k]={...dr[k],warned:true};return writeDrafts(dr)}
 // The saved set changed since the edit started (another tab, or later another device): 存回 asks first.
 const stale=k=>{const d=draft(k),e=d?.base?entry(d.base):null;return !!(d&&e&&(e.rev||1)!==d.baseRev)};
 // Save an edit: back over its set (asNew false) or as a new set; the edit is cleared. {entry} | {dup} | {error}.
 function saveDraft(k,{asNew=false,name,src}={}){
  const d=draft(k);if(!d)return {error:'這份改動已經不在了。'};
  let r;
  if(!asNew&&d.base)r=update(d.base,d.build,{name});
  else{const from=d.base?entry(d.base):null;r=add(d.build,{name:name??(from?from.build.n:d.build.n),src:src??null,force:true})}
  if(r.entry){const dr=drafts();delete dr[k];writeDrafts(dr)}
  return r;
 }

 // ---- preferences of a duty and job
 const getMap=k=>{const x=read(k,{});return x&&typeof x==='object'&&!Array.isArray(x)?x:{}};
 const last=(d,j)=>{const i=getMap(KEY.last)[pair(d,j)];return i&&entry(i)?i:null};
 const setLast=(d,j,i)=>{const m=getMap(KEY.last);if(i)m[pair(d,j)]=i;else delete m[pair(d,j)];return write(KEY.last,m)};
 const gcdPref=(d,j)=>{const g=getMap(KEY.gcd)[pair(d,j)];return /^\d\.\d\d$/.test(g||'')?g:''};
 const setGcdPref=(d,j,g)=>{const m=getMap(KEY.gcd);if(g)m[pair(d,j)]=g;else delete m[pair(d,j)];return write(KEY.gcd,m)};

 // ---- moving the old 我的裝備 (one per duty and job) into the list, once
 const hash=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(36)};
 const migrated=()=>{const x=read(KEY.migrated,null);return x&&x.v===1?x:null};
 // The old keys with a set in them: [{key, duty, job, text}].
 function oldMine(){
  const out=[];
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i),m=OLD_MINE.exec(key||'');if(!m)continue;
   const duty=m[1],job=m[2].toUpperCase();
   if(!core.supportedDuty(duty)||!core.supportedJob(job))continue;
   const text=storage.getItem(key);if(text)out.push({key,duty,job,text});
  }
  return out.sort((a,b)=>a.key<b.key?-1:1);
 }
 // The old 我的裝備 as a build: null when nothing in it can be worn.
 function mineBuild(o){
  const c=core.context({duty:o.duty,job:o.job}),pieces=model.readMine(c,o.text);
  if(!pieces||!c.slots.some(k=>pieces[k]?.gear))return null;
  const name='我的裝備（'+core.duties[o.duty][0]+'・'+core.profiles[o.job].name+'）';
  let extra=null;try{const p=JSON.parse(o.text);extra={panel:p.panel||{},prices:p.prices||{},gcd:p.gcd||''}}catch{}
  return {build:{...model.toBuild(c,pieces,name),tv:core.buildPatch({})},extra};
 }
 // Run once (first visit of a new page): each old 我的裝備 becomes one set, labelled 舊版搬來, not merged nor skipped,
 // also over the 80 limit; its target GCD becomes the duty-job preference, and the set the one looked at last. Sets
 // already in the list get src:null. {n} sets moved, or null when it was done before.
 function migrate(){
  if(migrated())return null;
  const rows=raw().map(e=>e&&typeof e==='object'&&e.build&&!('src' in e)?{...e,src:null}:e);
  const from={},moved=[];
  for(const o of oldMine()){
   const r=mineBuild(o);if(!r)continue;
   const e={id:id(),build:{...r.build,n:freeNameIn(rows,o.duty,o.job,r.build.n)},src:{k:'legacy',at:now()},rev:1,at:now(),legacy:{key:o.key,panel:r.extra?.panel||{},prices:r.extra?.prices||{}}};
   moved.push(e);from[o.key]={id:e.id,sig:hash(o.text)};
   if(r.extra?.gcd&&/^\d\.\d\d$/.test(String(r.extra.gcd)))setGcdPref(o.duty,o.job,String(r.extra.gcd));
   setLast(o.duty,o.job,e.id);
  }
  if(!store([...moved,...rows]))return null;
  write(KEY.migrated,{v:1,at:now(),n:moved.length,from});
  return {n:moved.length,over:Math.max(0,list().length-MAX)};
 }
 function freeNameIn(rows,d,j,name){
  const used=n=>rows.some(e=>e?.build?.d===d&&e.build.j===j&&e.build.n===n);
  if(!used(name))return name;let n=2;while(used(name+' #'+n))n++;return name+' #'+n;
 }
 // v1 is still up for two weeks and keeps writing the old keys: an old 我的裝備 changed there after the move, not asked
 // about yet, whose set is still in the list. [{key, id, name}] (asked once: resolveLegacy).
 function legacyChanges(){
  const m=migrated();if(!m)return [];
  const out=[];
  for(const [key,f] of Object.entries(m.from||{})){
   if(f.asked)continue;
   const text=storage.getItem(key),e=entry(f.id);
   if(!text||!e||hash(text)===f.sig)continue;
   out.push({key,id:f.id,name:e.build.n});
  }
  return out;
 }
 // 更新: the set takes the old key's pieces (as an unsaved edit would be saved over it); 略過: leave it. Never asked again.
 function resolveLegacy(key,take){
  const m=migrated(),f=m?.from?.[key];if(!f)return {error:'沒有這一筆。'};
  let r={};
  if(take){
   const mm=OLD_MINE.exec(key),o={key,duty:mm[1],job:mm[2].toUpperCase(),text:storage.getItem(key)||''};
   const b=mineBuild(o);if(!b)return {error:'舊版那份讀不出裝備。'};
   r=update(f.id,b.build);  // the name stays as storedif(r.error)return r;
  }
  m.from[key]={...f,asked:true,sig:hash(storage.getItem(key)||'')};write(KEY.migrated,m);
  return r;
 }

 return {VERSION,KEY,MAX,SRC,list,entry,forJob,srcLabel,fingerprint,freeName,add,update,rename,remove,undo,
  stored,adopt,forget,rekey,keepCopy,watch,
  drafts,draft,draftKey,newKey,putDraft,dropDraft,markWarned,stale,saveDraft,
  last,setLast,gcdPref,setGcdPref,migrated,migrate,legacyChanges,resolveLegacy};
}
root.BisBuilds={VERSION,create,KEY,MAX,SRC};
})(typeof window!=='undefined'?window:globalThis);
