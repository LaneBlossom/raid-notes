// BiS 配裝來源 (bis-sources.html) in a real browser, at 1366 and 375: picking a duty and job shows every set itself.
// - 本站建議（繁中服 7.3）comes first when bis-own.js has the job, the original table under 對照 after it.
// - Every set lists each slot (icon, name, item level, materia or 沒鑲) and its GCD; every set has 在配裝比較打開這套.
// - Sets side by side mark the slots that differ from the first set of their group, and the count in the head is that number.
// - 1366: up to three sets of a group open side by side, and the same slot is on the same line in each; 375: only the
//   first set open, nothing wider than the screen.
// - A GCD tier button shows that tier's sets; another duty picked here reads its own file and shows its sets.
// - 在配裝比較打開這套 opens 配裝比較 with that very set on the right (same name, same gear in each slot).
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable. Data: built here from
// bis-check.html's blocks, as tools/bis-compare-ui.test.mjs does.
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.html' || p === '/bis-sources.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-sources-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-src-'));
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
  const go = async (path, w, h, mobile) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/${path}` });
    for (let i = 0; i < 300; i++) { await sleep(100); if (await evaluate(`!document.getElementById('bisLoad')&&!!document.querySelector('#libResult h2')&&!/讀取中/.test(document.getElementById('libResult').textContent)`).catch(() => false)) return; }
    throw new Error(path + ' 沒有畫出配裝');
  };
  // What the page shows, read from the screen.
  const READ = `(()=>{const vis=e=>e.getClientRects().length>0;
    const secs=[...document.querySelectorAll('#libResult .lib-sec')].map(s=>({h:s.querySelector('h3').textContent,
      sets:[...s.querySelectorAll('.set')].map(d=>({name:d.querySelector('.set-n').textContent,meta:d.querySelector('.set-m').textContent,open:d.open,
        rows:[...d.querySelectorAll('.gl li')].map(li=>({id:+li.dataset.id||0,slot:li.querySelector('.slot').firstChild.textContent,df:li.classList.contains('df'),dfText:li.querySelector('.df-t')?.textContent||'',
          img:!!li.querySelector('img.ic'),name:li.querySelector('.n')?.textContent||'',sub:li.querySelector('.sub')?.textContent||'',top:Math.round(li.getBoundingClientRect().top)})),
        go:d.querySelector('a[data-go]')?.getAttribute('href')||'',goText:d.querySelector('a[data-go]')?.textContent||''}))}));
    return JSON.stringify({secs,sw:document.documentElement.scrollWidth,iw:innerWidth,tiers:[...document.querySelectorAll('[data-tier]')].map(b=>[b.textContent,b.getAttribute('aria-pressed')])})})()`;
  const read = async () => JSON.parse(await evaluate(READ));
  const checkSets = (where, s, wide) => {
    assert.ok(s.secs.length >= 1, where + ': at least one group of sets');
    for (const sec of s.secs) {
      assert.ok(sec.sets.length, where + ' ' + sec.h + ': sets listed');
      const first = sec.sets[0];
      sec.sets.forEach((set, i) => {
        const w = where + ' ' + sec.h + ' ' + set.name;
        assert.ok(set.rows.length >= 11, w + ': every slot listed (' + set.rows.length + ')');
        assert.ok(/GCD \d\.\d\d/.test(set.meta), w + ': its GCD (' + set.meta + ')');
        assert.equal(set.goText, '在配裝比較打開這套', w + ': has 在配裝比較打開這套');
        assert.match(set.go, /bis-compare\.html#put=R&rn-bis=/, w + ': opens it on the right of 配裝比較');
        for (const r of set.rows) assert.ok(r.name && /^i\d{3}/.test(r.sub), w + ' ' + r.slot + ': name and item level (' + r.name + ' / ' + r.sub + ')');
        const nd = set.rows.filter(r => r.df).length;
        if (i === 0) assert.equal(nd, 0, w + ': the first set marks nothing');
        else {
          const m = /不同 (\d+) 格/.exec(set.meta);
          assert.equal(m ? +m[1] : 0, nd, w + ': 不同 N 格 in the head is the number of marked slots (' + set.meta + ')');
          for (const r of set.rows) if (r.df) assert.equal(r.dfText, '不同', w + ' ' + r.slot + ': a marked slot says 不同 in words');
        }
        if (set.open && wide && i > 0 && i < 3 && first.open) assert.deepEqual(set.rows.map(r => r.top), first.rows.map(r => r.top), w + ': same slot on the same line as the first set');
      });
      if (wide) assert.equal(sec.sets.filter(x => x.open).length, Math.min(3, sec.sets.length), where + ' ' + sec.h + ': three sets open side by side');
    }
    if (!wide) assert.equal(s.secs.flatMap(x => x.sets).filter(x => x.open).length, 1, where + ': on a phone only the first set is open');
    assert.ok(s.sw <= s.iw, where + ': nothing wider than the screen (' + s.sw + ' > ' + s.iw + ')');
    assert.ok(s.secs.flatMap(x => x.sets).filter(x => x.open).flatMap(x => x.rows).some(r => /[XVI]+/.test(r.sub)), where + ': materia shown');
  };

  // 1366: 絕龍詩 白魔法師 (本站建議 with several GCD tiers, and the original table).
  await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
  let s = await read();
  assert.match(s.secs[0].h, /^本站建議（繁中服 7\.3）/, '本站建議 comes first');
  assert.match(s.secs[1]?.h || '', /^對照：原作者的配裝/, 'the original table under 對照');
  checkSets('1366 dsr WHM', s, true);
  assert.equal(s.secs[0].sets[0].name.split('・')[1], '畢業', '本站建議 starts with 畢業');
  assert.ok(s.tiers.length > 1 && s.tiers.filter(t => t[1] === 'true').length === 1, 'GCD tier buttons, one pressed');
  // Another tier: its sets.
  const other = s.tiers.find(t => t[1] === 'false')[0].replace(/預設$/, '');
  await evaluate(`[...document.querySelectorAll('[data-tier]')].find(b=>b.textContent.startsWith(${JSON.stringify(other)})).click()`);
  s = await read();
  assert.ok(s.secs[0].sets.every(x => x.name.startsWith(other + '・')), 'the tier pressed shows its sets (' + other + ')');
  assert.equal(s.tiers.find(t => t[0].startsWith(other))[1], 'true', 'the tier pressed is marked pressed');
  // Another duty picked here: its own file is read and its sets shown.
  await evaluate(`(()=>{const d=document.getElementById('libDuty');d.value='cruiser';d.dispatchEvent(new Event('change'));})()`);
  for (let i = 0; i < 100; i++) { await sleep(100); if (await evaluate(`!/讀取中/.test(document.getElementById('libResult').textContent)`)) break; }
  s = await read();
  assert.match(s.secs[0].h, /^本站建議/, 'cruiser: 本站建議 read and shown');
  checkSets('1366 cruiser WHM', s, true);
  assert.match(await evaluate('location.search'), /duty=cruiser&job=WHM/, 'the address follows the pick');

  // 375: only the first set open, nothing sticks out.
  await go('bis-sources.html?duty=tea&job=SMN', 375, 812, true);
  s = await read();
  checkSets('375 tea SMN', s, false);

  // 在配裝比較打開這套: 配裝比較 opens with that set on the right.
  await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
  s = await read();
  const pick = s.secs[1].sets[1];
  await evaluate(`(()=>{const a=[...document.querySelectorAll('.lib-sec')][1].querySelectorAll('a[data-go]')[1];location.href=a.href})()`);
  let got = null;
  for (let i = 0; i < 300 && !got?.R; i++) {
    await sleep(100);
    got = await evaluate(`JSON.parse(localStorage.getItem('rn.biscmp.sets.dsr.WHM')||'null')`).catch(() => null);
  }
  assert.ok(got?.R, '配裝比較 has a set on the right');
  assert.equal(got.R.name, pick.name, 'the right side is the set picked, by name');
  const ids = pick.rows.map(r => r.id), back = ids.map((id, i) => got.R.build.p.find(x => x[0] === i)?.[1] || 0);
  assert.deepEqual(back, ids, 'the right side has the same gear in every slot');
  assert.ok((await evaluate('document.body.innerText')).includes(pick.name), '配裝比較 shows the set by name');
  console.log('bis-sources-ui: ok (1366 dsr/cruiser WHM, 375 tea SMN, opened in 配裝比較: ' + pick.name + ')');
} catch (e) {
  console.error('bis-sources-ui: FAIL', e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
