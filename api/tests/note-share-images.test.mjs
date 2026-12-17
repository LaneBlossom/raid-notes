// Share image limits: browser shrink rules (rn-note-share.js) and Worker backstop (api/note-shares.js).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
import {IMAGE_MAX_BYTES,SHARE_IMAGES_MAX_BYTES,SHARE_IMAGES_PHASE2_BYTES} from '../note-shares.js';

// ---- browser side, with a fake image encoder ----
const window={};
runInNewContext(readFileSync(new URL('../../rn-note-share.js',import.meta.url),'utf8'),{window,location:{hostname:'localhost',search:''},document:{querySelector:()=>null},localStorage:{getItem:()=>null}});
const {IMG,shrinkImage,imageBudget,fitSize,dataBytes,_reset}=window.RaidNoteImage;
const KB=1024;
// size model: bytes ~ pixels * quality factor; PNG is lossless and big.
function env({w,h,webp=true,alpha=false,bpp={'image/webp':.25,'image/jpeg':.35,'image/png':1.5}}={}){
 const calls=[];
 return {calls,
  decode:async()=>({width:w,height:h}),hasAlpha:()=>alpha,probe:async type=>type!=='image/webp'||webp,
  encode:async(im,W,H,type,q,fill)=>{const t=type==='image/webp'&&!webp?'image/png':type;calls.push({W,H,type:t,q,fill});return {type:t,size:Math.round(W*H*bpp[t]*(q??1))};},
  read:async blob=>'data:'+blob.type+';base64,'+'A'.repeat(Math.ceil(blob.size/3)*4),
 };
}
const png=n=>'data:image/png;base64,'+'A'.repeat(Math.ceil(n/3)*4);
const run=async(e,url=png(5_000_000),budget)=>{_reset();return shrinkImage(url,budget,e);};

assert.deepEqual([...fitSize(4000,2000,1600)],[1600,800]);
assert.deepEqual([...fitSize(800,600,1600)],[800,600],'small images are never enlarged');
assert.deepEqual([...fitSize(1170,2532,1600)],[739,1600],'portrait: long edge capped');
assert.equal(dataBytes(png(3000)),3000);

{ // long edge 1600, WebP q0.8 first, transparent pixels kept (no fill)
 const e=env({w:2560,h:1440,alpha:true}),r=await run(e);
 assert.equal(r.type,'image/webp');assert.equal(r.width,1600);assert.equal(r.height,900);
 assert.equal(e.calls[0].q,.8);assert(e.calls.every(c=>c.fill===undefined),'WebP keeps transparency');
 assert(r.bytes<=IMG.perImage);
}
{ // over budget: steps down quality, then edge, and stays under budget
 const e=env({w:3840,h:2160,bpp:{'image/webp':.3}}),r=await run(e,undefined,150*KB);
 assert(r.bytes<=150*KB);assert(r.width<1600||e.calls.at(-1).q<.8);
}
{ // no WebP encoder (e.g. Safari): JPEG
 const e=env({w:1920,h:1080,webp:false}),r=await run(e);
 assert.equal(r.type,'image/jpeg');assert(e.calls.every(c=>c.type==='image/jpeg'&&c.fill===undefined));
}
{ // no WebP + transparent: PNG first so the background is not painted
 const e=env({w:800,h:600,webp:false,alpha:true,bpp:{'image/png':.3,'image/jpeg':.35}}),r=await run(e);
 assert.equal(r.type,'image/png');
}
{ // no WebP + transparent + PNG too big: JPEG on white as last resort
 const e=env({w:1920,h:1080,webp:false,alpha:true}),r=await run(e);
 assert.equal(r.type,'image/jpeg');assert.equal(e.calls.at(-1).fill,'#fff');
}
{ // original already smaller than the compressed result: keep it untouched
 const small=png(40*KB),e=env({w:600,h:400,bpp:{'image/webp':1}}),r=await run(e,small);
 assert.equal(r.kept,true);assert.equal(r.url,small);
}
{ // original small but over budget: not kept
 const e=env({w:600,h:400}),r=await run(e,png(300*KB));
 assert.equal(r.kept,false);assert(r.bytes<=IMG.perImage);
}
await assert.rejects(run(env({w:9000,h:9000,bpp:{'image/webp':10}})),/壓縮後還是太大/);
assert.equal(imageBudget(1),220*KB);assert.equal(imageBudget(8),Math.floor(1200*KB/8));
// Front end always fits the Worker, today and after phase 2.
assert(IMG.perImage<=IMAGE_MAX_BYTES);assert(IMG.perShare<=SHARE_IMAGES_PHASE2_BYTES);assert(SHARE_IMAGES_PHASE2_BYTES<=SHARE_IMAGES_MAX_BYTES);

// ---- Worker backstop ----
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
sql.exec(readFileSync(new URL('../migrations/011_note_shares.sql',import.meta.url),'utf8'));
const op=(q,p)=>{const ps=sql.prepare(q);return {first:async()=>ps.get(...p)??null,all:async()=>({results:ps.all(...p)}),run:async()=>({meta:{changes:Number(ps.run(...p).changes)}}),_run:()=>({meta:{changes:Number(ps.run(...p).changes)}})}};
const DB={prepare(q){return {...op(q,[]),bind:(...p)=>op(q,p)}},async batch(ps){sql.exec('BEGIN');try{const r=ps.map(p=>p._run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e}}};
async function call(M,path,who,data){
 const r=await worker.fetch(new Request('http://127.0.0.1:8765'+path,{method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:data===undefined?undefined:JSON.stringify(data)}),{DB},{waitUntil(){}});
 return {status:r.status,body:await r.json()};
}
const a=(await call('POST','/api/register',null,{prof:{ign:'圖片測試',main:'騎士'}})).body;
const jpeg=n=>'data:image/jpeg;base64,'+Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(n-3)]).toString('base64');
const webpImg=n=>'data:image/webp;base64,'+Buffer.concat([Buffer.from('RIFF'),Buffer.alloc(4),Buffer.from('WEBP'),Buffer.alloc(n-12)]).toString('base64');
const share=imgs=>call('POST','/api/note-shares',a,{title:'圖片上限',duty:'m8s',rows:imgs.map((im,i)=>({id:'r'+i,time:'0:0'+i,name:'招式',images:im}))});
// An old cached page sends up to 8 JPEGs of <=300000 base64 chars (225000 bytes): must still work.
let r=await share([[jpeg(225000),jpeg(225000),jpeg(225000),jpeg(225000)],[jpeg(225000),jpeg(225000),jpeg(225000),jpeg(225000)]]);
assert.equal(r.status,200,JSON.stringify(r.body));
r=await share([[webpImg(150*KB)]]);assert.equal(r.status,200,'WebP accepted');
r=await share([[jpeg(IMAGE_MAX_BYTES+1)]]);assert.equal(r.status,413);assert.match(r.body.error,/每張上限 230 KB/);
r=await share([[jpeg(IMAGE_MAX_BYTES),jpeg(IMAGE_MAX_BYTES),jpeg(IMAGE_MAX_BYTES),jpeg(IMAGE_MAX_BYTES)],[jpeg(IMAGE_MAX_BYTES),jpeg(IMAGE_MAX_BYTES),jpeg(IMAGE_MAX_BYTES),jpeg(IMAGE_MAX_BYTES)]]);
assert.equal(r.status,413);assert.match(r.body.error,/加起來太大（上限 1.8 MB）/);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM note_shares').get().n,2,'rejected shares store nothing');
console.log('share images: shrink rules + Worker limits OK');
