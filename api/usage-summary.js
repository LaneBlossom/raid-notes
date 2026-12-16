const FEATURES=new Set(['home','timeline','team','pool','bis','guides','profile','shared-notes']);
const origins=new Set(['https://laneblossom.github.io','http://localhost:8765','http://127.0.0.1:8765']);
const key=/^[a-f0-9]{32}$/;
function day(at=Date.now()){return new Date(at+8*3600000).toISOString().slice(0,10);}
async function payload(r,bad){
 if(Number(r.headers.get('Content-Length')||0)>3072)bad(413,'資料太大');
 const reader=r.body?.getReader();if(!reader)bad(400,'需要資料');
 let n=0,t='';const d=new TextDecoder();
 for(;;){const {done,value}=await reader.read();if(done)break;if((n+=value.length)>3072){await reader.cancel();bad(413,'資料太大');}t+=d.decode(value,{stream:true});}
 try{return JSON.parse(t+d.decode())}catch{bad(400,'資料格式不正確')}
}
async function equals(a,b){
 const e=new TextEncoder(),h=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(s)));
 const x=await h(a),y=await h(b);let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;
}
export async function analyticsRoute(req,env,auth,bad){
 const p=new URL(req.url).pathname,m=req.method,db=env.DB;
 if(p==='/api/usage-summary/event'&&m==='POST'){
   if(!origins.has(req.headers.get('Origin')))bad(403,'不接受這個來源');
   const d=await payload(req,bad);
   if(!d||typeof d!=='object'||!FEATURES.has(d.feature)||typeof d.page!=='string'||!key.test(d.page)||
       typeof d.browser!=='string'||!key.test(d.browser)||!Number.isInteger(d.seconds)||d.seconds<0||d.seconds>3600||
       !Number.isInteger(d.errors)||d.errors<0||d.errors>4)bad(400,'統計事件格式不正確');
   const mask=d.mask??0;if(!Number.isInteger(mask)||mask<0||mask>7)bad(400,'錯誤類型不正確');
   await db.prepare('INSERT INTO rn_usage_daily(day,feature,page_id,browser_day,seconds,errors,error_mask) VALUES(?,?,?,?,?,?,?) ON CONFLICT(day,feature,page_id) DO UPDATE SET seconds=MAX(seconds,excluded.seconds),errors=MAX(errors,excluded.errors),error_mask=error_mask | excluded.error_mask WHERE browser_day=excluded.browser_day').bind(day(),d.feature,d.page,d.browser,d.seconds,d.errors,mask).run();
   return {ok:true};
 }
 const u=await auth(req,env),owner=await db.prepare('SELECT uid FROM rn_analytics_admins WHERE singleton=1').first();
 if(p==='/api/usage-summary/access'&&m==='GET')return {admin:owner?.uid===u.id,canSetup:!owner&&Boolean(env.RN_ANALYTICS_SETUP)};
 if(p==='/api/usage-summary/activate'&&m==='POST'){
  if(owner||!env.RN_ANALYTICS_SETUP)bad(403,'目前不能啟用管理員');
  const d=await payload(req,bad);if(typeof d?.code!=='string'||d.code.length>160||!await equals(d.code,env.RN_ANALYTICS_SETUP))bad(403,'啟用碼不正確');
  const w=await db.prepare('INSERT OR IGNORE INTO rn_analytics_admins(singleton,uid,created) VALUES(1,?,?)').bind(u.id,Date.now()).run();
  if(!w.meta.changes)bad(409,'管理員已啟用');return {ok:true};
 }
 if(p==='/api/usage-summary'&&m==='GET'){
  if(owner?.uid!==u.id)bad(403,'只有網站管理員可以看數據');
  const from=day(Date.now()-13*86400000);
  await db.prepare('DELETE FROM rn_usage_daily WHERE day<?').bind(day(Date.now()-90*86400000)).run();
  const [top,features,trend]=await Promise.all([
   db.prepare('SELECT (SELECT COUNT(*) FROM users) AS accounts,(SELECT COUNT(*) FROM teams) AS teams,(SELECT COUNT(*) FROM pool_groups) AS groups').first(),
   db.prepare('SELECT feature,COUNT(*) AS opens,SUM(seconds) AS seconds,SUM(errors) AS errors,SUM((error_mask & 1)>0) AS script_errors,SUM((error_mask & 2)>0) AS async_errors,SUM((error_mask & 4)>0) AS task_errors FROM rn_usage_daily WHERE day>=? GROUP BY feature ORDER BY opens DESC').bind(from).all(),
   db.prepare('SELECT day,COUNT(DISTINCT browser_day) AS browsers,COUNT(*) AS opens,SUM(errors) AS errors FROM rn_usage_daily WHERE day>=? GROUP BY day ORDER BY day DESC').bind(from).all()
  ]);
  return {from,today:day(),top,features:features.results,trend:trend.results};
 }
 bad(404,'找不到統計操作');
}
