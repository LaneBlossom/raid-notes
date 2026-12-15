import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const DB={prepare(query){
 const ps=sql.prepare(query);
 const bind=(...args)=>({
  first:async()=>ps.get(...args)||null,all:async()=>({results:ps.all(...args)}),read:/^\s*SELECT\b/i.test(query),
  run:async()=>{const r=ps.run(...args);return {meta:{changes:Number(r.changes)}}}
 });
 return {bind,...bind()};
},batch:ps=>Promise.all(ps.map(p=>p.read?p.all():p.run()))};
const background=[],ctx={waitUntil(p){background.push(p)}};
async function call(M,path,who,data,status=200){
 const r=await worker.fetch(new Request('http://127.0.0.1'+path,{
  method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},
  body:data===undefined?undefined:JSON.stringify(data)
 }),{DB},ctx);
 const j=await r.json();
 if(status!==null)assert.equal(r.status,status,JSON.stringify(j));
 return status===null?{status:r.status,j}:j;
}
const reg=(ign,main='機工士',alts=[])=>call('POST','/api/register',null,{prof:{ign,main,alts,tp:'ST',world:'test'}});
const [owner,a,b,c,d,outsider]=await Promise.all([reg('Owner','騎士'),reg('A'),reg('B'),reg('C'),reg('D'),reg('E')]);
const date=new Date(Date.now()+86400000+8*3600000).toISOString().slice(0,10);
const root='/api/pool';
async function group(name,selfFill,people){
 const {id}=await call('POST',root+'/groups',owner,{name,raids:['necron'],selfFill});
 const {groups}=await call('GET',root,owner);
 for(const who of people)await call('POST',root+'/join',who,{code:groups[id].code});
 return id;
}
const g=await group('Review',false,[a,b,c,d]),auto=await group('Direct',true,[a,b,c,d]);
async function session(g,from){
 const {id}=await call('POST',root+'/groups/'+g+'/sessions',owner,
   {date,from,raid:'necron',lu:[{uid:owner.id,job:'騎士'},...Array(7).fill(null)]});
 return id;
}
const s=await session(g,1200),t=await session(auto,840);
const get=async (who,id=g,sid=s)=>(await call('GET',root,who)).groups[id].sess.find(x=>x.id===sid);
const change=(who,action,data,status=200,id=g,sid=s)=>call('PATCH',root+'/groups/'+id+'/sessions/'+sid,who,{action,...data},status);
const job='機工士';
await change(outsider,'fill',{revision:1,slot:6,job},404);
await change(a,'fill',{revision:1,slot:0,job},400);
assert.equal((await change(a,'fill',{revision:1,slot:6,job})).mode,'requested');
assert.deepEqual((await get(a)).fills,[{uid:a.id,slot:6,job}]);
assert.deepEqual((await get(b)).fills,[]);
assert.deepEqual((await get(owner)).fills,[{uid:a.id,slot:6,job}]);
assert.equal((await get(owner)).lu[6],null);
await change(b,'fill-approve',{revision:1,uid:a.id,slot:6,job},403);
await change(a,'fill-withdraw',{revision:1});
assert.deepEqual((await get(owner)).fills,[]);
await change(a,'fill',{revision:1,slot:6,job});
await change(c,'fill',{revision:1,slot:6,job});
await change(owner,'fill-reject',{revision:1,uid:c.id});
assert.deepEqual((await get(c)).fills,[]);
await change(c,'fill',{revision:1,slot:7,job});
await change(owner,'fill-approve',{revision:1,uid:a.id,slot:6,job});
assert.deepEqual((await get(a)).lu[6],{uid:a.id,job});
assert.equal((await get(a)).lu[0].uid,owner.id);
assert((await get(a)).ok.includes(a.id));
assert.equal((await call('GET',root,a)).users[a.id].prof.tp,'ST');
await change(a,'fill',{revision:2,slot:5,job},409);
await change(owner,'fill-approve',{revision:1,uid:c.id,slot:7,job},409);
await change(owner,'fill-approve',{revision:2,uid:c.id,slot:7,job});
const existing=await session(auto,1200+120);
await change(c,'fill',{revision:1,slot:6,job},200,auto,existing);
const x=await Promise.all([change(b,'fill',{revision:1,slot:6,job},null,auto,t),change(d,'fill',{revision:1,slot:6,job},null,auto,t)]);
assert.deepEqual(x.map(x=>x.status).sort(),[200,409]);
assert.equal(x.find(x=>x.status===200).j.mode,'joined');
const winner=(await get(owner,auto,t)).lu[6].uid,tw=winner===b.id?b:d;
assert((await get(owner,auto,t)).ok.includes(winner));
// Put a separate fixed-team booking in the same time window; rejected before either join or request.
const fixed=await call('POST','/api/teams',tw,{name:'Fixed time',raid:'m5s'});
await call('POST','/api/join',tw,{code:fixed.code,slot:'D1',job,ign:'Fixed'});
await call('PUT','/api/teams/'+fixed.id+'/conf',tw,{conf:[{date,from:1200,to:1320}]});
await change(tw,'fill',{revision:3,slot:5,job},409);
await Promise.all(background);
console.log('PASS: private request, withdraw/reject, owner approval, self-fill race, no displaced players, profile preference unchanged, conflict blocked');


