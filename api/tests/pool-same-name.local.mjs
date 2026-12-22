// 揪團邀請第一次加入：群組裡已經有同名（不分大小寫、去頭尾空白）的成員時，先回 409 same-name，不建帳號；
// 前端問「你以前加入過嗎？」，回答「不是我」才帶 sameName:true 建帳號（站主 2026-12-22：從源頭減少重複帳號）。
// 和 pool-fill.local.mjs 一樣用 node:sqlite 的記憶體資料庫直接呼叫 worker，不連 wrangler、不碰正式 D1。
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
const ctx={waitUntil(){}};
async function call(M,path,who,data){
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{
  method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},
  body:data===undefined?undefined:JSON.stringify(data)
 }),{DB},ctx);
 return {status:r.status,j:await r.json()};
}
const count=t=>Number(sql.prepare('SELECT count(*) n FROM '+t).get().n);
const owner=(await call('POST','/api/register',null,{prof:{ign:'Owner',main:'騎士'}})).j;
const g=(await call('POST','/api/pool/groups',owner,{name:'同名測試',raids:['necron']})).j;
const invite=(await call('GET','/api/pool',owner)).j.groups[g.id].code;
const join=(ign,extra={})=>call('POST','/api/pool/invite/register',null,{invite,ign,main:'機工士',...extra});

// 第一個 Alice：群組裡沒有同名，直接建
let r=await join('Alice');
assert.equal(r.status,200,JSON.stringify(r.j));
const users0=count('users'),members0=count('pool_members');

// 同名（大小寫、空白不同也算）：409 same-name，帳號和成員都不能多
for(const name of ['Alice','alice',' ALICE ']){
 r=await join(name);
 assert.equal(r.status,409,name+'：'+JSON.stringify(r.j));
 assert.equal(r.j.code,'same-name',name);
 assert.equal(count('users'),users0,name+'：回答前不能建帳號');
 assert.equal(count('pool_members'),members0,name+'：回答前不能加入群組');
}
// 團主的名字也算
r=await join('owner');assert.equal(r.status,409);assert.equal(r.j.code,'same-name');

// 回答「不是我」：帶 sameName:true 才建
r=await join('Alice',{sameName:true});
assert.equal(r.status,200,JSON.stringify(r.j));
assert.equal(count('users'),users0+1);assert.equal(count('pool_members'),members0+1);

// 不同名字照常；sameName 不是 true（例如字串）不算回答過
assert.equal((await join('Bob')).status,200);
assert.equal((await join('Bob',{sameName:'true'})).status,409);

// 別的群組有同名不影響這個群組
const g2=(await call('POST','/api/pool/groups',owner,{name:'另一群',raids:['necron']})).j;
const invite2=(await call('GET','/api/pool',owner)).j.groups[g2.id].code;
assert.equal((await call('POST','/api/pool/invite/register',null,{invite:invite2,ign:'Alice',main:'機工士'})).status,200,'Alice 只在第一群；另一群沒有同名，照常加入');
console.log('pool-same-name: ok (同名先回 409 same-name 不建帳號、大小寫與空白都算、sameName:true 才建、只看同一群組)');
