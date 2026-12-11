/* SQLite test database and mocked Discord HTTP responses. No remote calls. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');
const DB={prepare(query){
  const ps=sql.prepare(query);
  const bind=(...args)=>({first:async()=>ps.get(...args)||null,all:async()=>({results:ps.all(...args)}),run:async()=>ps.run(...args)});
  return {bind,...bind()};
},batch:ps=>Promise.all(ps.map(p=>p.run()))};
const originalFetch=globalThis.fetch;
try{
 await DB.prepare('CREATE TABLE users (id TEXT PRIMARY KEY,code_hash TEXT,cal TEXT,prof TEXT,weekly TEXT,ov TEXT,created INTEGER,seen INTEGER)').run();
 await DB.prepare('CREATE TABLE members (team_id TEXT,user_id TEXT)').run();
 await DB.prepare('CREATE TABLE pool_progress (uid TEXT PRIMARY KEY,data TEXT NOT NULL)').run();
 await DB.prepare('CREATE TABLE discord_link_states (uid TEXT PRIMARY KEY,state_hash TEXT NOT NULL,proof_hash TEXT NOT NULL,expires INTEGER NOT NULL)').run();
 const env={DB,DISCORD_CLIENT_ID:'111222333444555666'};
 const ctx={waitUntil(){}};
 async function request(method,path,code,body,status=200,e=env){
   const headers={'Content-Type':'application/json',...(code?{Authorization:'Bearer '+code}:{})};
   const r=await worker.fetch(new Request('http://127.0.0.1'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),e,ctx);
   assert.equal(r.status,status,status===r.status?'':await r.text());
   return r;
 }
 const reg=async()=>await (await request('POST','/api/register',null,{})).json();
 const A=await reg(),B=await reg(),base='/api/pool/discord/';
 const start=async()=>await (await request('POST',base+'start',A.code,{})).json();
 assert.equal((await request('POST',base+'start',null,{},401)).status,401);
 assert.equal((await request('POST',base+'start',A.code,{},503,{DB})).status,503);
 const {url,state,proof}=await start();
 const auth=new URL(url);
 assert.equal(auth.origin,'https://discord.com');assert.equal(auth.searchParams.get('scope'),'identify');
 assert.equal(auth.searchParams.get('code_challenge_method'),'S256');
 assert.equal(auth.searchParams.get('code_challenge'),Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof))).toString('base64url'));
 assert.equal(auth.searchParams.get('redirect_uri'),'https://raid-notes-api.laneblossom-dev.workers.dev/api/pool/discord/callback');
 const back=await request('GET',base+'callback?state='+state+'&code=test-code&iss=https%3A%2F%2Fdiscord.com',null,undefined,303);
 const where=new URL(back.headers.get('Location'));
 assert.equal(where.origin,'https://laneblossom.github.io');
 assert.equal(where.search,'');assert.match(where.hash,/code=test-code/);
 const other=await request('GET',base+'callback?state='+state+'&code=test-code&iss=https%3A%2F%2Fexample.org',null,undefined,303);
 assert(!new URL(other.headers.get('Location')).hash.includes('code='));
 const body={state,proof,code:'test-code'};
 let hits=0;
 globalThis.fetch=async (url,opts)=>{
   hits++;
   if(url==='https://discord.com/api/v10/oauth2/token'){
     assert.equal(opts.body.get('code_verifier'),proof);assert.equal(opts.body.get('code'),'test-code');
     assert(!opts.body.has('client_secret'));
     return Response.json({access_token:'test-token',token_type:'Bearer',refresh_token:'test-refresh'});
   }
   assert.equal(url,'https://discord.com/api/v10/users/@me');
   assert.equal(opts.headers.Authorization,'Bearer test-token');
   return Response.json({id:'999888777666555444',username:'not-kept',email:'not-kept@example.test'});
 };
 await request('POST',base+'finish',B.code,body,400);
 await request('POST',base+'finish',A.code,{...body,proof:'A'.repeat(56)},400);
 assert.equal(hits,0);
 const result=await (await request('POST',base+'finish',A.code,body)).json();
 assert.deepEqual(result,{ok:true,discordId:'999888777666555444'});
 assert.equal(hits,2);
 await request('POST',base+'finish',A.code,body,400);
 const dbRow=await DB.prepare('SELECT data FROM pool_progress WHERE uid=?').bind(A.id).first();
 assert.deepEqual(JSON.parse(dbRow.data),{discordId:'999888777666555444'});
 assert(!await DB.prepare('SELECT data FROM pool_progress WHERE uid=?').bind(B.id).first());
 // The tank option uses the shared profile, without overwriting other fields or Discord linking.
 await request('PUT','/api/pool/progress',A.code,{tp:'ST'});
 const me=async()=>JSON.parse((await DB.prepare('SELECT prof FROM users WHERE id=?').bind(A.id).first()).prof);
 assert.equal((await me()).tp,'ST');
 const profileState=await request('GET','/api/state',A.code);
 assert.equal((await profileState.json()).me.prof.tp,'ST');
 await request('PUT','/api/pool/progress',A.code,{tp:'invalid'},400);
 assert.equal((await me()).tp,'ST');
 await request('PUT','/api/pool/progress',A.code,{tp:'any',lv:{vali:2}});
 assert.equal((await me()).tp,'any');
 assert.deepEqual(JSON.parse((await DB.prepare('SELECT data FROM pool_progress WHERE uid=?').bind(A.id).first()).data),{discordId:'999888777666555444',lv:{vali:2}});
 const late=await start();
 await DB.prepare('UPDATE discord_link_states SET expires=0 WHERE uid=?').bind(A.id).run();
 await request('POST',base+'finish',A.code,{state:late.state,proof:late.proof,code:'test-code'},400);
 assert.equal(hits,2);
 console.log('PASS: only identify + PKCE; rejects wrong profile, bad proof, issuer, expiry and replay; only Discord ID persisted.');
} finally {globalThis.fetch=originalFetch;sql.close()}
