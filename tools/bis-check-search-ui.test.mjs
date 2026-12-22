// BiS 健檢, the slot panel (「手・裝備詳情」) in a real browser at 375, 900 (the narrowest the panel gets beside the slot
// list: about 420px), 1024 and 1366:
// - 搜尋: result rows grow with their text; nothing in a row sticks out of it and no two rows overlap (a long name on
//   two lines once ran into the next row's 「i750・2 安全孔」).
// - 搜尋: when the panel is under 560px wide, the results and the item's details are one above the other, not squeezed
//   side by side (that made names two or three characters a line and the table head vertical).
// - 搜尋: 「裝備名稱或 ID」「裝等範圍」「職業」 are the same size.
// - 搜尋: one character says 「至少輸入 2 個字。」 (it once said nothing matched and to clear a filter).
// - 詳情: no table head is squeezed into a column of single characters. 推薦 is opened (no page error).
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
if (!chromePath) { console.error('bis-check-search-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-search-ui-'));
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
  const url = `http://127.0.0.1:${port}/bis-check.html?job=PLD&duty=cruiser&openGear=1`;
  // Runs in the page: open 手, search, look at the rows; 放入 the first so 詳情／推薦 have something; report.
  const SCRIPT = `(async()=>{
    const W=t=>new Promise(r=>setTimeout(r,t||300));
    const vis=s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length);
    const tab=async t=>{const b=vis('[data-gear-side-tab="'+t+'"]')[0];if(!b||b.disabled)return false;b.click();await W(400);return true};
    const out={};
    const slot=vis('[data-slot="手"]')[0];if(!slot)throw new Error('看不到「手」');slot.click();await W(500);
    out.search=await tab('search');
    const q=document.getElementById('gearQuery');q.value='禦';q.dispatchEvent(new Event('input',{bubbles:true}));await W(500);
    out.oneChar=(document.getElementById('gearChoices')?.innerText||'').trim();
    q.value='禦敵';q.dispatchEvent(new Event('input',{bubbles:true}));await W(800);
    const first=vis('#gearChoices .gear-choice')[0];first?.click();await W(400);
    const side=document.getElementById('gearSide').getBoundingClientRect();out.panelW=Math.round(side.width);
    // every row: its parts inside it, and it below the one before (the list scrolls, so look at all of them)
    const list=document.getElementById('gearChoices');const rows=[...list.querySelectorAll('.gear-choice')];out.rows=rows.length;out.bad=[];
    for(let i=0;i<rows.length;i++){const r=rows[i].getBoundingClientRect();
      for(const c of rows[i].querySelectorAll('b,small,img,.gear-icon')){if(!c.getClientRects().length)continue;const a=c.getBoundingClientRect();
        if(a.top<r.top-1||a.bottom>r.bottom+1){out.bad.push(i+': '+c.tagName+' 超出列');break}}
      if(i){const p=rows[i-1].getBoundingClientRect();if(Math.abs(p.left-r.left)<1&&p.bottom>r.top+1)out.bad.push(i+': 和上一列重疊')}}
    out.twoLine=rows.some(x=>{const b=x.querySelector('b');return b&&b.getClientRects().length>1});
    const ch=list.getBoundingClientRect(),hv=document.getElementById('gearHover').getBoundingClientRect();
    out.sideBySide=Math.abs(ch.top-hv.top)<4&&ch.width>0&&hv.width>0;out.listW=Math.round(ch.width);
    out.labels=['.gear-name-filter','#gearIlvlRange','.gear-filters>label:last-of-type'].map(s=>getComputedStyle(document.querySelector(s)).fontSize);
    const pick=vis('[data-pick-search]')[0];out.put=!!pick;pick?.click();await W(700);
    out.detail=await tab('detail');
    out.squeezed=vis('#gearSide th').filter(t=>{const r=t.getBoundingClientRect();return r.width<56&&r.height>48}).map(t=>t.textContent.trim());
    out.picks=await tab('picks');out.picksText=(document.getElementById('gearSide').innerText||'').length;
    out.docW=document.documentElement.scrollWidth;out.vw=innerWidth;
    return out;
  })()`;

  for (const [w, h] of [[375, 812], [900, 900], [1024, 900], [1366, 768]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(200);
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url });
    await Promise.race([loaded, sleep(30000)]);
    await evaluate('localStorage.clear();sessionStorage.clear();true');
    await send('Page.reload', { ignoreCache: true });
    let ready = false;
    for (let i = 0; i < 300 && !ready; i++) { await sleep(100); try { ready = await evaluate('!!document.querySelector(\'[data-slot="手"]\')&&document.querySelector(\'.gearcheck\')?.dataset.stage==="gear"'); } catch {} }
    assert.ok(ready, w + ': 頁面沒有載入到選裝備');
    const r = await evaluate(SCRIPT);
    assert.equal(r.oneChar, '至少輸入 2 個字。', w + ': 只打一個字時要說至少輸入 2 個字，不是「沒有符合」');
    assert.ok(r.search && r.rows > 8, w + ': 搜尋要有結果（' + r.rows + ' 列）');
    assert.deepEqual(r.bad, [], w + ': 清單列不重疊（每列的字都在列裡、列和列不疊）：' + r.bad.slice(0, 5).join('；'));
    if (r.panelW < 560) assert.ok(!r.sideBySide, w + ': 面板 ' + r.panelW + 'px 時清單和詳情要上下排，不並排');
    else assert.ok(r.listW >= 250, w + ': 並排時清單太窄（' + r.listW + 'px）');
    assert.equal(new Set(r.labels).size, 1, w + ': 三個篩選標籤要同字級：' + r.labels.join(' / '));
    assert.ok(r.put && r.detail, w + ': 放入後要能看「詳情」');
    assert.deepEqual(r.squeezed, [], w + ': 「詳情」表頭被擠成直排：' + r.squeezed.join('、'));
    assert.ok(r.picks && r.picksText > 20, w + ': 「推薦」要打得開');
    assert.ok(r.docW <= w, w + ': 頁面比螢幕寬（' + r.docW + '）');
    if (w === 900) assert.ok(r.panelW < 560, '900: 這個寬度面板要是最窄的情況（' + r.panelW + 'px）');
  }
  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('bis-check-search-ui: ok (375, 900, 1024, 1366: search rows grow and never overlap, list and details one above the other under 560px, the three filter labels one size, 詳情 head not squeezed, 推薦 opens)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
