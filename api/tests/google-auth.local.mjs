import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(q){const p=sql.prepare(q);const bind=(...a)=>({first:async()=>p.get(...a)||null,all:async()=>({results:p.all(...a)}),run:async()=>({meta:{changes:Number(p.run(...a).changes)}})});return {bind,...bind()}},
 async batch(items){sql.exec('BEGIN');try{const v=[];for(const i of items)v.push(await i.run());sql.exec('COMMIT');return v}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'isolated-test-only'};
const ctx={waitUntil(){}},request=async(method,path,credential,body,want=200,e=env)=>{
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{method,headers:{...(credential?{Authorization:'Bearer '+credential}:{}),'Content-Type':'application/json'},body:body==null?undefined:JSON.stringify(body)}),e,ctx);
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
 let state=await start('login');
 await finish(state,null,404);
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
 await finish(await start('link',b.code),b.code,409);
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
}finally{globalThis.fetch=orig}
