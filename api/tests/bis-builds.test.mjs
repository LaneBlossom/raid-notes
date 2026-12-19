// 我的配裝 data layer (bis-builds.js): the list, unsaved edits, undo, and moving the old 我的裝備 into the list.
// Migration samples (bis-sets-drawer-proposal 第 9 節 7 份 + 02-合併計畫 2-3 的 3 份):
//  1 one 我的裝備; 2 three duties with the same pieces; 3 three duties with different pieces; 4 with gcd;
//  5 tour keys (rn.bis-tour.*) left alone; 6 an empty 我的裝備; 7 over 80 after the move;
//  8 v1 changed an old key after the move (asked once); 9 already moved (second visit / second device: nothing again);
//  10 sets already saved keep their place and get src:null.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
sandbox.window=sandbox;
for(const f of ['bis-core.js','bis-compare.js','bis-builds.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sandbox,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),model=sandbox.BisCompareModel.create(core,data);

class Mem{constructor(o={}){this.m=new Map(Object.entries(o))}get length(){return this.m.size}key(i){return [...this.m.keys()][i]??null}
 getItem(k){return this.m.has(k)?this.m.get(k):null}setItem(k,v){this.m.set(k,String(v))}removeItem(k){this.m.delete(k)}}
let clock=1_700_000_000_000,seq=0;
const make=st=>sandbox.BisBuilds.create({core,model,storage:st,now:()=>clock,newId:()=>'id'+(++seq)});

// A built-in set as an old 我的裝備 ({pieces:{slot:{gear,choice,melds}},panel,prices,gcd?}).
const withSets=job=>Object.keys(core.duties).filter(d=>(core.presetsFor(d)[job]||[]).length);
function presetPieces(d,j,i=0){
 const c=core.context({duty:d,job:j,reference:{kind:'preset',index:i}});
 return c.referenceGearDraft({allowExample:false})?.pieces||null;
}
function oldMine(d,j,i=0,extra={}){
 const p={};for(const [k,r] of Object.entries(presetPieces(d,j,i)||{}))if(r?.gear)p[k]={gear:r.gear,choice:r.choice||'',melds:r.melds||[]};
 return JSON.stringify({pieces:p,panel:{x:1},prices:{},...extra});
}
const same=(a,b,m)=>assert.equal(JSON.stringify(a),JSON.stringify(b),m);
const mk=(d,j)=>'rn.bischeck.'+d+'.'+j.toLowerCase()+'.v1';
const whm=withSets('WHM');
assert.ok(whm.length>=3,'需要 3 個有白魔建議配裝的副本');
const [d1,d2,d3]=whm;
const name=(d,j)=>'我的裝備（'+core.duties[d][0]+'・'+core.profiles[j].name+'）';
const pieceIds=b=>b.p.map(r=>r[1]).join();

// ---- 1 one 我的裝備, 4 with gcd, 10 sets already saved
{
 const old=[{id:'old1',build:{v:1,d:d1,j:'WHM',n:'畢業',g:'author',r:'',c:'',p:[]}}];
 const st=new Mem({[mk(d1,'WHM')]:oldMine(d1,'WHM',0,{gcd:'2.45'}),'rn.bischeck.builds.v1':JSON.stringify(old)});
 const B=make(st),r=B.migrate();
 same({...r},{n:1,over:0});
 const L=B.list();
 assert.equal(L.length,2);
 assert.equal(L[0].build.n,name(d1,'WHM'),'名稱是「我的裝備（副本・職業）」');
 assert.equal(L[0].src.k,'legacy');assert.equal(B.srcLabel(L[0]),'舊版搬來');
 assert.equal(L[0].build.tv,'7.3','舊的我的裝備是 7.3 時存的');
 assert.ok(L[0].build.p.length>=10,'裝備都搬過來');
 assert.equal(L[1].id,'old1');assert.equal(L[1].src,null,'原本的配裝補上 src:null');
 assert.equal(B.gcdPref(d1,'WHM'),'2.45','gcd 改存成副本×職業的偏好');
 assert.equal(B.last(d1,'WHM'),L[0].id,'上次看的那套是搬來的那套');
 assert.equal(st.getItem(mk(d1,'WHM'))!=null,true,'舊 key 留著');
 // the moved set opens with the same pieces as the old 我的裝備
 const c=core.context({duty:d1,job:'WHM'}),back=c.hydrateBuild(L[0].build).pieces,orig=presetPieces(d1,'WHM');
 assert.equal(model.pieceSig(c,back),model.pieceSig(c,orig),'搬來的那套和舊的我的裝備內容一樣');
 // 9 a second visit moves nothing again
 assert.equal(B.migrate(),null);assert.equal(B.list().length,2);
 assert.equal(make(st).migrate(),null);
}
// ---- 2 three duties with the same pieces, 3 different pieces: each one becomes one set, none merged or skipped
{
 const one=oldMine(d1,"WHM");
 const st=new Mem({[mk(d1,'WHM')]:one,[mk(d2,"WHM")]:one,[mk(d3,"WHM")]:one});
 const B=make(st);assert.equal(B.migrate().n,3);
 same(B.list().map(e=>e.build.n).sort(),[d1,d2,d3].map(d=>name(d,'WHM')).sort());
 const st2=new Mem({[mk(d1,'WHM')]:oldMine(d1,'WHM'),[mk(d2,'WHM')]:oldMine(d2,'WHM'),[mk(d3,'WHM')]:oldMine(d3,'WHM')});
 const B2=make(st2);assert.equal(B2.migrate().n,3);
 assert.equal(new Set(B2.list().map(e=>pieceIds(e.build))).size>1,true,'內容不同的各自保留');
 for(const d of [d1,d2,d3])assert.equal(B2.entry(B2.last(d,'WHM')).build.d,d);
}
// ---- 5 tour keys, 6 an empty 我的裝備, keys that are not 我的裝備
{
 const st=new Mem({['rn.bis-tour.'+d1+'.whm.v1']:oldMine(d1,'WHM'),[mk(d2,'WHM')]:JSON.stringify({pieces:{},panel:{},prices:{}}),
  [mk(d3,'WHM')]:'not json','rn.bischeck.builds.v1':'[]','rn.bischeck.nosuch.whm.v1':oldMine(d1,'WHM')});
 const B=make(st);assert.equal(B.migrate().n,0);assert.equal(B.list().length,0);
 assert.ok(B.migrated(),'沒有東西可搬也寫完成標記');
}
// ---- 7 over 80: everything moved, nothing deleted, the count over the limit reported
{
 const many=Array.from({length:79},(_,i)=>({id:'s'+i,build:{v:1,d:d1,j:'WHM',n:'套 '+i,g:'author',r:'',c:'',p:[]}}));
 const st=new Mem({'rn.bischeck.builds.v1':JSON.stringify(many),[mk(d1,'WHM')]:oldMine(d1,'WHM'),[mk(d2,'WHM')]:oldMine(d2,'WHM')});
 const B=make(st),r=B.migrate();
 same({...r},{n:2,over:1});assert.equal(B.list().length,81);
 assert.ok(B.add({v:1,d:d1,j:'WHM',n:'新',g:'author',r:'',c:'',p:[[0,1,[],null,'']]}).error,'超過上限不能再加');
}
// ---- 8 v1 changed an old key after the move: asked once; 更新 takes it, 略過 leaves it
{
 const st=new Mem({[mk(d1,'WHM')]:oldMine(d1,'WHM'),[mk(d2,'WHM')]:oldMine(d2,'WHM')});
 const B=make(st);B.migrate();
 same(B.legacyChanges().length,0);
 st.setItem(mk(d1,'WHM'),oldMine(d1,'WHM',1));st.setItem(mk(d2,'WHM'),oldMine(d2,'WHM',1));
 const ch=B.legacyChanges();assert.equal(ch.length,2);assert.equal(ch[0].name,name(d1,'WHM'));
 const id1=ch.find(x=>x.key===mk(d1,'WHM')).id,before=pieceIds(B.entry(id1).build);
 assert.ok(!B.resolveLegacy(mk(d1,'WHM'),true).error);
 const after=B.entry(id1);
 assert.equal(after.build.n,name(d1,'WHM'),'更新後名稱不變');assert.equal(after.rev,2);
 assert.notEqual(pieceIds(after.build),before,'更新後是 v1 的新內容');
 B.resolveLegacy(mk(d2,'WHM'),false);
 assert.equal(B.legacyChanges().length,0,'只問一次');
 st.setItem(mk(d1,'WHM'),oldMine(d1,'WHM',0));
 assert.equal(B.legacyChanges().length,0,'問過就不再問，也不自動覆蓋');
}

// ---- the list: add, duplicates, names, rename, delete and undo
{
 const st=new Mem(),B=make(st),c=core.context({duty:d1,job:'WHM'});
 const b=model.toBuild(c,presetPieces(d1,'WHM'),'阿明的白魔');
 const a=B.add(b,{src:{k:'share',from:'x'}});assert.ok(a.entry);assert.equal(B.srcLabel(a.entry),'分享連結');
 const dup=B.add({...b,n:'別的名字'});assert.equal(dup.dup.id,a.entry.id,'內容一樣（不看名稱）就是重複');
 const again=B.add(b,{force:true});assert.equal(again.entry.build.n,'阿明的白魔 #2','同名自動加 #2');
 assert.equal(B.rename(again.entry.id,'阿明的白魔').entry.build.n,'阿明的白魔 #2','改成已用的名稱也加 #2');
 assert.equal(B.rename(again.entry.id,'  畢業 2.48 ').entry.build.n,'畢業 2.48');
 const u=B.update(a.entry.id,{...b,p:b.p.slice(1)});assert.equal(u.entry.src.edited,true,'匯入後改過');assert.equal(u.entry.rev,2);
 // delete with an unsaved edit: both come back with 復原, in the same place
 B.putDraft(a.entry.id,{build:b,changed:['頭部']});
 const order=B.list().map(e=>e.id),t=B.remove(a.entry.id);
 assert.equal(B.entry(a.entry.id),null);assert.equal(B.draft(a.entry.id),null,'刪除時暫存一起刪');
 assert.ok(B.undo(t));same(B.list().map(e=>e.id),order,'復原回到原位');
 same(B.draft(a.entry.id).changed,['頭部'],'暫存一起救回');
 assert.ok(B.undo(t),'按兩次復原不會多出一套');assert.equal(B.list().length,2);
}

// ---- unsaved edits: one per set, one unnamed per job, save back / as new / drop and undo, warned once, stale
{
 const st=new Mem(),B=make(st),c=core.context({duty:d1,job:'WHM'});
 const b=model.toBuild(c,presetPieces(d1,'WHM'),'開荒速度裝'),e=B.add(b).entry;
 const edited={...b,p:b.p.slice(2)};
 assert.equal(B.draftKey(e.id,'WHM'),e.id);assert.equal(B.draftKey(null,'WHM'),'new-WHM');
 assert.ok(B.putDraft(e.id,{build:edited,changed:['武器','頭部']}));
 assert.ok(B.putDraft(e.id,{build:edited,changed:['武器']}),'同一套只有一份暫存');
 assert.equal(Object.keys(B.drafts()).length,1);
 assert.equal(B.entry(e.id).build.p.length,b.p.length,'清單裡還是沒改的版本');
 // 存回這套
 clock+=1000;
 const s1=B.saveDraft(e.id);assert.equal(s1.entry.id,e.id);assert.equal(s1.entry.build.n,'開荒速度裝');
 assert.equal(B.entry(e.id).build.p.length,edited.p.length);assert.equal(B.draft(e.id),null);
 // 另存一套: the set stays, a new one named from it
 B.putDraft(e.id,{build:b,changed:['武器']});
 const s2=B.saveDraft(e.id,{asNew:true});assert.notEqual(s2.entry.id,e.id);assert.equal(s2.entry.build.n,'開荒速度裝 #2');
 assert.equal(B.entry(e.id).build.p.length,edited.p.length,'另存時原本那套不動');
 // 存成一套 (unnamed), with the name typed in place
 B.putDraft('new-WHM',{build:{...b,n:'未命名'},changed:[]});
 const s3=B.saveDraft('new-WHM',{name:'截圖那套'});assert.equal(s3.entry.build.n,'截圖那套');assert.equal(B.draft('new-WHM'),null);
 // 捨棄 and 復原
 B.putDraft(e.id,{build:b,changed:['武器']});
 const tok=B.dropDraft(e.id);assert.equal(B.draft(e.id),null);assert.ok(B.undo(tok));same(B.draft(e.id).changed,['武器']);
 // 離開頁面時只提醒一次: warned stays when the edit is kept again
 assert.equal(B.draft(e.id).warned,false);B.markWarned(e.id);B.putDraft(e.id,{build:edited,changed:['頭部']});assert.equal(B.draft(e.id).warned,true);
 // changed somewhere else since the edit started
 assert.equal(B.stale(e.id),false);
 make(st).update(e.id,b);assert.equal(B.stale(e.id),true,'原本那套在別處改過，存回前要問');
 // an edit of a set that is not there is refused
 assert.equal(B.putDraft('nosuch',{build:b}),false);
 // storage that refuses writes
 const full=new Mem();full.setItem=()=>{throw new Error('quota')};
 assert.ok(make(full).add(b).error);
}
// ---- v1 keeps reading the list: every entry is still {id, build:{v:1,...}}
{
 const st=new Mem({[mk(d1,'WHM')]:oldMine(d1,'WHM')}),B=make(st);B.migrate();B.add(model.toBuild(core.context({duty:d1,job:'WHM'}),presetPieces(d1,'WHM',1),'x'));
 const v1=JSON.parse(st.getItem('rn.bischeck.builds.v1')).filter(e=>e&&typeof e.id==='string'&&e.build?.v===1);
 assert.equal(v1.length,2);
}
// 配裝名稱（站主 2026-12-19）：規則以後端 api/bis-builds.js nameProblem 為準（32 字、不能含網址）；兩邊用同一份樣本
// api/tests/fixtures/bis-names.json 測。手打和匯入擋下；已存的舊名稱不刪，list()／entry() 顯示時把網址藏起來。
{
 const S=JSON.parse(readFileSync(new URL('api/tests/fixtures/bis-names.json',root),'utf8'));
 assert.equal(core.NAME_MAX,S.max,'上限和後端樣本一致');
 for(const n of S.ok)assert.equal(core.nameProblem(n),'','可以用：'+n);
 for(const n of S.long)assert.equal(core.nameProblem(n),'配裝名稱最多 32 字','太長：'+n);
 for(const n of S.url)assert.equal(core.nameProblem(n),'配裝名稱不能包含網址','網址：'+n);
 for(const n of S.url){const c=core.cleanName(n);assert.equal(core.nameHasUrl(c),false,'遮掉後不再有網址：'+n+' → '+c);assert.match(c,/（網址已隱藏）/)}
 assert.equal(core.cleanName('加我 line.me/abc 便宜'),'加我 （網址已隱藏） 便宜');
 // Same top-level domains as the worker: once api/bis-builds.js is in this tree (after the sync branch is merged), each of
 // its domains is blocked here too and the lists are the same size. Before that, the shared samples above are the check.
 {
  let worker='';try{worker=readFileSync(new URL('api/bis-builds.js',root),'utf8')}catch{}
  const m=/const TLD = '([a-z|]+)'/.exec(worker),mine=/const NAME_TLD='([a-z|]+)'/.exec(readFileSync(new URL('bis-core.js',root),'utf8'));
  assert.ok(mine,'bis-core.js 的網域清單找不到');
  if(m){const w=m[1].split('|'),f=mine[1].split('|');
   for(const t of w)assert.equal(core.nameHasUrl('abc.'+t),true,'後端擋、前端沒擋：.'+t);
   assert.deepEqual([...f].sort(),[...w].sort(),'前後端的網域清單要同一份')}
 }
 const d=whm[0],c=core.context({duty:d,job:'WHM'}),st=new Mem(),B=make(st),b=model.toBuild(c,presetPieces(d,'WHM',0),'好配裝');
 assert.equal(B.add(b,{name:'看這裡 www.abc.com'}).error,'配裝名稱不能包含網址。','手打的名稱擋下');
 assert.equal(B.add({...b,n:'discord.gg/xyz'}).error,'配裝名稱不能包含網址。','匯入的配裝名稱擋下');
 assert.equal(B.add({...b,n:S.long[0]}).error,'配裝名稱最多 32 字。','太長的擋下，不偷偷截斷');
 assert.ok([...B.freeName(d,'WHM',S.long[0])].length<=29,'自動取的名稱留 3 字給「 #2」');
 const e=B.add(b).entry;assert.ok(e);
 assert.equal(B.rename(e.id,'改成 https://x.y').error,'配裝名稱不能包含網址。','改名擋下');
 assert.equal(B.entry(e.id).build.n,'好配裝','擋下的改名不動原名');
 // an old name kept before the rule: stored as is, shown with the address hidden, kept when saving over the set
 const rows=JSON.parse(st.getItem('rn.bischeck.builds.v1'));rows[0].build.n='舊的 line.me/abc';st.setItem('rn.bischeck.builds.v1',JSON.stringify(rows));
 assert.equal(B.entry(e.id).build.n,'舊的 （網址已隱藏）','顯示時藏起來');
 assert.equal(B.list()[0].build.n,'舊的 （網址已隱藏）');
 B.update(e.id,model.toBuild(c,presetPieces(d,'WHM',1),'x'));
 assert.equal(JSON.parse(st.getItem('rn.bischeck.builds.v1'))[0].build.n,'舊的 line.me/abc','存回不改存著的原名（不刪）');
 assert.equal(B.update(e.id,b).entry.build.n,'舊的 （網址已隱藏）','存回後回傳的是顯示用的名稱');
 // the same rule refuses such a code in 配裝比較's paste
 assert.match(model.readCode(c,'RN-BiS:'+core.buildCode({...b,n:'看 abc.com'})).error,/^配裝名稱不能包含網址：/);
 assert.match(model.readCode(c,'RN-BiS:'+core.buildCode({...b,n:S.long[0]})).error,/^配裝名稱最多 32 字：/);
}
console.log('bis-builds: ok ('+[d1,d2,d3].join('、')+' 白魔)');
