// Share S0: shares carry the page's own note format (native) so they can be reopened in the editor.
// Covers the page bridge (rn_ui.py), the Worker (api/note-shares.js) and old shares without native.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.js';
import {NATIVE_MAX_BYTES} from '../note-shares.js';

// ---- page bridge: snapshot names + native projection ----
const py=readFileSync(new URL('../../rn_ui.py',import.meta.url),'utf8');
const start=py.indexOf('window.RaidNoteSnapshot='),end=py.indexOf('""".replace(\'DUTY_VALUE\'',start);
assert(start>0&&end>start,'bridge found in rn_ui.py');
const bridge=py.slice(start,end).replace(/\\\\/g,'\\');
const page={
 window:{},rnShareImagesReady:Promise.resolve(),NIMG:{},NPS:x=>x,STRAT:'',IMGK:'necronempty-img',SLOTS:['MT','ST','H1','H2','D1','D2','D3','D4'],
 DEF_PARTY:{MT:'GNB',ST:'PLD',H1:'AST',H2:'SGE',D1:'NIN',D2:'SAM',D3:'MCH',D4:'PCT'},
 custom:{v:1,party:{H2:'SCH'},rows:{'1-00:29':[{s:'MT',k:'雪仇',t:'team'}]},press:{'1-00:35':'00:33'},notes:{'1-00:29':'私人筆記'},pos:{'1-00:14':'左上'},tags:{}},
 data:[{part:'P1',g:'青藍衝擊',rows:[
  {_id:'1-00:14',t:'00:14',m:'青藍衝擊（×2） ①',_def:[{s:'MT',k:'大星雲',t:'self'}],_press:null},
  {_id:'1-00:29',t:'00:29',m:'死之恐懼 ①',_def:[],_press:null},
  {_id:'1-00:35',t:'00:35',m:'壓潰 ①',_def:[],_press:null}]}],
};
page.assignOf=r=>page.custom.rows[r._id]||r._def;
page.posOf=r=>page.custom.pos[r._id]||'';
page.jobOf=sl=>page.custom.party[sl]||page.DEF_PARTY[sl];
runInNewContext(bridge.replace(/^window\.RaidNoteShareConfig.*$/m,''),page);
const snap=JSON.parse(JSON.stringify(await page.window.RaidNoteSnapshot()));
assert.deepEqual(snap.map(r=>r.name),['青藍衝擊（×2） ①','死之恐懼 ①','壓潰 ①'],'row names come from r.m, not the 「時間軸」 fallback');
const native=JSON.parse(JSON.stringify(page.window.RaidNoteNative()));
assert.equal(native.page,'necronempty-');
assert.deepEqual(Object.keys(native.custom.rows),['1-00:14','1-00:29','1-00:35'],'every row is explicit');
assert.deepEqual(native.custom.rows['1-00:14'],[{s:'MT',k:'大星雲',t:'self'}],'page defaults are written out');
assert.deepEqual(native.custom.rows['1-00:35'],[],'empty rows stay empty on a page with other defaults');
assert.equal(native.custom.party.H2,'SCH');assert.equal(native.custom.party.MT,'GNB');
assert.equal(native.custom.press['1-00:35'],'00:33');assert.equal(native.custom.pos['1-00:14'],'左上');
assert.equal(JSON.stringify(native).includes('私人筆記'),false,'private note text never leaves the page');

// ---- Worker ----
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const op=(q,p)=>{const ps=sql.prepare(q);return {first:async()=>ps.get(...p)??null,all:async()=>({results:ps.all(...p)}),run:async()=>({meta:{changes:Number(ps.run(...p).changes)}}),_run:()=>({meta:{changes:Number(ps.run(...p).changes)}})}};
const DB={prepare(q){return {...op(q,[]),bind:(...p)=>op(q,p)}},async batch(ps){sql.exec('BEGIN');try{const r=ps.map(p=>p._run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e}}};
async function call(M,path,who,data){
 const r=await worker.fetch(new Request('http://127.0.0.1:8765'+path,{method:M,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.code}:{})},body:data===undefined?undefined:JSON.stringify(data)}),{DB},{waitUntil(){}});
 return {status:r.status,body:await r.json()};
}
const a=(await call('POST','/api/register',null,{prof:{ign:'作者',main:'騎士'}})).body;
const b=(await call('POST','/api/register',null,{prof:{ign:'讀者',main:'戰士'}})).body;
const rows=snap.map(r=>({...r,images:[]}));
const post=extra=>call('POST','/api/note-shares',a,{title:'S0 測試',duty:'necronx',rows,...extra});
const count=()=>sql.prepare('SELECT COUNT(*) n FROM note_shares').get().n;

// native stored and returned; private notes and unknown fields dropped
const sent={...native,custom:{...native.custom,notes:{'1-00:29':'私人筆記'},extra:{x:'1'}}};
let r=await post({native:sent});assert.equal(r.status,200,JSON.stringify(r.body));
const withNative=r.body.id;
assert.equal(sql.prepare('SELECT native FROM note_shares WHERE id=?').get(withNative).native.includes('私人筆記'),false,'notes never stored');
r=await call('GET','/api/note-shares/'+withNative,b);assert.equal(r.status,200);
assert.deepEqual(r.body.native,{v:1,page:'necronempty-',custom:{v:1,...native.custom}});
assert.equal(r.body.rows[1].name,'死之恐懼 ①');
r=await call('GET','/api/note-shares/'+withNative,null);assert.deepEqual(r.body.native.custom.rows,native.custom.rows,'anonymous readers get it too');
// saved copy (old 收藏 path) also returns native
r=await call('POST','/api/note-shares/'+withNative+'/save',b);assert.equal(r.status,200);
r=await call('GET','/api/saved-note-shares/'+r.body.note.id,b);assert.equal(r.status,200);assert.equal(r.body.native.page,'necronempty-');

// old pages (no native) still share; old shares render without a native field
r=await post({});assert.equal(r.status,200);
r=await call('GET','/api/note-shares/'+r.body.id,b);assert.equal(r.status,200);assert.equal('native' in r.body,false);assert.equal(r.body.rows.length,3);
r=await post({native:null});assert.equal(r.status,200,'explicit null is the same as absent');

// limits and shapes: rejected requests store nothing
const before=count();
const big={v:1,page:'necronempty-',custom:{rows:Object.fromEntries(Array.from({length:900},(_,i)=>['r'+i,Array.from({length:6},()=>({s:'MT',k:'技能'.repeat(4),t:'team'}))]))}};
assert(Buffer.byteLength(JSON.stringify(big))>NATIVE_MAX_BYTES,'fixture is over the cap');
r=await post({native:big});assert.equal(r.status,413);assert.match(r.body.error,/上限 96 KB/);
for(const bad of [
 {v:2,page:'necronempty-',custom:{}},
 {v:1,page:'../x',custom:{}},
 {v:1,page:'necronempty-',custom:[]},
 {v:1,page:'necronempty-',custom:{rows:{a:'x'}}},
 {v:1,page:'necronempty-',custom:{party:{MT:1}}},
 {v:1,page:'necronempty-',custom:{tags:{a:[1]}}},
 {v:1,page:'necronempty-',custom:{strat:5}},
 JSON.parse('{"v":1,"page":"necronempty-","custom":{"rows":{"__proto__":[]}}}'),
 'native',
]){r=await post({native:bad});assert.equal(r.status,400,JSON.stringify(bad));}
assert.equal(count(),before,'rejected shares store nothing');
assert.equal(NATIVE_MAX_BYTES,96*1024,'same cap as one synced personal note');
console.log('share native (S0): bridge + Worker + old shares OK');
