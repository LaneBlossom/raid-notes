// 上線後檢查：用無頭 Chrome（全新設定檔）開正式站，每個網址都加 ?qa=1（不計入統計）。
//
// 用法：node tools/post_release.mjs <這次發布的組裝輸出資料夾> [網站網址]
//   網站網址預設 https://laneblossom.github.io/raid-notes/
//   組裝輸出資料夾用來決定要開哪些頁，以及共用樣式檔、build-info 應該是什麼內容。
//
// 數字都從組裝輸出算出來，不寫死：
//   - rn-timeline.css 的規則數＝把輸出裡那份檔案交給瀏覽器解析後的規則數；版本號＝檔案內容 sha256 的前 8 碼。
//   - m8s「看圖」的圖數＝輸出裡 img/m8s/fig/ 的檔案數。
// 有任何一項失敗，結束碼就是 1。
//
// --json <檔案>：另外把結果存成 JSON（A7 發布健康度），建議放 docs/releases/YYYY-MM-DD-<版本>.json 跟發布紀錄一起提交。
//   內容只有檢查名稱、通過與否、補充數字、網站版本和時間，沒有帳號或個資。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2), jsonAt = argv.indexOf('--json');
const jsonOut = jsonAt >= 0 ? argv[jsonAt + 1] : null;
if (jsonAt >= 0) { if (!jsonOut) { console.error('--json 後面要接檔案路徑'); process.exit(2); } argv.splice(jsonAt, 2); }
const [outDir, baseArg] = argv;
if (!outDir || !fs.existsSync(path.join(outDir, 'index.html'))) {
  console.error('用法：node tools/post_release.mjs <組裝輸出資料夾> [網站網址]');
  process.exit(2);
}
const B = (baseArg || 'https://laneblossom.github.io/raid-notes/').replace(/\/?$/, '/');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const DBG = 9300 + Math.floor(Math.random() * 400);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-post-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--window-size=1280,900', 'about:blank'], { stdio: 'ignore', windowsHide: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const res = [], items = [];
const check = (n, c, x = '') => { res.push(!!c); items.push({ name: n, pass: !!c, detail: String(x).slice(0, 300) }); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const q = p => B + p + (p.includes('?') ? '&' : '?') + 'qa=1';

// 從組裝輸出算出期望值
const cssText = fs.readFileSync(path.join(outDir, 'rn-timeline.css'), 'utf8');
const cssVersion = createHash('sha256').update(cssText.replace(/\r/g, ''), 'utf8').digest('hex').slice(0, 8);
const figDir = path.join(outDir, 'img/m8s/fig');
const figCount = fs.existsSync(figDir) ? fs.readdirSync(figDir).length : 0;
const pages = fs.readdirSync(outDir).filter(f => f.endsWith('.html')).sort();
const info = fs.existsSync(path.join(outDir, 'build-info.json')) ? JSON.parse(fs.readFileSync(path.join(outDir, 'build-info.json'), 'utf8')) : null;
const timelinePages = pages.filter(p => fs.readFileSync(path.join(outDir, p), 'utf8').includes('rn-timeline.css?v='));

let ws, id = 0; const wait = new Map(); let events = []; const reqs = new Map(); const allUrls = new Set();
const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; wait.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => wait.has(i) && (wait.delete(i), no(new Error('timeout ' + method))), 45000); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, timeout: 30000 }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
const errOf = e => {
  if (e.method === 'Runtime.exceptionThrown') return 'exception ' + (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text).slice(0, 160);
  if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') return 'console.error ' + JSON.stringify(e.params.args.map(a => a.value ?? a.description)).slice(0, 160);
  if (e.method === 'Network.loadingFailed' && !e.params.canceled && !/fonts\.g|gstatic|googletagmanager|google-analytics/.test(e.url || '')) return 'failed ' + e.url + ' ' + e.params.errorText;
  if (e.method === 'Network.responseReceived' && e.params.response.status >= 400 && !/favicon\.ico$/.test(e.params.response.url)) return e.params.response.status + ' ' + e.params.response.url;
  return null;
};
async function open(url, settle = 1500) {
  events = []; await send('Page.navigate', { url });
  for (let i = 0; i < 80; i++) { await sleep(250); if (await ev('document.readyState').catch(() => '') === 'complete') break; }
  await sleep(settle);
  return events.map(errOf).filter(Boolean);
}

