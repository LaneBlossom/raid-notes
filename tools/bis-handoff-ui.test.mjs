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
  // SECT=9,11: only those of the sections 9–11 (to look at one quickly); the full run has all.
  const want = k => !process.env.SECT || process.env.SECT.split(',').includes(k);
  const VIEWS = process.env.QUICK_ONE ? [[1366, 900]] : process.env.PHONE_ONE ? [[375, 812]] : [[1366, 900], [375, 812]];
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
    await evaluate(`[...document.querySelectorAll('.undoB')].find(b=>b.checkVisibility()).click();true`);
    await sleep(300);
    assert.deepEqual(JSON.parse(await evaluate(`JSON.stringify({L:!!BisCompareHost.state().L,R:!!BisCompareHost.state().R,meal:BisCompareHost.state().meal})`)), { L: false, R: false, meal: null }, n + ' 復原：兩邊和食物都回到原本');
    // 7. One side only: nothing is cleared. 換裝建議 without a screenshot set → 配裝比較 keeps both its sides; 配裝比較 with
    // only a left side → 換裝建議 keeps its screenshot set and target.
    await setup(w, h, { noMine: true });
    await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY);
    const sig = `(()=>{const s=BisCompareHost.state(),M=BisCompareHost.model;return (s.L?M.pieceSig(s.ctx,s.L.pieces):'-')+'|'+(s.R?M.pieceSig(s.ctx,s.R.pieces):'-')})()`;
    await evaluate(`(()=>{const C=BisCompareHost,M=C.model,c=C.state().ctx,o=RNBisOwn.duties.${D}.jobs.${J}.tiers,hy=p=>c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${D}',j:'${J}',n:'x',g:'author',c:'',p}).pieces;
      C.put('L',hy(o[2].g),'左');C.put('R',hy(o[1].g),'右');return true})()`);
    // (a screenshot on the left is 我的裝備 now and is kept for 我該換什麼 too: this case is a left side that is not one)
    await evaluate(`(()=>{const k='rn.biscmp.sets.${D}.${J}',o=JSON.parse(localStorage.getItem(k));o.L.kind='manual';o.L.mine=0;o.L.name='左';localStorage.setItem(k,JSON.stringify(o));localStorage.removeItem('rn.bisquick.mine.${J}');return true})()`);
    await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().L');
    const before7 = await evaluate(sig);
    await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, QREADY);
    await nav(TAB_C, CREADY, n + ' 沒截圖 → 逐格比較');
    assert.equal(await evaluate(sig), before7, n + ' 我該換什麼沒有截圖裝備：逐格比較兩邊不變');
    await setup(w, h);
    await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY);
    await evaluate(`(()=>{const C=BisCompareHost,c=C.state().ctx,o=RNBisOwn.duties.${D}.jobs.${J}.tiers;C.put('L',c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${D}',j:'${J}',n:'x',g:'author',c:'',p:o[2].g}).pieces,'左');return true})()`);
    // (第 12 批 甲: a screenshot read on the left here is 我的裝備, kept for 我該換什麼 too: that is the save it reads)
    const mine7 = await evaluate(mineKey);
    // The first look may have put a target on the right: clear it, so only the left side is there.
    await evaluate(`(()=>{const b=document.querySelector('[data-act=clear][data-sd=R]');if(b)b.click();return true})()`); await sleep(200);
    assert.equal(await evaluate('!!BisCompareHost.state().R'), false, n + ' 逐格比較只剩左邊');
    await nav(TAB_Q, QREADY, n + ' 只有左邊 → 我該換什麼');
    const q7 = JSON.parse(await evaluate(`JSON.stringify({mine:localStorage.getItem('rn.bisquick.mine.${J}'),i:BisQuick.state().target.i,from:!!document.querySelector('[data-bq="dropcmp"]')})`));
    assert.ok(q7.mine === mine7 && q7.i === '0:g' && !q7.from, n + ' 逐格比較只有左邊：我該換什麼的截圖裝備和目標不變：' + JSON.stringify({ i: q7.i, from: q7.from }));
    // 9. The user's own set (fru 騎士, target the site's 2.50 畢業; 企劃 reproduced 96.50% with the default meal): the same %
    // on both pages; 每一格 (我的｜目標) closed by default, opened from the 我的裝備 row; the weapon without its materia says
    // 魔晶石沒讀到 (95.99%); 換好了 shows in the row and in 我的裝備's name.
    if (want('9')) {
      const NAMES = { 武器: '黑馬冠軍之劍', 盾牌: '典禮輕盾', 頭: '天選冠軍禦敵頭戴設備', 身體: '改良型王國傳奇禦敵胸甲', 手: '天選冠軍禦敵手套', 腿: '天選冠軍禦敵襯褲', 腳: '改良型王國傳奇禦敵鎖甲靴', 耳環: '天選冠軍禦敵耳墜', 項鍊: '改良型王國傳奇禦敵項環', 手鐲: '改良型王國傳奇禦敵手環', 左戒: '改良型王國傳奇禦敵指環', 右戒: '王國傳奇禦敵指環' };
      const put = async (noWeaponMelds) => {
        await go(w, h, false, 'bis-quick.html?duty=fru&job=PLD', '!!window.BisQuick&&!document.getElementById("bisLoad")&&BisQuick.rowsOf("fru","PLD").length>0');
        await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
        await go(w, h, false, 'bis-quick.html?duty=fru&job=PLD', '!!window.BisQuick&&!document.getElementById("bisLoad")&&BisQuick.rowsOf("fru","PLD").length>0');
        return evaluate(`(()=>{const M=BisQuick.M,c=M.ctx('fru','PLD',null),R=BisQuick.rowsOf('fru','PLD'),t=R.find(r=>r.gcdT==='2.50'&&r.v==='g'),N=${JSON.stringify(NAMES)},p={};
          for(const k of c.slots){const g=c.catalog.find(x=>x.n===N[k]&&(x.slot===k||k.endsWith('戒')&&/戒/.test(x.slot)));if(!g)return 'missing '+k;const T=t.pieces[k];p[k]={gear:g,melds:T.gear.id===g.id?T.melds.slice():T.melds.slice(0,2),choice:''}}
          ${noWeaponMelds ? "p['武器'].melds=[];" : ''}
          localStorage.setItem('rn.bisquick.mine.PLD',JSON.stringify(M.toBuild(c,p,'截圖裝備')));localStorage.setItem('rn.bisquick.goal.fru.PLD',JSON.stringify({i:t.i,gcd:'2.50'}));return 'ok'})()`);
      };
      assert.equal(await put(false), 'ok', n + ' 使用者那套：每一件都找得到');
      await go(w, h, false, 'bis-quick.html?duty=fru&job=PLD', QREADY);
      assert.equal(await pq(), '96.50', n + ' 使用者那套：我該換什麼 96.50%（和企劃用 M.metrics 算的一樣）');
      assert.match(await evaluate(`document.getElementById('bqMineName').textContent`), /^截圖裝備$/, n + ' 我的裝備寫是哪一套');
      await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 使用者那套 → 逐格比較');
      assert.equal(await pc(), '96.50', n + ' 使用者那套：逐格比較也是 96.50%');
      // The rows with all 12 different (第 12 批 N): desktop rows 56–76 px, no row has a second 找平替, the hint is said once
      // above; 「不同」 is not repeated 12 times (the head says 12 格還不同 in words); phone: no name cut.
      await shoot('compare-user-' + n);
      const rv = await evaluate(`(()=>{const R=[...document.querySelectorAll('.rows.cmp .r, .pane .r1, .rows .r1')].filter(r=>r.checkVisibility());
        return {n:R.length,h:R.map(r=>Math.round(r.getBoundingClientRect().height)),find:document.querySelectorAll('[data-find]').length,
          hint:[...document.querySelectorAll('.rhint')].filter(e=>{const r=e.getBoundingClientRect();return e.checkVisibility()&&r.left>=0&&r.right<=innerWidth}).length,alld:!!document.querySelector('.rows.cmp.alldiff,.list.alldiff'),
          tags:[...document.querySelectorAll('.rows.cmp .dtag,.list .dtag')].filter(t=>{const r=t.getBoundingClientRect();return t.checkVisibility()&&r.left>=0&&r.right<=innerWidth&&!t.classList.contains('eq')}).length,
          head:document.querySelector('.rsum')?.textContent||'',
          cut:[...document.querySelectorAll('.r .n, .r1 .n')].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)}})()`);
      assert.equal(rv.find, 0, n + ' 逐格比較：每列沒有第二個找平替');
      assert.equal(rv.hint, 1, n + ' 逐格比較：上面一行說點裝備可換裝、找平替');
      assert.ok(/12 格還不同/.test(rv.head), n + ' 逐格比較：12 格都不同，頁首用字說：' + rv.head);
      if (w > 800) {
        assert.ok(rv.n === 12 && rv.h.every(x => x >= 56 && x <= 76), n + ' 逐格比較：每列 56–76 px：' + JSON.stringify(rv.h));
      }
      assert.ok(rv.alld && rv.tags === 0, n + ' 逐格比較：12 格都不同時不再每列標「不同」：' + JSON.stringify(rv));
      assert.deepEqual(rv.cut, [], n + ' 逐格比較：長名稱沒被截掉');
      assert.equal(await put(true), 'ok', n + ' 使用者那套（武器沒有魔晶石）');
      await go(w, h, false, 'bis-quick.html?duty=fru&job=PLD', QREADY);
      assert.equal(await pq(), '95.99', n + ' 武器沒讀到魔晶石：95.99%');
      assert.equal(await evaluate(`document.getElementById('bqGear').hidden`), true, n + ' 每一格預設收起');
      await evaluate(`document.querySelector('[data-bq="gear"]').click();true`);
      const rows = await waitFor(`(()=>{const L=[...document.querySelectorAll('#bqGear li')];if(!L.length||L.some(l=>/計算中/.test(l.textContent)))return '';return JSON.stringify(L.map(l=>({k:l.querySelector('.bg-k').textContent,t:l.querySelector('.bg-s').textContent,diff:l.classList.contains('diff')})))})()`, '每一格').then(JSON.parse);
      assert.equal(rows.length, 12, n + ' 每一格：12 格');
      const R = k => rows.find(r => r.k === k);
      assert.ok(/魔晶石沒讀到/.test(R('武器').t) && /補魔晶石/.test(R('武器').t), n + ' 武器：魔晶石沒讀到，可以補：' + R('武器').t);
      assert.ok(R('身體').diff && /(今天|之後|幾乎一樣)/.test(R('身體').t), n + ' 身體和目標不同，寫清楚怎麼處理：' + R('身體').t);
      assert.ok(rows.every(r => !r.diff || /(今天|之後|幾乎一樣|已換上|魔晶石沒讀到)/.test(r.t)), n + ' 每個不同的格都說怎麼處理：' + JSON.stringify(rows.filter(r => r.diff)));
      await shoot('quick-gear-' + n);
      // 改良型綠咬鵑 (i730): since 7.1 its materials are sold for hunt and 24-man raid tokens too, so it says 要素材強化 and
      // the ways, not 要打零式拿素材 or this tier's M6S material.
      const qz = await evaluate(`[...document.querySelectorAll('#nearPlan li')].filter(l=>/改良型綠咬鵑/.test(l.textContent)).map(l=>l.textContent)`);
      assert.ok(qz.length && qz.every(t => /要素材強化/.test(t) && /狩獵、24 人團本/.test(t) && !/拿素材|M6S/.test(t)), n + ' 改良型綠咬鵑：要素材強化，列出換法：' + JSON.stringify(qz));
      // 換好了 on the first step: its row says 已換上, and 我的裝備 says ＋已換上 1 件.
      const k1 = await evaluate(`(()=>{const b=document.querySelector('#nearPlan [data-bq-mark]');if(!b)return '';b.click();return b.dataset.bqMark.split(':')[0]})()`);
      if (k1) {
        await waitFor(`/已換上 1 件/.test(document.getElementById('bqMineName').textContent)`, n + ' 我的裝備：截圖裝備＋已換上 1 件');
        await waitFor(`[...document.querySelectorAll('#bqGear li')].some(l=>l.querySelector('.bg-k').textContent===${JSON.stringify(k1)}&&/已換上/.test(l.textContent))`, n + ' 那一格寫已換上');
      }
      // 補魔晶石 without this visit's screenshot asks for it again (the panel lists the slots from the screenshot).
      await evaluate(`document.querySelector('#bqGear [data-bq-fix="武器"]').click();true`);
      await waitFor(`/再放一次同一張截圖/.test(document.getElementById('bqLive').textContent)`, n + ' 補魔晶石：請再放一次同一張截圖');
      await go(w, h, false, 'bis-sources.html?duty=fru&job=PLD', '!!document.querySelector("#libResult .lib-sec")');
      await shoot('sources-user-' + n);
    }
    // 10. 逐格比較 keeps a 本站建議 set whole: when the list has a newer set at that GCD and kind, the side says
    // 這是更新前的推薦配裝 and 換成新版 puts the new one in (one 上一步 step); a side changed here (已改 N 件) gets no line.
    if (want('10')) {
      await setup(w, h);
      await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R', n + ' 舊版推薦配裝：到逐格比較');
      const old = (edited) => evaluate(`(()=>{const k='rn.biscmp.sets.${D}.${J}',o=JSON.parse(localStorage.getItem(k)),H=BisCompareHost,c=H.state().ctx,M=H.model;
        const R=c.hydrateBuild(o.R.build).pieces,L=H.state().L.pieces,k1=c.slots.find(x=>!M.samePiece(R[x],L[x]));R[k1]=L[k1];
        o.R.build=M.toBuild(c,R,o.R.name);if(!${edited})o.R.base=o.R.build;else o.R.edited=1;localStorage.setItem(k,JSON.stringify(o));return k1})()`);
      const k1 = await old(false);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().R');
      const st = await waitFor(`document.querySelector('.stale')?.textContent||''`, '這是更新前的推薦配裝');
      assert.match(st, /這是更新前的推薦配裝/, n + ' 舊版推薦配裝：說這是更新前的');
      await evaluate(`document.querySelector('.stale [data-act="ownNew"]').click();true`);
      await waitFor(`!document.querySelector('.stale')`, '換成新版後提示消失');
      const back = await evaluate(`(()=>{const s=BisCompareHost.state();return s.R.pieces[${JSON.stringify(k1)}]?.gear?.id!==s.L.pieces[${JSON.stringify(k1)}]?.gear?.id})()`);
      assert.ok(back, n + ' 換成新版：' + k1 + ' 回到新版那件');
      await old(true);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().R');
      await sleep(800);
      assert.equal(await evaluate(`!!document.querySelector('.stale')`), false, n + ' 自己改過的那套：不提示換新版');
    }
    // 11. 上一步: one button, pinned (seen after scrolling to the bottom), says what it undoes; a mis-press on the last slot
    // and 上一步 gives both sides exactly as before; after a reload in the same tab, 上一步 again goes one more step back.
    if (want('11')) {
      await setup(w, h);
      await nav(TAB_C, CREADY + '&&!!BisCompareHost.state().R&&!!BisCompareHost.state().L', n + ' 上一步：到逐格比較');
      const SIG = `(()=>{const s=BisCompareHost.state(),f=p=>Object.entries(p||{}).map(([k,r])=>k+':'+(r?.gear?.id||'')+':'+(r?.melds||[]).join('/')).sort().join('|');return f(s.L.pieces)+'#'+f(s.R.pieces)})()`;
      // Slots that differ, not a ring (the two rings may be one unique ring twice, which the page refuses on purpose).
      // Desktop: the row's ←; phone: open the slot, then 「← 用右邊的」.
      const diffK = `(()=>{const s=BisCompareHost.state();return s.ctx.slots.filter(k=>!/戒$/.test(k)&&s.L.pieces[k]?.gear?.id!==s.R.pieces[k]?.gear?.id)})()`;
      const press = async k => { await evaluate(`(async()=>{const vis=()=>[...document.querySelectorAll('[data-copy="${k}"][data-to="L"]')].find(b=>b.checkVisibility());
        if(!vis()){document.querySelector('[data-sel="${k}"]')?.click();await new Promise(r=>setTimeout(r,250))}vis()?.click();return true})()`); await sleep(300); };
      const sig0 = await evaluate(SIG), ks = await evaluate(diffK);
      assert.ok(ks.length >= 2, n + ' 上一步：至少兩格可以套用：' + JSON.stringify(ks));
      await press(ks[0]);
      const sig1 = await evaluate(SIG);
      assert.notEqual(sig1, sig0, n + ' 上一步：第一格套用了');
      const last = ks[ks.length - 1];
      await press(last);
      assert.notEqual(await evaluate(SIG), sig1, n + ' 上一步：最後一格按錯了（' + last + '）');
      await evaluate(`document.querySelector('[data-act="close"]')?.click();true`);
      const ub = await evaluate(`(()=>{const b=[...document.querySelectorAll('.undoB')].find(x=>x.checkVisibility());return b&&{n:document.querySelectorAll('.undoB').length,dis:b.disabled,t:b.parentElement.querySelector('.undo1t').textContent,h:Math.round(b.getBoundingClientRect().height)}})()`);
      assert.ok(ub && !ub.dis && ub.t.includes(last) && ub.h >= 44, n + ' 上一步：一顆、44px、寫要復原哪一格（' + last + '）：' + JSON.stringify(ub));
      assert.equal(await evaluate(`[...document.querySelectorAll('button')].filter(b=>b.checkVisibility()&&/復原$/.test(b.textContent.trim())&&!b.closest('#nearPlan')).length`), 0, n + ' 上一步：沒有其他「復原」按鈕');
      await evaluate(`scrollTo(0,document.documentElement.scrollHeight);true`); await sleep(300);
      const pinned = await evaluate(`(()=>{const b=[...document.querySelectorAll('.undoB')].find(x=>x.checkVisibility());const r=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.undoB')===b})()`);
      assert.ok(pinned, n + ' 上一步：捲到最下面還看得到、按得到');
      await evaluate(`[...document.querySelectorAll('.undoB')].find(x=>x.checkVisibility()).click();true`); await sleep(300);
      assert.equal(await evaluate(SIG), sig1, n + ' 上一步：按錯的那格復原，兩邊和按錯前完全一樣');
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().R');
      assert.equal(await evaluate(SIG), sig1, n + ' 上一步：重新整理後兩邊不變');
      await evaluate(`[...document.querySelectorAll('.undoB')].find(x=>x.checkVisibility()).click();true`); await sleep(300);
      assert.equal(await evaluate(SIG), sig0, n + ' 上一步：重新整理後再按一次，回到最早的兩邊');
      await shoot('compare-undo-' + n);
    }
    // 12. 我的裝備 (第 12 批 甲) and the first look at 逐格比較 (乙). 使用者：第一次切到比較就有兩邊的裝備，不是只選了一種目標嗎；
    // 截圖辨識過的裝備要自己存起來，不然每次都要重傳。
    if (want('12')) {
      const clean = `Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`;
      const MK = `localStorage.getItem('rn.bisquick.mine.${J}')`;
      const LS = `(()=>{const s=BisCompareHost.state(),f=p=>Object.entries(p||{}).map(([k,r])=>k+':'+(r?.gear?.id||'')+':'+(r?.melds||[]).join('/')).sort().join('|');return JSON.stringify({L:s.L?{name:s.L.name,sig:f(s.L.pieces)}:null,R:s.R?{name:s.R.name,sig:f(s.R.pieces)}:null})})()`;
      const sigOf = `p=>Object.entries(p||{}).map(([k,r])=>k+':'+(r?.gear?.id||'')+':'+(r?.melds||[]).join('/')).sort().join('|')`;
      // a. A fresh browser picks a target on BiS 推薦: 逐格比較 has it on the right (你選的目標), the left empty, no % yet.
      await go(w, h, false, `bis-sources.html?duty=${D}&job=${J}`, '!!document.querySelector("#libResult .lib-sec")');
      await evaluate(clean);
      await go(w, h, false, `bis-sources.html?duty=${D}&job=${J}`, '!!document.querySelector("#libResult [data-go]")');
      await nav('#libResult [data-go]', CREADY + '&&!!BisCompareHost.state().R', n + ' 全新：BiS 推薦「拿來當目標比較」');
      const a = await evaluate(`(()=>{const s=BisCompareHost.state(),vis=e=>e&&e.checkVisibility();return {L:!!s.L,R:s.R?.name||'',who:[...document.querySelectorAll('.tgtwho')].filter(vis).map(e=>e.textContent)[0]||'',
        rows:!!document.querySelector('.rows.cmp')||[...document.querySelectorAll('.list')].some(l=>l.querySelector('.sb.diff')),diffs:/格還不同/.test(document.body.innerText),pct:[...document.querySelectorAll('.mbar.kb.L')].some(vis),
        lead:[...document.querySelectorAll('.leadsrcs .primary')].filter(vis).map(b=>b.firstChild.textContent)[0]||''}})()`);
      assert.ok(!a.L && a.R && /你選的目標/.test(a.who), n + ' 全新：右邊是你選的目標，左邊空著：' + JSON.stringify(a));
      assert.ok(!a.rows && !a.diffs && !a.pct, n + ' 全新：只有目標時不顯示 % 和幾格不同：' + JSON.stringify(a));
      assert.equal(a.lead, '放我的裝備截圖', n + ' 全新：左邊的主要動作是放我的裝備截圖');
      // On a phone the side in view is the left one (the next step), not the target just picked.
      await sleep(800);
      assert.ok(await evaluate(`(()=>{const b=[...document.querySelectorAll('.leadsrcs .primary')].find(e=>e.checkVisibility());if(!b)return false;const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1})()`), n + ' 全新：畫面上看得到放我的裝備截圖（手機停在左邊）');
      assert.equal(await evaluate(`[...document.querySelectorAll('[data-act=saveNew][data-sd=R]')].some(b=>b.classList.contains('primary'))`), false, n + ' 全新：右邊目標的存成一套不是主要按鈕（主要動作只有放我的裝備截圖）');
      await shoot('first-target-' + n);
      // Straight to 逐格比較 (no target picked): the one put there says so; the left still empty.
      await evaluate(clean);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().R');
      assert.ok(await evaluate(`!BisCompareHost.state().L&&[...document.querySelectorAll('.tgtwho')].some(e=>e.checkVisibility()&&/先幫你放的目標，可以換/.test(e.textContent))`), n + ' 直接進來：右邊寫先幫你放的目標，左邊空著');
      // a2. 我的配裝 has a set looked at last (the case the user's wife met): the first look still puts nothing on the left.
      await evaluate(`(()=>{const h=BisCompareHost,B=BisBuilds.create({core:h.core,model:h.model}),s=h.state(),r=B.add(h.model.toBuild(s.ctx,s.R.pieces,'我存的一套'),{force:true});
        B.setLast('${D}','${J}',r.id||r.entry?.id||B.list()[0].id);Object.keys(localStorage).filter(k=>k.startsWith('rn.biscmp.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();return true})()`);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().R');
      assert.ok(await evaluate(`!!BisBuilds.create({core:BisCompareHost.core,model:BisCompareHost.model}).last('${D}','${J}')`), n + ' 我的配裝有上次看的那套（前提）');
      assert.equal(await evaluate(`BisCompareHost.state().L?.name||''`), '', n + ' 我的配裝有一套：第一次來左邊仍然空著，不會出現兩套');
            // b. A screenshot read on 我該換什麼 (the panel's put) is kept, with its day; another duty, 逐格比較, a reload: still there.
      await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, '!!window.BisQuick&&!document.getElementById("bisLoad")&&BisQuick.rowsOf("' + D + '","' + J + '").length>2');
      const shotSig = await evaluate(`(()=>{const R=BisQuick.rowsOf('${D}','${J}'),p=R.find(r=>r.gcdT==='2.46'&&r.v==='g').pieces;BisCompareHost.put('L',p);return (${sigOf})(p)})()`);
      const saved = await evaluate(`JSON.parse(${MK})`);
      assert.ok(saved && Number.isFinite(saved.at), n + ' 我該換什麼讀截圖：自動存起來，記下日期');
      const day = (d => (d.getMonth() + 1) + '月' + d.getDate() + '日的截圖')(new Date(saved.at));
      await waitFor(`/已自動存在這台裝置・${day}/.test(document.querySelector('.bq-mine')?.textContent||'')`, n + ' 我該換什麼：寫已自動存在這台裝置・' + day);
      assert.ok(await evaluate(`!!document.querySelector('[data-bq="dropmine"]')&&!!document.querySelector('[data-bq="pick"]')`), n + ' 我該換什麼：有換一張截圖和刪除');
      await go(w, h, false, `bis-quick.html?duty=tea&job=${J}`, QREADY);
      assert.equal(await evaluate(`(${sigOf})(BisQuick.state().mine)`), shotSig, n + ' 換副本：截圖裝備還在');
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().L');
      const c1 = JSON.parse(await evaluate(LS));
      assert.ok(c1.L.name === '我的裝備' && c1.L.sig === shotSig, n + ' 逐格比較：左邊是我的裝備（同一份截圖）：' + c1.L.name);
      assert.match(await evaluate(`[...document.querySelectorAll('.src')].filter(e=>e.checkVisibility()).map(e=>e.textContent).join(' ')`), new RegExp(day + '・已自動存在這台裝置'), n + ' 逐格比較：寫是哪天的截圖');
      await shoot('mine-saved-' + n);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().L');
      assert.equal(JSON.parse(await evaluate(LS)).L.sig, shotSig, n + ' 重新整理：還在');
      await evaluate(`sessionStorage.clear();true`);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().L');
      assert.equal(JSON.parse(await evaluate(LS)).L.sig, shotSig, n + ' 重開：還在');
      // Another job does not use this one's.
      await go(w, h, false, `bis-compare.html?duty=${D}&job=WAR`, CREADY + '&&!!BisCompareHost.state().R');
      assert.equal(await evaluate(`BisCompareHost.state().L?.name||''`), '', n + ' 換職業：不拿別的職業的截圖裝備');
      // c. Trying a piece on 逐格比較 does not touch the save; fixing a slot read wrong (the panel's setPieces) does.
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().L&&!!BisCompareHost.state().R');
      const before = await evaluate(MK);
      const tryK = await evaluate(`(()=>{const s=BisCompareHost.state();const k=s.ctx.slots.find(k=>!/戒$/.test(k)&&s.L.pieces[k]?.gear?.id!==s.R.pieces[k]?.gear?.id);
        const b=[...document.querySelectorAll('[data-copy="'+k+'"][data-to="L"]')].find(x=>x.checkVisibility());if(b)b.click();else{document.querySelector('[data-sel="'+k+'"]').click()}return k})()`);
      await sleep(400);
      await evaluate(`(()=>{const b=[...document.querySelectorAll('[data-copy="${tryK}"][data-to="L"]')].find(x=>x.checkVisibility());b&&b.click();return true})()`); await sleep(300);
      assert.notEqual(JSON.parse(await evaluate(LS)).L.sig, shotSig, n + ' 試換：左邊換了一件');
      assert.equal(await evaluate(MK), before, n + ' 試換：存的截圖裝備沒變');
      const fixed = await evaluate(`(()=>{const s=BisCompareHost.state(),k='頭',g=s.ctx.catalog.find(x=>x.slot===k&&x.id!==s.L.pieces[k]?.gear?.id&&x.il>=600);BisCompareHost.setPieces('L',{[k]:{gear:g,melds:[],choice:''}},'改頭');return g.id})()`);
      const afterFix = await evaluate(`JSON.parse(${MK})`);
      assert.ok(afterFix.p.some(r => r[1] === fixed) && afterFix.at === saved.at, n + ' 修正辨識錯的那格：只改那格，日期不變');
      // d. A new screenshot replaces the save; 上一步 brings the old one back.
      const beforeNew = await evaluate(MK);
      await evaluate(`(()=>{const p=BisCompareHost.state().R.pieces;BisCompareHost.put('L',p);return true})()`); await sleep(300);
      assert.notEqual(await evaluate(MK), beforeNew, n + ' 新截圖：取代存的');
      await evaluate(`[...document.querySelectorAll('.undoB')].find(b=>b.checkVisibility()).click();true`); await sleep(300);
      assert.equal(await evaluate(MK), beforeNew, n + ' 新截圖後按上一步：存的拿回來');
      // e. An old save (no day): 上次的截圖 on both pages.
      await evaluate(`(()=>{const o=JSON.parse(${MK});delete o.at;localStorage.setItem('rn.bisquick.mine.${J}',JSON.stringify(o));return true})()`);
      await go(w, h, false, `bis-quick.html?duty=${D}&job=${J}`, QREADY);
      await waitFor(`/已自動存在這台裝置・上次的截圖/.test(document.querySelector('.bq-mine')?.textContent||'')`, n + ' 舊存檔：我該換什麼寫上次的截圖');
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().L');
      assert.match(await evaluate(`[...document.querySelectorAll('.src')].filter(e=>e.checkVisibility()).map(e=>e.textContent).join(' ')`), /上次的截圖/, n + ' 舊存檔：逐格比較寫上次的截圖');
      // f. A left side from last time that is not the screenshot: kept aside, 上次留下的：… 繼續用 puts it back exactly.
      await evaluate(`(()=>{const k='rn.biscmp.sets.${D}.${J}',o=JSON.parse(localStorage.getItem(k));o.L=JSON.parse(JSON.stringify(o.R));o.L.name='我上次比的那套';o.L.auto=0;localStorage.setItem(k,JSON.stringify(o));sessionStorage.clear();return true})()`);
      const oldL = await evaluate(`(()=>{const o=JSON.parse(localStorage.getItem('rn.biscmp.sets.${D}.${J}'));return JSON.stringify(o.L.build.p)})()`);
      await go(w, h, false, `bis-compare.html?duty=${D}&job=${J}`, CREADY + '&&!!BisCompareHost.state().R');
      const pk = await evaluate(`(()=>{const s=BisCompareHost.state();return {L:s.L?.name||'',line:[...document.querySelectorAll('.parked')].filter(e=>e.checkVisibility()).map(e=>e.textContent)[0]||''}})()`);
      assert.ok(pk.L === '我的裝備' && /上次留下的：我上次比的那套/.test(pk.line), n + ' 舊左邊：先放我的裝備，寫上次留下的：' + JSON.stringify(pk));
      await evaluate(`[...document.querySelectorAll('.parked [data-act="unpark"]')].find(b=>b.checkVisibility()).click();true`); await sleep(300);
      const back = await evaluate(`(()=>{const s=BisCompareHost.state();return JSON.stringify(BisCompareHost.model.toBuild(s.ctx,s.L.pieces,'x').p)+'|'+s.L.name})()`);
      assert.equal(back, oldL + '|我上次比的那套', n + ' 繼續用：和上次留下的完全一樣');
    }
    // 13. A left side kept aside on a new visit (第 12 批 parkOld) is never lost (arch launch12 演練): the team page keeps its
    // left side as in 第 11 批; an empty left side is not kept and covers nothing; every set kept aside stays until 繼續用 or
    // 不用了, however many; a failed write leaves the left side as it is; a reload shows the same as before it.
    if (want('13')) {
      const clean = `Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`;
      const P = `(s=>s?JSON.stringify(BisCompareHost.model.toBuild(BisCompareHost.state().ctx,s.pieces,'x').p):'')`;
      const LP = `${P}(BisCompareHost.state().L)`;
      const parkedPs = (d, j) => `(()=>{const x=JSON.parse(localStorage.getItem('rn.biscmp.parked.${d}.${j}')||'null');return JSON.stringify((Array.isArray(x)?x:x?[x]:[]).map(e=>JSON.stringify(e.build.p)))})()`;
      const line = `[...document.querySelectorAll('.parked')].filter(e=>e.checkVisibility()).map(e=>e.textContent)[0]||''`;
      const newTab = async (url, ready) => { await evaluate(`sessionStorage.clear();true`); await go(w, h, false, url, ready); };
      // A set of this duty + job (tier i, g) as a stored left side not from a screenshot.
      const sideOf = (d, j, i, name) => `(()=>{const h=BisCompareHost,c=h.core.context({duty:'${d}',job:'${j}',reference:{kind:'preset',index:0}}),o=RNBisOwn.duties['${d}'].jobs['${j}'].tiers,
        b=c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${d}',j:'${j}',n:'${name}',g:'author',c:'',p:o[${i}].g});return {name:'${name}',kind:'manual',src:'手動選裝',edited:1,build:h.model.toBuild(c,b.pieces,'${name}')}})()`;
      const setL = (d, j, i, name) => `(()=>{const k='rn.biscmp.sets.${d}.${j}',o=JSON.parse(localStorage.getItem(k)||'{}');o.L=${sideOf(d, j, i, name)};localStorage.setItem(k,JSON.stringify(o));return JSON.stringify(o.L.build.p)})()`;
      const CU = `bis-compare.html?duty=${D}&job=${J}`, CR = CREADY + '&&!!BisCompareHost.state().R';
      await go(w, h, false, CU, CREADY);
      await evaluate(clean);
      // a. 固定團「編輯我的實穿」three times in new tabs: the left side is the set put there each time (第 11 批).
      await evaluate(`RNBisOwn.load('cruiser')`);
      const rows = await evaluate(`(()=>{const h=BisCompareHost,c=h.core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:0}});return h.model.toBuild(c,c.referenceGearDraft({allowExample:false}).pieces,'x').p})()`);
      const TU = `bis-compare.html?` + new URLSearchParams({ duty: 'cruiser', job: 'WAR', teamGear: 't13', teamGoal: JSON.stringify(rows) });
      const TR = CREADY + '&&!!document.querySelector("#teamBar [data-act=teamSave]")';
      await newTab(TU, TR);
      const teamP = await evaluate(`(()=>{const h=BisCompareHost,ps=[1,2,3,0].map(i=>h.core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})).filter(Boolean),p=ps[0].pieces;
        const rows={};for(const [k,r] of Object.entries(p))if(r?.gear)rows[k]=r;h.setPieces('L',rows,'我的實穿');return ${LP}})()`);
      assert.ok(JSON.parse(teamP).length > 5, n + ' 固定團：左邊放好一套（前提）');
      for (const t of [2, 3]) {
        await newTab(TU, TR);
        assert.equal(await evaluate(LP), teamP, n + ' 固定團第 ' + t + ' 次開新分頁：左邊還是那套（裝備和魔晶石完全相同）');
      }
      // b. Two left sides kept aside one after another: both come back, exactly.
      await evaluate(clean);
      await go(w, h, false, CU, CR);
      const X = await evaluate(setL(D, J, 2, '上次比的A'));
      await newTab(CU, CR);
      assert.match(await evaluate(line), /上次留下的：上次比的A/, n + ' 留下第一套：寫上次留下的');
      // c. A reload right after shows the same (the left side kept aside does not come back on its own).
      const afterPark = await evaluate(LP);
      await go(w, h, false, CU, CR);
      assert.equal(await evaluate(LP), afterPark, n + ' 收起來後重新整理：左邊一樣');
      assert.match(await evaluate(line), /上次留下的：上次比的A/, n + ' 收起來後重新整理：那一行還在');
      // Not 繼續用: another set on the left, then a new tab.
      const Y = await evaluate(setL(D, J, 1, '後來放的B'));
      await newTab(CU, CR);
      assert.deepEqual(JSON.parse(await evaluate(parkedPs(D, J))).sort(), [X, Y].sort(), n + ' 連續留下兩套：兩套都還在');
      assert.match(await evaluate(line), /上次留下的：後來放的B/, n + ' 連續留下兩套：先列最近的那套');
      await evaluate(`[...document.querySelectorAll('.parked [data-act="unpark"]')].find(b=>b.checkVisibility()).click();true`); await sleep(300);
      assert.equal(await evaluate(LP), Y, n + ' 繼續用最近那套：完全相同');
      await evaluate(`[...document.querySelectorAll('[data-act=clear][data-sd=L]')].find(b=>b.checkVisibility()).click();true`); await sleep(300);
      assert.match(await evaluate(line), /上次留下的：上次比的A/, n + ' 清空左邊後：前一套還在');
      await evaluate(`[...document.querySelectorAll('.parked [data-act="unpark"]')].find(b=>b.checkVisibility()).click();true`); await sleep(300);
      assert.equal(await evaluate(LP), X, n + ' 繼續用前一套：完全相同');
      // d. An empty left side: not kept aside, covers nothing.
      await evaluate(`(()=>{const k='rn.biscmp.sets.${D}.${J}',o=JSON.parse(localStorage.getItem(k));o.L={name:'我現在穿的',kind:'manual',src:'手動選裝',edited:0,build:{v:1,d:'${D}',j:'${J}',n:'我現在穿的',g:'author',r:'',c:'',p:[]}};localStorage.setItem(k,JSON.stringify(o));
        const Y=${sideOf(D, J, 1, '後來放的B')};localStorage.setItem('rn.biscmp.parked.${D}.${J}',JSON.stringify([Y]));return true})()`);
      await newTab(CU, CR);
      assert.deepEqual(JSON.parse(await evaluate(parkedPs(D, J))), [Y], n + ' 空的左邊：不收、也沒蓋掉留下的那套');
      // e. Writing fails (localStorage full): the left side stays as it is, nothing kept aside half-way.
      await evaluate(`localStorage.removeItem('rn.biscmp.parked.${D}.${J}');true`);
      const Z = await evaluate(setL(D, J, 2, '寫不進去的C'));
      const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(this===window.localStorage&&/^rn\\.biscmp\\./.test(k))throw new DOMException('full','QuotaExceededError');return s.call(this,k,v)}})()` });
      await newTab(CU, CR);
      const eL = await evaluate(LP);
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      assert.equal(eL, Z, n + ' 寫入失敗：左邊不清掉');
      await go(w, h, false, CU, CR);
      assert.ok(await evaluate(LP) === Z || JSON.parse(await evaluate(parkedPs(D, J))).includes(Z), n + ' 寫入失敗後再開：那套還在（左邊或留下的）');
      // f. A share link to the right side: the left side it had is still there or kept aside.
      await evaluate(clean);
      await go(w, h, false, CU, CR);
      const S1 = await evaluate(setL(D, J, 2, '分享前的左邊'));
      const link = await evaluate(`(()=>{const h=BisCompareHost,s=h.state();return h.model.compareLink(h.model.toBuild(s.ctx,s.R.pieces,'朋友的'),'R',location.href).replace(/^.*\\//,'')})()`);
      await newTab(link, CR);
      assert.ok(await evaluate(LP) === S1 || JSON.parse(await evaluate(parkedPs(D, J))).includes(S1), n + ' 分享連結：原本的左邊還在（左邊或留下的）');
    }
    // 14. More ways a left side not saved could be lost (arch launch12 重新演練): 我該換什麼 bringing its screenshot set back in
    // the same tab; 繼續用 then 上一步; the team page after 逐格比較 was opened the ordinary way.
    if (want('14')) {
      const clean = `Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`;
      const P = `(s=>s?JSON.stringify(BisCompareHost.model.toBuild(BisCompareHost.state().ctx,s.pieces,'x').p):'')`;
      const LP = `${P}(BisCompareHost.state().L)`;
      const parkedPs = (d, j) => `(()=>{const x=JSON.parse(localStorage.getItem('rn.biscmp.parked.${d}.${j}')||'null');return JSON.stringify((Array.isArray(x)?x:x?[x]:[]).map(e=>JSON.stringify(e.build.p)))})()`;
      const line = `[...document.querySelectorAll('.parked')].filter(e=>e.checkVisibility()).map(e=>e.textContent)[0]||''`;
      const newTab = async (url, ready) => { await evaluate(`sessionStorage.clear();true`); await go(w, h, false, url, ready); };
      const click = async sel => { assert.ok(await evaluate(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.checkVisibility());if(!b)return false;b.click();return true})()`), n + '：找得到 ' + sel); await sleep(400); };
      const sideOf = (d, j, i, name) => `(()=>{const h=BisCompareHost,c=h.core.context({duty:'${d}',job:'${j}',reference:{kind:'preset',index:0}}),o=RNBisOwn.duties['${d}'].jobs['${j}'].tiers,
        b=c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${d}',j:'${j}',n:'${name}',g:'author',c:'',p:o[${i}].g});return {name:'${name}',kind:'manual',src:'手動選裝',edited:1,build:h.model.toBuild(c,b.pieces,'${name}')}})()`;
      const setL = (d, j, i, name) => `(()=>{const k='rn.biscmp.sets.${d}.${j}',o=JSON.parse(localStorage.getItem(k)||'{}');o.L=${sideOf(d, j, i, name)};localStorage.setItem(k,JSON.stringify(o));return JSON.stringify(o.L.build.p)})()`;
      const CU = `bis-compare.html?duty=${D}&job=${J}`, CR = CREADY + '&&!!BisCompareHost.state().R';
      const inList = async (d, j, p) => JSON.parse(await evaluate(parkedPs(d, j))).includes(p);
      // a. Same tab: a left side not saved, then 我該換什麼 (tab) → 改用我的截圖裝備 → 逐格比較 (tab): it is kept aside.
      await go(w, h, false, CU, CREADY);
      await evaluate(clean);
      await go(w, h, false, CU, CR);
      await evaluate(`(()=>{const h=BisCompareHost,s=h.state(),M=h.model,c=s.ctx,o=RNBisOwn.duties['${D}'].jobs['${J}'].tiers,b=c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'${D}',j:'${J}',n:'x',g:'author',c:'',p:o[2].g});
        localStorage.setItem('rn.bisquick.mine.${J}',JSON.stringify({...M.toBuild(c,b.pieces,'截圖裝備'),at:Date.now()}));return true})()`);
      const X = await evaluate(setL(D, J, 1, '沒存的A'));
      await go(w, h, false, CU, CR);   // same tab (already seen): the left side is that set
      assert.equal(await evaluate(LP), X, n + ' 同分頁：左邊是沒存的那套（前提）');
      await nav(TAB_Q, QREADY, n + ' 逐格比較 → 我該換什麼');
      await click('[data-bq="dropcmp"]');
      await pq();   // its plan is worked out (what it hands over)
      await nav(TAB_C, CR, n + ' 我該換什麼 → 逐格比較');
      assert.notEqual(await evaluate(LP), X, n + ' 帶回截圖裝備：左邊換了（前提）');
      assert.ok(await inList(D, J, X), n + ' 同分頁從我該換什麼帶回：原本的左邊進了留下的清單');
      await newTab(CU, CR);
      assert.ok(await evaluate(LP) === X || await inList(D, J, X), n + ' 再開新分頁：那套還在');
      // b. 繼續用 then 上一步: the set goes back on the list (and the line shows).
      await evaluate(clean);
      await go(w, h, false, CU, CR);
      await evaluate(`localStorage.setItem('rn.biscmp.parked.${D}.${J}',JSON.stringify([${sideOf(D, J, 2, '留下的B')}]));true`);
      const Y = await evaluate(`JSON.stringify(JSON.parse(localStorage.getItem('rn.biscmp.parked.${D}.${J}'))[0].build.p)`);
      await newTab(CU, CR);
      await click('.parked [data-act="unpark"]');
      assert.equal(await evaluate(LP), Y, n + ' 繼續用：左邊是那套');
      await click('.undoB');
      assert.ok(await inList(D, J, Y), n + ' 繼續用後按上一步：那套回到留下的清單');
      assert.match(await evaluate(line), /上次留下的：留下的B/, n + ' 繼續用後按上一步：那一行回來');
      await newTab(CU, CR);
      assert.ok(await evaluate(LP) === Y || await inList(D, J, Y), n + ' 上一步後再開新分頁：那套還在');
      // c. Team page: 編輯我的實穿 with a set, then 逐格比較 the ordinary way (kept aside), then the team page again.
      await evaluate(clean);
      await go(w, h, false, CU, CREADY);
      await evaluate(`RNBisOwn.load('cruiser')`);
      const rows = await evaluate(`(()=>{const h=BisCompareHost,c=h.core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:0}});return h.model.toBuild(c,c.referenceGearDraft({allowExample:false}).pieces,'x').p})()`);
      const TU = `bis-compare.html?` + new URLSearchParams({ duty: 'cruiser', job: 'WAR', teamGear: 't14', teamGoal: JSON.stringify(rows) });
      const TR = CREADY + '&&!!document.querySelector("#teamBar [data-act=teamSave]")';
      await newTab(TU, TR);
      const teamP = await evaluate(`(()=>{const h=BisCompareHost,ps=[1,2,3,0].map(i=>h.core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})).filter(Boolean),p=ps[0].pieces;
        const rows={};for(const [k,r] of Object.entries(p))if(r?.gear)rows[k]=r;h.setPieces('L',rows,'我的實穿');return ${LP}})()`);
      await newTab('bis-compare.html?duty=cruiser&job=WAR', CREADY + '&&!!BisCompareHost.state().R');
      assert.ok(await inList('cruiser', 'WAR', teamP), n + ' 一般方式開：固定團那套收進留下的（前提）');
      await newTab(TU, TR);
      assert.equal(await evaluate(LP), teamP, n + ' 再從固定團開：左邊是原本那套（第 11 批）');
    }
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