const capRaids=['necron','ifrit','garuda','titan','levi','ramuh'];
await call('POST',root+'/groups',owner,{name:'Too many',raids:capRaids},400);
const settingsPath=root+'/groups/'+g+'/settings';
await call('PATCH',settingsPath,owner,{raids:capRaids.slice(0,5)});
await call('PATCH',settingsPath,owner,{raids:capRaids},400);
sql.prepare("UPDATE pool_groups SET settings=json_set(settings, '$.raids', json(?)) WHERE id=?").run(JSON.stringify(capRaids),g);
await call('PATCH',settingsPath,owner,{name:'Legacy name preserved'});
let legacy=(await call('GET',root,owner)).groups[g];
assert.deepEqual(legacy.raids,capRaids);
await call('PATCH',settingsPath,owner,{raids:[...capRaids.slice(0,5),'shiva']},400);
await call('PATCH',settingsPath,owner,{raids:capRaids.slice(1)});
legacy=(await call('GET',root,owner)).groups[g];
assert.deepEqual(legacy.raids,capRaids.slice(1));
console.log('PASS: group raid cap; legacy settings retained');



// Local webhook capture only: never contact Discord.
const noticeGroup=await group('週末刷坐騎小隊',false,[a,b,c]);
const hook='https://discord.com/api/webhooks/example/not-a-real-hook';
sql.prepare('UPDATE pool_groups SET webhook=? WHERE id=?').run(hook,noticeGroup);
for(const [user,notify,discordId] of [[owner,true,'111111111111111111'],[a,true,'222222222222222222'],[b,false,'333333333333333333'],[c,true,'444444444444444444']]){
 sql.prepare('UPDATE pool_members SET prefs=? WHERE gid=? AND uid=?').run(JSON.stringify({notify}),noticeGroup,user.id);
 sql.prepare('INSERT OR REPLACE INTO pool_progress(uid,data) VALUES(?,?)').run(user.id,JSON.stringify({discordId}));
}
const messages=[],originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,hook+'?wait=true');
  assert.equal(options.redirect,'manual');
  messages.push(JSON.parse(options.body));
  return new Response('{}');
 };
 await call('POST',root+'/groups/'+noticeGroup+'/sessions',owner,{
  date,from:1050,raid:'necron',
  lu:[{uid:owner.id,job:'騎士'},null,null,null,{uid:a.id,job},{uid:b.id,job},null,null]
 });
 await Promise.all(background);
 assert.equal(messages.length,1);
 const msg=messages[0];
 assert.match(msg.content,/待確認（2 人）：<@222222222222222222>、B/);
 assert.match(msg.content,/到揪團頁回覆是否能到/);
 assert.match(msg.content,new RegExp('#g='+noticeGroup));
 assert.doesNotMatch(msg.content,/Owner|111111111111111111|333333333333333333|444444444444444444/);
 assert.deepEqual(msg.allowed_mentions,{parse:[],users:['222222222222222222']});
}finally{globalThis.fetch=originalFetch}
console.log('PASS: open notice identifies only pending roster members; mentions stay opt-in');

