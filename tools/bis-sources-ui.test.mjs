// BiS 配裝來源 (bis-sources.html) in a real browser, at 1366 and 375: picking a duty and job shows every set itself.
// - 本站建議（繁中服 7.3）comes first when bis-own.js has the job, the original table under 對照 after it.
// - Every set lists each slot (icon, name, item level, materia or 沒鑲) and its GCD; every set has 在配裝比較打開這套.
// - Sets side by side mark the slots that differ from the first set of their group, and the count in the head is that number.
// - 1366: up to three sets of a group open side by side, and the same slot is on the same line in each; 375: only the
//   first set open, nothing wider than the screen.
// - A GCD tier button shows that tier's sets; another duty picked here reads its own file and shows its sets.
// - 在配裝比較打開這套 opens 配裝比較 with that very set on the right (same name, same gear in each slot).
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable. Data: built here from
// bis-check.html's blocks, as tools/bis-compare-ui.test.mjs does.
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
// 1x1 PNG for the slow icon.
const SLOW_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
// A duty whose 本站建議 file is served with 開荒 taken off every tier (since bis-calc engine 5 every real file has some
// 開荒; the 「a file with none」 checks need one).
let noProg = '';
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // Icon failure test: one address is always 404; the slow one is held until the test lets it go (slowIcon.send), so
    // 「still loading」 is checked while it surely is, not after a guessed time (2026-12-23: a 2 s answer and checks at
    // 0.5 s and 2.7 s left the result to how busy the machine was).
    if (p === '/__icon-404.png') { res.writeHead(404); res.end(); return; }
    if (p === '/__icon-slow.png') { slowIcon.asked++; slowIcon.send = () => { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }); res.end(SLOW_PNG); }; return; }
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (noProg && p.startsWith('/bis-own/' + noProg + '.')) {
      const o = JSON.parse(body.toString('utf8'));
      for (const j of Object.values(o.jobs || o)) for (const t of j.tiers || []) for (const k of ['p', 'ps', 'pk', 'pw', 'pu', 'pn']) delete t[k];
      body = Buffer.from(JSON.stringify(o));
    }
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
if (!chromePath) { console.error('bis-sources-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-src-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1400,1000', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
  { stdio: 'ignore', windowsHide: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chromeExited = new Promise(r => chrome.once('exit', r));
let finished = false, upgraded = 0, serveIcons = false;
const slowIcon = { asked: 0, send: null };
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
  // Gear icons (v2.xivapi.com assets): blocked like any other outside request, unless a check serves them. Served, they
  // come back as the real ones do, with access-control-allow-origin: * (so the exported picture can draw them).
  const ICON_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGM4YWMDRwzEcQAREhQBbrqBkwAAAABJRU5ErkJggg==';
  on('Fetch.requestPaused', ({ requestId, request }) => {
    const u = new URL(request.url);
    if (u.hostname === 'v2.xivapi.com' && serveIcons) return send('Fetch.fulfillRequest', { requestId, responseCode: 200, body: ICON_PNG,
      responseHeaders: [{ name: 'content-type', value: 'image/png' }, { name: 'access-control-allow-origin', value: '*' }] }).catch(() => {});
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
  const go = async (path, w, h, mobile, ready) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/${path}` });
    await waitFor(ready || `!document.getElementById('bisLoad')&&!!document.querySelector('#libResult h2')&&!/讀取中/.test(document.getElementById('libResult').textContent)`, path);
    await sleep(300);
  };
  const VIEW = ['武器', '盾牌', '頭', '身體', '手', '腿', '腳', '耳環', '項鍊', '手鐲', '左戒', '右戒'];
  const inView = list => VIEW.filter(k => list.includes(k));
  // What 配裝來源 shows, read from the screen.
  const READ = `(()=>{const vis=e=>e&&e.getClientRects().length>0;
    const card=s=>s&&{name:s.querySelector('.set-n').textContent,meta:(s.querySelector('.set-key')?.textContent||'')+'・'+s.querySelector('.set-m').textContent,src:s.querySelector('.set-src .bui-src')?.textContent||'',srcCls:s.querySelector('.set-src .bui-src')?.className||'',
      alt:[...s.querySelectorAll('.gl li.alt-wp')].map(li=>({after:li.previousElementSibling?.querySelector('.slot')?.firstChild?.textContent||'',text:li.querySelector('.n')?.textContent||'',sub:li.querySelector('.sub')?.textContent||''})),
      rows:[...s.querySelectorAll('.gl li:not(.alt-wp)')].map(li=>({id:+li.dataset.id||0,slot:li.querySelector('.slot').firstChild.textContent,df:li.classList.contains('df'),dfText:li.querySelector('.df-t')?.textContent||'',
        img:!!li.querySelector('img.ic'),name:li.querySelector('.n')?.textContent||'',how:li.querySelector('.how')?.textContent||'',far:li.querySelector('.far')?.textContent||'',sub:li.querySelector('.sub')?.textContent||''})),
      go:s.querySelector('a[data-go]')?.getAttribute('href')||'',goText:s.querySelector('a[data-go]')?.textContent||''};
    const secs=[...document.querySelectorAll('#libResult .lib-sec')].map(x=>({h:x.querySelector('h3').textContent,
      tags:[...x.querySelectorAll(':scope>.lib-line .bui-src')].map(t=>({text:t.textContent,cls:t.className,link:t.nextElementSibling?.matches('a')?t.nextElementSibling.getAttribute('href'):''})),
      tabs:[...x.querySelectorAll('[role=tab]')].map(t=>[t.textContent,t.getAttribute('aria-selected')]),lead:x.querySelector('.vlead')?.textContent||'',lines:[...x.querySelectorAll(':scope>.lead,:scope .vpanel>p.muted')].map(p=>p.textContent),
      tiers:[...x.querySelectorAll('.trow')].map(t=>({h:t.querySelector('.tr-g b').textContent,main:t.querySelector('.tr-m b')?.textContent||'',tag:t.tagName,pressed:t.getAttribute('aria-pressed'),shown:vis(t)})),
      refs:[...x.querySelectorAll('.refs .ov')].map(c=>[c.querySelector('.ov-n').textContent,c.querySelector('.ov-d').textContent,c.getAttribute('aria-pressed')]),
      vnote:x.querySelector('.vnote')?.textContent||'',card:card(x.querySelector('.set'))}));
    return JSON.stringify({secs,sw:document.documentElement.scrollWidth,iw:innerWidth})})()`;
  const read = async () => JSON.parse(await evaluate(READ));
  const click = sel => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  const checkCard = (w, c) => {
    assert.ok(c, w + ': a set is shown in full');
    assert.ok(c.rows.length >= 11, w + ': every slot listed (' + c.rows.length + ')');
    assert.deepEqual(c.rows.map(r => r.slot), inView(c.rows.map(r => r.slot)), w + ': slots in the game\'s order (weapon, shield, armour, accessories)');
    assert.ok(/GCD \d\.\d\d/.test(c.name + c.meta), w + ': its GCD (' + c.name + c.meta + ')');
    assert.equal(c.goText, '拿來當目標比較', w + ': has 拿來當目標比較');
    assert.match(c.go, /bis-compare\.html#put=R&rn-bis=[A-Za-z0-9_-]+&from=(own|preset\.\d+)$/, w + ': opens it on the right of 逐格比較, with its source');
    for (const r of c.rows) assert.ok(r.name && r.how && /^i\d{3}/.test(r.sub), w + ' ' + r.slot + ': name, how it is had, item level (' + r.name + ' / ' + r.how + ' / ' + r.sub + ')');
    // How it is had says the real route: not the file's coarse kinds (副本掉落 for tome gear upgraded with savage
    // materials, 舊裝 for any older piece). 改良型王國傳奇 i760 is tome gear upgraded with a material: the weapon's is savage
    // only; armor and accessories (第 13 批, TC: also sold for hunt and 24-man raid tokens) say 強化材料, or with the site's
    // kinds the tomestones and the material (數理 825 石＋疾雷強化纖維), never 零式. This tier's tomestone is 數理 (bis-core
    // tomeCost): no piece of this tier (i740 and up) says 詩學, the uncapped tomestone of old gear.
    for (const r of c.rows) if (+(/^i(\d{3})/.exec(r.sub) || [])[1] >= 740) assert.ok(!/詩學/.test(r.how), w + ' ' + r.slot + ' ' + r.name + ': this tier\'s tome gear is 數理, not 詩學 (' + r.how + ')');
    for (const r of c.rows) assert.ok(!/^(副本掉落|舊裝|其他)$/.test(r.how), w + ' ' + r.slot + ' ' + r.name + ': how it is had is the route, not 「' + r.how + '」');
    for (const r of c.rows.filter(r => /^改良型王國傳奇/.test(r.name))) { upgraded++;
      if (['武器', '盾牌'].includes(r.slot)) assert.equal(r.how, '數理＋零式素材升級', w + ' ' + r.name);
      else assert.ok(r.how === '數理＋強化材料升級' || /^數理 \d+ 石＋疾雷(強化纖維|硬化藥)$/.test(r.how), w + ' ' + r.name + ': ' + r.how); }
    const nd = c.rows.filter(r => r.df).length, m = /不同 (\d+) 格/.exec(c.meta);
    assert.equal(m ? +m[1] : 0, nd, w + ': 不同 N 格 in the head is the number of marked slots (' + c.meta + ')');
    for (const r of c.rows) if (r.df) assert.equal(r.dfText, '不同', w + ' ' + r.slot + ': a marked slot says 不同 in words');
  };

  // ---- 配裝來源, 1366, 絕龍詩 白魔法師: 本站建議 (tiers × 畢業／開荒／平衡) first, the original table under 對照.
  await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
  let s = await read();
  assert.match(s.secs[0].h, /^本站建議/, '本站建議 comes first');
  assert.match(s.secs[1]?.h || '', /^對照：外站原表/, 'the original table under 對照');
  assert.equal(s.secs[0].tags[0]?.text, '本站計算繁中服 7.3', '本站建議 is tagged 本站計算・繁中服 7.3');
  assert.equal(s.secs[0].tags[0]?.link, 'guides.html#bis-calc', '本站計算 links to 怎麼算的');
  assert.ok(/\bown\b/.test(s.secs[0].tags[0].cls) && /\bext\b/.test(s.secs[1].tags[0].cls), 'the two kinds of tag look different (own／ext)');
  assert.match(s.secs[1].tags[0].text, /^外站ふうcだよ・/, 'the table is tagged 外站・its site・its set name: ' + s.secs[1].tags[0].text);
  assert.match(s.secs[1].tags[0].link, /^https:\/\/fuucdayo\.com\//, 'with the original table\'s link');
  // 畢業／平衡／開荒 are tabs (站主 2026-12-23): one kind at a time, one sentence on who it is for, one row per GCD tier
  // with that kind's own figure (畢業: 單擊分數).
  // 絕龍詩 has 開荒 in its file since bis-calc engine 5 (87f07a2): three tabs (a file with none: the part at the end).
  assert.deepEqual(s.secs[0].tabs.map(t => t[0]), ['畢業', '平衡', '開荒'], 'dsr: three tabs, 畢業／平衡／開荒');
  assert.deepEqual(s.secs[0].tabs.map(t => t[1]), ['true', 'false', 'false'], 'first look: the 畢業 tab');
  // Each tab's sentence is M.ownWords (bis-compare.js), the one wording 配裝比較 shows too: the page writes none of its own.
  const OWN_WORDS = Object.fromEntries([...readFileSync(join(ROOT, 'bis-compare.js'), 'utf8').matchAll(/([gbp]):\{name:'(畢業|平衡|開荒)',line:'([^']+)'/g)].map(m => [m[1], m[3]]));
  assert.deepEqual(Object.keys(OWN_WORDS).sort(), ['b', 'g', 'p'], 'M.ownWords found in bis-compare.js');
  const pageSrc = readFileSync(join(ROOT, 'bis-sources.js'), 'utf8');
  assert.deepEqual(Object.values(OWN_WORDS).filter(l => pageSrc.includes(l)), [], 'bis-sources.js has no copy of the ownWords sentences');
  for (const v of ['g', 'b', 'p']) {
    if (v === 'p') await go('bis-sources.html?duty=tea&job=WHM', 1366, 900, false);
    await click(`[data-tab="${v}"]`); await sleep(150);
    const lead = await evaluate(`document.querySelector('.vlead')?.textContent||''`);
    assert.ok(lead === OWN_WORDS[v] || (v === 'p' && lead === OWN_WORDS.p + '和這個副本的通關獎勵'), v + ' tab: its sentence is M.ownWords (' + lead + ' / ' + OWN_WORDS[v] + ')');
  }
  await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false); s = await read();
  // Said once: no paragraph repeating what each kind is (the cells say it); one line on how the % is worked out.
  assert.equal(s.secs[0].lines.filter(t => /畢業：|開荒：|平衡：/.test(t)).length, 0, 'no paragraph repeating the three kinds: ' + s.secs[0].lines.join('｜'));
  assert.ok(s.secs[0].lines.some(t => /^百分比是和同一檔的畢業比單擊傷害/.test(t)), 'one line on the % and the meal: ' + s.secs[0].lines.join('｜'));
  const shownTiers = s.secs[0].tiers.filter(t => t.shown);
  assert.ok(shownTiers.length >= 1 && shownTiers.every(t => /^單擊分數 \d+\.\d\d$/.test(t.main)), '畢業 rows: 單擊分數 (' + shownTiers.map(t => t.main).join() + ')');
  assert.equal(s.secs[0].tiers.filter(t => t.pressed === 'true').length, 1, 'one row picked');
  assert.match(s.secs[0].card?.name || '', /・畢業$/, 'first look: 畢業 shown in full');
  checkCard('dsr WHM 畢業', s.secs[0].card);
  // GCD, 單擊分數 and 本站計算 once each: the row picked and the section's tag; the set's head keeps its name only.
  assert.ok(s.secs[0].card.src === '' && !/單擊分數|GCD/.test(s.secs[0].card.meta), 'the 本站 set does not repeat its tag, GCD and 單擊分數: ' + JSON.stringify([s.secs[0].card.src, s.secs[0].card.meta]));
  assert.equal(s.secs[0].tags.filter(t => /^本站計算/.test(t.text)).length, 1, 'the section is tagged 本站計算 once');
  assert.equal(await evaluate(`[...document.querySelectorAll('#libResult .lib-sec')][0].textContent.split('本站計算').length-1`), 1, '本站計算 is written once in the section');
  assert.ok(!s.secs[1].card, 'the table\'s sets are cells until one is picked');
  // 平衡 of the first tier: the cell picked, the set shown, slots that differ from 畢業 marked.
  await click('[data-tab="b"]'); await sleep(200);
  const bal = await evaluate(`!!document.querySelector('.trow[data-pick$=":b"]')`);
  if (bal) {
    await click(`.trow[data-pick$=":b"]`); s = await read();
    assert.match(s.secs[0].card.name, /・平衡$/, '平衡 picked: shown in full');
    checkCard('dsr WHM 平衡', s.secs[0].card);
    // 總數值：平衡套每一項寫和同一檔畢業差多少（文字加正負號，不只靠顏色）；畢業套不寫。
    const tot = await evaluate(`[...document.querySelectorAll('.set .tot tr')].slice(1).map(tr=>[tr.querySelector('th').textContent,tr.querySelector('.dif')?.textContent||''])`);
    assert.ok(tot.length >= 6 && tot[0][0] === 'GCD', '總數值 lists GCD and the stats (' + tot.map(r => r[0]).join() + ')');
    assert.ok(tot.every(r => /^(比畢業 [−+][\d,.]+|和畢業相同)$/.test(r[1])), '平衡: every stat says how it differs from 畢業, in words: ' + JSON.stringify(tot));
    // What is shared carries only the set's own numbers (站主 2026-12-23「匯出的時候不要這樣呈現」): no 比畢業, no ±%.
    const DIFF = /比畢業|和畢業|（[−+]|[−+]\d+(\.\d+)?%/;
    // 存成圖片, the real way (the button, toBlob, the download): what is written and which icons are drawn. imgs: the
    // gear icons drawn on the canvas that toBlob turned into the file (a tainted canvas throws there and is not counted).
    const exportImage = () => evaluate(`new Promise(res=>{const seen=[],f=CanvasRenderingContext2D.prototype.fillText,d=CanvasRenderingContext2D.prototype.drawImage;let imgs=0;
      CanvasRenderingContext2D.prototype.fillText=function(t,...a){seen.push(String(t));return f.call(this,t,...a)};
      CanvasRenderingContext2D.prototype.drawImage=function(...a){this.canvas.__n=(this.canvas.__n||0)+1;return d.apply(this,a)};
      const tb=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(...a){const r=tb.apply(this,a);imgs=this.__n||0;return r};
      const o=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){CanvasRenderingContext2D.prototype.fillText=f;CanvasRenderingContext2D.prototype.drawImage=d;HTMLCanvasElement.prototype.toBlob=tb;HTMLAnchorElement.prototype.click=o;
       res({seen,imgs,rows:document.querySelectorAll('.set .gl > li:not(.alt-wp)').length,msg:document.querySelector('.set .set-msg').textContent})}else o.call(this)};
      document.querySelector('.set [data-share-img]').click()})`);
    // Icons not to be had (here every outside request is blocked): saved all the same, a letter square in each slot.
    const off = await exportImage(), imgText = off.seen;
    assert.equal(off.imgs, 0, '存成圖片 with no icons: none drawn');
    assert.ok(imgText.filter(t => /^.$/.test(t)).length >= off.rows, '存成圖片 with no icons: a letter square per slot (' + off.rows + ')');
    // Icons served with access-control-allow-origin: * (as v2.xivapi.com does): each slot's icon drawn, and saved.
    serveIcons = true;
    const on_ = await exportImage();
    serveIcons = false;
    // (The page's own icons failed here and became letters; the picture loads each icon again, so it is drawn anyway.)
    const withIc = await evaluate(`document.querySelectorAll('.set .gl > li[data-ic]:not(.alt-wp)').length`);
    assert.ok(withIc > 0 && on_.imgs === withIc, '存成圖片 with icons: every icon drawn (' + on_.imgs + ' of ' + withIc + '), and saved: ' + on_.msg);
    assert.ok(imgText.filter(t => /GCD \d\.\d\d/.test(t)).length === 1 && imgText.length > 30, '存成圖片 draws the set, GCD said once (' + imgText.filter(t => /GCD/.test(t)).join('｜') + ')');
    assert.deepEqual(imgText.filter(t => /單擊分數|127\.0\.0\.1|localhost/.test(t)), [], '存成圖片: no site index (單擊分數) and no local address');
    assert.ok(imgText.some(t => t.endsWith('Raid Notes laneblossom.github.io/raid-notes')), '存成圖片: signed with the site name and address');
    assert.deepEqual(imgText.filter(t => DIFF.test(t)), [], '存成圖片: no comparison with 畢業 on the picture');
    const shareUrl = await evaluate(`document.querySelector('.set').dataset.share`);
    assert.match(shareUrl, /\/bis-set\.html#/, '複製分享網址 is the shared-set page');
    await send('Page.navigate', { url: shareUrl });
    await waitFor(`/GCD/.test(document.body.innerText)&&!/讀取/.test(document.body.innerText)`, 'shared set');
    const shareText = await evaluate('document.body.innerText');
    // The shared page has its own 更好拿的平替 (單擊 −x% for one piece swapped): that is not 畢業, so only 畢業 wording is held here.
    assert.equal((/比畢業|和畢業|（[−+]\d/.exec(shareText) || [''])[0], '', '分享網址: the page shows the set alone, no comparison with 畢業');
    await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
    s = await read();
    assert.equal(await evaluate(`document.querySelectorAll('.set .tot .dif').length`), 0, '畢業: no 比畢業 in its totals');
  }
  // A set of the original table: shown under 對照, tagged 外站.
  await click(`.refs .ov[data-pick="ref:1"]`); s = await read();
  assert.ok(!s.secs[0].card && s.secs[1].card, 'one set shown at a time: the table\'s');
  checkCard('dsr WHM table 2', s.secs[1].card);
  assert.match(s.secs[1].card.src, /^外站ふうcだよ/, 'the table\'s set is tagged 外站');
  assert.ok(s.sw <= s.iw, '1366: nothing wider than the screen');

  // ---- 絕亞 騎士: the table says 7.4; every piece checked in 繁中服 7.3, said so. Shield right after the weapon.
  await go('bis-sources.html?duty=tea&job=PLD', 1366, 900, false);
  s = await read();
  const ref = s.secs.find(x => /外站原表/.test(x.h));
  assert.match(ref.tags[0].text, /^外站XivGear・PLD 80 TEA BiS \(7\.4\)$/, '絕亞 騎士: 外站 XivGear and the table\'s name');
  assert.match(ref.vnote, /^原表標 7\.4，已逐件核對在繁中服 7\.3 可用。$/, 'the 7.4 table: said to be checked for 7.3 (' + ref.vnote + ')');
  checkCard('tea PLD', s.secs[0].card);
  assert.deepEqual(s.secs[0].card.rows.slice(0, 3).map(r => r.slot), ['武器', '盾牌', '頭'], 'paladin: shield right after the weapon');
  // An icon that fails (404) becomes the slot's first character, decorative like the image; one still loading stays as it
  // is; and no icon is left as an empty box (this test blocks the icon site, so every real icon here fails too).
  {
    // Each step waits for its own condition (up to 15 s, short polls, nothing left running).
    const until = async (expr, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await evaluate(expr).catch(() => false)) return true; return false; };
    await evaluate(`(()=>{const li=k=>[...document.querySelectorAll('#libResult .set .gl li')].find(l=>l.querySelector('.slot')?.firstChild?.textContent===k);window.__li=li;
      const put=(k,src)=>{const s=document.createElement('img');s.className='ic';s.width=s.height=30;s.alt='';s.dataset.ph=k.slice(0,1);li(k).querySelector('.ic').replaceWith(s);s.src=src;return s};
      put('盾牌','/__icon-404.png');window.__slow=put('頭','/__icon-slow.png');return 1})()`);
    const failed = await until(`__li('盾牌').querySelector('.ic').tagName==='SPAN'`);
    for (const end = Date.now() + 15000; !slowIcon.asked && Date.now() < end;) await sleep(50);
    // The picture is held, so it is surely still loading: watch it for a while (a page that gave up on slow icons after
    // a moment would show here). Waiting longer only makes this stricter, never flaky.
    await sleep(800);
    const ic = await evaluate(`(()=>{const f=__li('盾牌').querySelector('.ic');return {loading:__li('頭').querySelector('.ic')===__slow&&!__slow.complete,
      fail:{tag:f.tagName,text:f.textContent,hidden:f.getAttribute('aria-hidden'),failed:f.dataset.iconFailed}}})()`);
    assert.ok(failed && slowIcon.asked, '前提：404 的圖示換掉了、慢的圖示有送出要求（' + failed + '／' + slowIcon.asked + '）');
    slowIcon.send();
    ic.loaded = await until(`__li('頭').querySelector('.ic')===__slow&&__slow.complete&&__slow.naturalWidth===1`);
    ic.empty = await evaluate(`[...document.querySelectorAll('#libResult .ic')].filter(e=>e.tagName==='IMG'?e.complete&&!e.naturalWidth:!e.textContent.trim()).length`);
    assert.deepEqual(ic.fail, { tag: 'SPAN', text: '盾', hidden: 'true', failed: '1' }, '圖示 404：改顯示格子首字「盾」，和圖片一樣是裝飾（' + JSON.stringify(ic.fail) + '）');
    assert.ok(ic.loading, '圖示載入中：維持原樣，不先換成首字');
    assert.ok(ic.loaded, '慢的圖示：載到了就是圖');
    assert.equal(ic.empty, 0, '沒有任何圖示是空方框');
  }

  // ---- How each piece is had and how long it takes (bis-calc engine 4 → gk／gw…, in the order of the set's code):
  // each slot shows its own kind, 光武 its quest, and the set its weeks. Data made up here, on the page's own tea file.
  await evaluate(`(()=>{const o=RNBisOwn.duties.tea,t=o.jobs.PLD.tiers[0];
    t.gk=t.g.map(r=>r[0]===0?['other']:['tome',100+r[0]]);t.gw=4;t.gu=1;
    document.getElementById('libJob').dispatchEvent(new Event('change'));})()`);
  await sleep(400);
  s = await read();
  const codeSlots = ['武器', '頭', '身體', '手', '腿', '腳', '盾牌', '耳環', '項鍊', '手鐲', '左戒', '右戒'];
  for (const r of s.secs[0].card.rows) {
    const i = codeSlots.indexOf(r.slot);
    if (r.slot === '武器') assert.match(r.how, /任務|武器/, '光武 (other in the file): the page names its quest (' + r.how + ')');
    else assert.equal(r.how, '數理 ' + (100 + i) + ' 石', r.slot + ': its own kind, not a neighbour\'s (' + r.how + ')');
  }
  assert.equal(await evaluate(`[...document.querySelectorAll('.set-pt')].map(p=>p.textContent).find(t=>/週|神典石/.test(t))`), '大約 4 週湊齊（數理神典石每週上限）；另有 1 格算不出時間', 'the set\'s weeks, and what is not counted');

  // ---- 獨立地圖（新月島、優雷卡、博茲雅的防具）：取得方式照寫，另加一行「要跑獨立地圖」，和換裝建議的下一步同一個說法
  // （bis-ocr 3236e42）。檔裡的取得方式 field（engine 5）就算 bis-core 還不認得也要標；其他格不標。
  await evaluate(`(()=>{const t=RNBisOwn.duties.tea.jobs.PLD.tiers[0];t.gk[1]=['field'];document.getElementById('libJob').dispatchEvent(new Event('change'));})()`);
  await sleep(400);
  s = await read();
  {
    const rows = s.secs[0].card.rows, head = rows.find(r => r.slot === '頭');
    assert.equal(head.far, '要跑獨立地圖', '頭 (field in the file): 要跑獨立地圖 (' + JSON.stringify(head) + ')');
    assert.ok(head.how, '頭: how it is had is still said (' + head.how + ')');
    const MAP = /新月島|優雷卡|博茲雅/;
    for (const r of rows) if (r !== head) assert.equal(r.far, MAP.test(r.how) ? '要跑獨立地圖' : '', r.slot + ' ' + r.name + ' (' + r.how + '): 要跑獨立地圖 only on field-zone pieces');
  }

  // ---- 不刷光武的話（站主：「開荒 平衡 也可以有光武 但是多個選項是 沒光武 可以拿哪一把」）。檔裡每套的 noRelic
  // （gn／pn／bn = {p, l, c}）：武器格（騎士是盾牌格）下面一行，寫拿哪一把和整套少多少（和換裝建議同一句）；圖片只寫拿哪一把。
  const ALT = `(fix,gcd)=>{const t=RNBisOwn.duties.tea.jobs.PLD.tiers[0],B=id=>window.RNBisData&&id in RNBisData?RNBisData[id]:JSON.parse(document.getElementById(id)?.textContent||'null'),
      c=BisCore.create({catalog:B('catalog'),dutyConfig:B('dutyConfig'),meldData:B('meldData'),stones:B('stones'),teaPresets:B('teaPresets'),extraDutyPresets:B('extraDutyPresets'),marketAlternatives:B('rnMarketAlternatives'),recipeResults:B('rnRecipeResults'),foods:B('rnFoods')||{foods:{},later:{},presets:{}}}).context({duty:'tea',job:'PLD',meal:null}),top=s=>c.catalog.filter(g=>g.slot===s&&c.itemRoute(g).type!=='relic'&&(!g.jobs||g.jobs.includes('PLD'))).sort((a,b)=>b.il-a.il)[0];
    const w=top('武器'),sh=top('盾牌'),ring=c.catalog.filter(g=>g.slot==='戒指').sort((a,b)=>a.il-b.il)[0];
    // fix: true／'gear' 左戒 another ring; 'meld' 手 and both rings keep their piece, other materia; 'both' the two;
    // 'swap' the two rings swapped (the same two rings).
    const om=m=>m.length?[]:[41771],L=t.g.find(r=>r[0]===10),Rr=t.g.find(r=>r[0]===11);
    const gear=fix===true||fix==='gear'||fix==='both',meld=fix==='meld'||fix==='both';
    t.gn={p:t.g.map(r=>r[0]===0?[0,w.id,[],null,'']:r[0]===6?[6,sh.id,[],null,'']:gear&&r[0]===10?[10,ring.id,[],null,'']:
      meld&&(r[0]===3||r[0]===10||r[0]===11)?[r[0],r[1],om(r[2]),r[3],r[4]]:fix==='swap'&&r[0]===10?[10,Rr[1],Rr[2],Rr[3],Rr[4]]:fix==='swap'&&r[0]===11?[11,L[1],L[2],L[3],L[4]]:r),l:1.234,c:gcd||t.gcd};
    document.getElementById('libJob').dispatchEvent(new Event('change'));return JSON.stringify({w:w.n,sh:sh.n,ring:ring.n,gcd:t.gcd})}`;
  {
    const n = JSON.parse(await evaluate(`(${ALT})(false)`));
    await sleep(400);
    s = await read();
    const alt = s.secs[0].card.alt;
    assert.equal(alt.length, 1, '不刷光武的話: one line (' + JSON.stringify(alt) + ')');
    assert.equal(alt[0].after, '盾牌', '不刷光武的話: right under the weapon (paladin: under the shield)');
    assert.equal(alt[0].text, '不刷光武的話：' + n.w + '＋' + n.sh, '不刷光武的話: the weapon and shield to take');
    assert.equal(alt[0].sub, '整套少 1.23%', '不刷光武的話: how much less, as 我該換什麼 says it');
    // The picture: which weapon, never a %.
    const seen = await evaluate(`new Promise(res=>{const seen=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){seen.push(String(t));return f.call(this,t,...a)};
      const o=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){CanvasRenderingContext2D.prototype.fillText=f;HTMLAnchorElement.prototype.click=o;res(seen)}else o.call(this)};
      document.querySelector('.set [data-share-img]').click()})`);
    const line = seen.filter(t => t.includes('不刷光武的話'));
    assert.equal(line.length, 1, '存成圖片: 不刷光武的話 once (' + line.join('｜') + ')');
    assert.ok(line[0].includes('不刷光武的話：' + n.w + '＋' + n.sh) && !/%|單擊|畢業/.test(line[0]), '存成圖片: which weapon only, no % (' + line[0] + ')');
    // GCD off the tier, won back with another slot: both said.
    const m = JSON.parse(await evaluate(`(${ALT})(true,'2.40')`));
    await sleep(400);
    s = await read();
    assert.equal(s.secs[0].card.alt[0]?.text, '不刷光武的話：' + m.w + '＋' + m.sh + '，另換左戒「' + m.ring + '」，GCD 變 2.40', '不刷光武的話: the other slot changed, and the GCD (no 維持 GCD: not known to be for it)');
    // 第 13 批: a slot keeping its piece with other materia is 改鑲魔晶石, said once, never 另換 the same piece; both rings
    // say 戒指 once; the two rings swapped are no change.
    const says = async (fix) => { await evaluate(`(${ALT})(${JSON.stringify(fix)})`); await sleep(400); return (await read()).secs[0].card.alt[0]?.text; };
    assert.equal(await says('meld'), '不刷光武的話：' + m.w + '＋' + m.sh + '，手、戒指改鑲魔晶石', '不刷光武的話: only the materia changes');
    assert.equal(await says('gear'), '不刷光武的話：' + m.w + '＋' + m.sh + '，另換左戒「' + m.ring + '」', '不刷光武的話: only a piece changes');
    assert.equal(await says('both'), '不刷光武的話：' + m.w + '＋' + m.sh + '，另換左戒「' + m.ring + '」，手、右戒改鑲魔晶石', '不刷光武的話: a piece and materia, each said once, in order');
    assert.equal(await says('swap'), '不刷光武的話：' + m.w + '＋' + m.sh, '不刷光武的話: the two rings swapped are no change');
    // The picture says the same words.
    await says('both');
    const seen2 = await evaluate(`new Promise(res=>{const seen=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){seen.push(String(t));return f.call(this,t,...a)};
      const o=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){CanvasRenderingContext2D.prototype.fillText=f;HTMLAnchorElement.prototype.click=o;res(seen)}else o.call(this)};
      document.querySelector('.set [data-share-img]').click()})`);
    const all2 = seen2.join('');
    assert.ok(all2.includes('改鑲魔晶石') && !all2.includes('另換手'), '存成圖片: 改鑲魔晶石, not 另換 the same piece (' + seen2.filter(t => /不刷光武|改鑲|另換/.test(t)).join('｜') + ')');
  }

  // 本站算的配裝是主角，外站原表只拿來對答案（站主 2026-12-23）: even 本站建議 still being checked against the table
  // (ok false) comes first and is what is shown; the table stays below, as 對照.
  await evaluate(`(()=>{RNBisOwn.duties.tea.jobs.WAR.ok=false;RNBisOwn.duties.tea.jobs.WAR.why=['測試'];const j=document.getElementById('libJob');j.value='WAR';j.dispatchEvent(new Event('change'));})()`);
  await sleep(400);
  s = await read();
  assert.match(s.secs[0].h, /^本站建議核對中/, '本站建議 still being checked: first (' + s.secs.map(x => x.h).join('｜') + ')');
  assert.ok(s.secs[0].card && /・畢業$/.test(s.secs[0].card.name) && !s.secs[1]?.card, '本站建議 still being checked: its 畢業 is what is shown');
  assert.match(s.secs[1]?.h || '', /^對照：外站原表/, 'the original table below, as 對照');


  // ---- 不刷光武的話 on the real file, by the kind the set is shown as (one rule, M.noRelicPack, shared with 換裝建議):
  // 開荒 reads pn, then gn when 開荒 is 畢業's own set (p 'g'); 畢業 reads gn. pn differs from gn only where 畢業's stand-in
  // needs this duty's clear (dsr RPR 2.50; engine 7 dropped dsr DRG 2.50, engine 6 uwu MNK 1.93); 開荒 may never name a weapon that needs it.
  {
    const WEAPON = `(d,j,ti,key)=>{const B=id=>window.RNBisData&&id in RNBisData?RNBisData[id]:JSON.parse(document.getElementById(id)?.textContent||'null'),
      c=BisCore.create({catalog:B('catalog'),dutyConfig:B('dutyConfig'),meldData:B('meldData'),stones:B('stones'),teaPresets:B('teaPresets'),extraDutyPresets:B('extraDutyPresets'),marketAlternatives:B('rnMarketAlternatives'),recipeResults:B('rnRecipeResults'),foods:B('rnFoods')||{foods:{},later:{},presets:{}}}).context({duty:d,job:j,meal:null}),
      t=RNBisOwn.duties[d].jobs[j].tiers[ti],w=r=>c.catalog.find(g=>g.id===r?.p?.find(x=>x[0]===0)?.[1]);
      const g=w(t.gn),p=w(t.pn);return JSON.stringify({gcd:t.gcd,same:t.p,g:g?.n||'',p:p?.n||'',gClear:!!(g&&c.requiresThisClear(g)),pClear:!!(p&&c.requiresThisClear(p))})}`;
    const shown = async (d, j, gcd, v) => {
      await go('bis-sources.html?duty=' + d + '&job=' + j, 1366, 900, false, `!document.getElementById('bisLoad')&&!!document.querySelector('#libResult h2')&&!/讀取中/.test(document.getElementById('libResult').textContent)&&!!window.RNBisOwn?.duties?.${d}`);
      const ti = await evaluate(`RNBisOwn.duties.${d}.jobs.${j}.tiers.findIndex(t=>t.gcd===${JSON.stringify(gcd)})`);
      assert.ok(ti >= 0, d + ' ' + j + ': tier ' + gcd + ' in the file');
      await click(`[data-tab="${v}"]`); await sleep(150);
      assert.ok(await click(`[data-pick="own:${ti}:${v}"]`), d + ' ' + j + ' ' + gcd + ' ' + v + ': its cell'); await sleep(300);
      const card = (await read()).secs[0].card;
      assert.equal(card?.name, 'GCD ' + gcd + '・' + ({p:'開荒',b:'平衡'}[v] || '畢業'), d + ' ' + j + ': the set picked (' + card?.name + ')');
      const pts = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('.set .set-pt')].map(e=>e.textContent))`));
      const tot = JSON.parse(await evaluate(`JSON.stringify({dif:document.querySelectorAll('.set .tot .dif').length,note:document.querySelector('.set .tot-n')?.textContent||'',head:document.querySelector('.set .set-h')?.textContent||''})`));
      return {alt: card.alt, tot, pts, w: JSON.parse(await evaluate(`(${WEAPON})('${d}','${j}',${ti},'')`))};
    };
    const said = alt => alt.length === 1 ? alt[0].text.replace(/^不刷光武的話：/, '').split(/[＋，]/)[0] : '(' + alt.length + ' lines)';
    for (const [d, j, gcd] of [['dsr', 'RPR', '2.50']]) {
      const g = await shown(d, j, gcd, 'g'), p = await shown(d, j, gcd, 'p'), w = g.w;
      assert.ok(w.same === 'g' && w.g && w.p && w.g !== w.p && w.gClear && !w.pClear, d + ' ' + j + ' ' + gcd + ': 開荒 is 畢業\'s set; 畢業\'s stand-in needs the clear, 開荒\'s does not (' + JSON.stringify(w) + ')');
      assert.equal(said(g.alt), w.g, d + ' ' + j + ' ' + gcd + ' 畢業: 不刷光武的話 is gn\'s weapon (' + JSON.stringify(g.alt) + ')');
      assert.equal(said(p.alt), w.p, d + ' ' + j + ' ' + gcd + ' 開荒: 不刷光武的話 is pn\'s weapon, not one that needs the clear (' + JSON.stringify(p.alt) + ')');
      assert.match(p.alt[0].sub, /^整套(少 \d+\.\d\d%|單擊相同)(，比畢業(少 \d+\.\d\d%|單擊相同|單擊高 \d+\.\d\d%))?(・大約 \d+ 週神典石)?$/, d + ' ' + j + ' 開荒: how much less, as 我該換什麼 says it (' + p.alt[0].sub + ')');
      // 開荒 is 畢業's own set: the head says 和畢業相同 once; the totals say no row of it, nor the 比畢業 note.
      assert.ok(/和畢業相同/.test(p.tot.head) && p.tot.dif === 0 && !/比畢業/.test(p.tot.note), d + ' ' + j + ' 開荒 = 畢業: 和畢業相同 once, in the head (' + JSON.stringify(p.tot) + ')');
    }
    // 開荒 the same as 畢業 with no pn of its own (uwu SCH 2.48; ucob SCH 2.40 before 第 13 批, uwu SCH 2.40 before 第 12 批
    // dropped its deep-dungeon gn, uwu MNK 1.94 before the 2026-12-25 savage fix, 1.97 before engine 6): 開荒 reads gn, as 畢業 does.
    {
      const g = await shown('uwu', 'SCH', '2.48', 'g'), p = await shown('uwu', 'SCH', '2.48', 'p');
      assert.ok(g.w.same === 'g' && g.w.g && !g.w.p, 'uwu SCH 2.48: 開荒 is 畢業\'s set, no pn (' + JSON.stringify(g.w) + ')');
      assert.ok(said(g.alt) === g.w.g && said(p.alt) === g.w.g, 'uwu SCH 2.48: 畢業 and 開荒 both name gn\'s weapon (' + said(g.alt) + '｜' + said(p.alt) + ')');
    }
    // A set with no stand-in (第 13 批 has no relic set whose stand-in was dropped: uwu SCH 2.40 was one in 第 12 批, so this
    // takes the first set with no gn, pn or bn): neither 畢業 nor 開荒 says 不刷光武, and 開荒 does not fall back to another set's.
    {
      const [d, j, gcd] = JSON.parse(await evaluate(`(()=>{for(const [d,D] of Object.entries(RNBisOwn.duties||{}))for(const [j,J] of Object.entries(D.jobs||{}))for(const t of J.tiers||[])if(!t.gn&&!t.pn&&!t.bn)return JSON.stringify([d,j,t.gcd]);return '[]'})()`));
      assert.ok(d, 'a set with no stand-in is loaded');
      const g = await shown(d, j, gcd, 'g'), p = await shown(d, j, gcd, 'p');
      assert.ok(!g.w.g && !g.w.p && !g.alt.length && !p.alt.length, d + ' ' + j + ' ' + gcd + ': no 不刷光武 line (' + JSON.stringify(g.w) + '｜' + said(g.alt) + '｜' + said(p.alt) + ')');
    }
    // A relic set with a 開荒 of its own (dsr DRK 2.50): each kind its own stand-in, said once, under the weapon.
    {
      const g = await shown('dsr', 'DRK', '2.50', 'g'), p = await shown('dsr', 'DRK', '2.50', 'p');
      assert.ok(g.alt.length === 1 && g.alt[0].after === '武器' && said(g.alt) === g.w.g, 'dsr DRK 畢業: one line, gn\'s weapon (' + JSON.stringify(g.alt) + ')');
      const pw = JSON.parse(await evaluate(`(()=>{const t=RNBisOwn.duties.dsr.jobs.DRK.tiers[0];return JSON.stringify({p:t.p==='g',pn:!!t.pn})})()`));
      // A 開荒 not 畢業's set: the totals still say how each stat differs, with the one note on 比畢業.
      assert.ok(p.tot.dif > 0 && /比畢業/.test(p.tot.note), 'dsr DRK 開荒 (its own set): the totals compare with 畢業 (' + JSON.stringify(p.tot) + ')');
      assert.ok(!pw.p && pw.pn && p.alt.length === 1 && said(p.alt) === g.w.p && !g.w.pClear, 'dsr DRK 開荒: one line, pn\'s weapon (' + JSON.stringify(p.alt) + ')');
    }
    // 平衡 (engine 6): no set wears field-map gear, so the card does not say 「沒有用到新月島…」 (the guide says it once).
    for (const [d, j, gcd] of [['dsr', 'DRK', '2.50'], ['ucob', 'MNK', '1.94']]) {  // ucob MNK 2.11 before 第 13 批: its 平衡 is now 畢業's set
      const b = await shown(d, j, gcd, 'b');
      assert.ok(!b.pts.some(t => /沒有用到/.test(t)), d + ' ' + j + ' ' + gcd + ' 平衡: no 「沒有用到…」 line (' + JSON.stringify(b.pts) + ')');
    }
    // Only the shield is a relic (cruiser PLD 2.50 畢業: 天選冠軍之劍＋幻影鳶盾・本影): the line is there and names the shield
    // alone, since the sword stays.
    {
      const g = await shown('cruiser', 'PLD', '2.50', 'g');
      const sh = await evaluate(`(()=>{const t=RNBisOwn.duties.cruiser.jobs.PLD.tiers[0];return t.gn?.p?.length||0})()`);
      assert.ok(sh > 0, 'cruiser PLD 2.50 畢業 has a stand-in in the file');
      assert.ok(g.alt.length === 1 && g.alt[0].after === '盾牌', 'cruiser PLD 畢業, relic shield only: one 不刷光武 line under the shield (' + JSON.stringify(g.alt) + ')');
      assert.ok(!/之劍/.test(g.alt[0].text) && /盾/.test(g.alt[0].text), 'cruiser PLD 畢業: names the shield only, not the sword that stays (' + g.alt[0].text + ')');
      assert.match(g.alt[0].sub, /^整套少 0\.09%/, 'cruiser PLD 畢業: how much less (' + g.alt[0].sub + ')');
    }
    // No relic (dsr PCT 2.50): no line.
    {
      const g = await shown('dsr', 'PCT', '2.50', 'g');
      assert.deepEqual(g.alt, [], 'dsr PCT: no relic, no 不刷光武的話');
    }
  }

  await go('bis-sources.html?duty=tea&job=SMN', 375, 812, true);
  s = await read();
  checkCard('375 tea SMN', (s.secs[0].card || s.secs[1]?.card));
  assert.ok(s.sw <= s.iw, '375: nothing wider than the screen (' + s.sw + ')');
  const cut = await evaluate(`[...document.querySelectorAll('.ov-n')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)`);
  assert.deepEqual(cut, [], '375: no set name cut off in its cell');
  // Duty names as 換裝建議 and 配裝比較 show them (絕亞歷山大, not 絕亞), and the one picked fits its menu at 375.
  const dn = await evaluate(`(()=>{const d=document.getElementById('libDuty'),c=getComputedStyle(d),x=document.createElement('canvas').getContext('2d');x.font=c.font;
    return {names:Object.fromEntries([...d.options].map(o=>[o.value,o.textContent])),fits:x.measureText(d.selectedOptions[0].textContent).width<=d.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)}})()`);
  assert.equal(dn.names.tea, '絕亞歷山大', 'BiS 推薦的副本叫法和另外兩頁一樣：' + JSON.stringify(dn.names));
  assert.ok(dn.fits, '375：選到的副本名稱沒有被截掉');
  // Another duty picked here: its own file is read and its tiers shown.
  await evaluate(`(()=>{const d=document.getElementById('libDuty');d.value='cruiser';d.dispatchEvent(new Event('change'));})()`);
  await waitFor(`!/讀取中/.test(document.getElementById('libResult').textContent)&&!!document.querySelector('.trow')`, 'cruiser tiers');
  s = await read();
  assert.match(s.secs[0].h, /^本站建議/, 'cruiser: 本站建議 read and shown');
  assert.match(await evaluate('location.search'), /duty=cruiser&job=SMN/, 'the address follows the pick');

  // ---- 在配裝比較打開這套 (the table's set): 配裝比較 has it on the right, gear and source tag kept.
  await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
  await click(`.refs .ov[data-pick="ref:1"]`); s = await read();
  const pick = s.secs[1].card;
  await evaluate(`location.href=document.querySelector('.set a[data-go]').href`);
  await waitFor(`!!JSON.parse(localStorage.getItem('rn.biscmp.sets.dsr.WHM')||'null')?.R&&!!document.querySelector('#desk .r1, #desk .r')`, '逐格比較 with the set');
  const got = await evaluate(`JSON.parse(localStorage.getItem('rn.biscmp.sets.dsr.WHM'))`);
  assert.equal(got.R.name, pick.name, 'the right side is the set picked, by name');
  assert.deepEqual([...got.R.build.p.map(x => x[1])].sort(), pick.rows.map(r => r.id).filter(Boolean).sort(), 'the right side has the same gear');
  assert.equal(got.R.from?.k, 'ext', 'the right side keeps its source (外站)');
  const headTag = await evaluate(`[...document.querySelectorAll('.bui-src')].filter(e=>e.getClientRects().length).map(e=>e.textContent).join('|')`);
  assert.match(headTag, /外站ふうcだよ・/, '逐格比較 shows the source tag in the side\'s head: ' + headTag);
  // Slots in 配裝比較 (one side only) follow the same order.
  const deskOrder = await evaluate(`[...document.querySelectorAll('#desk [data-sel]')].map(e=>e.dataset.sel)`);
  assert.ok(deskOrder.length >= 11, '逐格比較 lists the slots');
  assert.deepEqual(deskOrder, inView(deskOrder), '逐格比較: slots in the game\'s order');

  // ---- 配裝比較, two paladin sets: every slot shown (只看差異 off), in the game's order; 只看差異 says what it hides.
  await go('bis-compare.html?duty=tea&job=PLD', 1366, 900, false, `!!window.BisCompareHost&&!document.getElementById('bisLoad')`);
  // Two of the original table's sets (騎士 2.50・絕亞 BiS on the left, 曼武同步裝 on the right): they share most slots.
  await evaluate(`(async()=>{const W=t=>new Promise(r=>setTimeout(r,t||300));const vis=s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length);
    for(const [sd,i] of [['L',0],['R',1]]){let b=vis('[data-src="preset"][data-sd="'+sd+'"]')[0];if(!b){vis('[data-menu="'+sd+'"]')[0]?.click();await W();b=vis('.menu [data-src="preset"]')[0]}b?.click();await W();
      document.querySelector('.panelbox [data-preset="'+i+'"]')?.click();await W()}})()`);
  await waitFor(`document.querySelectorAll('#desk .r').length>0`, 'two sets side by side');
  const cmp = async () => JSON.parse(await evaluate(`JSON.stringify({rows:[...document.querySelectorAll('#desk .r')].map(e=>e.dataset.sel),only:document.querySelector('input[data-act=only]')?.checked,hid:document.querySelector('.rsum .hidn')?.textContent||'',tags:[...document.querySelectorAll('#heads .bui-src, .ch .bui-src')].map(e=>e.className)})`));
  let c = await cmp();
  assert.equal(c.only, false, '只看差異 is off when a set comes in');
  assert.equal(c.rows.length, 12, 'every slot shown (paladin: 12)');
  assert.deepEqual(c.rows, VIEW, '逐格比較: weapon, shield, armour, accessories');
  await evaluate(`(()=>{const b=document.querySelector('input[data-act=only]');b.click()})()`);
  c = await cmp();
  const same = 12 - c.rows.length;
  assert.ok(same > 0, 'the two paladin sets share some slots (' + same + ')');
  {
    assert.equal(c.hid, '已隱藏 ' + same + ' 格相同 顯示全部', '只看差異 on: says how many it hides, with 顯示全部 (' + c.hid + ')');
    await click('[data-act=showAll]'); c = await cmp();
    assert.equal(c.rows.length, 12, '顯示全部 shows every slot again');
    assert.equal(c.only, false, '顯示全部 turns 只看差異 off');
  }
  await evaluate(`document.querySelector('input[data-act=only]').click()`);
  await go('bis-compare.html?duty=tea&job=PLD', 1366, 900, false, `!!window.BisCompareHost&&!document.getElementById('bisLoad')&&document.querySelectorAll('#desk .r').length>0`);
  c = await cmp();
  assert.equal(c.only, false, 'a reload starts with 只看差異 off');
  assert.equal(c.rows.length, 12, 'a reload shows every slot');
  // 375: the list on a phone, same order.
  await go('bis-compare.html?duty=tea&job=PLD', 375, 812, true, `!!window.BisCompareHost&&!document.getElementById('bisLoad')&&document.querySelectorAll('#p0 .sb').length>0`);
  const mob = await evaluate(`[...document.querySelectorAll('#p0 .sb')].map(e=>e.dataset.sel)`);
  assert.deepEqual(mob, VIEW, '逐格比較 375: same order');

  // ---- 分享的配裝 (bis-set.html): the same order; a built-in set carries its source tag.
  const code = await evaluate(`(()=>{const x=JSON.parse(localStorage.getItem('rn.biscmp.sets.tea.PLD'));return x.L.build})()`);
  const share = await evaluate(`(()=>{const core=BisCore.create(RNBisData?{catalog:RNBisData.catalog,dutyConfig:RNBisData.dutyConfig,meldData:RNBisData.meldData,stones:RNBisData.stones,teaPresets:RNBisData.teaPresets,extraDutyPresets:RNBisData.extraDutyPresets,marketAlternatives:RNBisData.rnMarketAlternatives,recipeResults:RNBisData.rnRecipeResults,foods:RNBisData.rnFoods}:{});return core.shareHash(${JSON.stringify(code)})})()`);
  await go('bis-set.html#' + share, 1366, 900, false, `!document.getElementById('bisLoad')&&document.querySelectorAll('.gl li').length>0`);
  const setOrder = await evaluate(`[...document.querySelectorAll('.gl .slot')].map(e=>e.textContent)`);
  assert.deepEqual(setOrder, VIEW, '分享的配裝: same order');
  assert.ok(upgraded > 0, '改良型王國傳奇 was seen in a set and checked');
  // ---- 開荒 only where the file has it (站主: a 開荒 that cannot be picked is taken away, or it reads as not out yet).
  // Judged from the data, never by duty: none at all (絕龍詩's file served without its 開荒), some tiers only, and 開荒 = 畢業 (t.p 'g',
  // still a 開荒, shown as 和畢業相同). A pick on a 開荒 that is not there lands on that tier's 畢業, never on nothing.
  {
    const NOT_OUT = /計算中|上線前|還沒算出來|這檔沒有/;
    const tabs = () => evaluate(`[...document.querySelectorAll('#libResult [role=tab]')].map(t=>t.textContent)`);
    const ownText = () => evaluate(`document.querySelector('#libResult .lib-sec')?.textContent||''`);
    // Make a job's file say: tier `none` has no 開荒, tier `same` has 開荒 = 畢業 (both -1: leave as is; 'all': no 開荒 anywhere).
    const PROG = (job, none, same) => `(()=>{const ts=RNBisOwn.duties.tea.jobs.${job}.tiers,drop=t=>{for(const k of ['p','ps','pk','pw','pu','pn'])delete t[k]};
      ts.forEach((t,i)=>{if(${JSON.stringify(none)}==='all'||i===${JSON.stringify(none)})drop(t);if(i===${JSON.stringify(same)}){drop(t);t.p='g'}});return ts.length})()`;
    // 配裝來源, 絕龍詩: its real file has 開荒 now (dsr/fru/top since bis-calc engine 5); with 開荒 taken off every
    // tier there is no tab, no word of it.
    await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
    assert.deepEqual(await tabs(), ['畢業', '平衡', '開荒'], 'BiS 推薦 dsr (real file): 開荒 tab');
    noProg = 'dsr';
    await go('bis-sources.html?duty=dsr&job=WHM', 1366, 900, false);
    assert.deepEqual(await tabs(), ['畢業', '平衡'], 'BiS 推薦 dsr, no 開荒 in the file: no 開荒 tab');
    let t = await ownText();
    assert.ok(!/開荒/.test(t) && !NOT_OUT.test(t), 'BiS 推薦 dsr: 本站建議 says nothing of 開荒: ' + (t.match(/.{0,20}(開荒|計算中|上線前).{0,20}/) || [''])[0]);
    // 絕亞 白魔 (real file: 開荒 on every tier). Pick a tier's 開荒, then that tier loses it and another becomes 開荒 = 畢業.
    await go('bis-sources.html?duty=tea&job=WHM', 1366, 900, false);
    assert.deepEqual(await tabs(), ['畢業', '平衡', '開荒'], 'BiS 推薦 tea WHM: 開荒 tab (the file has 開荒)');
    await click('[data-tab="p"]'); await sleep(150);
    const progPicks = () => evaluate(`[...document.querySelectorAll('#libResult .trow')].map(b=>b.dataset.pick||'same:'+b.textContent)`);
    const all = await progPicks();
    const n = await evaluate(`RNBisOwn.duties.tea.jobs.WHM.tiers.length`);
    assert.equal(all.length, n, '開荒 tab: a row per tier (' + all.join() + ')');
    // A 開荒 no weaker than 畢業 reads 「單擊相同」, not 「單擊 單擊相同」 (the real file has such tiers for 賢者; 白魔 before 第 13 批).
    const sameSaid = async (j) => {
      const mains = await evaluate(`[...document.querySelectorAll('#libResult .trow')].map(b=>b.querySelector('.tr-m b')?.textContent||'')`);
      const zero = await evaluate(`RNBisOwn.duties.tea.jobs.${j}.tiers.filter(t=>t.p&&t.p!=='g'&&Math.abs(t.ps)<0.005).length`);
      assert.ok(mains.filter(x => x === '單擊相同').length === zero, '開荒 tab ' + j + ': each tier with no gap says 單擊相同 (' + mains.join('｜') + ')');
      assert.ok(mains.every(x => !/單擊\s*單擊/.test(x)), '開荒 tab ' + j + ': no 「單擊 單擊相同」 (' + mains.join('｜') + ')');
      return zero;
    };
    await sameSaid('WHM');
    await go('bis-sources.html?duty=tea&job=SGE', 1366, 900, false);
    await click('[data-tab="p"]'); await sleep(150);
    assert.ok(await sameSaid('SGE') > 0, '開荒 tab tea SGE: has a tier with no gap');
    await go('bis-sources.html?duty=tea&job=WHM', 1366, 900, false);
    await click('[data-tab="p"]'); await sleep(150);
    const k = +all[0].split(':')[1], m = +all.find(x => +x.split(':')[1] !== k).split(':')[1];
    await click(`[data-pick="own:${k}:p"]`); await sleep(200);
    const gcdK = await evaluate(`RNBisOwn.duties.tea.jobs.WHM.tiers[${k}].gcd`);
    assert.match((await read()).secs[0].card?.name || '', /・開荒$/, '開荒 of tier ' + k + ' picked');
    await evaluate(PROG('WHM', k, m)); await evaluate(`document.getElementById('libJob').dispatchEvent(new Event('change'))`); await sleep(400);
    s = await read();
    assert.deepEqual(s.secs[0].tabs.map(x => x[0]), ['畢業', '平衡', '開荒'], 'some tiers have 開荒: the tab stays');
    assert.equal(s.secs[0].card?.name, 'GCD ' + gcdK + '・畢業', 'the 開荒 picked is gone: that tier\'s 畢業 is shown, not nothing (' + s.secs[0].card?.name + ')');
    await click('[data-tab="p"]'); await sleep(150);
    const some = await progPicks();
    assert.ok(!some.includes(`own:${k}:p`) && some.length === n - 1, '開荒 tab: no row for the tier without 開荒 (' + some.join() + ')');
    const sameRow = await evaluate(`(()=>{const b=document.querySelector('[data-pick="own:${m}:p"]');return b?b.querySelector('.tr-m b').textContent:''})()`);
    assert.equal(sameRow, '和畢業相同', '開荒 = 畢業 is still a 開荒 row, said 和畢業相同');
    await click(`[data-pick="own:${m}:p"]`); await sleep(200);
    assert.match((await read()).secs[0].card?.name || '', /・開荒$/, '開荒 = 畢業 opens as a set');
    t = await ownText();
    assert.ok(!NOT_OUT.test(t), 'BiS 推薦: no 「not out yet」 words: ' + (t.match(NOT_OUT) || [''])[0]);
    // No 開荒 anywhere in the file: no tab; the 開荒 shown before lands on 畢業.
    await evaluate(PROG('WHM', 'all', -1)); await evaluate(`document.getElementById('libJob').dispatchEvent(new Event('change'))`); await sleep(400);
    s = await read();
    assert.deepEqual(s.secs[0].tabs.map(x => x[0]), ['畢業', '平衡'], 'no 開荒 in the file: no 開荒 tab');
    assert.match(s.secs[0].card?.name || '', /・畢業$/, 'no 開荒 in the file: the 開荒 shown before lands on 畢業');
    assert.ok(!/開荒/.test(await ownText()), 'no 開荒 in the file: 本站建議 says nothing of 開荒');

    // 配裝比較: the 本站建議配裝 entry and its list.
    const cmpReady = `!!window.BisCompareHost&&!document.getElementById('bisLoad')&&!!document.querySelector('[data-src="preset"][data-sd="L"]')&&!/讀取中/.test(document.querySelector('[data-src="preset"][data-sd="L"]').textContent)`;
    const ownPanel = async () => JSON.parse(await evaluate(`(async()=>{const W=t=>new Promise(r=>setTimeout(r,t||300));const b=document.querySelector('[data-src="preset"][data-sd="L"]'),entry=b.textContent;b.click();await W();
      const p=document.querySelector('.panelbox');return JSON.stringify({entry,text:p?.textContent||'',body:document.body.textContent,kinds:[...p.querySelectorAll('.own-kinds li b')].map(b=>b.textContent),notes:[...p.querySelectorAll('.ov-t')].map(e=>e.textContent),
        tiers:[...p.querySelectorAll('.otier')].map(o=>({h:o.querySelector('.otier-h b').textContent,v:[...o.querySelectorAll('.ov')].map(c=>c.querySelector('.ov-n').textContent+'|'+c.querySelector('.ov-d').textContent),
          n:getComputedStyle(o.querySelector('.otier-v')).getPropertyValue('--ovn').trim()}))})})()`));
    await go('bis-compare.html?duty=dsr&job=WHM', 1366, 900, false, cmpReady);
    let o = await ownPanel();
    assert.match(o.entry, /個 GCD 檔位・畢業／平衡・/, '逐格比較 dsr: the entry lists only 畢業／平衡: ' + o.entry);
    assert.ok(o.tiers.length > 0 && o.tiers.every(x => x.v.map(c => c.split('|')[0]).join() === '畢業,平衡' && x.n === '2'), '逐格比較 dsr: every tier 畢業 and 平衡 only, two columns: ' + JSON.stringify(o.tiers));
    assert.ok(!/開荒/.test(o.entry + o.text), '逐格比較 dsr: no 開荒 in the entry or the list');
    // What each kind is: said once above the list (M.ownWords), not again in every tier's cells.
    const kindLines = (txt, vs) => vs.map(v => txt.split(OWN_WORDS[v]).length - 1);
    assert.deepEqual(kindLines(o.text, ['g', 'b']), [1, 1], '逐格比較 dsr: 畢業 and 平衡 each said once (' + kindLines(o.text, ['g', 'b']) + ')');
    assert.deepEqual(o.kinds, ['畢業', '平衡'], '逐格比較 dsr: the kinds above the list are the ones the file has: ' + o.kinds);
    assert.ok(!NOT_OUT.test(o.body), '逐格比較 dsr: no 「not out yet」 words: ' + (o.body.match(NOT_OUT) || [''])[0]);
    noProg = '';
    await go('bis-compare.html?duty=tea&job=WHM', 1366, 900, false, cmpReady);
    await evaluate(PROG('WHM', k, m));
    o = await ownPanel();
    assert.match(o.entry, /個 GCD 檔位・畢業／平衡／開荒・/, '逐格比較 tea: the entry lists 畢業／平衡／開荒: ' + o.entry);
    assert.deepEqual(kindLines(o.text, ['g', 'b', 'p']), [1, 1, 1], '逐格比較 tea: each kind said once above the list (' + kindLines(o.text, ['g', 'b', 'p']) + ')');
    assert.deepEqual(o.kinds, ['畢業', '平衡', '開荒'], '逐格比較 tea: the kinds above the list: ' + o.kinds);
    assert.ok(o.notes.every(x => x === '畢業就是最好拿的'), 'cells keep only the tier\'s own words: ' + [...new Set(o.notes)].join('｜'));
    // (Listed with the original table's tiers first, so told apart by GCD, not by place.)
    const gcdM = await evaluate(`RNBisOwn.duties.tea.jobs.WHM.tiers[${m}].gcd`);
    assert.equal(o.tiers.length, n, 'tea: every tier listed');
    for (const x of o.tiers) {
      const kinds = x.v.map(c => c.split('|')[0]).join();
      assert.equal(x.n, '3', 'tea: three columns');
      if (x.h === 'GCD ' + gcdK) assert.equal(kinds, '畢業,平衡', 'tier without 開荒: no 開荒 cell (' + x.v.join() + ')');
      else assert.equal(kinds, '畢業,平衡,開荒', 'tier ' + x.h + ': 畢業／平衡／開荒, 開荒 last (' + x.v.join() + ')');
      if (x.h === 'GCD ' + gcdM) assert.equal(x.v[2], '開荒|和畢業相同', '開荒 = 畢業: still a 開荒 cell, 和畢業相同');
    }
    assert.ok(!NOT_OUT.test(o.body), '逐格比較 tea: no 「not out yet」 words: ' + (o.body.match(NOT_OUT) || [''])[0]);
    // 配裝比較 remembers a side's 本站建議 set by the tier's place in the list ('2:p'); a new file can list the tiers
    // differently. The cell lit is the one at the side's GCD; with no tier at that GCD none is. What is stored stays as it was.
    await go('bis-compare.html?duty=tea&job=WHM', 1366, 900, false, cmpReady);
    const lit = () => evaluate(`(async()=>{const W=t=>new Promise(r=>setTimeout(r,t||300)),vis=s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length);
      let b=vis('[data-src="preset"][data-sd="L"]')[0];if(!b){vis('[data-menu="L"]')[0]?.click();await W();b=vis('.menu [data-src="preset"]')[0]}b.click();await W();
      document.querySelectorAll('.panelbox details.own-more').forEach(d=>d.open=true);await W(100);
      return vis('.panelbox .ov[aria-pressed=true]').map(e=>e.closest('.otier').querySelector('.otier-h b').textContent+' '+e.querySelector('.ov-n').textContent)})()`);
    await lit();
    const gP = await evaluate(`(async()=>{document.querySelector('.panelbox [data-own="2:p"]').click();await new Promise(r=>setTimeout(r,300));return RNBisOwn.duties.tea.jobs.WHM.tiers[2].gcd})()`);
    const kept = await evaluate(`localStorage.getItem('rn.biscmp.sets.tea.WHM')`);
    assert.equal(JSON.parse(kept).L.own, '2:p', 'the side is stored as it always was (2:p)');
    assert.deepEqual(await lit(), ['GCD ' + gP + ' 開荒'], 'the tier picked is lit');
    await evaluate(`RNBisOwn.duties.tea.jobs.WHM.tiers.splice(0,1);1`);
    assert.deepEqual(await lit(), ['GCD ' + gP + ' 開荒'], '檔位清單變了：亮的還是 GCD ' + gP + ' 的開荒，不是別檔');
    await evaluate(`(()=>{const ts=RNBisOwn.duties.tea.jobs.WHM.tiers;ts.splice(ts.findIndex(t=>t.gcd===${JSON.stringify(gP)}),1);return 1})()`);
    assert.deepEqual(await lit(), [], '那個 GCD 的檔位不在了：一格都不亮');
    assert.equal(await evaluate(`localStorage.getItem('rn.biscmp.sets.tea.WHM')`), kept, '存的內容沒有被改寫');
  }

  console.log('bis-sources-ui: ok (開荒 only where the file has it: none／some tiers／= 畢業, a gone 開荒 lands on 畢業; BiS 推薦 dsr/tea/cruiser, 1366 and 375; 逐格比較 order, 只看差異, source tag; 分享的配裝 order)');
} catch (e) {
  console.error('bis-sources-ui: FAIL', e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
