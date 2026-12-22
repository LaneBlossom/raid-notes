// BiS 健檢 when the set is already at the target GCD (絕伊甸 騎士, the author's set with 改良型綠咬鵑禦敵戰鎧 on the body,
// still GCD 2.50 = the 2.50 target): the route only finds more 單擊傷害 at the same speed (換身體). That must read as
// 可再提高, never as a fix for the speed:
// - no slot has the warning triangle (△ / class attn) for the route, and no slot hint says 目標速度;
// - the count says 可再提高 N 處, not 配法要改;
// - the body slot is 可再提高 with ＋ and still opens the route, whose title is 同速度提高單擊 (not 配到目標速度);
// - the summary line says 同速度可再提高 and 達標 is kept.
// - at 375 the ＋ has a 44×44 tap area (it was 17 wide).
// It once said 「配法要改 1 處」 and 「配到目標速度要改這格」 on the body.
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable; the page is the source file.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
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
const dataFile = Buffer.from(JSON.stringify({ v: 1, jobs: jobsTable, blocks: Object.fromEntries(BIS_DATA.map((id, i) => [id, i ? blocks[i] : catalog])) }));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-check-met-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-met-ui-'));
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

  const url = `http://127.0.0.1:${port}/bis-check.html?job=PLD&duty=fru&openGear=1`;
  const SCRIPT = `(async()=>{
    const W=t=>new Promise(r=>setTimeout(r,t||300));
    const vis=s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length);
    const draft=referenceGearDraft();if(!draft)throw new Error('沒有參考裝');
    plan={...draft,prices:{...plan.prices}};
    const body=C.find(g=>g.n==='改良型綠咬鵑禦敵戰鎧');if(!body)throw new Error('找不到改良型綠咬鵑禦敵戰鎧');
    plan.pieces['身體']={...plan.pieces['身體'],gear:body};
    routeCache=null;drawTracker();
    const out={};
    for(let i=0;i<150;i++){await W(200);const c=document.getElementById('routeCount');if(c&&routeCache?.key===routeKey())break}
    await W(300);
    out.met=routeCache?.main?.start?.gcd===routeCache?.main?.target;out.steps=(routeCache?.main?.steps||[]).map(s=>s.k);
    out.count=document.getElementById('routeCount')?.textContent||'';
    out.summary=document.getElementById('gcdRouteSummary')?.textContent||'';
    const slots=vis('.equip-slot[data-slot]');
    out.attn=slots.filter(b=>b.classList.contains('attn')&&/路線|目標速度/.test(b.getAttribute('title')||'')).map(b=>b.dataset.slot);
    out.speedHints=slots.filter(b=>/目標速度/.test(b.getAttribute('title')||'')).map(b=>b.dataset.slot+'：'+b.getAttribute('title'));
    out.triangles=vis('.slot-upgrade-link[data-gcd-route] .triangle').length;
    const bodyBtn=slots.find(b=>b.dataset.slot==='身體');
    const link=vis('.equip-slot-wrap .slot-upgrade-link[data-gcd-route]').find(l=>/身體/.test(l.getAttribute('aria-label')||''));
    out.bodyLink=link?.getAttribute('aria-label')||'';out.bodyTitle=(bodyBtn?.querySelector('.visually-hidden')?.textContent||'')+'｜'+(link?.getAttribute('title')||'');
    out.speedHints.push(...vis('.slot-upgrade-link').filter(l=>/目標速度/.test(l.getAttribute('title')||'')).map(l=>l.getAttribute('aria-label')+'：'+l.getAttribute('title')));
    link?.click();await W(600);
    for(let i=0;i<100;i++){await W(200);if(!document.querySelector('#compareDrawer .compare-drawer-body[aria-busy]'))break}
    out.drawerTitle=document.querySelector('#compareDrawer h2')?.textContent||'';
    document.querySelector('#compareDrawer')?.close?.();
    out.page=document.querySelector('.gearcheck')?.innerText||'';
    return out;
  })()`;

  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise(r => on('Page.loadEventFired', r));
  await send('Page.navigate', { url });
  await Promise.race([loaded, sleep(30000)]);
  await evaluate('localStorage.clear();sessionStorage.clear();true');
  await send('Page.reload', { ignoreCache: true });
  let ready = false;
  for (let i = 0; i < 300 && !ready; i++) { await sleep(100); try { ready = await evaluate('!!document.querySelector(\'[data-slot="身體"]\')&&typeof referenceGearDraft==="function"'); } catch {} }
  assert.ok(ready, '頁面沒有載入');
  const r = await evaluate(SCRIPT);
  assert.ok(r.met && r.steps.includes('身體'), '前提：已達標、路線只換身體（' + JSON.stringify([r.met, r.steps]) + '）');
  assert.deepEqual(r.attn, [], '已達標時不能有路線的 ⚠：' + r.attn.join('、'));
  assert.equal(r.triangles, 0, '已達標時格子不能有警告三角形');
  assert.deepEqual(r.speedHints, [], '已達標時不能用速度當理由：' + r.speedHints.join(' / '));
  assert.ok(!/配法要改/.test(r.count) && /可再提高 \d+ 處/.test(r.count), '計數要寫「可再提高」：' + r.count);
  assert.ok(/可再提高/.test(r.bodyTitle) && /只加單擊傷害/.test(r.bodyTitle), '身體要是「可再提高」：' + r.bodyTitle);
  assert.ok(/同速度提高單擊/.test(r.bodyLink), '身體的 ＋ 要能打開路線：' + r.bodyLink);
  assert.equal(r.drawerTitle, '同速度提高單擊', '已達標時路線標題不寫「配到目標速度」');
  assert.ok(/同速度可再提高/.test(r.summary), '摘要要寫「同速度可再提高」：' + r.summary);
  // 375: the ＋ on the body is a small icon, but its tap area is 44×44 (it was 17 wide).
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await sleep(600);
  const tap = await evaluate(`(async()=>{const l=[...document.querySelectorAll('.equip-slot-wrap .slot-upgrade-link[data-gcd-route]')].find(x=>x.getClientRects().length&&/身體/.test(x.getAttribute('aria-label')||''));
    if(!l)return {found:false};l.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,300));
    const wrap=l.closest('.equip-slot-wrap').getBoundingClientRect(),hit=(x,y)=>{const t=document.elementFromPoint(x,y);return !!t&&(t===l||l.contains(t))};
    // the 44×44 corner of the slot: probe its four inner corners and centre
    const R=wrap.right,T=wrap.top,pts=[[R-2,T+2],[R-42,T+2],[R-2,T+42],[R-42,T+42],[R-22,T+22]];
    return {found:true,hits:pts.map(([x,y])=>hit(x,y)),vw:innerWidth}})()`);
  assert.ok(tap.found && tap.vw === 375 && tap.hits.every(Boolean), '375: 身體的 ＋ 點擊區要有 44×44：' + JSON.stringify(tap));
  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('bis-check-met-ui: ok (already at the target GCD: no speed ⚠, 可再提高 count and ＋ on the body, route titled 同速度提高單擊)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
