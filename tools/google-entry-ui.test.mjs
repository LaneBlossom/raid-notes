// The account menu (userchip.py, on every page) is where a first-time player looks for Google sign-in.
// - Signed out: 「使用 Google 帳戶登入」 and 「用同步碼登入」 sit side by side, same size, with the line that names
//   laneblossom-dev.workers.dev. Pressing the Google button goes straight to Google (no stop at me.html):
//   the request to accounts.google.com is intercepted here and its parameters checked, and the pending record in
//   sessionStorage must be the one sched_google.js reads back on me.html (same key, mode, state, proof, uid, expires),
//   with SHA-256(proof) = code_challenge. The URL comes from the real api/google-auth.js (fake client id, stub DB).
// - Signed in with a sync code, not linked: 「綁定 Google 登入」 → me.html#googleLoginBox. Linked, or signed in
//   with Google: not shown.
// Headless Chrome or Edge (CHROME_PATH to choose); nothing leaves this machine (Google is blocked, not opened).
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const chip = execFileSync(process.env.PYTHON || 'python', ['-c', 'import sys,userchip;sys.stdout.buffer.write((userchip.CSS+userchip.CHIP+userchip.JS).encode("utf-8"))'], { cwd: ROOT });
const page = Buffer.concat([Buffer.from('<!doctype html><html lang="zh-Hant" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div class="gn"><div class="gn-in">'), chip, Buffer.from('</div></div></body></html>')]);
const googleSrc = readFileSync(join(ROOT, 'sched_google.js'), 'utf8');
const { googleRoute } = await import(pathToFileURL(join(ROOT, 'api/google-auth.js')).href);
class HttpErr extends Error { constructor(s, m) { super(m); this.s = s; } }
const bad = (s, m) => { throw new HttpErr(s, m); };
const env = { GOOGLE_CLIENT_ID: 'ui-test.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'x',
  DB: { prepare: q => ({ bind: (...a) => ({ first: async () => (/rn_google_links WHERE uid/.test(q) && a[0] === 'LINKEDCODE12' ? { uid: a[0] } : null) }) }),
        batch: async l => l.map(() => ({ meta: { changes: 1 } })) } };
