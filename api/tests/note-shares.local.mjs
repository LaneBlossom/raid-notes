import assert from 'node:assert/strict';
import {readFileSync,createReadStream,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
import worker from '../worker.js';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
sql.exec(readFileSync(new URL('../migrations/011_note_shares.sql',import.meta.url),'utf8'));
const op=(query,params)=>{const ps=sql.prepare(query);return {first:async()=>ps.get(...params)??null,all:async()=>({results:ps.all(...params)}),run:async()=>({meta:{changes:Number(ps.run(...params).changes)}}),_run:()=>({meta:{changes:Number(ps.run(...params).changes)}})}};
const DB={prepare(q){return {...op(q,[]),bind:(...params)=>op(q,params)}},async batch(ps){sql.exec('BEGIN');try{const res=ps.map(p=>p._run());sql.exec('COMMIT');return res;}catch(e){sql.exec('ROLLBACK');throw e}}};
const ctx={waitUntil(v){v.catch(e=>console.error(e))}};
async function call(M,path,who,data,status=200){
 const r=await worker.fetch(new Request('http://127.0.0.1:8765'+path,{method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:data===undefined?undefined:JSON.stringify(data)}),{DB},ctx);
 const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;
}
const reg=(ig,job)=>call('POST','/api/register',null,{prof:{ign:ig,main:job}});
const test=async()=>{
 const a=await reg('排軸小雨','騎士'),b=await reg('收藏阿海','賢者'),c=await reg('隊外測試','騎士');
 const img='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZkAAAAASUVORK5CYII=';
 const doc={title:'絕亞｜週三團',duty:'tea',author:'偽造名字',private:'決不可公開',rows:[{id:'1-00:28',time:'00:28',name:'測試招式',plan:'H1 團減',pos:'ST 左',private:'決不可公開',images:[img]}]};
 const untouched={custom:{v:1,notes:{a:'舊的個人筆記'}},tpl:null};
 await call('PUT','/api/personal-notes/teab-',b,{base:0,payload:untouched});
 const s=await call('POST','/api/note-shares',a,doc);
 assert.equal(s.author,'排軸小雨');
 const page=await call('GET','/api/note-shares/'+s.id);
 assert.equal(page.rows[0].images[0],img);assert(!JSON.stringify(page).includes('決不可公開'));assert(!JSON.stringify(page).includes('偽造'));
 const star='/api/note-shares/'+s.id+'/save';
 await call('POST',star,null,undefined,401);
 const {note:n}=await call('POST',star,b),owned='/api/saved-note-shares/'+n.id;
 await call('GET',owned,c,undefined,404);
 await call('PATCH',owned,b,{title:'阿海｜週三團',author:'換掉署名'});
 await call('PUT',owned+'/annotations',b,{row:'1-00:28',value:'個人提醒'});
 assert.deepEqual((await call('GET',owned,b)).annotations,{'1-00:28':'個人提醒'});
 assert.equal((await call('POST',star,b)).note.title,'阿海｜週三團');
 const again=await call('POST','/api/note-shares',b,{...doc,title:'阿海改版',from:n.id});
 assert.equal(again.author,'排軸小雨');assert.equal(again.revisedBy,'收藏阿海');
 const second=await call('POST','/api/note-shares',a,{...doc,title:'絕亞｜週末團'});
 const {note:n2}=await call('POST','/api/note-shares/'+second.id+'/save',b);
 const listed=await call('GET','/api/saved-note-shares',b);assert.equal(listed.notes.length,2);
 await call('DELETE','/api/note-shares/'+s.id,b,undefined,404);
 await call('DELETE','/api/note-shares/'+s.id,a);await call('GET','/api/note-shares/'+s.id,null,undefined,404);
 assert.equal((await call('GET',owned,b)).rows[0].images[0],img);
 await call('DELETE',owned,c,undefined,404);
 assert.equal((await call('GET',owned,b)).annotations['1-00:28'].length>0,true);
 await call('DELETE',owned,b);
 await call('GET',owned,b,undefined,404);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM saved_note_annotations WHERE saved_id=?').get(n.id).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM note_shares WHERE id=?').get(s.id).n,1);
 assert.equal((await call('GET','/api/saved-note-shares',b)).notes.length,1);
 // Deleting a saved copy must leave the author's live share readable and unrevoked.
 await call('DELETE','/api/saved-note-shares/'+n2.id,b);
 assert.equal((await call('GET','/api/note-shares/'+second.id)).title,'絕亞｜週末團');
 assert.equal(sql.prepare('SELECT revoked FROM note_shares WHERE id=?').get(second.id).revoked,null);
 assert.deepEqual((await call('GET','/api/note-shares',a)).shares.map(x=>x.id),[second.id]);
 assert.equal((await call('GET','/api/saved-note-shares',b)).notes.length,0);
 assert.deepEqual((await call('GET','/api/personal-notes/teab-',b)).payload,untouched);
 const team=await call('POST','/api/teams',a,{name:'分享測試團',raid:'tea'});
 await call('POST','/api/join',a,{code:team.code,slot:'MT',job:'騎士',ign:'排軸小雨'});
 await call('POST','/api/join',b,{code:team.code,slot:'H1',job:'賢者',ign:'收藏阿海'});
 await call('POST','/api/note-shares',c,{...doc,teamId:team.id},403);
 const teamShare=await call('POST','/api/note-shares',a,{...doc,teamId:team.id});
 await call('GET','/api/note-shares/'+teamShare.id,c,undefined,404);
 assert.equal((await call('GET','/api/note-shares/'+teamShare.id,b)).access,'team');
 const savedTeam=(await call('POST','/api/note-shares/'+teamShare.id+'/save',b)).note;
 await call('POST','/api/note-shares',b,{...doc,from:savedTeam.id},403);
 await call('POST','/api/note-shares',a,{...doc,rows:[{...doc.rows[0],images:['data:image/svg+xml;base64,aaaa']}]},400);
 console.log('DB/Worker pass: immutable author, public/team isolation, read with images, independent rename, notes protected, revoke, private annotations');
};
if(!process.argv.includes('--serve'))await test();
else {
 const root=resolve(process.env.RN_QA_ROOT||fileURLToPath(new URL('../../../release-share-main/',import.meta.url)));
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png'};
 const a=await reg('排軸小雨','騎士'),b=await reg('收藏阿海','賢者');
 const auth={author:a,reader:b};
 const fixture=await call('POST','/api/note-shares',a,{duty:'necronx',title:'極永恆黑暗 · 時間軸小抄（示範）',rows:[{id:'rtest',time:'00:45',name:'Sample',images:[]}]});
 await call('POST','/api/note-shares/'+fixture.id+'/save',b);

 createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1:8765');
  if(u.pathname==='/__qa_library'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end('<script>localStorage.setItem("raid-notes-sched",'+JSON.stringify(JSON.stringify({me:b}))+');localStorage.setItem("teab-custom",'+JSON.stringify(JSON.stringify({v:1,notes:{one:"Fixture"}}))+');location.replace("/note-share.html?mine=1&qa=1")</script>');
    return;
  }
  if(u.pathname==='/__test_accounts'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(auth));return;}
  if(!u.pathname.startsWith('/api/')){
    const f=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(root+sep)){res.writeHead(404).end();return}
    try{if(!statSync(f).isFile())throw Error();res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});createReadStream(f).pipe(res);}catch{res.writeHead(404).end();}return;
  }
  const chunks=[];for await(const part of req)chunks.push(part);
  const response=await worker.fetch(new Request(u,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),{DB},ctx);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
 }).listen(8765,'127.0.0.1',()=>console.log('Local D1 browser harness'));
}