try {
  let tgt; for (let i = 0; i < 80 && !tgt; i++) { try { tgt = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find(t => t.type === 'page'); } catch { } await sleep(250); }
  if (!tgt) throw new Error('Chrome 沒有啟動');
  ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { const x = wait.get(d.id); wait.delete(d.id); d.error ? x.no(new Error(d.error.message)) : x.ok(d.result); } else if (d.method) { if (d.method === 'Network.requestWillBeSent') { reqs.set(d.params.requestId, d.params.request.url); allUrls.add(d.params.request.url); } if (d.method === 'Network.loadingFailed') d.url = reqs.get(d.params.requestId); events.push(d); } };
  for (const m of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(m);
  await send('Network.setCacheDisabled', { cacheDisabled: true });

  // 0. 正式站的版本
  if (info) {
    const live = await (await fetch(B + 'build-info.json?qa=1&t=' + Date.now())).json().catch(() => null);
    check('build-info.json 的 commit 等於這次組裝的來源，而且不是 dirty', live?.source?.commit === info.source.commit && live?.source?.dirty === false, JSON.stringify(live?.source));
  }

  // 1. 規則數：讓瀏覽器解析組裝輸出裡的那份 rn-timeline.css，數出期望的規則數；
  //    再拿一份多加一條規則的內容當對照，確認計數真的會變（計數壞掉時不會默默通過）。
  await open(q('index.html'), 500);
  const expect = await ev(`(()=>{const n=t=>{const s=new CSSStyleSheet();s.replaceSync(t);return s.cssRules.length};const t=${JSON.stringify(cssText)};return {rules:n(t),plusOne:n(t+'\\n.rn-post-check{color:red}')}})()`);
  check('對照：多一條規則時計數會 +1', expect.plusOne === expect.rules + 1 && expect.rules > 0, JSON.stringify(expect));

  // 2. 全部頁面：沒有失敗請求、例外或主控台錯誤
  const bad = [];
  for (const p of pages) { const e = await open(q(p)); if (e.length) bad.push(p + ': ' + e.slice(0, 3).join(' | ')); }
  check(`${pages.length} 頁沒有失敗請求、例外或主控台錯誤`, !bad.length, bad.join('\n   '));

  // 3. 時間軸頁都載入同一份共用樣式，版本號和規則數都和組裝輸出一致
  const css = [];
  for (const p of timelinePages) {
    await open(q(p), 800);
    const got = await ev(`(()=>{const s=[...document.styleSheets].find(s=>/rn-timeline\\.css/.test(s.href||''));return s?{href:s.href,rules:s.cssRules.length}:null})()`);
    const resp = events.find(e => e.method === 'Network.responseReceived' && /rn-timeline\.css/.test(e.params.response.url));
    if (!got || resp?.params.response.status !== 200 || !got.href.includes('v=' + cssVersion) || got.rules !== expect.rules) css.push(p + ' ' + JSON.stringify({ got, status: resp?.params.response.status }));
  }
  check(`${timelinePages.length} 個時間軸頁載入 rn-timeline.css?v=${cssVersion}（${expect.rules} 條規則）`, timelinePages.length > 0 && !css.length, css.slice(0, 5).join(' | '));

  // 4. m8s 的「看圖」截圖都載得到
  if (figCount) {
    await open(q('m8s.html'));
    const fig = await ev(`(async()=>{const srcs=[...new Set([...document.documentElement.outerHTML.matchAll(/img\\/m8s\\/fig\\/[\\w.-]+\\.(?:jpg|png|webp)(?:\\?v=[0-9a-f]+)?/g)].map(m=>m[0]))];
      const ok=await Promise.all(srcs.map(s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth>0);i.onerror=()=>r(false);i.src=s})));return {srcs:srcs.length,ok:ok.filter(Boolean).length}})()`);
    check(`m8s：${figCount} 張看圖截圖都載入`, fig.srcs === figCount && fig.ok === figCount, JSON.stringify(fig));
  }

  // 5. 停用的檔案沒有人再請求
  const retired = [...allUrls].filter(u => /rn-share-timeline\.css|rn-direct-guide\./.test(u));
  check('沒有頁面請求已停用的 rn-share-timeline.css、rn-direct-guide.*', !retired.length, retired.slice(0, 3).join(' '));

  // 6. 舊的 necronx.html 轉到新頁，網址的 ? 和 # 保留
  if (pages.includes('necronx.html')) {
    await open(B + 'necronx.html?qa=1#st');
    const nx = await ev(`location.pathname.split('/').pop()+location.search+location.hash`);
    check('necronx.html 轉到 necronx-blank.html?qa=1#st', nx === 'necronx-blank.html?qa=1#st', nx);
  }
  // 7. 測試不算進功能用量：整趟（含換頁時的 sendBeacon）都沒有送出使用統計。
  //    靠的是每個網址加 ?qa=1，以及 rn-usage.js 遇到無頭 Chrome／webdriver 不送；任何一層失效這裡就失敗。
  const usage = [...allUrls].filter(u => /\/api\/usage-summary\/(event|eligibility)/.test(u));
  check('整趟檢查沒有送出使用統計（不算進功能用量）', !usage.length, usage.slice(0, 3).join(' '));
} catch (e) { check('腳本', false, e.stack.slice(0, 400)); }
finally {
  try { ws && ws.close(); } catch { }
  chrome.kill();
  await sleep(500);
  fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
const pass = res.filter(Boolean).length;
console.log(`summary ${pass}/${res.length}`);
if (jsonOut) {
  let build = null; try { build = JSON.parse(fs.readFileSync(path.join(outDir, 'build-info.json'), 'utf8')); } catch { }
  const report = { format: 1, site: B, checkedAt: new Date().toISOString(), commit: build?.source?.commit || null, builtAt: build?.built_at || null, pass, total: res.length, items };
  fs.mkdirSync(path.dirname(path.resolve(jsonOut)), { recursive: true });
  fs.writeFileSync(jsonOut, JSON.stringify(report, null, 1) + '\n');
  console.log('結果另存：' + jsonOut);
}
process.exit(pass === res.length && res.length ? 0 : 1);
