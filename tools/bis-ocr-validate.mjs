#!/usr/bin/env node
// BiS 截圖辨識的逐格驗證。
// 用無頭 Chrome 開本機的 bis-check.html，直接跑頁面上原本的辨識程式（不另寫一套），
// 對照正解檔逐格記錄：裁切中心、圖示是否入庫、初篩名次、候選清單名次、遮罩精比名次、
// 有沒有誤自動確認，並輸出裁切檢查圖與位移測試。
//
// 用法：
//   node tools/bis-ocr-validate.mjs --shot <原始PNG> --truth tools/ocr-truth/pld-knight-20261217.json
//   node tools/bis-ocr-validate.mjs --synthetic --truth tools/ocr-truth/pld-knight-20261217.json
// 選項：
//   --modes base,mask   要跑的版本（base = 現行排序，mask = ?ocrMask=1 實驗精比）。預設兩個都跑。
//   --layout <json>     偵測不到裝備視窗時，手動給 5 個錨點（原圖像素座標）：
//                       {"points":[[武器x,y],[頭x,y],[腳x,y],[右欄第一格x,y],[右戒x,y]]}
//   --out <資料夾>       報告輸出位置，預設 .ocr-runs/<時間>（已在 .gitignore，不會進版控）
//   --chrome <路徑>      Chrome／Edge 執行檔
//   --no-shift          不跑位移測試
//   --synthetic-plus    合成圖再疊右上、右中兩個「＋」
//   --deep <K>          診斷：對初篩前 K 個圖示都跑遮罩精比（不只介面上的 6 組），看正解能不能被精比找回
//   --job <代碼>         沒有正解檔時指定職業（預設 PLD）；沒給 --truth 就只列候選
// 網路：只放行本機與 v2.xivapi.com 的圖示素材；正式後端、統計和其他外部請求一律擋掉。
// 截圖只在本機處理，不上傳。

import {createServer} from 'node:http';
import {readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync, statSync} from 'node:fs';
import {join, resolve, extname, basename, dirname, sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- 參數 ----------
const argv = process.argv.slice(2);
const opt = {modes: ['base', 'mask'], shift: true};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], next = () => argv[++i];
  if (a === '--shot') opt.shot = next();
  else if (a === '--truth') opt.truth = next();
  else if (a === '--layout') opt.layout = next();
  else if (a === '--out') opt.out = next();
  else if (a === '--chrome') opt.chrome = next();
  else if (a === '--modes') opt.modes = next().split(',').map(s => s.trim()).filter(Boolean);
  else if (a === '--synthetic') opt.synthetic = true;
  else if (a === '--synthetic-plus') opt.synthetic = 'plus';
  else if (a === '--no-shift') opt.shift = false;
  else if (a === '--job') opt.job = next();
  else if (a === '--deep') opt.deep = Number(next()) || 40;
  else if (a === '-h' || a === '--help') { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 20).join('\n')); process.exit(0); }
  else { console.error('不認得的參數：' + a); process.exit(2); }
}
if (!opt.shot && !opt.synthetic) { console.error('需要 --shot <原始PNG>，或用 --synthetic 跑合成冒煙測試'); process.exit(2); }
if (opt.modes.some(m => !['base', 'mask'].includes(m))) { console.error('--modes 只能是 base、mask'); process.exit(2); }
const truth = opt.truth ? JSON.parse(readFileSync(opt.truth, 'utf8')) : {job: opt.job || 'PLD', slots: {}, rings: []};
if (opt.job) truth.job = opt.job;
const layout = opt.layout ? JSON.parse(readFileSync(opt.layout, 'utf8')) : null;
let shotB64 = null, shotName = 'synthetic', shotType = 'image/png';
if (opt.shot) {
  const buf = readFileSync(opt.shot);
  if (buf.length > 20 * 1024 * 1024) { console.error('截圖超過 20 MB，頁面本身也不收'); process.exit(2); }
  shotB64 = buf.toString('base64'); shotName = basename(opt.shot);
  shotType = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'}[extname(opt.shot).toLowerCase()] || 'image/png';
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt.out || join(ROOT, '.ocr-runs', stamp + '-' + shotName.replace(/[^\w.-]+/g, '_')));
mkdirSync(outDir, {recursive: true});

