// 我的配裝同步與配裝短連結（第 4 批，migration 020）：只用記憶體 SQLite，不碰任何真的資料庫。
// 版本號鎖、刪除紀錄、第一次搬遷（exists／dup／quota）、額度與錯誤代碼、格式驗證、短連結、監控路由、每日清理。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
import {routeKey,purge} from '../monitor.js';
import {BIS_LIMITS,BIS_NAME_MAX,nameProblem,revokeBisShare,shareIdFrom} from '../bis-builds.js';
const names=JSON.parse(readFileSync(new URL('./fixtures/bis-names.json',import.meta.url),'utf8'));
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const op=(query,params)=>{const ps=()=>sql.prepare(query);
 return {first:async()=>ps().get(...params)??null,all:async()=>({results:ps().all(...params)}),run:async()=>({meta:{changes:Number(ps().run(...params).changes)}}),_run:()=>({meta:{changes:Number(ps().run(...params).changes)}})};};
const DB={prepare(q){return {...op(q,[]),bind:(...params)=>op(q,params)}},async batch(ps){sql.exec('BEGIN');try{const res=ps.map(p=>p._run());sql.exec('COMMIT');return res;}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,RN_ANALYTICS_SETUP:'only-for-automated-synthetic-tests'};
let pending=[];const ctx={waitUntil(v){pending.push(v)}};
const settle=async()=>{while(pending.length)await pending.shift();};
async function call(M,path,who,data,status=200,raw){
 const r=await worker.fetch(new Request('https://raid-notes-api.example'+path,{method:M,headers:{Origin:'https://laneblossom.github.io','Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:raw??(data===undefined?undefined:JSON.stringify(data))}),env,ctx);
 const v=await r.json();await settle();assert.equal(r.status,status,M+' '+path+' '+JSON.stringify(v));return v;
}
const reg=ig=>call('POST','/api/register',null,{prof:{ign:ig,main:'白魔法師'}});
const count=(route,outcome)=>sql.prepare('SELECT COALESCE(SUM(n),0) AS n FROM rn_api_daily WHERE route=? AND outcome=?').get(route,outcome).n;
const rowOf=(uid,id)=>sql.prepare('SELECT * FROM rn_bis_builds WHERE uid=? AND id=?').get(uid,id);
// 前端 bis-builds.js／bis-core.js 產生的配裝碼（v:1，有 tv、魔晶石、光武配點、選項）
const build=(n='朋友給的 7.2 畢業',item=46018)=>({v:1,tv:'7.3',d:'cruiser',j:'WHM',n,g:'author',r:'',c:'2.45',p:[[0,item,[41772,41772],null,''],[1,46019,['41773'],['DH','CRT','DET'],'keep'],[4,0,[],{CRT:120,DET:80},'skip']]});
const uuid=i=>'0f1e2d3c-'+String(i).padStart(4,'0')+'-4abc-8def-0123456789ab';
const fp=i=>String(i).padStart(16,'0').replace(/[^0-9a-f]/g,'a');

// ---- 路徑類別：短連結 id 不論長什麼樣都是 :id（全小寫字母的 id 以前會被當成固定段落）
assert.equal(routeKey('GET','/api/bis-shares/abcdefgh'),'GET bis-shares/:id','全小寫字母的短 id 也要歸成 :id');
assert.equal(routeKey('GET','/api/bis-shares/Ab3dE9xQ'),'GET bis-shares/:id');
assert.equal(routeKey('DELETE','/api/bis-shares/zzzzzzzz'),'DELETE bis-shares/:id');
assert.equal(routeKey('POST','/api/bis-shares'),'POST bis-shares');
assert.equal(routeKey('GET','/api/bis-builds'),'GET bis-builds');
assert.equal(routeKey('PUT','/api/bis-builds/'+uuid(1)),'PUT bis-builds/:id');
assert.equal(routeKey('PUT','/api/bis-builds/abcdefghij'),'PUT bis-builds/:id');
assert.equal(routeKey('POST','/api/bis-builds/import'),'POST bis-builds/import');
assert.equal(routeKey('PUT','/api/personal-notes/m8s-'),'PUT personal-notes/:id','原本的路由不受影響');

const a=await reg('配裝同步甲'),b=await reg('配裝同步乙'),c=await reg('每日上限丙'),d=await reg('搬遷丁'),e=await reg('分享戊');

// ---- 要登入
await call('GET','/api/bis-builds',null,undefined,401);
await call('PUT','/api/bis-builds/'+uuid(1),null,{base:0,build:build()},401);
await call('POST','/api/bis-shares',null,{build:build()},401);

// ---- 新增、讀回：只留已知欄位，名稱去掉控制字元、最多 48 字；來源標籤只收已知種類
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:0,build:build(' 畢業\u0007套 '),src:{k:'shot',at:1766112000000,edited:true,extra:'不該存'},fp:fp(1)});
let r=rowOf(a.id,uuid(1));
assert.equal(r.rev,1);assert.equal(r.name,'畢業套');assert.equal(r.duty,'cruiser');assert.equal(r.job,'WHM');assert.equal(r.tv,'7.3');assert.equal(r.fp,fp(1));
assert.deepEqual(JSON.parse(r.src),{k:'shot',at:1766112000000,edited:true});
let list=(await call('GET','/api/bis-builds',a)).items;
assert.equal(list.length,1);assert.deepEqual(list[0].build,{...build('畢業套')});assert.equal(list[0].deleted,false);
await call('PUT','/api/bis-builds/'+uuid(2),a,{base:0,build:build('來源亂填'),src:{k:'hack'}});
assert.equal(rowOf(a.id,uuid(2)).src,null,'不認得的來源＝手動存的');
// 名稱規則：共同樣本（前端用同一份）。超過字數、含網址都擋下，代碼 bis_name，不偷偷截斷
assert.equal(BIS_NAME_MAX,names.max);
for(const n of names.ok)assert.equal(nameProblem(n),'',n);
for(const n of names.long)assert.match(nameProblem(n),/最多 32 字/,n);
for(const n of names.url)assert.match(nameProblem(n),/網址/,n);
await call('PUT','/api/bis-builds/'+uuid(3),a,{base:0,build:build(names.ok[7])});
assert.equal([...rowOf(a.id,uuid(3)).name].length,32,'32 字剛好可以');
for(const n of [names.long[0],names.url[0],names.url[6]]){const v=await call('PUT','/api/bis-builds/'+uuid(7),a,{base:0,build:build(n)},400);assert.equal(v.code,'bis_name');}
assert.equal(rowOf(a.id,uuid(7)),undefined);
assert.equal((await call('POST','/api/bis-shares',a,{build:build('加 discord.gg/abc')},400)).code,'bis_name','短連結也擋');

// ---- 格式驗證
const reject=async(bd,status=400)=>{await call('PUT','/api/bis-builds/'+uuid(9),a,{base:0,build:bd},status);assert.equal(rowOf(a.id,uuid(9)),undefined,'被擋下的不寫入');};
await reject({...build(),v:2});
await reject({...build(),extra:1});
await reject({...build(),d:'../x'});
await reject({...build(),j:'whm'});
await reject({...build(),p:[[0,1,[],null,''],[0,2,[],null,'']]});          // 同一格兩次
await reject({...build(),p:[[0,1,[],'<script>',''] ]});
await reject({...build(),p:[[0,1,[],null,'',9]]});
sql.prepare('DELETE FROM rn_bis_builds WHERE uid=? AND id=?').run(a.id,uuid(9));
await call('PUT','/api/bis-builds/'+uuid(9),a,{},400,'{"base":0,"build":{"v":1,"d":"cruiser","j":"WHM","n":"x","p":[],"__proto__":{"polluted":1}}}');
assert.equal(({}).polluted,undefined);assert.equal(rowOf(a.id,uuid(9)),undefined);
const big={...build(),p:Array.from({length:15},(_,i)=>[i,46000+i,[41772,41772,41772,41772,41772],{A:'x'.repeat(24),B:'x'.repeat(24),C:'x'.repeat(24),D:'x'.repeat(24),E:'x'.repeat(24),F:'x'.repeat(24),G:'x'.repeat(24),H:'x'.repeat(24)},'x'.repeat(24)])};
await reject(big,413);
await call('PUT','/api/bis-builds/'+uuid(9),a,{base:0,build:{...build(),p:[]}});   // 沒有裝備的舊版配裝照收（前端測試也有）
await call('PUT','/api/bis-builds/'+uuid(9),a,{base:1,build:null});
await call('PUT','/api/bis-builds/bad id',a,{base:0,build:build()},404);
await call('PUT','/api/bis-builds/'+uuid(8),a,{base:'1',build:build()},400);
await call('PUT','/api/bis-builds/'+uuid(8),a,{base:0},400);

// ---- 版本號鎖：同時從第 1 版改，只有一個成功；409 附上雲端那一列
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:1,build:build('甲機改的')});
const lost=await call('PUT','/api/bis-builds/'+uuid(1),a,{base:1,build:build('乙機改的',46100)},409);
assert.equal(lost.code,'bis_conflict');assert.equal(lost.current.rev,2);assert.equal(lost.current.build.n,'甲機改的');
assert.equal(rowOf(a.id,uuid(1)).name,'甲機改的','輸的那邊不覆蓋');
// 改名＝同一套換名字，跟著版本號走；沒帶 src 時來源標籤保留，帶 null 才清掉
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:2,build:build('改名後')});
assert.equal(rowOf(a.id,uuid(1)).rev,3);assert.deepEqual(JSON.parse(rowOf(a.id,uuid(1)).src),{k:'shot',at:1766112000000,edited:true},'改名不弄丟來源');
await call('PUT','/api/bis-builds/'+uuid(2),a,{base:1,build:build('來源亂填'),src:{k:'rn'}});await call('PUT','/api/bis-builds/'+uuid(2),a,{base:2,build:build('來源亂填'),src:null});
assert.equal(rowOf(a.id,uuid(2)).src,null);
// 別人看不到、改不到
assert.equal((await call('GET','/api/bis-builds',b)).items.length,0);
const other=await call('PUT','/api/bis-builds/'+uuid(1),b,{base:3,build:build('別人')},409);assert.equal(other.current,null);
assert.equal(rowOf(a.id,uuid(1)).name,'改名後');

