// rn-notebook.js：同副本多份筆記的本機索引與 RN_NK 決定（批次 2、3）。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';

const src=readFileSync(new URL('../../rn-notebook.js',import.meta.url),'utf8');
function load(search='',seed={}){
 const store=new Map(Object.entries(seed)),events=[],puts=[];
 const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const indexedDB={open(){const q={};setTimeout(()=>{const st={put:(v,k)=>puts.push([k,v]),get:()=>({})};const t={objectStore:()=>st};
   q.result={objectStoreNames:{contains:()=>true},transaction:()=>t,close(){}};q.onsuccess();setTimeout(()=>t.oncomplete(),0)},0);return q}};
 const window={};
 runInNewContext(src,{window,localStorage,indexedDB,crypto:webcrypto,URLSearchParams,Event:class{constructor(t){this.type=t}},dispatchEvent:e=>events.push(e.type),setTimeout,
  location:{search,pathname:'/m1s.html'},document:{readyState:'complete',getElementById:()=>null},addEventListener(){},matchMedia:()=>({matches:false})});
 return {RN:window.RNNote,window,store,events,puts};
}
const P={c:'M1S',n:'黑貓'};

{ // 沒有 ?n=：第一份，RN_NK＝頁面前綴（和以前讀寫同一組鍵）
 const t=load('?qa=1');t.RN.boot('m1sb-',P);
 assert.equal(t.window.RN_PK,'m1sb-');assert.equal(t.window.RN_NK,'m1sb-');assert.equal(t.RN.cur,undefined);
 assert.equal(t.RN.title(),'M1S 黑貓');
}
{ // 新增一份：先寫內容和圖片，最後才寫索引；預設名稱取下一個沒用過的號碼
 const t=load();t.RN.boot('m1sb-',P);
 assert.equal(t.RN.nextTitle('m1sb-','M1S'),'M1S 筆記 2');
 const id=await t.RN.create({page:'m1sb-',title:t.RN.nextTitle('m1sb-','M1S'),custom:{v:1,party:{MT:'GNB'},rows:{},press:{},notes:{a:'x'},pos:{},tags:{}},setup:'party',imgs:{a:['data:x']}});
 assert.match(id,/^[a-z0-9]{8}$/);
 const key='nb'+id+'-';
 assert.equal(JSON.parse(t.store.get(key+'custom')).notes.a,'x');assert.equal(t.store.get(key+'setup'),'party');
 assert.deepEqual(t.puts,[[key+'img',{a:['data:x']}]]);
 assert.equal(t.RN.list('m1sb-')[0].title,'M1S 筆記 2');assert.equal(t.RN.list('m2sb-').length,0);
 assert.equal(t.RN.nextTitle('m1sb-','M1S'),'M1S 筆記 3');
 assert(t.events.includes('rn-notes-changed'));
 // 用網址打開那一份
 const u=load('?n='+id,Object.fromEntries(t.store));u.RN.boot('m1sb-',P);
 assert.equal(u.window.RN_NK,key);assert.equal(u.window.RN_PK,'m1sb-');assert.equal(u.RN.title(),'M1S 筆記 2');
 // 別的副本頁拿到這個 id：不認，顯示第一份並提示
 const w=load('?n='+id,Object.fromEntries(t.store));w.RN.boot('m2sb-',{c:'M2S',n:'x'});
 assert.equal(w.window.RN_NK,'m2sb-');assert.equal(w.RN.missing,id);
 // 改名、刪除索引
 assert.equal(u.RN.rename(key,'  固定團A MT  '),'固定團A MT');assert.equal(u.RN.meta(id).title,'固定團A MT');
 u.RN.forget(key);assert.equal(u.RN.meta(id),null);
 u.RN.forget('m1sb-');   // 第一份不在索引裡：不動
}
{ // 找不到的 id、格式不對的 id
 const t=load('?n=abcd1234');t.RN.boot('m1sb-',P);assert.equal(t.window.RN_NK,'m1sb-');assert.equal(t.RN.missing,'abcd1234');
 const u=load('?n=../x');u.RN.boot('m1sb-',P);assert.equal(u.window.RN_NK,'m1sb-');assert(u.RN.missing);
}
{ // 示範頁不受 ?n= 影響
 const seed={'rn-notebook':JSON.stringify({v:1,notes:{abcd1234:{page:'m1sb-',title:'t',created:1}}})};
 const t=load('?demo=1&n=abcd1234',seed);t.RN.boot('m1sb-',P);assert.equal(t.window.RN_NK,'m1sb-');
}
{ // 開關關掉：?n= 不生效，提示，資料不刪
 const seed={'rn-flag-multinote':'0','rn-notebook':JSON.stringify({v:1,notes:{abcd1234:{page:'m1sb-',title:'t',created:1}}}),'nbabcd1234-custom':'{"v":1}'};
 const t=load('?n=abcd1234',seed);t.RN.boot('m1sb-',P);
 assert.equal(t.window.RN_NK,'m1sb-');assert.equal(t.RN.missing,'abcd1234');assert(t.store.has('nbabcd1234-custom'));
}
{ // 比自己新的索引版本：只讀不寫
 const seed={'rn-notebook':JSON.stringify({v:2,notes:{abcd1234:{page:'m1sb-',title:'t',created:1}}})};
 const t=load('',seed);t.RN.boot('m1sb-',P);
 await assert.rejects(t.RN.create({page:'m1sb-',title:'x'}),/新版網站/);
 assert.throws(()=>t.RN.rename('nbabcd1234-','y'),/新版網站/);
 assert.equal(JSON.parse(t.store.get('rn-notebook')).v,2);
}
{ // 壞掉的索引：當成空的，不讓頁面出錯
 const t=load('?n=abcd1234',{'rn-notebook':'{not json'});t.RN.boot('m1sb-',P);assert.equal(t.window.RN_NK,'m1sb-');assert.equal(t.RN.all().length,0);
}
console.log('RNNote: first note keeps page keys, create/open/rename/forget, wrong-page and unknown ids fall back, demo and kill switch, newer index read-only');
