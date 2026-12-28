// 換裝建議 (bis-quick.html) in a real browser, 1366 and 375, light and dark, the way a visitor uses it:
// - empty: the three steps, one drop zone, the target named; a file that is not a character window → 辨識失敗 on the page
// - the friend's two screenshots (.ocr-runs/friend-20261221, not in git; skipped without them): the full window on
//   中重量級零式 PLD (job not readable → confirm; half the slots checked → 待確認 lists the rest; 繼續確認; 帶入), the same
//   gear on 絕亞, the cropped one dropped on the drop zone; each card equal to M.nearBis for that set and target
// - 到配裝比較: the same two sets on 配裝比較, the handoff key gone, from=quick off the address, an old key ignored;
//   nothing written to rn.biscmp.* by this page
// - card states: 和目標一樣, 已經是最好, 已經比目標高; a duty and job without 本站建議配裝 says so
// - the targets are the site's own sets only (畢業／平衡／開荒 per GCD tier, never an outside table's set; no 開荒 where the
//   tier has none); the default is the set 我的裝備 can finish today; 選目標 → 換好了 → 取消 on 絕亞白魔 and 零式騎士, and the
//   two sets to 配裝比較 and back
// - every control 44 px or more, no sideways scroll, the bar's menus one row each, at both widths and both schemes
// SHOTS=<folder>: screenshots of each state there.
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
if (!chromePath) { console.error('bis-quick-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-quick-ui-'));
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
  // QUICK_ONE=1: 1366 light only (for checking a deliberate break quickly).
  const VIEWS = process.env.QUICK_ONE ? [[1366, 900]] : [[1366, 900], [375, 812]], SCHEMES = process.env.QUICK_ONE ? [false] : [false, true];
  const READY = '!!window.BisQuick&&!document.getElementById("bisLoad")&&!document.querySelector("[data-bq-state=loading]")';
  const fresh = async (w, h, dark, q) => {
    await go(w, h, dark, 'bis-quick.html?' + q, READY);
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
    await go(w, h, dark, 'bis-quick.html?' + q, READY);
  };
  const shots = process.env.SHOTS || '';
  const shoot = async name => {
    if (!shots) return;
    const hgt = await evaluate('Math.min(document.documentElement.scrollHeight,5000)');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: await evaluate('innerWidth'), height: hgt, scale: 1 } });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(shots, name + '.png'), Buffer.from(data, 'base64'));
  };
  // Every control a finger can reach is at least 44 px tall (inline links inside a sentence are exempt), nothing is wider
  // than the screen, and the bar's two menus are each one row at 375.
  const layout = n => evaluate(`(()=>{const bad=[];
    for(const e of document.querySelectorAll('#bisQuick button,#bisQuick select,#bisQuick .btn,#bisQuick summary,#photoMount dialog[open] .bcp-btn,#photoMount dialog[open] .bcp-pick')){
      const r=e.getBoundingClientRect();if(!r.width||e.closest('[hidden]'))continue;if(r.height<43.5)bad.push((e.textContent||e.id||e.tagName).trim().slice(0,20)+' '+Math.round(r.height))}
    const over=document.documentElement.scrollWidth>innerWidth+1;
    const sel=[...document.querySelectorAll('#bqBar select')].map(x=>Math.round(x.getBoundingClientRect().height));
    return {bad,over,sw:document.documentElement.scrollWidth,iw:innerWidth,sel}})()`).then(r => {
      assert.deepEqual(r.bad, [], n + '：觸控目標要至少 44 px：' + JSON.stringify(r.bad));
      assert.ok(!r.over, n + '：沒有橫向捲動（' + r.sw + ' > ' + r.iw + '）');
      assert.ok(r.sel.every(x => x >= 44 && x < 60), n + '：副本、職業選單各一行：' + r.sel);
    });
  const stateOf = () => evaluate(`document.querySelector('[data-bq-state]')?.dataset.bqState||(document.querySelector('#nearPlan:not([hidden]) h2')?'card':'')`);
  // The card on this page is the real answer: the same as M.nearBis for 我的裝備 against the target, today and weeks.
  const cardMatches = n => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));
    for(let i=0;i<600&&!(BisQuick.state().near.res.today&&BisQuick.state().near.res.weeks);i++)await W(100);
    const q=BisQuick.state(),M=BisQuick.M,meal=q.meal,r=M.nearBis(q.duty,q.job,meal,q.mine,q.target.pieces,{mode:'today'});
    const got=q.near.res.today,h=document.querySelector('#nearPlan');
    return {state:r.state,got:got?.state,after:r.after?.toFixed(2),gotAfter:got?.after?.toFixed(2),now:r.now?.toFixed(2),gotNow:got?.now?.toFixed(2),
      steps:(r.steps||[]).map(s=>s.k).join(),gotSteps:(got?.steps||[]).map(s=>s.k).join(),left:(r.left||[]).map(s=>s.k).join(),gotLeft:(got?.left||[]).map(s=>s.k).join(),
      boxes:[...document.querySelectorAll('#bisQuick .ic')].map(e=>{const i=e.tagName==='IMG'?e:e.querySelector('img');return {t:e.textContent.trim(),img:i?(i.complete&&i.naturalWidth>0?'loaded':'pending'):'none'}}),
      apply:!!h.querySelector('[data-act=nearApply]'),more:!!h.querySelector('.nb-more'),rows:h.querySelectorAll('li').length,
      text:h.textContent}})()`).then(r => {
      assert.equal(r.got, r.state, n + '：小卡的狀態和 nearBis 一樣');
      assert.equal(r.gotNow, r.now, n + '：目前 %');
      if (r.state === 'plan') { assert.equal(r.gotAfter, r.after, n + '：換完 %'); assert.equal(r.gotSteps, r.steps, n + '：要做的事'); }
      assert.equal(r.gotLeft, r.left, n + '：剩下的格子');
      // No empty box anywhere on the page: each icon shows the slot's first character unless its image has loaded.
      const empty = r.boxes.filter(b => !b.t && b.img !== 'loaded');
      assert.ok(r.boxes.length && !empty.length, n + '：整頁沒有空方框：' + JSON.stringify(empty.slice(0, 3)) + '／' + r.boxes.length);
      assert.ok(!/；鑲 |；換 \d/.test(r.text), n + '：魔晶石不接在取得方式後面（自己一行，前面寫「魔晶石」）');
      assert.ok(!r.apply && !r.more, n + '：這頁沒有「照這套換」和「目標還能再提高」（一套裝備，沒有左右兩邊）');
      assert.ok(!/下面的逐格對照|下面差異表|這格不換/.test(r.text), n + '：不提到這頁沒有的逐格對照');
      return r;
    });
  const shot = async (file) => {
    const b64 = readFileSync(file).toString('base64'), type = extname(file) === '.webp' ? 'image/webp' : 'image/png';
    return evaluate(`(async()=>{const input=document.getElementById('bqFile');
      const f=new File([Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0))],'shot',{type:'${type}'});
      const dt=new DataTransfer();dt.items.add(f);input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      const W=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<1200;i++){const p=BisComparePhoto.state();if(p&&!p.busy&&(p.gate||p.layout||p.msg))break;await W(50)}
      let p0=BisComparePhoto.state();if(p0?.gate&&!p0.gate.detected){document.querySelector('#photoMount [data-ph=trustJob]')?.click();for(let i=0;i<1200;i++){const p=BisComparePhoto.state();if(p&&!p.busy&&p.layout&&!p.gate)break;await W(50)}}
      await W(600);const q=BisQuick.state(),p=BisComparePhoto.state(),dlg=document.querySelector('#photoMount dialog');
      return {open:!!dlg?.open,msg:p?.msg,gate:!!p?.gate,reading:q.reading,full:q.full,missing:q.missing,page:document.querySelector('[data-bq-state]')?.dataset.bqState||'',pending:dlg?.querySelector('.bcp-metrics')?.textContent||''}})()`);
  };
  // In the panel, as a user does it: each slot still to check, the first candidate (after the masked pass), then 帶入.
  const pickAll = () => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),dlg=document.querySelector('#photoMount dialog'),picked={};
    for(let n=0;n<20;n++){
      for(let i=0;i<200&&dlg.querySelector('.bcp-slot [role=status]');i++)await W(50);
      const head=dlg.querySelector('.bcp-slot h3')?.textContent,b=dlg.querySelector('.bcp-slot .bcp-pick:not(:disabled)');
      if(!head||!b)break;picked[head]=b.querySelector('b').textContent;b.click();await W(80);
    }
    const ap=dlg.querySelector('[data-ph=apply]');const label=ap?.textContent;ap?.click();await W(400);
    for(let i=0;i<300&&!document.querySelector('#nearPlan h2')&&!document.querySelector('[data-bq-state]');i++)await W(100);
    return {picked,label,open:dlg.open,full:BisQuick.state().full,page:document.querySelector('[data-bq-state]')?.dataset.bqState||''}})()`);
  const FR = join(ROOT, '.ocr-runs', 'friend-20261221');
  const CROP = join(FR, '1-cropped-grid-misaligned.png'), FULL = join(FR, '2-full-window-legs-wrong.webp');
  const friend = existsSync(CROP) && existsSync(FULL);
  const { mkdtempSync: mk } = await import('node:fs');

  let friendBuild = null;
  for (const [w, h] of VIEWS) for (const dark of SCHEMES) {
    const n = w + (dark ? ' 深色' : ' 淺色');
    // 1. Empty: the three steps, one drop zone, 選擇截圖; the target named.
    await fresh(w, h, dark, 'duty=cruiser&job=PLD');
    const e = await evaluate(`({st:document.querySelector('[data-bq-state]')?.dataset.bqState,steps:document.querySelector('.bq-steps')?.textContent,tgt:document.getElementById('bqTarget').textContent,card:!document.getElementById('nearPlan').hidden,cmp:document.getElementById('bqToCmp')?.getAttribute('href'),cmps:[...document.querySelectorAll('#bisQuick a[href^="bis-compare.html"],.bq-page a[href^="bis-compare.html"]')].filter(a=>a.checkVisibility()&&!a.closest("nav.bis-pages")).length,
      nav:[...document.querySelectorAll('.gn-bis-a b,.gn-dteam b')].map(x=>x.textContent).slice(0,1)})`);
    assert.equal(e.st, 'empty', n + '：一開始是空白狀態');
    assert.equal(e.steps, '1 選副本和職業→2 放截圖→3 看結果', n + '：空白狀態有三步');
    assert.ok(/^目標：GCD \d\.\d\d・畢業（本站建議配裝・繁中服 [\d.]+・含.+算）・還沒放截圖，先用原表 GCD 的畢業。/.test(e.tgt), n + '：寫出目標是哪一套：' + e.tgt);
    assert.ok(!e.card, n + '：還沒有截圖就沒有小卡');
    assert.equal(e.cmp, 'bis-compare.html?duty=cruiser&job=PLD', n + '：還沒放截圖也有到逐格比較，帶同一個副本和職業');
    assert.equal(e.cmps, 1, n + '：這頁只有一個到逐格比較');
    if (w === 1366 && !dark) {
      // The targets are the site's own sets, all of them and nothing else (站主 2026-12-23: outside tables are for checking
      // our answers): for every duty and job, one row per tier's 畢業, 平衡 when it is not the 畢業, 開荒 when the tier has
      // one that is not the 畢業 (none for an ultimate whose 開荒 is not worked out yet), each read back from bis-own as
      // packed; without a screenshot the target is the 畢業 at the original table's GCD.
      const tg = await evaluate(`(async()=>{const core=BisQuick.core,M=BisQuick.M,bad=[];let n=0,rows=0;const prog={};
        for(const d of Object.keys(RNBisOwn.has))await RNBisOwn.load(d);
        for(const d of Object.keys(core.duties))for(const j of Object.keys(core.profiles)){
          const own=RNBisOwn.duties[d]?.jobs?.[j],R=BisQuick.rowsOf(d,j),t=BisQuick.targetOf(d,j);n++;
          if(!own){if(!t.none)bad.push(d+j+':a target without 本站建議');continue}
          const want=[];own.tiers.forEach((x,ti)=>{want.push(ti+':g');if(x.b)want.push(ti+':b');if(x.p&&x.p!=='g')want.push(ti+':p')});
          const got=R.map(r=>r.i);rows+=got.length;prog[d]=(prog[d]||0)+got.filter(i=>i.endsWith(':p')).length;
          if(got.join()!==want.join())bad.push(d+j+':rows '+got.join()+' / '+want.join());
          const c=M.ctx(d,j,null);
          for(const r of R){const x=own.tiers[r.ti],p=r.v==='g'?x.g:r.v==='b'?x.b:x.p,b=c.hydrateBuild({v:1,tv:RNBisOwn.tv,d,j,n:'x',g:'author',c:x.gcd,p});
            if(!b||M.pieceSig(c,b.pieces)!==M.pieceSig(c,r.pieces))bad.push(d+j+r.i+':pieces')}
          const shownBase=R.some(r=>r.tier&&r.v==='g'&&r.gcdT===own.base);
          if(t.none||t.deciding||t.v!=='g'||shownBase&&t.gcdT!==own.base)bad.push(d+j+':default '+(t.none?'none':t.i))
        }
        return {bad,n,rows,prog}})()`);
      assert.deepEqual(tg.bad, [], '目標只有本站建議配裝，每檔的畢業／平衡／開荒都在、沒有多的；沒有截圖時是原表 GCD 的畢業：' + tg.bad.slice(0, 8).join(' '));
      assert.ok(tg.n >= 140 && tg.rows > tg.n * 2, '目標檢查有涵蓋每個副本和職業：' + JSON.stringify(tg));
      // (Rows match the packed tiers exactly above, so a tier without 開荒 has no 開荒 card.) Engine 5: every duty has 開荒.
      assert.ok(Object.values(tg.prog).length === 7 && Object.values(tg.prog).every(n => n > 0), '七個副本都有開荒卡：' + JSON.stringify(tg.prog));
    }
    await layout(n + ' 空白'); await shoot('quick-empty-' + w + (dark ? '-dark' : '-light'));
    // 2. A file that is not a character window: 辨識失敗, with the reason, 換一張圖 and the way to 配裝比較.
    const blank = join(mk(join(tmpdir(), 'rn-quick-blank-')), 'blank.png');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(blank, Buffer.from(await evaluate(`(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#345';x.fillRect(0,0,640,480);return c.toDataURL('image/png').split(',')[1]})()`), 'base64'));
    const f = await shot(blank);
    assert.ok(f.open && /沒找到裝備視窗/.test(f.msg), n + '：空白圖在面板裡說沒找到裝備視窗：' + JSON.stringify(f));
    assert.ok(/逐格比較/.test(f.msg) && !/「手動選裝」。$/.test(f.msg), n + '：面板指到逐格比較（這頁沒有手動選裝）：' + f.msg);
    await evaluate(`(async()=>{document.querySelector('#photoMount dialog').close();await new Promise(r=>setTimeout(r,150));return true})()`);
    const fl = await evaluate(`({st:document.querySelector('[data-bq-state]')?.dataset.bqState,text:document.querySelector('[data-bq-state]')?.textContent,focus:document.activeElement?.dataset?.bqState||''})`);
    assert.equal(fl.st, 'failed', n + '：關掉面板後頁面是辨識失敗狀態');
    assert.ok(/沒找到裝備視窗/.test(fl.text) && /換一張圖/.test(fl.text) && /按 C 打開角色視窗/.test(fl.text), n + '：說原因和怎麼截：' + fl.text);
    assert.equal(fl.focus, 'failed', n + '：焦點回到說明');
    await layout(n + ' 失敗'); await shoot('quick-failed-' + w + (dark ? '-dark' : '-light'));
    if (!friend) { console.log('  （沒有朋友的兩張截圖：略過截圖流程）'); continue; }
    // 3. The friend's full window, a savage case (cruiser PLD): job not readable → confirm; every slot to check → close
    //    halfway: 待確認 lists the slots; 繼續確認 reopens; pick the rest; 帶入 → the card.
    await fresh(w, h, dark, 'duty=cruiser&job=PLD');
    // The screenshot is read for real at 1366 light and 375 dark; the other two put the set read the first time through
    // the panel's own host call (put), to stay inside check.py's time per test.
    const real = !friendBuild || (w === 1366 && !dark) || (w === 375 && dark);
    let half;
    if (real) {
      const r1 = await shot(FULL);
      assert.ok(r1.open && r1.page === 'reading', n + '：讀圖時頁面說正在讀：' + JSON.stringify(r1));
      half = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),dlg=document.querySelector('#photoMount dialog');
        for(let k=0;k<6;k++){for(let i=0;i<200&&dlg.querySelector('.bcp-slot [role=status]');i++)await W(50);dlg.querySelector('.bcp-slot .bcp-pick:not(:disabled)')?.click();await W(80)}
        dlg.querySelector('[data-ph=apply]').click();await W(300);
        const box=document.querySelector('[data-bq-state]');return {open:dlg.open,st:box?.dataset.bqState,text:box?.textContent,missing:BisQuick.state().missing,card:!document.getElementById('nearPlan').hidden}})()`);
    } else {
      half = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
        const all=c.hydrateBuild(${JSON.stringify(friendBuild)}).pieces,p={};c.slots.slice(0,6).forEach(k=>{p[k]=all[k]});BisCompareHost.put('L',p,'截圖裝備');await W(200);
        const box=document.querySelector('[data-bq-state]');return {st:box?.dataset.bqState,text:box?.textContent,missing:BisQuick.state().missing,card:!document.getElementById('nearPlan').hidden}})()`);
    }
    assert.equal(half.st, 'pending', n + '：只確認一半就帶入：頁面是待確認：' + JSON.stringify(half));
    assert.ok(half.missing.length === 6 && half.missing.every(k => half.text.includes(k)), n + '：列出還沒確認的 6 格：' + half.text);
    assert.ok(half.text.includes('還有 6 格沒確認'), n + '：標題寫還有 6 格：' + half.text);
    assert.ok(!half.card, n + '：沒確認完不出小卡');
    await layout(n + ' 待確認'); await shoot('quick-pending-' + w + (dark ? '-dark' : '-light'));
    if (real) {
      await evaluate(`document.querySelector('[data-bq=check]').click();true`);
      const r2 = await pickAll();
      assert.ok(!r2.open && r2.full, n + '：確認完帶入後面板關掉、12 格都有：' + JSON.stringify(r2));
      if (!friendBuild) friendBuild = await evaluate(`(()=>{const q=BisQuick.state(),M=BisQuick.M;return M.toBuild(M.ctx(q.duty,q.job,q.meal),q.mine,'截圖裝備')})()`);
    } else {
      await evaluate(`(()=>{const q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);BisCompareHost.put('L',c.hydrateBuild(${JSON.stringify(friendBuild)}).pieces,'截圖裝備');return true})()`);
    }
    const c1 = await cardMatches(n + ' 零式 朋友完整視窗');
    await evaluate(`document.querySelector('#nearPlan .nb-left')?.setAttribute('open','');scrollTo(0,0);true`);
    await layout(n + ' 結果'); await shoot('quick-result-cruiser-' + w + (dark ? '-dark' : '-light'));
    // The panel switches the job when the screenshot shows another one (setContext): 我的裝備 is that job's (none
    // yet for 戰士), and back on 騎士 the set read here comes back.
    if (w === 1366 && !dark) {
      const sw = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),before=BisQuick.state().mine;BisCompareHost.setContext(null,'WAR','已切到戰士');await W(100);
        const war={job:BisQuick.state().job,mine:BisQuick.state().mine,sel:document.getElementById('bqJob').value,st:document.querySelector('[data-bq-state]')?.dataset.bqState};
        BisCompareHost.setContext(null,'PLD','已切回騎士');await W(100);const q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
        return {war,back:q.job,same:M.pieceSig(c,q.mine)===M.pieceSig(c,before)}})()`);
      assert.ok(sw.war.job === 'WAR' && sw.war.sel === 'WAR' && sw.war.mine === null && sw.war.st === 'empty', '截圖面板切到戰士：我的裝備是戰士的（還沒有）：' + JSON.stringify(sw.war));
      assert.ok(sw.back === 'PLD' && sw.same, '切回騎士：剛才那套還在');
    }
    // 4. The same gear, an ultimate (tea): the same set syncs down; the target is tea's built-in set.
    await evaluate(`localStorage.setItem('rn.biscmp.foodOff.tea.PLD','true');true`);
    await evaluate(`(()=>{const s=document.getElementById('bqDuty');s.value='tea';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    const t = await evaluate(`({tgt:document.getElementById('bqTarget').textContent,full:BisQuick.state().full,duty:BisQuick.state().duty})`);
    assert.ok(t.full && t.duty === 'tea' && /^目標：/.test(t.tgt), n + '：換到絕亞：同一套裝備，目標換成絕亞的：' + JSON.stringify(t));
    assert.equal(await evaluate('BisQuick.state().meal'), null, n + '：逐格比較關了食物，這頁也不算食物');
    await cardMatches(n + ' 絕亞 朋友完整視窗');
    await shoot('quick-result-tea-' + w + (dark ? '-dark' : '-light'));
    // 5. To 配裝比較: the same two sets, once; nothing of this page in 配裝比較's storage before it arrives.
    const before = await evaluate(`(()=>{const q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
      return {L:M.pieceSig(c,q.mine),R:M.pieceSig(c,q.target.pieces),name:BisQuick.core.profiles[q.job].name+' '+q.target.gcdT+'・'+M.ownWords(q.duty)[q.target.v].name+'（本站建議）',cmpKeys:Object.keys(localStorage).filter(k=>k.startsWith('rn.biscmp.')&&!/^rn\.biscmp\.(meal|foodOff)\./.test(k)).length,key:sessionStorage.getItem('rn.bisquick.handoff'),big:document.querySelector('#nearPlan .nb-big')?.textContent,href:document.getElementById('bqToCmp').getAttribute('href')}})()`);
    assert.equal(before.cmpKeys, 0, n + '：我該換什麼沒有寫進逐格比較的 rn.biscmp.*');
    assert.equal(before.href, 'bis-compare.html?duty=tea&job=PLD', n + '：連結帶副本、職業（新分頁打開時就是一般的逐格比較）');
    assert.equal(before.key, null, n + '：按之前不寫交接資料');
    const nav = new Promise(r => on('Page.loadEventFired', r));
    await evaluate(`document.getElementById('bqToCmp').click();true`);
    await Promise.race([nav, sleep(30000)]);
    let arrived = false;for (let i = 0; i < 300 && !arrived; i++) { await sleep(100); try { arrived = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")'); } catch {} }
    assert.ok(arrived, n + '：逐格比較打開了');
    const after = await evaluate(`(()=>{const s=BisCompareHost.state(),M=BisCompareHost.model;return {duty:s.duty,job:s.job,L:M.pieceSig(s.ctx,s.L.pieces),R:M.pieceSig(s.ctx,s.R.pieces),Lname:s.L.name,Rname:s.R.name,Rkind:s.R.kind,
      key:sessionStorage.getItem('rn.bisquick.handoff'),url:location.search,quick:document.querySelector('nav.bis-pages a[data-page="bis-quick.html"]')?.getAttribute('href'),msg:document.body.textContent.includes('已帶入「我該換什麼」的那套')}})()`);
    assert.equal(after.duty + after.job, 'teaPLD', n + '：逐格比較是同一個副本和職業');
    assert.equal(after.L, before.L, n + '：左邊是同一套截圖裝備');
    assert.equal(after.R, before.R, n + '：右邊是同一個目標');
    assert.ok(after.Rname === before.name && after.Rkind === 'preset', n + '：右邊顯示成本站建議「' + before.name + '」：' + after.Rname + ' ' + after.Rkind);
    assert.equal(after.key, null, n + '：交接資料讀完就清掉');
    assert.equal(after.url, '?duty=tea&job=PLD', n + '：網址拿掉 from=quick（重新整理不會再帶一次）');
    assert.ok(after.msg, n + '：說已帶入，可以復原');
    after.big = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),x=()=>document.querySelector('#nearPlan .nb-line')?.textContent||'';
      for(let i=0;i<300&&!/→/.test(x());i++)await W(100);return x()})()`);
    const pcts = t => (t.match(/\d+\.\d\d%/g) || []).slice(0, 2).join(' → ');
    assert.equal(pcts(after.big), pcts(before.big), n + '：逐格比較那一行的數字和我該換什麼一樣（同一套、同樣不算食物）：' + JSON.stringify([before.big, after.big]));
    await evaluate('scrollTo(0,0);true'); await shoot('compare-from-quick-' + w + (dark ? '-dark' : '-light'));
    // 復原 brings back the two sides from before (empty for a first visit: the first look did not run first).
    const undo = await evaluate(`(async()=>{[...document.querySelectorAll('.undoB')].find(b=>b.checkVisibility()).click();await new Promise(r=>setTimeout(r,200));const s=BisCompareHost.state();return {L:!!s.L,R:!!s.R}})()`);
    assert.deepEqual(undo, { L: false, R: false }, n + '：按「上一步」回到原本（第一次來是空的）的兩邊');
    assert.equal(after.quick, 'bis-quick.html?duty=tea&job=PLD', n + '：逐格比較上面那排的「我該換什麼」帶同一個副本和職業');
    // A reload of 配裝比較 does not put the sets in again (the key is gone), and an old or other-job key is ignored.
    await evaluate(`sessionStorage.setItem('rn.bisquick.handoff',JSON.stringify({v:1,at:Date.now()-11*60*1000,duty:'tea',job:'PLD',cur:{},tgt:{}}));true`);
    await go(w, h, dark, 'bis-compare.html?duty=tea&job=PLD&from=quick', '!!window.BisCompareHost&&!document.getElementById("bisLoad")');
    const old = await evaluate(`({key:sessionStorage.getItem('rn.bisquick.handoff'),msg:document.body.textContent.includes('已帶入「我該換什麼」的那套')||document.body.textContent.includes('「我該換什麼」帶過來的裝備讀不出來')})`);
    assert.ok(old.key === null && !old.msg, n + '：超過十分鐘的交接資料不帶入，也清掉');
    if (w === 375 || dark) continue;
    // 6. The friend's cropped screenshot, through the drop zone (drag and drop), cruiser PLD.
    await fresh(w, h, dark, 'duty=cruiser&job=PLD');
    const b64 = readFileSync(CROP).toString('base64');
    await evaluate(`(()=>{const f=new File([Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0))],'crop.png',{type:'image/png'}),dt=new DataTransfer();dt.items.add(f);
      document.getElementById('bqDrop').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));return true})()`);
    const dr = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<1200;i++){const p=BisComparePhoto.state();if(p&&!p.busy&&(p.gate||p.layout||p.msg))break;await W(50)}
      const p=BisComparePhoto.state();if(p?.gate&&!p.gate.detected){document.querySelector('#photoMount [data-ph=trustJob]').click();for(let i=0;i<1200;i++){const q=BisComparePhoto.state();if(q&&!q.busy&&q.layout&&!q.gate)break;await W(50)}}
      return {layout:!!BisComparePhoto.state().layout,title:document.getElementById('bcpTitle')?.textContent}})()`);
    assert.ok(dr.layout && dr.title === '我的裝備：截圖辨識', n + '：拖進來的圖直接開始辨識：' + JSON.stringify(dr));
    const r3 = await pickAll();
    assert.ok(r3.full && r3.label === '帶入我的裝備（12 件）', n + '：裁切圖也能帶入 12 格：' + JSON.stringify(r3));
    await cardMatches(n + ' 零式 朋友裁切圖');
  }
  // 7. Card states without a screenshot (put through the panel's host, as the panel does): 已經和目標一樣, 已經是最好,
  //    已經比目標高; and a duty with no built-in set.
  for (const [w, h] of VIEWS) for (const dark of SCHEMES) {
    const n = w + (dark ? ' 深色' : ' 淺色'), sfx = '-' + w + (dark ? '-dark' : '-light');
    await fresh(w, h, dark, 'duty=tea&job=PLD');
    // The target stays the one the page opened on (as if chosen), so the screenshot set does not move it.
    await evaluate(`localStorage.setItem('rn.bisquick.goal.tea.PLD',JSON.stringify(BisQuick.state().target.i));true`);
    const st = async (pieces, want, label) => {
      const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));${pieces};BisCompareHost.put('L',p,'截圖裝備');
        for(let i=0;i<600&&(!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);await W(200);scrollTo(0,0);
        return {h2:document.querySelector('#nearPlan h2')?.textContent,why:document.querySelector('#nearPlan .nb-why')?.textContent||'',go:!!document.getElementById('bqToCmp')}})()`);
      assert.ok(want.test(r.h2 + '｜' + r.why), n + ' ' + label + '：' + JSON.stringify(r));
      assert.ok(r.go, n + ' ' + label + '：還是可以到逐格比較看細節');
      await layout(n + ' ' + label);
    };
    const all = `const q=BisQuick.state(),M=BisQuick.M,core=BisQuick.core,c=M.ctx(q.duty,q.job,q.meal),sets=(core.presetsFor(q.duty)[q.job]||[]).map((x,i)=>core.context({duty:q.duty,job:q.job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true})?.pieces).filter(x=>x&&M.full(c,x));`;
    await st(`${all}const p=M.clonePieces(q.target.pieces);`, /^已經和目標一樣/, '和目標一樣'); await shoot('quick-same' + sfx);
    await st(`${all}const p=sets.find(x=>M.pieceSig(c,x)!==M.pieceSig(c,q.target.pieces)&&M.nearBis(q.duty,q.job,q.meal,x,q.target.pieces,{mode:'today'}).state==='best');`, /目前已經是今天能拿到的最好配置/, '已經是最好');
    await shoot('quick-best' + sfx);
    await evaluate(`(async()=>{await RNBisOwn.load('ucob');delete RNBisOwn.duties.ucob.jobs.PLD;const s=document.getElementById('bqDuty');s.value='ucob';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    const np = await evaluate(`({st:document.querySelector('[data-bq-state]')?.dataset.bqState,text:document.querySelector('[data-bq-state]')?.textContent,card:!document.getElementById('nearPlan').hidden,tgt:document.getElementById('bqTarget').textContent,go:!!document.getElementById('bqToCmp'),link:document.querySelector('[data-bq-state] a')?.getAttribute('href')})`);
    assert.equal(np.st, 'nopreset', n + '：沒有內建 BiS 的副本：說明狀態');
    assert.ok(/絕巴哈・騎士 還沒有本站建議配裝/.test(np.text) && /到逐格比較自己選目標/.test(np.text), n + '：說清楚是哪個組合、怎麼辦：' + np.text);
    assert.ok(!np.card && !np.go && !np.tgt, n + '：沒有目標就沒有小卡、沒有目標說明、沒有帶到比較頁的按鈕');
    assert.equal(np.link, 'bis-compare.html?duty=ucob&job=PLD', n + '：連到逐格比較同一個副本和職業');
    await layout(n + ' 沒有本站建議配裝'); await shoot('quick-nopreset' + sfx);
  }
  // 8. Above the target: the target is the site's weakest set of tea SAM, 我的裝備 its strongest at another GCD (one example
  //    is enough, 1366 light).
  {
    await fresh(1366, 900, false, 'duty=tea&job=SAM');
    const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),M=BisQuick.M,R=BisQuick.rowsOf('tea','SAM').slice().sort((x,y)=>x.score-y.score);
      const lo=R[0],hi=R.slice().reverse().find(r=>r.gcdT!==lo.gcdT);localStorage.setItem('rn.bisquick.goal.tea.SAM',JSON.stringify(lo.i));
      BisCompareHost.put('L',M.clonePieces(hi.pieces),'截圖裝備');
      for(let i=0;i<600&&!BisQuick.state().near.res.today;i++)await W(100);await W(200);
      return {h2:document.querySelector('#nearPlan h2')?.textContent,why:document.querySelector('#nearPlan .nb-why')?.textContent||''}})()`);
    assert.equal(r.h2, '已經比目標高', '1366 已經比目標高：標題');
    assert.ok(/你目前已經比目標高 \d+\.\d\d%，不用換。/.test(r.why) && !/下面的逐格對照/.test(r.why), '1366 已經比目標高：一句說明，指到逐格比較：' + r.why);
    await shoot('quick-ahead-1366-light');
  }
  // 8b. Icons that never answer (stay loading): every box of the card still shows the slot's first character, at 375
  //     and 1366. The browser cache is off for this part: with ICONS=online the same icons were loaded earlier in the
  //     run, and a cached copy would show the image and never test the character underneath.
  //     (要做的事 and 剩下 opened) and 1366.
  if (friendBuild) for (const [w, h, dark] of [[375, 812, false], [1366, 900, true]]) {
    hangIcons = true;
    await send('Network.enable'); await send('Network.clearBrowserCache'); await send('Network.setCacheDisabled', { cacheDisabled: true });
    try {
      await fresh(w, h, dark, 'duty=cruiser&job=PLD');
      const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
        BisCompareHost.put('L',c.hydrateBuild(${JSON.stringify(friendBuild)}).pieces,'截圖裝備');
        for(let i=0;i<600&&!BisQuick.state().near.res.today;i++)await W(100);
        document.querySelector('#nearPlan .nb-left')?.setAttribute('open','');await W(400);
        const b=[...document.querySelectorAll('#nearPlan .ic')].map(e=>{const i=e.tagName==='IMG'?e:e.querySelector('img'),cs=getComputedStyle(e),a=/rgba?\\(([^)]+)\\)/.exec(cs.color);
          return {t:e.textContent.trim(),shown:e.textContent.trim().length>0&&cs.visibility==='visible'&&+cs.opacity>0&&!(a&&a[1].split(',').length===4&&+a[1].split(',')[3]===0),
            img:i?(i.complete&&i.naturalWidth>0?'loaded':'pending'):'none'}});
        return {n:b.length,pending:b.filter(x=>x.img==='pending').length,loaded:b.filter(x=>x.img==='loaded').length,hidden:b.filter(x=>!x.shown).map(x=>x.t+'/'+x.img)}})()`);
      // Nothing came from the network or a cache: no image loaded, and the icons with an image are still loading.
      assert.ok(r.n >= 12 && r.pending > 0 && r.loaded === 0, w + '：圖示真的沒載到（沒有一張從快取或網路來；這項檢查才有作用）：' + JSON.stringify(r));
      assert.deepEqual(r.hidden, [], w + '：圖示一直載不到時，每格的部位首字都看得到，沒有空方框');
      await shoot('quick-icons-hang-' + w + (dark ? '-dark' : '-light'));
    } finally { hangIcons = false; await send('Network.setCacheDisabled', { cacheDisabled: false }); }
  }
  // 9. 目標還能再提高 (配裝比較 only: there the right side is yours to change): a target that single swaps could still
  //    raise, with another built-in set of that job as 我的裝備; the card here leaves that part out.
  {
    const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),core=BisQuick.core,M=BisQuick.M;let hit=null;
      for(const d of ['tea','fru','top','dsr','cruiser','uwu','ucob'])for(const j of Object.keys(core.profiles)){if(hit)break;
        const t=BisQuick.targetOf(d,j);if(t.none)continue;const m=M.mealFor(d,j,''),c=M.ctx(d,j,m);
        if(!M.moreGains(c,t.pieces,m).length)continue;
        const other=(core.presetsFor(d)[j]||[]).map((p,i)=>i===t.i?null:core.context({duty:d,job:j,meal:m,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true})?.pieces)
          .find(x=>x&&M.full(c,x)&&!Object.keys(M.unwearable(c,x)).length&&M.pieceSig(c,x)!==M.pieceSig(c,t.pieces));
        if(other)hit={d,j,other:M.toBuild(c,other,'x')}}
      return hit})()`);
    // Today the strongest built-in set of every duty and job admits no single swap that hits harder, so there is none to
    // try; the check runs by itself once the data has one.
    if (!r) console.log('  （目前每個組合的最強內建 BiS 都沒有「目標還能再提高」：略過那一項）');
    else {
    await fresh(1366, 900, false, 'duty=' + r.d + '&job=' + r.j);
    const m = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
      BisCompareHost.put('L',c.hydrateBuild(${JSON.stringify(r.other)}).pieces,'截圖裝備');
      for(let i=0;i<600&&!BisQuick.state().near.res.today;i++)await W(100);await W(300);
      return {h2:document.querySelector('#nearPlan h2')?.textContent,more:!!document.querySelector('#nearPlan .nb-more')}})()`);
    assert.ok(m.h2 && !m.more, r.d + r.j + '：小卡沒有「目標還能再提高」：' + JSON.stringify(m));
    }
  }
  // 10. 選目標 → 換好了 → 取消, as a visitor: 絕亞白魔 and 零式騎士, 1366 and 375. 我的裝備 = the target's set with every
  //     other slot a market piece. The page picks the target itself: of the sets shown open, one 我的裝備 can finish today
  //     (nothing left that waits), the strongest of those; none: the one today's steps get highest (checked here with
  //     M.nearBis on each set). Under 換目標 every card is a site set saying 目前是這套的 X% and what today's steps do; one
  //     click makes another the target; 換好了 moves a step under 已換上, 取消 brings it back. Then (1366) to 配裝比較: the
  //     right side is that site set; and back with 看換裝建議 →: the same target.
  //     What 畢業／平衡／開荒 mean is said once above the cards (a card keeps only the exception, 這檔的平衡也是這套);
  //     open are only the target's tier and the recommended one, so 下一步 starts within two screens at 375.
  for (const [duty, job] of [['tea', 'WHM'], ['cruiser', 'PLD']]) for (const [w, h] of VIEWS) for (const dark of SCHEMES) {
    const n = w + (dark ? ' 深色 ' : ' ') + duty + job;
    await fresh(w, h, dark, 'duty=' + duty + '&job=' + job);
    const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,core=BisQuick.core,c=M.ctx(q.duty,q.job,q.meal);
      const t=q.target.pieces,p={};c.slots.forEach((k,i)=>{if(i%2===0){p[k]=t[k];return}const kind=core.gearKind(k);
        const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(q.job)&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
        p[k]={gear:g,choice:'',melds:[]}});
      const mine=c.fillMelds(p,{target:null}).pieces;BisCompareHost.put('L',mine,'截圖裝備');
      const o={deciding:/正在挑目標/.test(document.getElementById('bqTarget').textContent),cardWhile:!document.getElementById('nearPlan').hidden};
      for(let i=0;i<600&&BisQuick.state().target.deciding;i++)await W(100);
      const R=BisQuick.rowsOf(q.duty,q.job).filter(r=>r.tier);
      const v=R.map(r=>{const x=M.nearBis(q.duty,q.job,r.m,mine,r.pieces,{mode:'today'}),a=M.metrics(M.ctx(q.duty,q.job,r.m),mine,r.m);
        return {i:r.i,v:r.v,score:r.score,ahead:x.state==='ahead',fin:x.state!=='ahead'&&!(x.left||[]).length,after:x.after??100*a.score/r.score}});
      const live=v.filter(x=>!x.ahead),fin=live.filter(x=>x.fin),val=x=>fin.length?x.score:x.score*x.after/100;
      o.want=(fin.length?fin:live).slice().sort((a,b)=>val(b)-val(a)||(b.v==='g')-(a.v==='g'))[0]?.i;o.fin=fin.length;
      o.picked=BisQuick.state().target.i;o.tgt=document.getElementById('bqTarget').textContent;
      for(let i=0;i<600&&(!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);
      document.querySelector('[data-bq=goal]').click();await W(50);
      for(let i=0;i<600&&/計算中/.test(document.getElementById('bqPick').textContent);i++)await W(100);
      o.cards=[...document.querySelectorAll('#bqPick .bq-set')].map(b=>({i:b.dataset.bqGoal,t:b.textContent,h:Math.round(b.getBoundingClientRect().height),on:b.getAttribute('aria-pressed'),seen:!b.closest('details:not([open])')&&!!b.getClientRects().length,line:b.querySelector('.bq-line')?.textContent||'',rec:!!b.querySelector('.bq-tag.rec')}));
      const ow=M.ownWords(q.duty);o.lines=['g','b','p'].map(v=>ow[v].line);o.legend=[...document.querySelectorAll('#bqPick .bq-legend li')].map(e=>e.textContent);
      o.rec=BisQuick.state().target.i;o.R=R.map(r=>({i:r.i,ti:r.ti}));o.more=document.querySelector('#bqPick .bq-more summary')?.textContent||'';
      o.nearTop=Math.round(document.getElementById('nearPlan').getBoundingClientRect().top+scrollY);
      o.ref=document.querySelector('#bqPick .bq-ref a')?.getAttribute('href');
      return o})()`);
    assert.ok(r.deciding && !r.cardWhile, n + '：放進截圖後先說正在挑目標，還沒有小卡：' + JSON.stringify(r).slice(0, 300));
    assert.equal(r.picked, r.want, n + '：預設目標是今天能做完的那套（沒有就今天能做到最高的）：' + r.tgt);
    assert.ok((r.fin ? /今天能做完的那套（先幫你挑的）/ : /今天能做到最高的那套/).test(r.tgt), n + '：目標說明寫為什麼挑這套：' + r.tgt);
    assert.ok(r.cards.length >= 2 && r.cards.every(c => /^\d+:[gbp]$/.test(c.i)), n + '：換目標裡每張卡都是本站套：' + r.cards.map(c => c.i));
    for (const c of r.cards) {
      assert.ok(/^(畢業|平衡|開荒)/.test(c.t) && /目前是這套的 \d+\.\d%，(今天能做 \d+ 件就到 \d+\.\d%|今天沒有能做的|你已經比這套高|和這套一樣)/.test(c.t), n + '：卡片寫名稱、目前 %、今天能做幾件到幾 %：' + c.t);
      assert.ok(c.h >= 44, n + '：卡片 44 px 以上：' + c.h);
      assert.ok(!/RW|シンク|市場武器|光武・|BiS 推薦配裝/.test(c.t), n + '：卡片沒有外站套的名稱：' + c.t);
    }
    assert.equal(r.cards.filter(c => c.on === 'true').map(c => c.i).join(), r.picked, n + '：目前目標的卡有標起來');
    assert.equal(r.ref, 'bis-sources.html?duty=' + duty + '&job=' + job, n + '：外站原表只在角落一個對照連結');
    const kinds = [...new Set(r.cards.map(c => c.i.slice(-1)))];
    assert.equal(r.legend.length, kinds.length, n + '：畢業／平衡／開荒的說明在清單上面各講一次：' + JSON.stringify(r.legend));
    for (const c of r.cards) {
      assert.ok(!r.lines.some(l => c.t.includes(l)), n + '：卡片不再重寫一次說明：' + c.t);
      assert.ok(!c.line || /^這檔的(開荒、平衡|開荒|平衡)也是這套$/.test(c.line), n + '：卡片只留例外：' + c.line);
    }
    // Open: the target's tier and the recommended set's tier; the rest under 其他 GCD 檔位.
    const tierOf = i => r.R.find(x => x.i === i)?.ti, open = new Set([tierOf(r.picked), tierOf(r.rec)]);
    for (const c of r.cards) assert.equal(c.seen, open.has(tierOf(c.i)), n + '：只展開目標和推薦的檔位：' + c.i + ' ' + c.seen);
    assert.equal(r.cards.filter(c => c.rec).map(c => c.i).join(), r.rec, n + '：推薦的那張標「推薦」');
    assert.ok(r.cards.some(c => !c.seen) ? /^其他 GCD 檔位（\d+）$/.test(r.more) : true, n + '：其他檔位收在「其他 GCD 檔位（n）」：' + r.more);
    assert.ok(r.nearTop < 2 * h, n + '：清單打開時，下一步卡在前兩屏內開始：' + r.nearTop + ' / ' + h);
    await layout(n + ' 選目標'); await shoot('quick-pick-' + duty + job + '-' + w + (dark ? '-dark' : '-light'));
    // Another target (one with steps today), then 換好了 and 取消.
    const m = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),o={};
      const b=[...document.querySelectorAll('#bqPick .bq-set')].find(x=>x.getAttribute('aria-pressed')==='false'&&/今天能做 \\d+ 件/.test(x.textContent))||[...document.querySelectorAll('#bqPick .bq-set')].find(x=>x.getAttribute('aria-pressed')==='false');
      o.id=b.dataset.bqGoal;b.click();await W(100);
      o.now=BisQuick.state().target.i;o.stored=JSON.parse(localStorage.getItem('rn.bisquick.goal.${duty}.${job}'));o.closed=document.getElementById('bqPick').hidden;o.tgt=document.getElementById('bqTarget').textContent;
      for(let i=0;i<600&&(!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);
      const card=document.getElementById('nearPlan'),ks=()=>[...card.querySelectorAll('.nb-todo > ul > li .nb-k')].map(e=>e.textContent),did=()=>[...card.querySelectorAll('.nb-did li .nb-k')].map(e=>e.textContent);
      o.todo0=ks();const mk=card.querySelector('.nb-todo > ul > li .nb-mk');if(!mk)return o;
      o.k=mk.closest('li').querySelector('.nb-k').textContent;o.btn=mk.textContent;mk.click();await W(150);
      o.todo1=ks();o.did1=did();o.big1=card.querySelector('.nb-big')?.textContent||'';o.cancel=card.querySelector('.nb-did .nb-mk')?.textContent;
      o.chips=card.querySelectorAll('.nb-chip').length;o.okt=[...card.querySelectorAll('.nb-todo .nb-okt')].map(e=>e.textContent);
      card.querySelector('.nb-did').scrollIntoView({block:'center'});
      return o})()`);
    assert.ok(m.now === m.id && m.stored?.i === m.id && m.closed && /你選的/.test(m.tgt), n + '：點一張卡就換目標、收起清單、記住：' + JSON.stringify(m).slice(0, 300));
    assert.ok(m.k, n + '：換過的目標今天有能做的步驟（樣本要有）');
    assert.equal(m.btn, '換好了', n + '：每列的按鈕寫「換好了」');
    assert.ok(!m.todo1.includes(m.k) && m.did1.join() === m.k && m.cancel === '取消', n + '：換好了 → 移到下面「已換上」，可以取消：' + JSON.stringify(m));
    assert.ok(/已換上 1／\d+ 件/.test(m.big1), n + '：上面的數字算進已換上：' + m.big1);
    assert.ok(m.chips === 0 && m.okt.every(t => /^(今天就能換|存神典石換|存詩學換|打副本換|打極神換)$/.test(t)), n + '：每列只寫一次來源（沒有「今天」小徽章）：' + JSON.stringify(m.okt));
    await layout(n + ' 已換上'); await shoot('quick-done-' + duty + job + '-' + w + (dark ? '-dark' : '-light'));
    const u = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),card=document.getElementById('nearPlan');card.querySelector('.nb-did .nb-mk').click();await W(150);
      return {todo:[...card.querySelectorAll('.nb-todo > ul > li .nb-k')].map(e=>e.textContent),did:!!card.querySelector('.nb-did'),store:JSON.stringify(Object.values(JSON.parse(localStorage.getItem('rn.bisquick.done2.${job}')||'{}')).map(e=>e.m)),live:document.getElementById('bqLive').textContent}})()`);
    assert.ok(u.todo.join() === m.todo0.join() && !u.did && u.store === '[[]]', n + '：取消 → 回到原本的位置，已換上區不見：' + JSON.stringify(u));
    if (w !== 1366 || dark) continue;
    // To 配裝比較 and back.
    const tq = await evaluate(`(()=>{const q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);return {R:M.pieceSig(c,q.target.pieces),i:q.target.i,name:BisQuick.core.profiles[q.job].name+' '+q.target.gcdT+'・'+M.ownWords(q.duty)[q.target.v].name+'（本站建議）'}})()`);
    const nav = new Promise(r => on('Page.loadEventFired', r));
    await evaluate(`document.getElementById('bqToCmp').click();true`);
    await Promise.race([nav, sleep(30000)]);
    let arrived = false;for (let i = 0; i < 300 && !arrived; i++) { await sleep(100); try { arrived = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")'); } catch {} }
    assert.ok(arrived, n + '：逐格比較打開了');
    const cp = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&BisCompareHost.state().R?.kind!=='preset';i++)await W(100);
      const s=BisCompareHost.state(),M=BisCompareHost.model,x=()=>document.querySelector('#nearPlan .nb-line')?.textContent||'';
      for(let i=0;i<600&&!/→ /.test(x())&&!/不用換|今天沒有/.test(x());i++)await W(100);
      return {R:M.pieceSig(s.ctx,s.R.pieces),name:s.R.name,kind:s.R.kind,own:s.R.own,line:x(),card:!!document.querySelector('#nearPlan .nb-cols,#nearPlan [data-act=nearApply]'),to:document.getElementById('toQuick')?.getAttribute('href')}})()`);
    assert.ok(cp.R === tq.R && cp.name === tq.name && cp.kind === 'preset' && cp.own === tq.i, n + '：逐格比較右邊是同一套本站建議：' + JSON.stringify([cp.name, cp.kind, cp.own, tq]));
    assert.ok(/^下一步/.test(cp.line) && !cp.card && cp.to === 'bis-quick.html?duty=' + duty + '&job=' + job, n + '：逐格比較只有一行下一步和到我該換什麼的入口：' + JSON.stringify(cp));
    const nav2 = new Promise(r => on('Page.loadEventFired', r));
    await evaluate(`document.getElementById('toQuick').click();true`);
    await Promise.race([nav2, sleep(30000)]);
    let back = false;for (let i = 0; i < 300 && !back; i++) { await sleep(100); try { back = await evaluate(READY + '&&BisQuick.state().full&&!BisQuick.state().target.deciding'); } catch {} }
    const bk = await evaluate(`({i:BisQuick.state().target.i,tgt:document.getElementById('bqTarget').textContent,url:location.search})`);
    assert.ok(back && bk.i === tq.i && /逐格比較右邊那套/.test(bk.tgt) && bk.url === '?duty=' + duty + '&job=' + job, n + '：從逐格比較回來，目標是同一套：' + JSON.stringify(bk));
  }
  // 11. 沒有光武的話 (bis-calc engine 5 noRelic, packed as <v>n = {p, l, c}), on the real packed sets: 絕亞武士's target
  //     wears a relic; on that row under 今天換不到: 不刷光武的話：<the noRelic set's weapon>（整套少 <l>%）・<when>.
  //     我的裝備 wears that weapon (你身上就是這把), then the job's best market weapon of a lower item level (今天就能拿
  //     unless it is the same one). 絕亞繪靈法師's sets wear no relic: no such line.
  for (const [w, h] of VIEWS) {
    const n = w + ' 不刷光武';
    await fresh(w, h, false, 'duty=tea&job=SAM');
    const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),M=BisQuick.M,core=BisQuick.core;
      const q0=BisQuick.state(),c0=M.ctx('tea','SAM',q0.meal),isRelic=g=>g&&c0.itemRoute(g).type==='relic';
      const wear=async gid=>{const q=BisQuick.state(),c=M.ctx(q.duty,q.job,q.meal),t=q.target.pieces,p={};
        for(const k of c.slots)p[k]=isRelic(t[k].gear)?{gear:c.catalog.find(g=>g.id===gid),choice:'',melds:[]}:t[k];
        BisCompareHost.put('L',c.fillMelds(p,{target:null}).pieces,'截圖裝備');await W(300);
        for(let i=0;i<600&&(BisQuick.state().target.deciding||!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);
        document.querySelectorAll('#nearPlan details').forEach(d=>d.open=true);await W(100);
        const t2=BisQuick.state().target;
        return {i:t2.i,nr:t2.nr?{p:t2.nr,l:t2.nrl}:null,relicKeys:Object.keys(t2.pieces).filter(k=>isRelic(t2.pieces[k].gear)),
          lines:[...document.querySelectorAll('#nearPlan .nb-norelic')].map(e=>({t:e.textContent,relic:/要做光武任務/.test(e.closest('li').textContent)}))}};
      // The weapon of the target's noRelic set: what the line has to name.
      // Keep this target while 我的裝備 changes (chosen, as a visitor would): else the page picks again.
      {const t0=BisQuick.state().target;document.querySelector('[data-bq=goal]').click();await W(50);document.querySelectorAll('#bqPick details').forEach(d=>d.open=true);
       document.querySelector('#bqPick [data-bq-goal="'+t0.i+'"]').click();await W(100)}
      const t=BisQuick.state().target,d=c0.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'tea',j:'SAM',n:'x',g:'author',c:t.gcdT,p:t.nr}),k=Object.keys(t.pieces).find(k=>isRelic(t.pieces[k].gear));
      const alt=d?.pieces?.[k]?.gear;if(!alt)return {none:true,i:t.i};
      const mk=c0.catalog.filter(g=>g.slot===alt.slot&&g.jobs?.includes('SAM')&&g.id!==alt.id&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c0.itemRoute(g).type==='market').sort((a,b)=>b.il-a.il||a.id-b.id)[0];
      const o={alt:alt.n,altToday:!!M.NEAR_SRC.today[c0.itemRoute(alt).type],altWhen:c0.requiresThisClear?.(alt)?'要打過'+core.duties.tea[0]:null,a:await wear(alt.id)};o.b=mk?await wear(mk.id):null;window.__wear=wear;window.__mk=mk?.id;
      return o})()`);
    assert.ok(!r.none, n + '：絕亞武士的目標有光武，也有不刷光武的那套：' + JSON.stringify(r));
    const want = when => '不刷光武的話：' + r.alt + '（整套少 ' + r.a.nr.l.toFixed(2) + '%）・' + when;
    assert.ok(r.a.lines.length === r.a.relicKeys.length && r.a.lines.every(x => x.relic) && r.a.lines[0].t === want('你身上就是這把'), n + '：光武那格寫不刷光武的那把（身上就是）：' + JSON.stringify(r.a.lines));
    assert.ok(r.b, n + '：樣本要有另一把市場武器');
    // Not worn: when it can be had — today (market / crafted), else what it waits for, as the rows of 今天換不到 say it.
    assert.ok(r.b.i === r.a.i && r.b.lines.length === 1, n + '：換成別把武器後目標不變、還是一行：' + JSON.stringify([r.a.i, r.b]));
    assert.equal(r.b.lines[0].t, want(r.altToday ? '今天就能拿' : r.altWhen), n + '：寫今天能不能拿到：' + JSON.stringify(r.b.lines));
    await evaluate(`scrollTo(0,0);true`);
    await layout(n); await shoot('quick-norelic-' + w);
    // 絕亞繪靈法師 (a job newer than every relic): no relic, no line.
    await fresh(w, h, false, 'duty=tea&job=PCT');
    const c = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
      const t=q.target.pieces,p={};c.slots.forEach((k,i)=>p[k]=i%3?t[k]:{gear:c.catalog.filter(g=>g.slot===t[k].gear.slot&&g.jobs?.includes(q.job)&&g.il<t[k].gear.il&&BisQuick.core.tcAllowed(g)).sort((a,b)=>b.il-a.il)[0]||t[k].gear,choice:'',melds:[]});
      BisCompareHost.put('L',c.fillMelds(p,{target:null}).pieces,'截圖裝備');await W(300);
      for(let i=0;i<600&&(BisQuick.state().target.deciding||!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);
      document.querySelectorAll('#nearPlan details').forEach(d=>d.open=true);
      return {nr:!!BisQuick.state().target.nr,lines:document.querySelectorAll('#nearPlan .nb-norelic').length}})()`);
    assert.ok(!c.nr && c.lines === 0, n + '：沒有光武的套不寫：' + JSON.stringify(c));
    if (w !== 1366) continue;
    // 絕龍詩奪魂者 2.50 (龍騎 before 第 13 批): 畢業 is also 開荒 (p 'g'), but 開荒's stand-in differs (畢業's needs this clear): the card shows
    // 開荒's (pn), never a weapon that needs 絕龍詩 cleared.
    await fresh(w, h, false, 'duty=dsr&job=RPR');
    const dg = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),M=BisQuick.M,core=BisQuick.core;
      const t0=RNBisOwn.duties.dsr.jobs.RPR.tiers.find(t=>t.gcd==='2.50'&&t.p==='g'&&t.pn);if(!t0)return {none:true};
      const row=BisQuick.rowsOf('dsr','RPR').find(r=>r.gcdT==='2.50'&&r.v==='g');
      document.querySelector('[data-bq=goal]').click();await W(50);document.querySelectorAll('#bqPick details').forEach(d=>d.open=true);
      document.querySelector('#bqPick [data-bq-goal="'+row.i+'"]').click();await W(100);
      const q=BisQuick.state(),c=M.ctx(q.duty,q.job,q.meal),isRelic=g=>g&&c.itemRoute(g).type==='relic',t=q.target.pieces,p={};
      const want=c.hydrateBuild({v:1,tv:RNBisOwn.tv,d:'dsr',j:'RPR',n:'x',g:'author',c:'2.50',p:t0.pn.p}),k=Object.keys(t).find(k=>isRelic(t[k].gear));
      const mk=c.catalog.filter(g=>g.slot===t[k].gear.slot&&g.jobs?.includes('RPR')&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market').sort((a,b)=>b.il-a.il)[0];
      for(const s of c.slots)p[s]=s===k?{gear:mk,choice:'',melds:[]}:t[s];
      BisCompareHost.put('L',c.fillMelds(p,{target:null}).pieces,'截圖裝備');await W(300);
      for(let i=0;i<600&&(!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);
      document.querySelectorAll('#nearPlan details').forEach(d=>d.open=true);
      return {i:BisQuick.state().target.i,row:row.i,want:want.pieces[k].gear.n,clear:c.requiresThisClear(want.pieces[k].gear),
        line:document.querySelector('#nearPlan .nb-norelic')?.textContent||''}})()`);
    assert.ok(!dg.none && dg.i === dg.row, n + '：絕龍詩奪魂者 2.50 的畢業兼開荒有自己的 pn：' + JSON.stringify(dg));
    assert.ok(!dg.clear && dg.line.startsWith('不刷光武的話：' + dg.want + '（'), n + '：畢業兼開荒的卡寫開荒那把（不用先通關）：' + JSON.stringify(dg));
  }
  // 配裝比較 on a first visit: its right side is the site's 畢業, not an outside table's set.
  for (const [duty, job] of [['tea', 'WHM'], ['cruiser', 'PLD']]) {
    await go(1366, 900, false, 'bis-compare.html?duty=' + duty + '&job=' + job, '!!window.BisCompareHost&&!document.getElementById("bisLoad")');
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
    await go(1366, 900, false, 'bis-compare.html?duty=' + duty + '&job=' + job, '!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!BisCompareHost.state().R');
    const f = await evaluate(`(()=>{const R=BisCompareHost.state().R;return {name:R.name,own:R.own||'',src:R.src}})()`);
    assert.ok(/^\d+:g$/.test(f.own) && /本站建議/.test(f.name), duty + job + '：逐格比較第一次來，右邊是本站建議的畢業：' + JSON.stringify(f));
  }
  // 12. 配裝比較 → 換裝建議 → 配裝比較 with a set (not a screenshot) on the left: it comes back as itself, not as 截圖裝備
  //     （截圖辨識）; with a step marked 已換上 it is that set＋已換上, from 換裝建議.
  {
    const CMP = '!!window.BisCompareHost&&!document.getElementById("bisLoad")';
    await go(1366, 900, false, 'bis-compare.html?duty=tea&job=PLD', CMP);
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
    await go(1366, 900, false, 'bis-compare.html?duty=tea&job=PLD', CMP + '&&!!BisCompareHost.state().R');
    const L0 = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),vis=e=>e.getClientRects().length;
      [...document.querySelectorAll('button[data-src=preset][data-sd=L]')].find(vis).click();await W(300);
      const cards=[...document.querySelectorAll('button[data-preset][data-sd=L]')].filter(vis);
      (cards.find(b=>/曼武同步裝/.test(b.textContent))||cards[0]).click();
      for(let i=0;i<300&&!document.getElementById('toQuick');i++)await W(100);
      const L=BisCompareHost.state().L;return L&&{name:L.name,kind:L.kind,src:L.src,to:!!document.getElementById('toQuick')}})()`);
    assert.ok(L0 && L0.kind !== 'photo' && L0.to, '逐格比較左邊放一套推薦配裝，有到我該換什麼的入口：' + JSON.stringify(L0));
    const hop = async (id, ready) => { const nav = new Promise(r => on('Page.loadEventFired', r)); await evaluate(`document.getElementById('${id}').click();true`); await Promise.race([nav, sleep(30000)]);
      let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} } return ok; };
    const QOK = READY + '&&BisQuick.state().full&&!BisQuick.state().target.deciding&&!!BisQuick.state().near.res.today&&!document.querySelector("#nearPlan .nb-busy")';
    assert.ok(await hop('toQuick', QOK), '我該換什麼打開了');
    const mine = await evaluate(`document.querySelector('.bq-mine')?.textContent||''`);
    const cmps = await evaluate(`[...document.querySelectorAll('#bisQuick a[href^="bis-compare.html"]')].filter(a=>a.checkVisibility()&&!a.closest("nav.bis-pages")).map(a=>a.textContent.trim())`);
    assert.ok(cmps.length === 1 && /逐格比較/.test(cmps[0]), '有結果時也只有頁尾一個到逐格比較：' + JSON.stringify(cmps));
    assert.ok(mine.includes(L0.name), '我該換什麼說我的裝備是逐格比較的左邊「' + L0.name + '」：' + mine);
    assert.ok(await hop('bqToCmp', CMP + '&&!!BisCompareHost.state().L'), '回到逐格比較');
    const L1 = await evaluate(`(()=>{const L=BisCompareHost.state().L;return {name:L.name,kind:L.kind,src:L.src,msg:document.body.textContent.includes('左邊是截圖裝備')}})()`);
    assert.ok(L1.name === L0.name && L1.kind === L0.kind && L1.src === L0.src && !L1.msg, '沒換的話左邊還是原本那套，不變成截圖裝備：' + JSON.stringify([L0, L1]));
    assert.ok(await hop('toQuick', QOK), '再到我該換什麼');
    const marked = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),note=()=>document.getElementById('bqGoNote')?.textContent||'',b=document.querySelector('#nearPlan .nb-todo .nb-mk');if(!b)return false;
      const n0=note();b.click();await W(300);const n1=note();document.querySelector('#nearPlan .nb-did .nb-mk').click();await W(300);const n2=note();
      document.querySelector('#nearPlan .nb-todo .nb-mk').click();await W(300);return {did:!!document.querySelector('#nearPlan .nb-did'),n0,n1,n2}})()`);
    assert.ok(marked && marked.did, '我該換什麼有一步可以按換好了');
    assert.ok(/目前的/.test(marked.n0) && /標好已換上的/.test(marked.n1) && /目前的/.test(marked.n2), '到逐格比較下面那行跟著換好了／取消改：' + JSON.stringify(marked));
    assert.ok(await hop('bqToCmp', CMP + '&&!!BisCompareHost.state().L'), '帶著已換上回到逐格比較');
    const L2 = await evaluate(`(()=>{const L=BisCompareHost.state().L;return {name:L.name,kind:L.kind,src:L.src,msg:document.body.textContent.includes('左邊是「'+L.name+'」')}})()`);
    assert.ok(L2.name === L0.name + '＋已換上' && L2.kind !== 'photo' && L2.src === '從「我該換什麼」帶入' && L2.msg, '換過的話左邊是「原本那套＋已換上」，從「我該換什麼」帶入：' + JSON.stringify(L2));
  }
  // 13. 配裝比較 opened from 配裝來源's link (#put=R, no ?duty=, a first visit): the site's own sets are read even so. Until
  //     they are in, the left menu says 讀取中 and the outside sets are not offered as the whole list; when the file
  //     comes late they show up without a reload; when it fails the menu says so (重新讀取), the outside sets under 對照.
  {
    const CMP = '!!window.BisCompareHost&&!document.getElementById("bisLoad")';
    const menu = () => evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),vis=e=>e.checkVisibility();
      for(const c of document.querySelectorAll('[data-act=closePanel]'))if(vis(c)){c.click();await W(150)}
      const b=[...document.querySelectorAll('button[data-src=preset][data-sd=L]')].find(vis);if(!b)return null;const lbl=b.textContent.replace(/\s+/g,' ').trim();b.click();await W(200);
      return {lbl,own:[...document.querySelectorAll('button[data-own][data-sd=L]')].filter(vis).length,ext:[...document.querySelectorAll('button[data-preset][data-sd=L]')].filter(vis).length,
        say:[...document.querySelectorAll('[role=status],[role=alert]')].filter(vis).map(e=>e.textContent.trim()).join('｜'),retry:!![...document.querySelectorAll('[data-act=ownReload]')].find(vis),
        ref:!!document.querySelector('.panelbox details.own-ref')}})()`);
    const sets = 'bis-sources.html?duty=tea&job=PLD';
    await go(1366, 900, false, sets, '!!document.querySelector(".set a[data-go]")');
    const href = (await evaluate(`document.querySelector('.set a[data-go]').getAttribute('href')`)).replace(/^https?:\/\/[^/]+\//, '');
    assert.ok(/^bis-compare\.html#put=R/.test(href) && !/[?&]duty=/.test(href), 'BiS 推薦的連結沒有 ?duty=：' + href);
    for (const mode of ['hold', 'fail']) {
      // a new document each time (配裝比較 → 配裝比較#… would stay in the same one, with the file already read)
      if (mode !== 'hold') await go(1366, 900, false, sets, '!!document.querySelector(".set a[data-go]")');
      await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
      ownHold = mode;
      await go(1366, 900, false, href, CMP + '&&!!BisCompareHost.state().R' + (mode === 'fail' ? '&&!!RNBisOwn.failed.tea' : ''));
      const a = await menu();
      if (mode === 'hold') {
        assert.ok(a && /^本站建議配裝 ?讀取中/.test(a.lbl) && a.own === 0 && a.ext === 0 && /讀取中/.test(a.say), '本站資料還沒到：選單說讀取中，不把外站當全部：' + JSON.stringify(a));
        ownHold = ''; ownRelease();
        let b = null; for (let i = 0; i < 100 && !(b && b.own); i++) { await sleep(100); b = await menu(); }
        assert.ok(b && /^本站建議配裝 ?\d+ 個 GCD 檔位/.test(b.lbl) && b.own >= 3 && b.ext === 0 && !b.say, '資料晚到：不用重新整理，本站的畢業／開荒／平衡就出來：' + JSON.stringify(b));
      } else {
        assert.ok(a && /沒有讀到/.test(a.lbl) && a.own === 0 && /沒有讀到/.test(a.say) && a.retry && a.ref && a.ext >= 1, '本站資料讀不到：說清楚、可以重新讀取，外站在對照：' + JSON.stringify(a));
        ownHold = '';
      }
    }
    ownHold = ''; ownRelease();
  }
  // 14. The row on top of the three pages (換裝建議｜配裝比較｜配裝來源, gnav.bis_pages): on each, in the menu's order, the
  //     page open marked; links (back works); 375: all three seen, 44 px, nothing cut, no sideways scroll. Switching
  //     takes the duty and job open, and leaves what another page keeps for other ones (配裝比較's sides, 換裝建議's
  //     target and 已換上) as it was.
  {
    const PAGES = ['bis-sources.html', 'bis-quick.html', 'bis-compare.html'], NAMES = ['BiS 推薦', '我該換什麼', '逐格比較'];
    const OK = { 'bis-quick.html': READY, 'bis-compare.html': '!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!BisCompareHost.state().R', 'bis-sources.html': '!!document.querySelector("#libResult .lib-sec")' };
    const ROW = `(()=>{const n=document.querySelector('nav.bis-pages');if(!n)return null;const a=[...n.querySelectorAll('a')];
      return {names:a.map(x=>x.querySelector('.bp-n')?.textContent.trim()),cur:a.filter(x=>x.getAttribute('aria-current')==='page').map(x=>x.dataset.page),href:a.map(x=>x.getAttribute('href')),
        h:a.map(x=>Math.round(x.getBoundingClientRect().height)),cut:a.some(x=>x.scrollWidth>x.clientWidth+1),seen:a.every(x=>{const r=x.getBoundingClientRect();return x.checkVisibility()&&r.left>=0&&r.right<=innerWidth}),
        hs:document.documentElement.scrollWidth>innerWidth+1,first:n.compareDocumentPosition(document.querySelector('main h1'))&Node.DOCUMENT_POSITION_FOLLOWING}})()`;
    for (const [w, h] of [[1366, 900], [375, 812]]) for (const [i, pg] of PAGES.entries()) {
      await go(w, h, false, pg + '?duty=tea&job=PLD', OK[pg]);
      const r = await evaluate(ROW);
      assert.ok(r && r.names.join() === NAMES.join() && r.cur.join() === pg && r.first, w + ' ' + pg + '：最上面那排，順序同選單，標目前這頁：' + JSON.stringify(r));
      assert.deepEqual(r.href, PAGES.map(p => p + '?duty=tea&job=PLD'), w + ' ' + pg + '：每個連結帶目前的副本和職業');
      assert.ok(r.h.every(x => x >= 44) && !r.cut && r.seen && !r.hs, w + ' ' + pg + '：三個都看得到、44 px、不截字、不橫向捲動：' + JSON.stringify(r));
    }
    // What the pages keep for 絕亞・騎士, read before switching to 絕龍詩・白魔 and back.
    await go(1366, 900, false, 'bis-compare.html?duty=tea&job=PLD', OK['bis-compare.html']);
    await evaluate(`localStorage.setItem('rn.bisquick.goal.tea.PLD',JSON.stringify('0:b'));localStorage.setItem('rn.bisquick.done.PLD',JSON.stringify({'tea|0:b|today|x':['武器']}));true`);
    const keep = `JSON.stringify(Object.fromEntries(['rn.biscmp.sets.tea.PLD','rn.bisquick.goal.tea.PLD','rn.bisquick.done.PLD','rn.bisquick.mine.PLD'].map(k=>[k,localStorage.getItem(k)])))`;
    const SIDES = `(()=>{const s=BisCompareHost.state(),M=BisCompareHost.model;return JSON.stringify(['L','R'].map(k=>s[k]&&[s[k].name,M.pieceSig(s.ctx,s[k].pieces)]))})()`;
    const sides0 = await evaluate(SIDES);
    const before = await evaluate(keep);
    assert.ok(JSON.parse(before)['rn.biscmp.sets.tea.PLD'], '逐格比較存了絕亞騎士的兩邊');
    const hop = async (page, ready) => { const nav = new Promise(r => on('Page.loadEventFired', r)); await evaluate(`document.querySelector('nav.bis-pages a[data-page="${page}"]').click();true`); await Promise.race([nav, sleep(30000)]);
      let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} } return ok; };
    assert.ok(await hop('bis-sources.html', OK['bis-sources.html']), '切到BiS 推薦');
    assert.equal(await evaluate('location.search'), '?duty=tea&job=PLD', 'BiS 推薦開在同一個副本和職業');
    await evaluate(`(()=>{const d=document.getElementById('libDuty')||document.querySelectorAll('main select')[0],j=document.getElementById('libJob')||document.querySelectorAll('main select')[1];d.value='dsr';d.dispatchEvent(new Event('change',{bubbles:true}));j.value='WHM';j.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    await sleep(300);
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('nav.bis-pages a')].map(a=>a.getAttribute('href'))`), PAGES.map(p => p + '?duty=dsr&job=WHM'), '換了副本職業，那排的連結跟著換');
    assert.ok(await hop('bis-compare.html', OK['bis-compare.html']), '切到逐格比較');
    const c = await evaluate(`({d:BisCompareHost.state().duty,j:BisCompareHost.state().job})`);
    assert.equal(c.d + c.j, 'dsrWHM', '逐格比較開在絕龍詩・白魔：' + JSON.stringify(c));
    assert.ok(await hop('bis-quick.html', READY), '切到我該換什麼');
    assert.equal(await evaluate('BisQuick.state().duty+BisQuick.state().job'), 'dsrWHM', '我該換什麼開在絕龍詩・白魔');
    assert.equal(await evaluate(keep), before, '絕亞騎士的兩邊、目標和已換上都沒被改');
    // Back: the previous page, as a link should.
    { const nav = new Promise(r => on('Page.loadEventFired', r)); await evaluate('history.back();true'); await Promise.race([nav, sleep(30000)]); let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(OK['bis-compare.html']); } catch {} }
      assert.ok(ok && /bis-compare\.html$/.test(await evaluate('location.pathname')), '上一頁回到逐格比較'); }
    // Back to 絕亞・騎士 from the row: 配裝比較 shows the two sides kept for it.
    await go(1366, 900, false, 'bis-sources.html?duty=tea&job=PLD', OK['bis-sources.html']);
    assert.ok(await hop('bis-compare.html', OK['bis-compare.html']), '再切到逐格比較');
    assert.equal(await evaluate(SIDES), sides0, '回到絕亞騎士：逐格比較兩邊還是原本那兩套');
    assert.equal(await evaluate(keep), before, '來回之後絕亞騎士的資料一字不差');
  }
  // 15. 開荒 only where the file has it (站主: a 開荒 that cannot be picked is taken away). From the data, not by duty:
  //     絕龍詩's file served with none (its real one has 開荒 since bis-calc engine 5); 絕巴哈 白魔 made here: tier 0 開荒 = 畢業 (still a 開荒, the 畢業 card says so), tier 1
  //     none, tier 2 its own. A saved 開荒 target that is not there lands on that tier's 畢業 (not another set, not nothing).
  {
    noProg = 'dsr';
    await fresh(1366, 900, false, 'duty=dsr&job=WHM');
    const PICK = `(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&!BisQuick.state().target?.i;i++)await W(100);
      const b=document.querySelector('[data-bq=goal]');if(b&&b.getAttribute('aria-expanded')!=='true'){b.click();await W(100)}
      const p=document.getElementById('bqPick');return {i:BisQuick.state().target.i,auto:BisQuick.state().target.auto,
        legend:[...p.querySelectorAll('.bq-legend li b')].map(e=>e.textContent),cards:[...p.querySelectorAll('.bq-set')].map(e=>[e.dataset.bqGoal,e.querySelector('.bq-line')?.textContent||''])}})()`;
    let r = await evaluate(PICK);
    assert.deepEqual(r.legend, ['畢業', '平衡'], '我該換什麼 dsr：清單上面只講畢業、平衡：' + JSON.stringify(r.legend));
    assert.ok(r.cards.length && r.cards.every(c => /:[gb]$/.test(c[0]) && !/開荒/.test(c[1])), '我該換什麼 dsr：沒有開荒卡，也不提開荒：' + JSON.stringify(r.cards));
    const R = await evaluate(`BisQuick.rowsOf('dsr','WHM').map(r=>({i:r.i,base:r.base,gcd:r.gcdT}))`);
    const other = R.find(x => /:g$/.test(x.i) && !x.base) || R[0];
    // Saved as the page saves it now ({i, gcd}): 絕龍詩 白魔's tier list is not 第 10 批's, so a bare 'ti:p' is not used.
    await evaluate(`localStorage.setItem('rn.bisquick.goal.dsr.WHM',JSON.stringify({i:'${other.i.replace(/g$/, 'p')}',gcd:'${other.gcd}'}));true`);
    await go(1366, 900, false, 'bis-quick.html?duty=dsr&job=WHM', READY);
    r = await evaluate(PICK);
    assert.ok(r.i === other.i && r.auto === false, '存過的開荒目標（這檔沒有開荒）：落在同一檔的畢業 ' + other.i + '：' + JSON.stringify([r.i, r.auto]));
    noProg = '';
    // 絕巴哈 白魔, made up on the page's own file before the page reads it.
    await evaluate(`(async()=>{await RNBisOwn.load('ucob');const ts=RNBisOwn.duties.ucob.jobs.WHM.tiers,drop=t=>{for(const k of ['p','ps','pk','pw','pu','pn'])delete t[k]};
      drop(ts[0]);ts[0].p='g';drop(ts[1]);localStorage.setItem('rn.bisquick.goal.ucob.WHM',JSON.stringify('1:p'));
      const s=document.getElementById('bqDuty');s.value='ucob';s.dispatchEvent(new Event('change',{bubbles:true}));return ts.length})()`);
    r = await evaluate(PICK);
    assert.deepEqual(r.legend, ['畢業', '平衡', '開荒'], '我該換什麼 有開荒的檔位：清單上面講到開荒');
    assert.deepEqual(r.cards.filter(c => /:p$/.test(c[0])).map(c => c[0]), ['2:p'], '只有自己有開荒的檔位有開荒卡（開荒＝畢業不另外一張）：' + JSON.stringify(r.cards));
    assert.equal((r.cards.find(c => c[0] === '0:g') || [])[1], '這檔的開荒也是這套', '開荒＝畢業：畢業那張寫「這檔的開荒也是這套」');
    assert.ok(r.i === '1:g' && r.auto === false, '存過的開荒目標，這檔沒有開荒：落在 1:g：' + JSON.stringify([r.i, r.auto]));
    await evaluate(`localStorage.setItem('rn.bisquick.goal.ucob.WHM',JSON.stringify('0:p'));const s=document.getElementById('bqJob');s.dispatchEvent(new Event('change',{bubbles:true}));true`);
    r = await evaluate(PICK);
    assert.ok(r.i === '0:g' && r.auto === false, '存過的開荒目標，這檔開荒＝畢業：就是 0:g 那套：' + JSON.stringify([r.i, r.auto]));
    // 16. The saved target names its tier by GCD: a new file whose tier list differs keeps it on that GCD; with no tier
    // at that GCD the page picks one (先幫你挑的), not some other set called 你選的. A goal saved before ('ti:v') still reads.
    await go(1366, 900, false, 'bis-quick.html?duty=tea&job=WHM', READY);
    await evaluate(`localStorage.setItem('rn.bisquick.goal.tea.WHM',JSON.stringify('1:p'));true`);
    await go(1366, 900, false, 'bis-quick.html?duty=tea&job=WHM', READY);
    r = await evaluate(PICK);
    assert.ok(r.i === '1:p' && r.auto === false, '舊格式存的目標（1:p）照樣讀得到：' + JSON.stringify([r.i, r.auto]));
    const g2 = await evaluate(`(async()=>{document.querySelector('[data-bq-goal="2:g"]').click();await new Promise(r=>setTimeout(r,150));return RNBisOwn.duties.tea.jobs.WHM.tiers[2].gcd})()`);
    const saved = await evaluate(`localStorage.getItem('rn.bisquick.goal.tea.WHM')`);
    assert.deepEqual(JSON.parse(saved), { i: '2:g', gcd: g2 }, '選的目標記下 GCD：' + saved);
    // The page's file, changed before it is read: tier 0 gone (every tier moves up one).
    const shift = drop => `(async()=>{await RNBisOwn.load('tea');const ts=RNBisOwn.duties.tea.jobs.WHM.tiers;${drop};
      const s=document.getElementById('bqDuty');s.value='tea';s.dispatchEvent(new Event('change',{bubbles:true}));return ts.map(t=>t.gcd).join()})()`;
    await go(1366, 900, false, 'bis-quick.html?duty=dsr&job=WHM', READY);
    await evaluate(shift('ts.splice(0,1)'));
    r = await evaluate(PICK);
    let tq = await evaluate(`BisQuick.state().target.gcdT`);
    assert.ok(r.i === '1:g' && r.auto === false && tq === g2, '檔位清單變了：目標還是 GCD ' + g2 + ' 那檔（' + JSON.stringify([r.i, r.auto, tq]) + '）');
    await go(1366, 900, false, 'bis-quick.html?duty=dsr&job=WHM', READY);
    await evaluate(shift(`ts.splice(ts.findIndex(t=>t.gcd===${JSON.stringify(g2)}),1)`));
    r = await evaluate(PICK);
    tq = await evaluate(`BisQuick.state().target.gcdT`);
    assert.ok(r.auto === true && tq !== g2, '那個 GCD 的檔位不在了：不把別檔當成「你選的」，改由頁面先挑（' + JSON.stringify([r.i, r.auto, tq]) + '）');
    assert.equal(await evaluate(`localStorage.getItem('rn.bisquick.goal.tea.WHM')`), saved, '存的內容沒有被改寫');
  }
  assert.deepEqual(pageErrors, [], '頁面沒有錯誤');
  console.log('bis-quick-ui: ok (開荒只在檔裡有的時候出現、存過的開荒目標落在同一檔畢業; 1366/375 light/dark: 空白三步、辨識失敗、待確認、朋友兩張截圖（零式、絕亞）、結果和 nearBis 一致、交接到逐格比較同一套並清掉、和目標一樣、已經是最好、已經比目標高、沒有本站建議配裝；目標只有本站套、預設今天能做完的那套、選目標→換好了→取消（絕亞白魔、零式騎士）、來回逐格比較；觸控 44 px、不橫向捲動)');
  await cleanup();
} catch (e) { console.error('bis-quick-ui: FAIL', e?.stack || e); await cleanup(); process.exitCode = 1; }
