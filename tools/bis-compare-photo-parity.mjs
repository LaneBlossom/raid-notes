#!/usr/bin/env node
// 截圖辨識對拍：同一張截圖分別丟進現行版（bis-check.html）和 v2 比較器（bis-compare.html 的「上傳裝備截圖」），
// 逐格比對兩邊的結果，必須完全相同：定位到的格子中心、讀到的職業與平均裝等、每格的候選清單（順序與分數）、
// 初篩前 40 個圖示、自動確認的關卡與自動勾選的裝備。
//
// 用法：node tools/bis-compare-photo-parity.mjs [--shot <截圖> ...] [--truth <正解.json>] [--job PLD] [--out <報告.json>]
// 沒給 --shot 就跑 .ocr-runs/samples 裡的每一張（本機截圖，不進版控；worktree 會往上找主目錄的）。
// 發版前至少跑：crop-720.png（舊裝混搭，平均 i720）、crop-760.png、full-760.webp。
// --truth：對照正解檔，印出 v1、v2 各自的「清單首名正確 n／12」。例：crop-720.png 對 tools/ocr-truth/pld-knight-20261217.json。
// 截圖只在本機處理：只放行本機伺服器與 v2.xivapi.com 的圖示，其他外部請求一律擋掉；報告不含圖片。
import {createServer} from 'node:http';
import {readFileSync, writeFileSync, existsSync, statSync, mkdtempSync, rmSync, readdirSync} from 'node:fs';
import {join, resolve, extname, basename, dirname, sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), shots = [];
let job = 'PLD', out = null, truthFile = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--shot') shots.push(argv[++i]);
  else if (argv[i] === '--job') job = argv[++i];
  else if (argv[i] === '--out') out = argv[++i];
  else if (argv[i] === '--truth') truthFile = argv[++i];
  else { console.error('不認得的參數：' + argv[i]); process.exit(2); }
}
if (!shots.length) {
  // .ocr-runs is ignored by git, so a worktree has none: look in the folders above it too.
  let dir = ROOT, found = null;
  for (let i = 0; i < 5 && !found; i++) { const d = join(dir, '.ocr-runs', 'samples'); if (existsSync(d)) found = d; dir = dirname(dir); }
  if (found) for (const f of readdirSync(found).sort()) if (/\.(png|jpe?g|webp)$/i.test(f)) shots.push(join(found, f));
}
if (!shots.length) { console.error('需要 --shot <截圖>（或在 .ocr-runs/samples 放截圖）'); process.exit(2); }
const truth = truthFile ? JSON.parse(readFileSync(truthFile, 'utf8')) : null;
// 清單首名：介面上第一張候選卡。同圖示的幾件收成一張卡，正解在那張卡裡就算對（和 bis-ocr-validate.mjs 的算法一樣）；戒指兩格都接受任一枚正解戒指。
const firstRight = r => {
  if (!truth || !r?.slots) return null;
  let n = 0;
  for (const [k, v] of Object.entries(r.slots)) {
    const top = v?.groups?.[0] || [];
    const want = /戒/.test(k) ? truth.rings || [] : [truth.slots[k]];
    if (top.some(id => want.includes(id))) n++;
  }
  return n;
};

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
const profile = mkdtempSync(join(tmpdir(), 'rn-ocr-parity-'));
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
  throw new Error('頁面沒有載入：' + url);
}

// 兩頁共用：把一個辨識狀態（frames + 引擎函式）整理成可比較的 JSON。在頁面內執行。
const SUMMARY = `(E,S,slots)=>{
  const r=x=>x==null?null:+(+x).toFixed(6);
  const out={level:S.level,cropped:!!S.cropped,reviewOnly:!!S.reviewOnly,size:[S.ctx.canvas.width,S.ctx.canvas.height],slots:{}};
  for(const k of slots){
    const f=S.frames[k];if(!f){out.slots[k]=null;continue}
    const gate=E.shotAutoCheck(f);
    out.slots[k]={x:r(f.x),y:r(f.y),pitch:r(f.pitch),clipped:!!f.clipped,id:f.id||null,
      picks:E.rankShotPicks(f).map(c=>[c.item.id,r(c.d),r(c.score)]),
      groups:E.shotCandidateGroups(E.rankShotPicks(f)).map(g=>g.map(c=>c.item.id)),
      order:E.shotIconOrder(f).slice(0,40).map(c=>[c.item.id,r(c.d)]),
      gate:gate.kind,winner:gate.winner?.item?.id??null,window:E.shotLevelWindow(f),paired:E.shotPairedShield(f)?.id??null};
  }
  return out;
}`;

