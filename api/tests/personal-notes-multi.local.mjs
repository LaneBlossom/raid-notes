// 個人筆記同步（多份筆記批次 4）：nb<id>- 的名稱與所屬副本、份數／每日上限、錯誤代碼、舊行為不變。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const op=(query,params)=>{const ps=sql.prepare(query);return {first:async()=>ps.get(...params)??null,all:async()=>({results:ps.all(...params)}),run:async()=>({meta:{changes:Number(ps.run(...params).changes)}}),_run:()=>({meta:{changes:Number(ps.run(...params).changes)}})}};
const DB={prepare(q){return {...op(q,[]),bind:(...params)=>op(q,params)}},async batch(ps){return ps.map(p=>p._run())}};
const waits=[];const ctx={waitUntil(v){waits.push(v)}};
async function call(M,path,who,data,status=200){
 const r=await worker.fetch(new Request('http://127.0.0.1:8765'+path,{method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:data===undefined?undefined:JSON.stringify(data)}),{DB},ctx);
 const v=await r.json();assert.equal(r.status,status,M+' '+path+' '+JSON.stringify(v));return v;
}
const reg=ig=>call('POST','/api/register',null,{prof:{ign:ig,main:'學者'}});
const pay=t=>({custom:{v:1,notes:{a:t}},tpl:null});
const a=await reg('多份測試'),b=await reg('上限測試'),c=await reg('每日測試');

// 舊的頁面前綴筆記：照舊，不帶名稱
await call('PUT','/api/personal-notes/m1sb-',a,{base:0,payload:pay('第一份'),title:'不該存',page:'m1sb-'});
// nb 筆記：一定要說屬於哪個副本頁
await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:0,payload:pay('第二份')},400);
await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:0,payload:pay('第二份'),page:'nbx-'},400);
await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:0,payload:pay('第二份'),page:'M1SB-'},400);
await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:0,payload:pay('第二份'),page:'m1sb-',title:' 固定團A\u0007 MT '});
let list=(await call('GET','/api/personal-notes',a)).notes;
const first=list.find(n=>n.key==='m1sb-'),second=list.find(n=>n.key==='nbabcd1234-');
assert.equal(first.title,null);assert.equal(first.page,null);
assert.equal(second.title,'固定團A MT');assert.equal(second.page,'m1sb-');
let one=await call('GET','/api/personal-notes/nbabcd1234-',a);
assert.equal(one.title,'固定團A MT');assert.equal(one.page,'m1sb-');assert.equal(one.payload.custom.notes.a,'第二份');
// 改名跟內容一起走版本號；沒帶名稱就保留原本的
await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:1,payload:pay('第二份'),title:'固定團B'});
await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:2,payload:pay('改內容')});
one=await call('GET','/api/personal-notes/nbabcd1234-',a);assert.equal(one.title,'固定團B');assert.equal(one.rev,3);
// 舊版本寫入：409，訊息說要重新同步
const stale=await call('PUT','/api/personal-notes/nbabcd1234-',a,{base:1,payload:pay('舊的')},409);assert.match(stale.error,/重新同步/);assert.equal(stale.code,undefined);
// 別人看不到
await call('GET','/api/personal-notes/nbabcd1234-',b,undefined,404);

// 份數上限：有內容的 100 份；刪除紀錄不算；修改既有的永遠放行
const ins=sql.prepare('INSERT INTO personal_notes(uid,note_key,rev,payload,updated,page) VALUES(?,?,1,?,?,?)');
for(let i=0;i<99;i++)ins.run(b.id,'nbq'+String(i).padStart(5,'0')+'-','{"custom":{"v":1},"tpl":null}',Date.now(),'m1sb-');
await call('PUT','/api/personal-notes/m2sb-',b,{base:0,payload:pay('第 100 份')});
let full=await call('PUT','/api/personal-notes/m3sb-',b,{base:0,payload:pay('第 101 份')},409);
assert.equal(full.code,'notes_quota');assert.match(full.error,/100 份/);
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM personal_notes WHERE uid=? AND note_key=?').get(b.id,'m3sb-').n,0,'被擋下的不寫入');
await call('PUT','/api/personal-notes/m2sb-',b,{base:1,payload:pay('滿了也能改')});
await call('PUT','/api/personal-notes/nbq00000-',b,{base:1,payload:null});   // 刪掉一份
await call('PUT','/api/personal-notes/m3sb-',b,{base:0,payload:pay('空出位置')});
// 刪除紀錄重新寫入內容＝多一份：要算份數
full=await call('PUT','/api/personal-notes/nbq00000-',b,{base:2,payload:pay('復活')},409);assert.equal(full.code,'notes_quota');

// 每日新增 20 份
for(let i=0;i<20;i++)await call('PUT','/api/personal-notes/nbd'+String(i).padStart(5,'0')+'-',c,{base:0,payload:pay('n'+i),page:'m1sb-'});
const rate=await call('PUT','/api/personal-notes/nbd99999-',c,{base:0,payload:pay('第 21 份'),page:'m1sb-'},429);
assert.equal(rate.code,'notes_rate');assert.match(rate.error,/明天會自動補上/);
await call('PUT','/api/personal-notes/nbd00001-',c,{base:1,payload:pay('今天改既有的可以')});
await call('PUT','/api/personal-notes/nbd00002-',c,{base:1,payload:null});         // 刪除可以
await call('PUT','/api/personal-notes/nbd99998-',c,{base:0,payload:null});         // 刪除紀錄可以
assert.equal(sql.prepare('SELECT n FROM note_quota_daily WHERE uid=?').get(c.id).n,20);

// 清理：超過 180 天的刪除紀錄、3 天前的每日計數
sql.prepare('UPDATE personal_notes SET updated=1 WHERE uid=? AND note_key=?').run(c.id,'nbd00002-');
sql.prepare("INSERT INTO note_quota_daily(uid,day,n) VALUES(?,'2000-01-01',5)").run(c.id);
await call('PUT','/api/personal-notes/nbd00001-',c,{base:2,payload:pay('觸發清理')});
await Promise.all(waits);
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM personal_notes WHERE uid=? AND note_key=?').get(c.id,'nbd00002-').n,0);
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM note_quota_daily WHERE uid=? AND day='2000-01-01'").get(c.id).n,0);
console.log('personal notes: nb notes carry page/title, rename keeps rev, 100-note and 20-per-day limits with codes, edits and deletes always allowed, cleanup');
