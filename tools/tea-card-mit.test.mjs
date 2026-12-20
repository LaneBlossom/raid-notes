// 絕亞攻略頁「ST 一圖流」的減傷圖示與打本用小卡（rn-card-mit.js）：
// - tea/card-mit-data.json 要和 tea/card_mit_data.mjs 從 tea/data.js、tea.html 重算的結果相同（改了時間軸筆記忘了重產就失敗）；
// - 卡片上的技能來自時間軸筆記：沒編輯用預設，tea-custom 改過的列用使用者的安排，別的分頁改了（storage 事件）會即時更新；
// - 「顯示減傷」關掉時，每張卡的位置和大小和沒有這個功能時完全一樣；
// - 打本用小卡（?card=p3／p4）在 1366×768、直立 1080×1920、窄視窗 480×900、手機 375×812 都放得進一個畫面：沒有超出、頁面不能捲、字級不低於 12px；
//   網頁字型載入後要重算（不然最後一張卡會被擠到畫面外）；
// - 死刑分配照站主定的：P3 第一次死刑 ST 無敵；P4 第一次雙 T 一起減傷、第二次 ST 無敵、第三次 MT 無敵（超火流星）；
// - 技能圖示：ST 在 P3、P4 會按的技能都要有圖（img/tea/skills/，40×40 PNG，存在 repo），畫面上每個圖示旁邊都寫技能名稱，
//   網頁不連 XIVAPI；小卡頁尾有 © SQUARE ENIX 和圖示來源。
// 頁面是原始碼的 tea-guide.html，照 assemble.py 的寫法嵌入資料和程式；只連這台本機伺服器。
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { build, text, OUT, ICON_KEYS, ICON_IDS } from '../tea/card_mit_data.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fresh = text(build());
assert.equal(readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'), fresh, 'tea/card-mit-data.json 過期：請跑 node tea/card_mit_data.mjs');

// ---- 死刑分配（站主定的）：直接看時間軸筆記的預設資料 ----
const D0 = JSON.parse(fresh), INV = /神聖領域|超火流星/;
const arr = (pi, t, slot) => { const r = D0.rows.find(x => x.pi === pi && x.t === t); assert.ok(r, `找不到 P${pi - 1} ${t}`); return r.def.filter(a => a.s === slot).map(a => a.k).join('／'); };
assert.match(arr(4, '00:21', 'ST'), /神聖領域/, 'P3 第一次死刑（時間停止之後，00:21）要由 ST 開無敵');
assert.doesNotMatch(arr(5, '01:39', 'ST') + arr(5, '01:39', 'MT'), INV, 'P4 第一次死刑（01:39）是兩坦一起減傷，不開無敵');
assert.match(arr(5, '01:39', 'ST'), /極致護衛/, 'P4 第一次死刑 ST 要開減傷'); assert.ok(arr(5, '01:39', 'MT'), 'P4 第一次死刑 MT 也要開減傷');
assert.match(arr(5, '03:18', 'ST'), /神聖領域/, 'P4 第二次死刑（03:18）要由 ST 開無敵'); assert.doesNotMatch(arr(5, '03:18', 'MT'), INV, 'P4 第二次死刑 MT 不開無敵');
assert.match(arr(5, '04:03', 'MT'), /超火流星/, 'P4 第三次死刑（04:03）要由 MT 開超火流星'); assert.doesNotMatch(arr(5, '04:03', 'ST'), INV, 'P4 第三次死刑 ST 不開無敵');
const invRows = D0.rows.filter(r => r.def.some(a => (a.s === 'ST' || a.s === 'MT') && INV.test(a.k))).map(r => `P${r.pi - 1} ${r.t}`);
assert.match(arr(4, '01:50', 'MT'), /超火流星/, 'P3 第二次死刑（01:50）維持 MT 超火流星');
assert.deepEqual(invRows, ['P3 00:21', 'P3 01:50', 'P4 03:18', 'P4 04:03'], '無敵只開在這四次死刑');

// ---- 技能圖示：ST 會按的技能都要有圖，檔案在 repo、40×40 PNG ----
const stSk = [...D0.jobs[D0.party.ST].sk, ...D0.role[D0.jobs[D0.party.ST].r]].map(x => x[0]);
const used = [...new Set(D0.rows.flatMap(r => r.def.filter(a => a.s === 'ST').flatMap(a => stSk.filter(n => a.k.includes(n)))))].sort();
assert.deepEqual(used, Object.keys(ICON_KEYS).sort(), 'ST 在 P3、P4 會按的技能和有圖示的技能不一樣（新技能要補圖示）');
for (const [n, key] of Object.entries(ICON_KEYS)) {
  const f = join(ROOT, 'img', 'tea', 'skills', key + '.png');
  assert.ok(existsSync(f), n + '：缺圖示 ' + f + '（node tea/fetch_skill_icons.mjs）');
  const b = readFileSync(f);
  assert.equal(b.readUInt32BE(0), 0x89504e47, n + '：不是 PNG');
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [40, 40], n + '：圖示要用最小的 40×40');
  assert.equal(D0.icons[n], 'img/tea/skills/' + key + '.png', n + '：card-mit-data.json 沒列這個圖示');
  assert.ok(ICON_IDS[key], n + '：沒有記下圖示編號');
}