// ---------- 本機靜態伺服器（只讀 repo 內的檔） ----------
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4'};
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store'});
    res.end(readFileSync(file));
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

// ---------- 啟動無頭瀏覽器 ----------
const chromePath = opt.chrome || process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find(existsSync);
if (!chromePath) { console.error('找不到 Chrome／Edge，請用 --chrome 指定'); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), 'rn-ocr-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio',
  '--window-size=1400,1000', 'about:blank'], {stdio: 'ignore'});
// 收尾：關掉無頭 Chrome 和本機伺服器，等 Chrome 真的結束（檔案鎖放掉）再刪暫存設定檔。
// 以前用 setTimeout 刪，程式先結束就沒刪到，%TEMP% 會留下一堆 rn-ocr-*。
const sleep = ms => new Promise(r => setTimeout(r, ms));
let finished = false;
const chromeExited = new Promise(r => chrome.once('exit', r));
const removeProfile = () => { try { rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch {} };
const cleanup = async () => {
  if (finished) return; finished = true;
  try { chrome.kill(); } catch {}
  server.close();
  await Promise.race([chromeExited, sleep(5000)]);
  removeProfile();
};
// 非預期結束時至少砍掉 Chrome，資料夾盡量刪。
process.on('exit', () => { if (!finished) { try { chrome.kill(); } catch {} removeProfile(); } });

let devPort = null;
for (let i = 0; i < 100 && !devPort; i++) {
  await sleep(100);
  try { devPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {}
}
if (!devPort) { console.error('瀏覽器沒有啟動'); await cleanup(); process.exit(1); }
const targets = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json();
const pageTarget = targets.find(t => t.type === 'page');

// ---------- 最小 CDP 用戶端 ----------
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map(), listeners = new Map();
ws.onmessage = ev => {
  const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
  if (m.id && pending.has(m.id)) { const {res, rej} = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  else if (m.method) for (const fn of listeners.get(m.method) || []) fn(m.params);
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, {res, rej}); ws.send(JSON.stringify({id, method, params})); });
const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };

const blocked = new Set();
on('Fetch.requestPaused', ({requestId, request}) => {
  const u = new URL(request.url);
  const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.hostname === 'v2.xivapi.com' || u.protocol === 'data:' || u.protocol === 'blob:';
  if (ok) send('Fetch.continueRequest', {requestId}).catch(() => {});
  else { blocked.add(u.origin); send('Fetch.failRequest', {requestId, errorReason: 'BlockedByClient'}).catch(() => {}); }
});
const consoleErrors = [];
on('Runtime.exceptionThrown', p => consoleErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
await send('Fetch.enable', {patterns: [{urlPattern: '*'}]});
await send('Page.enable');
await send('Runtime.enable');

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true, timeout: 300000});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function open(mode) {
  const loaded = new Promise(r => { const fn = () => r(); on('Page.loadEventFired', fn); });
  const url = `http://127.0.0.1:${port}/bis-check.html?qa=1&job=${encodeURIComponent(truth.job || 'PLD')}${mode === 'mask' ? '&ocrMask=1' : ''}`;
  await send('Page.navigate', {url});
  await Promise.race([loaded, sleep(60000)]);
  for (let i = 0; i < 100; i++) { if (await evaluate("typeof recognizeCells==='function'&&typeof shotState==='object'")) return; await sleep(100); }
  throw new Error('頁面沒有載入辨識程式');
}

