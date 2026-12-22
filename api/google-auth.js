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
    const r=await fetch(keysUrl,{redirect:'manual',signal:AbortSignal.timeout(10000)});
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
export async function googleRoute(req,env,body,auth,sha,bad,h={}){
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
    return {linked:!!await env.DB.prepare('SELECT uid FROM rn_google_links WHERE uid=?').bind(u.id).first(),googleOnly:Number(u.code_set)===0};
  }
  if(method!=='POST')bad(404,'沒有這個功能');
  const syncAuth=async()=>{
    const bearer=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
    if(googleBearer(bearer))bad(403,'請用原本的同步碼登入後再管理 Google 綁定');
    return auth(req,env);
  };
  if(action==='unlink'){
    const u=await syncAuth();
    if(Number(u.code_set)===0)bad(409,'這個帳號只靠 Google 登入，請先產生同步碼再解除綁定');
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
  const time=created();
  // A ticket is proof that this browser just finished a verified Google sign-in for `sub`, kept until the player decides.
  const useTicket=async uid=>{
    if(!proofOK(body.ticket))bad(400,'這次 Google 登入已過期，請重新開始');
    const t=await env.DB.prepare('DELETE FROM rn_google_tickets WHERE hash=? AND uid=? AND expires>? RETURNING sub').bind(await sha(body.ticket),uid,time).first();
    if(!t)bad(400,'這次 Google 登入已過期，請重新開始');
    return t.sub;
  };
  const session=async(uid,sub)=>{
    const bearer='rnG.'+random();
    const issued=await env.DB.prepare(`INSERT INTO rn_google_sessions(hash,uid,sub,expires)
      SELECT ?,uid,sub,? FROM rn_google_links WHERE sub=? AND uid=? RETURNING uid`)
      .bind(await sha(bearer),created()+30*86400000,sub,uid).first();
    if(!issued)bad(409,'綁定狀態剛剛改變了，請重新開始');
    if(h.recordDevice)await h.recordDevice(env,uid,req);
    return {bearer,id:uid};
  };
  if(action==='create'){
    // First visit with Google only: create the account after the player confirmed. Its sync code is kept but not shown.
    const sub=await useTicket('');
    if(await env.DB.prepare('SELECT uid FROM rn_google_links WHERE sub=?').bind(sub).first())bad(409,'這個 Google 帳號已經用於其他帳號，請改用「用 Google 登入」');
    const id='u'+h.rnd(10), at=h.now(), prof=h.cleanProf(body.prof||{}), av=h.cleanAvail(body.avail||{});
    await env.DB.batch([
      env.DB.prepare('INSERT INTO users(id,code_hash,cal,prof,weekly,ov,created,seen,code_set) VALUES(?,?,?,?,?,?,?,?,0)')
        .bind(id,await sha(h.newCode()),h.rnd(20),JSON.stringify(prof),JSON.stringify(av.weekly),JSON.stringify(av.ov),at,at),
      env.DB.prepare('INSERT INTO rn_google_links(uid,sub) VALUES(?,?)').bind(id,sub)
    ]);
    return session(id,sub);
  }
  if(action==='choose'){
    // Two accounts, one Google: this browser proved the sync-code account, the ticket proved the Google one. The player picks.
    if(!['this','other'].includes(body.keep))bad(400,'請選要讓哪一個帳號跟著 Google');
    const u=await syncAuth(), sub=await useTicket(u.id);
    const owner=await env.DB.prepare('SELECT u.id,u.code_set FROM rn_google_links l JOIN users u ON u.id=l.uid WHERE l.sub=?').bind(sub).first();
    if(!owner||owner.id===u.id)bad(409,'綁定狀態剛剛改變了，請重新整理');
    if(body.keep==='other')return {kept:'other',...await session(owner.id,sub)};
    if(await env.DB.prepare('SELECT sub FROM rn_google_links WHERE uid=?').bind(u.id).first())bad(409,'這個帳號已經綁定另一個 Google 帳號');
    // The other account would lose its only way in if it was Google-only: give it a sync code now, shown once.
    const otherCode=Number(owner.code_set)===0?h.newCode():null;
    await env.DB.batch([
      ...(otherCode?[env.DB.prepare('UPDATE users SET code_hash=?, code_set=1 WHERE id=? AND code_set=0').bind(await sha(otherCode),owner.id)]:[]),
      env.DB.prepare('DELETE FROM rn_google_sessions WHERE uid=?').bind(owner.id),
      env.DB.prepare('DELETE FROM rn_google_links WHERE uid=? AND sub=?').bind(owner.id,sub),
      env.DB.prepare('INSERT INTO rn_google_links(uid,sub) VALUES(?,?)').bind(u.id,sub)
    ]);
    return {kept:'this',linked:true,...(otherCode?{otherCode}:{})};
  }
  if(!['start','finish'].includes(action))bad(404,'沒有這個功能');
  if(!['link','login'].includes(body.mode))bad(400,'登入方式不正確');
  const u=body.mode==='link'?await syncAuth():null, uid=u?.id||'';
  if(action==='start'){
    if(!proofOK(body.challenge))bad(400,'登入驗證碼格式不正確');
    const state=random(), nonce=random(), ipHash=await sha(env.GOOGLE_CLIENT_SECRET+'\0'+(req.headers.get('CF-Connecting-IP')||'local'));
    const [,,,added]=await env.DB.batch([
      env.DB.prepare('DELETE FROM rn_google_states WHERE expires<=?').bind(time),
      env.DB.prepare('DELETE FROM rn_google_sessions WHERE expires<=?').bind(time),
      env.DB.prepare('DELETE FROM rn_google_tickets WHERE expires<=?').bind(time),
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
  const response=await fetch(tokenUrl,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),body:new URLSearchParams({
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
    if(mine?.sub===sub)return {linked:true};
    if(mine)bad(409,'無法綁定：這個帳號已經綁定另一個 Google 帳號');
    // This Google account already belongs to another Raid Notes account: let the player choose, never merge.
    const owner=await env.DB.prepare('SELECT uid FROM rn_google_links WHERE sub=?').bind(sub).first();
    if(!owner||!h.accountSummary)bad(409,'無法綁定，請再試一次');
    const ticket=await issueTicket(sub,uid);
    return {choose:true,ticket,accounts:{this:await h.accountSummary(env,uid),other:await h.accountSummary(env,owner.uid)}};
  }
  const linkedTo=await env.DB.prepare('SELECT uid FROM rn_google_links WHERE sub=?').bind(sub).first();
  if(linkedTo)return session(linkedTo.uid,sub);
  // Google not used here yet: ask once (create a new account, or sign in with a sync code first). Nothing is created yet.
  return {create:true,ticket:await issueTicket(sub,'')};
  async function issueTicket(sub,uid){
    const ticket=random();
    await env.DB.prepare('INSERT INTO rn_google_tickets(hash,sub,uid,expires) VALUES(?,?,?,?)').bind(await sha(ticket),sub,uid,created()+600000).run();
    return ticket;
  }
}