const openNoticeWarnings=[],origWarn=console.warn;
try{
 console.warn=(...args)=>openNoticeWarnings.push(args);
 globalThis.fetch=async()=>{throw new DOMException('do not log this webhook detail','TimeoutError')};
 const timeout=await call('POST',root+'/groups/'+noticeGroup+'/sessions',owner,{
  date,from:0,duration:30,raid:'necron',lu:[{uid:owner.id,job:'騎士'},...Array(7).fill(null)]
 });
 assert.equal(timeout.discord,'unconfirmed');
 assert.equal((await get(owner,noticeGroup,timeout.id)).state,'lock');
 assert.deepEqual(openNoticeWarnings[0].slice(0,5),['pool_open_discord',null,null,'send','TimeoutError']);
 assert.ok(Number.isFinite(openNoticeWarnings[0][5]));
 globalThis.fetch=async()=>new Response('{"code":50013}',{status:403});
 const rejected=await call('POST',root+'/groups/'+noticeGroup+'/sessions',owner,{
  date,from:30,duration:30,raid:'necron',lu:[{uid:owner.id,job:'騎士'},...Array(7).fill(null)]
 });
 assert.equal(rejected.discord,'check_webhook');
 assert.deepEqual(openNoticeWarnings[1].slice(0,5),['pool_open_discord',403,50013,'send','Error']);
 assert.ok(!JSON.stringify(openNoticeWarnings).includes('webhook detail'));
 let redirectCalls=0;
 globalThis.fetch=async(_url,options)=>{
  redirectCalls++;assert.equal(options.redirect,'manual');
  return new Response(null,{status:307,headers:{Location:'https://example.invalid'}});
 };
 const redirect=await call('POST',root+'/groups/'+noticeGroup+'/sessions',owner,{
  date,from:60,duration:30,raid:'necron',lu:[{uid:owner.id,job:'騎士'},...Array(7).fill(null)]
 });
 assert.equal(redirect.discord,'rejected');
 assert.equal(redirectCalls,1);
 assert.deepEqual(openNoticeWarnings[2].slice(0,5),['pool_open_discord',307,null,'send','Error']);
}finally{globalThis.fetch=originalFetch;console.warn=origWarn}
console.log('PASS: timeout and Discord rejection are distinct, no raw error details, and the session survives');


const titlePath=root+'/groups/'+g+'/titles/'+a.id;
const memberChanges=async()=>await call('GET',root,a);
await call('PUT',titlePath,a,{title:'不能自己發'},403);
await call('PUT',root+'/groups/'+g+'/titles/'+outsider.id,owner,{title:'不存在的團員'},404);
await call('PUT',titlePath,owner,{title:'甲'.repeat(25)},400);
await call('PUT',titlePath,owner,{title:'#1脾氣'});
await call('PUT',root+'/groups/'+g+'/prefs',a,{customTitle:'不能冒領',ttl:['one-mch','one-pld']});
let titleState=await memberChanges();
assert.equal(titleState.groups[g].customTitle[a.id],'#1脾氣');
assert.equal(titleState.groups[auto].customTitle[a.id],undefined);
assert.equal(titleState.users[a.id].prof.customTitle,undefined);
assert.deepEqual(titleState.groups[g].ttl[a.id],['one-mch','one-pld']);
await call('PUT',titlePath,owner,{title:''});
assert.equal((await memberChanges()).groups[g].customTitle[a.id],undefined);
console.log('PASS: owner-only group titles, member cannot override, no cross-group leak, revoke, job IDs retained');

const baseWeek={0:{on:true,from:1200,to:1440}};
const onlyTeam={0:{on:true,from:1260,to:1380}};
await call('PUT',root+'/weekly',a,{weekly:baseWeek});
async function fixedTeam(name){
 const x=await call('POST','/api/teams',owner,{name,raid:'tea'});
 await call('POST','/api/join',a,{code:x.code,slot:'D3',job:'機工士',ign:'A'});
 return x.id;
}
const fixedA=await fixedTeam('Fixed A'),fixedB=await fixedTeam('Fixed B');
await call('PUT','/api/teams/'+fixedA+'/avail',outsider,{weekly:onlyTeam},404);
await call('PUT','/api/teams/'+fixedA+'/avail',a,{weekly:onlyTeam,ov:{[date]:{off:true}}});
await call('PUT',root+'/groups/'+g+'/prefs',a,{wk:{0:{on:true,from:1170,to:1320}}});
await call('PUT',root+'/groups/'+auto+'/prefs',a,{notify:false});
let fixedState=await call('GET','/api/state',a);
assert.equal(fixedState.users[a.id].weekly[0].from,1200);
assert.equal(fixedState.teams[fixedA].avail[a.id].weekly[0].from,1260);
assert.deepEqual(fixedState.teams[fixedA].avail[a.id].ov[date],{off:true});
assert.deepEqual(fixedState.teams[fixedB].avail[a.id],{});
const poolTimeState=await memberChanges();
assert.equal(poolTimeState.groups[g].wk[a.id][0].from,1170);
assert.equal(poolTimeState.groups[auto].wk[a.id],undefined);
await call('PUT','/api/teams/'+fixedA+'/avail',a,{weekly:null});
fixedState=await call('GET','/api/state',a);
assert.equal(fixedState.teams[fixedA].avail[a.id].weekly,undefined);
assert.deepEqual(fixedState.teams[fixedA].avail[a.id].ov[date],{off:true});
await call('PUT',root+'/groups/'+g+'/prefs',a,{wk:null});
assert.equal((await memberChanges()).groups[g].wk[a.id],undefined);
await Promise.all(background);
console.log('PASS: availability isolated by account, fixed team, and pickup group; reset preserves date exceptions');

