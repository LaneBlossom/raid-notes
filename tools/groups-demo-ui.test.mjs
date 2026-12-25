// 固定團、揪團的示範頁，第一次來的玩家看到的樣子（走查 2026-12-20 C-6～C-9、S-7）：
// - 固定團「全團時間」1366：每格的時段字和綠條不重疊（綠條在字的下面）。
// - 固定團標題：團名已經有副本名時，旁邊不再寫一次副本名。
// - 固定團 375：表格不用橫向滑（內容寬 ≤ 可視寬）；上面有七天按鈕，至少 44px 高，字不被切掉；
//   點另一天，表格就換成那一天，而且一次只顯示一天。
// - 揪團建議場次：同一天、同副本、同一批人（同站位）的連續時段只列一張卡，不會兩張接著同樣的人。
// - 揪團「我的出團」：標「開打中」的場次，現在時間在它的時段內（不會凌晨一點就說 20:00 那場開打中）。
// - 同一頁的「我的這週」行事曆：副本寫中文名，不會只剩程式代號（例如 zelenia）。
// 頁面先用 build_site.py 組裝到暫存資料夾（設 SITE_DIR 就直接用那個資料夾，例如拿改前的版本確認會抓到錯）。
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let SITE = process.env.SITE_DIR ? resolve(process.env.SITE_DIR) : null, built = null;
if (!SITE) {
  built = mkdtempSync(join(tmpdir(), 'rn-groups-site-'));
  const py = process.platform === 'win32' ? 'python' : 'python3';
  const r = spawnSync(py, [join(ROOT, 'tools', 'build_site.py'), built], { cwd: ROOT, encoding: 'utf8', windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.status !== 0) { console.error('groups-demo-ui: 組裝失敗\n' + (r.stderr || r.stdout)); process.exit(1); }
  SITE = built;
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = resolve(SITE, '.' + p);
    if (!file.startsWith(SITE + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('groups-demo-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-groups-ui-'));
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
  if (built) try { rmSync(built, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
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
  const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); return () => listeners.set(method, listeners.get(method).filter(f => f !== fn)); };
  // 等某個事件，最多 ms；計時器一定清掉（2026-12-23 前用 sleep(30000) 賽跑，沒清掉的計時器讓 node 在測完後還多等 30 秒才結束）
  // 不需要等時用 .cancel() 收掉
  const event = (method, ms, what) => { let off, t, give; const p = Promise.race([new Promise(r => { off = on(method, r); give = r; }),
    new Promise((_, j) => { t = setTimeout(() => j(new Error(what + '：等了 ' + ms / 1000 + ' 秒還沒載入完')), ms); })]).finally(() => { off(); clearTimeout(t); });
    p.cancel = () => give(); return p; };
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
  const open = async (path, width, ready) => {
    const mobile = width < 768;
    await send('Emulation.setDeviceMetricsOverride', { width, height: mobile ? 812 : 900, deviceScaleFactor: 1, mobile });
    // 網址跟目前這頁只差 # 後面（或完全一樣）時，瀏覽器在同一頁裡跳，不會有新的「載入完成」：
    // Page.navigate 這時不回 loaderId，就不等（2026-12-23 前每次都白等滿 30 秒，check.py 負載下因此超過 180 秒）
    const loaded = event('Page.loadEventFired', 30000, path);
    const nav = await send('Page.navigate', { url: `http://127.0.0.1:${port}/${path}` });
    if (!nav.loaderId) loaded.cancel();
    await loaded;
    await evaluate('localStorage.clear();sessionStorage.clear();true');
    const again = event('Page.loadEventFired', 30000, path + '（清掉本機資料後重新整理）');
    await send('Page.reload', { ignoreCache: true });
    await again;
    let ok = false;
    for (let i = 0; i < 150 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} }
    assert.ok(ok, path + ' 沒有載入');
    await sleep(300);
  };

  // 固定團 1366：字和綠條不重疊；標題不重複副本名
  await open('sched.html?demo#t=t-necron', 1366, '!!document.querySelector("#wk .cell .on")');
  const wide = await evaluate(`(()=>{
    const bad=[];let n=0;
    for(const c of document.querySelectorAll('#wk .cell')){const on=c.querySelector('.on'),lb=c.querySelector('.lb');if(!on||!lb||!lb.textContent.trim())continue;n++;
      const r=document.createRange();r.selectNodeContents(lb);const t=r.getBoundingClientRect(),b=on.getBoundingClientRect();
      if(b.top<t.bottom-1&&b.bottom>t.top+1&&b.left<t.right&&b.right>t.left)bad.push(lb.textContent.trim());}
    const head=document.querySelector('#teamHead');const name=head?.querySelector('.tn-name')?.textContent.trim()||'';
    const raid=[...(head?.querySelectorAll('.tn-raid strong')||[])].map(e=>e.textContent.trim());
    return {n,bad,name,raid};
  })()`);
  assert.ok(wide.n > 20, '前提：全團時間有時段格（' + wide.n + '）');
  assert.deepEqual(wide.bad, [], '時段字和綠條重疊：' + wide.bad.slice(0, 5).join('、'));
  assert.ok(!wide.raid.some(r => r && wide.name.includes(r)), `標題「${wide.name}」旁邊又寫一次副本名：${wide.raid.join('、')}`);

  // 固定團 375：不用橫滑，一次看一天，用七天按鈕換
  await open('sched.html?demo#t=t-necron', 375, '!!document.querySelector("#wk .cell")');
  const phone = await evaluate(`(async()=>{
    const W=t=>new Promise(r=>setTimeout(r,t));
    const wrap=document.querySelector('.wkwrap');
    const shownDays=()=>[...new Set([...document.querySelectorAll('#wk .cell')].filter(e=>e.getClientRects().length).map(e=>e.closest('[data-k]')?.dataset.k??e.dataset.k??'?'))];
    const days=[...document.querySelectorAll('#wkDays button')].filter(b=>b.getClientRects().length);
    const out={scroll:[wrap.scrollWidth,wrap.clientWidth],buttons:days.length,short:days.filter(b=>b.getBoundingClientRect().height<44).length,
      cut:days.filter(b=>b.scrollWidth>b.clientWidth+3).map(b=>b.innerText.replace(/\\n/g,' ')),before:shownDays()};
    const other=days.find(b=>b.getAttribute('aria-pressed')!=='true');
    if(other){other.click();await W(200);out.picked=other.dataset.wkday;out.after=shownDays();out.pressed=other.getAttribute('aria-pressed');}
    return out;
  })()`);
  assert.ok(phone.scroll[0] <= phone.scroll[1] + 1, `手機全團時間要橫向滑才看得完（內容 ${phone.scroll[0]}、可視 ${phone.scroll[1]}）`);
  assert.equal(phone.buttons, 7, '手機要有七天按鈕');
  assert.equal(phone.short, 0, '七天按鈕要至少 44px 高');
  assert.deepEqual(phone.cut, [], '七天按鈕的字被切掉：' + phone.cut.join('、'));
  assert.equal(phone.before.length, 1, '手機一次只顯示一天：' + phone.before.join(','));
  assert.deepEqual(phone.after, [phone.picked], '點另一天，表格要換成那一天');
  assert.equal(phone.pressed, 'true', '點到的那天要標成選取');

  // 揪團建議場次：同一批人的連續時段不分成兩張卡
  await open('pool.html?demo#g=g1', 1366, '!!document.querySelector("#sugg .ses")');
  const sugg = await evaluate(`(async()=>{
    const W=t=>new Promise(r=>setTimeout(r,t));
    for(const id of ['more','moreShort']){const b=document.getElementById(id);if(b&&b.getAttribute('aria-expanded')!=='true'){b.click();await W(200)}}
    return [...document.querySelectorAll('#sugg .ses, #short .ses')].map(c=>({when:c.querySelector('.when')?.textContent.trim(),rn:c.querySelector('.rn')?.textContent.trim(),
      lu:[...c.querySelectorAll('.lu > *')].map(s=>s.textContent.replace(/\\s+/g,' ').trim()).join('|')}));
  })()`);
  assert.ok(sugg.length >= 3, '前提：示範群組有建議場次（' + sugg.length + '）');
  const span = w => { const m = /^(.*?)\s*(\d\d):(\d\d)[–-](\d\d):(\d\d)$/.exec(w || ''); return m && { day: m[1], from: +m[2] * 60 + +m[3], to: +m[4] * 60 + +m[5] }; };
  const twins = [];
  for (const a of sugg) for (const b of sugg) {
    const x = span(a.when), y = span(b.when);
    if (a !== b && x && y && x.day === y.day && x.to === y.from && a.rn === b.rn && a.lu === b.lu) twins.push(a.when + ' ＋ ' + b.when);
  }
  assert.deepEqual(twins, [], '同一批人的連續時段列成兩張卡：' + twins.join('；'));

  // 揪團「我的出團」：開打中的場次，現在時間在它的時段內；我的這週不出現副本代號（代號從頁面的 RAIDS 表讀）
  const raidIds = [...readFileSync(join(SITE, 'pool.html'), 'utf8').matchAll(/\['([a-z0-9]+)','(?:\d+\.\d+|幻)','/g)].map(m => m[1]);
  assert.ok(raidIds.length > 20 && raidIds.includes('zelenia'), '前提：讀得到揪團的副本代號（' + raidIds.length + '）');
  // 時鐘固定下來，不看現在幾點：白天一次、快午夜一次（23:30 開打的場次會跨到隔天，2026-12-22 晚上這段曾讀不到時段）
  const taipeiToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
  for (const clock of ['14:10', '23:30']) {
    const pin = Date.parse(`${taipeiToday}T${clock}:00+08:00`);
    const { identifier: clockScript } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const R=Date,off=${pin}-R.now();class D extends R{constructor(...a){super(...(a.length?a:[R.now()+off]))}static now(){return R.now()+off}}window.Date=D})()` });
    await open('pool.html?demo&outings', 1366, '!!document.querySelector(".out-row")');
    const live = await evaluate(`(()=>{
      const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
      const g=t=>p.find(x=>x.type===t).value;
      const ids=${JSON.stringify(raidIds)},cal=[...document.querySelectorAll('.mywk .ev')].map(e=>e.textContent);
      return {ids:cal.flatMap(t=>ids.filter(id=>t.split(/[^a-z0-9]+/).includes(id)).map(id=>id+'：'+t.trim())),cal:cal.length,
        now:{md:+g('month')+'/'+ +g('day'),m:+g('hour')*60+ +g('minute')},rows:[...document.querySelectorAll('.out-row')].filter(r=>/開打中/.test(r.querySelector('.out-tag')?.textContent||'')).map(r=>r.querySelector('small')?.textContent||'')};
    })()`);
    assert.ok(live.rows.length >= 1, '前提：示範有一場開打中（' + clock + '）');
    assert.ok(live.cal >= 1, '前提：我的這週有行程');
    assert.deepEqual(live.ids, [], '我的這週把副本寫成程式代號：' + live.ids.join('；'));
    for (const row of live.rows) {
      // 全站的時段寫法（mywk.py 的 TZ.range）：「週二 12/22 22:30–23:30」，跨日時結尾帶星期：「週二 12/22 23:30–週三 01:30」
      const m = /週([日一二三四五六])\s+(\d+\/\d+)\s+(\d\d):(\d\d)[–-](?:週([日一二三四五六])\s+)?(\d\d):(\d\d)/.exec(row);
      assert.ok(m, '讀不到開打中的時段：' + row);
      const WDS = '日一二三四五六', next = m[5] !== undefined;
      assert.ok(!next || WDS.indexOf(m[5]) === (WDS.indexOf(m[1]) + 1) % 7, '跨日的結尾不是隔天：' + row);
      const from = +m[3] * 60 + +m[4], to = +m[6] * 60 + +m[7] + (next ? 1440 : 0);
      assert.ok(m[2] === live.now.md && from <= live.now.m && live.now.m < to, `現在 ${live.now.md} ${Math.floor(live.now.m / 60)}:${String(live.now.m % 60).padStart(2, '0')}，卻把「${row}」標成開打中`);
    }
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clockScript });
  }

  assert.deepEqual(pageErrors, [], '頁面有 JS 錯誤：' + pageErrors.join('｜'));
  console.log(`groups-demo-ui: ok (clock pinned 14:10 and 23:30; sched ${wide.n} cells: text above the bar, title without the raid twice; 375: one day at a time, 7 day buttons, no sideways scroll; pool ${sugg.length} suggestions, no back-to-back twins; 開打中 is now, 我的這週 names the raid)`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
