// 刪除筆記的唯一入口 window.RaidNoteDelete（rn-note-share.js）：精確鍵名、雲端版本核對、錯誤是中文、失敗時本機不動。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=readFileSync(new URL('../../rn-note-share.js',import.meta.url),'utf8');

function setup({bound=false,remote=null,offline=false,editing=false,known=null,backend='http://127.0.0.1:8799'}={}){
 const store=new Map(),idbDeleted=[],calls=[],forgotten=[];
 if(backend)store.set('raid-notes-api',backend);   // 頁面在 localhost：要設 raid-notes-api 才連後端（api-root.test.mjs）
 const ls={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k),key:i=>[...store.keys()][i],get length(){return store.size}};
 const seed={
  'm1sb-custom':'{"v":1,"notes":{"a":"x"}}','m1sb-tpl':'blank','m1sb-mt':'1','m1sb-setup':'party','m1sb-role':'mt','m1sb-import-undo':'{}',
  'm1sb-view':'compact','m1sb-span':'all',              // 頁面偏好：不是筆記內容，要留著
  'nbabc123-custom':'{"v":1,"notes":{"b":"y"}}',          // 同副本的另一份：不能被一起刪
  'm1sb-x-custom':'{"v":1}',                              // 用開頭比對才會誤刪的鍵
  'rn-note-title:device:m1sb-':'我的 M1S',
 };
 for(const [k,v] of Object.entries(seed))store.set(k,v);
 const acct={id:'u1',code:'c1'};
 if(bound){store.set('raid-notes-sched',JSON.stringify({me:acct}));store.set('rn-note-sync-owner','u1');store.delete('rn-note-title:device:m1sb-');store.set('rn-note-title:u1:m1sb-','我的 M1S');
  if(known)store.set('rn-note-sync:u1:m1sb-',JSON.stringify(known));}
 const indexedDB={open(){const req={};setTimeout(()=>{const st={delete:k=>idbDeleted.push(k)};const t={objectStore:()=>st};
   req.result={objectStoreNames:{contains:()=>true},transaction:()=>t,close(){}};req.onsuccess();setTimeout(()=>t.oncomplete(),0)},0);return req}};
 const fetch=async(url,opt={})=>{calls.push([opt.method||'GET',url.replace(/^.*\/api\//,''),opt.body?JSON.parse(opt.body):undefined]);
  if(offline)throw TypeError('Failed to fetch');
  if((opt.method||'GET')==='GET'){if(!remote)return {ok:false,status:404,json:async()=>({error:'not found'})};return {ok:true,status:200,json:async()=>remote}}
  return {ok:true,status:200,json:async()=>({rev:(remote?.rev||0)+1})}};
 const editBtn={getAttribute:()=>editing?'true':'false'};
 const window={RNNote:{forget:k=>forgotten.push(k)}};
 runInNewContext(src,{window,location:{hostname:'localhost',pathname:'/m1s.html',search:'',hash:''},fetch,localStorage:ls,indexedDB,URLSearchParams,Event,dispatchEvent(){},setTimeout,
  document:{body:{append(){}},createElement:()=>({classList:{add(){},toggle(){}},append(){},setAttribute(){}}),createTextNode:x=>x,querySelector:()=>null,querySelectorAll:()=>[],getElementById:id=>id==='edit-btn'?editBtn:null,addEventListener(){}}});
 return {del:window.RaidNoteDelete,store,idbDeleted,calls,forgotten};
}
const contentGone=store=>['custom','tpl','mt','setup','role','import-undo'].every(p=>!store.has('m1sb-'+p));
const othersKept=store=>store.get('m1sb-view')==='compact'&&store.has('m1sb-span')&&store.has('nbabc123-custom')&&store.has('m1sb-x-custom');

{ // 沒綁帳號：只刪本機，精確鍵名
 const t=setup();assert.equal(typeof t.del,'function');
 await t.del('m1sb-');
 assert(contentGone(t.store),'內容鍵要刪掉');
 assert(othersKept(t.store),'偏好、別份筆記、只是開頭相同的鍵都要留著');
 assert(!t.store.has('rn-note-title:device:m1sb-'),'名稱要一起清');
 assert.deepEqual(t.idbDeleted.sort(),['m1sb-img','m1sb-img-undo']);
 assert.deepEqual(t.forgotten,['m1sb-']);
 assert.equal(t.calls.length,0,'沒綁帳號不打 API');
}
{ // 刪別份（nb…-）不動第一份
 const t=setup();await t.del('nbabc123-');
 assert(!t.store.has('nbabc123-custom'));assert(t.store.has('m1sb-custom'));
}
{ // 綁帳號、版本相符：送出刪除紀錄，更新同步紀錄
 const t=setup({bound:true,remote:{rev:3,payload:{custom:{v:1}}},known:{rev:3,hash:'h'}});
 await t.del('m1sb-');
 assert.deepEqual(t.calls.map(c=>c[0]+' '+c[1]),['GET personal-notes/m1sb-','PUT personal-notes/m1sb-']);
 assert.deepEqual(t.calls[1][2],{base:3,payload:null});
 assert.equal(JSON.parse(t.store.get('rn-note-sync:u1:m1sb-')).rev,4);
 assert(contentGone(t.store));assert(!t.store.has('rn-note-title:u1:m1sb-'));
}
{ // 綁帳號、雲端版本比較新：擋下，本機不動
 const t=setup({bound:true,remote:{rev:5,payload:{custom:{v:1}}},known:{rev:3,hash:'h'}});
 await assert.rejects(t.del('m1sb-'),/其他裝置的筆記可能有更新/);
 assert(t.store.has('m1sb-custom'));assert.equal(t.calls.length,1);
}
{ // 雲端沒有這份：寫入刪除紀錄（base 0）
 const t=setup({bound:true,remote:null});
 await t.del('m1sb-');
 assert.deepEqual(t.calls[1].slice(0,3),['PUT','personal-notes/m1sb-',{base:0,payload:null}]);
}
{ // 斷網：中文訊息，本機不動
 const t=setup({bound:true,offline:true});
 await assert.rejects(t.del('m1sb-'),/連不上伺服器/);
 assert(t.store.has('m1sb-custom'));
}
{ // 本機沒設後端、這台綁了帳號：不打 API、不刪，說明原因
 const t=setup({bound:true,backend:null,remote:{rev:3,payload:{custom:{v:1}}},known:{rev:3,hash:'h'}});
 await assert.rejects(t.del('m1sb-'),/本機預覽未連後端/);
 assert(t.store.has('m1sb-custom'));assert.equal(t.calls.length,0);
}
{ // 編輯中：拒絕，避免剛刪又被編輯器存回來
 const t=setup({editing:true});
 await assert.rejects(t.del('m1sb-'),/先結束編輯/);
 assert(t.store.has('m1sb-custom'));
}
{ // 代號不對：拒絕
 const t=setup();await assert.rejects(t.del(''),/找不到這份筆記/);await assert.rejects(t.del('m1sb'),/找不到這份筆記/);
}
console.log('RaidNoteDelete: exact keys, other notes and prefs kept, cloud rev check, Chinese errors, no local change on failure');