// ---- 刪除：留下不含內容的紀錄，別台用 since 拿得到
const before=(await call('GET','/api/bis-builds',a)).now;
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:0,build:null},400);
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:2,build:null},409);       // 舊版本不能刪
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:3,build:null});
r=rowOf(a.id,uuid(1));assert.equal(r.build,null);assert.equal(r.name,null);assert.equal(r.src,null);assert.equal(r.fp,null);assert.equal(r.tv,null);assert.equal(r.rev,4);
// since 是 updated>=since（同一毫秒的寫入不能漏，重複的前端看 rev 略過）。上面 uuid(2) 的最後一次寫入可能和 before
// 落在同一毫秒，那時它也會回來；所以不寫死「只有刪除那一筆」，而是照規則比：回傳的就是資料庫裡 updated>=before 的那些列。
const since=(await call('GET','/api/bis-builds?since='+before,a)).items;
const t1=since.find(x=>x.id===uuid(1));assert.ok(t1,'刪除紀錄拿得到');assert.equal(t1.deleted,true);assert.equal(t1.build,null);
assert.deepEqual(since.map(x=>x.id).sort(),sql.prepare('SELECT id FROM rn_bis_builds WHERE uid=? AND updated>=?').all(a.id,before).map(x=>x.id).sort(),'回傳的正好是 updated>=since 的列');
assert.ok(since.every(x=>rowOf(a.id,x.id).updated>=before),'沒有更早的列');
// 邊界固定測一次：updated 剛好等於 since 的那列一定要回來（改成 > 會漏掉同一毫秒的寫入）
sql.prepare('UPDATE rn_bis_builds SET updated=? WHERE uid=? AND id=?').run(before,a.id,uuid(2));
assert.ok((await call('GET','/api/bis-builds?since='+before,a)).items.some(x=>x.id===uuid(2)),'同一毫秒的寫入不漏');
// 寫回刪掉的那套（base＝刪除紀錄的版本）
await call('PUT','/api/bis-builds/'+uuid(1),a,{base:4,build:build('救回來')});
assert.equal(rowOf(a.id,uuid(1)).name,'救回來');

