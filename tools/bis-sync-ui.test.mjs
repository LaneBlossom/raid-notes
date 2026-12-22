// 我的配裝 跟著帳號 and the admin page, in a real browser against the real worker (api/worker.js, in-memory SQLite):
// - The first-login card says where a set came from when another account on this browser could not send it (that
//   account was full): 「這台有 1 套配裝是另一個帳號登入時沒存上去的（當時那個帳號已滿）。要存到帳號「…」嗎？」, and
//   「其中 1 套…」 when there are also sets saved signed out. Not just 「要把這台的 N 套配裝存到帳號…嗎？」, which reads as
//   saved while signed out.
// - admin-stats.html 「配裝短連結檢舉」: 副本・職業 in names (中重量級零式・白魔法師), not codes (cruiser・WHM). The duty
//   names there are the same as bis-check.html's dutyConfig (every duty, checked here), the job names come from
//   rn-names.js.
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable. Data: the same packed file
// assemble.py writes (bis-data.<hash>.json), built here from bis-check.html's blocks (as tools/bis-compare-ui.test.mjs).
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import worker from '../api/worker.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BIS_DATA = ['catalog', 'meldData', 'stones', 'rnRecipeResults', 'teaPresets', 'dutyConfig', 'extraDutyPresets', 'rnFoods', 'rnIconIds', 'rnMarketAlternatives'];
const checkSrc = readFileSync(join(ROOT, 'bis-check.html'), 'utf8');
const blocks = BIS_DATA.map(id => {
  const m = new RegExp('<script (?:type="application/json" id="' + id + '"|id="' + id + '" type="application/json")>([\\s\\S]*?)</script>').exec(checkSrc);
  if (!m) throw new Error('bis-check.html 找不到 #' + id);
  return JSON.parse(m[1]);
});
const jobsTable = [], jobsAt = new Map();
const catalog = blocks[0].map(g => {
  const { ja, ...rest } = g;
  if (Array.isArray(rest.jobs)) {
    const key = JSON.stringify(rest.jobs);
    if (!jobsAt.has(key)) { jobsAt.set(key, jobsTable.length); jobsTable.push(rest.jobs); }
    rest.jobs = jobsAt.get(key);
  }
  return rest;
});
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const progRun = spawnSync(PY, [join(ROOT, 'cruiser_prog.py')], { encoding: 'utf8' });
if (progRun.status !== 0) throw new Error('cruiser_prog.py 失敗：' + progRun.stderr);
const dataFile = Buffer.from(JSON.stringify({ v: 1, jobs: jobsTable, blocks: { ...Object.fromEntries(BIS_DATA.map((id, i) => [id, i ? blocks[i] : catalog])), rnCruiserProg: JSON.parse(progRun.stdout) } }));
const dutyNames = Object.fromEntries(Object.entries(blocks[BIS_DATA.indexOf('dutyConfig')].duties).map(([k, v]) => [k, v[0]]));

// ---- the worker on an in-memory database (as api/tests/bis-sync-front.test.mjs)
const sql = new DatabaseSync(':memory:'); sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(join(ROOT, 'api/schema.sql'), 'utf8'));
const op = (query, params) => { const ps = () => sql.prepare(query);
  return { first: async () => ps().get(...params) ?? null, all: async () => ({ results: ps().all(...params) }), run: async () => ({ meta: { changes: Number(ps().run(...params).changes) } }), _run: () => ({ meta: { changes: Number(ps().run(...params).changes) } }) }; };