const sha = async s => createHash('sha256').update(s).digest('hex');
const auth = async req => { const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''); if (!/^[A-Z0-9]{12}$/.test(t)) bad(401, 'no'); return { id: t, code_set: 1 }; };
const starts = [];
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (s, o) => { res.writeHead(s, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  try {
    if (u.pathname === '/' || u.pathname === '/index.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page); }
    if (u.pathname.startsWith('/api/google/')) {
      let body = ''; for await (const c of req) body += c;
      if (u.pathname.endsWith('/start')) starts.push(JSON.parse(body));
      const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (k !== 'origin') h.set(k, v);
      return json(200, await googleRoute(new Request('https://api.test' + u.pathname, { method: req.method, headers: h }), env, body ? JSON.parse(body) : {}, auth, sha, bad, {}));
    }
    if (u.pathname === '/api/raid-status') return json(200, { status: {} });
    res.writeHead(404); res.end();
  } catch (e) { json(e.s || 500, { error: e.message }); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port, origin = `http://127.0.0.1:${port}`;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('google-entry-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-google-entry-ui-'));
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
  // Only this server is reachable. The jump to Google is caught here: record the URL and what the page saved, then block it.
  // What the page saves in sessionStorage is reported through a binding (the page is gone once the jump is blocked).
  let toGoogle = null, savedPending = null;
  on('Runtime.bindingCalled', p => { if (p.name === '__rnPending') savedPending = p.payload; });
  on('Fetch.requestPaused', ({ requestId, request }) => {
    const u = new URL(request.url);
    const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:';
    if (u.hostname === 'accounts.google.com') toGoogle = { url: request.url };
    send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId } : { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  const pageErrors = [];
  on('Runtime.exceptionThrown', p => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Runtime.addBinding', { name: '__rnPending' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "const _set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='raid-notes-google-pending'&&this===sessionStorage)window.__rnPending(String(v));return _set.call(this,k,v)}" });
  // 打開帳號選單後等「until」成立再量（最多 15 秒），不等固定時間：「綁定 Google 登入」要等選單問完 /api/google/status
  // 才畫得出來，電腦忙時超過 1 秒（2026-12-23 前固定等 700ms，負載下偶爾量到還沒畫的選單）。
  const OPEN = `document.querySelector('.rnu-b')?.getAttribute('aria-expanded')==='true'`;
  const open = async (me, width, until = OPEN) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Page.navigate', { url: origin + '/' });
    await sleep(400);
    await evaluate(`localStorage.clear();sessionStorage.clear();localStorage.setItem('raid-notes-api',${JSON.stringify(origin)});`
      + (me ? `localStorage.setItem('raid-notes-sched',JSON.stringify({me:{id:${JSON.stringify(me)},code:${JSON.stringify(me)},prof:{ign:'測試'}},users:{},teams:{}}));` : '') + 'true');
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.reload', { ignoreCache: true });
    let t; await Promise.race([loaded, new Promise(r => { t = setTimeout(r, 10000); })]); clearTimeout(t);  // 計時器要清掉，不然 node 測完還要多等 10 秒才結束
    return evaluate(`(async()=>{document.querySelector('.rnu-b').click();for(let i=0;i<300&&!(${until});i++)await new Promise(r=>setTimeout(r,50));
      const vis=e=>!!e&&!e.hidden&&e.getClientRects().length>0, box=e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]};
      const g=document.querySelector('.rnu-p .rn-gbtn'), s=document.querySelector('.rnu-p .rnu-way.sync'), l=document.querySelector('.rnu-p .rnu-glink');
      return {g:vis(g)?{text:g.textContent.trim(),box:box(g),logo:!!g.querySelector('svg path[fill="#4285F4"]'),bg:getComputedStyle(g).backgroundColor}:null,
        s:vis(s)?{text:s.textContent.trim(),box:box(s),href:s.getAttribute('href')}:null,
        note:document.querySelector('.rnu-p .rnu-gnote')?.textContent||'', link:vis(l)?{href:l.getAttribute('href'),box:box(l)}:null}})()`);
  };

  // 1. Signed out, 1366 and 375: two equal ways in, and the server line.
  for (const w of [1366, 375]) {
    const r = await open(null, w);
    assert.ok(r.g && r.s, w + '：沒登入時要同時看到 Google 和同步碼兩種登入：' + JSON.stringify(r));
    assert.equal(r.g.text, '使用 Google 帳戶登入');
    assert.ok(r.g.logo, w + '：Google 按鈕要有官方 G 標誌');
    assert.equal(r.g.bg, 'rgb(255, 255, 255)', w + '：淺色時 Google 按鈕是白底');
    assert.deepEqual(r.g.box, r.s.box, w + '：兩種登入一樣大（地位相同）');
    assert.ok(r.g.box[1] >= (w < 600 ? 44 : 40), w + '：按鈕高度 ' + r.g.box[1]);
    assert.equal(r.s.href, 'me.html#login');
    assert.ok(/laneblossom-dev\.workers\.dev/.test(r.note) && /本站的伺服器/.test(r.note), '要說明 Google 畫面上的伺服器名稱：' + r.note);
  }
  // 2. Press it: straight to Google with the right parameters, and the record me.html needs.
  starts.length = 0; toGoogle = null; savedPending = null;
  await evaluate("document.querySelector('.rnu-p .rn-gbtn').click();true");
  for (let i = 0; i < 100 && !toGoogle; i++) await sleep(100);
  assert.ok(toGoogle, '按了沒有前往 Google');
  assert.equal(starts.length, 1); assert.equal(starts[0].mode, 'login');
  const go = new URL(toGoogle.url), q = go.searchParams;
  assert.equal(go.origin + go.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(q.get('client_id'), env.GOOGLE_CLIENT_ID);
  assert.equal(q.get('redirect_uri'), 'https://raid-notes-api.laneblossom-dev.workers.dev/api/google/callback');
  assert.equal(q.get('response_type'), 'code'); assert.equal(q.get('scope'), 'openid');
  assert.equal(q.get('code_challenge_method'), 'S256'); assert.equal(q.get('code_challenge'), starts[0].challenge);
  const saved = JSON.parse(savedPending || 'null');
  assert.ok(saved, '前往 Google 前要先存好 raid-notes-google-pending');
  assert.equal(saved.mode, 'login'); assert.equal(saved.state, q.get('state')); assert.equal(saved.uid, null);
  assert.ok(saved.expires > Date.now() + 500000 && saved.expires < Date.now() + 700000, 'expires 要是 10 分鐘後');
  assert.equal(createHash('sha256').update(saved.proof).digest('base64url'), q.get('code_challenge'), 'SHA-256(proof) 要等於 code_challenge');
  // me.html (sched_google.js) reads back this same key and these fields.
  assert.ok(googleSrc.includes("key='raid-notes-google-pending'"), 'sched_google.js 的 sessionStorage 鍵改了，選單也要一起改');
  for (const f of ['saved.state', 'saved.proof', 'saved.mode', 'saved.uid', 'saved.expires']) assert.ok(googleSrc.includes(f), 'sched_google.js 不再讀 ' + f);

  // 3. Signed in: the small bind entry only when not linked yet.
  for (const w of [1366, 375]) {
    const r = await open('TESTCODE1234', w, `!!document.querySelector('.rnu-p .rnu-glink:not([hidden])')`);
    assert.ok(r.link && r.link.href === 'me.html#googleLoginBox', w + '：同步碼登入、還沒綁時要有「綁定 Google 登入」：' + JSON.stringify(r));
    if (w < 600) assert.ok(r.link.box[1] >= 44, '375：綁定入口點擊高度 ' + r.link.box[1]);
    assert.equal(r.g, null, '已登入時不放登入按鈕');
  }
  // 已綁：等選單問完（頁面把結果記在 sessionStorage）再看，免得在還不知道的時候就當成「沒顯示」
  assert.equal((await open('LINKEDCODE12', 1366, `!!sessionStorage.getItem('raid-notes-google-linked')`)).link, null, '已綁 Google 時不顯示綁定入口');
  assert.equal((await open('rnG.' + 'a'.repeat(43), 1366)).link, null, '用 Google 登入的裝置不顯示綁定入口');

  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('google-entry-ui: ok (signed out: Google + sync code side by side, straight to Google with PKCE; bind entry only when not linked)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