// ---------- 頁面內執行的程式（只呼叫頁面既有函式，不改它的邏輯） ----------
async function harness(input) {
  const {b64, truth, layout, mode, doShift, synthetic, deep} = input;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const t0 = performance.now();
  const job = truth.job || 'PLD';
  if (gearJob !== job) switchContext(dutyKey, job, {chooseDuty: false});
  if (gearJob !== job) return {error: '頁面不支援職業 ' + job};
  const byId = new Map(C.map(g => [g.id, g]));
  const ringSet = new Set(truth.rings || []);
  const truthFor = slot => (slot === '左戒' || slot === '右戒') ? [...ringSet] : (truth.slots[slot] != null ? [truth.slots[slot]] : []);

  // 合成冒煙測試：用正解物品的參考圖示拼一張假視窗。只證明腳本與流程能跑，不代表實拍準確。
  let file, synthLayout = null;
  if (synthetic) {
    const pitch = 64, icon = Math.round(pitch * .84);
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 760;
    const p = cv.getContext('2d'); p.fillStyle = '#1b1b1d'; p.fillRect(0, 0, cv.width, cv.height);
    const lx = 220, rx = 640, top = 230;
    const pos = {'武器': [lx, top - pitch * 1.6]};
    gearGroups[0].slice(1).forEach((k, i) => pos[k] = [lx, top + i * pitch]);
    gearGroups[1].forEach((k, i) => pos[k] = [rx, top + i * pitch]);
    const ringsLeft = [...ringSet];
    for (const k of slotOrder) {
      const id = (k === '左戒' || k === '右戒') ? ringsLeft.shift() : truth.slots[k];
      const g = byId.get(id); if (!g) continue;
      const im = new Image(); im.crossOrigin = 'anonymous'; im.src = remoteIconURL(iconIdsFor(g));
      try { await im.decode(); } catch { continue; }
      const [x, y] = pos[k];
      p.drawImage(im, x - icon / 2, y - icon / 2, icon, icon);
      if (synthetic === 'plus') { // 模擬右上與右中兩個「＋」
        p.fillStyle = '#f2e7c6'; p.font = 'bold 16px sans-serif';
        p.fillText('+', x + icon / 2 - 12, y - icon / 2 + 14); p.fillText('+', x + icon / 2 - 12, y + 6);
      }
    }
    const last = gearGroups[1].length - 1;
    synthLayout = [pos['武器'], pos[gearGroups[0][1]], pos[gearGroups[0][gearGroups[0].length - 1]], pos[gearGroups[1][0]], [rx, top + last * pitch]];
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    file = new File([blob], 'synthetic.png', {type: 'image/png'});
  } else {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    file = new File([bytes], 'shot', {type: input.shotType});
  }

  // 攔截定位結果；手動錨點時跳過自動偵測。
  let seenLayout = null;
  const origFinish = finishShotLayout, origPortrait = detectPortrait;
  finishShotLayout = a => { seenLayout = a.map(({x, y}) => ({x, y})); return origFinish(a); };
  const manual = synthLayout || layout?.points;
  let detectionSkipped = false;
  if (manual) {
    detectPortrait = () => {
      detectionSkipped = true;
      const s = shotState.ctx.canvas.width / (synthLayout ? shotState.ctx.canvas.width : input.imgWidth || shotState.ctx.canvas.width);
      return manual.map(([x, y]) => ({x: x * s, y: y * s}));
    };
  }
  let jobDetected = null, jobGate = false;
  try {
    await showScreenshot(file, false);
    jobGate = !document.querySelector('#shotJobGate').hidden;
    if (seenLayout) jobDetected = readShotJob(shotState.ctx, seenLayout);
    if (jobGate) await showScreenshot(file, true);
  } finally { finishShotLayout = origFinish; detectPortrait = origPortrait; }
  const status = document.querySelector('#photoStatus')?.textContent || '';
  if (!seenLayout || !Object.keys(shotState.frames || {}).length) return {error: '沒有定位到裝備格：' + status, status};

  const canvas = shotState.ctx.canvas;
  const artOf = g => shotArtKey(g) || 'item:' + g.id;
  const index = window.RNIconMatch || {};

  // 遮罩版：頁面辨識完會自己從打開的那格開始逐格精比；這裡等每格比完，沒開始的補跑。
  // firstMs：從載入截圖到「打開的那格」比完的時間，是使用者實際要等的。
  let firstMs = null;
  if (mode === 'mask') {
    const open = shotState.frames[shotState.active];
    for (let i = 0; open && i < 1200 && !open.refined; i++) await wait(50);
    if (open?.refined) firstMs = Math.round(performance.now() - t0);
    for (const f of Object.values(shotState.frames)) {
      for (let i = 0; i < 1200 && f.refining; i++) await wait(50);
      if (!f.refined && !f.refining) await refineShotPreview(f);
      for (let i = 0; i < 1200 && f.refining; i++) await wait(50);
    }
  }

  const rows = [];
  for (const slot of slotOrder) {
    const f = shotState.frames[slot];
    const ids = truthFor(slot), items = ids.map(id => byId.get(id)).filter(Boolean);
    const truthArts = new Set(items.map(artOf));
    const row = {slot, truth: ids, truthNames: items.map(g => g.n), truthIl: items.map(g => g.il)};
    if (!f) { row.note = '沒有這格'; rows.push(row); continue; }
    row.center = {x: +f.x.toFixed(1), y: +f.y.toFixed(1), pitch: +f.pitch.toFixed(2)};
    row.clipped = !!f.clipped;
    row.iconIds = items.map(g => iconIdsFor(g) ?? null);
    row.inIndex = items.map(g => !!index[iconIdsFor(g)]);
    row.eligible = items.map(g => shotEligibleTemplate(g, gearJob, slot));
    row.sharedArt = items.map(g => C.filter(x => x.slot === g.slot && artOf(x) === artOf(g)).length);
    // 初篩：所有同部位、可裝備的圖示依距離排序（不含裝等過濾），以「不同圖示」計名次。
    const order = shotIconOrder(f), arts = [];
    for (const o of order) { const a = artOf(o.item); if (!arts.includes(a)) arts.push(a); }
    const pr = arts.findIndex(a => truthArts.has(a));
    row.poolRank = pr < 0 ? null : pr + 1;
    row.poolSize = arts.length;
    row.truthD = order.find(o => truthArts.has(artOf(o.item)))?.d ?? null;
    row.firstD = order[0]?.d ?? null;
    // 候選清單（介面顯示的，最多 6 組，含裝等排除）。
    const picks = rankShotPicks(f), groups = shotCandidateGroups(picks);
    const lr = groups.findIndex(gr => gr.some(x => truthArts.has(artOf(x.item))));
    row.listRank = lr < 0 ? null : lr + 1;
    row.listTop = groups.slice(0, 3).map(gr => ({names: gr.map(x => x.item.n + ' i' + x.item.il), score: gr[0].score == null ? null : +gr[0].score.toFixed(1)}));
    row.levelWindow = shotLevelWindow(f);
    row.truthLevelOK = items.map(g => shotLevelOK(g, row.levelWindow));
    // 遮罩精比
    if (mode === 'mask') {
      const refined = f.refined;
      row.refineRan = !!(refined && refined.size);
      const raw = shotCandidateGroups(picks).slice(0, 6).map(gr => gr[0]);
      // 介面原本會顯示的候選裡，缺參考圖的數量（>0 就退回舊排序）
      row.refineMissing = refined ? raw.filter(c => !Number.isFinite(refined.get(shotArtKey(c.item)))).length : null;
      const ordered = shotCandidateGroups(f.refinedPicks || shotRefineOrdering(picks, refined));
      row.refineClose = !!f.refineClose;
      const rr = ordered.findIndex(gr => gr.some(x => truthArts.has(artOf(x.item))));
      row.refinedRank = rr < 0 ? null : rr + 1;
      row.refinedTop = ordered.slice(0, 3).map(gr => ({names: gr.map(x => x.item.n + ' i' + x.item.il), ncc: refined?.get(shotArtKey(gr[0].item)) ?? null}));
      row.truthNcc = refined ? [Math.max(...items.map(g => refined.get(shotArtKey(g))).filter(Number.isFinite))].find(Number.isFinite) ?? null : null; // 兩枚戒指取較像的那枚
    }
    // 診斷：初篩前 K 個圖示全跑精比（取樣方式同 refineShotPreview）。
    if (deep && !f.clipped) {
      const source = canvas, n = RN_SHOT_REFINE_SIZE, samples = [], j = Math.max(1, f.pitch * .045);
      for (const [dx, dy] of [[0, 0], [-j, 0], [j, 0], [0, -j], [0, j]]) for (const scale of [.72, .78, .84]) {
        const size = f.pitch * scale, x = f.x + dx - size / 2, y = f.y + dy - size / 2;
        if (x < 0 || y < 0 || x + size > source.width || y + size > source.height) continue;
        samples.push(shotPrecisePixels(source, x, y, size, n));
      }
      const heads = []; const seen = new Set();
      for (const o of order) { const a = artOf(o.item); if (seen.has(a) || !iconIdsFor(o.item)) continue; seen.add(a); heads.push(o); if (heads.length >= deep) break; }
      // 確保正解也在比對名單內
      for (const g of items) if (!seen.has(artOf(g)) && iconIdsFor(g)) { seen.add(artOf(g)); heads.push({item: g, d: null}); }
      const refs = [];
      for (let i = 0; i < heads.length; i += 6) refs.push(...await Promise.all(heads.slice(i, i + 6).map(h => shotRefineArt(iconIdsFor(h.item)))));
      const scored = heads.map((h, i) => {
        const vals = refs[i] ? samples.map(sm => shotMaskedCorrelation(sm, refs[i], n)).filter(Number.isFinite) : [];
        return {item: h.item, d: h.d, ncc: vals.length ? Math.max(...vals) : null};
      });
      const ok = scored.filter(x => x.ncc != null).sort((a, b) => b.ncc - a.ncc);
      const dr = ok.findIndex(x => truthArts.has(artOf(x.item)));
      row.deep = {k: heads.length, missingRefs: scored.filter(x => x.ncc == null).length, rank: dr < 0 ? null : dr + 1,
        truthNcc: ok[dr]?.ncc ?? null, top: ok.slice(0, 3).map(x => ({name: x.item.n + ' i' + x.item.il, ncc: +x.ncc.toFixed(3)}))};
    }
    // 自動確認
    row.gate = shotAutoCheck(f).kind;
    row.autoId = f.id || draftPhotoGear(slot)?.id || null;
    row.wrongAuto = !!(row.autoId && !ids.includes(row.autoId));
    rows.push(row);
  }

  // 位移測試：整組格子平移 -4～+4 px，看正解距離與首名距離的中位數。
  let shift = null;
  if (doShift) {
    const med = xs => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
    const grid = [];
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const truthDs = [], firstDs = [];
      for (const slot of slotOrder) {
        const f = shotState.frames[slot]; if (!f || f.clipped) continue;
        const c = {x: f.x + dx, y: f.y + dy, pitch: f.pitch};
        if (!shotCellVisible(canvas, c)) continue;
        const r = sampledOptions(slot, c.x, c.y, f.pitch);
        const ids = truthFor(slot);
        firstDs.push(r.score);
        const td = (r.pool || []).filter(x => ids.includes(x.item.id)).map(x => x.d);
        if (td.length) truthDs.push(Math.min(...td));
      }
      grid.push({dx, dy, truthMedian: med(truthDs), firstMedian: med(firstDs)});
    }
    const best = k => grid.filter(g => g[k] != null).sort((a, b) => a[k] - b[k])[0] || null;
    shift = {grid, bestTruth: best('truthMedian'), bestFirst: best('firstMedian'), atZero: grid.find(g => !g.dx && !g.dy)};
  }

  // 裁切檢查圖：每格放大，紅框 = 初篩取樣區（中間尺度），藍框 = 精比取樣區，灰斜線 = 精比遮罩排除區。
  const tile = 132, cols = gearGroups.length, rowsN = Math.max(...gearGroups.map(g => g.length));
  const sheet = document.createElement('canvas'); sheet.width = cols * (tile + 20) + 20; sheet.height = rowsN * (tile + 34) + 20;
  const sp = sheet.getContext('2d'); sp.fillStyle = '#111'; sp.fillRect(0, 0, sheet.width, sheet.height); sp.imageSmoothingEnabled = false;
  gearGroups.forEach((group, ci) => group.forEach((slot, ri) => {
    const f = shotState.frames[slot]; if (!f) return;
    const span = f.pitch * 1.2, sx = f.x - span / 2, sy = f.y - span / 2, k = tile / span;
    const ox = 20 + ci * (tile + 20), oy = 20 + ri * (tile + 34);
    sp.drawImage(canvas, sx, sy, span, span, ox, oy, tile, tile);
    const box = (cx, cy, size, color) => { sp.strokeStyle = color; sp.lineWidth = 1; sp.strokeRect(ox + (cx - size / 2 - sx) * k, oy + (cy - size / 2 - sy) * k, size * k, size * k); };
    const s1 = f.pitch * .89; box(f.x, f.y, s1 * .74, '#ff5a5a');
    const s2 = f.pitch * .78; box(f.x, f.y, s2, '#4aa3ff');
    sp.fillStyle = 'rgba(200,200,200,.35)';
    const rx0 = ox + (f.x - s2 / 2 - sx) * k, ry0 = oy + (f.y - s2 / 2 - sy) * k, rs = s2 * k;
    sp.fillRect(rx0 + rs * .78, ry0, rs * .22, rs * .61);
    sp.fillRect(rx0, ry0 + rs * .78, rs * .22, rs * .22);
    sp.strokeStyle = '#ffe14a'; sp.beginPath(); sp.moveTo(ox + tile / 2 - 5, oy + tile / 2); sp.lineTo(ox + tile / 2 + 5, oy + tile / 2); sp.moveTo(ox + tile / 2, oy + tile / 2 - 5); sp.lineTo(ox + tile / 2, oy + tile / 2 + 5); sp.stroke();
    sp.fillStyle = '#ddd'; sp.font = '13px sans-serif'; sp.fillText(slot + (f.clipped ? '（超出畫面）' : ''), ox, oy + tile + 16);
  }));
  // 全圖標記
  const over = document.createElement('canvas'); over.width = canvas.width; over.height = canvas.height;
  const op = over.getContext('2d'); op.drawImage(canvas, 0, 0); op.lineWidth = 2;
  for (const f of Object.values(shotState.frames)) { op.strokeStyle = f.clipped ? '#ff5a5a' : '#4aff8a'; op.strokeRect(f.x - f.pitch / 2, f.y - f.pitch / 2, f.pitch, f.pitch); }

  // 同圖示版本推算：用截圖平均裝等，在各格精比首名的同圖示版本之間挑。只是標示，不會自動確認。
  let versions = null;
  if (mode === 'mask' && typeof shotVersionPlan === 'function') {
    const vp = shotVersionPlan();
    versions = slotOrder.map(slot => {
      const f = shotState.frames[slot], group = f ? shotTopArtGroup(f) : null, e = vp.get(slot), truthIds = truthFor(slot);
      return {slot, group: (group || []).map(c => c.item.n + ' i' + c.item.il), state: e?.state || (vp.size ? 'fixed' : 'none'),
        pick: e?.item ? e.item.n + ' i' + e.item.il : null, ok: e?.item && truthIds.length ? truthIds.includes(e.item.id) : null};
    });
  }

  return {
    mode, status, rows, shift, versions,
    canvas: {w: canvas.width, h: canvas.height, cropped: !!shotState.cropped, reviewOnly: !!shotState.reviewOnly, fingerprints: !!shotState.fingerprints},
    layout: seenLayout, detectionSkipped, jobDetected, jobGate, level: shotState.level ?? null,
    ms: Math.round(performance.now() - t0), firstMs,
    sheet: sheet.toDataURL('image/png'), overlay: over.toDataURL('image/png')
  };
}

