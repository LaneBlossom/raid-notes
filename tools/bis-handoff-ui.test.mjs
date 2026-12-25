// 換裝建議 ↔ 配裝比較 ↔ 配裝來源 (第 12 批, 使用者 2026-12-25: 「配裝來源選完只能去配裝比較」「換裝建議說我 95.90%，配裝比較說 96.5%」).
// The same set against the same target reads the same % (two decimals) on 換裝建議 and 配裝比較, going either way by the
// tab row on top and by each page's own button, at 1366 and 375:
// - the food goes along both ways (配裝比較 stored another food: it reads 換裝建議's, with 改回 and 復原 taking it back);
// - food off, another food, a target that is not one of the site's sets, steps marked 換好了;
// - with one page holding only one side nothing is cleared, and the screenshot set 換裝建議 keeps is never rewritten;
// - 配裝來源: 在換裝建議用這套當目標 makes that set the target (with a screenshot set: the card; without: the drop zone).
// Own server port and browser profile; nothing of anyone else's storage is touched. SHOTS=<folder>: screenshots.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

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
// 開荒配裝: the same block assemble.py adds (cruiser_prog.py).
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const progRun = spawnSync(PY, [join(ROOT, 'cruiser_prog.py')], { encoding: 'utf8' });
if (progRun.status !== 0) throw new Error('cruiser_prog.py 失敗：' + progRun.stderr);
const dataFile = Buffer.from(JSON.stringify({ v: 1, jobs: jobsTable, blocks: { ...Object.fromEntries(BIS_DATA.map((id, i) => [id, i ? blocks[i] : catalog])), rnCruiserProg: JSON.parse(progRun.stdout) } }));
// SITE=<folder>: serve an assembled site (tools/build_site.py output: theme, top bar, the real data file) instead of
// the source pages, for screenshots that look like the site.
let hangIcons = false;
const SERVE = process.env.SITE ? resolve(process.env.SITE) : ROOT;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
let slowNext = false;
// The row on top of the three BiS pages, as the build puts it in (gnav.bis_pages at <!--BIS-PAGES-->).
const ROWS = JSON.parse(spawnSync(PY, ['-c', 'import json,gnav;print(json.dumps({p:gnav.bis_pages(p) for p in ["bis-quick.html","bis-compare.html","bis-sources.html"]}))'], { cwd: ROOT, encoding: 'utf8' }).stdout);
// ownHold: 'hold' keeps bis-own/*.json back until ownRelease() (the site's own sets arriving late); 'fail' answers 500.
let ownHold = '', ownHeld = [];
const ownRelease = () => { const h = ownHeld; ownHeld = []; for (const f of h) f(); };
// A duty whose 本站建議 file is served with 開荒 taken off every tier (every real file has some since bis-calc engine 5).
let noProg = '';
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    // /__slow-next: the next bis-compare.js (the worker loading it, on a slow phone) answers after 4.5 s.
    if (p === '/__slow-next') { slowNext = true; res.writeHead(204); res.end(); return; }
    const file = resolve(SERVE, '.' + p);
    if (!file.startsWith(SERVE + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (noProg && p.startsWith('/bis-own/' + noProg + '.')) {
      const o = JSON.parse(body.toString('utf8'));
      for (const j of Object.values(o.jobs || o)) for (const t of j.tiers || []) for (const k of ['p', 'ps', 'pk', 'pw', 'pu', 'pn']) delete t[k];
      body = Buffer.from(JSON.stringify(o));
    }
    if (p.startsWith('/bis-own/') && ownHold === 'fail') { res.writeHead(500); res.end(); return; }
    if (p.startsWith('/bis-own/') && ownHold === 'hold') { const b = body; ownHeld.push(() => { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); res.end(b); }); return; }
    if (p === '/bis-compare.js' && slowNext) { slowNext = false; const b = body; setTimeout(() => { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); res.end(b); }, 4500); return; }
    if (p === '/bis-compare.html' || p === '/bis-quick.html' || p === '/bis-sources.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json').replace('<!--BIS-PAGES-->', ROWS[p.slice(1)]));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-handoff-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-handoff-ui-'));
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
  // The port file can be there a moment before the browser answers: try again for up to 5 s.
  let target;
  for (let i = 0; i < 50 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json()).find(t => t.type === 'page'); } catch { await sleep(100); } }
  if (!target) throw new Error('瀏覽器沒有回應');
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
  on('Fetch.requestPaused', ({ requestId, request }) => {
    const u = new URL(request.url);
    // hangIcons: item icons get no answer at all (a network that drops them), so they stay loading.
    if (hangIcons && u.hostname === 'v2.xivapi.com') return;
    // ICONS=online (screenshots only): item icons load from xivapi as on the site; by default every other site is blocked.
    const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:' ||
      (process.env.ICONS === 'online' && u.hostname === 'v2.xivapi.com');
    send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId } : { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  const pageErrors = [];
  on('Runtime.exceptionThrown', p => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await send('Page.enable');
  await send('Runtime.enable');
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 120000 });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  const base = `http://127.0.0.1:${port}/`;
  const go = async (w, h, dark, url, ready) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url: base + url }); await Promise.race([loaded, sleep(30000)]);
    let ok = false;
    for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} }
    assert.ok(ok, w + '：' + url + ' 沒有載入');
  };

  const QREADY = '!!window.BisQuick&&!document.getElementById("bisLoad")&&!document.querySelector("[data-bq-state=loading]")&&!BisQuick.state().target.deciding';
  const CREADY = '!!window.BisCompareHost&&!document.getElementById("bisLoad")';
  const shots = process.env.SHOTS || '';
  const shoot = async name => {
    if (!shots) return;
    const hgt = await evaluate('Math.min(document.documentElement.scrollHeight,4000)');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: await evaluate('innerWidth'), height: hgt, scale: 1 } });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(shots, name + '.png'), Buffer.from(data, 'base64'));
  };
  const waitFor = async (expr, what) => { for (let i = 0; i < 400; i++) { try { const v = await evaluate(expr); if (v) return v; } catch {} await sleep(100); } throw new Error('等不到：' + what); };
  // The % a visitor reads: 換裝建議's card (單擊傷害 x%, the first number: now, with 已換上 counted); 配裝比較's 單擊傷害 row (left).
  const PQ = `(()=>{const m=/單擊傷害(\\d+\\.\\d\\d)%/.exec(document.querySelector('#nearPlan')?.textContent||'');return m?m[1]:''})()`;
  const PC = `(()=>{const e=[...document.querySelectorAll('.mbar.kb.L')].find(x=>/^左 單擊傷害/.test(x.getAttribute('aria-label')||'')&&x.getClientRects().length);const m=e&&/(\\d+\\.\\d\\d)%/.exec(e.querySelector('.sv').textContent);return m?m[1]:''})()`;
  const pq = () => waitFor(PQ, '我該換什麼的 %'), pc = () => waitFor(PC, '逐格比較的 %');
  // What each page says the % is against (D): the target's name and the food, on screen.
  const SAYQ = `document.getElementById('bqTarget').textContent`;
  const SAYC = `(()=>{const s=BisCompareHost.state();return JSON.stringify({R:s.R?.name||'',food:s.meal?BisCompareHost.model.foodName(s.meal):'',foodOn:!!s.meal,note:document.querySelector('.mealnote')?.textContent||''})})()`;
  const nav = async (sel, ready, what) => {
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    assert.ok(await evaluate(`(()=>{const a=document.querySelector(${JSON.stringify(sel)});if(!a)return false;a.click();return true})()`), what + '：找得到 ' + sel);
    await Promise.race([loaded, sleep(30000)]);
    await waitFor(ready, what);
  };
  const TAB_C = 'nav.bis-pages a[data-page="bis-compare.html"]', TAB_Q = 'nav.bis-pages a[data-page="bis-quick.html"]';
  const D = 'dsr', J = 'DRK';
  // Sets of this job: 我的裝備 = the 2.46 畢業, target = the 2.50 畢業 (two of the site's own sets, so neither page guesses).
  const setup = async (w, h, opt = {}) => {
    await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, '!!window.BisQuick&&!document.getElementById("bisLoad")');
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
    await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, '!!window.BisQuick&&!document.getElementById("bisLoad")&&BisQuick.rowsOf("' + D + '","' + J + '").length>2');
    await evaluate(`(()=>{const R=BisQuick.rowsOf('${D}','${J}'),M=BisQuick.M,c=M.ctx('${D}','${J}',null),mine=R.find(r=>r.gcdT==='2.46'&&r.v==='g');
      localStorage.setItem('rn.bisquick.mine.${J}',JSON.stringify(M.toBuild(c,mine.pieces,'截圖裝備')));
      localStorage.setItem('rn.bisquick.goal.${D}.${J}',JSON.stringify({i:'0:g',gcd:'2.50'}));
      // 配裝比較 stored another food than the site's sets use: off.
      localStorage.setItem('rn.biscmp.foodOff.${D}.${J}','true');return true})()`);
    if (opt.noMine) await evaluate(`localStorage.removeItem('rn.bisquick.mine.${J}');true`);
    await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, QREADY);
  };
  const mineKey = `localStorage.getItem('rn.bisquick.mine.${J}')`;
  const VIEWS = process.env.QUICK_ONE ? [[1366, 900]] : [[1366, 900], [375, 812]];
  for (const [w, h] of VIEWS) {
    const n = String(w);
    // 1. By the tabs: 換裝建議 → 配裝比較 → 換裝建議, the same % each way; the food goes along.
    await setup(w, h);
    // 配裝比較 already holds two other sets (2.45 and 2.46 畢業): the hand-over has to replace both.
    await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY);
    await evaluate(`(()=>{const C=BisCompareHost,c=C.state().ctx,o=RNBisOwn.duties.${D}.jobs.${J}.tiers,hy=p=>c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${D}',j:'${J}',n:'x',g:'author',c:'',p}).pieces;
      C.put('L',hy(o[2].g),'原本的左邊');C.put('R',hy(o[2].g),'原本的右邊');return true})()`);
    await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, QREADY);
    const savedMine = await evaluate(mineKey);
    const q1 = await pq(), sq1 = await evaluate(SAYQ);
    assert.ok(/目標：GCD 2\.50・畢業/.test(sq1) && /含.+算/.test(sq1), n + ' 我該換什麼：% 旁邊說跟哪一套比、含哪份食物：' + sq1);
    await shoot('quick-' + n);
    await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 分頁到逐格比較');
    const c1 = await pc(), sc1 = JSON.parse(await evaluate(SAYC));
    assert.equal(c1, q1, n + ' 分頁：逐格比較的 % 和我該換什麼一樣（' + q1 + '）');
    assert.ok(sc1.foodOn && /我該換什麼/.test(sc1.note) && /不套用食物/.test(sc1.note), n + ' 逐格比較：換成我該換什麼的食物，說原本不套用、可改回：' + JSON.stringify(sc1));
    assert.ok(/GCD 2\.50・畢業|2\.50・畢業/.test(sc1.R), n + ' 逐格比較：右邊是 2.50 畢業：' + sc1.R);
    const vs1 = await evaluate(`[...document.querySelectorAll('.keyvs')].find(e=>e.getClientRects().length)?.textContent||''`);
    assert.ok(vs1.includes('GCD 2.50・畢業') && vs1.includes(sc1.food), n + ' 逐格比較：% 旁邊說跟哪一套比、含哪份食物：' + vs1);
    await shoot('compare-' + n);
    await nav(TAB_Q, QREADY, n + ' 分頁回我該換什麼');
    assert.equal(await pq(), q1, n + ' 分頁回來：我該換什麼的 % 不變');
    assert.equal(await evaluate(mineKey), savedMine, n + ' 存的截圖裝備沒有被改寫');
    // 2. By the buttons: 到配裝比較 → 看換裝建議 →.
    await nav('#bqToCmp', CREADY + '&&!!BisCompareHost.state().R', n + ' 按鈕到逐格比較');
    assert.equal(await pc(), q1, n + ' 按鈕：逐格比較的 % 和我該換什麼一樣');
    const steps = await evaluate('BisCompareHost.state()&&document.querySelectorAll("[data-act=undo]").length');
    await waitFor(`!!document.getElementById('toQuick')`, n + ' 看我該換什麼');
    await nav('#toQuick', QREADY, n + ' 按鈕回我該換什麼');
    assert.equal(await pq(), q1, n + ' 按鈕回來：% 不變');
    // 3. Food off on 配裝比較 → 換裝建議 reads it without food, and back.
    await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 食物關掉前');
    await evaluate(`document.querySelector('[data-act=food]').click();true`);
    await waitFor(`BisCompareHost.state().meal===null`, n + ' 食物關掉');
    const c3 = await pc();
    await nav(TAB_Q, QREADY, n + ' 食物關掉 → 我該換什麼');
    assert.equal(await pq(), c3, n + ' 食物關掉：兩頁一樣（' + c3 + '）');

    assert.match(await evaluate(SAYQ), /不含食物/, n + ' 我該換什麼說不含食物');
    await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 食物關掉 → 逐格比較');
    assert.equal(await pc(), c3, n + ' 食物關掉：回逐格比較一樣');
    // 4. Another food.
    const other = await evaluate(`(()=>{const s=document.querySelector('[data-act=meal]');const o=[...s.options].find(o=>!o.selected&&o.value);s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));return o.textContent})()`);
    if (!(await evaluate('!!BisCompareHost.state().meal'))) { await evaluate(`document.querySelector('[data-act=food]').click();true`); }
    await waitFor(`!!BisCompareHost.state().meal`, n + ' 換別的食物');
    const c4 = await pc(), f4 = await evaluate('BisCompareHost.model.foodName(BisCompareHost.state().meal)');
    await nav(TAB_Q, QREADY, n + ' 別的食物 → 我該換什麼');
    assert.equal(await pq(), c4, n + ' 別的食物（' + f4 + '）：兩頁一樣');
    assert.ok((await evaluate(SAYQ)).includes(f4), n + ' 我該換什麼說含' + f4 + '算');
    await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 別的食物 → 逐格比較');
    assert.equal(await pc(), c4, n + ' 別的食物：回逐格比較一樣');
    // 5. A target that is not one of the site's sets: the right side with one ring from the left.
    await evaluate(`(()=>{const s=BisCompareHost.state(),R=BisCompareHost.model.clonePieces(s.R.pieces),k=s.ctx.slots.find(k=>/戒/.test(k)&&s.L.pieces[k]&&s.L.pieces[k].gear.id!==R[k]?.gear.id)||s.ctx.slots.find(k=>s.L.pieces[k]&&s.L.pieces[k].gear.id!==R[k]?.gear.id);R[k]=BisCompareHost.model.clonePieces({x:s.L.pieces[k]}).x;return BisCompareHost.put('R',R,'我改過的目標')})()`);
    await sleep(300);
    const c5 = await pc();
    await nav(TAB_Q, QREADY, n + ' 非本站目標 → 我該換什麼');
    assert.equal(await evaluate('BisQuick.state().target.i'), '-1', n + ' 非本站目標：我該換什麼用它當這次的目標');
    assert.equal(await pq(), c5, n + ' 非本站目標：兩頁一樣（' + c5 + '）');
    await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 非本站目標 → 逐格比較');
    assert.equal(await pc(), c5, n + ' 非本站目標：回逐格比較一樣');
    assert.equal(JSON.parse(await evaluate(SAYC)).R, '我改過的目標', n + ' 右邊沒變，名字留著');
    // 6. Steps marked 換好了 on 換裝建議 → 配裝比較 reads 我的裝備＋已換上 at the same %.
    await setup(w, h);
    await waitFor(`!!document.querySelector('#nearPlan [data-bq-mark]')`, n + ' 換好了');
    await evaluate(`document.querySelector('#nearPlan [data-bq-mark]').click();true`);
    await sleep(300);
    const q6 = await pq();
    assert.notEqual(q6, q1, n + ' 換好了一件：% 跟著變');
    await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 換好了 → 逐格比較');
    assert.equal(await pc(), q6, n + ' 換好了：逐格比較的 % 和我該換什麼一樣（' + q6 + '）');
    // 復原 on 配裝比較 brings back what it had (first visit: empty) and its own food (off).
    await evaluate(`document.querySelector('[data-act=undo]').click();true`);
    await sleep(300);
    assert.deepEqual(JSON.parse(await evaluate(`JSON.stringify({L:!!BisCompareHost.state().L,R:!!BisCompareHost.state().R,meal:BisCompareHost.state().meal})`)), { L: false, R: false, meal: null }, n + ' 復原：兩邊和食物都回到原本');
    // 7. One side only: nothing is cleared. 換裝建議 without a screenshot set → 配裝比較 keeps both its sides; 配裝比較 with
    // only a left side → 換裝建議 keeps its screenshot set and target.
    await setup(w, h, { noMine: true });
    await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY);
    const sig = `(()=>{const s=BisCompareHost.state(),M=BisCompareHost.model;return (s.L?M.pieceSig(s.ctx,s.L.pieces):'-')+'|'+(s.R?M.pieceSig(s.ctx,s.R.pieces):'-')})()`;
    await evaluate(`(()=>{const C=BisCompareHost,M=C.model,c=C.state().ctx,o=RNBisOwn.duties.${D}.jobs.${J}.tiers,hy=p=>c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${D}',j:'${J}',n:'x',g:'author',c:'',p}).pieces;
      C.put('L',hy(o[2].g),'左');C.put('R',hy(o[1].g),'右');return true})()`);
    const before7 = await evaluate(sig);
    await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, QREADY);
    await nav(TAB_C, CREADY, n + ' 沒截圖 → 逐格比較');
    assert.equal(await evaluate(sig), before7, n + ' 我該換什麼沒有截圖裝備：逐格比較兩邊不變');
    await setup(w, h);
    const mine7 = await evaluate(mineKey);
    await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY);
    await evaluate(`(()=>{const C=BisCompareHost,c=C.state().ctx,o=RNBisOwn.duties.${D}.jobs.${J}.tiers;C.put('L',c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${D}',j:'${J}',n:'x',g:'author',c:'',p:o[2].g}).pieces,'左');return true})()`);
    // The first look may have put a target on the right: clear it, so only the left side is there.
    await evaluate(`(()=>{const b=document.querySelector('[data-act=clear][data-sd=R]');if(b)b.click();return true})()`); await sleep(200);
    assert.equal(await evaluate('!!BisCompareHost.state().R'), false, n + ' 逐格比較只剩左邊');
    await nav(TAB_Q, QREADY, n + ' 只有左邊 → 我該換什麼');
    const q7 = JSON.parse(await evaluate(`JSON.stringify({mine:localStorage.getItem('rn.bisquick.mine.${J}'),i:BisQuick.state().target.i,from:!!document.querySelector('[data-bq="dropcmp"]')})`));
    assert.ok(q7.mine === mine7 && q7.i === '0:g' && !q7.from, n + ' 逐格比較只有左邊：我該換什麼的截圖裝備和目標不變：' + JSON.stringify({ i: q7.i, from: q7.from }));
    // 8. 配裝來源 → 在換裝建議用這套當目標 (with and without a screenshot set).
    for (const noMine of [false, true]) {
      await setup(w, h, { noMine });
      await go(w, h, false, `bis-sources.html?duty=${D}&job=${J}`, `!!document.querySelector('.set')&&!/讀取中/.test(document.getElementById('libResult').textContent)`);
      const ti = await evaluate(`RNBisOwn.duties.${D}.jobs.${J}.tiers.findIndex(t=>t.gcd==='2.45'&&t.b)`);
      assert.ok(ti >= 0, '2.45 有平衡');
      await evaluate(`(async()=>{document.querySelector('[data-tab="b"]').click();await new Promise(r=>setTimeout(r,200));document.querySelector('[data-pick="own:${ti}:b"]').click();await new Promise(r=>setTimeout(r,400));return 1})()`);
      const btn = await evaluate(`(()=>{const a=document.querySelector('.set a[data-quick]'),g=document.querySelector('.set a[data-go]');return JSON.stringify({t:a?.textContent||'',href:a?.getAttribute('href')||'',primary:a?.classList.contains('primary'),go:!!g,goPrimary:g?.classList.contains('primary')})})()`).then(JSON.parse);
      assert.ok(btn.t.includes('用這套看我該換什麼') && btn.go && btn.primary && !btn.goPrimary, n + ' BiS 推薦：多一顆到我該換什麼，逐格比較那顆還在：' + JSON.stringify(btn));
      if (!noMine) await shoot('sources-' + n);
      await nav('.set a[data-quick]', '!!window.BisQuick&&!document.getElementById("bisLoad")&&!document.querySelector("[data-bq-state=loading]")', n + ' BiS 推薦 → 我該換什麼');
      const t = await waitFor(`(()=>{const t=BisQuick.state().target;return !t.deciding&&JSON.stringify({name:t.name,auto:t.auto,url:location.search,st:document.querySelector('[data-bq-state]')?.dataset.bqState||'',say:document.getElementById('bqTarget').textContent})})()`, '目標').then(JSON.parse);
      assert.ok(t.name === 'GCD 2.45・平衡' && t.auto === false, n + ' 我該換什麼的目標是BiS 推薦選的那套：' + JSON.stringify(t));
      assert.ok(!/goal=/.test(t.url), n + ' 網址拿掉 goal');
      if (noMine) assert.equal(t.st, 'empty', n + ' 沒有截圖裝備：提示放截圖，目標留著');
      else assert.ok(await pq(), n + ' 有截圖裝備：直接看到結果');
    }
  }
  assert.deepEqual(pageErrors, [], '頁面沒有錯誤');
  console.log('bis-handoff-ui: ok (1366/375: 分頁和按鈕兩頁來回 % 相同、食物一起帶（原本的食物可改回、復原）、食物關掉、別的食物、非本站目標、換好了、存的截圖裝備不改寫；BiS 推薦到我該換什麼設目標，有截圖看結果、沒截圖留目標)');
  await cleanup();
} catch (e) { console.error('bis-handoff-ui: FAIL', e?.stack || e); await cleanup(); process.exitCode = 1; }
