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
const a=await reg('A','騎士'),b=await reg('B','機工士'),c=await reg('C','白魔法師'),outside=await reg('Other','戰士');
const {id,code}=await call('POST','/api/teams',a,{name:'Loot test',raid:'m5s'});
for(const [who,slot,job] of [[a,'MT','騎士'],[b,'D3','機工士'],[c,'H1','白魔法師']])
 await call('POST','/api/join',who,{code,slot,job,ign:slot});
await call('PATCH','/api/teams/'+id,a,{deps:[b.id]});
const path='/api/teams/'+id+'/loot/';
const put=(who,rev,entries,status=200,tier='m5')=>call('PUT',path+tier,who,{revision:rev,entries},status);
const r={id:'drop-123',week:1,floor:1,item:'耳環箱',plan:b.id,got:'',note:''};
const n={id:'drop-124',week:1,floor:4,item:'武器箱',plan:'',got:b.id,note:''};
await call('GET',path+'m5',outside,undefined,404);
assert.equal((await call('GET',path+'m5',c)).canEdit,false);
await put(c,0,[r],403);
const first=await put(b,0,[r,n]);
assert.equal(first.revision,1);
assert.equal(first.entries[0].planName,'D3');
assert.equal(first.entries[0].got,'');
assert.equal(first.entries[1].gotName,'D3');
await put(a,0,[r],409);
await put(a,1,[{...r,got:outside.id}],400);
await call('PATCH','/api/teams/'+id,a,{raid:'m8s'});
assert.equal((await call('GET',path+'m5',a)).entries.length,2);
assert.equal((await call('GET',path+'m9',a)).entries.length,0);
await call('DELETE','/api/teams/'+id+'/members/'+b.id,b);
const second=await put(a,1,[{...first.entries[0],note:'保留原本預定'}, first.entries[1]]);
assert.equal(second.entries[1].gotName,'D3');
assert.equal(second.entries[0].planName,'D3');
assert.equal(second.revision,2);
assert.equal((await call('GET',path+'m5',c)).entries.length,2);
await Promise.all(background);
console.log('PASS: team member visibility, leader/deputy editing, stale save rejection, same-tier sharing, separate tiers, planned vs received, former member names preserved');
const profilePath='/api/teams/'+id+'/loot-profile/m5';
const build={v:1,d:'cruiser',j:'WHM',n:'test',g:'author',c:'',p:[[1,46651,[],null,'']]};
await call('PUT',profilePath,outside,{job:'戰士',variant:0,revision:2},404);
await call('PUT',profilePath,c,{job:'騎士',variant:0,revision:2},400);
await call('PUT',profilePath,c,{job:'白魔法師',variant:0,revision:1},409);
await call('PUT',profilePath,c,{job:'白魔法師',variant:0,revision:2,build:{...build,p:[[1,0,[],null,'']]}},400);
const own=await call('PUT',profilePath,c,{job:'白魔法師',variant:1,revision:2,build});
assert.equal(own.canEdit,false);
assert.deepEqual(own.entries,second.entries);
assert.equal(own.recommendation.profiles[c.id].variant,1);
assert.equal(own.recommendation.builds[c.id].build.n,'團隊實穿');
const leaderSaved=await call('PUT',path+'m5',a,{revision:3,entries:second.entries,recommendation:{firstClear:[1,null,null,null],teamDps:null,gains:{}}});
assert.equal(leaderSaved.recommendation.builds[c.id].build.j,'WHM');
await call('PUT',profilePath,c,{job:'白魔法師',variant:null,revision:4,build:null});
const current=await call('GET',path+'m5',a);
assert.equal(current.recommendation.builds[c.id],undefined);
assert.equal(current.recommendation.profiles[c.id].variant,1);
assert.deepEqual(current.entries,second.entries);
console.log('PASS: self-only goals, snapshot publish/revoke, no loot mutations, leader save preserves snapshots');
sql.close();