// ---------- 執行 ----------
let imgWidth = null;
if (shotB64) { const b = Buffer.from(shotB64, 'base64'); if (b.toString('ascii', 1, 4) === 'PNG') imgWidth = b.readUInt32BE(16); }
const results = {};
try {
  for (const mode of opt.modes) {
    await open(mode);
    const input = {b64: shotB64, truth, layout, mode, doShift: opt.shift && mode === opt.modes[0], synthetic: opt.synthetic || false, imgWidth, shotType, deep: mode === opt.modes[0] ? (opt.deep || 0) : 0};
    const r = await evaluate(`(${harness})(${JSON.stringify(input)})`);
    if (r.error) { console.error(`[${mode}] ${r.error}`); results[mode] = r; continue; }
    for (const [k, name] of [['sheet', 'crops'], ['overlay', 'overlay']]) {
      writeFileSync(join(outDir, `${mode}-${name}.png`), Buffer.from(r[k].split(',')[1], 'base64')); delete r[k];
    }
    results[mode] = r;
  }
} catch (e) {
  console.error('執行失敗：' + e.message); await cleanup(); process.exit(1);
}

// ---------- 報告 ----------
const fmt = v => v == null ? '—' : v;
const lines = [];
lines.push(`# BiS 辨識逐格驗證`, '', `- 截圖：${shotName}${opt.synthetic ? '（合成冒煙測試，只證明流程能跑，不算辨識準度）' : ''}`,
  `- 正解：${opt.truth ? basename(opt.truth) : '無（只列候選）'}（職業 ${truth.job}）`, `- 時間：${new Date().toISOString()}`,
  `- 擋下的外部請求來源：${blocked.size ? [...blocked].join('、') : '無'}`, '');