// ---- 總數上限 80 套（刪除紀錄不算）；修改、刪除永遠放行
const ins=sql.prepare("INSERT INTO rn_bis_builds(uid,id,rev,build,name,duty,job,created,updated) VALUES(?,?,1,?,?,'cruiser','WHM',?,?)");
for(let i=0;i<BIS_LIMITS.sets-1;i++)ins.run(b.id,'q'+String(i).padStart(7,'0'),JSON.stringify(build('q'+i)),'q'+i,Date.now(),Date.now());
await call('PUT','/api/bis-builds/'+uuid(80),b,{base:0,build:build('第 80 套')});
let full=await call('PUT','/api/bis-builds/'+uuid(81),b,{base:0,build:build('第 81 套')},409);
assert.equal(full.code,'bis_quota');assert.match(full.error,/80 套/);assert.equal(rowOf(b.id,uuid(81)),undefined,'被擋下的不寫入');
await call('PUT','/api/bis-builds/'+uuid(80),b,{base:1,build:build('滿了也能改')});
await call('PUT','/api/bis-builds/q0000000',b,{base:1,build:null});
await call('PUT','/api/bis-builds/'+uuid(81),b,{base:0,build:build('空出位置')});
full=await call('PUT','/api/bis-builds/q0000000',b,{base:2,build:build('復活')},409);assert.equal(full.code,'bis_quota','寫回刪掉的＝多一套，要算');

