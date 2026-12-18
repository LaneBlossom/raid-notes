// 全站名稱表（names.json → rn-names.js）：畫面改用新名稱，舊資料照樣讀得到、Worker 照樣收得到。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';

const R=new URL('../../',import.meta.url), read=f=>readFileSync(new URL(f,R),'utf8');
const table=JSON.parse(read('names.json'));
const ctx={window:{}};vm.runInNewContext(read('rn-names.js'),ctx);
const N=ctx.window.RNNames;

// 1. rn-names.js 是 names.json 產生的，沒有過期
const gen=spawnSync('python',['tools/build_names.py','--check'],{cwd:R,encoding:'utf8'});
assert.equal(gen.status,0,'rn-names.js 過期：'+gen.stdout+gen.stderr);
const {_comment,...data}=table;
assert.deepEqual(JSON.parse(JSON.stringify(N.data)),data);
assert.ok(_comment.join('').includes('奪魂者已由站主確認，其餘依 BiS 繁中 7.3 資料'));

// 2. 站主定的名稱（BiS 那套）
const want={RPR:'奪魂者',VPR:'毒蛇劍士',BLM:'黑魔道士',SMN:'召喚士',AST:'占星術師',RDM:'赤魔道士',WHM:'白魔法師'};
for(const [c,n] of Object.entries(want))assert.equal(N.label(c),n,c);
assert.equal(table.jobs.length,21);

// 3. Worker 收的職業名（D1 裡固定團、揪團、個人資料存的值）：每一個都認得，畫面顯示新名，送回 Worker 還是原字串
const worker=read('api/worker.js');
const roles=JSON.parse(worker.match(/const POOL_ROLES = (\[\[.*?\]\]);/)[1].replace(/'/g,'"')).flat();
const lootJobs=worker.match(/const jobs='([^']+)'\.split/)[1].split(' ');
const lootCodes=worker.match(/const codes='([^']+)'\.split/)[1].split(' ');
assert.deepEqual([...roles].sort(),[...lootJobs].sort());
lootJobs.forEach((old,i)=>{
  assert.equal(N.code(old),lootCodes[i],old);              // 舊名 → 代碼，和 Worker 的對照一致
  assert.equal(N.stored(N.label(old)),old,old);            // 新名送出前換回舊名
  assert.equal(N.stored(lootCodes[i]),old,old);
  assert.equal(N.label(old),table.jobs.find(j=>j.code===lootCodes[i]).name);
});
// 舊的個人資料（localStorage raid-notes-sched）：主職、副職存舊名，畫面要顯示新名
const oldDb={me:{prof:{main:'釤鐮客',alts:['蝰蛇劍士','黑魔法師','召喚師','占星術士','赤魔法師']}}};
assert.deepEqual([oldDb.me.prof.main,...oldDb.me.prof.alts].map(N.label),['奪魂者','毒蛇劍士','黑魔道士','召喚士','占星術師','赤魔道士']);
// 不認得的字（自訂文字、空值）原樣顯示，不會變成別的職業
assert.equal(N.label('自由人'),'自由人');assert.equal(N.label(null),'');assert.equal(N.code('自由人'),'');
// 截圖辨識常見誤字、BiS 舊對照
for(const [x,c] of [['占星術司','AST'],['召喚魔法師','SMN'],['鐮刀士','RPR'],['rpr','RPR']])assert.equal(N.code(x),c,x);
assert.ok(N.same('釤鐮客','奪魂者')&&N.same('RPR','釤鐮客')&&!N.same('釤鐮客','武士'));

// 4. 副本筆記存的是職業代碼（custom.party = {MT:"GNB",…}）：舊筆記不受影響，名稱改從表讀
const pages='m1s m2s m3s m4s m5s m6s m7s m8s m8s-blank m9s m10s m11s m12s tea tea-blank ucob uwu dsr top fru dmu necronx'.split(' ');
for(const p of pages){
  const s=read(p+'.html');
  const lit=s.match(/const JOBS=\{([\s\S]*?)\}\};\r?\n/)[1];
  const rows=[...lit.matchAll(/\b([A-Z]{3}):\{n:"([^"]*)",s:"([^"]*)"/g)];
  assert.equal(rows.length,21,p);
  for(const [,c,n,sh] of rows){assert.equal(n,N.label(c),p+' '+c);assert.equal(sh,N.short(c),p+' '+c)}
  assert.ok(s.includes('if(window.RNNames)RNNames.relabel(JOBS);'),p+' 沒有讀名稱表');
  assert.ok(/const DEF_PARTY=\{MT:"[A-Z]{3}"/.test(s),p+' 預設隊伍不是存代碼');
}
const jobs={RPR:{n:'釤鐮客',s:'釤鐮',r:'melee'},XXX:{n:'自訂',s:'自'}};N.relabel(jobs);
assert.deepEqual(JSON.parse(JSON.stringify(jobs)),{RPR:{n:'奪魂者',s:'奪魂',r:'melee'},XXX:{n:'自訂',s:'自'}});

// 5. 固定團、揪團、使用者按鈕：選單的值仍是 Worker 收的舊名，只有字換成新名
const sched=read('sched/sched.html'),pool=read('pool/pool_main.html'),chip=read('userchip.py');
assert.ok(sched.includes("<option value=\"${j}\"${j===p.main?' selected':''}>${JN(j)}</option>"));
assert.ok(sched.includes("<option value=\"${j}\"${j===sel?' selected':''}>${JN(j)}"));
assert.ok(pool.includes("'<option value=\"'+esc(j)+'\">'+esc(JN(j))+'</option>'"));
assert.ok(pool.includes('<option value="${esc(j)}">${esc(JN(j))}</option>'));
assert.ok(chip.includes("'<option value=\"'+j+'\"'+(j===p.main?' selected':'')+'>'+jn(j)+'</option>'"));
for(const [name,s] of [['sched',sched],['pool',pool]])
  assert.ok(!/<option>\$\{j\}|'<option>'\+esc\(j\)/.test(s),name+' 還有沒帶 value 的職業選項（值會變成新名，Worker 不收）');

// 6. BiS（bis-core.js）用的名稱和表一致
const core=[...read('bis-core.js').matchAll(/["']?\b([A-Z]{3})["']?:\{["']?name["']?:["']([^"']+)["']/g)];
assert.equal(new Set(core.map(x=>x[1])).size,21);
for(const [,c,n] of core)assert.equal(n,N.label(c),'bis-core '+c);

// 7. 零式分組名稱先保留可替換
const t=table.tiers.cruiser;assert.ok(t.alternatives.includes(t.label));assert.equal(N.tier('cruiser'),t.label);

console.log('PASS: names.json ↔ rn-names.js, owner names, Worker legacy round trip, old profiles, OCR aliases, note pages store codes, select values, bis-core parity, tier label');
