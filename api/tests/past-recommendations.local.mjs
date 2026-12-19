import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src=readFileSync('api/worker.js','utf8');
const ui=readFileSync('sched/sched.html','utf8');
const pool=readFileSync('pool/pool_main.html','utf8');
const start=Date.parse('2026-12-11T12:19:55Z');
let at=start;
const slots=['MT','ST','H1','H2','D1','D2','D3','D4'];
const T={name:'Test',raid:'tea',conf:[],comp:slots,members:slots.map((slot,i)=>({slot,uid:'u'+i})),users:Object.fromEntries(slots.map((_,i)=>['u'+i,{weekly:Object.fromEntries(Array.from({length:7},(_,j)=>[j,{on:true,from:1200,to:1380}])),ov:{}}]))};
const server=new Function('Date',src.slice(src.indexOf('const ORIGINS'),src.indexOf('async function dcCall('))+';return {boardPayload,fill,bestOfDay};')(class extends Date{static now(){return at}});
const getDay=d=>d.toISOString().slice(0,10);
const browser=new Function('TZ','fill','comp','iso','addD','STEP','SPAN',ui.slice(ui.indexOf('function bestOfDay('),ui.indexOf('/* ===== 畫面 ===== */'))+';return {suggest,bestOfDay,nextSlot};')({instant:(s,m)=>Date.parse(s+'T00:00:00+08:00')+m*60000},(...p)=>server.fill(T,...p),()=>slots,getDay,(d,n)=>new Date(+d+86400000*n),30,1680);
T.users.u7.ov['2026-12-11']={off:true};
const tue=new Date('2026-12-08T00:00Z');
let r=browser.suggest(tue,at);
assert.equal(r.length,4);
assert.deepEqual(r.map(x=>x.date),['2026-12-11','2026-12-12','2026-12-13','2026-12-14']);
assert.equal(r[0].from,1230);
assert.deepEqual(r.map(x=>x.n),[7,8,8,8],'chronological order takes priority over headcount and duration');
assert.equal(browser.bestOfDay(tue).from,1200,'history still available for week grids');
let board=server.boardPayload(T).embeds[0];
assert.match(board.fields[0].value.split('\n')[0],/12\/11.*20:30/);
assert.doesNotMatch(board.fields[0].value,/12\/(8|9|10)\b/);
assert.match(board.fields[1].value,/#/);
assert.match(board.fields[1].value, /🟩/u);
assert.doesNotMatch(board.fields[1].value, /```/);
assert.doesNotMatch(board.fields[0].value, /🟡|🟢/u);
assert.equal(browser.suggest(new Date('2026-12-01T00:00Z'),at).length,0);
at=Date.parse('2026-12-11T15:00:00Z');
assert.equal(browser.suggest(tue,at).some(x=>x.date==='2026-12-11'),false);
assert.doesNotMatch(server.boardPayload(T).embeds[0].fields[0].value,/12\/11/);
for (const u of Object.values(T.users)) u.weekly[4]={on:true,from:1410,to:1560};
at=Date.parse('2026-12-11T16:10:00Z');
r=browser.suggest(tue,at);
assert.equal(r.find(x=>x.date==='2026-12-11').from,1470,'after-midnight future time still valid');
const pick=pool.slice(pool.indexOf('function suggestions(){'),pool.indexOf('/* ===== 畫面 ===== */'));
const runPool=new Function('now','TZ','G','addD','iso','wants','freeAt','match','st','POOL_DURATIONS', 'const Date={now};'+pick+';return suggestions;')(()=>at,{
  instant:(s,m)=>Date.parse(s+'T00:00:00+08:00')+m*60000,
  nowTaipei:ms=>({date:new Date(ms+28800000).toISOString().slice(0,10)}),
  parseDay:s=>new Date(s+'T00:00Z')
},()=>({raids:['r'],members:slots,sess:[]}),(d,n)=>new Date(+d+86400000*n),getDay,()=>true,()=>true,()=>({n:8,s:0,a:slots.map(uid=>({uid}))}),()=> 'need',[30,60,90,120]);
assert.equal(getDay(runPool()[0].d),'2026-12-12','overnight refresh uses current date');
at=start;
assert.equal(runPool()[0].h,1230,'pickup recommendations start in future');
console.log('PASS: fixed team, Discord, pickup; past times skipped, closest first, overnight and history preserved');
