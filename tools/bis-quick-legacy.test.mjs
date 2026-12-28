// 換裝建議: a target and 已換上 marks saved by the 第 10 批 page (7365092: the tier's place in the list, 'ti:v'), read
// by this one after the site's own sets change.
// - The 第 10 批 page itself (its files from git, 7365092) picks GCD 2.41 畢業 for 絕亞 白魔 and marks one step 換好了.
// - This page then opens with (a) the same tier list: the target and the mark are used as they were; (b) one tier gone,
//   (c) the tiers in another order: the target is left to the page with one line, 推薦配裝更新了，請重新選目標。, and the
//   mark is not applied (never put on another tier). Nothing saved is changed or deleted.
// - Picking again (the new form, the tier by GCD) ends the line; a mark goes with its own tier: switching to another
//   tier shows none, switching back shows it again, and a later tier list change keeps both.
// - LEGACY_TIERS in bis-quick.js is 7365092's tier lists.
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OLD = '7365092';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const gitBuf = p => execFileSync('git', ['show', OLD + ':' + p], { cwd: ROOT, maxBuffer: 1 << 26 });
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

// LEGACY_TIERS is the 第 10 批 lists: each job's GCDs in order, fingerprinted as the page does.
{
  const src = readFileSync(join(ROOT, 'bis-quick.js'), 'utf8');
  const table = JSON.parse(/const LEGACY_TIERS=(\{.*?\});/.exec(src)[1]);
  const pr = ts => { let h = 0x811c9dc5; for (const ch of ts.map(t => t.gcd).join(',')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
  const has = JSON.parse('{' + /\bhas:\{([^{}]*)\}/.exec(gitBuf('bis-own.js').toString('utf8'))[1] + '}');
  const want = {};
  for (const [d, f] of Object.entries(has)) want[d] = Object.fromEntries(Object.entries(JSON.parse(gitBuf('bis-own/' + f)).jobs).map(([j, v]) => [j, pr(v.tiers)]));
  assert.deepEqual(table, want, 'LEGACY_TIERS is 7365092\'s tier lists');
}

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
const progRun = spawnSync(PY, [join(ROOT, 'cruiser_prog.py')], { encoding: 'utf8' });
if (progRun.status !== 0) throw new Error('cruiser_prog.py 失敗：' + progRun.stderr);
const dataFile = Buffer.from(JSON.stringify({ v: 1, jobs: jobsTable, blocks: { ...Object.fromEntries(BIS_DATA.map((id, i) => [id, i ? blocks[i] : catalog])), rnCruiserProg: JSON.parse(progRun.stdout) } }));
const ROWS = JSON.parse(spawnSync(PY, ['-c', 'import json,gnav;print(json.dumps({p:gnav.bis_pages(p) for p in ["bis-quick.html","bis-compare.html","bis-sources.html"]}))'], { cwd: ROOT, encoding: 'utf8' }).stdout);
// The page files that differ from 7365092 (this commit's and any since): served from 7365092 while `old` is on.
const changed = new Set(git('diff', '--name-only', OLD, '--', '*.js', '*.html', '*.css').split('\n').filter(p => p && !p.includes('/')));
let old = false, teaList = 'same';
// 絕亞 白魔's tier list as served: same; drop (the first tier gone); move (the last one put first).
const TEA = { same: ts => ts, drop: ts => ts.slice(1), move: ts => [ts[ts.length - 1], ...ts.slice(0, -1)] };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    // The 第 10 批 page asks for its own 本站建議 files (7365092's names, gone from the tree once the sets are repacked).
    const oldOwn = old && /^\/bis-own\/[a-z0-9]+\.[0-9a-f]+\.json$/.test(p) && !existsSync(file);
    if (!oldOwn && (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile())) { res.writeHead(404); res.end(); return; }
    let body = oldOwn || old && changed.has(p.slice(1)) ? gitBuf(p.slice(1)) : readFileSync(file);
    if (/^\/bis-own\/tea\./.test(p)) { const x = JSON.parse(body); x.jobs.WHM.tiers = TEA[teaList](x.jobs.WHM.tiers); body = Buffer.from(JSON.stringify(x)); }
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
if (!chromePath) { console.error('bis-quick-legacy: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bisq-old-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1366,900', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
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

try {
  let devPort = null;
  for (let i = 0; i < 150 && !devPort; i++) { await sleep(100); try { devPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {} }
  if (!devPort) throw new Error('瀏覽器沒有啟動');
  const target = (await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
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
    const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:';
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
  const W = ms => new Promise(r => setTimeout(r, ms));
  const READY = '!!window.BisQuick&&!document.getElementById("bisLoad")&&!document.querySelector("[data-bq-state=loading]")&&!!RNBisOwn.duties.tea';
  const open = async (w, job = 'WHM') => {
    await send('Emulation.setDeviceMetricsOverride', { width: w || 1366, height: w && w < 768 ? 812 : 900, deviceScaleFactor: 1, mobile: !!w && w < 768 });
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/bis-quick.html?duty=tea&job=${job}` }); await Promise.race([loaded, sleep(30000)]);
    let ok = false;
    for (let i = 0; i < 300 && !ok; i++) { await W(100); try { ok = await evaluate(READY); } catch {} }
    assert.ok(ok, (old ? '7365092 ' : '') + 'bis-quick.html 沒有載入');
  };
  // The plan for today worked out (the 已換上 list is part of it).
  const PLAN = `for(let i=0;i<600&&(!BisQuick.state().near?.res?.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);await W(200);`;
  const read = () => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));${PLAN}const q=BisQuick.state(),c=document.getElementById('nearPlan');
    return {back:document.querySelector('#nearPlan .nb-back')?.textContent||'',gcd:q.target.gcdT,v:q.target.v,auto:q.target.auto,stale:document.querySelector('#bqTarget .bq-stale')?.textContent||'',tgt:document.getElementById('bqTarget').textContent,
      did:[...c.querySelectorAll('.nb-did li .nb-k')].map(e=>e.textContent),todo:[...c.querySelectorAll('.nb-todo > ul > li .nb-k')].map(e=>e.textContent)}})()`);
  // Pick the set at GCD g, kind v, from the list (as a person does: 換目標, then its card).
  const pick = (g, v) => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));${PLAN}for(let i=0;i<100&&!document.querySelector('[data-bq=goal]');i++)await W(100);const b=document.querySelector('[data-bq=goal]');if(b&&b.getAttribute('aria-expanded')!=='true'){b.click();await W(150)}
    const r=BisQuick.rowsOf('tea','WHM').find(r=>String(r.gcdT)===${JSON.stringify(g)}&&r.v===${JSON.stringify(v)});document.querySelector('[data-bq-goal="'+r.i+'"]').click();await W(300);return r.i})()`);
  const markFirst = () => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));${PLAN}const mk=document.querySelector('#nearPlan .nb-todo > ul > li .nb-mk');const k=mk.closest('li').querySelector('.nb-k').textContent;mk.click();await W(300);return k})()`);
  const saved = () => evaluate(`JSON.stringify(['rn.bisquick.goal.tea.WHM','rn.bisquick.done.WHM'].map(k=>localStorage.getItem(k)))`);
  const STALE = '推薦配裝更新了，請重新選目標。';
  const GOAL = '2.41', MINE = '2.30';

  // The 第 10 批 page: 我的裝備 is GCD 2.30's 開荒; target GCD 2.41's 畢業; one step marked 換好了.
  const save10 = async () => {
    old = true; teaList = 'same';
    await open();
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();1`);
    await open();
    await evaluate(`(async()=>{const r=BisQuick.rowsOf('tea','WHM').find(r=>String(r.gcdT)===${JSON.stringify(MINE)}&&r.v==='p');BisCompareHost.put('L',BisQuick.M.clonePieces(r.pieces),'截圖裝備');await new Promise(r=>setTimeout(r,300));return 1})()`);
    const i = await pick(GOAL, 'g');
    const k = await markFirst();
    const s = await read();
    const st = JSON.parse(await saved());
    assert.ok(/^\d+:g$/.test(JSON.parse(st[0])) && JSON.parse(st[0]) === i, '第 10 批的頁面把目標存成檔位序號：' + st[0]);
    assert.ok(Object.keys(JSON.parse(st[1])).some(x => x.includes('|' + i + '|')), '第 10 批的頁面把已換上記在檔位序號下：' + st[1]);
    assert.ok(s.gcd === GOAL && s.did.includes(k), '第 10 批：目標 ' + GOAL + '，' + k + ' 已換上：' + JSON.stringify(s));
    old = false;
    return { k, st: await saved() };
  };

  // (a) Same tier list: used as it was.
  let { k, st } = await save10();
  teaList = 'same'; await open();
  let s = await read();
  assert.ok(s.gcd === GOAL && s.v === 'g' && s.auto === false && !s.stale, '(a) 檔位清單相同：目標照舊（GCD ' + GOAL + ' 畢業）：' + JSON.stringify(s));
  // 第 13 批: an old mark names the slot and gear only, not the materia: back to do, with one line above the list.
  assert.ok(!s.did.includes(k) && s.todo.includes(k), '(a) 檔位清單相同：舊的已換上沒記魔晶石，回到待辦（' + k + '）：' + JSON.stringify(s));
  assert.equal(s.back, '推薦配裝更新過，之前按的「換好了」請再確認一次。', '(a) 清單上方說一句：' + JSON.stringify(s));
  assert.equal(await saved(), st, '(a) 存的內容沒有被改寫');
  // 換好了 again here: marked, the line goes; 取消 and a reload: stays off, the old record is not read back over it.
  await markFirst();
  s = await read();
  assert.ok(s.did.length === 1 && !s.back, '(a) 重新按過：已換上，提示不見：' + JSON.stringify(s));
  await evaluate(`(async()=>{document.querySelector('#nearPlan .nb-did .nb-mk').click();await new Promise(r=>setTimeout(r,300));return 1})()`);
  await open();
  s = await read();
  assert.ok(!s.did.includes(k) && s.todo.includes(k) && !s.back, '(a) 取消後重開，舊的已換上不會再跑回來，也不再提示：' + JSON.stringify(s));
  assert.equal(await saved(), st, '(a) 第 10 批的存檔仍沒被改寫（退回時讀得到）');

  // (b) One tier gone, (c) another order: the page picks, says so in one line; the mark is not put on any tier.
  for (const [label, list] of [['(b) 少一檔', 'drop'], ['(c) 順序不同', 'move']]) {
    ({ k, st } = await save10());
    teaList = list; await open(list === 'drop' && process.env.SHOT ? 375 : 0);
    s = await read();
    assert.ok(s.auto === true && s.stale === STALE, label + '：目標交給頁面挑，並說「' + STALE + '」：' + JSON.stringify(s));
    assert.ok(!/你選的/.test(s.tgt), label + '：不把別檔當成「你選的」：' + s.tgt);
    assert.deepEqual(s.did, [], label + '：舊的已換上不套用：' + JSON.stringify(s));
    assert.equal(await saved(), st, label + '：存的內容沒有被改寫');
    if (list === 'drop' && process.env.SHOT) {
      const { writeFileSync } = await import('node:fs');
      const y = await evaluate(`(()=>{const e=document.getElementById('bqTarget');e.scrollIntoView({block:'start'});return Math.max(0,e.getBoundingClientRect().top+scrollY-80)})()`);
      await W(300);
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y, width: 375, height: 760, scale: 1 } });
      writeFileSync(process.env.SHOT, Buffer.from(data, 'base64'));
      await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    }
    // Picked again: the line goes; a mark is its own tier's.
    await pick(GOAL, 'g');
    s = await read();
    assert.ok(s.gcd === GOAL && s.auto === false && !s.stale && /你選的/.test(s.tgt), label + '：重新選過，那一句就不再出現：' + JSON.stringify(s));
    assert.deepEqual(s.did, [], label + '：重新選了同一檔，舊的已換上仍不套用（不能確定是同一檔）：' + JSON.stringify(s));
    const k2 = await markFirst();
    await pick('2.33', 'g');
    s = await read();
    assert.deepEqual(s.did, [], label + '：換成別檔，不帶別檔的已換上：' + JSON.stringify(s));
    await pick(GOAL, 'g');
    s = await read();
    assert.deepEqual(s.did, [k2], label + '：切回原本那檔，已換上還在：' + JSON.stringify(s));
  }

  // New form across a change: saved with the list in another order (above), opened with the first tier gone.
  teaList = 'drop'; await open();
  s = await read();
  assert.ok(s.gcd === GOAL && s.auto === false && !s.stale && s.did.length === 1, '新格式：檔位清單再變，目標和已換上都跟著 GCD ' + GOAL + '：' + JSON.stringify(s));
  // 第 13 批: a mark names the piece whole (slot, gear, materia in any order, a relic's stats). Marks kept now
  // (rn.bisquick.done2.WHM) are made up here against the plan: a mark made with another bis-own file that no longer meets
  // its step is back to do, with one line above the list, and is not counted; one that still meets it stays.
  {
    teaList = 'same'; await open();
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));1`);
    await open();
    await pick(GOAL, 'g');
    // 我的裝備: the target itself, but 頭 without materia (a 重鑲 step) and 腿 another piece (a 換裝 step).
    const ks = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal),t=M.clonePieces(q.target.pieces);
      t['頭']={...t['頭'],melds:[]};const g=c.catalog.filter(g=>g.slot===t['腿'].gear.slot&&g.jobs?.includes('WHM')&&g.id!==t['腿'].gear.id&&c.itemRoute(g).type==='market'&&g.il>=t['腿'].gear.il-120).sort((a,b)=>a.il-b.il)[0];t['腿']={gear:g,choice:'',melds:[]};
      BisCompareHost.put('L',t,'截圖裝備');await W(300);return 1})()`);
    const steps = () => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));${PLAN}return [...document.querySelectorAll('#nearPlan [data-bq-mark]')].map(b=>b.dataset.bqMark)})()`);
    const st0 = await steps(), head = st0.find(x => x.startsWith('頭:')), legs = st0.find(x => x.startsWith('腿:'));
    assert.ok(head && legs, '樣本：頭（重鑲）和腿（換裝）各有一步：' + JSON.stringify(st0));
    assert.ok(/\|\d+~[\d.]*~/.test(head), '記號寫進魔晶石：' + head);
    await markFirst();
    const key = await evaluate(`Object.keys(JSON.parse(localStorage.getItem('rn.bisquick.done2.WHM')))[0]`);
    const other = x => x.replace(/~([\d.]*)~/, (_, m) => '~' + (m ? m.split('.').slice(1).join('.') || '1' : '41771') + '~');  // the same piece, other materia
    const setDone = (m, f) => evaluate(`localStorage.setItem('rn.bisquick.done2.WHM',JSON.stringify({${JSON.stringify(key)}:{m:${JSON.stringify(m)},f:${JSON.stringify(f)}}}));1`);
    const big = () => evaluate(`document.querySelector('#nearPlan .nb-big')?.textContent||''`);
    const BACK = '推薦配裝更新過，之前按的「換好了」請再確認一次。';
    // 同裝備不同魔晶石 (重鑲 step), made with another file: back to do, said once above the list, not counted.
    await setDone([other(head)], 'tea.old.json'); await open(); s = await read();
    assert.ok(s.todo.includes('頭') && !s.did.includes('頭') && s.back === BACK, '同裝備、魔晶石不同：回到待辦並提示：' + JSON.stringify(s));
    assert.ok(!/已換上/.test(await big()), '按好的件數和目前單擊不算它：' + await big());
    // 換裝備但魔晶石變了: the same.
    await setDone([other(legs)], 'tea.old.json'); await open(); s = await read();
    assert.ok(s.todo.includes('腿') && !s.did.includes('腿') && s.back === BACK, '換裝備、魔晶石不同：回到待辦並提示：' + JSON.stringify(s));
    // 完全相同 (even made with another file): still marked, counted, no line.
    await setDone([head, legs], 'tea.old.json'); await open(); s = await read();
    assert.ok(s.did.includes('頭') && s.did.includes('腿') && !s.back, '完全相同：仍打勾、不提示：' + JSON.stringify(s));
    assert.ok(/已換上 2／/.test(await big()), '完全相同：算進已換上：' + await big());
    // 拿來當我的裝備 takes only marks that meet a step: one stale, one good -> 1 件.
    await setDone([other(head), legs], 'tea.old.json'); await open(); s = await read();
    assert.ok(s.did.join() === '腿' && s.back === BACK, '一個對不上、一個對得上：只算對得上的：' + JSON.stringify(s));
    const goTxt = await evaluate(`document.querySelector('#nearPlan .nb-big')?.textContent||''`);
    assert.ok(/已換上 1／/.test(goTxt), '件數只算 1：' + goTxt);
    // Another target (the person's own choice): no line; back to this one: the line again.
    await pick('2.33', 'g'); s = await read();
    assert.ok(!s.back, '自己換目標：不提示：' + JSON.stringify(s));
    await pick(GOAL, 'g'); s = await read();
    assert.equal(s.back, BACK, '切回原本的目標：那筆仍待確認，提示再出現');
    // 第 12 批 marks (slot and gear only, rn.bisquick.done.WHM), nothing kept since: back to do, said; never rewritten.
    const old12 = JSON.stringify({ [key]: [head.split('|')[0], legs.split('|')[0]] });
    await evaluate(`localStorage.removeItem('rn.bisquick.done2.WHM');localStorage.setItem('rn.bisquick.done.WHM',${JSON.stringify(old12)});1`);
    await open(); s = await read();
    assert.ok(s.todo.includes('頭') && s.todo.includes('腿') && !s.did.length && s.back === BACK, '第 12 批的記號沒記魔晶石：回到待辦並提示：' + JSON.stringify(s));
    await markFirst(); s = await read();
    assert.ok(!s.back && s.did.length === 1, '重新按過：提示不見：' + JSON.stringify(s));
    assert.equal(await evaluate(`localStorage.getItem('rn.bisquick.done.WHM')`), old12, '第 12 批的存檔沒被刪或改寫（退回第 12 批時讀得到）');
  }
  // 調光武配點 (a relic's stats in its mark, as JSON with quotes): 換好了, 取消, 換好了 again throw nothing; the tick, 件數,
  // 「帶著標好已換上的」, what the screen reader says and the keyboard focus all follow. 光武 (曼德維爾, 賢者 2.44 平衡) and
  // 古武 (女王之, 暗黑騎士 2.45 開荒): 我的裝備 is the target with the weapon's stats spread another way (a valid one:
  // 賢者 詠唱速度 for 信念 as in the rehearsal; 暗黑騎士 堅韌 for 直擊, same GCD).
  for (const [job, g, v, kind, mineStats] of [['SGE', '2.44', 'b', '光武', { c: 293, h: 293, s: 72 }], ['DRK', '2.45', 'p', '古武', { c: 184, t: 65, s: 35, n: 184, h: 0 }]]) {
    const L = kind + '（' + job + '）';
    await open(0, job);
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));1`);
    await open(0, job);
    // No ${PLAN} before 我的裝備 is put: there is no plan to wait for yet. After it: a wait that runs out fails, saying what it waited for.
    const setup = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&!document.querySelector('[data-bq=goal]');i++)await W(100);
      const r=BisQuick.rowsOf('tea','${job}').find(r=>String(r.gcdT)==='${g}'&&r.v==='${v}');if(!r)return {err:'no set'};
      const b=document.querySelector('[data-bq=goal]');if(b.getAttribute('aria-expanded')!=='true'){b.click();await W(150)}document.querySelector('[data-bq-goal="'+r.i+'"]').click();await W(300);
      const q=BisQuick.state(),M=BisQuick.M,t=M.clonePieces(q.target.pieces),w=t['武器'],cfg=w?.gear?.relicConfig;if(!cfg)return {err:'no relic: '+w?.gear?.n};
      const st=${JSON.stringify(mineStats)};
      t['武器']={...w,gear:{...w.gear,relicConfig:cfg.order?{order:Object.keys(st),stats:st}:{stats:st},v:{d:w.gear.v.d,...(w.gear.v.w?{w:w.gear.v.w}:{}),...st}}};
      BisCompareHost.put('L',t,'截圖裝備');await W(300);${PLAN}
      if(!BisQuick.state().near?.res?.today||document.querySelector('#nearPlan .nb-busy'))return {err:'60 秒內等不到「今天就能做完的換法」算完（near.res.today／.nb-busy）'};
      return {n:w.gear.n,id:document.querySelector('#nearPlan .nb-todo [data-bq-mark^="武器:"]')?.dataset.bqMark||''}})()`);
    assert.ok(!setup.err, L + '：' + setup.err);
    assert.ok(setup.id && setup.id.includes('"'), L + '：樣本有調配點的武器步驟，記號帶引號：' + JSON.stringify(setup));
    for (const [i, on] of [[1, true], [2, false], [3, true]]) {
      const x = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),c=document.getElementById('nearPlan');
        const b=[...c.querySelectorAll('${on ? '.nb-todo > ul' : '.nb-did'} [data-bq-mark]')].find(x=>x.dataset.bqMark===${JSON.stringify(setup.id)});if(!b)return {err:'no button'};
        b.focus();b.click();await W(400);const f=document.activeElement;
        return {did:[...c.querySelectorAll('.nb-did li .nb-k')].map(e=>e.textContent),todo:[...c.querySelectorAll('.nb-todo > ul > li .nb-k')].map(e=>e.textContent),
          big:c.querySelector('.nb-big')?.textContent||'',go:document.getElementById('bqGoNote')?.textContent||'',live:document.getElementById('bqLive')?.textContent||'',
          focus:f?.dataset?.bqMark===${JSON.stringify(setup.id)}?f.textContent:'(focus on '+(f?.tagName||'')+' '+(f?.textContent||'').slice(0,20)+')'}})()`);
      const S = L + ' 第 ' + i + ' 下（' + (on ? '換好了' : '取消') + '）';
      assert.deepEqual(pageErrors, [], S + '：頁面沒有未處理的例外');
      assert.ok(!x.err, S + '：' + x.err);
      if (on) {
        assert.ok(x.did.includes('武器') && !x.todo.includes('武器'), S + '：武器打勾：' + JSON.stringify(x));
        assert.ok(/已換上 1／\d+ 件/.test(x.big), S + '：件數算進去：' + x.big);
        assert.ok(x.go.includes('標好已換上的'), S + '：「帶著標好已換上的」：' + x.go);
        assert.ok(x.live.startsWith('已換上：武器 ' + setup.n), S + '：報讀：' + x.live);
        assert.equal(x.focus, '取消', S + '：焦點留在同一步（取消）');
      } else {
        assert.ok(!x.did.includes('武器') && x.todo.includes('武器'), S + '：回到待辦：' + JSON.stringify(x));
        assert.ok(!/已換上/.test(x.big) && x.go.includes('目前的'), S + '：件數和「帶著目前的」：' + x.big + ' / ' + x.go);
        assert.ok(x.live.startsWith('已取消：武器 ' + setup.n), S + '：報讀：' + x.live);
        assert.equal(x.focus, '換好了', S + '：焦點留在同一步（換好了）');
      }
    }
  }
  assert.deepEqual(pageErrors, [], '頁面沒有錯誤');
  console.log('bis-quick-legacy: ok (第 10 批 target and 已換上 used with the same tier list; one tier gone or another order: the page picks, says 推薦配裝更新了，請重新選目標, marks not applied, nothing rewritten; new form follows the GCD)');
} catch (e) {
  console.error('bis-quick-legacy: FAIL', e?.stack || e);
  process.exitCode = 1;
} finally {
  await cleanup();
}