const guide = readFileSync(join(ROOT, 'tea-guide.html'), 'utf8');
const inject = '<link rel="stylesheet" href="rn-card-mit.css"><script id="rn-card-mit-data" type="application/json">'
  + fresh.trim().replace(/<\//g, '<\\/') + '</script><script src="rn-card-mit.js"></script>';
const at = guide.lastIndexOf('</body>');
const pages = { '/tea-guide.html': guide.slice(0, at) + inject + guide.slice(at), '/tea-guide-plain.html': guide };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
// 網頁字型晚到：Google Fonts 換成本機的一個字型（Windows 的標楷體，字寬和預設字型不同），延遲 1.2 秒才給，
// 用來確認字型換上後小卡會重算。找不到這個字型（CI）就略過這一段，照常用預設字型測。
const LATE_FONT = ['C:/Windows/Fonts/kaiu.ttf'].find(existsSync);
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/__late-font.ttf' && LATE_FONT) { setTimeout(() => { res.writeHead(200, { 'content-type': 'font/ttf', 'cache-control': 'no-store' }); res.end(readFileSync(LATE_FONT)); }, 1200); return; }
    if (pages[p]) { res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' }); res.end(pages[p]); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('tea-card-mit: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-tea-card-mit-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--hide-scrollbars', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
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
  const outside = [];
  on('Fetch.requestPaused', ({ requestId, request }) => {
    const u = new URL(request.url);
    const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:';
    if (LATE_FONT && u.hostname === 'fonts.googleapis.com') {
      const css = `@font-face{font-family:'Noto Sans TC';src:url(http://127.0.0.1:${port}/__late-font.ttf);font-display:swap}`;
      send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/css' }], body: Buffer.from(css).toString('base64') }).catch(() => {});
      return;
    }
    if (!ok) outside.push(u.hostname);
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
  const base = `http://127.0.0.1:${port}`;
  const open = async (path, w = 1366, h = 900, storage = {}) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 400 });
    await send('Page.navigate', { url: base + '/rn-card-mit.css' }); await sleep(150);
    await evaluate(`localStorage.clear();${Object.entries(storage).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)},${JSON.stringify(v)});`).join('')}1`);
    await send('Page.navigate', { url: base + path });
    for (let i = 0; i < 100; i++) { await sleep(100); if (await evaluate('document.readyState==="complete"')) break; }
    await sleep(300);
  };
  const iconsAt = (block, time) => evaluate(`(()=>{const a=[...document.querySelectorAll('#${block} article.sp')].find(x=>x.querySelector('.st')?.textContent==='${time}');
    if(!a)throw new Error('找不到 ${block} ${time} 的卡');const m=a.querySelector('.rn-cm-mit');return m?m.getAttribute('aria-label'):''})()`);

  // 1) 預設：P3 第一次死刑（00:21）ST 開神聖領域
  await open('/tea-guide.html#p3');
  assert.match(await iconsAt('p3-b1', '00:21'), /神聖領域/, 'P3 00:21 卡應該標出神聖領域');
  assert.match(await evaluate(`document.querySelector('#p3-b1 .rn-cm-src').textContent`), /預設/, '沒編輯時寫「預設」');
  // 每個圖示：圖載得出來、旁邊寫技能名稱（看得到、不小於 12px），名稱和 aria-label 一致
  const chips = await evaluate(`[...document.querySelectorAll('#p3-b1 .rn-cm-k,#p4-b1 .rn-cm-k')].map(k=>{const i=k.querySelector('img'),n=k.querySelector('.rn-cm-kn'),r=n?.getBoundingClientRect();
    return {vis:k.closest('article').getBoundingClientRect().width>0,img:!!i&&i.complete&&i.naturalWidth===40,src:i?.getAttribute('src'),name:n?.textContent||'',shown:!!r&&r.width>0&&r.height>0&&getComputedStyle(n).visibility!=='hidden',fs:n?parseFloat(getComputedStyle(n).fontSize):0}})`);
  assert.ok(chips.length >= 15, '圖示太少：' + chips.length);
  assert.ok(chips.filter(c => c.vis).length >= 8, 'P3 的圖示要看得到');
  for (const c of chips) {
    assert.ok(c.img, c.name + '：圖示沒有載出來');
    assert.equal(c.src, D0.icons[c.name], c.name + '：圖示和技能名稱對不上');
    if (c.vis) assert.ok(c.shown && c.fs >= 12, c.name + '：圖示旁邊要看得到技能名稱（≥12px）' + JSON.stringify(c));
  }
  assert.deepEqual([...new Set(chips.map(c => c.name))].sort(), Object.keys(ICON_KEYS).sort(), '十個技能都要出現在一圖流上');
  assert.equal(await iconsAt('p4-b1', '03:18'), 'ST 要按：神聖領域', 'P4 第二次死刑 ST 開神聖領域');
  assert.doesNotMatch(await iconsAt('p4-b1', '04:03'), /神聖領域/, 'P4 第三次死刑是 MT 無敵，ST 不開神聖領域');
  assert.match(await iconsAt('p4-b1', '01:39'), /極致護衛/, 'P4 第一次死刑 ST 開減傷');

  // 2) 使用者在時間軸筆記改過的列：03:25 改成 ST 鐵壁
  const edited = JSON.stringify({ v: 1, party: {}, rows: { '4-03:25': [{ s: 'ST', k: '鐵壁', t: 'self' }, { s: 'MT', k: '雪仇', t: 'team' }] }, press: {}, notes: {}, pos: {}, tags: {} });
  await open('/tea-guide.html#p3', 1366, 900, { 'tea-custom': edited });
  assert.equal(await iconsAt('p3-b1', '03:25'), 'ST 要按：鐵壁', '改過的列要用使用者的安排，只列 ST 的');
  assert.match(await evaluate(`document.querySelector('#p3-b1 .rn-cm-src').textContent`), /你在時間軸筆記的安排/);

  // 3) 別的分頁改了（storage 事件）：不用重新整理就更新
  await evaluate(`(()=>{const v=${JSON.stringify(JSON.stringify({ v: 1, party: {}, rows: { '4-03:25': [{ s: 'ST', k: '壁壘', t: 'self' }] } }))};
    localStorage.setItem('tea-custom',v);dispatchEvent(new StorageEvent('storage',{key:'tea-custom',newValue:v}));return 1})()`);
  assert.equal(await iconsAt('p3-b1', '03:25'), 'ST 要按：壁壘', 'storage 事件後要更新');

  // 4) 關掉「顯示減傷」：每張卡的位置和大小和沒有這個功能時一樣（開關列本身除外，所以比相對位置）
  const rects = () => evaluate(`(()=>{const out=[];for(const id of ['p3-b1','p4-b1']){const b=document.getElementById(id);
      const g=b.querySelector('.spgrid').getBoundingClientRect();
      for(const a of b.querySelectorAll('article.sp')){const r=a.getBoundingClientRect();out.push([Math.round(r.left-g.left),Math.round(r.top-g.top),Math.round(r.width),Math.round(r.height)].join(','))}}return out})()`);
  for (const ph of ['p3', 'p4']) {
    await open('/tea-guide-plain.html#' + ph);
    const plain = await rects();
    await open('/tea-guide.html#' + ph, 1366, 900, { 'tea-guide-cardmit': '0' });
    assert.equal(await evaluate(`document.querySelector('.rn-cm-sw').getAttribute('aria-checked')`), 'false');
    assert.deepEqual(await rects(), plain, ph + '：關掉顯示減傷時卡片要和原本一樣');
    await evaluate(`document.querySelector('.rn-cm-sw').click();1`);
    assert.equal(await evaluate(`localStorage.getItem('tea-guide-cardmit')`), '1', '開關要記住');
    assert.ok(await evaluate(`[...document.querySelectorAll('#${ph}-b1 .rn-cm-mit')].some(m=>getComputedStyle(m).display!=='none')`), '打開後要看得到');
  }

  // 5) 打本用小卡：三種視窗、P3／P4 都一個畫面放完
  for (const [w, h] of [[1366, 768], [1080, 1920], [480, 900], [375, 812]]) for (const ph of ['p3', 'p4']) {
    await open('/tea-guide.html?card=' + ph, w, h);
    await evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))');
    const st = await evaluate(`(()=>{const s=window.RN_CARD_MIT.state();const d=document.scrollingElement;
      const b=document.querySelector('.rn-cm-body');return {...s,live:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1,docScroll:d.scrollHeight>innerHeight+1||d.scrollWidth>innerWidth+1,cards:document.querySelectorAll('.rn-cm-body article.sp').length,
        tiny:[...document.querySelectorAll('.rn-cm-body article.sp li')].some(li=>parseFloat(getComputedStyle(li).fontSize)<11.9)}})()`);
    const label = `${w}×${h} ${ph}`;
    assert.equal(st.over, false, label + '：小卡超出畫面');
    assert.equal(st.live, false, label + '：字型載入後小卡超出畫面（有卡被擠到外面）');
    assert.equal(st.docScroll, false, label + '：頁面可以捲動');
    assert.ok(st.fs >= 12, label + '：字級低於 12px（' + st.fs + '）');
    assert.equal(st.tiny, false, label + '：有說明文字小於 12px');
    assert.ok(st.cards > 0, label + '：沒有卡片');
    const foot = await evaluate(`document.querySelector('.rn-cm-foot').textContent`);
    assert.match(foot, /© SQUARE ENIX/, label + '：頁尾要有 © SQUARE ENIX'); assert.match(foot, /XIVAPI/, label + '：頁尾要註明圖示來源');
    assert.ok(await evaluate(`[...document.querySelectorAll('.rn-cm-body .rn-cm-k')].every(k=>{const n=k.querySelector('.rn-cm-kn');return n&&n.getBoundingClientRect().width>0&&parseFloat(getComputedStyle(n).fontSize)>=11.9})`),
      label + '：小卡上的圖示旁邊要看得到技能名稱（≥12px）');
    if (st.pages > 1) {   // 分段：每一段都要放得下，最後一段之後不能再往後
      for (let i = 1; i < st.pages; i++) {
        await evaluate(`dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));1`);
        const s2 = await evaluate('window.RN_CARD_MIT.state()');
        assert.equal(s2.page, i, label + '：方向鍵沒換段'); assert.equal(s2.over, false, label + ' 第 ' + (i + 1) + ' 段超出畫面');
      }
    }
  }
  assert.deepEqual(pageErrors, [], '頁面有 JS 錯誤');
  assert.deepEqual([...new Set(outside)].filter(h => /xivapi/i.test(h)), [], '網頁不能直接連 XIVAPI');
  console.log('tea-card-mit: ok');
} catch (e) {
  console.error(e.stack || String(e));
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