async function runV1(b64, type) {
  await go(`http://127.0.0.1:${port}/bis-check.html?qa=1&job=${job}`, "typeof recognizeCells==='function'&&typeof shotState==='object'");
  return evaluate(`(async()=>{
    if(gearJob!==${JSON.stringify(job)})switchContext(dutyKey,${JSON.stringify(job)},{chooseDuty:false});
    const file=new File([Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0))],'shot',{type:${JSON.stringify(type)}});
    let layout=null;const orig=finishShotLayout;finishShotLayout=a=>{layout=a;return orig(a)};
    let job=null,gate=false;
    try{await showScreenshot(file,false);gate=!document.querySelector('#shotJobGate').hidden;if(layout)job=readShotJob(shotState.ctx,layout);if(gate)await showScreenshot(file,true)}
    finally{finishShotLayout=orig}
    const status=document.querySelector('#photoStatus')?.textContent||'';
    if(!Object.keys(shotState.frames||{}).length)return {error:'沒有定位到裝備格',status};
    const E={shotAutoCheck,rankShotPicks,shotCandidateGroups:o=>shotCandidateGroups(o),shotIconOrder,shotLevelWindow,shotPairedShield};
    return {job,gate,layout:layout.map(p=>[+p.x.toFixed(6),+p.y.toFixed(6)]),...(${SUMMARY})(E,shotState,slotOrder)};
  })()`);
}
async function runV2(b64, type) {
  await go(`http://127.0.0.1:${port}/bis-compare.html`, "!!window.BisComparePhoto&&!!document.querySelector('[data-menu=L]')");
  await evaluate(`localStorage.setItem('rn.biscmp.last',JSON.stringify({d:'cruiser',j:${JSON.stringify(job)}}))`);
  await go(`http://127.0.0.1:${port}/bis-compare.html`, "!!window.BisComparePhoto&&!!document.querySelector('[data-menu=L]')");
  return evaluate(`(async()=>{
    // 走使用者的路：換來源 ▾ → 上傳裝備截圖 → 選檔。
    document.querySelector('[data-menu=L]').click();
    const item=document.querySelector('[data-src=photo][data-sd=L]');if(!item)return {error:'選單沒有「上傳裝備截圖」'};
    item.click();
    const input=document.querySelector('#bcpFile');if(!input)return {error:'沒有開出截圖面板'};
    const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0))],'shot',{type:${JSON.stringify(type)}}));
    input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    let s=BisComparePhoto.state();
    for(let i=0;i<1200;i++){s=BisComparePhoto.state();if(!s.busy&&(s.gate||Object.keys(s.eng?.shotState.frames||{}).length||s.msg))break;await wait(50)}
    let job=null,gate=!!s.gate;
    if(s.layout)job=s.eng.readShotJob(s.eng.shotState.ctx,s.layout);
    if(gate){const b=document.querySelector('[data-ph=trustJob]');b?.click();for(let i=0;i<1200;i++){s=BisComparePhoto.state();if(!s.busy&&Object.keys(s.eng?.shotState.frames||{}).length)break;await wait(50)}}
    const S=s.eng?.shotState;
    if(!Object.keys(S?.frames||{}).length)return {error:'沒有定位到裝備格',status:s.msg};
    const slots=Object.keys(S.frames);
    return {job,gate,layout:s.layout.map(p=>[+p.x.toFixed(6),+p.y.toFixed(6)]),panel:{title:document.querySelector('#bcpTitle')?.textContent,cards:document.querySelectorAll('.bcp-pick').length,frames:document.querySelectorAll('.bcp-frame').length},...(${SUMMARY})(s.eng,S,slots)};
  })()`);
}

function diff(a, b, path = '', acc = []) {
  if (acc.length > 30) return acc;
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || (a && b && typeof a === 'object' && Object.keys(a).length !== Object.keys(b).length && !Array.isArray(a))) { acc.push(path + '：' + JSON.stringify(a)?.slice(0, 120) + ' ≠ ' + JSON.stringify(b)?.slice(0, 120)); return acc; }
  if (a && typeof a === 'object') {
    if (Array.isArray(a) && a.length !== b.length) { acc.push(path + ' 長度 ' + a.length + ' ≠ ' + b.length); return acc; }
    for (const k of Object.keys(a)) diff(a[k], b[k], path + '/' + k, acc);
  } else if (!Object.is(a, b)) acc.push(path + '：' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
  return acc;
}

const report = [];
let bad = 0;
try {
  for (const shot of shots) {
    const buf = readFileSync(shot), type = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'}[extname(shot).toLowerCase()] || 'image/png';
    const b64 = buf.toString('base64'), t0 = Date.now();
    const v1 = await runV1(b64, type), t1 = Date.now();
    const v2 = await runV2(b64, type), t2 = Date.now();
    const {panel, ...v2cmp} = v2;
    const d = v1.error || v2.error ? ['v1：' + (v1.error || 'ok') + '／v2：' + (v2.error || 'ok')] : diff(v1, v2cmp);
    const slots = v1.slots ? Object.keys(v1.slots) : [];
    const line = {shot: basename(shot), same: !d.length, differences: d, v1ms: t1 - t0, v2ms: t2 - t1, job: v1.job, gate: v1.gate, level: v1.level, cropped: v1.cropped,
      slots: slots.length, candidates: slots.reduce((n, k) => n + (v1.slots[k]?.picks.length || 0), 0), autoChecked: slots.filter(k => v1.slots[k]?.id).length, panel};
    if (truth) { line.v1First = firstRight(v1); line.v2First = firstRight(v2); }
    if (d.length || (truth && line.v2First < line.v1First)) bad++;
    report.push(line);
    console.log((d.length ? 'DIFF ' : 'SAME ') + line.shot + `：職業 ${line.job ?? '讀不到'}${line.gate ? '（有確認關卡）' : ''}、平均 i${line.level ?? '?'}、${line.slots} 格、候選 ${line.candidates} 個、自動勾選 ${line.autoChecked} 格；v1 ${line.v1ms} ms、v2 ${line.v2ms} ms`);
    if (truth) console.log(`   對照正解：清單首名正確 v1 ${line.v1First}／${line.slots}、v2 ${line.v2First}／${line.slots}`);
    for (const x of d.slice(0, 10)) console.log('   ' + x);
  }
  if (pageErrors.length) { console.log('頁面錯誤：'); for (const e of pageErrors) console.log('   ' + String(e).split('\n')[0]); }
} finally {
  await cleanup();
}
if (out) writeFileSync(out, JSON.stringify({job, report, pageErrors}, null, 1));
process.exit(bad || pageErrors.length ? 1 : 0);