const summary = {};
for (const [mode, r] of Object.entries(results)) {
  lines.push(`## ${mode === 'base' ? '現行排序（base）' : '遮罩精比（mask，?ocrMask=1）'}`, '');
  if (r.error) { lines.push(`失敗：${r.error}`, ''); continue; }
  const rows = r.rows.filter(x => x.truth.length && !x.note);
  const s = {
    cells: rows.length,
    inIndex: rows.filter(x => x.inIndex?.some(Boolean)).length,
    clipped: rows.filter(x => x.clipped).length,
    poolTop1: rows.filter(x => x.poolRank === 1).length,
    poolTop5: rows.filter(x => x.poolRank && x.poolRank <= 5).length,
    listed: rows.filter(x => x.listRank).length,
    listTop1: rows.filter(x => x.listRank === 1).length,
    refinedTop1: mode === 'mask' ? rows.filter(x => x.refinedRank === 1).length : null,
    refineMissing: mode === 'mask' ? rows.filter(x => x.refineMissing > 0).length : null,
    autoConfirmed: rows.filter(x => x.autoId).length,
    wrongAuto: rows.filter(x => x.wrongAuto).length,
    ms: r.ms, firstMs: r.firstMs ?? null,
    versionPicked: r.versions ? r.versions.filter(v => v.state === 'pick').length : null,
    versionRight: r.versions ? r.versions.filter(v => v.ok === true).length : null,
    versionWrong: r.versions ? r.versions.filter(v => v.ok === false).length : null
  };
  summary[mode] = s;
  lines.push(`- 畫布 ${r.canvas.w}×${r.canvas.h}${r.canvas.cropped ? '（已裁成裝備視窗）' : ''}；比對方式：${r.canvas.fingerprints ? '指紋索引（8×8）' : '本機圖集'}；${r.canvas.reviewOnly ? '低清，只供核對' : ''}`,
    `- 定位：${r.detectionSkipped ? '手動錨點' : '自動偵測'}；截圖職業判讀：${fmt(r.jobDetected)}${r.jobGate ? '（出現職業確認，已按「確認」繼續）' : ''}；讀到裝等：${fmt(r.level)}`,
    `- 正解圖示入庫 ${s.inIndex}/${s.cells}；超出畫面 ${s.clipped}`,
    `- 初篩首名正確 ${s.poolTop1}/${s.cells}，前 5 名覆蓋 ${s.poolTop5}/${s.cells}`,
    `- 候選清單內 ${s.listed}/${s.cells}，清單首名正確 ${s.listTop1}/${s.cells}`,
    ...(mode === 'mask' ? [`- 精比後首名正確 ${s.refinedTop1}/${s.cells}；缺參考圖而保留原排序的格 ${s.refineMissing}`] : []),
    ...(r.versions ? [`- 同圖示版本依裝等推算：推薦 ${s.versionPicked}/${r.versions.length} 格` + (s.cells ? `，對 ${s.versionRight}、錯 ${s.versionWrong}` : '')] : []),
    `- 自動確認 ${s.autoConfirmed} 格，其中**錯誤 ${s.wrongAuto}**`, `- 耗時 ${s.ms} ms` + (s.firstMs != null ? `（打開的那格 ${s.firstMs} ms）` : ''), '');
  const head = ['部位', '正解', '中心 (x,y) / 間距', '入庫', '初篩名次', '正解距離／首名距離', '清單名次', ...(mode === 'mask' ? ['精比名次', '精比 NCC', '缺參考圖'] : []), '關卡', '清單前三'];
  lines.push('| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|');
  for (const x of r.rows) {
    if (x.note) { lines.push(`| ${x.slot} | ${x.note} |`); continue; }
    const top = (mode === 'mask' ? x.refinedTop : x.listTop) || [];
    lines.push('| ' + [
      x.slot, x.truthNames.join('／') + (x.sharedArt?.some(n => n > 1) ? `（共用圖示 ${Math.max(...x.sharedArt)} 件）` : ''),
      x.clipped ? '超出畫面' : `${x.center.x}, ${x.center.y} / ${x.center.pitch}`,
      x.inIndex.map(v => v ? '有' : '無').join('/'),
      x.poolRank ? `${x.poolRank}/${x.poolSize}` : `未進／${x.poolSize}`,
      `${x.truthD == null ? '—' : x.truthD.toFixed(1)} / ${x.firstD == null ? '—' : x.firstD.toFixed(1)}`,
      fmt(x.listRank),
      ...(mode === 'mask' ? [fmt(x.refinedRank), x.truthNcc == null ? '—' : x.truthNcc.toFixed(3), x.refineRan ? fmt(x.refineMissing) : '未跑'] : []),
      x.gate + (x.wrongAuto ? ' **誤確認**' : x.autoId ? ' 已確認' : ''),
      top.map(t => t.names[0] + (t.names.length > 1 ? ` 等 ${t.names.length} 件` : '')).join('；')
    ].join(' | ') + ' |');
  }
  lines.push('');
  if (r.versions) {
    lines.push('同圖示版本推算（精比首名的同圖示群組，依截圖平均裝等）', '', '| 部位 | 首名群組 | 狀態 | 推薦 | 對不對 |', '|---|---|---|---|---|');
    const label = {pick: '推薦', ambiguous: '裝等無法判斷', none: '不推薦（沒有成立的組合或未完成）', fixed: '已確認'};
    for (const v of r.versions) lines.push(`| ${v.slot} | ${v.group.join('；') || '—'} | ${label[v.state] || v.state} | ${v.pick || '—'} | ${v.ok == null ? '—' : v.ok ? '對' : '**錯**'} |`);
    lines.push('');
  }
  if (r.rows.some(x => x.deep)) {
    lines.push(`診斷：初篩前 ${opt.deep} 個圖示全跑遮罩精比`, '', '| 部位 | 比對數 | 缺參考圖 | 正解精比名次 | 正解 NCC | 精比前三 |', '|---|---|---|---|---|---|');
    for (const x of r.rows) if (x.deep) lines.push(`| ${x.slot} | ${x.deep.k} | ${x.deep.missingRefs} | ${fmt(x.deep.rank)} | ${x.deep.truthNcc == null ? '—' : x.deep.truthNcc.toFixed(3)} | ${x.deep.top.map(t => t.name + ' ' + t.ncc).join('；')} |`);
    lines.push('');
  }
  if (r.shift) {
    const b = r.shift.bestTruth, z = r.shift.atZero;
    if (b) lines.push(`位移測試（整組平移 ±4 px，數字越小越像）：原位正解距離中位數 ${fmt(z?.truthMedian?.toFixed(2))}；最佳位移 (${b?.dx}, ${b?.dy}) 為 ${fmt(b?.truthMedian?.toFixed(2))}。` +
      (b && (b.dx || b.dy) ? ' **最佳不在 (0,0)，格子可能偏了。**' : ' 最佳在原位。'),
      '');
    lines.push(`位移測試：首名距離中位數（不需正解）最佳位移 (${r.shift.bestFirst?.dx}, ${r.shift.bestFirst?.dy})。`, '');
  }
  lines.push(`裁切檢查圖：${mode}-crops.png（紅框＝初篩取樣、藍框＝精比取樣、灰色＝精比排除區）；全圖標記：${mode}-overlay.png`, '');
}
if (consoleErrors.length) lines.push('## 頁面錯誤', '', ...consoleErrors.slice(0, 10).map(e => '- ' + String(e).split('\n')[0]), '');
writeFileSync(join(outDir, 'report.md'), lines.join('\n'));
writeFileSync(join(outDir, 'report.json'), JSON.stringify({shot: shotName, truth: opt.truth || null, synthetic: !!opt.synthetic, blocked: [...blocked], summary, results}, null, 1));
for (const [mode, s] of Object.entries(summary))
  console.log(`[${mode}] 入庫 ${s.inIndex}/${s.cells}｜初篩首名 ${s.poolTop1}｜前5 ${s.poolTop5}｜清單內 ${s.listed}｜清單首名 ${s.listTop1}` +
    (s.refinedTop1 != null ? `｜精比首名 ${s.refinedTop1}｜缺參考圖格 ${s.refineMissing}` : '') + (s.versionPicked != null ? `｜版本推薦 ${s.versionPicked} 格（對 ${s.versionRight}／錯 ${s.versionWrong}）` : '') + `｜誤確認 ${s.wrongAuto}｜${s.ms} ms` + (s.firstMs != null ? `（首格 ${s.firstMs} ms）` : ''));
console.log('報告：' + join(outDir, 'report.md'));
await cleanup();
process.exit(0);
