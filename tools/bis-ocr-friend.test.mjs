#!/usr/bin/env node
// 朋友在正式站回報的兩張截圖（2026-12-21，共用筆記 ocr-friend-report-20261221/，本機檔案不進版控）：
//  1. 只截裝備欄附近（365×483）：格子要對準，不能用「直式裝備欄」的固定比例套歪；
//  2. 完整角色視窗（757×627）：褲子右側疊了深色雙「＋」，信條禦敵馬褲要排在候選第一（遮罩精比）；
//  3. 用注音等輸入法在截圖面板搜尋「信條」（和簡體「信条」）要找得到。
// 走使用者的路：配裝比較 → 換來源 → 上傳裝備截圖。只放行本機與 v2.xivapi.com 的圖示。
// 用法：node tools/bis-ocr-friend.test.mjs [--dir <放兩張圖的資料夾>]（預設找 .ocr-runs/friend-20261221，往上找主目錄）
//       --probe：只印每種定位方法的結果，不判斷對錯。
import {createServer} from 'node:http';
import {readFileSync, existsSync, statSync, mkdtempSync, rmSync} from 'node:fs';
import {join, resolve, extname, dirname, sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), probe = argv.includes('--probe');
let dir = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : null;
if (!dir) { let d = ROOT; for (let i = 0; i < 5 && !dir; i++) { const x = join(d, '.ocr-runs', 'friend-20261221'); if (existsSync(x)) dir = x; d = dirname(d); } }
const CROP = dir && join(dir, '1-cropped-grid-misaligned.png'), FULL = dir && join(dir, '2-full-window-legs-wrong.webp');
if (!dir || !existsSync(CROP) || !existsSync(FULL)) { console.log('bis-ocr-friend: SKIP（沒有朋友的兩張截圖；放到 .ocr-runs/friend-20261221/ 或用 --dir）'); process.exit(0); }
const job = 'PLD';
// bis-compare.html 的資料區塊在組裝時才放進去；這裡照 assemble.py 的做法，從 bis-check.html 抄同一份。
const BIS_DATA = ['catalog', 'meldData', 'stones', 'rnRecipeResults', 'teaPresets', 'dutyConfig', 'extraDutyPresets', 'rnFoods', 'rnIconIds', 'rnMarketAlternatives'];
const checkSrc = readFileSync(join(ROOT, 'bis-check.html'), 'utf8');
const blocks = BIS_DATA.map(id => {
  const m = new RegExp('<script (?:type="application/json" id="' + id + '"|id="' + id + '" type="application/json")>[\\s\\S]*?</script>').exec(checkSrc);
  if (!m) throw new Error('bis-check.html 找不到 #' + id);
  return JSON.parse(m[0].replace(/^<script[^>]*>|<\/script>$/g, ''));
});
// 和 assemble.py 一樣打包成共用資料檔（拿掉 ja、職業清單改成共用表編號），由頁面的 bis-data-load.js 讀取還原。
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
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp'};
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.parity.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.parity.json'));
    res.writeHead(200, {'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store'});
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!chromePath) { console.error('找不到 Chrome／Edge（可設 CHROME_PATH）'); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), 'rn-ocr-friend-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1400,1000', 'about:blank'], {stdio: 'ignore', windowsHide: true});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chromeExited = new Promise(r => chrome.once('exit', r));
let finished = false;
const cleanup = async () => {
  if (finished) return; finished = true;
  try { chrome.kill(); } catch {}
  server.close();
  await Promise.race([chromeExited, sleep(5000)]);
  try { rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch {}
};
process.on('exit', () => { if (!finished) { try { chrome.kill(); } catch {} } });

let devPort = null;
for (let i = 0; i < 100 && !devPort; i++) { await sleep(100); try { devPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {} }
if (!devPort) { console.error('瀏覽器沒有啟動'); await cleanup(); process.exit(1); }
const target = (await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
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
on('Fetch.requestPaused', ({requestId, request}) => {
  const u = new URL(request.url);
  const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.hostname === 'v2.xivapi.com' || u.protocol === 'data:' || u.protocol === 'blob:';
  send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? {requestId} : {requestId, errorReason: 'BlockedByClient'}).catch(() => {});
});
const pageErrors = [];
on('Runtime.exceptionThrown', p => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
await send('Fetch.enable', {patterns: [{urlPattern: '*'}]});
await send('Page.enable');
await send('Runtime.enable');
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true, timeout: 300000});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function go(url, ready) {
  const loaded = new Promise(r => on('Page.loadEventFired', r));
  await send('Page.navigate', {url});
  await Promise.race([loaded, sleep(60000)]);
  for (let i = 0; i < 200; i++) { if (await evaluate(ready)) return; await sleep(100); }
  throw new Error('頁面沒有載入：' + url + ' ' + JSON.stringify(await evaluate("({photo:typeof BisComparePhoto,menu:!!document.querySelector('[data-menu=L]'),title:document.title,body:document.body.innerText.slice(0,200)})")));
}


async function upload(path) {
  await go(`http://127.0.0.1:${port}/bis-compare.html`, "!!window.BisComparePhoto");
  await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.biscmp.')).forEach(k=>localStorage.removeItem(k));localStorage.setItem('rn.biscmp.last',JSON.stringify({d:'cruiser',j:'${job}'}))`);
  await go(`http://127.0.0.1:${port}/bis-compare.html`, "!!window.BisComparePhoto&&!!document.querySelector('[data-src=photo][data-sd=L]')");
  const b64 = readFileSync(path).toString('base64'), type = extname(path) === '.webp' ? 'image/webp' : 'image/png';
  return evaluate(`(async()=>{
    // Fresh visitor: the empty left side leads with 「匯入目前身上裝備：截圖」.
    document.querySelector('[data-src=photo][data-sd=L]').click();
    const input=document.querySelector('#bcpFile');
    const file=new File([Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0))],'shot',{type:'${type}'});
    const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    let s;for(let i=0;i<1200;i++){s=BisComparePhoto.state();if(!s.busy&&(s.gate||Object.keys(s.eng?.shotState.frames||{}).length||s.msg))break;await wait(50)}
    if(s.gate){document.querySelector('[data-ph=trustJob]')?.click();for(let i=0;i<1200;i++){s=BisComparePhoto.state();if(!s.busy&&Object.keys(s.eng?.shotState.frames||{}).length)break;await wait(50)}}
    const S=s.eng?.shotState,E=s.eng;
    const out={msg:s.msg,note:document.querySelector('#bcpStatus,.bcp-status,[role=status]')?.textContent||'',cropped:!!S?.cropped,size:S?.ctx?[S.ctx.canvas.width,S.ctx.canvas.height]:null,frames:{},warn:document.querySelector('.bcp-warn')?.textContent||''};
    // Where the page cropped the screenshot (cells are in the cropped canvas): map them back to the original.
    {const c=S.original.getContext('2d',{willReadFrequently:true}),prior=S.ctx;S.ctx=c;try{const fl=E.shotFindLayout(c);out.off=S.cropped&&fl.full?[fl.full.x,fl.full.y]:[0,0]}finally{S.ctx=prior}}
    if(${probe}){
      const raw=S.original,c=raw.getContext('2d',{willReadFrequently:true});const prior=S.ctx;S.ctx=c;
      const pt=a=>a&&a.map(p=>[Math.round(p.x),Math.round(p.y)]);
      try{out.probe={portrait:pt(E.detectPortrait()),window:pt(E.findGearWindow(c)?.a),relaxed:pt(E.findGearWindow(c,null,true)?.a),small:pt(E.findSmallWindow(c)?.a)}}finally{S.ctx=prior}
    }
    // Every slot's refined pass (the open one first, the others in the background).
    for(let i=0;i<600;i++){if(Object.values(S.frames).every(f=>!E.shotRefinePending(f)))break;await wait(100)}
    // What the user sees: tap the legs frame, read the first candidate card.
    document.querySelector('[data-ph-slot="腿"]')?.click();await wait(100);
    out.legsCard=document.querySelector('.bcp-slot .bcp-list > :first-child b')?.textContent||'';
    for(const [k,f] of Object.entries(S.frames||{})){
      const top=E.shotCandidateGroups(f.refinedPicks||E.rankShotPicks(f))[0]||[];
      out.frames[k]={x:Math.round(f.x+out.off[0]),y:Math.round(f.y+out.off[1]),pitch:+f.pitch.toFixed(1),refined:!!f.refinedPicks,top:top.map(c=>c.item.n),coarse:(E.shotCandidateGroups(E.rankShotPicks(f))[0]||[]).map(c=>c.item.n)};
    }
    return out;
  })()`);
}
// 3: the panel's search box with a Chinese input method. Chrome sends the last input event of a word while still
// composing (isComposing) and then compositionend; the page must read the word at compositionend.
// mode 'events': the event order an IME gives; 'cdp': Chrome's own IME path (Input.imeSetComposition / insertText).
const VIS = "(sel=>[...document.querySelectorAll(sel)].find(e=>e.getClientRects().length))";
async function imeType(sel, word, mode) {
  await evaluate(`(()=>{const q=${VIS}(${JSON.stringify(sel)});q.value='';q.dispatchEvent(new Event('input',{bubbles:true}));${VIS}(${JSON.stringify(sel)}).focus();})()`);
  if (mode === 'cdp') {
    let part = '';
    for (const ch of word) { part += ch; await send('Input.imeSetComposition', {text: part, selectionStart: part.length, selectionEnd: part.length}); }
    await send('Input.insertText', {text: word});
  } else {
    await evaluate(`(()=>{const q=${VIS}(${JSON.stringify(sel)}),w=${JSON.stringify(word)};
      q.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      for(let i=1;i<=w.length;i++){q.value=w.slice(0,i);q.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,inputType:'insertCompositionText',data:w.slice(0,i)}))}
      q.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:w}));})()`);
  }
  await sleep(150);
}
async function imeSearch(word, mode) {
  // Open the legs slot (a tap on its frame in the screenshot), then its search.
  await evaluate(`document.querySelector('[data-ph-slot="腿"]').click()`);await sleep(100);
  await evaluate(`document.querySelector('.bcp-find').open=true`);
  await imeType('#bcpQ', word, mode);
  return evaluate(`({value:document.querySelector('#bcpQ')?.value,found:document.querySelector('#bcpFound')?.innerText||'',focus:document.activeElement?.id})`);
}
// The comparator's own gear list (手動選裝 → 全部 → 搜尋) has the same box: 北極 (two characters) through an IME.
async function pickerSearch(word, mode) {
  // Start empty each time (this headless profile only): the last run left a hand-picked left side.
  await go(`http://127.0.0.1:${port}/bis-compare.html`, "!!window.BisComparePhoto");
  await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith('rn.biscmp.')&&k!=='rn.biscmp.last').forEach(k=>localStorage.removeItem(k))`);
  await go(`http://127.0.0.1:${port}/bis-compare.html`, "!!document.querySelector('[data-src=manual][data-sd=L]')");
  await evaluate(`(async()=>{document.querySelector('[data-src=manual][data-sd=L]').click();await new Promise(r=>setTimeout(r,300));${VIS}('[data-pview=all]')?.click();await new Promise(r=>setTimeout(r,300))})()`);
  await imeType('.pickq', word, mode);
  return evaluate(`({value:${VIS}('.pickq')?.value,names:[...document.querySelectorAll('.picker [data-gear] b')].filter(e=>e.getClientRects().length).map(e=>e.textContent),focus:document.activeElement?.classList.contains('pickq')})`);
}
try {
  const crop = await upload(CROP), full = await upload(FULL);
  const ime = {events: await imeSearch('信條', 'events'), simplified: await imeSearch('信条', 'events'), cdp: await imeSearch('信條', 'cdp')};
  const picker = {events: await pickerSearch('北極', 'events'), cdp: await pickerSearch('北極', 'cdp')};
  // An older sample (crop-720, a tight portrait crop) must keep the portrait layout it had before the 12/21 change.
  let old = null;
  for (let d = ROOT, i = 0; i < 5 && !old; i++, d = dirname(d)) { const x = join(d, '.ocr-runs', 'samples', 'crop-720.png'); if (existsSync(x)) old = await upload(x); }
  if (probe) { console.log(JSON.stringify({crop, full, ime, picker, old}, null, 1)); }
  else {
    // 2: full window, legs.
    assert.ok(full.frames['腿'], 'full window: slots found');
    assert.match(full.frames['腿'].top.join('、'), /信條禦敵馬褲/, 'full window legs: 信條禦敵馬褲 first, not ' + full.frames['腿'].top.join('、'));
    assert.ok(full.frames['腿'].refined, 'legs: the masked pass ran');
    assert.match(full.legsCard, /信條禦敵馬褲/, 'full window legs, first card on screen: ' + full.legsCard);
    // 1: cropped to the gear columns: the cells sit on the icons (centres from the screenshot, ±8 px).
    const want = {武器: [47, 73], 頭: [47, 131], 腳: [47, 321], 盾牌: [310, 131], 右戒: [310, 368]};
    for (const [k, [x, y]] of Object.entries(want)) {
      const f = crop.frames[k];
      assert.ok(f, 'crop: ' + k + ' found (' + (crop.msg || crop.warn) + ')');
      // Cells are in the cropped canvas when the page crops: map back through the crop when it did.
      assert.ok(Math.abs(f.x - x) <= 8 && Math.abs(f.y - y) <= 8, 'crop ' + k + ' at ' + f.x + ',' + f.y + ', want ' + x + ',' + y);
    }
    assert.match(crop.frames['腿'].top.join('、'), /信條禦敵馬褲/, 'crop legs: 信條禦敵馬褲 first');
    // 3: 信條 typed through an IME (and its simplified form) lists the 信條 pieces of the open slot.
    for (const [k, r] of Object.entries(ime)) {
      assert.match(r.found, /信條/, 'search ' + k + ' (' + r.value + '): ' + r.found.slice(0, 80));
      assert.doesNotMatch(r.found, /沒有符合/, 'search ' + k);
      assert.equal(r.focus, 'bcpQ', 'search ' + k + ': the box keeps focus');
    }
    for (const [k, r] of Object.entries(picker)) {
      assert.ok(r.names.length && r.names.every(n => n.includes('北極')), 'picker ' + k + ' (' + r.value + '): ' + r.names.slice(0, 5).join('、'));
      assert.ok(r.focus, 'picker ' + k + ': the box keeps focus');
    }
    if (old) for (const [k, [x, y]] of Object.entries({武器: [39, 28], 頭: [39, 90], 腳: [39, 278], 右戒: [300, 325]}))
      assert.ok(Math.abs(old.frames[k].x - x) <= 4 && Math.abs(old.frames[k].y - y) <= 4, 'crop-720 ' + k + ' at ' + old.frames[k].x + ',' + old.frames[k].y + ', want ' + x + ',' + y);
    else console.log('  （沒有 .ocr-runs/samples/crop-720.png：略過舊樣本的定位檢查）');
    assert.deepEqual(pageErrors, [], 'no page errors');
    console.log('bis-ocr-friend: ok (cropped 365×483 lands on the icons; full window legs = 信條禦敵馬褲; 信條／信条 through an IME find the 信條 pieces; 北極 in the gear list; crop-720 keeps its layout)');
  }
} catch (e) { console.error("bis-ocr-friend: FAIL", e?.stack || e, pageErrors.map(x => String(x).split("\n")[0])); process.exitCode = 1; }
finally { await cleanup(); }
