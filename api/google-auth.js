// Authentication only. Never keep provider access tokens, refresh tokens, or profile data.
const prefix='/api/google/';
const site='https://laneblossom.github.io/raid-notes/';
const live='https://raid-notes-api.laneblossom-dev.workers.dev';
const tokenUrl='https://oauth2.googleapis.com/token';
const keysUrl='https://www.googleapis.com/oauth2/v3/certs';
const text=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const challenge=async s=>b64(await crypto.subtle.digest('SHA-256',text.encode(s)));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const proofOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
export const googleBearer=x=>typeof x==='string'&&/^rnG\.[A-Za-z0-9_-]{43}$/.test(x);
const settings=env=>{
  const local=env.GOOGLE_LOCAL_TEST==='1';
  return {callback:(local?'http://127.0.0.1:8787':live)+prefix+'callback',view:(local?'http://127.0.0.1:8765/':site)+'me.html'};
};
const enabled=env=>/^[\w-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID||'')&&!!env.GOOGLE_CLIENT_SECRET;
const created=Date.now;
export async function googleUser(env,bearer,sha){
  if(!googleBearer(bearer)||!enabled(env))return null;
  return env.DB.prepare(`SELECT u.* FROM rn_google_sessions g JOIN rn_google_links l ON l.uid=g.uid AND l.sub=g.sub
    JOIN users u ON u.id=g.uid WHERE g.hash=? AND g.expires>?`).bind(await sha(bearer),created()).first();
}
async function subject(jwt,client,nonce,bad){
  try{
    if(typeof jwt!=='string'||jwt.length>16000)throw Error();
    const parts=jwt.split('.');
    if(parts.length!==3||!parts.every(x=>/^[A-Za-z0-9_-]+$/.test(x)))throw Error();
    const [h,p,s]=parts,parse=x=>JSON.parse(new TextDecoder().decode(unb64(x))),head=parse(h),data=parse(p);
    if(head.alg!=='RS256'||typeof head.kid!=='string'||!head.kid||head.kid.length>128)throw Error();
    const r=await fetch(keysUrl,{redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error();
    const jwk=(await r.json()).keys?.find(x=>x.kid===head.kid&&x.kty==='RSA'&&(!x.alg||x.alg==='RS256'));
    if(!jwk)throw Error();
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,unb64(s),text.encode(h+'.'+p)))throw Error();
    const ts=Math.floor(created()/1000);
    if(!['https://accounts.google.com','accounts.google.com'].includes(data.iss)||
      data.aud!==client||(data.azp!==undefined&&data.azp!==client)||
      !Number.isInteger(data.exp)||data.exp<=ts||!Number.isInteger(data.iat)||data.iat>ts+60||data.iat<ts-600||
      data.nonce!==nonce||typeof data.sub!=='string'||!/^[-_A-Za-z0-9]{1,255}$/.test(data.sub))throw Error();
    return data.sub;
  }catch{bad(401,'Google 身分驗證沒成功，請從網站重新登入');}
}
export async function googleRoute(req,env,body,auth,sha,bad){
  const url=new URL(req.url), action=url.pathname.slice(prefix.length), method=req.method, cfg=settings(env);
  if(action==='config'&&method==='GET')return {enabled:enabled(env)};
  if(!enabled(env))bad(503,'目前還沒開啟 Google 登入');
  if(action==='callback'&&method==='GET'){
    const state=url.searchParams.get('state'), code=url.searchParams.get('code'), error=url.searchParams.get('error');
    const dest=new URL(cfg.view), p=new URLSearchParams();
    if(proofOK(state))p.set('state',state);
    if(proofOK(state)&&code&&code.length<=512&&!error)p.set('code',code);
    else p.set('cancel','1');
    dest.hash='google-return&'+p.toString();
    return new Response(null,{status:303,headers:{Location:dest.href,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }
  const origin=req.headers.get('Origin');
  if(origin&&origin!==(new URL(cfg.view)).origin)bad(403,'不支援從這個網頁登入');
  if(action==='status'&&method==='GET'){
    const u=await auth(req,env);
    return {linked:!!await env.DB.prepare('SELECT uid FROM rn_google_links WHERE uid=?').bind(u.id).first()};
  }
  if(method!=='POST')bad(404,'沒有這個功能');
  const syncAuth=async()=>{
    const bearer=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
    if(googleBearer(bearer))bad(403,'請用原本的同步碼登入後再管理 Google 綁定');
    return auth(req,env);
  };
  if(action==='unlink'){
    const u=await syncAuth();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM rn_google_links WHERE uid=?').bind(u.id),
      env.DB.prepare('DELETE FROM rn_google_sessions WHERE uid=?').bind(u.id),
      env.DB.prepare('DELETE FROM rn_google_states WHERE uid=?').bind(u.id)
    ]);
    return {ok:true};
  }
  if(action==='signout'){
    const bearer=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
    if(!googleBearer(bearer))bad(400,'這不是 Google 登入工作階段');
    await env.DB.prepare('DELETE FROM rn_google_sessions WHERE hash=?').bind(await sha(bearer)).run();
    return {ok:true};
  }
  if(!body||typeof body!=='object')bad(400,'資料格式不正確');
  if(!['start','finish'].includes(action))bad(404,'沒有這個功能');
  if(!['link','login'].includes(body.mode))bad(400,'登入方式不正確');
  const u=body.mode==='link'?await syncAuth():null, uid=u?.id||'', time=created();
  if(action==='start'){
    if(!proofOK(body.challenge))bad(400,'登入驗證碼格式不正確');
    const state=random(), nonce=random(), ipHash=await sha(env.GOOGLE_CLIENT_SECRET+'\0'+(req.headers.get('CF-Connecting-IP')||'local'));
    const [,,added]=await env.DB.batch([
      env.DB.prepare('DELETE FROM rn_google_states WHERE expires<=?').bind(time),
      env.DB.prepare('DELETE FROM rn_google_sessions WHERE expires<=?').bind(time),
      env.DB.prepare(`INSERT INTO rn_google_states(hash,uid,challenge,nonce,expires,ip) SELECT ?,?,?,?,?,?
        WHERE (SELECT count(*) FROM rn_google_states WHERE ip=?)<20`)
        .bind(await sha(state),uid,body.challenge,nonce,time+600000,ipHash,ipHash)
    ]);
    if(!added.meta.changes)bad(429,'登入嘗試太多次，請稍等幾分鐘');
    const to=new URL('https://accounts.google.com/o/oauth2/v2/auth');
    to.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:cfg.callback,response_type:'code',scope:'openid',
      prompt:'select_account',state,nonce,code_challenge:body.challenge,code_challenge_method:'S256'});
    return {state,url:to.href};
  }
  if(!proofOK(body.state)||!proofOK(body.proof)||typeof body.code!=='string'||!body.code||body.code.length>512)bad(400,'登入連結不完整');
  const state=await env.DB.prepare('DELETE FROM rn_google_states WHERE hash=? AND uid=? AND challenge=? AND expires>? RETURNING nonce')
    .bind(await sha(body.state),uid,await challenge(body.proof),time).first();
  if(!state)bad(400,'這次登入已過期，請從網站重試');
  const response=await fetch(tokenUrl,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),body:new URLSearchParams({
    client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:cfg.callback,code:body.code,
    code_verifier:body.proof,grant_type:'authorization_code'
  })});
  if(!response.ok)bad(502,'Google 沒有完成登入，請再試一次');
  const sub=await subject((await response.json()).id_token,env.GOOGLE_CLIENT_ID,state.nonce,bad);
  if(u){
    // Already-linked Google accounts never merge or replace another profile.
    await env.DB.prepare(`INSERT OR IGNORE INTO rn_google_links(uid,sub) SELECT id,? FROM users WHERE id=? AND code_hash=?`)
      .bind(sub,uid,u.code_hash).run();
    const mine=await env.DB.prepare('SELECT sub FROM rn_google_links WHERE uid=?').bind(uid).first();
    if(mine?.sub!==sub)bad(409,'無法綁定：這個帳號已有綁定，或這個 Google 帳號已用於其他帳號');
    return {linked:true};
  }
  const bearer='rnG.'+random();
  const issued=await env.DB.prepare(`INSERT INTO rn_google_sessions(hash,uid,sub,expires)
    SELECT ?,uid,sub,? FROM rn_google_links WHERE sub=? RETURNING uid`)
    .bind(await sha(bearer),created()+30*86400000,sub).first();
  if(!issued)bad(404,'這個 Google 帳號還沒綁定。請先用同步碼登入，再到個人設定綁定。');
  return {bearer,id:issued.uid};
}
