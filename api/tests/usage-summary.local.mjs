import assert from 'node:assert/strict';
import {readFileSync,createReadStream,statSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8')); // schema.sql 已含全部 migrations（tools/d1_schema.py 產生）
const op=(query,params)=>{const ps=sql.prepare(query);return {first:async()=>ps.get(...params)??null,all:async()=>({results:ps.all(...params)}),run:async()=>({meta:{changes:Number(ps.run(...params).changes)}}),_run:()=>({meta:{changes:Number(ps.run(...params).changes)}})}};
const DB={prepare(q){return {...op(q,[]),bind:(...params)=>op(q,params)}},async batch(ps){sql.exec('BEGIN');try{const res=ps.map(p=>p._run());sql.exec('COMMIT');return res;}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,RN_ANALYTICS_SETUP:'only-for-automated-synthetic-tests'};
const ctx={waitUntil(v){v.catch(e=>console.error(e))}};
async function call(M,path,who,data,status=200,origin='https://laneblossom.github.io'){
 const r=await worker.fetch(new Request('http://127.0.0.1:8765'+path,{method:M,headers:{Origin:origin,'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:data===undefined?undefined:JSON.stringify(data)}),env,ctx);
 const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;
}
const reg=ign=>call('POST','/api/register',null,{prof:{ign,main:'騎士'}});
const api='/api/usage-summary';
const run=async()=>{
 const a=await reg('網站管理測試'),b=await reg('普通訪客測試');
 await call('GET',api,null,undefined,401);
 assert.deepEqual(await call('GET',api+'/access',a),{admin:false,canSetup:true});
 await call('POST',api+'/activate',b,{code:'wrong'},403);
 await call('POST',api+'/activate',a,{code:env.RN_ANALYTICS_SETUP});
 await call('POST',api+'/activate',b,{code:env.RN_ANALYTICS_SETUP},403);
 await call('GET',api,b,undefined,403);
 const eligibility=api+'/eligibility';
 sql.prepare('UPDATE users SET seen=1').run();
 await call('GET',eligibility,null,undefined,401);
 await call('GET',eligibility,a,undefined,403,'https://example.com');
 assert.deepEqual(await call('GET',eligibility,a),{allowed:false});
 assert.deepEqual(await call('GET',eligibility,b),{allowed:true});
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM users WHERE seen=1').get().n,2);
 const dir=api+'/directory',search={kind:'players',query:'訪客',page:0};
 await call('POST',dir,null,search,401);await call('POST',dir,b,search,403);
 await call('POST',dir,a,{...search,page:-1},400);
 sql.prepare('UPDATE users SET created=?,seen=? WHERE id=?').run(Date.parse('2026-12-15T16:13:00Z'),Date.parse('2026-12-16T02:47:58Z'),b.id);
 assert.deepEqual(await call('POST',dir,a,search),{rows:[{ign:'普通訪客測試',world:'',teams:[],pools:[],registeredDay:'2026-12-16',recentHour:'2026-12-16T10',test:false}],more:false});
 sql.prepare('UPDATE users SET seen=created WHERE id=?').run(b.id);
 assert.equal((await call('POST',dir,a,search)).rows[0].recentHour,null);
 sql.exec(`INSERT INTO teams(id,name,code,leader,comp,created) SELECT 'T','測試團','never-expose',id,'[]',1 FROM users LIMIT 1;
 INSERT INTO members(team_id,user_id,slot,joined) SELECT 'T',leader,'MT',1 FROM teams WHERE id='T';`);
 const roster=await call('POST',dir,a,{...search,kind:'teams',query:'測試團'});
 assert.deepEqual(Object.keys(roster.rows[0]).sort(),['members','name']);
 assert.deepEqual(Object.keys(roster.rows[0].members[0]).sort(),['ign','leader','profile','slot']);
 assert.equal(roster.rows[0].members[0].leader,1);
 const linked=await call('POST',dir,a,{...search,query:roster.rows[0].members[0].profile,exact:true});
 assert.deepEqual(linked.rows[0].teams,[{name:'測試團',slot:'MT'}]);
 assert.equal((await call('POST',dir,a,{...search,kind:'teams',query:'測試',exact:true})).rows.length,0);
 sql.exec(`INSERT INTO teams(id,name,code,leader,comp,created) SELECT 'E','空團','never-expose-2',id,'[]',1 FROM users LIMIT 1;`);
 assert.equal((await call('GET',api,a)).top.emptyTeams,1);
 assert.deepEqual((await call('POST',dir,a,{...search,kind:'teams',query:'空團'})).rows[0].members,[]);
 sql.exec("DELETE FROM teams WHERE id='E'");
 assert.deepEqual(await call('POST',dir,a,{...search,query:'%'}),{rows:[],more:false});
 // 揪團群組名冊、玩家的揪團群組、疑似重複帳號（後台唯讀）
 sql.exec(`INSERT INTO pool_groups(id,name,code,owner,settings,webhook,created) SELECT 'G','週末揪團','POOL-SECRET',id,'{"private":"群組設定不得回傳"}','https://discord.example/never-return',${Date.parse('2026-12-10T04:00:00Z')} FROM users WHERE id='${a.id}';
 INSERT INTO pool_members(gid,uid,joined) VALUES('G','${a.id}',1);
 INSERT INTO pool_members(gid,uid,joined) VALUES('G','${b.id}',2);
 INSERT INTO pool_sessions(id,gid,day,start,raid,by_uid,lineup,state) VALUES('S','G','2026-12-20',1200,'m9s','${b.id}','[]','open');`);
 const gq={kind:'groups',query:'揪團',page:0};
 await call('POST',dir,null,gq,401);await call('POST',dir,b,gq,403);
 await call('POST',dir,a,{...gq,kind:'pools'},400);
 const pools=await call('POST',dir,a,gq);
 assert.deepEqual(pools,{rows:[{name:'週末揪團',owner:'網站管理測試',createdDay:'2026-12-10',lastSession:'2026-12-20',members:[{ign:'網站管理測試',owner:true},{ign:'普通訪客測試',owner:false}]}],more:false});
 for(const secret of ['POOL-SECRET','群組設定不得回傳','never-return',a.id,b.id])assert(!JSON.stringify(pools).includes(secret),'群組名冊不得回傳 '+secret);
 assert.equal((await call('POST',dir,a,{...gq,query:'週末揪團',exact:true})).rows.length,1);
 assert.equal((await call('POST',dir,a,{...gq,query:'週末',exact:true})).rows.length,0);
 assert.deepEqual((await call('POST',dir,a,search)).rows[0].pools,[{name:'週末揪團',owner:false}]);
 assert.deepEqual((await call('POST',dir,a,{...search,query:'網站管理測試',exact:true})).rows[0].pools,[{name:'週末揪團',owner:true}]);
 const dupApi=api+'/duplicates';
 await call('POST',dupApi,null,{page:0},401);await call('POST',dupApi,b,{page:0},403);await call('POST',dupApi,a,{page:-1},400);
 assert.deepEqual(await call('POST',dupApi,a,{page:0}),{sets:[],total:0,more:false});
 const d1=await call('POST','/api/register',null,{prof:{ign:'重開的人',main:'騎士',world:'伊弗利特'}});
 const d2=await call('POST','/api/register',null,{prof:{ign:' 重開的人 ',main:'騎士',world:'伊弗利特'}});
 const d3=await call('POST','/api/register',null,{prof:{ign:'重開的人',main:'騎士',world:'別的伺服器'}});
 sql.prepare('UPDATE users SET created=?,seen=? WHERE id=?').run(Date.parse('2026-12-01T04:00:00Z'),Date.parse('2026-12-02T04:00:00Z'),d1.id);
 sql.prepare('UPDATE users SET created=?,seen=? WHERE id=?').run(Date.parse('2026-12-05T04:00:00Z'),Date.parse('2026-12-05T04:00:00Z'),d2.id);
 sql.prepare("INSERT INTO pool_members(gid,uid,joined) VALUES('G',?,3)").run(d1.id);
 sql.prepare("INSERT INTO personal_notes(uid,note_key,rev,payload,updated) VALUES(?, 'm9s',1,'{}',1)").run(d1.id);
 sql.prepare("INSERT INTO personal_notes(uid,note_key,rev,payload,updated) VALUES(?, 'm1s',2,NULL,1)").run(d1.id);
 sql.prepare("INSERT INTO rn_google_links(uid,sub) VALUES(?,'google-sub-never-return')").run(d2.id);
 const dups=await call('POST',dupApi,a,{page:0});
 assert.deepEqual(dups,{sets:[{ign:'重開的人',world:'伊弗利特',accounts:[
  {registeredDay:'2026-12-01',recentDay:'2026-12-02',google:false,hasCode:true,teams:[],pools:['週末揪團'],notes:1,builds:0},
  {registeredDay:'2026-12-05',recentDay:null,google:true,hasCode:true,teams:[],pools:[],notes:0,builds:0}]}],total:1,more:false});
 for(const secret of [d1.id,d2.id,d3.id,d1.code,d2.code,'google-sub-never-return','POOL-SECRET'])assert(!JSON.stringify(dups).includes(secret),'疑似重複清單不得回傳 '+secret);
 sql.prepare('INSERT INTO rn_test_accounts(uid,created) VALUES(?,1)').run(d2.id);
 assert.equal((await call('POST',dupApi,a,{page:0})).total,0,'測試帳號不列入疑似重複');
 sql.exec(`DELETE FROM rn_test_accounts WHERE uid='${d2.id}';DELETE FROM rn_google_links;DELETE FROM personal_notes;DELETE FROM pool_sessions;DELETE FROM pool_members;DELETE FROM pool_groups;DELETE FROM users WHERE id IN ('${d1.id}','${d2.id}','${d3.id}')`);
 sql.exec("DELETE FROM members WHERE team_id='T';DELETE FROM teams WHERE id='T'");
 const data={feature:'bis',page:'a'.repeat(32),browser:'b'.repeat(32),seconds:30,errors:0,hourSeconds:28,hourErrors:0,flows:{gear_photo:{started:1,done:0,failed:0}},private:'此字串不得儲存'};
 await call('POST',api+'/event',null,data,403,'https://example.com');
 await call('POST',api+'/event',null,data);
 await call('POST',api+'/event',null,{...data,seconds:45,errors:1,mask:2,hourSeconds:38,hourErrors:1,flows:{gear_photo:{started:1,done:1,failed:0}}});
 await call('POST',api+'/event',null,{...data,seconds:10,errors:0});
 await call('POST',api+'/event',null,{...data,seconds:21,errors:0,page:'c'.repeat(32),feature:'timeline'});
 await call('POST',api+'/event',null,{...data,seconds:0,errors:0,page:'d'.repeat(32),browser:'e'.repeat(32),feature:'team'});
 await call('POST',api+'/event',null,{...data,feature:'任意頁面'},400);
 const report=await call('GET',api,a);assert.equal(report.top.accounts,2);assert.equal(report.trend[0].browsers,2);assert.equal(report.trend[0].opens,3);assert.equal(report.trend[0].errors,1);
 const bis=report.features.find(x=>x.feature==='bis');assert.equal(bis.opens,1);assert.equal(bis.seconds,45);assert.equal(bis.async_errors,1);assert.equal(bis.script_errors,0);
 assert(!JSON.stringify(report).includes('此字串不得儲存'));assert(!JSON.stringify(report).includes('普通訪客測試'));
 assert.deepEqual(sql.prepare("SELECT name FROM pragma_table_info('rn_usage_daily') ORDER BY cid").all().map(x=>x.name),['day','feature','page_id','browser_day','seconds','errors','error_mask','audience','source','duty']);
 assert.equal(bis.today_browsers,1);assert.equal(bis.browser_days,1);
 assert.deepEqual(report.flows,[{flow:'gear_photo',started:1,done:1,failed:0}]);
 const hourly=await call('GET',api+'?grain=hour&feature=bis',a);
 assert.equal(hourly.grain,'hour');assert.equal(hourly.trend.length,1);assert.equal(hourly.trend[0].seconds,38);
 const monthly=await call('GET',api+'?grain=month',a);assert.match(monthly.trend[0].day,/^\d{4}-\d{2}$/);
 // Taiwan dates: multiple pages per browser, same browser across features, and 72-hour retention.
 const offsetDay=i=>new Date(Date.parse(report.today)+i*86400000).toISOString().slice(0,10);
 const yesterday=offsetDay(-1);
 for(const date of ['2026-02-30','bad',offsetDay(1),offsetDay(-186)])await call('GET',api+'?date='+date,a,undefined,400);
 await call('GET',api+'?date='+yesterday,b,undefined,403);
 for(const date of [yesterday,offsetDay(-5)]){
  for(const [feat,id,token] of [['bis','a','a'],['bis','b','a'],['bis','c','b'],['pool','d','b']]){
   sql.prepare('INSERT INTO rn_usage_daily(day,feature,page_id,browser_day,seconds,errors,error_mask) VALUES(?,?,?,?,15,0,0)').run(date,feat,id.repeat(32),token.repeat(32));
   sql.prepare('INSERT INTO rn_usage_hourly(period,feature,page_id,browser_day,seconds,errors) VALUES(?,?,?,?,15,0)').run(date+'T23',feat,id.repeat(32),token.repeat(32));
  }
 }
 const picked=await call('GET',api+'?grain=hour&date='+yesterday,a);
 assert.deepEqual(picked.trend,[{day:yesterday+'T23',browsers:2,opens:4,seconds:60,errors:0}]);
 assert.deepEqual(picked.ranking[0],{feature:'bis',browsers:2,opens:3,seconds:45,errors:0});
 const old=await call('GET',api+'?grain=hour&date='+offsetDay(-5),a);
 assert.equal(old.trend.length,0);assert.deepEqual(old.ranking,picked.ranking);
 const daily=await call('GET',api+'?grain=day&date='+yesterday+'&feature=pool',a);
 assert.equal(daily.trend.length,2);assert.equal(daily.trend.at(-1).day,yesterday);assert.equal(daily.trend[0].opens,1);
 // A browser can change login state in the same day, while the overall count stays deduplicated.
 const shared='b'.repeat(32);
 for(const [id,audience] of [['f','guest'],['0','signed_in']]){
   await call('POST',api+'/event',null,{...data,page:id.repeat(32),browser:shared,audience});
 }
 const readers=await call('GET',api+'?grain=day',a);
 assert.equal(readers.trend.at(-1).browsers,2);
 assert.deepEqual(readers.cohorts,[{audience:'guest',browsers:1},{audience:'signed_in',browsers:1},{audience:'unknown',browsers:2}]);
 for(const audience of ['guest','signed_in','unknown']){
   for(const grain of ['day','hour']){
    const filtered=await call('GET',api+'?grain='+grain+'&audience='+audience,a);
    assert.equal(filtered.audience,audience);
    assert.equal(filtered.trend.at(-1).browsers,audience==='unknown'?2:1);
    assert.equal(filtered.ranking[0].browsers,1);
   }
 }
 const f={kind:'issue',feature:'bis',title:'圖片沒有顯示',detail:'測試內容',browser:'b'.repeat(32),private:'不得列出'};
 await call('POST',api+'/feedback',null,f,403,'https://example.org');
 await call('POST',api+'/feedback',null,{...f,detail:'ABCDEFGH-IJKL-MNOP'},200);
 await call('POST',api+'/feedback',null,{...f,detail:'ABCD-EFGH-JKLM'},400);
 const reportItem=await call('POST',api+'/feedback',null,f);
 await call('GET',api+'/feedback',b,undefined,403);
 let items=await call('GET',api+'/feedback',a);assert.equal(items.reports.length,2);assert(!JSON.stringify(items).includes('不得列出'));
 assert(items.reports.every(r=>r.origin==='guest'&&r.contact===null));
 await call('POST',api+'/feedback',b,{...f,contact:'ABCD-EFGH-JKLM'},400);
 const signed=await call('POST',api+'/feedback',b,{...f,contact:'mira.fox'});
 const fallback=await call('POST',api+'/feedback',{code:'wrong'},{...f,contact:''});
 sql.exec(`INSERT INTO rn_feedback(id,day,browser,kind,feature,title,detail,created,updated) VALUES('old','2000-01-01','legacy','issue','bis','Legacy','Legacy',1,1)`);
 items=await call('GET',api+'/feedback',a);
 assert.equal(items.reports.find(r=>r.id===signed.id).origin,'signed-in');
 assert.equal(items.reports.find(r=>r.id===signed.id).contact,'mira.fox');
 assert.equal(items.reports.find(r=>r.id===fallback.id).origin,'guest');
 assert.equal(items.reports.find(r=>r.id==='old').origin,'unknown');
 assert(!JSON.stringify(items).includes(b.code));
 await call('POST',api+'/feedback/'+reportItem.id,b,{status:'resolved'},403);
 await call('POST',api+'/feedback/'+reportItem.id,a,{status:'resolved'});
 items=await call('GET',api+'/feedback',a);assert.equal(items.reports.find(r=>r.id===reportItem.id).status,'resolved');
 // Request budget: text/plain events (no CORS preflight), the page's own period, and the off switch.
 const tw=at=>new Date(at+8*3600000).toISOString(),nowAt=Date.now();
 const thisHour=tw(nowAt).slice(0,13),lastHour=tw(nowAt-3600000).slice(0,13),oldHour=tw(nowAt-3*3600000).slice(0,13);
 const plain=async(body,e=env)=>{const r=await worker.fetch(new Request('http://127.0.0.1:8765'+api+'/event',{method:'POST',headers:{Origin:'https://laneblossom.github.io','Content-Type':'text/plain'},body:JSON.stringify(body)}),e,ctx);return [r.status,await r.json()];};
 const ev={feature:'pool',browser:'9'.repeat(32),seconds:120,errors:0,hourSeconds:120,hourErrors:0};
 const rowHour=page=>sql.prepare('SELECT period FROM rn_usage_hourly WHERE page_id=?').get(page)?.period;
 const rowDay=page=>sql.prepare('SELECT day FROM rn_usage_daily WHERE page_id=?').get(page)?.day;
 assert.deepEqual(await plain({...ev,page:'1'.repeat(32),hour:lastHour,day:lastHour.slice(0,10)}),[200,{ok:true}]);
 assert.equal(rowHour('1'.repeat(32)),lastHour);assert.equal(rowDay('1'.repeat(32)),lastHour.slice(0,10));
 await plain({...ev,page:'2'.repeat(32),hour:oldHour,day:oldHour.slice(0,10)});
 assert.equal(rowHour('2'.repeat(32)),thisHour,'periods older than the previous hour use the server clock');
 await plain({...ev,page:'3'.repeat(32)});
 assert.equal(rowHour('3'.repeat(32)),thisHour,'older pages without a period keep the server clock');
 await plain({...ev,page:'4'.repeat(32),hour:lastHour,day:'1999-01-01'});
 assert.equal(rowDay('4'.repeat(32)),tw(nowAt).slice(0,10),'a day that does not match the hour is ignored');
 // 自動化瀏覽器（無頭 Chrome、Playwright）送來的統計：回成功但不寫入；一般瀏覽器照常寫入。
 const uaEvent=async(ua,page)=>{const r=await worker.fetch(new Request('http://127.0.0.1:8765'+api+'/event',{method:'POST',headers:{Origin:'https://laneblossom.github.io','Content-Type':'text/plain','User-Agent':ua},body:JSON.stringify({...ev,page})}),env,ctx);return [r.status,await r.json()];};
 const chrome='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
 for(const [i,ua] of [chrome.replace('Chrome/','HeadlessChrome/'),'Mozilla/5.0 Playwright/1.49','Mozilla/5.0 (compatible; Googlebot/2.1)'].entries()){
  assert.deepEqual(await uaEvent(ua,'a'+String(i).repeat(31)),[200,{ok:true,ignored:true}],ua);
  assert.equal(rowDay('a'+String(i).repeat(31)),undefined,'自動化瀏覽器不寫入：'+ua);
 }
 assert.deepEqual(await uaEvent(chrome,'8'.repeat(32)),[200,{ok:true}]);
 assert.equal(rowDay('8'.repeat(32)),tw(nowAt).slice(0,10),'一般瀏覽器照常寫入');
 const offEnv={...env,RN_USAGE_EVENTS:'off'},rows=()=>sql.prepare('SELECT (SELECT COUNT(*) FROM rn_usage_daily)+(SELECT COUNT(*) FROM rn_usage_hourly) AS n').get().n;
 const before=rows();
 assert.deepEqual(await plain({...ev,page:'5'.repeat(32)},offEnv),[200,{ok:true,off:true}]);
 assert.equal(rows(),before,'switched off: nothing is written');
 const offCheck=await worker.fetch(new Request('http://127.0.0.1:8765'+api+'/eligibility',{headers:{Origin:'https://laneblossom.github.io',Authorization:'Bearer '+b.code}}),offEnv,ctx);
 assert.deepEqual(await offCheck.json(),{allowed:false,off:true});
 console.log('Insight and feedback PASS: per-feature period, foreground minutes, completed step, report controls, no user metadata');
 console.log('Analytics D1/Worker PASS: permission, one-time activation, anonymous counts, dedup, duration and no raw visitor data');
};
if(!process.argv.includes('--serve'))await run();
else{
 const root=resolve(fileURLToPath(new URL('../../../release-stats-main/',import.meta.url)));
 const accounts={admin:await reg('網站管理測試'),reader:await reg('普通訪客測試')};
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png'};
 createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1:8765');
  if(u.pathname==='/__stats_test_accounts'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(accounts));return;}
  if(!u.pathname.startsWith('/api/')){
   const f=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(root+sep)){res.writeHead(404).end();return}
   try{if(!statSync(f).isFile())throw Error();res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});createReadStream(f).pipe(res);}catch{res.writeHead(404).end();}return;
  }
  const chunks=[];for await(const part of req)chunks.push(part);
  const r=await worker.fetch(new Request(u,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),env,ctx);
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }).listen(8765,'127.0.0.1',()=>console.log('Stats local browser harness'));
}
