/* Run only against a disposable Wrangler --local database. */
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:8787';
async function req(method,path,code,body,expected=200){
 const r=await fetch(origin+'/api'+path,{method,headers:{'Content-Type':'application/json',...(code?{Authorization:'Bearer '+code}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const j=await r.json();
 assert.equal(r.status,expected,`${method} ${path}: ${r.status} ${JSON.stringify(j)}`);return j;
}
const call=(method,path,u,body,status)=>req(method,'/pool'+path,u?.code,body,status);
const jobs=['騎士','暗黑騎士','白魔法師','賢者','武士','忍者','機工士','赤魔法師'];
const weekly=Object.fromEntries(jobs.slice(0,7).map((_,i)=>[i,{on:true,from:1200,to:1560}]));
const users=await Promise.all(jobs.map((main,i)=>req('POST','/register',null,{prof:{ign:'測試 '+(i+1),main,world:'測試'},avail:{weekly}})));
const [a,b,c]=users;
await call('GET','',null,undefined,401);
const start=(await call('GET','',a));assert.equal(Object.keys(start.groups).length,0);
const {id}=await call('POST','/groups',a,{name:'測試群組',raids:['vali'],open:'staff'});
const G='/groups/'+id;
let state=await call('GET','',a),code=state.groups[id].code;
await call('PATCH',G+'/settings',b,{name:'未加入'},404);
await Promise.all(users.slice(1).map(u=>call('POST','/join',u,{code})));
await call('PATCH',G+'/settings',b,{name:'非團主'},403);
await call('PUT',G+'/prefs',b,{st:{k:'week'},wk:weekly,ord:['暗黑騎士'],ttl:['one']});
await call('PUT','/progress',b,{lv:{vali:4},got:{vali:true},st:{vali:'need'},tot:{vali:89},discordId:'123456789012345678'});
state=await call('GET','',a);
assert.equal(state.groups[id].members.length,8);
assert.equal(state.groups[id].st[b.id].k,'week');
assert.equal(state.groups[id].ttl[b.id][0],'one');
assert.equal(state.users[b.id].prof.lv.vali,4);
assert.equal(state.users[b.id].prof.discordId,undefined);
assert.equal((await call('GET','',b)).users[b.id].prof.discordId,'123456789012345678');
await call('PUT','/progress',b,{got:{},lv:{vali:2}});
assert.deepEqual((await call('GET','',b)).users[b.id].prof.got,{});
await call('PUT',G+'/prefs',b,{st:null,ttl:null});
assert.equal((await call('GET','',b)).groups[id].ttl[b.id],undefined);
const day=n=>new Date(Date.now()+n*86400000+28800000).toISOString().slice(0,10);
const session={date:day(1),from:1410,raid:'vali',label:'極 艷翼蛇鳥',lu:users.map((u,i)=>({uid:u.id,job:jobs[i]}))};
await call('POST',G+'/sessions',b,session,403);
await call('POST',G+'/sessions',a,{...session,lu:Array(8).fill(session.lu[0])},400);
const {id:sid}=await call('POST',G+'/sessions',a,session), S=G+'/sessions/'+sid;
await call('POST',G+'/sessions',a,{...session,date:day(2),from:0},409); // cross-midnight
await call('POST',G+'/sessions',a,{...session,date:day(2),from:90}); // exact end is okay
const {id:g2}=await call('POST','/groups',a,{name:'另一個群組',raids:['vali']});
const G2='/groups/'+g2;
await call('POST',G2+'/sessions',a,{...session,lu:[session.lu[0],...Array(7).fill(null)]},409);
await call('PATCH',S,b,{action:'yes',revision:1});
await call('PATCH',S,c,{action:'yes',revision:1},409);
await call('PATCH',S,c,{action:'no',revision:2});
assert.deepEqual((await call('GET','',a)).groups[id].sess.find(s=>s.id===sid).no,[c.id]);
await call('PATCH',S,b,{action:'cancel',revision:3},403);
await call('PATCH',S,a,{action:'cancel',revision:3});
assert(!(await call('GET','',a)).groups[id].sess.some(s=>s.id===sid));
await call('POST',G+'/rotate',a,{});
const guest=await req('POST','/register',null,{prof:{ign:'新成員'}});
await call('POST','/join',guest,{code},404);
await call('DELETE',G+'/members/'+b.id,a);
assert(!(await call('GET','',b)).groups[id]);
assert(!(await call('GET','',a)).groups[id].members.includes(b.id));
await call('PATCH',G+'/settings',a,{webhook:'https://example.com/not-a-discord-webhook'},400);
console.log('PASS: auth, group and member isolation, progress, preferences, session authorization, revision conflict, cross-midnight conflicts, confirmation/decline, cancellation, rotation and removal.');