// ---- 每天新增 40 套（台灣日期）
for(let i=0;i<BIS_LIMITS.newPerDay;i++)await call('PUT','/api/bis-builds/'+uuid(100+i),c,{base:0,build:build('d'+i)});
const rate=await call('PUT','/api/bis-builds/'+uuid(199),c,{base:0,build:build('第 41 套')},429);
assert.equal(rate.code,'bis_rate');assert.match(rate.error,/明天會自動補上/);assert.equal(rowOf(c.id,uuid(199)),undefined);
await call('PUT','/api/bis-builds/'+uuid(100),c,{base:1,build:build('今天改既有的可以')});
await call('PUT','/api/bis-builds/'+uuid(101),c,{base:1,build:null});

// ---- 第一次搬遷：不覆蓋、不重複、超過 80 套留在本機，重試結果一樣
await call('PUT','/api/bis-builds/'+uuid(300),d,{base:0,build:build('雲端已有'),fp:fp(300)});
await call('PUT','/api/bis-builds/'+uuid(301),d,{base:0,build:build('同內容別的 id'),fp:fp(301)});
await call('PUT','/api/bis-builds/'+uuid(302),d,{base:0,build:build('已刪')});await call('PUT','/api/bis-builds/'+uuid(302),d,{base:1,build:null});
const items=[
 {id:uuid(300),build:build('這台的版本'),fp:fp(300)},            // exists：另一台搬過，不覆蓋
 {id:uuid(310),build:build('另一台各自搬的'),fp:fp(301)},        // dup：同內容，回雲端那套的 id
 {id:uuid(302),build:build('已刪的又搬上來')},                   // exists：刪除紀錄不被搬遷復活
 {id:uuid(311),build:build('新的一套'),fp:fp(311),src:{k:'legacy',at:1700000000000},at:1700000000000},
 {id:uuid(312),build:build('沒有 fp 的')},
 {id:'壞的 id',build:build()},
 {id:uuid(313),build:{...build(),v:2}},
];
let imp=await call('POST','/api/bis-builds/import',d,{items});
assert.deepEqual(imp.added.map(x=>x.id),[uuid(311),uuid(312)]);
assert.deepEqual(imp.skipped.map(x=>[x.id,x.reason,x.cloudId]),[[uuid(300),'exists',undefined],[uuid(310),'dup',uuid(301)],[uuid(302),'exists',undefined],['壞的 id','bad',undefined],[uuid(313),'bad',undefined]]);
assert.equal(rowOf(d.id,uuid(300)).name,'雲端已有','搬遷不覆蓋雲端');assert.equal(rowOf(d.id,uuid(302)).build,null,'刪掉的不復活');
assert.equal(rowOf(d.id,uuid(311)).created,1700000000000);assert.deepEqual(JSON.parse(rowOf(d.id,uuid(311)).src),{k:'legacy',at:1700000000000});
const again=await call('POST','/api/bis-builds/import',d,{items});
assert.deepEqual(again.added,[],'重試不會多寫');
assert.deepEqual(again.skipped.filter(x=>x.reason==='exists').map(x=>x.id).sort(),[uuid(300),uuid(302),uuid(311),uuid(312)].sort());
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM rn_bis_quota_daily WHERE uid=?').get(d.id)?.n,1,'搬遷不算每日新增（只有前面手動加的那天）');
const nm=await call('POST','/api/bis-builds/import',d,{items:[{id:uuid(315),build:build('看 bit.ly/a')},{id:uuid(316),build:build(names.long[1])}]});
assert.deepEqual(nm.skipped.map(x=>x.reason),['name','name'],'名稱不合規則：前端請使用者改名後再搬');assert.deepEqual(nm.added,[]);
await call('POST','/api/bis-builds/import',d,{items:Array.from({length:81},(_,i)=>({id:uuid(400+i),build:build()}))},400);
// 搬到 80 套為止，其餘 quota
const active=()=>sql.prepare('SELECT COUNT(*) AS n FROM rn_bis_builds WHERE uid=? AND build IS NOT NULL').get(d.id).n;
const room=BIS_LIMITS.sets-active();
imp=await call('POST','/api/bis-builds/import',d,{items:Array.from({length:room+3},(_,i)=>({id:uuid(500+i),build:build('n'+i,47000+i),fp:fp(500+i)}))});
assert.equal(imp.added.length,room);assert.deepEqual(imp.skipped.map(x=>x.reason),['quota','quota','quota']);assert.equal(active(),80);

