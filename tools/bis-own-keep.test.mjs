// 本站建議配裝檔 (bis-own/<duty>.<hash>.json) across a new version of the site: tools/build_site.py keeps this version's
// files and the last one's (keep_bis_own), as it does for bis-data.<hash>.json.
// - A page opened before the new version, still open after it, switches duty: it reads the last version's file and
//   shows 本站建議配裝 (before 2026-12-24 assemble.py removed every old file and such a page showed none).
// - Built again and again: only this version's files and the last one's stay, never more.
// The site is the source folder with bis-own.js and bis-own/ served from a temporary "output folder"; build_site.build
// runs on it for real, with assemble() replaced by one that writes a new version of those two (every file renamed, as a
// new bis-own pack does), either removing the old files as assemble.py does (wipe) or leaving them all, so that both
// "put the last version back" and "delete the older ones" are build_site's doing.
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync, mkdirSync, copyFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
// Page data: built from bis-check.html's blocks, as tools/bis-sources-ui.test.mjs does.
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

// The "output folder": version 1 is the source's bis-own.js and bis-own/ as they are.
const OUT = mkdtempSync(join(tmpdir(), 'rn-bisown-out-'));
mkdirSync(join(OUT, 'bis-own'));
copyFileSync(join(ROOT, 'bis-own.js'), join(OUT, 'bis-own.js'));
for (const n of readdirSync(join(ROOT, 'bis-own'))) copyFileSync(join(ROOT, 'bis-own', n), join(OUT, 'bis-own', n));
const hasOf = () => JSON.parse('{' + /\bhas:\{([^{}]*)\}/.exec(readFileSync(join(OUT, 'bis-own.js'), 'utf8'))[1] + '}');
const filesNow = () => readdirSync(join(OUT, 'bis-own')).sort();
// A new version of the site through tools/build_site.py's build(): `tag` renames every file (<duty>.<tag>.json),
// as a new pack would; tag null keeps the names (data unchanged). wipe: old files removed, as assemble.py does.
const NEW_VERSION = `
import sys, json, re, shutil
from pathlib import Path
sys.path.insert(0, sys.argv[1]); import build_site
out, tag, wipe = Path(sys.argv[2]), sys.argv[3], sys.argv[4] == 'wipe'
def assemble(o, quiet=False):
    js = (o / 'bis-own.js').read_text(encoding='utf-8')
    has = json.loads('{' + re.search(r'\\bhas:\\{([^{}]*)\\}', js)[1] + '}')
    if tag != '-':
        new = {d: d + '.' + tag + '.json' for d in has}
        for d, n in has.items():
            shutil.copyfile(o / 'bis-own' / n, o / 'bis-own' / ('tmp-' + new[d]))
        for d in has:
            (o / 'bis-own' / ('tmp-' + new[d])).replace(o / 'bis-own' / new[d])
        if wipe:  # as assemble.py does: bis-own/ is this version's files only
            for f in (o / 'bis-own').glob('*.json'):
                if f.name not in new.values():
                    f.unlink()
        js = js.replace('has:' + json.dumps(has, separators=(',', ':')), 'has:' + json.dumps(new, separators=(',', ':')))
        (o / 'bis-own.js').write_text(js, encoding='utf-8')
build_site.assemble = assemble
build_site.source_state = lambda: {'commit': '0' * 40, 'branch': 'test', 'dirty': True, 'changed': ['x']}
info = build_site.build(out, quiet=True)
print(json.dumps(info['bis_own']))
`;
const newVersion = (tag, wipe) => {
  const r = spawnSync(PY, ['-c', NEW_VERSION, join(ROOT, 'tools'), OUT, tag || '-', wipe ? 'wipe' : 'keep'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('build_site.build 失敗：' + r.stderr + r.stdout);
  return JSON.parse(r.stdout.trim().split('\n').pop());
};

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const asked = [];
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const own = p === '/bis-own.js' || p.startsWith('/bis-own/');
    if (p.startsWith('/bis-own/')) asked.push(p.slice(9));
    const base = own ? OUT : ROOT, file = resolve(base, '.' + p);
    if (!file.startsWith(base + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-sources.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-own-keep: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); rmSync(OUT, { recursive: true, force: true }); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bisown-'));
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
  for (const d of [profile, OUT]) { try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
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
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 60000 });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, what, n = 300) => { for (let k = 0; k < n; k++) { await sleep(100); if (await evaluate(expr).catch(() => false)) return; } throw new Error('等不到：' + what); };
  // What the page shows for the duty picked: 本站建議配裝 (its own section with a set) or not, once it is done reading.
  const settled = `!document.getElementById('bisLoad')&&!!document.querySelector('#libResult h2')&&!/讀取中/.test(document.getElementById('libResult').textContent)`;
  const ownShown = () => evaluate(`(()=>{const o=RNBisOwn,d=document.getElementById('libDuty').value;return {duty:d,loaded:!!o.duties[d],failed:!!o.failed[d],
    own:!!document.querySelector('#hOwn'),card:document.querySelector('#libResult .lib-sec .set .set-n')?.textContent||''}})()`);
  const pickDuty = async d => {
    await evaluate(`(()=>{const s=document.getElementById('libDuty');s.value=${JSON.stringify(d)};s.dispatchEvent(new Event('change'));return 1})()`);
    await waitFor(`RNBisOwn.duties[${JSON.stringify(d)}]||RNBisOwn.failed[${JSON.stringify(d)}]`, d + ' read');
    await waitFor(settled, d + ' shown'); await sleep(300);
  };

  const v1 = hasOf();
  const duties = Object.keys(v1);
  assert.ok(duties.includes('tea') && duties.includes('dsr'), 'bis-own.js lists tea and dsr: ' + duties.join());
  // 1. A page opened on version 1 (only tea read so far).
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/bis-sources.html?duty=tea&job=WHM` });
  await waitFor(`RNBisOwn.duties.tea&&(${settled})`, 'tea, version 1'); await sleep(300);
  let s = await ownShown();
  assert.ok(s.own && s.card, '版本 1：tea 有本站建議配裝 ' + JSON.stringify(s));
  // 2. The site gets a new version while the page stays open.
  let r = newVersion('v2aaaaaaaa', true);
  const v2 = hasOf();
  assert.ok(duties.every(d => v2[d] !== v1[d]), 'version 2 renames every file');
  // 3. The open page switches duty: it reads version 1's file (its bis-own.js), which is still there.
  asked.length = 0;
  await pickDuty('dsr');
  s = await ownShown();
  assert.deepEqual(asked, [v1.dsr], 'the old page asks for its own version\'s file: ' + asked.join());
  assert.ok(s.loaded && !s.failed && s.own && s.card, '舊頁面開著、網站換版後切副本：仍看得到本站建議配裝 ' + JSON.stringify(s));
  assert.deepEqual(r.kept.sort(), Object.values(v1).sort(), 'build_site puts back the last version\'s files: ' + JSON.stringify(r));
  assert.deepEqual(filesNow(), [...Object.values(v1), ...Object.values(v2)].sort(), 'after version 2: version 1 and 2, nothing else');
  // 4. More versions: never more than this one and the last one.
  newVersion('v3bbbbbbbb', false);
  const v3 = hasOf();
  assert.deepEqual(filesNow(), [...Object.values(v2), ...Object.values(v3)].sort(), 'after version 3: version 2 and 3 only (version 1 gone)');
  r = newVersion('v4cccccccc', false);
  const v4 = hasOf();
  assert.deepEqual(r.deleted.sort(), Object.values(v2).sort(), 'version 4 deletes version 2: ' + JSON.stringify(r));
  assert.deepEqual(filesNow(), [...Object.values(v3), ...Object.values(v4)].sort(), 'after version 4: version 3 and 4 only');
  // Data unchanged (same names): nothing put back, the last version (= this one) kept, nothing more.
  newVersion(null, false);
  assert.deepEqual(filesNow(), Object.values(v4).sort(), 'built again with the same files: this version only');
  // 5. A page opened now reads version 4.
  asked.length = 0;
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/bis-sources.html?duty=uwu&job=WHM` });
  await waitFor(`(RNBisOwn.duties.uwu||RNBisOwn.failed.uwu)&&(${settled})`, 'uwu, version 4'); await sleep(300);
  s = await ownShown();
  assert.ok(s.own && s.card && asked.includes(v4.uwu), '新開的頁面讀這一版：' + JSON.stringify(s) + ' ' + asked.join());
  assert.deepEqual(pageErrors, [], 'no page errors');
  console.log('bis-own-keep: ok (old page open across a new version switches duty and still shows 本站建議配裝; only this version and the last one stay after 4 builds)');
} catch (e) {
  console.error('bis-own-keep: FAIL', e?.stack || e);
  process.exitCode = 1;
} finally {
  await cleanup();
}
