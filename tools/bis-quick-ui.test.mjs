// 換裝建議 (bis-quick.html) in a real browser, 1366 and 375, light and dark, the way a visitor uses it:
// - empty: the three steps, one drop zone, the target named; a file that is not a character window → 辨識失敗 on the page
// - the friend's two screenshots (.ocr-runs/friend-20261221, not in git; skipped without them): the full window on
//   中重量級零式 PLD (job not readable → confirm; half the slots checked → 待確認 lists the rest; 繼續確認; 帶入), the same
//   gear on 絕亞, the cropped one dropped on the drop zone; each card equal to M.nearBis for that set and target
// - 到配裝比較: the same two sets on 配裝比較, the handoff key gone, from=quick off the address, an old key ignored;
//   nothing written to rn.biscmp.* by this page
// - card states: 和目標一樣, 已經是最好, 已經比目標高; a duty without built-in sets says so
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
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    // /__slow-next: the next bis-compare.js (the worker loading it, on a slow phone) answers after 4.5 s.
    if (p === '/__slow-next') { slowNext = true; res.writeHead(204); res.end(); return; }
    const file = resolve(SERVE, '.' + p);
    if (!file.startsWith(SERVE + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.js' && slowNext) { slowNext = false; const b = body; setTimeout(() => { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); res.end(b); }, 4500); return; }
    if (p === '/bis-compare.html' || p === '/bis-quick.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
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
  const READY = '!!window.BisQuick&&!document.getElementById("bisLoad")';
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
    const e = await evaluate(`({st:document.querySelector('[data-bq-state]')?.dataset.bqState,steps:document.querySelector('.bq-steps')?.textContent,tgt:document.getElementById('bqTarget').textContent,card:!document.getElementById('nearPlan').hidden,cmp:document.getElementById('cmpLink').getAttribute('href'),
      nav:[...document.querySelectorAll('.gn-bis-a b,.gn-dteam b')].map(x=>x.textContent).slice(0,1)})`);
    assert.equal(e.st, 'empty', n + '：一開始是空白狀態');
    assert.equal(e.steps, '1 選副本和職業→2 放截圖→3 看結果', n + '：空白狀態有三步');
    assert.ok(/^目標：.+（BiS 推薦配裝・繁中服 [\d.]+・GCD \d\.\d\d/.test(e.tgt), n + '：寫出目標是哪一套：' + e.tgt);
    assert.ok(!e.card, n + '：還沒有截圖就沒有小卡');
    assert.equal(e.cmp, 'bis-compare.html?duty=cruiser&job=PLD', n + '：到配裝比較的連結帶同一個副本和職業');
    if (w === 1366 && !dark) {
      // The target is the built-in set with the highest single hit, for every duty and job that has one (scored here
      // with M.metrics on each set, apart from the page's own pick).
      const tg = await evaluate(`(()=>{const core=BisQuick.core,M=BisQuick.M,bad=[];let n=0,multi=0;
        for(const d of Object.keys(core.duties))for(const j of Object.keys(core.profiles)){
          const sets=core.presetsFor(d)[j]||[],m=M.mealFor(d,j,''),c=M.ctx(d,j,m);
          const sc=sets.map((p,i)=>{const x=core.context({duty:d,job:j,meal:m,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true})?.pieces;return x&&M.full(c,x)?M.metrics(c,x,m).score:-1});
          const t=BisQuick.targetOf(d,j),best=Math.max(...sc);n++;if(sets.length>1)multi++;
          if(t.none?best>0:sc[t.i]!==best)bad.push(d+j+':'+(t.none?'none':t.i)+'/'+sc.indexOf(best))}
        return {bad,n,multi}})()`);
      assert.deepEqual(tg.bad, [], '目標要是內建裡單擊最高的那套：' + tg.bad.join(' '));
      assert.ok(tg.n >= 140 && tg.multi > 20, '目標檢查有涵蓋多套的組合：' + JSON.stringify(tg));
    }
    await layout(n + ' 空白'); await shoot('quick-empty-' + w + (dark ? '-dark' : '-light'));
    // 2. A file that is not a character window: 辨識失敗, with the reason, 換一張圖 and the way to 配裝比較.
    const blank = join(mk(join(tmpdir(), 'rn-quick-blank-')), 'blank.png');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(blank, Buffer.from(await evaluate(`(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#345';x.fillRect(0,0,640,480);return c.toDataURL('image/png').split(',')[1]})()`), 'base64'));
    const f = await shot(blank);
    assert.ok(f.open && /沒找到裝備視窗/.test(f.msg), n + '：空白圖在面板裡說沒找到裝備視窗：' + JSON.stringify(f));
    assert.ok(/配裝比較/.test(f.msg) && !/「手動選裝」。$/.test(f.msg), n + '：面板指到配裝比較（這頁沒有手動選裝）：' + f.msg);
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
    assert.equal(await evaluate('BisQuick.state().meal'), null, n + '：配裝比較關了食物，這頁也不算食物');
    await cardMatches(n + ' 絕亞 朋友完整視窗');
    await shoot('quick-result-tea-' + w + (dark ? '-dark' : '-light'));
    // 5. To 配裝比較: the same two sets, once; nothing of this page in 配裝比較's storage before it arrives.
    const before = await evaluate(`(()=>{const q=BisQuick.state(),M=BisQuick.M,c=M.ctx(q.duty,q.job,q.meal);
      return {L:M.pieceSig(c,q.mine),R:M.pieceSig(c,q.target.pieces),name:q.target.p.name,cmpKeys:Object.keys(localStorage).filter(k=>k.startsWith('rn.biscmp.')&&!/^rn\.biscmp\.(meal|foodOff)\./.test(k)).length,key:sessionStorage.getItem('rn.bisquick.handoff'),big:document.querySelector('#nearPlan .nb-big')?.textContent,href:document.getElementById('bqToCmp').getAttribute('href')}})()`);
    assert.equal(before.cmpKeys, 0, n + '：換裝建議沒有寫進配裝比較的 rn.biscmp.*');
    assert.equal(before.href, 'bis-compare.html?duty=tea&job=PLD', n + '：連結帶副本、職業（新分頁打開時就是一般的配裝比較）');
    assert.equal(before.key, null, n + '：按之前不寫交接資料');
    const nav = new Promise(r => on('Page.loadEventFired', r));
    await evaluate(`document.getElementById('bqToCmp').click();true`);
    await Promise.race([nav, sleep(30000)]);
    let arrived = false;for (let i = 0; i < 300 && !arrived; i++) { await sleep(100); try { arrived = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")'); } catch {} }
    assert.ok(arrived, n + '：配裝比較打開了');
    const after = await evaluate(`(()=>{const s=BisCompareHost.state(),M=BisCompareHost.model;return {duty:s.duty,job:s.job,L:M.pieceSig(s.ctx,s.L.pieces),R:M.pieceSig(s.ctx,s.R.pieces),Lname:s.L.name,Rname:s.R.name,Rkind:s.R.kind,
      key:sessionStorage.getItem('rn.bisquick.handoff'),url:location.search,quick:document.getElementById('quickLink')?.getAttribute('href'),msg:document.body.textContent.includes('已帶入換裝建議的那套')}})()`);
    assert.equal(after.duty + after.job, 'teaPLD', n + '：配裝比較是同一個副本和職業');
    assert.equal(after.L, before.L, n + '：左邊是同一套截圖裝備');
    assert.equal(after.R, before.R, n + '：右邊是同一個目標');
    assert.ok(after.Rname === before.name && after.Rkind === 'preset', n + '：右邊顯示成內建 BiS「' + before.name + '」：' + after.Rname + ' ' + after.Rkind);
    assert.equal(after.key, null, n + '：交接資料讀完就清掉');
    assert.equal(after.url, '?duty=tea&job=PLD', n + '：網址拿掉 from=quick（重新整理不會再帶一次）');
    assert.ok(after.msg, n + '：說已帶入，可以復原');
    after.big = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),x=()=>document.querySelector('#nearPlan .nb-big')?.textContent||'';
      for(let i=0;i<300&&!/→/.test(x());i++)await W(100);return x()})()`);
    assert.equal(after.big, before.big, n + '：配裝比較的下一步和換裝建議一樣（同一套、同樣不算食物）：' + JSON.stringify([before.big, after.big]));
    await evaluate('scrollTo(0,0);true'); await shoot('compare-from-quick-' + w + (dark ? '-dark' : '-light'));
    // 復原 brings back the two sides from before (empty for a first visit: the first look did not run first).
    const undo = await evaluate(`(async()=>{document.querySelector('[data-act=undo]').click();await new Promise(r=>setTimeout(r,200));const s=BisCompareHost.state();return {L:!!s.L,R:!!s.R}})()`);
    assert.deepEqual(undo, { L: false, R: false }, n + '：按復原回到原本（第一次來是空的）的兩邊');
    assert.equal(after.quick, 'bis-quick.html?duty=tea&job=PLD', n + '：配裝比較的「只想要答案？換裝建議」帶同一個副本和職業');
    // A reload of 配裝比較 does not put the sets in again (the key is gone), and an old or other-job key is ignored.
    await evaluate(`sessionStorage.setItem('rn.bisquick.handoff',JSON.stringify({v:1,at:Date.now()-11*60*1000,duty:'tea',job:'PLD',cur:{},tgt:{}}));true`);
    await go(w, h, dark, 'bis-compare.html?duty=tea&job=PLD&from=quick', '!!window.BisCompareHost&&!document.getElementById("bisLoad")');
    const old = await evaluate(`({key:sessionStorage.getItem('rn.bisquick.handoff'),msg:document.body.textContent.includes('已帶入換裝建議的那套')||document.body.textContent.includes('換裝建議帶過來的裝備讀不出來')})`);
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
    const st = async (pieces, want, label) => {
      const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));${pieces};BisCompareHost.put('L',p,'截圖裝備');
        for(let i=0;i<600&&(!BisQuick.state().near.res.today||document.querySelector('#nearPlan .nb-busy'));i++)await W(100);await W(200);scrollTo(0,0);
        return {h2:document.querySelector('#nearPlan h2')?.textContent,why:document.querySelector('#nearPlan .nb-why')?.textContent||'',go:!!document.getElementById('bqToCmp')}})()`);
      assert.ok(want.test(r.h2 + '｜' + r.why), n + ' ' + label + '：' + JSON.stringify(r));
      assert.ok(r.go, n + ' ' + label + '：還是可以到配裝比較看細節');
      await layout(n + ' ' + label);
    };
    const all = `const q=BisQuick.state(),M=BisQuick.M,core=BisQuick.core,c=M.ctx(q.duty,q.job,q.meal),sets=(core.presetsFor(q.duty)[q.job]||[]).map((x,i)=>core.context({duty:q.duty,job:q.job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:true})?.pieces).filter(x=>x&&M.full(c,x));`;
    await st(`${all}const p=M.clonePieces(q.target.pieces);`, /^已經和目標一樣/, '和目標一樣'); await shoot('quick-same' + sfx);
    await st(`${all}const p=sets.find(x=>M.pieceSig(c,x)!==M.pieceSig(c,q.target.pieces)&&M.nearBis(q.duty,q.job,q.meal,x,q.target.pieces,{mode:'today'}).state==='best');`, /目前已經是今天能拿到的最好配置/, '已經是最好');
    await shoot('quick-best' + sfx);
    await evaluate(`(()=>{BisQuick.core.presetsFor=(f=>d=>d==='ucob'?{}:f(d))(BisQuick.core.presetsFor);const s=document.getElementById('bqDuty');s.value='ucob';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    const np = await evaluate(`({st:document.querySelector('[data-bq-state]')?.dataset.bqState,text:document.querySelector('[data-bq-state]')?.textContent,card:!document.getElementById('nearPlan').hidden,tgt:document.getElementById('bqTarget').textContent,go:!!document.getElementById('bqToCmp'),link:document.querySelector('[data-bq-state] a')?.getAttribute('href')})`);
    assert.equal(np.st, 'nopreset', n + '：沒有內建 BiS 的副本：說明狀態');
    assert.ok(/絕巴哈・騎士 還沒有內建 BiS/.test(np.text) && /到配裝比較自己選目標/.test(np.text), n + '：說清楚是哪個組合、怎麼辦：' + np.text);
    assert.ok(!np.card && !np.go && !np.tgt, n + '：沒有目標就沒有小卡、沒有目標說明、沒有帶到比較頁的按鈕');
    assert.equal(np.link, 'bis-compare.html?duty=ucob&job=PLD', n + '：連到配裝比較同一個副本和職業');
    await layout(n + ' 沒有內建 BiS'); await shoot('quick-nopreset' + sfx);
  }
  // 8. Above the target: a built-in set of another duty can sit above this one's (one example is enough, 1366 light).
  {
    await fresh(1366, 900, false, 'duty=tea&job=SAM');
    const r = await evaluate(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),q=BisQuick.state(),M=BisQuick.M,core=BisQuick.core,c=M.ctx(q.duty,q.job,q.meal);
      const t=q.target.pieces,p={};c.slots.forEach((k,i)=>{if(i%2===0){p[k]=t[k];return}const kind=core.gearKind(k);
        const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(q.job)&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
        p[k]={gear:g,choice:'',melds:[]}});
      BisCompareHost.put('L',c.fillMelds(p,{target:null}).pieces,'截圖裝備');
      for(let i=0;i<600&&!BisQuick.state().near.res.today;i++)await W(100);await W(200);
      return {h2:document.querySelector('#nearPlan h2')?.textContent,why:document.querySelector('#nearPlan .nb-why')?.textContent||''}})()`);
    assert.equal(r.h2, '已經比目標高', '1366 已經比目標高：標題');
    assert.ok(/你目前已經比目標高 \d+\.\d\d%，不用換。/.test(r.why) && !/下面的逐格對照/.test(r.why), '1366 已經比目標高：一句說明，指到配裝比較：' + r.why);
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
  assert.deepEqual(pageErrors, [], '頁面沒有錯誤');
  console.log('bis-quick-ui: ok (1366/375 light/dark: 空白三步、辨識失敗、待確認、朋友兩張截圖（零式、絕亞）、結果和 nearBis 一致、交接到配裝比較同一套並清掉、和目標一樣、已經是最好、已經比目標高、沒有內建 BiS；觸控 44 px、不橫向捲動)');
  await cleanup();
} catch (e) { console.error('bis-quick-ui: FAIL', e?.stack || e); await cleanup(); process.exitCode = 1; }