// ---- 分享短連結
await call('POST','/api/bis-shares',e,{build:{...build(),v:2}},400);
const s1=await call('POST','/api/bis-shares',e,{build:build('分享這套')});
assert.match(s1.id,/^[A-Za-z0-9]{8}$/);
const same=await call('POST','/api/bis-shares',e,{build:build('分享這套')});
assert.equal(same.id,s1.id,'同內容回原本的連結');assert.equal(same.existing,true);
const seen=await call('GET','/api/bis-shares/'+s1.id,null);                    // 不用登入就能看
assert.equal(seen.build.n,'分享這套');assert.equal(seen.publisher,undefined,'不顯示是誰分享的');
await call('GET','/api/bis-shares/nothere1',null,undefined,404);
await call('GET','/api/bis-shares/'+s1.id+'x',null,undefined,404);
assert.deepEqual((await call('GET','/api/bis-shares',e)).shares.map(x=>[x.id,x.name,x.duty,x.job]),[[s1.id,'分享這套','cruiser','WHM']]);
await call('DELETE','/api/bis-shares/'+s1.id,a,undefined,404);                  // 別人關不掉
await call('DELETE','/api/bis-shares/'+s1.id,e);
let closed=await call('GET','/api/bis-shares/'+s1.id,null,undefined,410);
assert.equal(closed.code,'bis_share_closed');assert.equal(closed.error,'這則分享已關閉');assert.equal(closed.build,undefined,'關閉後不回內容');
assert.equal(sql.prepare('SELECT closed_by FROM rn_bis_shares WHERE id=?').get(s1.id).closed_by,'owner');
await call('DELETE','/api/bis-shares/'+s1.id,e,undefined,404);
const s2=await call('POST','/api/bis-shares',e,{build:build('分享這套')});
assert.notEqual(s2.id,s1.id,'關掉後再分享是新的連結');
// 每 24 小時 30 則（關掉的也算）
for(let i=2;i<BIS_LIMITS.sharePerDay;i++)await call('POST','/api/bis-shares',e,{build:build('s'+i,48000+i)});
const sr=await call('POST','/api/bis-shares',e,{build:build('第 31 則',49000)},429);assert.equal(sr.code,'bis_share_rate');
// 同時開著 80 則：把前面的挪到 24 小時前，只剩「開著」的上限
sql.prepare('UPDATE rn_bis_shares SET created=created-? WHERE publisher=?').run(2*86400000,e.id);
const pad=sql.prepare("INSERT INTO rn_bis_shares(id,publisher,build,fp,created) VALUES(?,?,'{}',?,?)");
const open=()=>sql.prepare('SELECT COUNT(*) AS n FROM rn_bis_shares WHERE publisher=? AND revoked IS NULL').get(e.id).n;
for(let i=open();i<BIS_LIMITS.shareActive;i++)pad.run('P'+String(i).padStart(7,'0'),e.id,'pad'+i,Date.now()-2*86400000);
await call('POST','/api/bis-shares',e,{build:build('第 81 則',49001)},429);
await call('DELETE','/api/bis-shares/P0000030',e);
await call('POST','/api/bis-shares',e,{build:build('關掉一則後可以',49002)});
// 後台：網站管理員用短連結網址或 8 碼查一則、關閉；其他人 403；不回分享者
const s3=await call('POST','/api/bis-shares',b,{build:build('被檢舉的')});
assert.equal(shareIdFrom('https://laneblossom.github.io/raid-notes/s/?'+s3.id),s3.id);assert.equal(shareIdFrom(' '+s3.id+' '),s3.id);
assert.equal(shareIdFrom('https://x/s/?'+s3.id+'x'),null);assert.equal(shareIdFrom('../etc/passwd'),null);assert.equal(shareIdFrom(null),null);
await call('POST','/api/usage-summary/bis-share',c,{link:s3.id},403);
await call('POST','/api/usage-summary/bis-share/close',c,{link:s3.id},403);
await call('POST','/api/usage-summary/activate',a,{code:env.RN_ANALYTICS_SETUP});
let seen3=await call('POST','/api/usage-summary/bis-share',a,{link:'https://laneblossom.github.io/raid-notes/s/?'+s3.id});
assert.deepEqual(seen3,{id:s3.id,name:'被檢舉的',duty:'cruiser',job:'WHM',created:seen3.created,closed:null,closedBy:null});
assert.equal(JSON.stringify(seen3).includes(b.id),false,'不回分享者');
await call('POST','/api/usage-summary/bis-share',a,{link:'不是連結'},400);
await call('POST','/api/usage-summary/bis-share',a,{link:'Zz9Zz9Zz'},404);
await call('POST','/api/usage-summary/bis-share/close',a,{link:'Zz9Zz9Zz'},404);
const shut=await call('POST','/api/usage-summary/bis-share/close',a,{link:s3.id});
assert.equal(shut.closedBy,'admin');assert.ok(shut.closed>0);
const twice=await call('POST','/api/usage-summary/bis-share/close',a,{link:s3.id});assert.equal(twice.closed,shut.closed,'再關一次不改時間');
assert.equal((await call('GET','/api/bis-shares/'+s3.id,null,undefined,410)).error,'這則分享已關閉');
assert.equal((await call('GET','/api/bis-shares',b)).shares.some(x=>x.id===s3.id),false,'分享的人的清單也不再列出');
const s4=await call('POST','/api/bis-shares',b,{build:build('被檢舉的')});assert.notEqual(s4.id,s3.id,'被關的那則不會被同內容重用');
assert.equal(await revokeBisShare(DB,s4.id),true);assert.equal(await revokeBisShare(DB,s4.id),false);assert.equal(await revokeBisShare(DB,'../x'),false);

