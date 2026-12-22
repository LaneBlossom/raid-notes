// 下一步 card (bis-compare.js nearHTML / nearWorker) in a real browser, at 1366 and 375:
// - right after both sides are complete: the current figure at once and 正在找…, no button; the plan comes from the
//   worker and does not move the focus;
// - the plan: 照這套換（N 格）, N rows, a 44px button inside the card; 照這套換 changes exactly those N slots on the left
//   as one undo step (已照這套換 N 格・復原, focus on 復原); after it, run again: nothing more today (R7);
//   復原 puts the left side back as it was;
// - 改看這套: the tomestone plan, and back;
// - a result for sides that changed while it ran is not shown (the card matches the sides on screen);
// - the same set on both sides: 已經和目標一樣, no button;
// - phones: 剩下差在這幾格 starts collapsed, the button is full width, nothing wider than the screen;
// - an ultimate (synced item level) gives a plan or 已經是… without an error.
// SHOTS=<folder>: also saves light and dark screenshots of the card at both widths there.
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
let slowNext = false;
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    // /__slow-next: the next bis-compare.js (the worker loading it, on a slow phone) answers after 4.5 s.
    if (p === '/__slow-next') { slowNext = true; res.writeHead(204); res.end(); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.js' && slowNext) { slowNext = false; const b = body; setTimeout(() => { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); res.end(b); }, 4500); return; }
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
if (!chromePath) { console.error('bis-near-bis-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-near-ui-'));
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
  const open = async (w, h, dark) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    await send('Page.navigate', { url: 'about:blank' }); await sleep(150);
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url: base + 'bis-compare.html?duty=cruiser&job=WAR' }); await Promise.race([loaded, sleep(30000)]);
    await evaluate('localStorage.clear();sessionStorage.clear();localStorage.setItem("rn.biscmp.sets.cruiser.WAR","{}");true');
    await send('Page.reload', { ignoreCache: true });
    let ready = false;
    for (let i = 0; i < 300 && !ready; i++) { await sleep(100); try { ready = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")'); } catch {} }
    assert.ok(ready, w + ': 頁面沒有載入');
  };
  // In the page: sets for one duty and job. tgt = the strongest built-in set; half = tgt with every other slot crafted.
  const SETS = `const h=window.BisCompareHost,core=h.core,M=h.model;
    const sets=(duty,job)=>{const meal=M.mealFor(duty,job,''),c=M.ctx(duty,job,meal);
      const all=(core.presetsFor(duty)[job]||[]).map((p,i)=>core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p)&&!Object.keys(M.unwearable(c,p)).length);
      const sc=p=>c.setMetrics(c.gearTotals(p).after,{meal}).score;all.sort((x,y)=>sc(y)-sc(x));
      const tgt=all[0],p={};
      c.slots.forEach((k,i)=>{if(i%2===0){p[k]=tgt[k];return}const kind=core.gearKind(k);
        const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(job)&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
        p[k]={gear:g,choice:'',melds:[]}});
      return {c,tgt,other:all[1]||null,half:c.fillMelds(p,{target:null}).pieces}};
    const sig=sd=>{const st=h.state();return M.pieceSig(st.ctx,st[sd].pieces)};
    const W=ms=>new Promise(r=>setTimeout(r,ms));
    const card=()=>document.getElementById('nearPlan');
    const until=async(f,ms=60000)=>{const t=Date.now();while(Date.now()-t<ms){if(f())return true;await W(100)}return false};`;
  const shots = process.env.SHOTS || '';
  const shoot = async name => {
    if (!shots) return;
    const box = await evaluate(`(()=>{const r=document.getElementById('nearPlan').getBoundingClientRect();return {x:0,y:Math.max(0,r.top+scrollY-12),w:innerWidth,h:Math.min(r.height+24+260,4000)}})()`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(shots, name + '.png'), Buffer.from(data, 'base64'));
  };

  for (const [w, h] of [[1366, 900], [375, 812]]) {
    await open(w, h, false);
    const r = await evaluate(`(async()=>{${SETS}
      const o={};const s=sets('cruiser','WAR');
      h.setContext('cruiser','WAR');h.put('R',s.tgt,'目標');
      // Focus somewhere else on the page: the card must not take it while (or after) it computes.
      const fx=document.createElement('button');fx.id='focusProbe';fx.textContent='probe';document.querySelector('.bc-page').prepend(fx);fx.focus();
      h.put('L',s.half,'我的');
      o.busy=card().hidden===false&&/正在算今天能做完的換法/.test(card().textContent)&&!card().querySelector('[data-act=nearApply]');
      o.nowAtOnce=/\\d+\\.\\d\\d%/.test(card().querySelector('.nb-big .n')?.textContent||'');
      o.got=await until(()=>card().querySelector('[data-act=nearApply]'));
      o.weeksDone=await until(()=>!card().querySelector('.nb-busy'));o.focusKept=document.activeElement===fx;fx.remove();
      const b=card().querySelector('[data-act=nearApply]');
      o.n=+(b.textContent.match(/（(\\d+) 格）/)||[])[1];o.rows=card().querySelectorAll('.nb-cols>.nb-box:first-child li').length;
      const br=b.getBoundingClientRect(),cr=card().getBoundingClientRect();o.btnH=br.height;o.btnIn=br.left>=cr.left&&br.right<=cr.right;o.btnFull=br.width>=cr.width-40;
      o.leftOpen=card().querySelector('.nb-left')?.open;o.wide=document.documentElement.scrollWidth<=innerWidth;
      o.head=card().querySelector('h2').textContent;o.after=card().querySelector('.nb-big .n.after')?.textContent;
      o.weeksAlt=!!card().querySelector('[data-act=nearMode][data-mode=weeks]');
      // 照這套換: exactly N slots change, one undo step, 復原 has the focus
      const before=M.clonePieces(h.state().L.pieces),s0=sig('L'),c=s.c;
      b.click();await W(50);
      const after=h.state().L.pieces;o.changed=c.slots.filter(k=>!M.samePiece(before[k],after[k])).length;
      o.done=card().querySelector('.nb-done')?.textContent||'';o.undoFocus=document.activeElement?.dataset?.act==='undo'&&card().contains(document.activeElement);
      // R7 in the page: run again on the result: nothing more today
      o.settled=await until(()=>/目前已經是今天能拿到的最好配置/.test(card().textContent)||card().querySelector('[data-act=nearApply]'));
      o.best=/目前已經是今天能拿到的最好配置/.test(card().textContent);o.again=card().querySelector('[data-act=nearApply]')?.textContent||'';
      // 復原
      card().querySelector('.nb-done [data-act=undo]').click();await W(50);
      o.undone=sig('L')===s0;o.backPlan=await until(()=>card().querySelector('[data-act=nearApply]'),5000);
      return o})()`);
    assert.ok(r.busy && r.nowAtOnce, w + ': 先出目前百分比和「正在找…」，還沒有按鈕：' + JSON.stringify(r));
    assert.ok(r.got, w + ': 方案算好會出現「照這套換」');
    assert.ok(r.focusKept, w + ': 算的時候和算好後都不搶焦點');
    assert.ok(r.n > 0 && r.n === r.rows, w + ': 按鈕的格數 = 要做的列數：' + r.n + '/' + r.rows);
    assert.ok(r.btnH >= 44 && r.btnIn, w + ': 主按鈕 44px 高、在卡片裡');
    assert.equal(r.head, '下一步：今天就能做完的換法', w + ': 預設給今天就能做完的那套');
    assert.ok(r.weeksAlt, w + ': WAR 半套：「願意存神典石」放第二選項');
    assert.equal(r.changed, r.n, w + ': 照這套換只動那 N 格');
    assert.match(r.done, new RegExp('^已照這套換 ' + r.n + ' 格'), w + ': 套用後寫已照這套換 N 格');
    assert.ok(r.undoFocus, w + ': 套用後焦點在「復原」');
    assert.ok(r.settled && r.best && !r.again, w + ': 套用後再算，今天沒有更多可換（R7）：' + r.again);
    assert.ok(r.undone && r.backPlan, w + ': 復原回到原本的左邊，方案又出現');
    assert.ok(r.wide, w + ': 沒有比畫面寬的東西');
    if (w < 768) { assert.equal(r.leftOpen, false, '375: 剩下差在這幾格預設收起'); assert.ok(r.btnFull, '375: 主按鈕滿版'); }
    else assert.equal(r.leftOpen, true, '1366: 剩下差在這幾格預設展開');
    await evaluate(`window.scrollTo(0,0);document.activeElement?.blur?.();true`);
    await shoot('near-' + w + '-light');

    // 改看這套 (tomestones) and back; screenshots dark
    const m = await evaluate(`(async()=>{${SETS}const o={};
      {const b=card().querySelector('[data-act=nearMode][data-mode=weeks]');b.focus();b.click()}await W(50);
      o.head=card().querySelector('h2').textContent;o.btn=card().querySelector('[data-act=nearApply]')?.dataset.mode;o.tomes=/神典石/.test(card().querySelector('.nb-cols h3')?.textContent||'');
      o.focus=document.activeElement?.dataset?.act==='nearMode';
      card().querySelector('[data-act=nearMode][data-mode=today]').click();await W(50);o.back=card().querySelector('h2').textContent;return o})()`);
    assert.deepEqual([m.head, m.btn, m.tomes, m.focus, m.back], ['下一步：存神典石的換法', 'weeks', true, true, '下一步：今天就能做完的換法'], w + ': 改看這套：' + JSON.stringify(m));
    if (shots) {
      await open(w, h, true);
      await evaluate(`(async()=>{${SETS}const s=sets('cruiser','WAR');h.setContext('cruiser','WAR');h.put('R',s.tgt,'目標');h.put('L',s.half,'我的');
        await until(()=>card().querySelector('[data-act=nearApply]'));scrollTo(0,0);return true})()`);
      await shoot('near-' + w + '-dark');
      await evaluate(`(async()=>{${SETS}const q=()=>card().querySelector('[data-act=nearMode][data-mode=weeks]');await until(q,30000);q().click();await W(50);return true})()`);
      await shoot('near-' + w + '-dark-weeks');
    }
  }

  // Stale results, the same set on both sides, an ultimate (1366)
  await open(1366, 900, false);
  const s2 = await evaluate(`(async()=>{${SETS}const o={};const s=sets('cruiser','WAR');
    h.setContext('cruiser','WAR');h.put('R',s.tgt,'目標');h.put('L',s.half,'我的');
    await W(30);h.put('R',s.other,'另一套');  // while the first job runs
    o.got=await until(()=>card().querySelector('[data-act=nearApply]')||/目前已經是今天/.test(card().textContent));
    const L=h.state().L.pieces,R=h.state().R.pieces,meal=M.mealFor('cruiser','WAR','');
    const want=M.nearBis('cruiser','WAR',meal,L,R,{mode:'today'});
    o.want=want.state==='plan'?want.after.toFixed(2)+'%':'best';o.shown=card().querySelector('.nb-big .n.after')?.textContent||(/目前已經是今天/.test(card().textContent)?'best':'');
    h.put('L',M.clonePieces(R),'一樣');await W(50);
    o.same=card().querySelector('h2')?.textContent;o.sameBtn=!!card().querySelector('[data-act=nearApply]');
    // 絕本: 絕亞 PLD, the synced item level
    const u=sets('tea','PLD');h.setContext('tea','PLD');h.put('R',u.tgt,'目標');h.put('L',u.half,'我的');
    o.ult=await until(()=>card().querySelector('[data-act=nearApply]')||/目前已經是/.test(card().textContent)||/算不出/.test(card().textContent));
    o.ultText=card().querySelector('h2')?.textContent+'｜'+(card().querySelector('.nb-big')?.textContent||'');o.ultErr=/算不出/.test(card().textContent);
    return o})()`);
  assert.ok(s2.got, '過時結果：算到一半換右邊，最後還是有結果');
  assert.equal(s2.shown, s2.want, '過時結果：畫面上的方案是現在這兩套的（不是換右邊之前的）');
  assert.deepEqual([s2.same, s2.sameBtn], ['已經和目標一樣', false], '兩邊一樣：一句話、沒有按鈕');
  assert.ok(s2.ult && !s2.ultErr, '絕本（絕亞 PLD）：有方案或已是最好，沒有錯誤：' + s2.ultText);
  // 結論卡: three states arch found on the preview (1366 and 375).
  // 1. A set above the target (tea SAM, half crafted): its own state, one sentence, no gap, no list, no button.
  // 2. A step that holds the GCD (tea SAM, the other set, with tomestones): 維持 GCD and how the GCD would move, never "+-".
  // 3. After applying (tea PLD, the other set, with tomestones): 剩下 lists no piece better than or as good as yours, and
  //    nothing you can get in this mode (the crafted 中庸禦敵項環 was listed).
  // Nowhere "+-", "還差 0.00%" or "剩下 0.00%".
  for (const [w, hh] of [[1366, 900], [375, 812]]) {
    await open(w, hh, false);
    const pre = `${SETS}const settle=()=>until(()=>card().querySelector('h2')&&!card().querySelector('.nb-busy'),60000);
      const bad=()=>(card().textContent.match(/\\+-|還差 0\\.00%|剩下 0\\.00%/)||[''])[0];`;
    const a = await evaluate(`(async()=>{${pre}const s=sets('tea','SAM');h.setContext('tea','SAM');h.put('R',s.tgt,'目標');h.put('L',s.half,'我的');await settle();scrollTo(0,0);
      const st=h.state(),gl=M.metrics(st.ctx,st.L.pieces,st.meal).gcd.toFixed(2),gr=M.metrics(st.ctx,st.R.pieces,st.meal).gcd.toFixed(2);
      return {gl,gr,h2:card().querySelector('h2').textContent,why:card().querySelector('.nb-why')?.textContent||'',btn:!!card().querySelector('[data-act=nearApply]'),left:!!card().querySelector('.nb-left'),bad:bad()}})()`);
    assert.equal(a.h2, '已經比目標高', w + ' 已超過目標：標題');
    assert.ok(/^你目前已經比目標高 \d+\.\d\d%，不用換。/.test(a.why), w + ' 已超過目標：一句說明：' + a.why);
    // tea SAM half is above the target at a slower GCD: the card says the GCD differs (not only 不用換).
    assert.notEqual(a.gl, a.gr, w + ' 已超過目標：這個樣本的 GCD 和目標不同');
    assert.ok(a.why.includes('只是 GCD 不同：你是 ' + a.gl + '，目標 ' + a.gr), w + ' 已超過目標：說 GCD 不同：' + a.why);
    assert.ok(!a.btn && !a.left && !a.bad, w + ' 已超過目標：沒有按鈕、沒有剩下清單、沒有怪數字：' + JSON.stringify(a));
    await shoot('near-ahead-' + w);
    const g = await evaluate(`(async()=>{${pre}const s=sets('tea','SAM');h.put('L',s.other,'另一套');await settle();
      card().querySelector('[data-act=nearMode][data-mode=weeks]')?.click();await W(150);scrollTo(0,0);
      return {rows:[...card().querySelectorAll('.nb-gcd')].map(e=>e.closest('li').textContent),note:card().querySelector('.nb-box .nb-note')?.textContent||'',bad:bad(),
        gains:[...card().querySelectorAll('.nb-g')].map(e=>e.textContent)}})()`);
    assert.ok(g.rows.length >= 1, w + ' 維持 GCD：有這種步驟：' + JSON.stringify(g));
    for (const r of g.rows) assert.ok(/維持 GCD \d\.\d\d/.test(r) && /少做這件，GCD 會變成 \d\.\d\d（變[慢快]）/.test(r), w + ' 維持 GCD：說清楚 GCD 怎麼變：' + r);
    assert.ok(/標「維持 GCD」的是為了守住 GCD/.test(g.note), w + ' 維持 GCD：下面有說明');
    assert.ok(!g.bad && g.gains.every(t => /^\+\d+\.\d\d%$|^維持 GCD \d\.\d\d$|^不到 0\.01%$/.test(t)), w + ' 每列的數字格式：' + JSON.stringify(g.gains));
    await shoot('near-gcd-' + w);
    const l = await evaluate(`(async()=>{${pre}const s=sets('tea','PLD');h.setContext('tea','PLD');h.put('R',s.tgt,'目標');h.put('L',s.other,'另一套');await settle();
      card().querySelector('[data-act=nearMode][data-mode=weeks]')?.click();await W(150);
      const b=card().querySelector('[data-act=nearApply]');const applied=!!b;b?.focus();b?.click();await W(300);await settle();
      card().querySelector('.nb-left')?.setAttribute('open','');scrollTo(0,0);
      return {applied,h2:card().querySelector('h2').textContent,left:[...card().querySelectorAll('.nb-left li')].map(e=>e.textContent),bad:bad()}})()`);
    assert.ok(l.applied, w + ' 套用後：有方案可以套用');
    assert.ok(!l.left.some(t => /項鍊/.test(t)), w + ' 套用後：剩下不列比你差的中庸禦敵項環：' + JSON.stringify(l.left));
    assert.ok(!l.left.some(t => /今天/.test(t)), w + ' 套用後：剩下不列今天拿得到的：' + JSON.stringify(l.left));
    assert.ok(!l.bad, w + ' 套用後：沒有怪數字：' + l.bad);
    await shoot('near-left-' + w);
    // 4. The same relic with its points moved (tea SAM, a built-in set whose plan moves them): a step 調光武配點 with how
    //    the points move, and 剩下 does not list that relic.
    const rl = await evaluate(`(async()=>{${pre}const meal=M.mealFor('tea','SAM',''),c=M.ctx('tea','SAM',meal),s=sets('tea','SAM');
      const all=(core.presetsFor('tea').SAM||[]).map((p,i)=>core.context({duty:'tea',job:'SAM',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p));
      const pick=all.find(p=>(M.nearBis('tea','SAM',meal,p,s.tgt,{mode:'today'}).steps||[]).some(x=>x.relic));
      if(!pick)return {pick:false};
      h.setContext('tea','SAM');h.put('R',s.tgt,'目標');h.put('L',pick,'有光武的一套');await settle();
      card().querySelector('.nb-left')?.setAttribute('open','');scrollTo(0,0);
      const rows=[...card().querySelectorAll('.nb-box:not(.nb-left) li')].map(e=>e.textContent);
      return {pick:true,relic:rows.filter(t=>t.includes('：調光武配點')),weapon:pick['武器'].gear.n,left:[...card().querySelectorAll('.nb-left li')].map(e=>e.textContent),bad:bad()}})()`);
    assert.ok(rl.pick, w + ' 調光武配點：樣本裡有這種方案');
    assert.equal(rl.relic.length, 1, w + ' 調光武配點：要做的事裡有一列：' + JSON.stringify(rl));
    assert.ok(/今天/.test(rl.relic[0]) && /(暴擊|直擊|信念|技能速度|堅韌) [+−]\d+(／(暴擊|直擊|信念|技能速度|堅韌) [+−]\d+)*/.test(rl.relic[0]), w + ' 調光武配點：寫出怎麼調、今天就能做：' + rl.relic[0]);
    assert.ok(!rl.left.some(t => t.includes(rl.weapon)), w + ' 調光武配點：剩下不列你身上這把光武：' + JSON.stringify(rl.left));
    assert.ok(!rl.bad, w + ' 調光武配點：沒有怪數字');
    await shoot('near-relic-' + w);
  }
  // 裝備圖 and 魔晶石 on the card (WAR half crafted; tea PLD, the other set, before applying), light and dark, 1366 and 375:
  // every row of 要做的事 and 剩下 has the piece's icon (an image, or the slot's first character when it has none or fails);
  // the text sits beside the icon and stays inside the row; 剩下 writes the target piece's materia exactly as nearBis's
  // left gives them (same wording as 要做的事: 鑲 2 顆暴擊石＋1 顆信念石), and the stone count adds up.
  for (const [w, hh] of [[1366, 900], [375, 812]]) for (const dark of [false, true]) {
    await open(w, hh, dark);
    for (const [duty, job, which, tag] of [['cruiser', 'WAR', 'half', 'war-half'], ['tea', 'PLD', 'other', 'tea-pld']]) {
      const r = await evaluate(`(async()=>{${SETS}const s=sets('${duty}','${job}');h.setContext('${duty}','${job}');h.put('R',s.tgt,'目標');h.put('L',s.${which},'我的');
        await until(()=>card().querySelector('h2')&&!card().querySelector('.nb-busy'),60000);
        card().querySelector('.nb-left')?.setAttribute('open','');await W(150);scrollTo(0,0);
        const st=h.state(),c=st.ctx,want=M.nearBis('${duty}','${job}',st.meal,st.L.pieces,st.R.pieces,{mode:'today'});
        const row=li=>{const ic=li.querySelector('.nb-w>.ic'),tx=li.querySelector('.nb-tx'),a=ic?.getBoundingClientRect(),b=tx?.getBoundingClientRect(),L=li.getBoundingClientRect();
          const sl=li.querySelector('.nb-st'),how=sl?.previousElementSibling?.previousElementSibling;
          const im=ic?.querySelector('img');return {img:im?(im.complete&&im.naturalWidth>0?'loaded':'pending'):'none',stone:sl?sl.textContent:null,first:li.querySelector('.nb-tx>small')?.textContent||'',own:!!(sl&&how&&sl.getBoundingClientRect().top>=how.getBoundingClientRect().bottom-1),k:li.querySelector('.nb-k')?.textContent,text:tx?.textContent||'',ic:ic?(ic.tagName==='IMG'?'img':ic.textContent):'',
            beside:!!(a&&b&&b.left>=a.right-0.5),inside:!!(b&&b.right<=L.right+0.5&&tx.scrollWidth<=tx.clientWidth+1)}};
        const slotOf=Object.fromEntries([...(want.steps||[]),...(want.left||[])].map(x=>[x.k,(x.gear.slot||'').slice(0,1)]));
        return {slotOf,state:want.state,steps:[...card().querySelectorAll('.nb-box:not(.nb-left) li')].map(row),left:[...card().querySelectorAll('.nb-left li')].map(row),
          wantSteps:(want.steps||[]).map(x=>({k:x.k,st:x.stones?(x.swap?x.stones.replace(/^換 /,'鑲 '):x.stones):''})),
          want:(want.left||[]).map(x=>({k:x.k,n:x.gear.n,st:(x.melds||[]).some(Boolean)?c.routeStoneText(x.gear,[],x.melds).replace(/^換 /,'鑲 '):'',count:(x.melds||[]).filter(Boolean).length}))}})()`);
      const n = w + (dark ? ' 深色 ' : ' 淺色 ') + tag;
      assert.ok((tag !== 'war-half' || r.steps.length >= 1) && r.left.length >= 1, n + '：有列（WAR 半套兩區都有；絕亞 PLD 今天已是最好，只有剩下）：' + JSON.stringify({ s: r.steps.length, l: r.left.length, state: r.state }));
      for (const x of [...r.steps, ...r.left]) {
        assert.ok(x.ic, n + ' ' + x.k + '：有裝備圖：' + JSON.stringify(x));
        // The test blocks other sites, so icons fail here: the fallback is the slot's first character, never the generic 裝.
        // The slot's first character is always in the box, under the image: an image that does not load (blocked here,
        // or lazy and not started) never leaves an empty box.
        assert.equal(x.ic, r.slotOf[x.k], n + ' ' + x.k + '：圖示框裡墊著部位首字：' + JSON.stringify(x));
        assert.ok(x.img !== 'pending' || x.ic, n + ' ' + x.k + '：沒有空方框');
        assert.ok(x.beside && x.inside, n + ' ' + x.k + '：文字在圖旁邊、沒有超出這一列：' + JSON.stringify(x));
      }
      assert.deepEqual(r.left.map(x => x.k), r.want.map(x => x.k), n + '：剩下的格子和 nearBis 一樣');
      // 要做的事: the materia on a line of its own too, labelled 魔晶石 (鑲 for a new piece; the step's words for 重鑲).
      assert.deepEqual(r.steps.map(x => x.k), r.wantSteps.map(x => x.k), n + '：要做的事和 nearBis 一樣');
      for (const [i, x] of r.wantSteps.entries()) {
        const y = r.steps[i];
        if (x.st) {
          assert.equal(y.stone, '魔晶石' + x.st, n + ' 要做的事 ' + x.k + '：魔晶石那一行：' + JSON.stringify(y));
          assert.ok(y.own && !/顆/.test(y.first), n + ' 要做的事 ' + x.k + '：魔晶石自己一行，不接在取得方式後面：' + y.first);
        } else assert.equal(y.stone, null, n + ' 要做的事 ' + x.k + '：沒有魔晶石就不寫那一行');
      }
      if (tag === 'war-half') assert.ok(r.wantSteps.some(x => x.st), n + '：樣本裡要做的事至少一格有魔晶石');
      for (const [i, x] of r.want.entries()) {
        const t = r.left[i].text;
        assert.ok(t.includes(x.n), n + ' ' + x.k + '：裝備名稱');
        // The materia on a line of their own, labelled 魔晶石, worded as in 要做的事 (鑲 2 顆直擊石), below the how-to-get line.
        if (x.st) {
          assert.equal(r.left[i].stone, '魔晶石' + x.st, n + ' ' + x.k + '：魔晶石那一行要寫「魔晶石' + x.st + '」：' + t);
          assert.ok(r.left[i].own, n + ' ' + x.k + '：魔晶石在取得方式下面自己一行');
        } else assert.ok(r.left[i].stone === null && !/鑲 \d/.test(t), n + ' ' + x.k + '：目標沒鑲就不寫：' + t);
        const said = [...t.matchAll(/(\d+) 顆/g)].reduce((a, m) => a + +m[1], 0);
        assert.equal(said, x.count, n + ' ' + x.k + '：寫的顆數加起來等於目標的魔晶石數：' + t);
      }
      assert.ok(r.want.some(x => x.st), n + '：樣本裡剩下至少一格有魔晶石');
      await shoot('icons-' + tag + '-' + w + (dark ? '-dark' : '-light'));
    }
  }
  // A slow answer (a phone loading the worker's scripts slowly, or a long search): 正在算… at once, the longer note only
  // after 3 s, gone with the result. A fresh page, so the worker starts here and its bis-compare.js comes 4.5 s late.
  {
    await open(1366, 900, false);
    await evaluate(`fetch('/__slow-next').then(()=>true)`);
    const sl = await evaluate(`(async()=>{${SETS}const o={};const s=sets('cruiser','PLD');
      h.setContext('cruiser','PLD');h.put('R',s.tgt,'目標');const t0=performance.now();h.put('L',s.half,'我的');
      const st=()=>({busy:/正在算今天能做完的換法/.test(card().textContent),note:/要算久一點/.test(card().textContent),t:Math.round(performance.now()-t0)});
      await W(1500);o.early=st();await until(()=>st().note||!st().busy,8000);o.late=st();
      await until(()=>!card().querySelector('.nb-busy'),60000);o.done=st();o.btn=!!card().querySelector('[data-act=nearApply]');return o})()`);
    assert.ok(sl.early.busy && !sl.early.note, '慢的時候：一開始只寫正在算…：' + JSON.stringify(sl));
    assert.ok(sl.late.busy && sl.late.note && sl.late.t >= 3000, '慢的時候：超過 3 秒多一句要算久一點：' + JSON.stringify(sl));
    assert.ok(sl.btn && !sl.done.note && sl.done.t >= 4500, '慢的時候：算好後說明消失、有按鈕：' + JSON.stringify(sl));
  }
  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('bis-near-bis-ui: ok (1366/375: 先出百分比、不搶焦點、照這套換 N 格、復原、套用後再算沒有更多、改看這套; 過時結果、兩邊一樣、絕亞)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
