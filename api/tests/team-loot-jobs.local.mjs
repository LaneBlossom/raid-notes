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
// 釤鐮客／蝰蛇劍士在全站都用這個譯名；實穿配裝的職業對照以前寫成「鐮刀士／毒蛇劍士」，這兩職存不進去
const reg=(ign,main)=>call('POST','/api/register',null,{prof:{ign,main,world:'test'}});
const a=await reg("A","騎士"),rp=await reg("R","釤鐮客"),vp=await reg("V","蝰蛇劍士");
const {id,code}=await call('POST','/api/teams',a,{name:'Loot jobs',raid:'m5s'});
for(const [who,slot,job] of [[a,'MT','騎士'],[rp,"D1","釤鐮客"],[vp,"D2","蝰蛇劍士"]])
 await call('POST','/api/join',who,{code,slot,job,ign:slot});
const profilePath='/api/teams/'+id+'/loot-profile/m5';
let rev=(await call('GET','/api/teams/'+id+'/loot/m5',a)).revision;
for(const [who,job,j] of [[rp,"釤鐮客","RPR"],[vp,"蝰蛇劍士","VPR"]]){
 const saved=await call('PUT',profilePath,who,{job,variant:0,revision:rev,build:{v:1,d:'cruiser',j,n:'test',g:'author',c:'',p:[[1,46651,[],null,'']]}});
 rev=saved.revision;
 assert.equal(saved.recommendation.builds[who.id].build.j,j);
}
await call("PUT",profilePath,rp,{job:'釤鐮客',variant:0,revision:rev,build:{v:1,d:'cruiser',j:'VPR',n:'test',g:'author',c:'',p:[[1,46651,[],null,'']]}},400);
await Promise.all(background);
console.log('PASS: Reaper and Viper builds save with the site-wide job names');
sql.close();
