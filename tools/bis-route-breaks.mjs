// Route search (bis-core.js routeMeldStates / routeTidy): each check catches its mistake. Puts one mistake at a time into
// a copy of bis-core.js (in a temp folder, next to copies of bis-check.html and bis-compare.js), runs the test named for
// it on the copy and expects it to FAIL. Not part of check.py; run it after changing the route search:
//   node tools/bis-route-breaks.mjs             all mistakes
//   node tools/bis-route-breaks.mjs narrow tidy  some
import {readFileSync, writeFileSync, mkdtempSync, rmSync, copyFileSync} from 'node:fs';
import {join, dirname, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MELD = 'api/tests/bis-route-meld.test.mjs', NEAR = 'api/tests/bis-near-bis.test.mjs';
// [name, the text in bis-core.js as it is, the mistake, what should catch it, test]
const BREAKS = [
  ['narrow', 'normal=i<m[0],next=new Map(),n=options.length;', 'normal=i<m[0],next=new Map(),n=Math.min(options.length,6);',
    'a search cut too narrow: some stones never tried, better sets missed', MELD],
  ['fewest', 'if(prior&&(changes>prior.changes||', 'if(prior&&(true||', 'each result with the fewest sockets changed', MELD],
  ['stones', 'changes===prior.changes&&(stones>prior.stones||stones===prior.stones&&ord>prior.ord)))continue;',
    'changes===prior.changes&&ord>prior.ord))continue;', 'then the fewest stones (none that adds nothing)', MELD],
  ['filled', 'key=sig*2+(full?1:0);', 'key=sig*2;', 'an advanced socket only after every socket before it is filled', MELD],
  ['capped', 'add=x<0?0:Math.min(pts[oi],Math.max(0,cap[oi]-st.vec[x]));', 'add=x<0?0:pts[oi];', 'materia stops at the stat cap', MELD],
  ['stats', 'if(a)stats[comparedGearStats[a[0]]]=st.vec[a[0]];}}', 'if(a)stats[comparedGearStats[a[0]]]=st.vec[a[0]];stats.z=1;}}',
    'a result carries exactly the stats its materia gives', MELD],
  ['tidy', "const sig=o.gear.id+'|'+o.vec.join(',');if(seen.has(sig))continue;", "const sig=o.gear.id+'|'+o.vec[0];if(seen.has(sig))continue;",
    'routeTidy drops only repeats (same item, same stats), not other fills', NEAR],
];
const pick = process.argv.slice(2);
const todo = pick.length ? BREAKS.filter(b => pick.includes(b[0])) : BREAKS;
if (!todo.length) { console.error('不認得：' + pick.join(' ') + '（可用：' + BREAKS.map(b => b[0]).join(' ') + '）'); process.exit(2); }
let bad = 0;
for (const [name, from, to, what, test] of todo) {
  const dir = mkdtempSync(join(tmpdir(), 'rn-route-break-'));
  try {
    for (const f of ['bis-check.html', 'bis-core.js', 'bis-compare.js']) copyFileSync(join(ROOT, f), join(dir, f));
    const src = readFileSync(join(dir, 'bis-core.js'), 'utf8');
    if (src.split(from).length !== 2) { console.log('✗ ' + name + '：bis-core.js 找不到要改的那一段（程式改過了，這支要跟著改）'); bad++; continue; }
    writeFileSync(join(dir, 'bis-core.js'), src.replace(from, to));
    const t = Date.now(), r = spawnSync(process.execPath, [join(ROOT, test)], { env: { ...process.env, ROUTE_ROOT: dir, NEAR_ROOT: dir }, encoding: 'utf8', timeout: 900000 });
    const msg = ((r.stderr || '') + (r.stdout || '')).match(/AssertionError[^\n]*/)?.[0] || '';
    const caught = r.status !== 0 && !!msg;
    console.log((caught ? '✓ ' : '✗ ') + name + '（' + what + '）：' + (caught ? '抓到：' + msg.replace(/^AssertionError \[ERR_ASSERTION\]: /, '').slice(0, 160) : '沒抓到' + (r.status ? '（結束碼 ' + r.status + '，不是斷言失敗）' : '')) + '，' + Math.round((Date.now() - t) / 1000) + ' 秒');
    if (!caught) bad++;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(bad ? 'bis-route-breaks: ' + bad + ' 個沒抓到' : 'bis-route-breaks: ok（' + todo.length + ' 種都抓到）');
process.exitCode = bad ? 1 : 0;
