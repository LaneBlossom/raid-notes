import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(query){
 const ps=sql.prepare(query);
 const bind=(...args)=>({
  first:async()=>ps.get(...args)||null,all:async()=>({results:ps.all(...args)}),
  run:async()=>{if(/^\s*SELECT\b/i.test(query))return {results:ps.all(...args)};const r=ps.run(...args);return {meta:{changes:Number(r.changes)}}}
 });
 return {bind,...bind()};
},batch:ps=>Promise.all(ps.map(p=>p.run()))};
const background=[],ctx={waitUntil(p){background.push(p)}};
async function call(M,path,who,data,status=200){
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{
  method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},
  body:data===undefined?undefined:JSON.stringify(data)
 }),{DB},ctx);
 const j=await r.json();
 assert.equal(r.status,status,JSON.stringify(j));return j;
}

const register=ign=>call('POST','/api/register',null,{prof:{ign,main:'騎士'}});
const owner=await register('Owner'),member=await register('Member'),other=await register('Other'),outsider=await register('Outsider');
const {id}=await call('POST','/api/pool/groups',owner,{name:'Raid group',raids:['necron']});
const state=who=>call('GET','/api/pool',who);
const code=(await state(owner)).groups[id].code;
for(const who of [member,other])await call('POST','/api/pool/join',who,{code});
const group='/api/pool/groups/'+id;
const localDay=new Date(Date.now()+86400000+28800000).toISOString().slice(0,10);
const planned={date:localDay,from:1200,raid:'necron',lu:[{uid:member.id,job:'騎士'},...Array(7).fill(null)]};
const create=()=>call('POST',group+'/sessions',owner,planned);
const {id:sid}=await create(),path=group+'/sessions/'+sid;
const act=(who,action,revision,status=200)=>call('PATCH',path,who,{action,revision},status);
const session=async who=>(await state(who)).groups[id].sess.find(s=>s.id===sid);
assert.equal((await session(owner)).started,null);
await act(member,'start',1,403);
await act(outsider,'start',1,404);
await act(owner,'finish',1,409);
await act(owner,'start',1);
const live=await session(member);
assert.equal(live.state,'lock');
assert.ok(live.started);
assert.equal(live.revision,2);
await act(owner,'start',1,409);
await act(member,'finish',2,403);
await act(owner,'cancel',2,409);
await act(owner,'lineup',2,409);
await call('POST',group+'/sessions',owner,planned,409);
await act(owner,'finish',2);
assert.equal((await session(owner)).state,'done');
assert.equal((await session(member)).state,'done');
assert.equal(await session(other),undefined);
await act(owner,'finish',3,404);
await create();
console.log('PASS: permissions, start/end, read-only after start, history privacy, slot released on finish');
