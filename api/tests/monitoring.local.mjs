// 監控 A1～A7 與每日清理：只用記憶體 SQLite，不碰任何真的資料庫。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
import {routeKey,purge} from '../monitor.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
let boom=null,boomType=null;   // 設成字串：含這段的 SQL 會丟出 D1 錯誤（模擬正式站 5xx）
const op=(query,params)=>{const ps=()=>{if(boom&&query.includes(boom))throw Error('D1_ERROR: no such column: 機密內容-不得存');if(boomType&&query.includes(boomType))throw new TypeError('Cannot read 機密內容-不得存');return sql.prepare(query)};
 return {first:async()=>ps().get(...params)??null,all:async()=>({results:ps().all(...params)}),run:async()=>({meta:{changes:Number(ps().run(...params).changes)}}),_run:()=>({meta:{changes:Number(ps().run(...params).changes)}})}};
const DB={prepare(q){return {...op(q,[]),bind:(...params)=>op(q,params)}},async batch(ps){sql.exec('BEGIN');try{const res=ps.map(p=>p._run());sql.exec('COMMIT');return res;}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,RN_ANALYTICS_SETUP:'only-for-automated-synthetic-tests'};
let pending=[];const ctx={waitUntil(v){pending.push(v)}};
const settle=async()=>{while(pending.length)await pending.shift();};
const errors=[];const realError=console.error;console.error=(...a)=>errors.push(a.join(' '));
async function call(M,path,who,data,status=200,origin='https://laneblossom.github.io',e=env){
 const r=await worker.fetch(new Request('https://raid-notes-api.example'+path,{method:M,headers:{Origin:origin,'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:data===undefined?undefined:JSON.stringify(data)}),e,ctx);
 const v=await r.json();await settle();assert.equal(r.status,status,path+' '+JSON.stringify(v));return v;
}
const api='/api/usage-summary';
const rows=(t,w='1')=>sql.prepare(`SELECT * FROM ${t} WHERE ${w}`).all();
const count=(route,outcome)=>sql.prepare('SELECT COALESCE(SUM(n),0) AS n FROM rn_api_daily WHERE route=? AND outcome=?').get(route,outcome).n;
const note={custom:{v:1,rows:{}},tpl:null};

// 路徑類別：id 都換成 :id，不留使用者給的字串。
assert.equal(routeKey('PUT','/api/personal-notes/m8s-'),'PUT personal-notes/:id');
assert.equal(routeKey('PUT','/api/personal-notes/nbabcd-'),'PUT personal-notes/:id');
assert.equal(routeKey('GET','/api/note-shares/'+'a1'.repeat(18)),'GET note-shares/:id');
assert.equal(routeKey('POST','/api/note-shares/'+'ab'.repeat(18)+'/save'),'POST note-shares/:id/save');
assert.equal(routeKey('GET','/api/teams/T8K2/ics'),'GET teams/:id/ics');
assert.equal(routeKey('GET','/cal/abc123.ics'),'GET cal/:id');

const a=await call('POST','/api/register',null,{prof:{ign:'網站管理測試',main:'騎士'}});
const b=await call('POST','/api/register',null,{prof:{ign:'品管測試',world:'伊弗利特',main:'騎士'}});
const c=await call('POST','/api/register',null,{prof:{ign:'普通玩家',main:'騎士'}});
await call('POST',api+'/activate',a,{code:env.RN_ANALYTICS_SETUP});

// A3：同步結果分類，沒追蹤的路由成功時不寫。
await call('PUT','/api/personal-notes/m8s-',c,{base:0,payload:note});
await call('PUT','/api/personal-notes/m8s-',c,{base:0,payload:note},409);
await call('PUT','/api/personal-notes/m8s-',c,{base:1,payload:{custom:{v:2}}},400);
await call('GET','/api/personal-notes/m9s-',c,undefined,404);
sql.prepare('INSERT OR REPLACE INTO note_quota_daily(uid,day,n) VALUES(?,?,20)').run(c.id,new Date(Date.now()+8*3600000).toISOString().slice(0,10));
await call('PUT','/api/personal-notes/m7s-',c,{base:0,payload:note},429);
await call('GET','/api/raid-status',c);
assert.equal(count('PUT personal-notes/:id','ok'),1);
assert.equal(count('PUT personal-notes/:id','conflict'),1);
assert.equal(count('PUT personal-notes/:id','bad'),1);
assert.equal(count('PUT personal-notes/:id','notes_rate'),1);
assert.equal(count('GET personal-notes/:id','notfound'),1);
assert.equal(count('GET raid-status','ok'),0,'沒追蹤的路由成功時不寫');
assert.equal(rows('rn_api_daily',"route LIKE '%register%'").length,0);

// A1：正式站 5xx 記路徑類別和錯誤種類；回應不洩漏原因；D1 只存次數。
boom='SET rev=rev+1';
const fail=await call('PUT','/api/personal-notes/m8s-',c,{base:1,payload:note},500);
assert.deepEqual(fail,{error:'伺服器出錯了'});
boom='SELECT note_key AS key';
await call('GET','/api/personal-notes',c,undefined,500);
boom=null;
boomType='SELECT rev,payload';
await call('GET','/api/personal-notes/m8s-',c,undefined,500);
boomType=null;
assert.equal(count('GET personal-notes/:id','error'),1);
assert.equal(rows('rn_api_daily',"route='GET personal-notes/:id' AND outcome='error'")[0].kind,'TypeError');
assert.equal(count('PUT personal-notes/:id','error'),1);
assert.equal(count('GET personal-notes','error'),1);
assert.deepEqual(rows('rn_api_daily',"outcome='error'").map(r=>r.kind).sort(),['D1_ERROR','D1_ERROR','TypeError']);
assert(!JSON.stringify(rows('rn_api_daily')).includes('機密內容'),'D1 不存錯誤訊息');
assert(!JSON.stringify(rows('rn_api_daily')).includes(c.id)&&!JSON.stringify(rows('rn_api_daily')).includes('m8s'),'D1 不存帳號和筆記代號');
const log=errors.map(x=>{try{return JSON.parse(x)}catch{return null}}).filter(x=>x?.rn==='5xx');
assert.equal(log.length,3);assert.equal(log[0].route,'PUT personal-notes/:id');assert.equal(log[0].kind,'D1_ERROR');
assert(!JSON.stringify(log).includes('機密內容')&&!JSON.stringify(log).includes(c.code),'Workers Logs 只有位置和種類');

// A2＋A6：錯誤位置、版本、來源、副本。
const ev={feature:'timeline',page:'a'.repeat(32),browser:'b'.repeat(32),seconds:30,errors:1,mask:1,path:'m8s.html',source:'baha',version:'fc8dff4',
 where:[{file:'rn-notebook.js',line:120,kind:'TypeError'},{file:'inline',line:3,kind:'unknown'},{file:'external',line:0,kind:'Error'},
  {file:'https://evil.example/x.js',line:1,kind:'Error'},{file:'rn-a.js',line:1,kind:'Cannot read 機密'},{file:'rn-b.js',line:9,kind:'Error'}]};
await call('POST',api+'/event',null,ev);
await call('POST',api+'/event',null,{...ev,page:'c'.repeat(32),where:[{file:'rn-notebook.js',line:120,kind:'TypeError'}],source:'https://gamer.com.tw/x?u=1',path:'../etc.html',version:'not-a-sha'});
const ce=rows('rn_client_errors_daily');
assert.deepEqual(ce.map(r=>[r.file,r.line,r.kind,r.n,r.version,r.page]).sort(),[['external',0,'Error',1,'fc8dff4','m8s.html'],['inline',3,'unknown',1,'fc8dff4','m8s.html'],['rn-notebook.js',120,'TypeError',1,'fc8dff4','m8s.html'],['rn-notebook.js',120,'TypeError',1,'unknown','unknown']].sort(),'最多 4 個位置，外部網址和含訊息的種類都丟掉');
assert(!JSON.stringify(ce).includes('機密')&&!JSON.stringify(ce).includes('evil'));
const ud=rows('rn_usage_daily');
assert.deepEqual(ud.map(r=>[r.source,r.duty]).sort(),[[null,null],['baha','m8s']]);
await call('POST',api+'/event',null,{...ev,feature:'bis',page:'d'.repeat(32),path:'bis-check.html',where:[]});
assert.equal(rows('rn_usage_daily',"page_id='"+'d'.repeat(32)+"'")[0].duty,null,'只有時間軸記副本');

// A4：測試帳號（用 ID＋伺服器標，帳號編號不回傳），統計資格和規模數字都排除。
assert.deepEqual(await call('GET',api+'/eligibility',b),{allowed:true});
await call('POST',api+'/test-accounts',c,{ign:'品管測試',world:'伊弗利特',test:true},403);
await call('POST',api+'/test-accounts',a,{ign:'品管測試',world:'',test:true},404);
assert.deepEqual(await call('POST',api+'/test-accounts',a,{ign:'品管測試',world:'伊弗利特',test:true,label:'QA'}),{test:true});
assert.deepEqual(await call('GET',api+'/eligibility',b),{allowed:false});
const listed=await call('GET',api+'/test-accounts',a);
assert.deepEqual(listed.accounts.map(x=>[x.ign,x.world,x.label]),[['品管測試','伊弗利特','QA']]);
assert(!JSON.stringify(listed).includes(b.id));
sql.exec(`INSERT INTO teams(id,name,code,leader,comp,created) VALUES('TQ','QA 團','qa-code','${b.id}','[]',1),('TR','正式團','real-code','${c.id}','[]',1)`);
let summary=await call('GET',api,a);
assert.equal(summary.top.accounts,2);assert.equal(summary.top.testAccounts,1);assert.equal(summary.top.teams,1);assert.equal(summary.top.testTeams,1);
const dir=await call('POST',api+'/directory',a,{kind:'players',query:'測試',page:0});
assert.deepEqual(dir.rows.map(r=>[r.ign,r.test]).sort(),[['品管測試',true],['網站管理測試',false]]);
assert(summary.origins.some(o=>o.source==='baha'&&o.duty==='m8s'&&o.opens===1));
await call('POST','/api/register',null,{prof:{ign:'品管測試',world:'伊弗利特',main:'騎士'}});
await call('POST',api+'/test-accounts',a,{ign:'品管測試',world:'伊弗利特',test:false},409);

// A5：回報附版本和頁面，可分類、排優先、記備註；處理完清掉聯絡方式；站外回報手動記。
const f={kind:'issue',feature:'timeline',title:'表格跑掉',detail:'手機上',browser:'e'.repeat(32),contact:'mira.fox',version:'fc8dff4',page:'m8s.html'};
const r1=await call('POST',api+'/feedback',null,f);
const r2=await call('POST',api+'/feedback',null,{...f,version:'<script>',page:'https://x/y'});
let inbox=(await call('GET',api+'/feedback',a)).reports;
assert.deepEqual([inbox.find(x=>x.id===r1.id).version,inbox.find(x=>x.id===r1.id).page,inbox.find(x=>x.id===r1.id).source],['fc8dff4','m8s.html','site']);
assert.deepEqual([inbox.find(x=>x.id===r2.id).version,inbox.find(x=>x.id===r2.id).page],['unknown',null]);
await call('POST',api+'/feedback/'+r1.id,a,{status:'checking',category:'bug',priority:'high',note:'375 寬重現'});
await call('POST',api+'/feedback/'+r1.id,a,{status:'planned',category:'nope'},400);
await call('POST',api+'/feedback/'+r1.id,a,{status:'done'},400);
await call('POST',api+'/feedback/'+r1.id,c,{status:'planned'},403);
inbox=(await call('GET',api+'/feedback',a)).reports;let one=inbox.find(x=>x.id===r1.id);
assert.deepEqual([one.status,one.category,one.priority,one.note,one.contact],['checking','bug','high','375 寬重現','mira.fox']);
await call('POST',api+'/feedback/'+r1.id,a,{status:'planned'});
one=(await call('GET',api+'/feedback',a)).reports.find(x=>x.id===r1.id);
assert.deepEqual([one.status,one.category,one.priority,one.note],['planned','bug','high','375 寬重現'],'沒帶的欄位維持原值');
await call('POST',api+'/feedback/'+r1.id,a,{status:'wontfix'});
assert.equal((await call('GET',api+'/feedback',a)).reports.find(x=>x.id===r1.id).contact,null,'不處理時清掉聯絡方式');
await call('POST',api+'/feedback/manual',c,{source:'baha',kind:'issue',feature:'bis',title:'x',detail:'y'},403);
await call('POST',api+'/feedback/manual',a,{source:'site',kind:'issue',feature:'bis',title:'x',detail:'y'},400);
const m=await call('POST',api+'/feedback/manual',a,{source:'baha',kind:'suggestion',feature:'bis',title:'想要比較兩套',detail:'巴哈留言三則提到'});
one=(await call('GET',api+'/feedback',a)).reports.find(x=>x.id===m.id);
assert.deepEqual([one.source,one.status,one.contact,one.origin],['baha','open',null,'unknown']);

// A7＋健康卡：近 14 天的 5xx、同步結果、前端錯誤，以及上線前後的每日平均。
await call('GET',api+'/health',c,undefined,403);
const day=n=>new Date(Date.now()+8*3600000-n*86400000).toISOString().slice(0,10);
sql.prepare("INSERT INTO rn_api_daily(day,route,outcome,kind,n) VALUES(?,'PUT personal-notes/:id','ok','',8),(?,'GET pool','error','TypeError',2)").run(day(1),day(1));
sql.prepare("INSERT INTO rn_client_errors_daily(day,version,feature,page,file,line,kind,n) VALUES(?,'355b643','bis','bis-check.html','bis-ui.js',10,'TypeError',4)").run(day(1));
const health=await call('GET',api+'/health?version=fc8dff4&released='+new Date().toISOString(),a);
assert(health.api.some(r=>r.route==='GET personal-notes'&&r.outcome==='error'));
assert.equal(health.clientErrors[0].file,'bis-ui.js');assert(health.clientErrors.some(r=>r.file==='rn-notebook.js'&&r.version==='fc8dff4'));
assert.deepEqual(health.versions.map(v=>v.version).sort(),['355b643','fc8dff4','unknown']);
assert.equal(health.release.after.days,1);
assert.deepEqual([health.release.after.e5,health.release.after.sync,health.release.after.syncOk,health.release.after.clientErrors],[3,5,1,4]);
assert.deepEqual([health.release.before.e5,health.release.before.sync,health.release.before.syncOk,health.release.before.clientErrors],[2,8,8,4]);
assert.equal((await call('GET',api+'/health?released=not-a-date',a)).release,null);

// 開關：RN_MONITOR=off 時不寫。
const before=sql.prepare('SELECT SUM(n) AS n FROM rn_api_daily').get().n;
await call('PUT','/api/personal-notes/m6s-',c,{base:0,payload:note},429,undefined,{...env,RN_MONITOR:'off'});
assert.equal(sql.prepare('SELECT SUM(n) AS n FROM rn_api_daily').get().n,before);

// 每日清理（cron）：1 天前的同步碼輸錯 IP、過期統計和監控、處理完的回報。
const at=Date.now(),D=86400000;
sql.prepare("INSERT INTO fails(ip,n,t) VALUES('203.0.113.9',3,?),('198.51.100.7',1,?)").run(at-2*D,at-3600000);
sql.prepare("INSERT INTO rn_api_daily(day,route,outcome,kind,n) VALUES(?,'GET x','error','Error',1)").run(day(91));
sql.prepare("INSERT INTO rn_client_errors_daily(day,version,feature,page,file,line,kind,n) VALUES(?,'unknown','bis','x.html','x.js',1,'Error',1)").run(day(91));
sql.prepare("INSERT INTO rn_usage_daily(day,feature,page_id,browser_day) VALUES(?,'bis','f','f')").run(day(186));
sql.exec(`INSERT INTO rn_feedback(id,day,browser,kind,feature,title,detail,status,created,updated,contact) VALUES('oldfix','2025-01-01','x','issue','bis','t','d','resolved',1,${at-400*D},'old@contact'),('openold','2025-01-01','x','issue','bis','t','d','open',1,${at-400*D},'keep@contact'),('fresh','2026-12-01','x','issue','bis','t','d','resolved',1,${at},'drop@contact')`);
const purged=await purge(env,at);
assert.deepEqual(rows('fails').map(r=>r.ip),['198.51.100.7'],'只留一天內的');
assert.equal(rows('rn_api_daily',"route='GET x'").length,0);assert.equal(rows('rn_client_errors_daily',"file='x.js'").length,0);
assert.equal(rows('rn_usage_daily',"page_id='f'").length,0);
assert.deepEqual(rows('rn_feedback',"id IN ('oldfix','openold','fresh')").map(r=>[r.id,r.contact]).sort(),[['fresh',null],['openold','keep@contact']]);
assert.equal(purged.fails,1);
// scheduled 入口會跑同一個清理。
sql.prepare("INSERT INTO fails(ip,n,t) VALUES('192.0.2.1',1,?)").run(at-5*D);
const jobs=[];await worker.scheduled({scheduledTime:at},env,{waitUntil:p=>jobs.push(p)});await Promise.all(jobs);
assert.equal(rows('fails',"ip='192.0.2.1'").length,0);
// 表還沒建（Worker 先上、D1 晚上）：請求照常回應，清理跳過缺的表。
const bare=new DatabaseSync(':memory:');bare.exec(readFileSync(new URL('../schema-baseline.sql',import.meta.url),'utf8'));
const bareDB={prepare:q=>({bind:(...p)=>({run:async()=>({meta:{changes:Number(bare.prepare(q).run(...p).changes)}})}),run:async()=>({meta:{changes:Number(bare.prepare(q).run().changes)}})})};
const partial=await purge({DB:bareDB},at);assert.equal(partial.fails,0);assert.match(String(partial.api_daily),/^skip:/);
console.error=realError;
console.log('Monitoring PASS: 5xx route+kind only, sync outcomes, client error places, source/duty, test accounts, feedback triage, release compare, off switch, daily purge (fails IP 1 day)');
