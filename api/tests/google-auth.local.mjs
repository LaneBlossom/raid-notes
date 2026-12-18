import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
import {deviceKind} from '../device-kind.js';
const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(q){const p=sql.prepare(q);const bind=(...a)=>({first:async()=>p.get(...a)||null,all:async()=>({results:p.all(...a)}),run:async()=>({meta:{changes:Number(p.run(...a).changes)}})});return {bind,...bind()}},
 async batch(items){sql.exec('BEGIN');try{const v=[];for(const i of items)v.push(await i.run());sql.exec('COMMIT');return v}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'isolated-test-only'};
let ua='';
const ctx={waitUntil(){}},request=async(method,path,credential,body,want=200,e=env)=>{
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{method,headers:{...(ua?{'User-Agent':ua}:{}),...(credential?{Authorization:'Bearer '+credential}:{}),'Content-Type':'application/json'},body:body==null?undefined:JSON.stringify(body)}),e,ctx);
 assert.equal(r.status,want,want===r.status?'':await r.clone().text());
 return want===303?r:await r.json();
};
const orig=globalThis.fetch;
const kp=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',kp.publicKey),kid:'test-key',alg:'RS256'};
const b64=v=>Buffer.from(v).toString('base64url');
const sign=async claims=>{const s=b64(JSON.stringify({alg:'RS256',kid:jwk.kid}))+'.'+b64(JSON.stringify(claims));return s+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',kp.privateKey,Buffer.from(s)))};
let nonce,expectedProof,sub='123456789012345678901',fault='',calls=0;
const start=async(mode,credential=null)=>{
 const proof=b64(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=b64(await crypto.subtle.digest('SHA-256',Buffer.from(proof)));
 const a=await request('POST','/api/google/start',credential,{mode,challenge});
 const target=new URL(a.url);
 assert.equal(target.origin,'https://accounts.google.com');
 assert.equal(target.searchParams.get('scope'),'openid');
 assert.equal(target.searchParams.get('code_challenge'),challenge);
 assert.equal(target.searchParams.get('code_challenge_method'),'S256');
 assert.equal(target.searchParams.get('state'),a.state);
 nonce=target.searchParams.get('nonce');expectedProof=proof;
 return {mode,state:a.state,proof,code:'mock-google-code'};
};
const finish=(a,credential,status)=>request('POST','/api/google/finish',credential,a,status);
try{
 globalThis.fetch=async (u,o)=>{
  if(u==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[jwk]});
  assert.equal(u,'https://oauth2.googleapis.com/token');calls++;
  assert.equal(o.body.get('code_verifier'),expectedProof);
  const t=Math.floor(Date.now()/1000);
  const jwt=await sign({iss:'https://accounts.google.com',aud:fault==='aud'?'wrong':env.GOOGLE_CLIENT_ID,
   nonce:fault==='nonce'?'wrong':nonce,iat:t,exp:fault==='exp'?t-1:t+600,sub,email:'should-not-be-kept@example.test',picture:'not-kept'});
  return Response.json({id_token:fault==='sig'?jwt.slice(0,-10)+'aaaaaaaaaa':jwt,access_token:'not-kept'});
 };
 const a=await request('POST','/api/register',null,{prof:{ign:'Original'}});
 const b=await request('POST','/api/register',null,{prof:{ign:'Other'}});
 assert.deepEqual(await request('GET','/api/google/config',null,null,200,{DB}),{enabled:false});
 await request('POST','/api/google/start',null,{mode:'link',challenge:'A'.repeat(43)},401);
 const users0=sql.prepare('SELECT count(*) n FROM users').get().n;
 let state=await start('login');
 const ask=await finish(state,null,200);
 assert.equal(ask.create,true);assert.match(ask.ticket,/^[A-Za-z0-9_-]{43}$/);
 assert.equal(sql.prepare('SELECT count(*) n FROM users').get().n,users0,'asking must not create an account');
 assert.equal(sql.prepare('SELECT count(*) n FROM rn_google_links').get().n,0);
 sql.exec('DELETE FROM rn_google_tickets');
 for(const kind of ['aud','nonce','exp','sig']){
  fault=kind;await finish(await start('link',a.code),a.code,401);
 }
 fault='';
 state=await start('link',a.code);
 const redirect=await request('GET','/api/google/callback?state='+state.state+'&code=test',null,null,303);
 assert.match(redirect.headers.get('location'),/^https:\/\/laneblossom.github.io\/raid-notes\/me.html#google-return&/);
 const before=calls;
 await finish(state,b.code,400);await finish({...state,proof:'z'.repeat(43)},a.code,400);assert.equal(calls,before);
 assert.deepEqual(await finish(state,a.code,200),{linked:true});await finish(state,a.code,400);
 const conflict=await finish(await start('link',b.code),b.code,200);
 assert.equal(conflict.choose,true);
 assert.equal(conflict.accounts.this.ign,'Other');assert.equal(conflict.accounts.other.ign,'Original');
 assert.equal(conflict.accounts.other.googleOnly,false);
 sql.exec('DELETE FROM rn_google_tickets');
 const r=await finish(await start('login'),null,200);
 assert.equal(r.id,a.id);assert.match(r.bearer,/^rnG\./);
 const old=(await request('GET','/api/state',a.code)).me;
 const restored=(await request('GET','/api/state',r.bearer)).me;
 assert.deepEqual(restored,old);assert.equal(restored.prof.ign,'Original');
 assert.deepEqual({...sql.prepare('SELECT * FROM rn_google_links').get()},{uid:a.id,sub});
 assert.notEqual(sql.prepare('SELECT hash FROM rn_google_sessions').get().hash,r.bearer);
 await request('POST','/api/rotate',r.bearer,{},403);
 await request('POST','/api/google/unlink',r.bearer,{},403);
 await request('POST','/api/google/signout',r.bearer,{});
 await request('GET','/api/state',r.bearer,null,401);
 const r2=await finish(await start('login'),null,200);
 await request('POST','/api/google/unlink',a.code,{});
 await request('GET','/api/state',r2.bearer,null,401);
 await request('GET','/api/state',a.code);
 assert.equal(sql.prepare('SELECT count(*) n FROM rn_google_links').get().n,0);
 console.log('PASS Google: same account and unchanged sync code, invalid claims/secret proof/replay, conflict, signout, unlink revocation, minimal data');

 // ---------- Plan B: create with Google, two accounts choose one ----------
 const count=q=>sql.prepare(q).get().n;
 const login=async()=>finish(await start('login'),null,200);
 // Create: the confirmation ticket is single use, bound to "no account", and creates a Google-only account.
 sub='222222222222222222222';
 ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
 let q=await login();assert.equal(q.create,true);
 await request('POST','/api/google/create',null,{ticket:'x'.repeat(43)},400);
 const c=await request('POST','/api/google/create',null,{ticket:q.ticket,prof:{ign:'GoogleOnly',main:'WHM'}});
 assert.match(c.bearer,/^rnG\./);assert.equal(c.code,undefined,'no sync code is handed out on create');
 await request('POST','/api/google/create',null,{ticket:q.ticket},400);
 let me=(await request('GET','/api/state',c.bearer)).me;
 assert.equal(me.googleOnly,true);assert.equal(me.prof.ign,'GoogleOnly');
 assert.equal(sql.prepare('SELECT code_set FROM users WHERE id=?').get(c.id).code_set,0);
 assert.equal((await login()).id,c.id,'second Google login goes to the same account');
 // A ticket issued for a link cannot be used to create; a sub that got linked meanwhile cannot create a second account.
 sub='333333333333333333333';q=await login();
 const sneak=await request('POST','/api/register',null,{prof:{ign:'Sneak'}});
 const t3=await finish(await start('link',sneak.code),sneak.code,200);assert.deepEqual(t3,{linked:true});
 await request('POST','/api/google/create',null,{ticket:q.ticket},409);

 // Two accounts, case "this": the other account is Google-only, so it must get a sync code now or it is lost (lockout case 2).
 sub='222222222222222222222';
 ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
 const d=await request('POST','/api/register',null,{prof:{ign:'DeviceTwo'}});
 let pick=await finish(await start('link',d.code),d.code,200);
 assert.equal(pick.choose,true);assert.equal(pick.accounts.other.ign,'GoogleOnly');assert.equal(pick.accounts.other.googleOnly,true);
 assert.deepEqual(pick.accounts.other.devices.map(x=>x.kind),['iPhone・Safari']);
 assert.deepEqual(pick.accounts.this.devices.map(x=>x.kind),['Windows・Chrome']);
 await request('POST','/api/google/choose',d.code,{ticket:pick.ticket,keep:'maybe'},400);
 await request('POST','/api/google/choose',a.code,{ticket:pick.ticket,keep:'this'},400);   // ticket belongs to account d
 const cSession=c.bearer;
 const moved=await request('POST','/api/google/choose',d.code,{ticket:pick.ticket,keep:'this'});
 assert.equal(moved.kept,'this');assert.match(moved.otherCode,/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
 await request('POST','/api/google/choose',d.code,{ticket:pick.ticket,keep:'this'},400);  // single use
 await request('GET','/api/state',cSession,null,401);                                     // Google sessions of the other account end
 assert.equal(count(`SELECT count(*) n FROM rn_google_sessions WHERE uid='${c.id}'`),0);
 assert.equal((await request('POST','/api/login',null,{code:moved.otherCode})).id,c.id,'the left account is still reachable by its new code');
 assert.equal((await request('GET','/api/state',moved.otherCode)).me.googleOnly,undefined);
 assert.equal((await login()).id,d.id,'Google now opens the chosen account');

 // Two accounts, case "other": this device switches to the Google account; its own account stays intact (lockout case 1:
 // the page must make the player keep this account's sync code first, the server never touches it).
 const e2=await request('POST','/api/register',null,{prof:{ign:'DeviceThree'}});
 pick=await finish(await start('link',e2.code),e2.code,200);assert.equal(pick.other,undefined);assert.equal(pick.accounts.other.ign,'DeviceTwo');
 const left=await request('POST','/api/google/choose',e2.code,{ticket:pick.ticket,keep:'other'});
 assert.equal(left.kept,'other');assert.equal(left.id,d.id);assert.match(left.bearer,/^rnG\./);
 assert.equal((await request('GET','/api/state',left.bearer)).me.prof.ign,'DeviceTwo');
 assert.equal((await request('GET','/api/state',e2.code)).me.prof.ign,'DeviceThree','the account not kept is unchanged');
 assert.equal(count(`SELECT count(*) n FROM rn_google_links WHERE uid='${e2.id}'`),0);
 // Cancel = never calling choose: nothing changes and the ticket simply expires.
 pick=await finish(await start('link',e2.code),e2.code,200);
 assert.equal((await login()).id,d.id);assert.equal(count(`SELECT count(*) n FROM rn_google_links WHERE uid='${e2.id}'`),0);
 sql.exec(`UPDATE rn_google_tickets SET expires=0`);
 await request('POST','/api/google/choose',e2.code,{ticket:pick.ticket,keep:'this'},400);

 // Google-only accounts: the first sync code can be created from the Google session, only once; unlink needs a code.
 sub='444444444444444444444';q=await login();
 const g=await request('POST','/api/google/create',null,{ticket:q.ticket});
 const first=await request('POST','/api/rotate',g.bearer,{});
 assert.match(first.code,/^[A-Z0-9]{4}-/);
 await request('POST','/api/rotate',g.bearer,{},403);
 assert.equal((await request('POST','/api/login',null,{code:first.code})).id,g.id);
 sql.prepare('UPDATE users SET code_set=0 WHERE id=?').run(g.id);
 await request('POST','/api/google/unlink',first.code,{},409);

 // Device kinds: only "OS・browser" and an hour-rounded time; no UA, no IP; five kinds at most.
 assert.equal(deviceKind('Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36'),'Android・Samsung');
 assert.equal(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Line/13.0.0'),'iPhone・LINE 內建');
 assert.equal(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0'),'Mac・Edge');
 assert.equal(deviceKind(''),null);
 for(const os of ['X11; Linux x86_64','X11; CrOS x86_64 14541.0.0','Linux; Android 14; Pixel 8','iPad; CPU OS 17_0 like Mac OS X','Windows NT 10.0; Win64; x64','Macintosh; Intel Mac OS X 10_15_7']){
  ua=`Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Firefox/133.0`;await request('POST','/api/login',null,{code:a.code});
 }
 const kinds=sql.prepare('SELECT * FROM rn_device_kinds WHERE uid=?').all(a.id);
 assert.equal(kinds.length,5);
 assert.ok(kinds.every(k=>Object.keys(k).join()==='uid,kind,last'&&k.last%3600000===0&&!/Mozilla|AppleWebKit|\d+\.\d+/.test(k.kind)));
 assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM rn_device_kinds').all()).includes('127.0.0.1'));
 assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM rn_google_tickets').all()).includes('should-not-be-kept'));
 console.log('PASS Google plan B: create after confirm (single-use ticket, no code shown), two accounts keep-this (Google-only account gets a code) / keep-other (own account untouched), cancel, first code once, unlink guard, coarse device kinds');
}finally{globalThis.fetch=orig}
