// 配裝比較 (bis-compare.html): the right side is the target, the left is what you change (站主 2026-12-21).
// - Each slot is 相同 (same piece and materia), 等效 (different name or materia, the same stats after sync and caps:
//   counts as done, green edge and the word 等效 with 名稱不同、屬性一樣, never amber) or 不同 (amber, with the effect).
// - The head says 「12 格：N 格已達目標（含 M 格等效）、K 格還不同」; 只看差異 shows only the 不同 ones (off by default).
// - 找平替 is on the left only: candidates for the slot against the target (等效 first, easier first, then the gap),
//   each with how it is had; the right side has no recommendations. 換上 changes the left and the gap to the target.
// Data: real 絕亞 白魔法師 sets; the 等效 pieces are found in the catalog (same synced stats, another item).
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
    if (p === '/bis-compare.html' || p === '/bis-sources.html' || p === '/bis-set.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-compare-equiv: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-eqv-'));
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
  const waitFor = async (expr, what, n = 300) => { for (let k = 0; k < n; k++) { await sleep(100); if (await evaluate(expr).catch(() => false)) return; } throw new Error('等不到：' + what); };
  const go = async (w, h, mobile) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/bis-compare.html?duty=tea&job=WHM` });
    await waitFor(`!!window.BisCompareHost&&!document.getElementById('bisLoad')`, 'bis-compare');
    await sleep(300);
  };
  await go(1366, 900, false);
  // Target (right): the original table's first set. Left: the same set, two slots swapped for 等效 pieces (another item,
  // the same stats after sync), one slot for a piece with other stats (不同).
  const plan = JSON.parse(await evaluate(`(()=>{const h=BisCompareHost,core=h.core,M=h.model,c=h.state().ctx;
    const ref=core.context({duty:'tea',job:'WHM',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:false}).pieces;
    const R={},L={};for(const k of c.slots){const r=ref[k];R[k]={gear:r.gear,melds:[...(r.melds||[])],choice:''};L[k]={...R[k],melds:[...R[k].melds]}}
    const syn=(g,m)=>JSON.stringify(c.assess(g,m||[]).synced||null);
    const kind=k=>k==='左戒'||k==='右戒'?'戒指':k;
    const eq=[],df=[];
    for(const k of c.slots){if(k==='武器'||k==='左戒'||k==='右戒')continue;
      const t=R[k].gear,s=syn(t,R[k].melds);
      const pool=core.gearFor('WHM').filter(g=>g.slot===kind(k)&&g.id!==t.id&&!g.custom&&!g.simulated&&core.tcAllowed(g));
      if(eq.length<2){const e=pool.find(g=>syn(g,[])===s);if(e){L[k]={gear:c.catalog.find(x=>x.id===e.id),melds:[],choice:''};eq.push([k,e.n,t.n]);continue}}
      if(!df.length){const d=pool.find(g=>{const x=c.assess(g,[]).synced;return x&&syn(g,[])!==s&&Object.keys(x).length>1});if(d){L[k]={gear:c.catalog.find(x=>x.id===d.id),melds:[],choice:''};df.push([k,d.n,t.n])}}
    }
    h.put('R',R,'目標');h.put('L',L,'我的');return JSON.stringify({eq,df})})()`));
  assert.equal(plan.eq.length, 2, 'two 等效 pieces found in the real catalog: ' + JSON.stringify(plan.eq));
  assert.equal(plan.df.length, 1, 'a 不同 piece found');
  console.log('等效 examples:', plan.eq.map(x => x[0] + ' ' + x[1] + ' = ' + x[2]).join('；'));
  await waitFor(`document.querySelectorAll('#desk .r').length===12||document.querySelectorAll('#desk .r').length===11`, 'two sets compared');
  const rows = async () => JSON.parse(await evaluate(`JSON.stringify({sum:document.querySelector('#desk .rsum b')?.textContent||'',
    rows:[...document.querySelectorAll('#desk .r')].map(r=>({k:r.dataset.sel,cls:r.className,tag:[...r.querySelectorAll('.mid .dtag')].map(t=>t.textContent).join(),why:r.querySelector('.mid .eqw')?.textContent||'',eff:r.querySelector('.efft')?.textContent||'',
      bg:getComputedStyle(r).backgroundColor,edge:getComputedStyle(r).boxShadow,find:!!r.querySelector('[data-find]')})),
    amber:getComputedStyle(document.querySelector('#bisCompare')).getPropertyValue('--rn-diff-bg')})`));
  let v = await rows();
  const total = v.rows.length;
  for (const [k] of plan.eq) {
    const r = v.rows.find(x => x.k === k);
    assert.match(r.cls, /\beqv\b/, k + ': 等效 row (' + r.cls + ')');
    assert.ok(!/\bdiff\b/.test(r.cls), k + ': not marked as 不同');
    assert.equal(r.tag, '等效', k + ': says 等效 in words');
    assert.equal(r.why, '名稱不同、屬性一樣', k + ': says why');
    assert.equal(r.eff, '＝ 等效', k + ': no effect to show');
    const diffRow = v.rows.find(x => /\bdiff\b/.test(x.cls));
    assert.notEqual(r.bg, diffRow.bg, k + ': 等效 is not painted like 不同 (amber)');
    assert.notEqual(r.edge, diffRow.edge, k + ': 等效 edge is not the amber one');
  }
  const d = v.rows.find(x => x.k === plan.df[0][0]);
  assert.match(d.cls, /\bdiff\b/, plan.df[0][0] + ': 不同 stays amber');
  assert.equal(d.tag, '不同', '不同 in words');
  assert.equal(v.sum, total + ' 格：' + (total - 1) + ' 格已達目標（含 2 格等效）、1 格還不同', 'the head: ' + v.sum);
  // 找平替 is in the panel a row opens (第 12 批: no second 找平替 on each row; the line above the list says so once).
  assert.ok(v.rows.every(r => !r.find), 'no row has its own 找平替 button');
  assert.match(await evaluate(`document.querySelector('.rsum')?.textContent||''`), /點裝備可換裝、找平替/, 'the line above the list: 點裝備可換裝、找平替');
  // 下一步 lists only what still differs: the 等效 slots are done (neither a step nor left to get).
  // (配裝比較 shows 下一步 as one line: its counts are M.nearBis's, whose steps and pieces to wait for are that slot only.)
  const up = await evaluate(`(async()=>{const el=document.getElementById('nearPlan'),t=Date.now();while(Date.now()-t<60000&&(el.hidden||el.querySelector('.bis-load-spin')))await new Promise(r=>setTimeout(r,100));
    const s=BisCompareHost.state(),r=BisCompareHost.model.nearBis(s.duty,s.job,s.meal,s.L.pieces,s.R.pieces,{mode:'today'});
    return {line:el.querySelector('.nb-ltx')?.textContent||'',steps:(r.steps||[]).map(x=>x.k),left:(r.left||[]).map(x=>x.k)}})()`);
  const ks = [...up.steps, ...up.left];
  assert.ok(ks.length >= 1 && ks.every(k => k === plan.df[0][0]), '下一步: only ' + plan.df[0][0] + ', not the 等效 slots (' + ks.join() + ')');
  assert.ok(up.line.includes('今天能換 ' + up.steps.length + ' 件') && (!up.left.length || up.line.includes('今天換不到 ' + up.left.length + ' 件')), '下一步 line counts them: ' + up.line);
  // 只看差異: only the 不同 slot.
  await evaluate(`document.querySelector('input[data-act=only]').click()`); await sleep(200);
  v = await rows();
  assert.deepEqual(v.rows.map(r => r.k), [plan.df[0][0]], '只看差異 shows only 不同: ' + v.rows.map(r => r.k));
  assert.match(await evaluate(`document.querySelector('.rsum .hidn')?.textContent||''`), new RegExp('^已隱藏 ' + (total - 1) + ' 格相同或等效 顯示全部$'), '已隱藏 says 相同或等效');
  await evaluate(`document.querySelector('[data-act=showAll]').click()`); await sleep(200);

  // 找平替 on a slot: on the left, against the target; the right side has none.
  // Every slot's list, to pick one with candidates (and one with 等效 candidates when there is one).
  const lists = {};
  v = await rows();
  for (const r of v.rows) {
    await evaluate(`document.querySelector('[data-sel="${r.k}"]').click()`); await sleep(250);
    lists[r.k] = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('#desk .detail .talts li')].map(li=>[li.querySelector('.altn b').textContent,!!li.querySelector('.dtag.eq')]))`));
    await evaluate(`document.querySelector('[data-act=close]')?.click()`); await sleep(150);
  }
  console.log('找平替 per slot:', Object.entries(lists).map(([k, l]) => k + ' ' + (l.length - 1) + (l.some(x => x[1]) ? '（含等效）' : '')).join('、'));
  const findSlot = Object.keys(lists).find(k => lists[k].some(x => x[1])) || Object.keys(lists).find(k => lists[k].length > 2);
  assert.ok(findSlot, 'some slot has candidates easier than the target\'s piece');
  await evaluate(`document.querySelector('[data-sel="${findSlot}"]').click()`); await sleep(400);
  const fa = JSON.parse(await evaluate(`JSON.stringify((()=>{const d=document.querySelector('#desk .detail');const L=d.querySelector('.dside:first-child'),R=d.querySelector('.dside:last-child');
    const box=L.querySelector('.talts');return {focus:document.activeElement?.id||'',has:!!box,
      items:box?[...box.querySelectorAll('li')].map(li=>({n:li.querySelector('.altn b').textContent,gap:li.querySelector('.altm>span:last-child').textContent,how:li.querySelector('.how')?.textContent||'',eq:!!li.querySelector('.dtag.eq'),btn:li.querySelector('button')?.getAttribute('data-talt')||li.querySelector('button')?.getAttribute('data-copy')||''})):[],
      rightRecs:R.querySelectorAll('.alts,.talts,[data-rec],[data-alt],[data-talt]').length,rightBtn:R.querySelector('[data-act=pick]')?.textContent||''}})())`));
  assert.ok(fa.has, '找平替 opens the list on the left');
  assert.equal(fa.rightRecs, 0, 'no recommendation on the right');
  assert.equal(fa.rightBtn, '改目標這件', 'the right side: its piece set by hand only');
  // The right side's picker: every item to choose from, no 推薦.
  await evaluate(`document.querySelector('#desk .detail .dside:last-child [data-act=pick]').click()`); await sleep(300);
  const rp = JSON.parse(await evaluate(`JSON.stringify({list:document.querySelectorAll('#desk .detail .dside:last-child .picker [data-gear]').length,recs:document.querySelectorAll('#desk .detail .dside:last-child .picker [data-pview],#desk .detail .dside:last-child .picker [data-rec]').length})`));
  assert.ok(rp.list > 0 && rp.recs === 0, 'the right side\'s picker lists items, no 推薦: ' + JSON.stringify(rp));
  await evaluate(`document.querySelector('#desk .detail .dside:last-child [data-act=pick]').click()`); await sleep(200);
  assert.equal(fa.items[0].gap, '＝ 目標這件', 'the target\'s own piece first');
  assert.ok(fa.items.every(i => i.how), 'every candidate says how it is had');
  const alts = fa.items.slice(1);
  const firstNonEq = alts.findIndex(i => !i.eq);
  assert.ok(firstNonEq < 0 || alts.slice(firstNonEq).every(i => !i.eq), '等效 first: ' + JSON.stringify(alts.map(i => i.eq)));
  for (const i of alts) assert.match(i.gap, i.eq ? /^和目標等效$/ : /^單擊 −\d+\.\d\d%・GCD 不變$/, i.n + ': the gap to the target (' + i.gap + ')');
  console.log('找平替 ' + findSlot + ':', fa.items.map(i => i.n + '（' + i.how + '）' + i.gap).join('；'));
  // 換上: the left changes, the head's gap follows.
  const gapBefore = await evaluate(`document.querySelector('#heads')?.innerText||document.querySelector('.sum')?.innerText||''`);
  if (alts.length) {
    const pick = alts.find(i => !i.eq) || alts[0];
    await evaluate(`document.querySelector('[data-talt="${pick.btn}"]').click()`); await sleep(400);
    const now = await evaluate(`BisCompareHost.state().L.pieces['${findSlot}'].gear.n`);
    assert.equal(now, pick.n, '換上 puts it on the left');
    if (!pick.eq) assert.notEqual(await evaluate(`document.querySelector('#heads')?.innerText||document.querySelector('.sum')?.innerText||''`), gapBefore, 'the head\'s numbers follow');
  }

  // 375: the same three states in the list.
  await go(375, 812, true);
  await waitFor(`document.querySelectorAll('#p0 .sb').length>0`, 'phone list');
  const mob = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('#p0 .sb')].map(b=>({k:b.dataset.sel,cls:b.className,tag:[...b.querySelectorAll('.slot .dtag')].map(t=>t.textContent).join()})))`));
  for (const [k] of plan.eq.filter(([k]) => k !== findSlot)) { const r = mob.find(x => x.k === k); assert.match(r.cls, /\beqv\b/, '375 ' + k + ': 等效'); assert.equal(r.tag, '等效', '375 ' + k + ': in words'); }
  assert.ok((await evaluate('document.documentElement.scrollWidth')) <= 375, '375: nothing wider than the screen');
  // 375: a slot opened shows 找平替 for the left in the sheet, nothing recommended on the right.
  await evaluate(`document.querySelector('#p0 .sb[data-sel="腿"]').click()`); await sleep(400);
  const sheet = JSON.parse(await evaluate(`JSON.stringify({l:document.querySelectorAll('#sheet .talts li').length,w:document.querySelector('#sheet .talts')?.getBoundingClientRect().width||0,eq:document.querySelector('#sheet .eff')?.textContent||'',r:document.querySelectorAll('#sheet .dside:last-child .alts,#sheet .dside:last-child .talts').length,sw:document.documentElement.scrollWidth})`));
  assert.ok(sheet.l >= 2, '375: 找平替 in the sheet (' + sheet.l + ')');
  assert.ok(sheet.w >= 300, '375: 找平替 uses the sheet\'s width (' + sheet.w + ')');
  assert.equal(sheet.eq, '等效：名稱不同、屬性一樣', '375: the sheet says 等效, not 兩邊相同');
  assert.equal(sheet.r, 0, '375: nothing recommended on the right');
  assert.ok(sheet.sw <= 375, '375: the sheet fits');
  assert.deepEqual(pageErrors, [], 'no page errors');
  console.log('bis-compare-equiv: ok (相同／等效／不同 at 1366 and 375, the head count, 只看差異, 找平替 on the left only)');
} catch (e) {
  console.error('bis-compare-equiv: FAIL', e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
