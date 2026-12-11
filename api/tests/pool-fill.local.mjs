import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(query){
 const ps=sql.prepare(query);
 const bind=(...args)=>({
  first:async()=>ps.get(...args)||null,all:async()=>({results:ps.all(...args)}),read:/^\s*SELECT\b/i.test(query),
  run:async()=>{const r=ps.run(...args);return {meta:{changes:Number(r.changes)}}}
 });
 return {bind,...bind()};
},batch:ps=>Promise.all(ps.map(p=>p.read?p.all():p.run()))};
const background=[],ctx={waitUntil(p){background.push(p)}};
async function call(M,path,who,data,status=200){
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{
  method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},
  body:data===undefined?undefined:JSON.stringify(data)
 }),{DB},ctx);
 const j=await r.json();
 if(status!==null)assert.equal(r.status,status,JSON.stringify(j));
 return status===null?{status:r.status,j}:j;
}
const reg=(ign,main='機工士',alts=[])=>call('POST','/api/register',null,{prof:{ign,main,alts,tp:'ST',world:'test'}});
const [owner,a,b,c,d,outsider]=await Promise.all([reg('Owner','騎士'),reg('A'),reg('B'),reg('C'),reg('D'),reg('E')]);
const date=new Date(Date.now()+86400000+8*3600000).toISOString().slice(0,10);
const root='/api/pool';
async function group(name,selfFill,people){
 const {id}=await call('POST',root+'/groups',owner,{name,raids:['necron'],selfFill});
 const {groups}=await call('GET',root,owner);
 for(const who of people)await call('POST',root+'/join',who,{code:groups[id].code});
 return id;
}
const g=await group('Review',false,[a,b,c,d]),auto=await group('Direct',true,[a,b,c,d]);
async function session(g,from){
 const {id}=await call('POST',root+'/groups/'+g+'/sessions',owner,
   {date,from,raid:'necron',lu:[{uid:owner.id,job:'騎士'},...Array(7).fill(null)]});
 return id;
}
const s=await session(g,1200),t=await session(auto,840);
const get=async (who,id=g,sid=s)=>(await call('GET',root,who)).groups[id].sess.find(x=>x.id===sid);
const change=(who,action,data,status=200,id=g,sid=s)=>call('PATCH',root+'/groups/'+id+'/sessions/'+sid,who,{action,...data},status);
const job='機工士';
await change(outsider,'fill',{revision:1,slot:6,job},404);
await change(a,'fill',{revision:1,slot:0,job},400);
assert.equal((await change(a,'fill',{revision:1,slot:6,job})).mode,'requested');
assert.deepEqual((await get(a)).fills,[{uid:a.id,slot:6,job}]);
assert.deepEqual((await get(b)).fills,[]);
assert.deepEqual((await get(owner)).fills,[{uid:a.id,slot:6,job}]);
assert.equal((await get(owner)).lu[6],null);
await change(b,'fill-approve',{revision:1,uid:a.id,slot:6,job},403);
await change(a,'fill-withdraw',{revision:1});
assert.deepEqual((await get(owner)).fills,[]);
await change(a,'fill',{revision:1,slot:6,job});
await change(c,'fill',{revision:1,slot:6,job});
await change(owner,'fill-reject',{revision:1,uid:c.id});
assert.deepEqual((await get(c)).fills,[]);
await change(c,'fill',{revision:1,slot:7,job});
await change(owner,'fill-approve',{revision:1,uid:a.id,slot:6,job});
assert.deepEqual((await get(a)).lu[6],{uid:a.id,job});
assert.equal((await get(a)).lu[0].uid,owner.id);
assert((await get(a)).ok.includes(a.id));
assert.equal((await call('GET',root,a)).users[a.id].prof.tp,'ST');
await change(a,'fill',{revision:2,slot:5,job},409);
await change(owner,'fill-approve',{revision:1,uid:c.id,slot:7,job},409);
await change(owner,'fill-approve',{revision:2,uid:c.id,slot:7,job});
const existing=await session(auto,1200+120);
await change(c,'fill',{revision:1,slot:6,job},200,auto,existing);
const x=await Promise.all([change(b,'fill',{revision:1,slot:6,job},null,auto,t),change(d,'fill',{revision:1,slot:6,job},null,auto,t)]);
assert.deepEqual(x.map(x=>x.status).sort(),[200,409]);
assert.equal(x.find(x=>x.status===200).j.mode,'joined');
const winner=(await get(owner,auto,t)).lu[6].uid,tw=winner===b.id?b:d;
assert((await get(owner,auto,t)).ok.includes(winner));
// Put a separate fixed-team booking in the same time window; rejected before either join or request.
const fixed=await call('POST','/api/teams',tw,{name:'Fixed time',raid:'m5s'});
await call('POST','/api/join',tw,{code:fixed.code,slot:'D1',job,ign:'Fixed'});
await call('PUT','/api/teams/'+fixed.id+'/conf',tw,{conf:[{date,from:1200,to:1320}]});
await change(tw,'fill',{revision:3,slot:5,job},409);
await Promise.all(background);
console.log('PASS: private request, withdraw/reject, owner approval, self-fill race, no displaced players, profile preference unchanged, conflict blocked');


const capRaids=['necron','ifrit','garuda','titan','levi','ramuh'];
await call('POST',root+'/groups',owner,{name:'Too many',raids:capRaids},400);
const settingsPath=root+'/groups/'+g+'/settings';
await call('PATCH',settingsPath,owner,{raids:capRaids.slice(0,5)});
await call('PATCH',settingsPath,owner,{raids:capRaids},400);
sql.prepare("UPDATE pool_groups SET settings=json_set(settings, '$.raids', json(?)) WHERE id=?").run(JSON.stringify(capRaids),g);
await call('PATCH',settingsPath,owner,{name:'Legacy name preserved'});
let legacy=(await call('GET',root,owner)).groups[g];
assert.deepEqual(legacy.raids,capRaids);
await call('PATCH',settingsPath,owner,{raids:[...capRaids.slice(0,5),'shiva']},400);
await call('PATCH',settingsPath,owner,{raids:capRaids.slice(1)});
legacy=(await call('GET',root,owner)).groups[g];
assert.deepEqual(legacy.raids,capRaids.slice(1));
console.log('PASS: group raid cap; legacy settings retained');


sql.close();