const toggled=await call('PUT','/api/raid-status',a,{kind:'busy'});
assert.equal(toggled.status.kind,'busy');
assert.equal((await call('GET','/api/raid-status',a)).status.kind,'busy');
assert.equal((await call('GET','/api/state',a)).users[a.id].status.kind,'busy');
assert.equal((await memberChanges()).users[a.id].status.kind,'busy');
await call('POST',root+'/groups/'+noticeGroup+'/sessions',owner,{
 date,from:1200,raid:'necron',lu:[{uid:owner.id,job:'騎士'},null,null,null,{uid:a.id,job},null,null,null]
},409);
assert.equal((await call('GET','/api/state',a)).teams[fixedA].avail[a.id].ov[date].off,true);
await call('PUT','/api/raid-status',a,{kind:'free'});
assert.deepEqual((await call('GET','/api/raid-status',a)).status,{});
assert.equal((await memberChanges()).users[a.id].weekly[0].from,1200);
await Promise.all(background);
console.log('PASS: site-wide status reaches fixed and pickup teams, blocks new assignments, resumes without replacing schedules');

const inviteGroup=await group('Invite',false,[]);
const invite=(await call('GET',root,owner)).groups[inviteGroup].code;
const quick=(b,status=200)=>call('POST',root+'/invite/register',null,b,status);
const countUsers=()=>sql.prepare('SELECT COUNT(*) AS n FROM users').get().n;
const beforeInvite=countUsers();
let wrong='AAAA-AAAA';if(wrong===invite)wrong='BBBB-BBBB';
await quick({invite:wrong,ign:'New player',main:'騎士'},404);
await quick({invite,ign:'  ',main:'騎士'},400);
await quick({invite,ign:'Invalid job',main:'NPC'},400);
assert.equal(countUsers(),beforeInvite,'invalid invites or profiles do not create users');
const player=await quick({invite:invite.toLowerCase(),ign:'  New player  ',main:'騎士'});
assert.equal(player.id,inviteGroup);
assert.equal(player.joined,true);
assert.notEqual(player.userId,owner.id);
assert.match(player.code,/^[A-Z2-9]{4}(?:-[A-Z2-9]{4}){2}$/);
assert.equal((await call('POST','/api/login',null,{code:player.code})).id,player.userId);
const mine=await call('GET',root,player);
assert.equal(mine.me,player.userId);
assert.equal(mine.users[player.userId].prof.ign,'New player');
assert.equal(mine.users[player.userId].prof.main,'騎士');
assert(mine.groups[inviteGroup].members.includes(player.userId));
assert.equal((await call('POST',root+'/join',player,{code:invite})).joined,false);
for(let i=2;i<30;i++){const fill=await reg('Fill '+i);await call('POST',root+'/join',fill,{code:invite});}
const capCount=countUsers();
await quick({invite,ign:'No place',main:'騎士'},409);
assert.equal(countUsers(),capCount,'full groups cannot create orphan accounts');
console.log('PASS: new invite account and membership are created together; natural retry with sync code; no orphan accounts on invalid or full invites');

const notes='/api/personal-notes', oneNote=notes+'/m8sb-';
const payload=text=>({tpl:'blank',custom:{v:1,notes:{a:text},rows:{x:[{s:'MT',k:'Test',t:'0:15'}]}}});
await call('GET',notes,null,undefined,401);
await call('PUT',oneNote,owner,{base:0,payload:{tpl:null,custom:{v:1,rows:{a:'not a list'}}}},400);
assert.equal((await call('PUT',oneNote,owner,{base:0,payload:payload('first')})).rev,1);
assert.deepEqual((await call('GET',notes,a)).notes,[]);
await call('GET',oneNote,a,undefined,404);
await call('PUT',oneNote,a,{base:1,payload:payload('wrong account')},409);
const writes=await Promise.all(['phone','desktop'].map(x=>call('PUT',oneNote,owner,{base:1,payload:payload(x)},null)));
assert.deepEqual(writes.map(x=>x.status).sort(),[200,409]);
const current=await call('GET',oneNote,owner);
assert.equal(current.rev,2);
assert(['phone','desktop'].includes(current.payload.custom.notes.a));
await call('PUT',oneNote,owner,{base:2,payload:null});
assert.equal((await call('GET',oneNote,owner)).payload,null);
assert.equal((await call('GET',notes,owner)).notes[0].deleted,1);
await call('PUT',oneNote,owner,{base:2,payload:payload('stale copy')},409);
console.log('PASS: personal notes are account-private, reject invalid data, and stale writes cannot replace edits or deletions');
sql.close();
