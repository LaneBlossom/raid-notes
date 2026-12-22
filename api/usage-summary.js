import { shareIdFrom, findBisShare, revokeBisShare } from './bis-builds.js';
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
const AUTOMATED=/HeadlessChrome|PhantomJS|Playwright|Puppeteer|Lighthouse|Googlebot|bingbot|crawler|spider/i;
const flows=new Map([['note_share','timeline'],['gear_photo','bis']]);
const integer=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
const hour=(at=Date.now())=>new Date(at+8*3600000).toISOString().slice(0,13);
const duration=24*3600000;
function cleaned(x,max){return typeof x==='string'&&x.trim()&&x.length<=max&&!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(x)?x.trim():null;}
const SOURCES=new Set(['baha','discord','search','internal','direct','other']);
const STATES=new Set(['open','checking','planned','resolved','wontfix']),CATEGORIES=new Set(['bug','hard','content','idea','other']),PRIORITIES=new Set(['high','mid','low']),OUTSIDE=new Set(['baha','discord','other']);
const pageName=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,39}\.html$/.test(x)?x:null;
const versionOf=x=>typeof x==='string'&&/^[0-9a-f]{7}$/.test(x)?x:'unknown';
// 前端錯誤位置：只收自家檔名（external／inline 代表外部腳本和頁內程式）、行號、錯誤類別名稱。
function places(list){
 if(!Array.isArray(list))return [];
 return list.slice(0,4).filter(w=>w&&typeof w==='object'&&(w.file==='external'||w.file==='inline'||/^[a-z0-9][a-z0-9._-]{0,47}\.(?:js|html)$/.test(w.file))&&integer(w.line,500000)&&typeof w.kind==='string'&&/^[A-Z][A-Za-z]{0,39}$|^unknown$/.test(w.kind));
}
const publicId=()=>[...crypto.getRandomValues(new Uint8Array(9))].map(x=>x.toString(16).padStart(2,'0')).join('');
export async function analyticsRoute(req,env,auth,bad,authorizeUser){
 const p=new URL(req.url).pathname,m=req.method,db=env.DB;
 if(p==='/api/usage-summary/event'&&m==='POST'){
   if(!origins.has(req.headers.get('Origin')))bad(403,'不接受這個來源');
   // Switch without a code deploy: set the Worker variable RN_USAGE_EVENTS=off. Nothing is written and pages stop sending.
   if(String(env.RN_USAGE_EVENTS||'').toLowerCase()==='off')return {ok:true,off:true};
   // 自動化瀏覽器送來的（無頭 Chrome、Playwright…）照樣回成功但不寫入：測試不算進功能用量。只看這一次的請求標頭，不存。
   if(AUTOMATED.test(req.headers.get('User-Agent')||''))return {ok:true,ignored:true};
   const d=await payload(req,bad);
   if(!d||typeof d!=='object'||!FEATURES.has(d.feature)||typeof d.page!=='string'||!key.test(d.page)||
       typeof d.browser!=='string'||!key.test(d.browser)||!Number.isInteger(d.seconds)||d.seconds<0||d.seconds>3600||
       !Number.isInteger(d.errors)||d.errors<0||d.errors>4)bad(400,'統計事件格式不正確');
   const mask=d.mask??0;if(!Number.isInteger(mask)||mask<0||mask>7)bad(400,'錯誤類型不正確');
   const audience=['guest','signed_in'].includes(d.audience)?d.audience:'unknown';
   // Pages report a finished hour/day just after it ends; accept their period only if it is the current or previous one.
   const at=Date.now(),eventHour=[hour(at),hour(at-3600000)].includes(d.hour)?d.hour:hour(at),eventDay=[day(at),day(at-3600000)].includes(d.day)&&d.day===eventHour.slice(0,10)?d.day:day(at);
   const path=pageName(d.path),source=SOURCES.has(d.source)?d.source:null,duty=d.feature==='timeline'&&path?path.slice(0,-5):null;
   await db.prepare('INSERT INTO rn_usage_daily(day,feature,page_id,browser_day,seconds,errors,error_mask,audience,source,duty) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(day,feature,page_id) DO UPDATE SET seconds=MAX(seconds,excluded.seconds),errors=MAX(errors,excluded.errors),error_mask=error_mask | excluded.error_mask WHERE browser_day=excluded.browser_day AND audience=excluded.audience').bind(eventDay,d.feature,d.page,d.browser,d.seconds,d.errors,mask,audience,source,duty).run();
   // A2：頁面只在第一次碰到某個錯誤位置時帶上它（每頁次最多 4 個），這裡直接累加。
   for(const w of places(d.where))
    await db.prepare('INSERT INTO rn_client_errors_daily(day,version,feature,page,file,line,kind,n) VALUES(?,?,?,?,?,?,?,1) ON CONFLICT(day,version,feature,page,file,line,kind) DO UPDATE SET n=n+1').bind(eventDay,versionOf(d.version),d.feature,path||'unknown',w.file,w.line,w.kind).run();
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
   const version=x.version===undefined?null:versionOf(x.version),page=pageName(x.page);
   const w=await db.prepare('INSERT INTO rn_feedback(id,day,browser,kind,feature,title,detail,status,created,updated,origin,contact,version,page) SELECT ?,?,?,?,?,?,?,\'open\',?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM rn_feedback WHERE day=? AND browser=?)<5 AND (SELECT COUNT(*) FROM rn_feedback WHERE day=?)<250').bind(id,d,x.browser,kind,feature,title,detail,now,now,origin,contact,version,page,d,x.browser,d).run();
   if(!w.meta.changes)bad(429,'今天的回報已達上限，請晚點再試。');
   return {id};
 }
 if(p==='/api/usage-summary/eligibility'&&m==='GET'){
  if(!origins.has(req.headers.get('Origin')))bad(403,'不接受這個來源');
  if(String(env.RN_USAGE_EVENTS||'').toLowerCase()==='off')return {allowed:false,off:true};
  const u=await authorizeUser(req,env);
  const owner=await db.prepare('SELECT uid FROM rn_analytics_admins WHERE singleton=1').first();
  let test=null;try{test=await db.prepare('SELECT 1 AS t FROM rn_test_accounts WHERE uid=?').bind(u.id).first();}catch{}  // D1 還沒套用 018 時照舊判斷
  return {allowed:owner?.uid!==u.id&&!test};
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
   if(!['players','teams','groups'].includes(x?.kind)||!integer(x.page,100000)||typeof x.query!=='string'||x.query.length>64)bad(400,'請確認查詢條件');
   const q=x.query.trim(), size=20, exact=x.exact===true;
   // Keep search text in the request body and never return internal keys or full profiles.
   const players=`WITH roster AS (
     SELECT id,created,seen,EXISTS(SELECT 1 FROM rn_test_accounts x WHERE x.uid=users.id) AS test,ifnull(json_extract(prof,'$.ign'),'') AS ign,CASE WHEN json_type(prof,'$.world')='text' THEN json_extract(prof,'$.world') ELSE '' END AS world
     FROM users WHERE json_valid(prof)
   ) SELECT r.ign,r.world,r.created,r.seen,r.test,(SELECT json_group_array(json_object('name',t.name,'slot',m.slot))
     FROM members m JOIN teams t ON t.id=m.team_id WHERE m.user_id=r.id) AS memberships,
     (SELECT json_group_array(json_object('name',g.name,'owner',g.owner=r.id)) FROM pool_members pm JOIN pool_groups g ON g.id=pm.gid WHERE pm.uid=r.id) AS pools
     FROM roster r WHERE typeof(ign)='text' AND ign<>'' AND (CASE WHEN ? THEN ign=? COLLATE NOCASE ELSE instr(lower(ign),lower(?))>0 END)
     ORDER BY ign COLLATE NOCASE,world,id LIMIT ? OFFSET ?`;
   const teams=`SELECT t.name, (SELECT json_group_array(json_object(
      'ign',coalesce(nullif(m.ign,''),CASE WHEN json_type(v.prof,'$.ign')='text' THEN json_extract(v.prof,'$.ign') ELSE '' END),'slot',m.slot,'leader',m.user_id=t.leader,'profile',CASE WHEN json_type(v.prof,'$.ign')='text' THEN json_extract(v.prof,'$.ign') ELSE '' END))
      FROM members m LEFT JOIN users v ON v.id=m.user_id WHERE m.team_id=t.id) AS roster
      FROM teams t WHERE (CASE WHEN ? THEN t.name=? COLLATE NOCASE ELSE instr(lower(t.name),lower(?))>0 END) ORDER BY t.name COLLATE NOCASE,t.id LIMIT ? OFFSET ?`;
   // 揪團群組：名稱、團主、人數、建立日、最近一次場次和成員。不回加入碼、Discord 網址、設定。
   const ignOf=a=>`CASE WHEN json_valid(${a}.prof) AND json_type(${a}.prof,'$.ign')='text' THEN json_extract(${a}.prof,'$.ign') ELSE '' END`;
   const groups=`SELECT g.name,g.created,${ignOf('o')} AS owner,(SELECT max(s.day) FROM pool_sessions s WHERE s.gid=g.id) AS last_session,
      (SELECT json_group_array(json_object('ign',${ignOf('v')},'owner',pm.uid=g.owner)) FROM (SELECT * FROM pool_members WHERE gid=g.id ORDER BY joined) pm LEFT JOIN users v ON v.id=pm.uid) AS roster
      FROM pool_groups g LEFT JOIN users o ON o.id=g.owner WHERE (CASE WHEN ? THEN g.name=? COLLATE NOCASE ELSE instr(lower(g.name),lower(?))>0 END) ORDER BY g.name COLLATE NOCASE,g.id LIMIT ? OFFSET ?`;
   const {results}=await db.prepare(x.kind==='teams'?teams:x.kind==='groups'?groups:players).bind(exact?1:0,q,q,size+1,x.page*size).all();
   const rows=results.slice(0,size).map(r=>x.kind==='teams'?{name:r.name,members:JSON.parse(r.roster)}
     :x.kind==='groups'?{name:r.name,owner:r.owner,createdDay:day(r.created),lastSession:r.last_session||null,members:JSON.parse(r.roster).map(m=>({ign:m.ign,owner:Boolean(m.owner)}))}
     :{ign:r.ign,world:r.world,teams:JSON.parse(r.memberships),pools:JSON.parse(r.pools).map(g=>({name:g.name,owner:Boolean(g.owner)})),registeredDay:day(r.created),recentHour:r.seen>r.created?hour(r.seen):null,test:Boolean(r.test)});
   return {rows,more:results.length>size};
 }
 // 疑似重複帳號：遊戲名稱去頭尾空白、不分大小寫相同，而且伺服器相同（或都沒填）。只回日期、有沒有 Google 和各項數量，
 // 不回帳號編號、同步碼、行事曆代碼。測試帳號不列入。同名不代表同一人，只是提示。
 if(p==='/api/usage-summary/duplicates'&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'僅限網站管理員查詢');
   const x=await payload(req,bad,256);
   if(!integer(x?.page,100000))bad(400,'請確認查詢條件');
   const size=20;
   const {results}=await db.prepare(`WITH r AS (
     SELECT u.id,u.created,u.seen,u.code_set,lower(trim(json_extract(u.prof,'$.ign'))) AS k,json_extract(u.prof,'$.ign') AS ign,
       CASE WHEN json_type(u.prof,'$.world')='text' THEN trim(json_extract(u.prof,'$.world')) ELSE '' END AS world
     FROM users u WHERE json_valid(u.prof) AND json_type(u.prof,'$.ign')='text' AND trim(json_extract(u.prof,'$.ign'))<>''
       AND u.id NOT IN (SELECT uid FROM rn_test_accounts)),
    d AS (SELECT k,world FROM r GROUP BY k,world HAVING count(*)>1)
    SELECT r.k,r.world,r.ign,r.created,r.seen,r.code_set,
     EXISTS(SELECT 1 FROM rn_google_links l WHERE l.uid=r.id) AS google,
     (SELECT json_group_array(t.name) FROM members m JOIN teams t ON t.id=m.team_id WHERE m.user_id=r.id) AS teams,
     (SELECT json_group_array(g.name) FROM pool_members pm JOIN pool_groups g ON g.id=pm.gid WHERE pm.uid=r.id) AS pools,
     (SELECT count(*) FROM personal_notes n WHERE n.uid=r.id AND n.payload IS NOT NULL) AS notes,
     (SELECT count(*) FROM rn_bis_builds b WHERE b.uid=r.id AND b.build IS NOT NULL) AS builds
    FROM r JOIN d USING(k,world) ORDER BY r.k,r.world,r.created`).all();
   const sets=new Map();
   for(const r of results){const id=r.k+'\u0000'+r.world;if(!sets.has(id))sets.set(id,{ign:r.ign.trim(),world:r.world,accounts:[]});
    sets.get(id).accounts.push({registeredDay:day(r.created),recentDay:r.seen>r.created?day(r.seen):null,google:Boolean(r.google),hasCode:Number(r.code_set)!==0,
     teams:JSON.parse(r.teams),pools:JSON.parse(r.pools),notes:r.notes,builds:r.builds});}
   const all=[...sets.values()].sort((a,b)=>b.accounts.length-a.accounts.length||a.ign.localeCompare(b.ign,'zh-Hant'));
   return {sets:all.slice(x.page*size,x.page*size+size),total:all.length,more:all.length>x.page*size+size};
 }
 // 配裝短連結（檢舉處理）：用短連結網址或 8 碼 id 查一則，看名稱、副本、職業、狀態，再決定要不要關。
 // 只回這幾項，不回分享者是誰；id 放在 body，不進網址紀錄。
 if((p==='/api/usage-summary/bis-share'||p==='/api/usage-summary/bis-share/close')&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以處理短連結');
   const x=await payload(req,bad,1024),id=shareIdFrom(x?.link);
   if(!id)bad(400,'請貼上配裝短連結，或連結最後的 8 碼');
   if(p.endsWith('/close')&&!await revokeBisShare(db,id)){const r=await findBisShare(db,id);if(!r)bad(404,'找不到這則分享（可能已關閉超過 30 天被刪除）');}
   const r=await findBisShare(db,id);if(!r)bad(404,'找不到這則分享（可能已關閉超過 30 天被刪除）');
   return {id:r.id,name:r.name,duty:r.duty,job:r.job,created:r.created,closed:r.revoked,closedBy:r.closed_by};
 }
 if(p==='/api/usage-summary/feedback'&&m==='GET'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以看回報');
   const r=await db.prepare('SELECT id,kind,feature,title,detail,status,created,updated,origin,contact,category,priority,note,version,page,source FROM rn_feedback ORDER BY (status=\'open\') DESC,(priority=\'high\') DESC,updated DESC LIMIT 200').all();
   return {reports:r.results};
 }
 // 站外回報（巴哈、Discord…）：管理員手動記摘要，不記對方帳號或連結。
 if(p==='/api/usage-summary/feedback/manual'&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以新增回報');
   const x=await payload(req,bad,4096),title=cleaned(x?.title,100),detail=cleaned(x?.detail,1200);
   if(!OUTSIDE.has(x?.source)||!['issue','suggestion'].includes(x?.kind)||!(FEATURES.has(x?.feature)||x?.feature==='other')||!title||!detail)bad(400,'請選來源、類型、功能，並填摘要和內容。');
   if(/^https?:/i.test(detail)&&detail.split(/\s+/).length<3)bad(400,'請寫摘要，不要只貼連結。');
   const id=publicId(),now=Date.now();
   await db.prepare("INSERT INTO rn_feedback(id,day,browser,kind,feature,title,detail,status,created,updated,origin,contact,source) VALUES(?,?,?,?,?,?,?,'open',?,?,'unknown',NULL,?)").bind(id,day(now),'0'.repeat(32),x.kind,x.feature,title,detail,now,now,x.source).run();
   return {id};
 }
 const feedbackId=p.match(/^\/api\/usage-summary\/feedback\/([a-f0-9]{18})$/);
 if(feedbackId&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以處理回報');
   const x=await payload(req,bad);if(!STATES.has(x?.status))bad(400,'狀態不正確');
   const pick=(v,set)=>v===undefined?undefined:v===null||v===''?null:set.has(v)?v:bad(400,'分類或優先度不正確');
   const category=pick(x.category,CATEGORIES),priority=pick(x.priority,PRIORITIES);
   const note=x.note===undefined?undefined:x.note===null||x.note===''?null:cleaned(x.note,200)??bad(400,'備註最多 200 字');
   const closed=x.status==='resolved'||x.status==='wontfix';
   // 處理完（已上線、不處理）就清掉聯絡方式；沒帶的欄位維持原值。
   const w=await db.prepare('UPDATE rn_feedback SET status=?,updated=?,category=CASE WHEN ? THEN ? ELSE category END,priority=CASE WHEN ? THEN ? ELSE priority END,note=CASE WHEN ? THEN ? ELSE note END,contact=CASE WHEN ? THEN NULL ELSE contact END WHERE id=?')
    .bind(x.status,Date.now(),category!==undefined?1:0,category??null,priority!==undefined?1:0,priority??null,note!==undefined?1:0,note??null,closed?1:0,feedbackId[1]).run();
   if(!w.meta.changes)bad(404,'找不到這筆回報');return {status:x.status,category:category,priority:priority,note:note};
 }
 // A4：測試帳號。用「遊戲 ID＋伺服器」完全相符的唯一一個帳號來標，帳號編號不離開伺服器。
 if(p==='/api/usage-summary/test-accounts'&&m==='GET'){
   if(owner?.uid!==u.id)bad(403,'僅限網站管理員');
   const r=await db.prepare("SELECT x.label,x.created,ifnull(json_extract(v.prof,'$.ign'),'') AS ign,CASE WHEN json_type(v.prof,'$.world')='text' THEN json_extract(v.prof,'$.world') ELSE '' END AS world FROM rn_test_accounts x LEFT JOIN users v ON v.id=x.uid ORDER BY x.created").all();
   return {accounts:r.results.map(a=>({ign:a.ign,world:a.world,label:a.label,day:day(a.created)}))};
 }
 if(p==='/api/usage-summary/test-accounts'&&m==='POST'){
   if(owner?.uid!==u.id)bad(403,'僅限網站管理員');
   const x=await payload(req,bad,1024),ign=cleaned(x?.ign,40),world=typeof x?.world==='string'?x.world.trim().slice(0,20):'',label=x?.label==null?'':cleaned(x.label,40)??'';
   if(!ign||typeof x.test!=='boolean')bad(400,'請確認玩家 ID');
   const {results}=await db.prepare("SELECT id FROM users WHERE json_valid(prof) AND json_extract(prof,'$.ign')=? AND (CASE WHEN json_type(prof,'$.world')='text' THEN json_extract(prof,'$.world') ELSE '' END)=? LIMIT 2").bind(ign,world).all();
   if(results.length!==1)bad(results.length?409:404,results.length?'有同名同伺服器的帳號，無法分辨，請改用其他方式處理':'找不到這個玩家 ID');
   const id=results[0].id;
   if(id===owner.uid&&x.test)bad(400,'管理員帳號本來就不計入統計');
   if(x.test)await db.prepare('INSERT INTO rn_test_accounts(uid,label,created) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET label=excluded.label').bind(id,label,Date.now()).run();
   else await db.prepare('DELETE FROM rn_test_accounts WHERE uid=?').bind(id).run();
   return {test:x.test};
 }
 // A1～A3、A7：伺服器健康、前端錯誤、同步與分享、發布前後比較。
 if(p==='/api/usage-summary/health'&&m==='GET'){
   if(owner?.uid!==u.id)bad(403,'只有網站管理員可以看數據');
   const q=new URL(req.url).searchParams,now=Date.now(),today=day(now),from=day(now-13*duration);
   const version=/^[0-9a-f]{7}$/.test(q.get('version')||'')?q.get('version'):null;
   const released=Date.parse(q.get('released')||''),releaseDay=Number.isFinite(released)&&released<=now&&released>now-90*duration?day(released):null;
   const [api,errors,byVersion,around]=await Promise.all([
    db.prepare('SELECT day,route,outcome,kind,n FROM rn_api_daily WHERE day>=? ORDER BY day DESC,n DESC').bind(from).all(),
    db.prepare('SELECT version,feature,page,file,line,kind,SUM(n) AS n,MAX(day) AS last FROM rn_client_errors_daily WHERE day>=? GROUP BY version,feature,page,file,line,kind ORDER BY n DESC LIMIT 60').bind(from).all(),
    db.prepare('SELECT version,SUM(n) AS n,MIN(day) AS first,MAX(day) AS last FROM rn_client_errors_daily WHERE day>=? GROUP BY version ORDER BY first DESC LIMIT 6').bind(from).all(),
    releaseDay?Promise.all([
     db.prepare("SELECT day,SUM(CASE WHEN outcome='error' THEN n ELSE 0 END) AS e5,SUM(CASE WHEN route='PUT personal-notes/:id' THEN n ELSE 0 END) AS sync,SUM(CASE WHEN route='PUT personal-notes/:id' AND outcome='ok' THEN n ELSE 0 END) AS sync_ok FROM rn_api_daily WHERE day BETWEEN ? AND ? GROUP BY day").bind(day(released-7*duration),today).all(),
     db.prepare('SELECT day,SUM(n) AS n FROM rn_client_errors_daily WHERE day BETWEEN ? AND ? GROUP BY day').bind(day(released-7*duration),today).all(),
     db.prepare('SELECT day,COUNT(*) AS opens FROM rn_usage_daily WHERE day BETWEEN ? AND ? GROUP BY day').bind(day(released-7*duration),today).all()
    ]):null
   ]);
   let release=null;
   if(releaseDay){
    // 以台灣日期比：上線當天起（到今天）和上線前同樣天數，各取每日平均。只有日資料，不是精確的前後 24 小時。
    const after=Math.max(1,Math.round((Date.parse(today)-Date.parse(releaseDay))/duration)+1),start=day(Date.parse(releaseDay)-after*duration);
    const sum=(rows,k,lo,hi)=>rows.filter(r=>r.day>=lo&&r.day<=hi).reduce((a,r)=>a+(r[k]||0),0);
    const [a,c,o]=around.map(x=>x.results),before=day(Date.parse(releaseDay)-duration);
    const side=(lo,hi)=>({days:after,e5:sum(a,'e5',lo,hi),sync:sum(a,'sync',lo,hi),syncOk:sum(a,'sync_ok',lo,hi),clientErrors:sum(c,'n',lo,hi),opens:sum(o,'opens',lo,hi)});
    release={version,releaseDay,after:side(releaseDay,today),before:side(start<day(released-7*duration)?day(released-7*duration):start,before)};
   }
   return {today,from,api:api.results,clientErrors:errors.results,versions:byVersion.results,version,release};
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
  const [top,origins,features,trend,steps,ranking,coverage,cohorts]=await Promise.all([
   // A4：規模數字扣掉測試帳號，以及團長是測試帳號的團、群組。
   db.prepare('SELECT (SELECT COUNT(*) FROM users WHERE id NOT IN (SELECT uid FROM rn_test_accounts)) AS accounts,(SELECT COUNT(*) FROM rn_test_accounts) AS testAccounts,(SELECT COUNT(*) FROM teams WHERE leader NOT IN (SELECT uid FROM rn_test_accounts)) AS teams,(SELECT COUNT(*) FROM teams WHERE leader IN (SELECT uid FROM rn_test_accounts)) AS testTeams,(SELECT COUNT(*) FROM teams t WHERE t.leader NOT IN (SELECT uid FROM rn_test_accounts) AND NOT EXISTS(SELECT 1 FROM members m WHERE m.team_id=t.id)) AS emptyTeams,(SELECT COUNT(*) FROM pool_groups WHERE owner NOT IN (SELECT uid FROM rn_test_accounts)) AS groups,(SELECT COUNT(*) FROM pool_groups WHERE owner IN (SELECT uid FROM rn_test_accounts)) AS testGroups').first(),
   db.prepare("SELECT feature,source,duty,COUNT(*) AS opens,COUNT(DISTINCT day||':'||browser_day) AS browser_days FROM rn_usage_daily WHERE day>=? AND (source IS NOT NULL OR duty IS NOT NULL) GROUP BY feature,source,duty").bind(recent).all(),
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
  return {from,today,date,audience,cohorts:cohorts.results,cutoff,firstRecordedDay:coverage?.first_day||null,oldHour,currentHour:hour(now),ranking:ranking.results,grain,feature,recent,top,origins:origins.results,features:features.results,trend:trend.results,flows:steps.results};
 }
 bad(404,'找不到統計操作');
}
