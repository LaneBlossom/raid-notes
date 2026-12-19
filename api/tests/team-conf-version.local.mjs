// 固定團場次的版本檢查：前端帶 base（上次載入的場次），和現在不一樣就回 409、不覆蓋，
// 也不會對 Discord 發「取消」；以及空位算缺人（不會再顯示 8/8）。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
// 看板只列「本週」（週二到下週一）。場次排在今天之後 2～4 天，週日、週一跑會落到下週，看板就寫「還沒確定」。
// 所以把現在固定在週三中午（台灣），結果不隨哪天跑而變。RN_TEST_NOW 可以換別天重現。
const FIXED_NOW=Date.parse(process.env.RN_TEST_NOW||'2026-12-16T04:00:00Z');
Date.now=()=>FIXED_NOW;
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
let background=[];const ctx={waitUntil(p){background.push(p)}};
const settle=async()=>{const b=background;background=[];await Promise.all(b)};
// Discord 只在記憶體裡接住，不連外
const posts=[];
globalThis.fetch=async(url,init)=>{posts.push({url:String(url),body:String(init?.body||'')});return new Response(JSON.stringify({id:'1'}),{status:200,headers:{'Content-Type':'application/json'}})};
async function call(M,path,who,data,status=200){
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{
  method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},
  body:data===undefined?undefined:JSON.stringify(data)
 }),{DB},ctx);
 const j=await r.json();
 assert.equal(r.status,status,JSON.stringify(j));return j;
}
const reg=(ign,main)=>call('POST','/api/register',null,{prof:{ign,main,world:'test'},avail:{weekly:Object.fromEntries([0,1,2,3,4,5,6].map(k=>[k,{on:true,from:1140,to:1380}])),ov:{}}});
const a=await reg('A','騎士'),b=await reg('B','戰士'),c=await reg('C','白魔法師');
const {id,code}=await call('POST','/api/teams',a,{name:'Test',raid:'ifrit'});
for(const [who,slot,job] of [[a,'MT','騎士'],[b,'ST','戰士'],[c,'H1','白魔法師']])
 await call('POST','/api/join',who,{code,slot,job,ign:slot});
const day=k=>new Date(Date.now()+8*3600e3+k*86400e3).toISOString().slice(0,10);
const sat={date:day(2),from:1200,to:1320},sun={date:day(3),from:1200,to:1320},mon={date:day(4),from:1200,to:1320};
const confOf=async()=>(await call('GET','/api/state',a)).teams[id].conf;
await call('PUT','/api/teams/'+id+'/discord',a,{url:'https://discord.com/api/webhooks/1/abc',notify:true});
await settle();

// 第一次排：base 是空的
const r1=await call('PUT','/api/teams/'+id+'/conf',a,{conf:[sat],base:[]});
assert.deepEqual(r1.conf.map(c=>c.date),[sat.date],'回傳存下的場次');
await settle();
// 兩個畫面都以「只有週六」為基準：一個加週日、一個加週一
const base=await confOf();
await call('PUT','/api/teams/'+id+'/conf',a,{conf:[...base,sun],base});
await settle();posts.length=0;
const stale=await call('PUT','/api/teams/'+id+'/conf',a,{conf:[...base,mon],base},409);
assert.match(stale.error,/別人剛改過/);
await settle();
assert.deepEqual((await confOf()).map(c=>c.date).sort(),[sat.date,sun.date],'舊畫面不能把週日蓋掉');
assert.ok(!posts.some(p=>p.body.includes('取消')),'衝突時不會對 Discord 發取消');
// 重新載入後再送就可以
const fresh=await confOf();
await call('PUT','/api/teams/'+id+'/conf',a,{conf:[...fresh,mon],base:fresh});
await settle();
assert.deepEqual((await confOf()).map(c=>c.date).sort(),[sat.date,sun.date,mon.date]);
// 版本只看排程欄位，順序不同不算衝突
const now=await confOf();
await call('PUT','/api/teams/'+id+'/conf',a,{conf:now.filter(c=>c.date!==mon.date),base:[...now].reverse()});
await settle();
// 舊頁面沒帶 base 照舊接受（相容）
await call('PUT','/api/teams/'+id+'/conf',a,{conf:[sat]});
await settle();
assert.deepEqual((await confOf()).map(c=>c.date),[sat.date]);

// 空位算缺人：3 人團的看板不能寫 8/8
posts.length=0;
await call('PUT','/api/teams/'+id+'/discord',a,{notify:true});
await settle();
const board=posts.map(p=>p.body).join('\n');
assert.ok(!board.includes('8/8'),'只有 3 人不能顯示 8/8');
assert.match(board,/3\/8・缺 /);
assert.match(board,/D4（空位）/);
// ICS 也標缺人
const {me}=await call('GET','/api/state',a);
const ics=await (await worker.fetch(new Request('http://127.0.0.1/cal/'+me.cal+'.ics'),{DB},ctx)).text();
assert.match(ics,/團練（缺人）/);
await settle();
// 同一天只能一場、時段不能重疊；舊頁面沒帶 base 也一樣擋
const cur=await confOf();
await call('PUT','/api/teams/'+id+'/conf',a,{conf:[...cur,{date:sat.date,from:1380,to:1440}],base:cur},400);
await call('PUT','/api/teams/'+id+'/conf',a,{conf:[...cur,{date:sun.date,from:1200,to:1320}],base:cur});
await settle();
// 改團名的版本檢查：base 的團名和現在不一樣就 409、不覆蓋
await call('PATCH','/api/teams/'+id,a,{name:'改名一',base:{name:'Test'}});
await call('PATCH','/api/teams/'+id,a,{name:'改名二',base:{name:'Test'}},409);
assert.equal((await call('GET','/api/state',a)).teams[id].name,'改名一');
await call('PATCH','/api/teams/'+id,a,{name:'改名三'});
assert.equal((await call('GET','/api/state',a)).teams[id].name,'改名三','沒帶 base 照舊接受');
await settle();
console.log('PASS: fixed-team schedule version check (409, no overwrite, no false Discord cancel) and empty seats count as missing');
sql.close();