// ---- 監控 A3：新路由的成功和各種失敗都有記，路徑裡沒有任何 id
assert.ok(count('PUT bis-builds/:id','ok')>0);
assert.ok(count('PUT bis-builds/:id','conflict')>=3);
assert.equal(count('PUT bis-builds/:id','bis_quota'),2);
assert.equal(count('PUT bis-builds/:id','bis_rate'),1);
assert.ok(count('PUT bis-builds/:id','bad')>=8);
assert.ok(count('POST bis-builds/import','ok')>=3);
assert.ok(count('GET bis-builds','ok')>=3);
assert.ok(count('GET bis-builds','auth')>=1);
assert.equal(count('POST bis-shares','bis_share_rate'),2,'每日 30 則和同時 80 則各一次');
assert.ok(count('GET bis-shares/:id','ok')>=1);assert.equal(count('GET bis-shares/:id','closed'),2);assert.ok(count('GET bis-shares/:id','notfound')>=2);
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM rn_api_daily WHERE route LIKE '%bis%' AND route NOT IN ('GET bis-builds','PUT bis-builds/:id','POST bis-builds/import','POST bis-shares','GET bis-shares/:id')").get().n,0,'沒有追蹤的路由成功時不寫，也不會冒出帶 id 的路由');

// ---- 每日清理：每一條都有「該刪」和「不該刪」的對照
const now=Date.now(),D=86400000;
const tomb=sql.prepare("INSERT INTO rn_bis_builds(uid,id,rev,build,created,updated) VALUES(?,?,2,NULL,?,?)");
tomb.run(a.id,'tomb-old-1',now-200*D,now-181*D);tomb.run(a.id,'tomb-new-1',now-200*D,now-179*D);
ins.run(a.id,'live-old-1',JSON.stringify(build()),'舊但有內容',now-400*D,now-400*D);
const qd=sql.prepare('INSERT INTO rn_bis_quota_daily(uid,day,n) VALUES(?,?,1)');
const twd=at=>new Date(at+8*3600000).toISOString().slice(0,10);
qd.run(b.id,twd(now-4*D));qd.run(b.id,twd(now-2*D));
const sh=sql.prepare("INSERT INTO rn_bis_shares(id,publisher,build,fp,created,revoked) VALUES(?,?,'{}','x',?,?)");
sh.run('OLDREVKD',a.id,now-90*D,now-31*D);sh.run('NEWREVKD',a.id,now-90*D,now-29*D);sh.run('OLDOPEN1',a.id,now-400*D,null);
sql.prepare("INSERT INTO personal_notes(uid,note_key,rev,payload,updated) VALUES(?,?,2,NULL,?)").run(a.id,'m8s-',now-400*D);
const res=await purge(env,now);
assert.equal(res.bis_tomb,1);assert.equal(res.bis_quota,1);assert.equal(res.bis_share_revoked,1);
const has=(t,w,...p)=>!!sql.prepare(`SELECT 1 FROM ${t} WHERE ${w}`).get(...p);
assert.ok(!has('rn_bis_builds','id=?','tomb-old-1'));assert.ok(has('rn_bis_builds','id=?','tomb-new-1'));assert.ok(has('rn_bis_builds','id=?','live-old-1'),'有內容的不自動刪');
assert.ok(!has('rn_bis_quota_daily','uid=? AND day=?',b.id,twd(now-4*D)));assert.ok(has('rn_bis_quota_daily','uid=? AND day=?',b.id,twd(now-2*D)));assert.ok(has('rn_bis_quota_daily','uid=? AND day=?',a.id,twd(now)),'今天的計數留著');
assert.ok(!has('rn_bis_shares','id=?','OLDREVKD'));assert.ok(has('rn_bis_shares','id=?','NEWREVKD'));assert.ok(has('rn_bis_shares','id=?','OLDOPEN1'),'開著的連結不自動刪');
assert.ok(has('personal_notes','uid=? AND note_key=?',a.id,'m8s-'),'個人筆記的刪除紀錄照舊，不在每日清理裡刪');
// 表還沒建（Worker 先部署、020 還沒套）時，其他照清，不出錯
const bare=new DatabaseSync(':memory:');bare.exec('CREATE TABLE fails(t INTEGER)');
const bareDB={prepare(q){const p=params=>({run:async()=>({meta:{changes:Number(bare.prepare(q).run(...params).changes)}})});return {...p([]),bind:(...x)=>p(x)}}};
const half=await purge({DB:bareDB},now);assert.equal(half.fails,0);assert.match(String(half.bis_tomb),/^skip:/);

// ---- 帳號刪除時一起刪
sql.prepare('DELETE FROM users WHERE id=?').run(e.id);
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM rn_bis_shares WHERE publisher=?').get(e.id).n,0);
sql.prepare('DELETE FROM users WHERE id=?').run(d.id);
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM rn_bis_builds WHERE uid=?').get(d.id).n,0);

console.log('BiS sync: lock, tombstones, import exists/dup/quota, limits, validation, short links, monitoring routes, purge PASS');
