// 我的配裝 帳號同步的前端（bis-sync.js）對真的 worker（api/worker.js＋bis-builds.js，記憶體 SQLite）：
// 兩台裝置（兩份 localStorage）同一個帳號，走過 arch README §2 的衝突表、第一次搬遷（名稱不合規、超過 80 套、dup）、
// 換帳號（另一個帳號的配裝、也存到這個帳號）、延後刪除（10 秒、離開頁面）、一個分頁一次、短連結（產生、同內容、關閉、410）。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';

const root=new URL('../../',import.meta.url);
// ---- the worker on an in-memory database (as api/tests/bis-sync.local.mjs)
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('api/schema.sql',root),'utf8'));
const op=(query,params)=>{const ps=()=>sql.prepare(query);
 return {first:async()=>ps().get(...params)??null,all:async()=>({results:ps().all(...params)}),run:async()=>({meta:{changes:Number(ps().run(...params).changes)}}),_run:()=>({meta:{changes:Number(ps().run(...params).changes)}})};};
const DB={prepare(q){return {...op(q,[]),bind:(...params)=>op(q,params)}},async batch(ps){sql.exec('BEGIN');try{const res=ps.map(p=>p._run());sql.exec('COMMIT');return res;}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,RN_ANALYTICS_SETUP:'only-for-automated-synthetic-tests'};
let pending=[];const ctx={waitUntil(v){pending.push(v)}};
const API='https://raid-notes-api.example';
let calls=[],bodies=[],offline=false;
async function F(url,init={}){
 if(offline)throw new TypeError('Failed to fetch');
 calls.push((init.method||'GET')+' '+url.slice(API.length));if(init.body)bodies.push(String(init.body));
 const r=await worker.fetch(new Request(url,{method:init.method||'GET',headers:{Origin:'https://laneblossom.github.io',...init.headers},body:init.body}),env,ctx);
 while(pending.length)await pending.shift();
 return r;
}
async function register(ign){
 const r=await F(API+'/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prof:{ign,main:'白魔法師'}})});
 const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return {id:j.id,code:j.code};
}

// ---- the front end (bis-core, bis-compare model, bis-builds, bis-sync) in a sandbox
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL,crypto:globalThis.crypto};
// The page's timers (schedule(): the round after a delete's 10 seconds, the round when the account has room again) run on
// the test clock: pass(dev, ms) lets that much time go by and fires what comes due, one round at a time.
const timers=new Map();let tid=0;
sandbox.setTimeout=(f,ms=0)=>{timers.set(++tid,{f,at:clock+ms});return tid};
sandbox.clearTimeout=id=>{timers.delete(id)};
sandbox.window=sandbox;
for(const f of ['bis-core.js','bis-compare.js','bis-builds.js','bis-sync.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sandbox,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),model=sandbox.BisCompareModel.create(core,data);
class Mem{constructor(o={}){this.m=new Map(Object.entries(o))}get length(){return this.m.size}key(i){return [...this.m.keys()][i]??null}
 getItem(k){return this.m.has(k)?this.m.get(k):null}setItem(k,v){this.m.set(k,String(v))}removeItem(k){this.m.delete(k)}}
let clock=1_700_000_000_000,seq=0;
// A device: its own storage, list and sync, signed in as `who` (null = signed out). Two tabs of a device share storage.
function device(who,st=new Mem(),tab){
 const d={who,st};
 d.B=sandbox.BisBuilds.create({core,model,storage:st,now:()=>clock,newId:()=>'0f1e2d3c-'+String(++seq).padStart(4,'0')+'-4abc-8def-0123456789ab'});
 d.S=sandbox.BisSync.create({builds:d.B,core,session:()=>d.who,apiRoot:()=>API,storage:st,fetch:F,now:()=>clock,tab,pageBase:()=>'https://laneblossom.github.io/raid-notes/bis-compare.html'});
 return d;
}
// A real set of the page (a built-in preset as a build code), so the worker's validation is the real one.
const presets=Object.keys(core.duties).filter(d=>(core.presetsFor(d).WHM||[]).length);
function preset(i=0,n='白魔 BiS'){
 const duty=presets[i%presets.length],c=core.context({duty,job:'WHM',reference:{kind:'preset',index:0}});
 return model.toBuild(c,c.referenceGearDraft({allowExample:false}).pieces,n);
}
const names=d=>d.B.list().map(e=>e.build.n).sort();
const one=(d,n)=>d.B.list().find(e=>e.build.n===n);
const tick=ms=>{clock+=ms};
async function pass(dev,ms){
 const end=clock+ms;
 for(let n=0;n<20;n++){
  const due=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;
  timers.delete(due[0]);clock=Math.max(clock,due[1].at);due[1].f();
  await new Promise(r=>setTimeout(r,10));for(let i=0;i<400&&dev.S.busy();i++)await new Promise(r=>setTimeout(r,5));
 }
 clock=Math.max(clock,end);
}
const same=(a,b,m)=>assert.equal(JSON.stringify(a),JSON.stringify(b),m);

// a build that the worker accepts (checked once)
const sample=preset(0);
assert.ok(sample&&sample.p.length,'a preset build to work with');
const other=()=>{const b=JSON.parse(JSON.stringify(sample));b.p=b.p.slice(0,-1);return b};   // different content

// ======== 1. first login on a browser with sets: the card's move (names to change wait; the rest go up)
const A=await register('同步一號'),B2=await register('同步二號');
const d1=device(null);
assert.equal(d1.S.status().mode,'out');
d1.B.add({...sample},{name:'團練用'});
d1.B.add(other(),{name:'備用'});
// an old name with a web address (kept from before the rule): it is not uploaded until renamed
{const rows=JSON.parse(d1.st.getItem(d1.B.KEY.saved));rows.push({id:'0f1e2d3c-9999-4abc-8def-0123456789ab',build:{...preset(1),n:'看 bit.ly/x 這套'},src:null,rev:1,at:clock});d1.st.setItem(d1.B.KEY.saved,JSON.stringify(rows))}
d1.who=A;
let st=d1.S.status();
assert.equal(st.mode,'move','signed in, not moved yet: the card');
assert.equal(st.n,3);assert.equal(st.rename.length,1,'one name to change first');
calls=[];
let mv=await d1.S.move();
assert.equal(mv.added,2,JSON.stringify(mv));assert.equal(mv.skipped.name,1,'the address name waits');
assert.ok(calls.includes('POST /api/bis-builds/import'),'one import, not one PUT per set');
assert.ok(!bodies.some(b=>b.includes('bit.ly')),'a name to change is not sent at all');
st=d1.S.status();assert.equal(st.mode,'on');same(st.waiting.name,['0f1e2d3c-9999-4abc-8def-0123456789ab']);
assert.equal(d1.S.badge('0f1e2d3c-9999-4abc-8def-0123456789ab'),'name');
// renamed: it goes up with the next round
assert.ok(d1.B.rename('0f1e2d3c-9999-4abc-8def-0123456789ab','看這套').entry);
await d1.S.run();
assert.equal(d1.S.status().waiting.name,undefined,'renamed: uploaded');
assert.equal(Number(sql.prepare("SELECT COUNT(*) AS n FROM rn_bis_builds WHERE uid=? AND build IS NOT NULL").get(A.id).n),3);

// ======== 2. a second device: nothing to move, the account's sets come down
const d2=device(A);
assert.equal(d2.S.status().n,0);
await d2.S.start();
same(names(d2),names(d1),'second device has the same sets');
assert.equal(d2.S.status().mode,'on');

// ======== 3. the conflict table
// 3a same content on both (nothing to do)
calls=[];await d1.S.run();await d2.S.run();
assert.ok(!calls.some(c=>c.startsWith('PUT')),'no change: nothing is sent '+calls);
// 3b only the name changed there: the name comes here, no copy
const idT=one(d1,'團練用').id;
d2.B.rename(idT,'團練用 v2');await d2.S.run();await d1.S.run();
assert.ok(one(d1,'團練用 v2'),'renamed on the other device: renamed here');
assert.equal(d1.B.list().length,3,'no copy for a rename');
// 3c both changed the content: both kept, this device's as 「（這台的版本）」
{const e=one(d1,'團練用 v2');const b1=other();b1.d=e.build.d;d1.B.update(idT,{...e.build,p:e.build.p.slice(1)})}
{const e=one(d2,'團練用 v2');d2.B.update(idT,{...e.build,p:e.build.p.slice(2)})}
await d2.S.run();tick(1000);await d1.S.run();
const copy=d1.B.list().find(e=>e.build.n.endsWith('（這台的版本）'));
assert.ok(copy,'this device\'s version kept as a new set: '+names(d1));
assert.equal(copy.build.n,'團練用 v2（這台的版本）');
assert.equal(d1.S.badge(copy.id),'conflict');
same(d1.S.status().conflicts,[copy.id]);
assert.equal(one(d1,'團練用 v2').build.p.length,sample.p.length-2,'the set itself has the account\'s content');
await d1.S.run();await d2.S.run();
assert.ok(d2.B.list().some(e=>e.build.n==='團練用 v2（這台的版本）'),'the copy reaches the other device too');
// saving or renaming the copy clears the mark
d1.B.rename(copy.id,'團練用 這台');assert.equal(d1.S.badge(copy.id),'');
await d1.S.run();await d2.S.run();
// 3d renamed here, content changed there: their content, this name
const idB=one(d1,'備用').id;
d1.B.rename(idB,'備用改名');
{const e=one(d2,'備用');d2.B.update(idB,{...e.build,p:e.build.p.slice(1)})}
await d2.S.run();await d1.S.run();
assert.equal(one(d1,'備用改名')?.build.p.length,other().p.length-1,'their content, this name');
assert.ok(!d1.B.list().some(e=>e.build.n.includes('備用（這台')),'no copy');
await d1.S.run();await d2.S.run();
assert.ok(one(d2,'備用改名'),'the name goes up');
// 3e changed here, deleted there: kept as a new set, the old id not brought back
const idK=one(d1,'看這套').id;
{const t=d2.B.remove(idK);assert.ok(t)}
await d2.S.run();tick(11000);await d2.S.run();
{const e=one(d1,'看這套');d1.B.update(idK,{...e.build,p:e.build.p.slice(1)})}
await d1.S.run();
assert.ok(!d1.B.entry(idK),'the deleted id is not brought back');
assert.ok(one(d1,'看這套（這台的版本）'),'this device\'s change kept as a new set');
// 3f deleted here, changed there: not deleted, theirs comes back with a note
await d1.S.run();await d2.S.run();
const idX=one(d1,'看這套（這台的版本）').id;
d1.B.remove(idX);await d1.S.run();
{const e=d2.B.entry(idX);d2.B.update(idX,{...e.build,p:e.build.p.slice(1)})}
await d2.S.run();
tick(11000);await d1.S.run();
assert.ok(d1.B.entry(idX),'changed on the other device: not deleted');
assert.ok(d1.S.status().notes.some(n=>n.includes('另一台剛改過，所以沒有刪')),JSON.stringify(d1.S.status().notes));
// unchanged there, deleted here: deleted after the 10 seconds, not before
await d1.S.run();await d2.S.run();
d1.B.remove(idX);
calls=[];await d1.S.run();
assert.ok(!calls.some(c=>c.startsWith('PUT')),'within 10 seconds (復原): not sent yet');
tick(11000);await d1.S.run();
assert.ok(calls.some(c=>c==='PUT /api/bis-builds/'+idX),'after 10 seconds: the delete goes up');
await d2.S.run();assert.ok(!d2.B.entry(idX),'and the other device drops it');
// 復原 within 10 seconds: nothing sent, nothing lost
{const id=d1.B.list()[0].id,t=d1.B.remove(id);await d1.S.run();d1.B.undo(t);tick(11000);calls=[];await d1.S.run();
 assert.ok(!calls.some(c=>c.startsWith('PUT')),'undone: no delete sent');assert.ok(d1.B.entry(id))}
// leaving the page: a waiting delete goes at once
{const id=d1.B.list()[0].id;d1.B.remove(id);calls=[];d1.S.flush();await new Promise(r=>setTimeout(r,20));
 assert.ok(calls.includes('PUT /api/bis-builds/'+id),'pagehide sends the delete');
 tick(11000);await d1.S.run();await d2.S.run();assert.ok(!d2.B.entry(id),'deleted on the other device')}

// ======== 4. one tab at a time
{const t2=device(A,d1.st,'tab-two');
 d1.st.setItem('rn.bischeck.sync.lock',JSON.stringify({tab:'someone',at:clock}));
 assert.equal(await t2.S.run(),null,'another tab holds the lock');
 tick(21000);assert.ok(await t2.S.run(),'an old lock is taken over')}

// ======== 5. another account on the same browser
d1.who=B2;
st=d1.S.status();
assert.equal(st.mode,'move');assert.equal(st.n,0,'account A\'s sets are not this account\'s to move');
assert.ok(st.others.length>0);
await d1.S.start();
assert.equal(d1.S.status().mode,'on','nothing to move: bound by itself');
const theirs=d1.B.list()[0];
assert.equal(d1.S.badge(theirs.id),'other');
calls=[];await d1.S.run();assert.ok(!calls.some(c=>c.startsWith('PUT')||c.startsWith('POST')),'never uploaded by itself');
const also=await d1.S.alsoSave([theirs.id]);
assert.equal(also.added,1,JSON.stringify(also));
assert.equal(d1.S.badge(theirs.id),'','now in this account too');
// a set in both accounts deleted while signed in as B: not deleted from A
d1.B.remove(theirs.id);tick(11000);await d1.S.run();
d1.who=A;await d1.S.run();tick(11000);await d1.S.run();
assert.equal(sql.prepare('SELECT build IS NULL AS gone FROM rn_bis_builds WHERE uid=? AND id=?').get(A.id,theirs.id).gone,0,'not deleted from account A');
d1.who=B2;

// ======== 6. over 80 on the first move, and dup
{const A3=await register('同步三號'),d3=device(null);
 const base=d3.B.add({...sample},{name:'重複的'}).entry;
 for(let i=0;i<81;i++){const b=JSON.parse(JSON.stringify(sample));b.c=(2.3+i/1000).toFixed(2);b.p=b.p.slice(0,1+(i%b.p.length));
  const rows=JSON.parse(d3.st.getItem(d3.B.KEY.saved));rows.push({id:'0f1e2d3c-'+String(5000+i).padStart(4,'0')+'-4abc-8def-0123456789ab',build:{...b,n:'第'+i+'套',c:'2.'+String(i).padStart(2,'0')},src:null,rev:1,at:clock});d3.st.setItem(d3.B.KEY.saved,JSON.stringify(rows))}
 // the account already has the same content as 「重複的」 under another id
 const pre=device(A3);await pre.S.start();pre.B.add({...sample},{name:'雲端那套'});await pre.S.run();
 d3.who=A3;
 const r=await d3.S.move();
 assert.ok(r.dup>=1,'the same content: one set, the account\'s id '+JSON.stringify(r));
 assert.ok(!d3.B.entry(base.id),'the local id gave way to the account\'s');
 assert.ok((r.skipped.quota||0)>0,'over 80: shown as waiting '+JSON.stringify(r));
 assert.ok(d3.S.status().waiting.quota?.length>0);
 assert.equal(Number(sql.prepare("SELECT COUNT(*) AS n FROM rn_bis_builds WHERE uid=? AND build IS NOT NULL").get(A3.id).n),80);
}

// ======== 6b. both changed, but this device already has 80 sets: no copy can be made, so nothing is overwritten
{const A4=await register('同步四號'),e1=device(null);
 const rows=[];for(let i=0;i<80;i++){const b=JSON.parse(JSON.stringify(sample));b.p=b.p.slice(0,1+(i%b.p.length));rows.push({id:'0f1e2d3c-'+String(7000+i).padStart(4,'0')+'-4abc-8def-0123456789ab',build:{...b,n:'滿的第'+i+'套',c:'2.'+String(i).padStart(2,'0')},src:null,rev:1,at:clock})}
 e1.st.setItem(e1.B.KEY.saved,JSON.stringify(rows));e1.who=A4;
 assert.equal((await e1.S.move()).added,80);
 const e2=device(A4);await e2.S.start();assert.equal(e2.B.list().length,80);
 const id=rows[0].id;
 {const e=e2.B.entry(id);e2.B.update(id,{...e.build,c:'2.99'})}await e2.S.run();
 {const e=e1.B.entry(id);e1.B.update(id,{...e.build,c:'2.98'})}tick(1000);await e1.S.run();
 assert.equal(e1.B.entry(id).build.c,'2.98','no copy possible: this device\'s version is not overwritten');
 assert.equal(e1.B.list().length,80);
 assert.ok(e1.S.status().notes.some(n=>n.includes('沒辦法另存這台的版本')),JSON.stringify(e1.S.status().notes));
}

// ======== 6c. the account is full (80): a new set is tried once (409), then not again until the account has room
// (a delete here, a delete seen from another device, or a day later). Every 409 is a red line in the console.
// How it happens (release plan launch6 item 4): this device deletes one, another device adds one (80 again), and this
// device saves a new set before it has the other device's (its own list is full too, so that one cannot come down).
const del=async(dev,id)=>{dev.B.remove(id);await dev.S.run();tick(11000);await dev.S.run()};   // seen missing, then sent after 10 s
const fullWithWaiting=async(name,base)=>{const uid=await register(name),g=device(null),rows=[];
 for(let i=0;i<80;i++){const b=JSON.parse(JSON.stringify(sample));b.p=b.p.slice(0,1+(i%b.p.length));rows.push({id:'0f1e2d3c-'+String(base+i).padStart(4,'0')+'-4abc-8def-0123456789ab',build:{...b,n:name+'第'+i+'套',c:'2.'+String(i).padStart(2,'0')},src:null,rev:1,at:clock})}
 g.st.setItem(g.B.KEY.saved,JSON.stringify(rows));g.who=uid;assert.equal((await g.S.move()).added,80);
 await del(g,rows[0].id);
 const g2=device(uid);await g2.S.start();g2.B.add(other(),{name:name+'另一台補的',force:true});await g2.S.run();
 const extra=g.B.add(other(),{name:name+'新的一套',force:true}).entry;assert.ok(extra,'this device has room for one');
 calls=[];await g.S.run();
 return {uid,g,g2,rows,extra};
};
const puts=()=>calls.filter(c=>c.startsWith('PUT ')).length;
{const {uid,g,g2,rows,extra}=await fullWithWaiting('滿了一號',8000);
 assert.equal(puts(),1,'the new set is tried once: '+calls.join(' | '));
 same(g.S.status().waiting.quota,[extra.id]);
 calls=[];for(let i=0;i<3;i++){tick(60000);await g.S.run()}
 assert.equal(puts(),0,'still full: no request for it, so no 409 in the console: '+calls.join(' | '));
 assert.equal(g.S.badge(extra.id),'quota','the row still says 先存在這台（帳號已滿）');
 // a delete from another device frees a place: the next round sees it and sends the waiting set
 await del(g2,rows[1].id);
 calls=[];await g.S.run();
 assert.ok(!g.S.status().waiting.quota,'sent once there is room: '+JSON.stringify(g.S.status().waiting)+' '+calls.join(' | '));
 assert.equal(sql.prepare('SELECT build IS NOT NULL AS here FROM rn_bis_builds WHERE uid=? AND id=?').get(uid.id,extra.id)?.here,1,'the new set is in the account');
 // full again: a day later it is tried once more even without a delete seen (the account may have changed unseen)
 const more=g.B.add(other(),{name:'又一套',force:true}).entry;calls=[];await g.S.run();
 assert.equal(puts(),1,'full again: '+calls.join(' | '));same(g.S.status().waiting.quota,[more.id]);
 calls=[];await g.S.run();assert.equal(puts(),0,'and not tried again');
 tick(86400000);calls=[];await g.S.run();assert.equal(puts(),1,'one try a day later: '+calls.join(' | '));
 calls=[];await g.S.run();assert.equal(puts(),0,'still full that day: not again');
 // a delete made here makes room: the waiting set goes by itself, nothing else done (no reload, no other change).
 // The page starts a round on the change (B.watch → schedule); here that round is run as the page would, then only time passes.
 g.B.remove(rows[2].id);await g.S.run();
 calls=[];await pass(g,12000);
 assert.ok(calls.some(c=>c==='PUT /api/bis-builds/'+rows[2].id),'the delete went after its 10 seconds: '+calls.join(' | '));
 assert.ok(!g.S.status().waiting.quota,'a delete here makes room: '+JSON.stringify(g.S.status().waiting));
 assert.equal(sql.prepare('SELECT build IS NOT NULL AS here FROM rn_bis_builds WHERE uid=? AND id=?').get(uid.id,more.id)?.here,1);
}

// ======== 6d. a set account A could not send (full) is on this browser when account B signs in for the first time:
// the card counts it with this browser's sets, and says where it comes from (st.from), not as saved signed out.
{const {g,extra}=await fullWithWaiting('滿了二號',8200),B6=await register('第二帳號');
 same(g.S.status().waiting.quota,[extra.id]);
 const A6=g.who;g.who=B6;
 const st=g.S.status();
 assert.equal(st.mode,'move');assert.equal(st.n,1);
 same(st.from,{quota:1},'the card knows it was account A\'s, not saved signed out');
 const r=await g.S.move();assert.equal(r.added,1);
 g.who=A6;
 assert.ok(!g.S.status().waiting.quota,'back on A, before a round: not shown as A\'s 「先存在這台（帳號已滿）」');
 await g.S.run();
 assert.equal(JSON.parse(g.st.getItem(g.S.KEY))[A6.id].waiting[extra.id],undefined,'A\'s record no longer waits for it');
 assert.ok(!g.S.status().waiting.quota,'back on A: it is B\'s now, not 「先存在這台（帳號已滿）」 '+JSON.stringify(g.S.status().waiting));
 assert.equal(g.S.badge(extra.id),'other');
}

// ======== 6e. 40 new sets a day (429 bis_rate): tried once, then not again that day (Taiwan day, as the worker counts);
// the first round of the next day sends them.
{const uid=await register('今天滿了'),g=device(uid);await g.S.start();
 const rows=JSON.parse(g.st.getItem(g.B.KEY.saved)||'[]');
 for(let i=0;i<42;i++){const b=JSON.parse(JSON.stringify(sample));b.p=b.p.slice(0,1+(i%b.p.length));rows.push({id:'0f1e2d3c-'+String(8400+i).padStart(4,'0')+'-4abc-8def-0123456789ab',build:{...b,n:'一天第'+i+'套',c:'2.'+String(i).padStart(2,'0')},src:null,rev:1,at:clock})}
 g.st.setItem(g.B.KEY.saved,JSON.stringify(rows));
 const twMs=(clock+8*3600000)%86400000;tick(86400000-twMs+3600000);   // 01:00 Taiwan time, so the day does not turn by itself
 calls=[];await g.S.run();
 assert.equal(puts(),41,'40 go up, the 41st is answered 429 once: '+puts());
 assert.equal(g.S.status().waiting.rate?.length,2,JSON.stringify(g.S.status().waiting));
 calls=[];for(let i=0;i<3;i++){tick(3600000);await g.S.run()}
 assert.equal(puts(),0,'the same day: no request, no 429 in the console: '+calls.join(' | '));
 assert.equal(g.S.badge(rows[41].id),'rate','the row says 先存在這台（明天補上）');
 tick(19*3600000);calls=[];await g.S.run();                     // 23:00 Taiwan time: still the same day
 assert.equal(puts(),0,'23:00 is still today');
 tick(2*3600000);sql.prepare('DELETE FROM rn_bis_quota_daily WHERE uid=?').run(uid.id);   // 01:00 the next day (the worker's count is by its own clock)
 calls=[];await g.S.run();
 assert.equal(puts(),2,'the next day: both go: '+calls.join(' | '));
 assert.ok(!g.S.status().waiting.rate,JSON.stringify(g.S.status().waiting));
}

// ======== 7. offline: nothing lost, the status says so
{offline=true;d2.B.add(other(),{name:'離線存的'});const r=await d2.S.run();offline=false;
 assert.equal(r,null);assert.match(d2.S.status().msg,/連不上伺服器.*這台的配裝都還在/);
 await d2.S.run();assert.equal(d2.S.status().msg,'','back online: synced');}

// every change of the list is heard (the pages start a round from it): add, rename, delete, undo
{let heard=0;d2.B.watch(()=>heard++);const r=d2.B.add(other(),{name:'聽得到',force:true});d2.B.rename(r.entry.id,'聽得到 2');const t=d2.B.remove(r.entry.id);d2.B.undo(t);
 assert.equal(heard,4,'add, rename, delete and undo are each heard: '+heard);d2.B.watch(null)}

// ======== 8. short links
{d1.who=null;
 assert.match((await d1.S.share(sample)).error,/登入後才能產生短連結/);
 d1.who=A;
 const s1=await d1.S.share({...sample,n:'分享的'});
 assert.match(s1.id,/^[A-Za-z0-9]{8}$/);assert.equal(s1.url,'https://laneblossom.github.io/raid-notes/s/?'+s1.id);
 const s2=await d1.S.share({...sample,n:'分享的'});assert.equal(s2.id,s1.id);assert.ok(s2.existing,'the same set: the same link');
 assert.match((await d1.S.share({...sample,n:'看 x.com'})).error,/配裝名稱不能包含網址/);
 const list=await d1.S.shares();assert.ok(list.shares.some(s=>s.id===s1.id&&s.name==='分享的'));
 const open=await sandbox.BisSync.openShare(s1.id,{apiRoot:()=>API,fetch:F});assert.equal(open.build.n,'分享的');
 assert.ok((await d1.S.closeShare(s1.id)).ok);
 const gone=await sandbox.BisSync.openShare(s1.id,{apiRoot:()=>API,fetch:F});
 assert.equal(gone.closed,true);assert.equal(gone.error,'這則分享已關閉');
 const none=await sandbox.BisSync.openShare('Zz9Zz9Zz',{apiRoot:()=>API,fetch:F});assert.equal(none.error,'連結不存在或已關閉');
 assert.equal((await sandbox.BisSync.openShare('../x',{apiRoot:()=>API,fetch:F})).error,'連結不存在或已關閉');
}
console.log('bis-sync front: move (name/quota/dup), conflict table, deferred delete, lock, other account, offline, short links, full account (no repeat 409), a set another account could not send, 40 a day (no repeat 429) PASS');
