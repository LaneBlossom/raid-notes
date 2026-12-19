// 前端連後端的位址規則：所有呼叫 API 的前端程式都用同一段 /*rn-api-root*/ 判斷。
// 有設 localStorage 的 raid-notes-api 就用它；本機（localhost、127.x、*.localhost、[::1]、區網、file://）沒設時是空字串＝不連後端；
// 其他網址（正式站）連正式 API。本機測試不能把請求或統計送到正式站。
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const PROD = 'https://raid-notes-api.laneblossom-dev.workers.dev';
const FILES = ['sched/sched.html', 'pool/pool_main.html', 'userchip.py', 'mywk.py', 'notes_sync.js',
  'rn-feedback.js', 'rn-note-share.js', 'rn-usage.js', 'rn-notebook.js', 'bis-sync.js'];
// 正式 API 網址除了在判斷式裡，只能出現在「後端只接受正式站或本機」的來源比對裡。
const ORIGIN_GUARDS = {'mywk.py': 1, 'pool/pool_main.html': 1};
const MARK = '/*rn-api-root*/';

const snippets = new Set();
for (const f of FILES) {
  const src = readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const at = src.split(MARK).length - 1;
  assert.ok(at >= 1, f + '：沒有用 ' + MARK);
  for (let i = src.indexOf(MARK); i >= 0; i = src.indexOf(MARK, i + 1)) {
    const end = src.indexOf("')})()", i);
    assert.ok(end > i, f + '：判斷式不完整');
    snippets.add(src.slice(i, end + 6));
  }
  assert.equal(src.split(PROD).length - 1, at + (ORIGIN_GUARDS[f] || 0), f + '：還有別的地方寫死正式 API');
}
// 新加的前端檔也要守這條規則：寫到正式 API 網址的前端檔一定要在 FILES 裡（管理後台另有規則）
const NOT_CLIENT = new Set(['rn-stats-admin.js']);
const repo = new URL('../../', import.meta.url);
const skip = /^(?:\.git|\.claude|node_modules|api|docs|tools|img)(?:[\\/]|$)/;
for (const f of readdirSync(repo, {recursive: true})) {
  const rel = String(f).replace(/\\/g, '/');
  if (skip.test(rel) || !/\.(?:js|mjs|html|py)$/.test(rel) || NOT_CLIENT.has(rel) || FILES.includes(rel)) continue;
  const src = readFileSync(new URL(rel, repo), 'utf8');
  assert.ok(!src.includes(PROD), rel + '：寫死了正式 API，請改用 ' + MARK + ' 判斷式並加進 FILES');
}
assert.equal(snippets.size, 1, '各檔的判斷式不一致：\n' + [...snippets].join('\n'));
const [expr] = snippets;

function root(hostname, override) {
  const store = new Map(override == null ? [] : [['raid-notes-api', override]]);
  return runInNewContext(expr, {location: {hostname}, localStorage: {getItem: k => store.has(k) ? store.get(k) : null}});
}
for (const h of ['laneblossom.github.io', 'example.com', '172.32.0.1', '11.0.0.1'])
  assert.equal(root(h), PROD, h);
for (const h of ['localhost', '127.0.0.1', '127.1.2.3', 'raid.localhost', '[::1]', '', '10.0.0.5', '192.168.1.20', '172.16.0.1', '172.31.255.1'])
  assert.equal(root(h), '', h + ' 沒設定時不能連正式 API');
assert.equal(root('127.0.0.1', 'http://127.0.0.1:8797/'), 'http://127.0.0.1:8797');
assert.equal(root('localhost', 'http://127.0.0.1:8787'), 'http://127.0.0.1:8787');
assert.equal(root('laneblossom.github.io', 'http://127.0.0.1:8787'), 'http://127.0.0.1:8787', '有設定就照設定（行為同以前的固定團／揪團）');
// localStorage 讀不到（例如被封鎖）時，照網址判斷
assert.equal(runInNewContext(expr, {location: {hostname: 'laneblossom.github.io'}, localStorage: {getItem() { throw Error('blocked') }}}), PROD);
assert.equal(runInNewContext(expr, {location: {hostname: 'localhost'}, localStorage: {getItem() { throw Error('blocked') }}}), '');
console.log('api-root: ok');
