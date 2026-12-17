const FEATURES=new Set(['home','timeline','team','pool','bis','guides','profile','shared-notes']);
const origins=new Set(['https://laneblossom.github.io','http://localhost:8765','http://127.0.0.1:8765']);
const key=/^[a-f0-9]{32}$/;
function day(at=Date.now()){return new Date(at+8*3600000).toISOString().slice(0,10);}
async function payload(r,bad,max=3072){
 if(Number(r.headers.get('Content-Length')||0)>max)bad(413,'資料太大');
 const reader=r.body?.getReader();if(!reader)bad(400,'需要資料');
 let n=0,t='';const d=new TextDecoder();
 for(;;){const {done,value}=await reader.read();if(done)break;if((n+=value.length)>max){await reader.cancel();bad(413,'資料太大');}t+=d.decode(value,{stream:true});}
 try{return JSON.parse(t+d.decode())}catch{bad(400,'資料格式不正確')}
}
async function equals(a,b){
 const e=new TextEncoder(),h=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(s)));
 const x=await h(a),y=await h(b);let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;
}
const flows=new Map([['note_share','timeline'],['gear_photo','bis']]);
const integer=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
const hour=(at=Date.now())=>new Date(at+8*3600000).toISOString().slice(0,13);
const duration=24*3600000;
function cleaned(x,max){return typeof x==='string'&&x.trim()&&x.length<=max&&!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(x)?x.trim():null;}
const publicId=()=>[...crypto.getRandomValues(new Uint8Array(9))].map(x=>x.toString(16).padStart(2,'0')).join('');
export async function analyticsRoute(req,env,auth,bad,authorizeUser){
 const p=new URL(req.url).pathname,m=req.method,db=env.DB;
 if(p==='/api/usage-summary/event'&&m==='POST'){
   if(!origins.has(req.headers.get('Origin')))bad(403,'不接受這個來源');
   // Switch without a code deploy: set the Worker variable RN_USAGE_EVENTS=off. Nothing is written and pages stop sending.
   if(String(env.RN_USAGE_EVENTS||'').toLowerCase()==='off')return {ok:true,off:true};
   const d=await payload(req,bad);
   if(!d||typeof d!=='object'||!FEATURES.has(d.feature)||typeof d.page!=='string'||!key.test(d.page)||
       typeof d.browser!=='string'||!key.test(d.browser)||!Number.isInteger(d.seconds)||d.seconds<0||d.seconds>3600||
       !Number.isInteger(d.errors)||d.errors<0||d.errors>4)bad(400,'統計事件格式不正確');
   const mask=d.mask??0;if(!Number.isInteger(mask)||mask<0||mask>7)bad(400,'錯誤類型不正確');
   const audience=['guest','signed_in'].includes(d.audience)?d.audience:'unknown';
   // Pages report a finished hour/day just after it ends; accept their period only if it is the current or previous one.
   const at=Date.now(),eventHour=[hour(at),hour(at-3600000)].includes(d.hour)?d.hour:hour(at),eventDay=[day(at),day(at-3600000)].includes(d.day)&&d.day===eventHour.slice(0,10)?d.day:day(at);
   await db.prepare('INSERT INTO rn_usage_daily(day,feature,page_id,browser_day,seconds,errors,error_mask,audience) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(day,feature,page_id) DO UPDATE SET seconds=MAX(seconds,excluded.seconds),errors=MAX(errors,excluded.errors),error_mask=error_mask | excluded.error_mask WHERE browser_day=excluded.browser_day AND audience=excluded.audience').bind(eventDay,d.feature,d.page,d.browser,d.seconds,d.errors,mask,audience).run();
   if(d.hourSeconds!==undefined&&integer(d.hourSeconds,3600)&&integer(d.hourErrors,4)){
    await db.prepare('INSERT INTO rn_usage_hourly(period,feature,page_id,browser_day,seconds,errors,audience) VALUES(?,?,?,?,?,?,?) ON CONFLICT(period,feature,page_id) DO UPDATE SET seconds=MAX(seconds,excluded.seconds),errors=MAX(errors,excluded.errors) WHERE browser_day=excluded.browser_day AND audience=excluded.audience').bind(eventHour,d.feature,d.page,d.browser,d.hourSeconds,d.hourErrors,audience).run();
   }
   if(d.flows&&typeof d.flows==='object'&&!Array.isArray(d.flows)){
    for(const [k,v] of Object.entries(d.flows)){
      if(flows.get(k)!==d.feature||!v||![v.started,v.done,v.failed].every(n=>integer(n,8))||v.done+v.failed>v.started)continue;
      await db.prepare('INSERT INTO rn_usage_flows(day,flow,page_id,started,done,failed) VALUES(?,?,?,?,?,?) ON CONFLICT(day,flow,page_id) DO UPDATE SET started=MAX(started,excluded.started),done=MAX(done,excluded.done),failed=MAX(failed,excluded.failed)').bind(eventDay,k,d.page,v.started,v.done,v.failed).run();
    }
   }
   return {ok:true};
 }
 if(p==='/api/usage-summary/feedback'&&m==='POST'){
   if(!origins.has(req.headers.get('Origin')))bad(403,'不接受這個來源');
   const x=await payload(req,bad,6500),kind=x?.kind,feature=x?.feature,title=cleaned(x?.title,100),detail=cleaned(x?.detail,1200);
   const rawContact=x?.contact, contact=rawContact==null||rawContact===''?null:cleaned(rawContact,64);
   if(rawContact!=null&&rawContact!==''&&!contact)bad(400,'請確認聯絡方式，不超過 64 字。');
   if(!['issue','suggestion'].includes(kind)||!(FEATURES.has(feature)||feature==='other')||!title||!detail||typeof x.browser!=='string'||!key.test(x.browser))bad(400,'請填問題類型、主旨和內容。');
   if(/\b[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{4}\b/i.test(title+' '+detail+' '+(contact||''))||/^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$/i.test(contact||'')||/^https?:/i.test(contact||''))bad(400,'內容看起來包含同步碼，請刪掉後再送出。');
   let origin='guest';
   if(req.headers.get('Authorization')){
     try{await authorizeUser(req,env);origin='signed-in'}
     catch(error){if(error?.s!==401&&error?.s!==403)throw error;}
   }
   const id=publicId(),now=Date.now(),d=day();
   const w=await db.prepare('INSERT INTO rn_feedback(id,day,browser,kind,feature,title,detail,status,created,updated,origin,contact) SELECT ?,?,?,?,?,?,?,\'open\',?,?,?,? WHERE (SELECT COUNT(*) FROM rn_feedback WHERE day=? AND browser=?)<5 AND (SELECT COUNT(*) FROM rn_feedback WHERE day=?)<250').bind(id,d,x.browser,kind,feature,title,detail,now,now,origin,contact,d,x.browser,d).run();
   if(!w.meta.changes)bad(429,'今天的回報已達上限，請晚點再試。');
   return {id};
 }
 if(p==='/api/usage-summary/eligibility'&&m==='GET'){
  if(!origins.has(req.headers.get('Origin')))bad(403,'不接受這個來源');
  if(String(env.RN_USAGE_EVENTS||'').toLowerCase()==='off')return {allowed:false,off:true};
  const u=await authorizeUser(req,env);
  const owner=await db.prepare('SELECT uid FROM rn_analytics_admins WHERE singleton=1').first();
  return {allowed:owner?.uid!==u.id};
 }
 const u=await auth(req,env),owner=await db.prepare('SELECT uid FROM rn_analytics_admins WHERE singleton=1').first();
 if(p==='/api/usage-summary/access'&&m==='GET')return {admin:owner?.uid===u.id,canSetup:!owner&&Boolean(env.RN_ANALYTICS_SETUP)};
 if(p==='/api/usage-summary/activate'&&m==='POST'){
  if(owner||!env.RN_ANALYTICS_SETUP)bad(403,'目前不能啟用管理員');
  const d=await payload(req,bad);if(typeof d?.code!=='string'||d.code.length>160||!await equals(d.code,env.RN_ANALYTICS_SETUP))bad(403,'啟用碼不正確');
  const w=await db.prepare('INSERT OR IGNORE INTO rn_analytics_admins(singleton,uid,created) VALUES(1,?,?)').bind(u.id,Date.now()).run();
  if(!w.meta.changes)bad(409,'管理員已啟用');return {ok:true};
 }
 // Read-only support directory; deliberately independent of anonymous event records.
 if(p==='/api/usage-summary/directory'&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'僅限網站管理員查詢');
   const x=await payload(req,bad,1024);
   if(!['players','teams'].includes(x?.kind)||!integer(x.page,100000)||typeof x.query!=='string'||x.query.length>64)bad(400,'請確認查詢條件');
   const q=x.query.trim(), size=20, exact=x.exact===true;
   // Keep search text in the request body and never return internal keys or full profiles.
   const players=`WITH roster AS (
     SELECT id,created,seen,ifnull(json_extract(prof,'$.ign'),'') AS ign,CASE WHEN json_type(prof,'$.world')='text' THEN json_extract(prof,'$.world') ELSE '' END AS world
     FROM users WHERE json_valid(prof)
   ) SELECT r.ign,r.world,r.created,r.seen,(SELECT json_group_array(json_object('name',t.name,'slot',m.slot))
     FROM members m JOIN teams t ON t.id=m.team_id WHERE m.user_id=r.id) AS memberships
     FROM roster r WHERE typeof(ign)='text' AND ign<>'' AND (CASE WHEN ? THEN ign=? COLLATE NOCASE ELSE instr(lower(ign),lower(?))>0 END)
     ORDER BY ign COLLATE NOCASE,world,id LIMIT ? OFFSET ?`;
   const teams=`SELECT t.name, (SELECT json_group_array(json_object(
      'ign',coalesce(nullif(m.ign,''),CASE WHEN json_type(v.prof,'$.ign')='text' THEN json_extract(v.prof,'$.ign') ELSE '' END),'slot',m.slot,'leader',m.user_id=t.leader,'profile',CASE WHEN json_type(v.prof,'$.ign')='text' THEN json_extract(v.prof,'$.ign') ELSE '' END))
      FROM members m LEFT JOIN users v ON v.id=m.user_id WHERE m.team_id=t.id) AS roster
      FROM teams t WHERE (CASE WHEN ? THEN t.name=? COLLATE NOCASE ELSE instr(lower(t.name),lower(?))>0 END) ORDER BY t.name COLLATE NOCASE,t.id LIMIT ? OFFSET ?`;
   const {results}=await db.prepare(x.kind==='teams'?teams:players).bind(exact?1:0,q,q,size+1,x.page*size).all();
   const rows=results.slice(0,size).map(r=>x.kind==='teams'?{name:r.name,members:JSON.parse(r.roster)}:{ign:r.ign,world:r.world,teams:JSON.parse(r.memberships),registeredDay:day(r.created),recentHour:r.seen>r.created?hour(r.seen):null});
   return {rows,more:results.length>size};
 }
 if(p==='/api/usage-summary/feedback'&&m==='GET'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以看回報');
   const r=await db.prepare('SELECT id,kind,feature,title,detail,status,created,updated,origin,contact FROM rn_feedback ORDER BY (status=\'open\') DESC,updated DESC LIMIT 120').all();
   return {reports:r.results};
 }
 const feedbackId=p.match(/^\/api\/usage-summary\/feedback\/([a-f0-9]{18})$/);
 if(feedbackId&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以處理回報');
   const x=await payload(req,bad);if(!['open','resolved'].includes(x?.status))bad(400,'狀態不正確');
   const w=await db.prepare('UPDATE rn_feedback SET status=?,updated=? WHERE id=?').bind(x.status,Date.now(),feedbackId[1]).run();
   if(!w.meta.changes)bad(404,'找不到這筆回報');return {status:x.status};
 }
 if(p==='/api/usage-summary'&&m==='GET'){
  if(owner?.uid!==u.id)bad(403,'只有網站管理員可以看數據');
  const q=new URL(req.url).searchParams,grain=['hour','day','month'].includes(q.get('grain'))?q.get('grain'):'day',feature=FEATURES.has(q.get('feature'))?q.get('feature'):null;
  const now=Date.now(),today=day(now),recent=day(now-13*duration);
  const cutoff=day(now-185*duration),oldHour=hour(now-72*3600000);
  const date=q.get('date')??today,stampUTC=Date.parse(date+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(stampUTC)||day(stampUTC)!==date||date>today||date<cutoff)
   bad(400,'請選保留範圍內的台灣日期。');
  // Calendar boundaries are Taiwan labels. Do not infer hourly data from daily counters.
  const startMonth=new Date(stampUTC);
  startMonth.setUTCMonth(startMonth.getUTCMonth()-5,1);
  const start=grain==='month'?day(startMonth.getTime()):grain==='day'?day(stampUTC-29*duration):date;
  const from=grain==='hour'?date+'T00':start<cutoff?cutoff:start;
  const lower=grain==='hour'&&from<oldHour?oldHour:from;
  const upper=grain==='hour'?date+'T23':date;
  const audience=['guest','signed_in','unknown'].includes(q.get('audience'))?q.get('audience'):'all';
  const sqlFeature=feature?' AND feature=?':'',sqlAudience=audience==='all'?'':' AND audience=?';
  const audienceArgs=sqlAudience?[audience]:[];
  const args=[lower,upper,...(feature?[feature]:[]),...audienceArgs];
  const period=grain==='hour'?'period':grain==='month'?"substr(day,1,7)":'day';
  const table=grain==='hour'?'rn_usage_hourly':'rn_usage_daily',stamp=grain==='hour'?'period':'day';
  const browser=grain==='month'?"day||':'||browser_day":'browser_day';
  const [top,features,trend,steps,ranking,coverage,cohorts]=await Promise.all([
   db.prepare('SELECT (SELECT COUNT(*) FROM users) AS accounts,(SELECT COUNT(*) FROM teams) AS teams,(SELECT COUNT(*) FROM teams t WHERE NOT EXISTS(SELECT 1 FROM members m WHERE m.team_id=t.id)) AS emptyTeams,(SELECT COUNT(*) FROM pool_groups) AS groups').first(),
   db.prepare("SELECT feature,COUNT(*) AS opens,COUNT(DISTINCT CASE WHEN day=? THEN browser_day END) AS today_browsers,COUNT(DISTINCT day||':'||browser_day) AS browser_days,SUM(seconds) AS seconds,SUM(errors) AS errors,SUM((error_mask & 1)>0) AS script_errors,SUM((error_mask & 2)>0) AS async_errors,SUM((error_mask & 4)>0) AS task_errors FROM rn_usage_daily WHERE day>=? GROUP BY feature ORDER BY opens DESC").bind(today,recent).all(),
   db.prepare('SELECT '+period+' AS day,COUNT(DISTINCT '+browser+') AS browsers,COUNT(*) AS opens,SUM(seconds) AS seconds,SUM(errors) AS errors FROM '+table+' WHERE '+stamp+' BETWEEN ? AND ?'+sqlFeature+sqlAudience+' GROUP BY '+period+' ORDER BY '+period+' ASC').bind(...args).all(),
   db.prepare('SELECT flow,SUM(started) AS started,SUM(done) AS done,SUM(failed) AS failed FROM rn_usage_flows WHERE day>=? GROUP BY flow').bind(recent).all(),
   db.prepare('SELECT feature,COUNT(DISTINCT browser_day) AS browsers,COUNT(*) AS opens,SUM(seconds) AS seconds,SUM(errors) AS errors FROM rn_usage_daily WHERE day=?'+sqlAudience+' GROUP BY feature ORDER BY browsers DESC,opens DESC,feature').bind(date,...audienceArgs).all(),
    db.prepare('SELECT MIN(day) AS first_day FROM rn_usage_daily WHERE day>=?').bind(cutoff).first(),
    db.prepare('SELECT audience,COUNT(DISTINCT browser_day) AS browsers FROM rn_usage_daily WHERE day=? GROUP BY audience').bind(date).all()
  ]);
  await db.batch([
   db.prepare('DELETE FROM rn_usage_daily WHERE day<?').bind(cutoff),
   db.prepare('DELETE FROM rn_usage_flows WHERE day<?').bind(cutoff),
   db.prepare('DELETE FROM rn_usage_hourly WHERE period<?').bind(oldHour)
  ]);
  return {from,today,date,audience,cohorts:cohorts.results,cutoff,firstRecordedDay:coverage?.first_day||null,oldHour,currentHour:hour(now),ranking:ranking.results,grain,feature,recent,top,features:features.results,trend:trend.results,flows:steps.results};
 }
 bad(404,'找不到統計操作');
}
