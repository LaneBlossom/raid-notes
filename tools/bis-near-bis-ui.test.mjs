// 下一步 (bis-near-card.js on M.nearBis / the worker) in a real browser, at 1366 and 375. The card lives on 換裝建議
// (bis-quick.html, 站主 2026-12-23); 配裝比較 shows one line of it with 看換裝建議 →.
// 換裝建議 (我的裝備 put through the screenshot panel's host, the target one of the site's sets, chosen and kept):
// - right after 我的裝備 is complete: the current figure at once and 正在算…; the plan comes from the worker and does not
//   move the focus;
// - the plan: N rows each with 換好了 (44 px, inside the card); 剩下 open at 1366, folded at 375; nothing wider than the
//   screen; all N marked → 直接用換好的算下一步 → run again on that: nothing more today (R7);
// - 改看這套: the tomestone plan, and back;
// - a result for a target that changed while it ran is not shown (the card matches the target on screen);
// - 和目標一樣; an ultimate (synced item level) gives a plan or 已經是… without an error;
// - 已經比目標高 (another GCD): one sentence and the GCDs; 維持 GCD rows say how the GCD moves; 剩下 lists nothing you can
//   get in this mode; 調光武配點; icons and 魔晶石 on every row; a slow worker: 正在算… then the longer note after 3 s.
// 配裝比較: one line right under the comparison: what today's plan comes to (the same as M.nearBis), 看換裝建議 → (44 px),
//   no card, no 照這套換; the same set on both sides and a left side above the right one say so in the line.
// SHOTS=<folder>: also saves screenshots of the card and the line there.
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
  // 換裝建議 on duty / job, storage cleared, the site's sets read.
  const READY = '!!window.BisQuick&&!document.getElementById("bisLoad")&&!document.querySelector("[data-bq-state=loading]")';
  const go = async (w, h, dark, url, ready) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    await send('Page.navigate', { url: 'about:blank' }); await sleep(150);
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url: base + url }); await Promise.race([loaded, sleep(30000)]);
    let ok = false;
    for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate(ready); } catch {} }
    assert.ok(ok, w + ': ' + url + ' 沒有載入');
  };
  const open = async (w, h, dark, duty = 'cruiser', job = 'WAR') => {
    await go(w, h, dark, 'bis-quick.html?duty=' + duty + '&job=' + job, READY);
    await evaluate('localStorage.clear();sessionStorage.clear();true');
    await go(w, h, dark, 'bis-quick.html?duty=' + duty + '&job=' + job, READY);
  };
  // In the page (換裝建議): the sets of one duty and job. tgt = the target the page opened on (the site's 畢業 at the
  // original table's GCD), kept as chosen so a screenshot set does not move it; half = tgt with every other slot a
  // market piece; other = the strongest outside table set, as gear someone wears; rows = the site's sets.
  // to(duty,job): switch the page there (the bar's menus); mine(p): 我的裝備 through the screenshot panel's host.
  const SETS = `const M=BisQuick.M,core=BisQuick.core;
    const W=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(f,ms=60000)=>{const t=Date.now();while(Date.now()-t<ms){if(f())return true;await W(100)}return false};
    const card=()=>document.getElementById('nearPlan');
    const to=async(duty,job)=>{const q=BisQuick.state();if(q.duty!==duty){const s=document.getElementById('bqDuty');s.value=duty;s.dispatchEvent(new Event('change',{bubbles:true}))}
      if(q.job!==job){const s=document.getElementById('bqJob');s.value=job;s.dispatchEvent(new Event('change',{bubbles:true}))}
      await RNBisOwn.load(duty);await W(50)};
    const goal=i=>{const q=BisQuick.state();localStorage.setItem('rn.bisquick.goal.'+q.duty+'.'+q.job,JSON.stringify(i))};
    const mine=p=>BisCompareHost.put('L',p,'截圖裝備');
    const sets=async(duty,job)=>{await to(duty,job);const q=BisQuick.state(),t=q.target;goal(t.i);
      const meal=q.meal,c=M.ctx(duty,job,meal),tgt=t.pieces,p={};
      c.slots.forEach((k,i)=>{if(i%2===0){p[k]=tgt[k];return}const kind=core.gearKind(k);
        const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes(job)&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
        p[k]={gear:g,choice:'',melds:[]}});
      const all=(core.presetsFor(duty)[job]||[]).map((p,i)=>core.context({duty,job,reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p)&&!Object.keys(M.unwearable(c,p)).length);
      const sc=p=>c.setMetrics(c.gearTotals(p).after,{meal}).score;all.sort((x,y)=>sc(y)-sc(x));
      return {c,meal,t,tgt,rows:BisQuick.rowsOf(duty,job),table:all,other:all.find(x=>M.pieceSig(c,x)!==M.pieceSig(c,tgt))||null,half:c.fillMelds(p,{target:null}).pieces}};
    const settle=()=>until(()=>card().querySelector('h2')&&!card().querySelector('.nb-busy'),60000);`;
  const shots = process.env.SHOTS || '';
  const shoot = async (name, sel = '#nearPlan') => {
    if (!shots) return;
    const box = await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:0,y:Math.max(0,r.top+scrollY-12),w:innerWidth,h:Math.min(r.height+24+120,4000)}})()`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(shots, name + '.png'), Buffer.from(data, 'base64'));
  };

  for (const [w, h] of [[1366, 900], [375, 812]]) {
    await open(w, h, false);
    const r = await evaluate(`(async()=>{${SETS}
      const o={};const s=await sets('cruiser','WAR');
      // Focus somewhere else on the page: the card must not take it while (or after) it computes.
      const fx=document.createElement('button');fx.id='focusProbe';fx.textContent='probe';document.querySelector('.bq-page').prepend(fx);fx.focus();
      mine(s.half);
      o.busy=card().hidden===false&&/正在算今天能做完的換法/.test(card().textContent)&&!card().querySelector('.nb-mk');
      o.nowAtOnce=/\\d+\\.\\d\\d%/.test(card().querySelector('.nb-big .n')?.textContent||'');
      o.got=await until(()=>card().querySelector('.nb-todo .nb-mk'));
      o.weeksDone=await until(()=>!card().querySelector('.nb-busy'));o.focusKept=document.activeElement===fx;fx.remove();
      const T=BisQuick.state().near.res.today;o.n=T.steps?.length;o.rows=card().querySelectorAll('.nb-todo > ul > li').length;
      const want=M.nearBis('cruiser','WAR',s.meal,s.half,s.tgt,{mode:'today'});o.same=want.steps.map(x=>x.k).join()===T.steps.map(x=>x.k).join()&&want.after.toFixed(2)===T.after.toFixed(2);
      const cr=card().getBoundingClientRect();o.btns=[...card().querySelectorAll('.nb-todo .nb-mk')].map(b=>{const r=b.getBoundingClientRect();return {h:r.height,in:r.left>=cr.left&&r.right<=cr.right,t:b.textContent}});
      o.leftOpen=card().querySelector('.nb-left')?.open;o.wide=document.documentElement.scrollWidth<=innerWidth;
      o.head=card().querySelector('h2').textContent;
      o.weeksAlt=!!card().querySelector('[data-act=nearMode][data-mode=weeks]');
      // R7: every step 換好了, then 直接用換好的算下一步: nothing more today on that set.
      for(let i=0;i<20;i++){const b=card().querySelector('.nb-todo > ul > li .nb-mk');if(!b)break;b.click();await W(30)}
      o.allDone=/今天的換法都換好了/.test(card().querySelector('h2').textContent);
      card().querySelector('[data-bq=adopt]')?.click();
      o.settled=await until(()=>/目前已經是今天能拿到的最好配置/.test(card().textContent)||card().querySelector('.nb-todo .nb-mk'));
      o.best=/目前已經是今天能拿到的最好配置/.test(card().textContent);o.again=card().querySelectorAll('.nb-todo .nb-mk').length;
      return o})()`);
    assert.ok(r.busy && r.nowAtOnce, w + ': 先出目前百分比和「正在算…」，還沒有按鈕：' + JSON.stringify(r));
    assert.ok(r.got, w + ': 方案算好會出現每列的「換好了」');
    assert.ok(r.focusKept, w + ': 算的時候和算好後都不搶焦點');
    assert.ok(r.same, w + ': 小卡的方案和 M.nearBis 一樣');
    assert.ok(r.n > 0 && r.n === r.rows && r.btns.length === r.n, w + ': 要做的列數 = 方案的步數，每列一個按鈕：' + r.n + '/' + r.rows + '/' + r.btns.length);
    assert.ok(r.btns.every(b => b.h >= 44 && b.in && b.t === '換好了'), w + ': 換好了 44px 高、在卡片裡：' + JSON.stringify(r.btns[0]));
    assert.equal(r.head, '下一步：今天就能做完的換法', w + ': 預設給今天就能做完的那套');
    assert.ok(r.weeksAlt, w + ': WAR 半套：「願意存神典石」放第二選項');
    assert.ok(r.allDone, w + ': 每列都換好了：標題說都換好了');
    assert.ok(r.settled && r.best && !r.again, w + ': 用換好的再算，今天沒有更多可換（R7）：' + r.again);
    assert.ok(r.wide, w + ': 沒有比畫面寬的東西');
    if (w < 768) assert.equal(r.leftOpen, false, '375: 剩下差在這幾格預設收起');
    else assert.equal(r.leftOpen, true, '1366: 剩下差在這幾格預設展開');

    // 改看這套 (tomestones) and back
    const m = await evaluate(`(async()=>{${SETS}const o={};const s=await sets('cruiser','WAR');mine(s.half);await settle();
      {const b=card().querySelector('[data-act=nearMode][data-mode=weeks]');b.focus();b.click()}await W(50);
      o.head=card().querySelector('h2').textContent;o.tomes=/神典石/.test(card().querySelector('.nb-cols h3')?.textContent||'');
      o.focus=document.activeElement?.dataset?.act==='nearMode';
      card().querySelector('[data-act=nearMode][data-mode=today]').click();await W(50);o.back=card().querySelector('h2').textContent;
      scrollTo(0,0);return o})()`);
    assert.deepEqual([m.head, m.tomes, m.focus, m.back], ['下一步：存神典石的換法', true, true, '下一步：今天就能做完的換法'], w + ': 改看這套：' + JSON.stringify(m));
    await shoot('near-' + w + '-light');
  }

  // A target changed while the plan runs, the same set as the target, an ultimate (1366)
  await open(1366, 900, false);
  const s2 = await evaluate(`(async()=>{${SETS}const o={};const s=await sets('cruiser','WAR');
    mine(s.half);await W(30);
    // while the first job runs: another of the site's sets, chosen under 換目標
    document.querySelector('[data-bq=goal]').click();await W(30);
    const b=[...document.querySelectorAll('#bqPick .bq-set')].find(x=>x.getAttribute('aria-pressed')==='false');o.to=b.dataset.bqGoal;b.click();
    o.got=await until(()=>BisQuick.state().near.res.today&&!card().querySelector('.nb-busy'));
    const q=BisQuick.state(),want=M.nearBis('cruiser','WAR',q.meal,q.mine,q.target.pieces,{mode:'today'}),got=q.near.res.today;
    o.target=q.target.i;o.want=want.state+':'+(want.after?.toFixed(2)||'');o.shown=got.state+':'+(got.after?.toFixed(2)||'');
    goal(q.target.i);mine(M.clonePieces(q.target.pieces));await W(50);
    o.same=card().querySelector('h2')?.textContent;o.sameBtn=!!card().querySelector('.nb-mk');
    // 絕本: 絕亞 PLD, the synced item level
    const u=await sets('tea','PLD');mine(u.half);
    o.ult=await until(()=>card().querySelector('.nb-mk')||/目前已經是/.test(card().textContent)||/算不出/.test(card().textContent));
    o.ultText=card().querySelector('h2')?.textContent+'｜'+(card().querySelector('.nb-big')?.textContent||'');o.ultErr=/算不出/.test(card().textContent);
    return o})()`);
  assert.ok(s2.got && s2.target === s2.to, '換目標：算到一半換目標，最後還是有結果：' + JSON.stringify(s2));
  assert.equal(s2.shown, s2.want, '換目標：畫面上的方案是現在這個目標的（不是換之前的）');
  assert.deepEqual([s2.same, s2.sameBtn], ['已經和目標一樣', false], '和目標一樣：一句話、沒有按鈕');
  assert.ok(s2.ult && !s2.ultErr, '絕本（絕亞 PLD）：有方案或已是最好，沒有錯誤：' + s2.ultText);

  // 結論卡 (1366 and 375):
  // 1. Above the target: the target is the site's weakest set of tea SAM, 我的裝備 its strongest set at another GCD: its own
  //    state, one sentence with the two GCDs, no gap, no list, no button.
  // 2. A step that holds the GCD (the first of a few samples whose tomestone plan has one): 維持 GCD and how the GCD would
  //    move, never "+-".
  // 3. 剩下 lists nothing you can get in this mode (tea PLD, the outside table's set as 我的裝備, tomestones).
  // 4. 調光武配點 (tea SAM, a set worn whose plan moves the relic's points): a step with how the points move, and 剩下 does not
  //    list that relic.
  // Nowhere "+-", "還差 0.00%" or "剩下 0.00%".
  for (const [w, hh] of [[1366, 900], [375, 812]]) {
    await open(w, hh, false, 'tea', 'SAM');
    const pre = `${SETS}const bad=()=>(card().textContent.match(/\\+-|還差 0\\.00%|剩下 0\\.00%/)||[''])[0];`;
    const a = await evaluate(`(async()=>{${pre}const s=await sets('tea','SAM');
      const by=s.rows.slice().sort((x,y)=>x.score-y.score),lo=by[0],hi=by.reverse().find(r=>r.gcdT!==lo.gcdT);
      goal(lo.i);mine(M.clonePieces(hi.pieces));await settle();scrollTo(0,0);
      const q=BisQuick.state(),c=M.ctx(q.duty,q.job,q.meal),gl=M.metrics(c,q.mine,q.meal).gcd.toFixed(2),gr=M.metrics(c,q.target.pieces,q.meal).gcd.toFixed(2);
      return {gl,gr,h2:card().querySelector('h2').textContent,why:card().querySelector('.nb-why')?.textContent||'',btn:!!card().querySelector('.nb-mk'),left:!!card().querySelector('.nb-left'),bad:bad()}})()`);
    assert.equal(a.h2, '已經比目標高', w + ' 已超過目標：標題');
    assert.ok(/^你目前已經比目標高 \d+\.\d\d%，不用換。/.test(a.why), w + ' 已超過目標：一句說明：' + a.why);
    assert.notEqual(a.gl, a.gr, w + ' 已超過目標：這個樣本的 GCD 和目標不同');
    assert.ok(a.why.includes('只是 GCD 不同：你是 ' + a.gl + '，目標 ' + a.gr), w + ' 已超過目標：說 GCD 不同：' + a.why);
    assert.ok(!a.btn && !a.left && !a.bad, w + ' 已超過目標：沒有按鈕、沒有剩下清單、沒有怪數字：' + JSON.stringify(a));
    await shoot('near-ahead-' + w);
    const g = await evaluate(`(async()=>{${pre}const o={tried:[]};
      for(const [d,j] of [['tea','SAM'],['tea','PLD'],['cruiser','WAR'],['cruiser','PLD'],['tea','WHM']]){
        const s=await sets(d,j);for(const p of [s.other,s.half].filter(Boolean)){
          mine(p);await settle();card().querySelector('[data-act=nearMode][data-mode=weeks]')?.click();await W(150);
          const rows=[...card().querySelectorAll('.nb-gcd')].map(e=>e.closest('li').textContent);o.tried.push(d+j+':'+rows.length);
          if(rows.length){scrollTo(0,0);return {...o,rows,note:card().querySelector('.nb-box .nb-note')?.textContent||'',bad:bad(),gains:[...card().querySelectorAll('.nb-g')].map(e=>e.textContent)}}
          card().querySelector('[data-act=nearMode][data-mode=today]')?.click();await W(50)}}
      return {...o,rows:[]}})()`);
    assert.ok(g.rows.length >= 1, w + ' 維持 GCD：樣本裡有這種步驟：' + JSON.stringify(g.tried));
    for (const r of g.rows) assert.ok(/維持 GCD \d\.\d\d/.test(r) && /少做這件，GCD 會變成 \d\.\d\d（變[慢快]）/.test(r), w + ' 維持 GCD：說清楚 GCD 怎麼變：' + r);
    assert.ok(/標「維持 GCD」的是為了守住 GCD/.test(g.note), w + ' 維持 GCD：下面有說明');
    assert.ok(!g.bad && g.gains.every(t => /^\+\d+\.\d\d%$|^維持 GCD \d\.\d\d$|^不到 0\.01%$/.test(t)), w + ' 每列的數字格式：' + JSON.stringify(g.gains));
    await shoot('near-gcd-' + w);
    const l = await evaluate(`(async()=>{${pre}const s=await sets('tea','PLD');mine(s.other);await settle();
      card().querySelector('[data-act=nearMode][data-mode=weeks]')?.click();await W(150);
      card().querySelector('.nb-left')?.setAttribute('open','');scrollTo(0,0);
      return {mode:card().querySelector('h2').textContent,left:[...card().querySelectorAll('.nb-left li')].map(e=>e.textContent),bad:bad()}})()`);
    assert.ok(!l.left.some(t => /今天/.test(t)), w + ' 剩下：不列這個方式今天拿得到的：' + JSON.stringify(l.left));
    assert.ok(!l.bad, w + ' 剩下：沒有怪數字：' + l.bad);
    await shoot('near-left-' + w);
    const rl = await evaluate(`(async()=>{${pre}let pick=null;
      for(const j of ['SAM','DRG','MNK','PLD','WAR','BLM','WHM','BRD']){const s=await sets('tea',j);
        pick=[...s.table,...s.rows.map(r=>r.pieces)].find(p=>(M.nearBis('tea',j,s.meal,p,s.tgt,{mode:'today'}).steps||[]).some(x=>x.relic));if(pick)break}
      if(!pick)return {pick:false};
      mine(pick);await settle();
      card().querySelector('.nb-left')?.setAttribute('open','');scrollTo(0,0);
      const rows=[...card().querySelectorAll('.nb-box:not(.nb-left) li')].map(e=>e.textContent);
      return {pick:true,relic:rows.filter(t=>t.includes('：調光武配點')),weapon:pick['武器'].gear.n,left:[...card().querySelectorAll('.nb-left li')].map(e=>e.textContent),bad:bad()}})()`);
    if (!rl.pick) console.log('  （' + w + '：絕亞目前沒有要調光武配點的樣本：略過那一項）');
    else {
      assert.equal(rl.relic.length, 1, w + ' 調光武配點：要做的事裡有一列：' + JSON.stringify(rl));
      assert.ok(/今天/.test(rl.relic[0]) && /(暴擊|直擊|信念|技能速度|堅韌) [+−]\d+(／(暴擊|直擊|信念|技能速度|堅韌) [+−]\d+)*/.test(rl.relic[0]), w + ' 調光武配點：寫出怎麼調、今天就能做：' + rl.relic[0]);
      assert.ok(!rl.left.some(t => t.includes(rl.weapon)), w + ' 調光武配點：剩下不列你身上這把光武：' + JSON.stringify(rl.left));
      assert.ok(!rl.bad, w + ' 調光武配點：沒有怪數字');
      await shoot('near-relic-' + w);
    }
  }
  // 裝備圖 and 魔晶石 on the card (WAR half; tea PLD half), light and dark, 1366 and 375:
  // every row of 要做的事 and 剩下 has the piece's icon (an image, or the slot's first character when it has none or fails);
  // the text sits beside the icon and stays inside the row; 剩下 writes the target piece's materia exactly as nearBis's
  // left gives them (same wording as 要做的事: 鑲 2 顆暴擊石＋1 顆信念石), and the stone count adds up.
  for (const [w, hh] of [[1366, 900], [375, 812]]) for (const dark of [false, true]) {
    await open(w, hh, dark);
    for (const [duty, job, which, tag] of [['cruiser', 'WAR', 'half', 'war-half'], ['tea', 'PLD', 'half', 'tea-pld']]) {
      const r = await evaluate(`(async()=>{${SETS}const s=await sets('${duty}','${job}');mine(s.${which});await settle();
        card().querySelector('.nb-left')?.setAttribute('open','');await W(150);scrollTo(0,0);
        const q=BisQuick.state(),c=M.ctx(q.duty,q.job,q.meal),want=M.nearBis('${duty}','${job}',q.meal,q.mine,q.target.pieces,{mode:'today'});
        const row=li=>{const ic=li.querySelector('.nb-w>.ic'),tx=li.querySelector('.nb-tx'),a=ic?.getBoundingClientRect(),b=tx?.getBoundingClientRect(),L=li.getBoundingClientRect();
          const sl=li.querySelector('.nb-st'),how=sl?.previousElementSibling?.previousElementSibling;
          const im=ic?.querySelector('img');return {img:im?(im.complete&&im.naturalWidth>0?'loaded':'pending'):'none',stone:sl?sl.textContent:null,first:li.querySelector('.nb-tx>small:not(.nb-st)')?.textContent||'',own:!!(sl&&how&&sl.getBoundingClientRect().top>=how.getBoundingClientRect().bottom-1),k:li.querySelector('.nb-k')?.textContent,text:tx?.textContent||'',ic:ic?(ic.tagName==='IMG'?'img':ic.textContent):'',
            beside:!!(a&&b&&b.left>=a.right-0.5),inside:!!(b&&b.right<=L.right+0.5&&tx.scrollWidth<=tx.clientWidth+1)}};
        const slotOf=Object.fromEntries([...(want.steps||[]),...(want.left||[])].map(x=>[x.k,(x.gear.slot||'').slice(0,1)]));
        return {slotOf,state:want.state,steps:[...card().querySelectorAll('.nb-todo > ul > li')].map(row),left:[...card().querySelectorAll('.nb-left li')].map(row),
          wantSteps:(want.steps||[]).map(x=>({k:x.k,st:x.stones?(x.swap?x.stones.replace(/^換 /,'鑲 '):x.stones):''})),
          want:(want.left||[]).map(x=>({k:x.k,n:x.gear.n,st:(x.melds||[]).some(Boolean)?c.routeStoneText(x.gear,[],x.melds).replace(/^換 /,'鑲 '):'',count:(x.melds||[]).filter(Boolean).length}))}})()`);
      const n = w + (dark ? ' 深色 ' : ' 淺色 ') + tag;
      assert.ok((tag !== 'war-half' || r.steps.length >= 1) && r.left.length >= 1, n + '：有列（WAR 半套兩區都有；剩下至少一件）：' + JSON.stringify({ s: r.steps.length, l: r.left.length, state: r.state }));
      for (const x of [...r.steps, ...r.left]) {
        assert.ok(x.ic, n + ' ' + x.k + '：有裝備圖：' + JSON.stringify(x));
        // The test blocks other sites, so icons fail here: the fallback is the slot's first character, never the generic 裝.
        assert.equal(x.ic, r.slotOf[x.k], n + ' ' + x.k + '：圖示框裡墊著部位首字：' + JSON.stringify(x));
        assert.ok(x.img !== 'pending' || x.ic, n + ' ' + x.k + '：沒有空方框');
        assert.ok(x.beside && x.inside, n + ' ' + x.k + '：文字在圖旁邊、沒有超出這一列：' + JSON.stringify(x));
      }
      assert.deepEqual(r.left.map(x => x.k), r.want.map(x => x.k), n + '：剩下的格子和 nearBis 一樣');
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
    await open(1366, 900, false, 'cruiser', 'PLD');
    await evaluate(`fetch('/__slow-next').then(()=>true)`);
    const sl = await evaluate(`(async()=>{${SETS}const o={};const s=await sets('cruiser','PLD');const t0=performance.now();mine(s.half);
      const st=()=>({busy:/正在算今天能做完的換法/.test(card().textContent),note:/要算久一點/.test(card().textContent),t:Math.round(performance.now()-t0)});
      await W(1500);o.early=st();await until(()=>st().note||!st().busy,8000);o.late=st();
      await until(()=>!card().querySelector('.nb-busy'),60000);o.done=st();o.btn=!!card().querySelector('.nb-mk');return o})()`);
    assert.ok(sl.early.busy && !sl.early.note, '慢的時候：一開始只寫正在算…：' + JSON.stringify(sl));
    assert.ok(sl.late.busy && sl.late.note && sl.late.t >= 3000, '慢的時候：超過 3 秒多一句要算久一點：' + JSON.stringify(sl));
    assert.ok(sl.btn && !sl.done.note && sl.done.t >= 4500, '慢的時候：算好後說明消失、有按鈕：' + JSON.stringify(sl));
  }
  // 配裝比較: the one line under the comparison, at 1366 and 375.
  for (const [w, h] of [[1366, 900], [375, 812]]) {
    await go(w, h, false, 'bis-compare.html?duty=cruiser&job=WAR', '!!window.BisCompareHost&&!document.getElementById("bisLoad")');
    await evaluate('localStorage.clear();sessionStorage.clear();localStorage.setItem("rn.biscmp.sets.cruiser.WAR","{}");true');
    await go(w, h, false, 'bis-compare.html?duty=cruiser&job=WAR', '!!window.BisCompareHost&&!document.getElementById("bisLoad")');
    const c = await evaluate(`(async()=>{const h=window.BisCompareHost,core=h.core,M=h.model,W=ms=>new Promise(r=>setTimeout(r,ms)),el=()=>document.getElementById('nearPlan'),o={};
      const until=async(f,ms=60000)=>{const t=Date.now();while(Date.now()-t<ms){if(f())return true;await W(100)}return false};
      const meal=M.mealFor('cruiser','WAR',''),c=M.ctx('cruiser','WAR',meal);
      const all=(core.presetsFor('cruiser').WAR||[]).map((p,i)=>core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false})?.pieces).filter(p=>p&&M.full(c,p));
      const sc=p=>c.setMetrics(c.gearTotals(p).after,{meal}).score;all.sort((x,y)=>sc(y)-sc(x));
      const tgt=all[0],p={};c.slots.forEach((k,i)=>{if(i%2===0){p[k]=tgt[k];return}const kind=core.gearKind(k);
        const g=c.catalog.filter(g=>g.slot===kind&&g.jobs?.includes('WAR')&&core.tcAllowed(g)&&core.verifiedTwGear(g)&&c.itemRoute(g).type==='market'&&!c.uniqueRingConflict(k,g,p)).sort((x,y)=>y.il-x.il||x.id-y.id)[0];
        p[k]={gear:g,choice:'',melds:[]}});
      h.put('R',tgt,'目標');h.put('L',c.fillMelds(p,{target:null}).pieces,'我的');
      o.busy=/正在算今天能換幾件/.test(el().textContent);
      await until(()=>/今天能換 \\d+ 件|今天沒有能換的/.test(el().textContent));
      const s=h.state(),want=M.nearBis('cruiser','WAR',s.meal,s.L.pieces,s.R.pieces,{mode:'today'});
      o.line=el().querySelector('.nb-ltx')?.textContent||'';o.want=want.steps.length+'|'+want.after.toFixed(2)+'%';
      o.card=!!el().querySelector('.nb-cols,.nb-big,[data-act=nearApply],.nb-mk');
      const a=document.getElementById('toQuick'),ar=a.getBoundingClientRect();o.toH=ar.height;o.to=a.getAttribute('href');
      o.under=el().previousElementSibling?.id;o.wide=document.documentElement.scrollWidth<=innerWidth;
      el().scrollIntoView({block:'center'});
      h.put('L',M.clonePieces(s.R.pieces),'一樣');await W(100);o.same=el().querySelector('.nb-ltx')?.textContent;
      return o})()`);
    assert.ok(c.busy, w + ' 逐格比較：先寫正在算今天能換幾件');
    const [n, after] = c.want.split('|');
    assert.ok(c.line.includes('今天能換 ' + n + ' 件') && c.line.includes('→ ' + after), w + ' 逐格比較：那一行的件數和數字和 M.nearBis 一樣：' + c.line + ' / ' + c.want);
    assert.ok(!c.card, w + ' 逐格比較：沒有完整的下一步卡、沒有照這套換');
    assert.ok(c.toH >= 44 && c.to === 'bis-quick.html?duty=cruiser&job=WAR', w + ' 逐格比較：看我該換什麼 → 44px、帶副本和職業：' + JSON.stringify(c));
    assert.equal(c.under, w < 768 ? 'msum' : 'deskSum', w + ' 逐格比較：那一行在比較的摘要下面');
    assert.ok(c.wide, w + ' 逐格比較：沒有比畫面寬的東西');
    assert.equal(c.same, '兩套已經一樣，不用換。', w + ' 逐格比較：兩邊一樣時那一行說不用換');
    await shoot('compare-line-' + w, '#nearPlan');
  }
  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('bis-near-bis-ui: ok (我該換什麼 1366/375: 先出百分比、不搶焦點、和 nearBis 一樣、換好了、都換好再算沒有更多、改看這套; 換目標中的結果、和目標一樣、絕亞、已經比目標高、維持 GCD、剩下、圖示和魔晶石、算得慢; 逐格比較只有一行和入口)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