const DB = { prepare(q) { return { ...op(q, []), bind: (...params) => op(q, params) }; }, async batch(ps) { sql.exec('BEGIN'); try { const res = ps.map(p => p._run()); sql.exec('COMMIT'); return res; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
const env = { DB, RN_ANALYTICS_SETUP: 'only-for-automated-synthetic-tests' };
const ctx = { waitUntil(v) { v.catch?.(() => {}); } };
// The worker takes requests from the site's own origins only; this page's origin stands in for the local one.
const toWorker = async (method, path, headers, body) => {
  const h = new Headers(headers); h.set('Origin', 'http://127.0.0.1:8765');
  return worker.fetch(new Request('http://127.0.0.1:8765' + path, { method, headers: h, body }), env, ctx);
};
const call = async (method, path, who, data) => {
  const r = await toWorker(method, path, { 'Content-Type': 'application/json', ...(who ? { Authorization: 'Bearer ' + who.code } : {}) }, data === undefined ? undefined : JSON.stringify(data));
  const j = await r.json(); assert.ok(r.ok, path + ' ' + r.status + ' ' + JSON.stringify(j)); return j;
};
const register = ign => call('POST', '/api/register', null, { prof: { ign, main: '白魔法師' } });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
    if (p.startsWith('/api/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const h = {}; for (const [k, v] of Object.entries(req.headers)) if (!['host', 'origin', 'connection', 'content-length'].includes(k)) h[k] = v;
      const r = await toWorker(req.method, u.pathname + u.search, h, ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks));
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' });
      res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
server.listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const port = server.address().port, origin = `http://127.0.0.1:${port}`;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-sync-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-sync-ui-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1400,1000', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
  { stdio: 'ignore', windowsHide: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chromeExited = new Promise(r => chrome.once('exit', r));
let finished = false;
const cleanup = async () => {
  if (finished) return; finished = true;
  try { chrome.kill(); } catch {}
  server.close();
  await Promise.race([chromeExited, sleep(5000)]);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
};
process.on('exit', () => { if (!finished) { try { chrome.kill(); } catch {} } });

let ws;
try {
  let devPort = null;
  for (let i = 0; i < 150 && !devPort; i++) { await sleep(100); try { devPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {} }
  if (!devPort) throw new Error('瀏覽器沒有啟動');
  const target = (await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json()).find(t => t.type === 'page');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0;
  const pending = new Map(), listeners = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) for (const fn of listeners.get(m.method) || []) fn(m.params);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 60000 });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  // Only this server is reachable.
  const sent = [];
  on('Fetch.requestPaused', ({ requestId, request }) => {
    const u = new URL(request.url);
    if (u.pathname.startsWith('/api/')) sent.push(request.method + ' ' + u.pathname);
    const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:';
    send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId } : { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  const pageErrors = [];
  on('Runtime.exceptionThrown', p => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await send('Page.enable');
  await send('Runtime.enable');
  // admin-stats.html calls its API at 127.0.0.1:8765 on a local page; here that is this server (same worker code).
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "(()=>{const f=window.fetch;window.fetch=(u,o)=>f(typeof u==='string'?u.replace('http://127.0.0.1:8765',location.origin):u,o)})()" });
  const go = async (url, ready) => {
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url }); await Promise.race([loaded, sleep(30000)]);
    let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} }
    assert.ok(ok, url + ' 沒有載入');
  };
  const reload = async ready => {
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.reload', { ignoreCache: true }); await Promise.race([loaded, sleep(30000)]);
    let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} }
    assert.ok(ok, 'reload 沒有載入');
  };

  // ======== 1. the first-login card, for a set account A could not send (A was full)
  const A = await register('第一帳號'), B = await register('第二帳號');
  const READY = '!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!document.querySelector(".rn-shelf-tab")';
  await go(origin + '/bis-compare.html?duty=cruiser&job=WHM', READY);
  // This browser: sets in the list (made by the page's own code), A's record waiting on the first one (quota), signed in as B.
  const card = async ({ withOwn }) => {
    await evaluate(`(()=>{localStorage.clear();localStorage.setItem('raid-notes-api',${JSON.stringify(origin)});
      const h=window.BisCompareHost,c=h.core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:0}}),p=c.referenceGearDraft({allowExample:false}).pieces;
      const L=window.BisBuilds.create({core:h.core,model:h.model}),a=L.add(h.model.toBuild(c,p,'A 的第 81 套'),{force:true}).entry;
      if(${withOwn})L.add({...h.model.toBuild(c,p,'沒登入時存的'),c:'2.40'},{force:true});
      localStorage.setItem('rn.bischeck.sync.v1',JSON.stringify({${JSON.stringify(A.id)}:{bound:true,since:0,items:{},gone:{},waiting:{[a.id]:'quota'}}}));
      localStorage.setItem('raid-notes-sched',JSON.stringify({me:{id:${JSON.stringify(B.id)},code:${JSON.stringify(B.code)},prof:{ign:'第二帳號'}},users:{},teams:{}}));
      return true})()`);
    await reload(READY);
    return evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('.rn-shelf-tab').click();
      for(let i=0;i<50&&!document.querySelector('.rn-shelf .bs-sync');i++)await w(100);
      const n=document.querySelector('.rn-shelf .bs-sync');return n?n.querySelector('p').innerText.replace(/\\s+/g,' ').trim():null})()`);
  };
  const only = await card({ withOwn: false });
  assert.equal(only?.split('存了之後')[0], '這台有 1 套配裝是另一個帳號登入時沒存上去的（當時那個帳號已滿）。要存到帳號「第二帳號」嗎？',
    '只有另一個帳號沒存上去的那套：卡片要說來源：' + only);
  const mixed = await card({ withOwn: true });
  assert.equal(mixed?.split('存了之後')[0], '要把這台的 2 套配裝存到帳號「第二帳號」嗎？其中 1 套是另一個帳號登入時沒存上去的（當時那個帳號已滿）。',
    '也有沒登入時存的：說明其中幾套是另一個帳號的：' + mixed);
  // and nothing else changed for a browser with only its own sets
  await evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('rn.bischeck.sync.v1'));s[${JSON.stringify(A.id)}].waiting={};localStorage.setItem('rn.bischeck.sync.v1',JSON.stringify(s));return true})()`);
  await reload(READY);
  const plain = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('.rn-shelf-tab').click();
      for(let i=0;i<50&&!document.querySelector('.rn-shelf .bs-sync');i++)await w(100);return document.querySelector('.rn-shelf .bs-sync p')?.innerText.replace(/\\s+/g,' ').trim()})()`);
  assert.equal(plain?.split('存了之後')[0], '要把這台的 2 套配裝存到帳號「第二帳號」嗎？', '沒有別的帳號留下的：照舊：' + plain);

  // ======== 1b. 40 new sets today already (429 bis_rate earlier today): the drawer says tomorrow, and nothing is sent
  await evaluate(`(()=>{localStorage.clear();localStorage.setItem('raid-notes-api',${JSON.stringify(origin)});
      const h=window.BisCompareHost,c=h.core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:0}}),p=c.referenceGearDraft({allowExample:false}).pieces;
      const a=window.BisBuilds.create({core:h.core,model:h.model}).add(h.model.toBuild(c,p,'今天第 41 套'),{force:true}).entry;
      const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
      localStorage.setItem('rn.bischeck.sync.v1',JSON.stringify({${JSON.stringify(B.id)}:{bound:true,items:{},gone:{},waiting:{[a.id]:'rate'},rate:today}}));
      localStorage.setItem('raid-notes-sched',JSON.stringify({me:{id:${JSON.stringify(B.id)},code:${JSON.stringify(B.code)},prof:{ign:'第二帳號'}},users:{},teams:{}}));
      return true})()`);
  sent.length = 0;
  await reload(READY);
  // the round on page load: wait until it has read the account, and a moment more for anything it would send after that
  for (let i = 0; i < 100 && !sent.some(x => x.startsWith('GET /api/bis-builds')); i++) await sleep(100);
  await sleep(1500);
  const rate = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('.rn-shelf-tab').click();
      for(let i=0;i<50&&!/已同步/.test(document.querySelector('.rn-shelf .bs-where')?.innerText||'');i++)await w(100);
      return {line:document.querySelector('.rn-shelf .bs-where')?.innerText.replace(/\\s+/g,' ').trim(),list:document.querySelector('.rn-shelf').innerText}})()`);
  assert.match(rate.line || '', /1 套先存在這台（今天新增已達上限，明天自動補上）。/, '今天已達上限：狀態列要說明天補上：' + rate.line);
  assert.ok(rate.list.includes('先存在這台（明天補上）'), '那一列標「先存在這台（明天補上）」');
  assert.deepEqual(sent.filter(x => !x.startsWith('GET ')), [], '今天已達上限：不再送出（主控台不會有 429）：' + sent.join(' | '));
  assert.ok(sent.some(x => x.startsWith('GET /api/bis-builds')), '同步照常跑（有讀帳號）：' + sent.join(' | '));

  // ======== 2. admin-stats.html 「配裝短連結檢舉」: 副本・職業 in names
  const admin = await register('網站管理測試');
  await call('POST', '/api/usage-summary/activate', admin, { code: env.RN_ANALYTICS_SETUP });
  const now = Date.now();
  const shares = [['Ab3dE9xQ', 'cruiser', 'WHM'], ['Zz8Yy7Xx', 'uwu', 'AST'], ['Qq1Ww2Ee', 'ucob', 'RPR']];
  for (const [id, d, j] of shares) sql.prepare('INSERT INTO rn_bis_shares(id,publisher,build,fp,created) VALUES(?,?,?,?,?)').run(id, B.id, JSON.stringify({ v: 1, n: '檢舉測試 ' + id, d, j, p: [] }), id.toLowerCase().padEnd(16, '0'), now);
  const ADMIN_READY = '!!document.querySelector("#stats-bis-shares form input")';
  await go(origin + '/admin-stats.html', 'document.readyState==="complete"');
  await evaluate(`localStorage.setItem('raid-notes-sched',JSON.stringify({me:{id:${JSON.stringify(admin.id)},code:${JSON.stringify(admin.code)},prof:{ign:'網站管理測試'}},users:{},teams:{}}));true`);
  await reload(ADMIN_READY);
  const where = async link => evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),s=document.getElementById('stats-bis-shares');
    s.querySelector('input').value=${JSON.stringify(link)};s.querySelector('form').requestSubmit();
    for(let i=0;i<50&&!s.querySelector('dl');i++)await w(100);
    const dl=s.querySelector('dl');if(!dl)return s.innerText;const dt=[...dl.querySelectorAll('dt')].find(x=>x.textContent==='副本・職業');return dt?.nextElementSibling.textContent})()`);
  assert.equal(await where(origin + '/s/?Ab3dE9xQ'), '中重量級零式・白魔法師', '後台要顯示中文副本和職業名稱，不是代碼');
  assert.equal(await where('Zz8Yy7Xx'), '絕神兵・占星術師');
  assert.equal(await where('Qq1Ww2Ee'), '絕巴哈・奪魂者');
  // the names there are bis-check.html's, for every duty
  const src = readFileSync(join(ROOT, 'rn-stats-admin.js'), 'utf8'), m = /const BIS_DUTY=(\{[^}]*\});/.exec(src);
  assert.ok(m, 'rn-stats-admin.js 的 BIS_DUTY 找不到');
  assert.deepEqual(Function('return ' + m[1])(), dutyNames, 'rn-stats-admin.js 的副本名稱要和 bis-check.html 的 dutyConfig 一樣（新增副本時兩邊一起改）');

  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('bis-sync-ui: ok (first-login card says a set is another account\'s that could not be sent; 40 a day: says tomorrow, sends nothing; admin short links show duty and job names)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
