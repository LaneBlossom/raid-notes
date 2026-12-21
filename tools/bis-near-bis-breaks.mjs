// 下一步: each rule test catches its mistake. Puts one mistake at a time into copies of bis-core.js / bis-compare.js
// (in a temp folder, next to a copy of bis-check.html), runs api/tests/bis-near-bis.test.mjs on the copy and expects it
// to FAIL. Not part of check.py (about a minute); run it after changing nearBis or the route search:
//   node tools/bis-near-bis-breaks.mjs            all mistakes
//   node tools/bis-near-bis-breaks.mjs lock tidy  some
// 'tidy' (bis-core routeTidy re-melding kept slots) shows only with the tomestone pieces; the test runs both modes.
import {readFileSync, writeFileSync, mkdtempSync, rmSync, copyFileSync} from 'node:fs';
import {join, dirname, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEST = join(ROOT, 'api/tests/bis-near-bis.test.mjs');
// [name, file, the text as it is, the mistake, what should catch it]
const BREAKS = [
  ['lock', 'bis-compare.js', 'const locked=lock?', 'const locked=false?', 'R1 same／等效 slots untouched'],
  ['sources', 'bis-compare.js', 'NEAR_SRC={today:{market:1},', 'NEAR_SRC={today:{market:1,raid:1,upgrade:1},', 'R2 sources'],
  ['filter', 'bis-compare.js', "const ok=o=>o.kind!=='swap'||!!now[rc.itemRoute(o.gear).type];", "const ok=o=>true;", 'R2 each piece put on (the list itself unchanged)'],
  ['nearest', 'bis-compare.js', 'if(edge!=null){r=search(p,edge.toFixed(2));near=true}', 'if(false){r=search(p,edge.toFixed(2));near=true}', 'R3 nearest GCD (the sample has plans at the nearest GCD)'],
  ['extra', 'bis-compare.js', 'const e=mt(out),changed=c.slots.filter(k=>!samePiece(out[k],cur[k]));',
    'const e=mt(out),changed=c.slots.filter(k=>!samePiece(out[k],cur[k]));{const x=c.slots.find(k=>!locked.includes(k)&&!changed.includes(k));if(x&&changed.length)changed.push(x)}', 'R4 every step needed'],
  ['nobutton', 'bis-compare.js', 'if(!changed.length||!(e.score>a.score*(1+NEAR_MIN)))', 'if(true||!(e.score>a.score*(1+NEAR_MIN)))', 'R5 a plan when there is a gain'],
  ['text', 'bis-compare.js', 'target:Number(gcd),', 'target:gcd,', 'the GCD goes to route() as a number (a relic that cannot reach it)'],
  ['relic', 'bis-compare.js', 'if(!x.near&&!c.slots.some(k=>rc.relicRules(p[k]?.gear)))break;', 'if(!x.near)break;', 'R7 run again: a set with a relic needs a second round'],
  ['once', 'bis-compare.js', '   if(!x.near&&!c.slots.some(k=>rc.relicRules(p[k]?.gear)))break;', '   break;', 'R7 run again: a plan at the nearest GCD needs a second round'],
  ['ahead', 'bis-compare.js', 'if(a.score>=b.score)return {...base,state:\'ahead\'', 'if(false)return {...base,state:\'ahead\'', 'R8 a set above the target is its own state'],
  ['inreach', 'bis-compare.js', '&&!now[c.itemRoute(t[k].gear).type]&&', '&&', 'R9 剩下 lists only pieces out of reach now (a crafted one the plan passed over)'],
  ['notworse', 'bis-compare.js', 'mt({...p,[k]:t[k]}).score>e.score*(1+NEAR_MIN)).map(', 'true).map(', 'R9 剩下 lists only slots where the target piece is better'],
  ['leftnone', 'bis-compare.js', 'left:e.score>=b.score?[]:leftOf(out),', 'left:[],', 'R9 剩下 lists every slot that is better and out of reach'],
  ['relicleft', 'bis-compare.js', '&&!sameRelic(p[k],t[k])&&', '&&', 'R10 剩下 never lists the relic you hold (only its points differ)'],
  ['relicstep', 'bis-compare.js', 'relic=moved?.list.length?moved:null;', 'relic=null;', 'R10 a relic step says 調光武配點 and how the points move'],
  ['tidy', 'bis-core.js', ',...slotOrder.filter(k=>keptGear(pieces[k]))]);', ']);', 'R1 with tomestones (routeTidy re-melded kept slots)'],
];
const pick = process.argv.slice(2);
const todo = pick.length ? BREAKS.filter(b => pick.includes(b[0])) : BREAKS;
if (!todo.length) { console.error('不認得：' + pick.join(' ') + '（可用：' + BREAKS.map(b => b[0]).join(' ') + '）'); process.exit(2); }
let bad = 0;
for (const [name, file, from, to, what] of todo) {
  const dir = mkdtempSync(join(tmpdir(), 'rn-near-break-'));
  try {
    for (const f of ['bis-check.html', 'bis-core.js', 'bis-compare.js']) copyFileSync(join(ROOT, f), join(dir, f));
    const src = readFileSync(join(dir, file), 'utf8');
    if (src.split(from).length !== 2) { console.log('✗ ' + name + '：' + file + ' 找不到要改的那一段（程式改過了，這支要跟著改）'); bad++; continue; }
    writeFileSync(join(dir, file), src.replace(from, to));
    const t = Date.now(), r = spawnSync(process.execPath, [TEST], { env: { ...process.env, NEAR_ROOT: dir }, encoding: 'utf8', timeout: 900000 });
    const msg = ((r.stderr || '') + (r.stdout || '')).match(/AssertionError[^\n]*/)?.[0] || '';
    const caught = r.status !== 0 && !!msg;
    console.log((caught ? '✓ ' : '✗ ') + name + '（' + what + '）：' + (caught ? '抓到：' + msg.replace(/^AssertionError \[ERR_ASSERTION\]: /, '').slice(0, 160) : '沒抓到' + (r.status ? '（結束碼 ' + r.status + '，不是斷言失敗）' : '')) + '，' + Math.round((Date.now() - t) / 1000) + ' 秒');
    if (!caught) bad++;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(bad ? 'bis-near-bis-breaks: ' + bad + ' 個沒抓到' : 'bis-near-bis-breaks: ok（' + todo.length + ' 種都抓到）');
process.exitCode = bad ? 1 : 0;
