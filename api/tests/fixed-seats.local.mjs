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
  run:async()=>{const r=ps.run(...args);return {meta:{changes:Number(r.changes)}}}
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
const reg=(ign,main)=>call('POST','/api/register',null,{prof:{ign,main,world:'test'}});
const a=await reg('A','騎士'),b=await reg('B','戰士'),c=await reg('C','白魔法師');
const {id,code}=await call('POST','/api/teams',a,{name:'Test',raid:'ifrit'});
for(const [who,slot,job] of [[a,'MT','騎士'],[b,'ST','戰士'],[c,'H1','白魔法師']])
 await call('POST','/api/join',who,{code,slot,job,ign:slot});
assert.equal((await call('GET','/api/state',a)).teams[id].raid,'ifrit');
const move=(who,member,from,slot,withUid,status)=>call('PATCH','/api/teams/'+id+'/members/'+member.id,who,{from,slot,withUid},status);
const slots=async()=>Object.fromEntries((await call('GET','/api/state',a)).teams[id].members.map(m=>[m.uid,m.slot]));
await move(b,a,'MT','ST',b.id,403);
await move(a,b,'ST','H1',c.id,400);
await move(a,b,'ST','MT',null,409);
assert.deepEqual(await slots(),{[a.id]:'MT',[b.id]:'ST',[c.id]:'H1'});
await move(a,b,'ST','MT',a.id,200);
assert.deepEqual(await slots(),{[a.id]:'ST',[b.id]:'MT',[c.id]:'H1'});
await move(a,b,'ST','MT',a.id,409);
await move(a,c,'H1','H2',null,200);
assert.deepEqual(await slots(),{[a.id]:'ST',[b.id]:'MT',[c.id]:'H2'});
await move(a,c,'H2','SUB',null,200);
const support=(await call('GET','/api/state',a)).teams[id].members.find(m=>m.uid===c.id);
assert.deepEqual(support.covers,['H2']);
assert.equal(support.slot,'SUB');
await Promise.all(background);
console.log('PASS: fixed-team Extreme, leader only, swap, empty seat, no stale writes, and support coverage');
sql.close();
