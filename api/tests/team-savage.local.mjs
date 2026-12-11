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
const reg=(ign,main)=>call('POST','/api/register',null,{prof:{ign,main,world:'test'}});
const a=await reg('A','騎士'),b=await reg('B','戰士'),c=await reg('C','白魔法師');
const {id,code}=await call('POST','/api/teams',a,{name:'Test',raid:'ifrit'});
for(const [who,slot,job] of [[a,'MT','騎士'],[b,'ST','戰士'],[c,'H1','白魔法師']])
 await call('POST','/api/join',who,{code,slot,job,ign:slot});
assert.equal((await call('GET','/api/state',a)).teams[id].raid,'ifrit');

const base='/api/teams/'+id;
await call('PATCH',base,b,{raid:'m8s',savage:{tier:'m5',progress:'m8s'}},403);
await call('PATCH',base,a,{raid:'m8s',savage:{tier:'m9',progress:'m8s'}},400);
await call('PATCH',base,a,{raid:'m8s',savage:{tier:'m5',progress:'m8s'}});
assert.deepEqual((await call('GET','/api/state',b)).teams[id].savage,{tier:'m5',progress:'m8s'});
const conf={date:'2026-12-12',from:1200,to:1320};
await call('PUT',base+'/conf',a,{conf:[{...conf,floors:['m4s']}]},400);
await call('PUT',base+'/conf',a,{conf:[{...conf,floors:['m8s']}]});
let t=(await call('GET','/api/state',b)).teams[id];
assert.deepEqual(t.conf[0].floors,['m8s']);
await call('PATCH',base,a,{raid:'m8s',savage:{tier:'m5',progress:'clear'}});
t=(await call('GET','/api/state',b)).teams[id];
assert.equal(t.savage.progress,'clear');
const next={...conf,date:'2026-12-13',floors:['m7s','m5s']};
await call('PUT',base+'/conf',a,{conf:[t.conf[0],next]});
t=(await call('GET','/api/state',b)).teams[id];
assert.deepEqual(t.conf.map(c=>c.floors),[['m8s'],['m5s','m7s']]);
await call('PATCH',base,a,{raid:'ifrit',savage:null});
t=(await call('GET','/api/state',b)).teams[id];
assert.equal(t.savage,null);
assert.deepEqual(t.conf[0].floors,['m8s']);
const g1=await call('POST','/api/pool/groups',a,{name:'A',raids:['endsinger','zelenia']});
await call('PUT','/api/pool/progress',a,{got:{endsinger:true,zelenia:true},tot:{endsinger:8,zelenia:9}});
const g2=await call('POST','/api/pool/groups',a,{name:'B'});
await call('PUT','/api/pool/groups/'+g1.id+'/prefs',a,{interest:{necron:'need',notaraid:'help'}});
const pool=await call('GET','/api/pool',a);
assert.deepEqual(pool.groups[g1.id].raids,['endsinger','zelenia']);
assert.deepEqual(pool.users[a.id].prof.got,{endsinger:true,zelenia:true});
assert.deepEqual(pool.users[a.id].prof.tot,{endsinger:8,zelenia:9});
assert.equal(pool.groups[g1.id].interest[a.id].necron,'need');
assert.equal(pool.groups[g1.id].interest[a.id].notaraid,undefined);
assert.equal(pool.groups[g2.id].interest[a.id],undefined);
const join=await call('POST','/api/pool/join',b,{code:pool.groups[g1.id].code});
assert.equal(join.joined,true);
assert.equal((await call('POST','/api/pool/join',b,{code:pool.groups[g1.id].code})).joined,false);
console.log('PASS fixed tier, selected floors only, required permissions, isolated pool interests, first join flag');
