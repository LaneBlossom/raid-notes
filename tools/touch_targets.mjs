// 手機觸控大小與版面小瑕疵（首次造訪走查 2026-12-20 的 S-3、S-4、S-8、S-9）。check.py 組裝完後呼叫：
//   node tools/touch_targets.mjs <組裝輸出資料夾>
// 用無頭 Chrome／Edge 以 375×812 手機畫面打開組裝好的頁面，量使用者手指真的點得到的範圍：
// 在元件中心上下左右各 21px 的點（留 1px 給小數像素）用 elementFromPoint 看是不是還點到它自己（外觀可以比 44px 小，可點範圍不行）。
// 例外：那個點落在另一顆按鈕「看得到的範圍」裡（兩顆緊鄰，例如膠囊換行貼在一起），算相鄰不算錯；點到空白或被別人的放大範圍蓋掉才算錯。
// - 首頁：搜尋結果的「時間軸筆記／攻略整合」、看 M8S 範例筆記
// - 時間軸筆記（絕亞、M8S）：機制膠囊（看圖／爆發說明）
// - 功能導覽：每段的主按鈕同一個規格、次要連結同一種樣式，兩種都點得到 44px
// - 揪團示範：成員卡的「想刷」等標籤不會斷成兩行
// - 首頁頁尾：版權那一行左右留白
// 有問題時列出來並以結束碼 1 結束；找不到瀏覽器時結束碼 3（check.py 視為略過）。
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join, resolve, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

const OUT = resolve(process.argv[2] || '');
if (!process.argv[2] || !existsSync(join(OUT, 'index.html'))) { console.error('用法：node tools/touch_targets.mjs <組裝輸出資料夾>'); process.exit(2); }
const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('touch_targets: 找不到 Chrome／Edge（可設 CHROME_PATH）'); process.exit(3); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) { res.writeHead(503); return res.end(); }   // 不連後端：頁面走本機預覽／示範資料
  const f = normalize(join(OUT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
  if (!f.startsWith(OUT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), 'rn-touch-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--hide-scrollbars', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
  { stdio: 'ignore', windowsHide: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exited = new Promise(r => chrome.once('exit', r));
let done = false;
const cleanup = async () => {
  if (done) return; done = true;
  try { chrome.kill(); } catch {}
  server.close();
  await Promise.race([exited, sleep(5000)]);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
};
process.on('exit', () => { if (!done) { try { chrome.kill(); } catch {} } });

const problems = [];
let ws;
try {
  let devPort = null;
  for (let i = 0; i < 150 && !devPort; i++) { await sleep(100); try { devPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {} }
  if (!devPort) throw new Error('瀏覽器沒有啟動');
  const target = (await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json()).find(t => t.type === 'page');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0; const pending = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 30000 });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, what) => {
    for (let i = 0; i < 100; i++) { if (await evaluate(expr).catch(() => false)) return true; await sleep(100); }
    problems.push('等不到：' + what); return false;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const open = async (path, ready) => { await send('Page.navigate', { url: origin + '/' + path }); await sleep(300); return waitFor(ready, path); };

  // 量可點範圍：元件捲到畫面中間，中心往上下（寬度不到 44 時也往左右）22px 的點還要點到它自己
  const HIT = `window.__hit=(sel,limit)=>{const out=[];const els=[...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length).slice(0,limit||99);
    for(const e of els){e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
      const pts=[[cx,cy-21],[cx,cy+21]];if(r.width<44)pts.push([cx-21,cy],[cx+21,cy]);
      const miss=pts.filter(([x,y])=>{const h=document.elementFromPoint(x,y);if(h&&(h===e||e.contains(h)))return false;const t=h&&h.closest('a,button,select,input,summary,label'),b=t&&t.getBoundingClientRect();return !(t&&t!==e&&!e.contains(t)&&x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom)});
      const own=[[cx,r.top+2],[cx,r.bottom-2]].filter(([x,y])=>{const h=document.elementFromPoint(x,y);return !(h&&(h===e||e.contains(h)))});
      const pseudo=/^(none|normal)$/.test(getComputedStyle(e,'::after').content)?0:1;
      if(!pseudo&&(Math.round(r.height)<44||Math.round(r.width)<44))out.push((e.textContent||'').trim().slice(0,16)+'（外觀 '+Math.round(r.width)+'×'+Math.round(r.height)+'，本身不到 44×44，也沒有放大範圍）');else if(own.length)out.push((e.textContent||'').trim().slice(0,16)+'（外觀 '+Math.round(r.width)+'×'+Math.round(r.height)+'，自己的邊緣被別的東西蓋住）');else if(miss.length)out.push((e.textContent||'').trim().slice(0,16)+'（外觀 '+Math.round(r.width)+'×'+Math.round(r.height)+'）')}
    return {n:els.length,bad:out}};1`;
  const hit = async (page, sel, what, limit) => {
    await evaluate(HIT);
    const r = await evaluate(`__hit(${JSON.stringify(sel)},${limit || 0})`);
    if (!r.n) problems.push(`${page}：找不到${what}（${sel}）`);
    for (const b of r.bad) problems.push(`${page}：${what}「${b}」可點範圍不到 44×44`);
    return r.n;
  };

  // 首頁：搜尋結果、範例入口
  if (await open('index.html', `!!document.querySelector('#home-note-search input')`)) {
    await evaluate(`(()=>{const i=document.querySelector('#home-note-search input');i.value='TEA';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
    await waitFor(`!!document.querySelector('#home-note-search .res .rl a')`, '首頁搜尋結果');
    await hit('首頁', '#home-note-search .res .rl a', '搜尋結果按鈕');
    await hit('首頁', '#home-note-search .rn-home-demo', '範例入口');
    // 頁尾版權行左右要留白（S-8）
    const f = await evaluate(`(()=>{const f=[...document.querySelectorAll('body>footer')].pop();if(!f)return null;const r=document.createRange();r.selectNodeContents(f);const b=r.getBoundingClientRect();return [b.left,innerWidth-b.right]})()`);
    if (!f) problems.push('首頁：找不到頁尾');
    else if (Math.min(...f) < 12) problems.push(`首頁：頁尾版權行貼到螢幕邊緣（左 ${Math.round(f[0])}px、右 ${Math.round(f[1])}px，至少要 12px）`);
  }
  // 右上角帳號選單：375、1366 兩種寬度 × 三種佈景 × 深淺色。選單疊在頁面上，背景要夠不透明，後面的大字不能透出來：
  // 每段文字和它的底色比對比，選單背景（與裡面各層底色）先疊在全黑、全白兩種「後面的頁面」上，兩種都要 ≥4.5。
  // 沒登入、已登入（假帳號，只存在無頭瀏覽器裡）兩種選單都看；沒登入時「開始設定」「問題回報與建議」要點得到 44×44。
  const MENU = `(()=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const cx=cv.getContext('2d',{willReadFrequently:true});
    const rgba=c=>{cx.clearRect(0,0,1,1);cx.fillStyle='#000';cx.fillStyle=c;cx.fillRect(0,0,1,1);const d=cx.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]};
    const over=(top,base)=>{const a=top[3];return [0,1,2].map(i=>top[i]*a+base[i]*(1-a)).concat(1)};
    const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const p=document.querySelector('.rnu.open .rnu-p');if(!p)return null;const pa=rgba(getComputedStyle(p).backgroundColor)[3];
    const bad=[];let worst=99;
    const txt=e=>e.matches('input,select')?(e.value||e.placeholder||e.tagName):[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');
    const els=[...p.querySelectorAll('*')].filter(e=>e.getClientRects().length&&(e.matches('input:not([type=hidden]),select')||[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))&&!e.closest('[hidden],[disabled]'));
    for(const e of els){const chain=[];for(let x=e;x&&x!==p.parentElement;x=x.parentElement)chain.unshift(x);
      for(const base of [[0,0,0,1],[255,255,255,1]]){let bg=base;for(const x of chain)bg=over(rgba(getComputedStyle(x).backgroundColor),bg);
        const fg=over(rgba(getComputedStyle(e).color),bg),r=ratio(fg,bg);worst=Math.min(worst,r);
        if(r<4.5)bad.push(txt(e).slice(0,12)+' '+r.toFixed(2))}}
    return {alpha:pa,worst,bad:[...new Set(bad)].slice(0,4),n:els.length}})()`;
  const SIGNED_IN = JSON.stringify({ me: { id: 'u-touch', code: 'TOUCHTEST234', prof: { ign: 'Touch Test', world: '', main: '騎士', alts: [] } }, users: {}, teams: {}, cur: null });
  for (const width of [375, 1366]) for (const signed of [false, true]) for (const skin of ['future', 'crystal', 'pixel']) for (const theme of ['dark', 'light']) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 800, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Page.navigate', { url: origin + '/usage-privacy.html' }); await sleep(200);
    await evaluate(`localStorage.clear();localStorage.setItem('raid-notes-skin','${skin}');localStorage.setItem('raid-notes-theme','${theme}');${signed ? `localStorage.setItem('raid-notes-sched',${JSON.stringify(SIGNED_IN)});` : ''}1`);
    const tag = `帳號選單（${width}・${signed ? '已登入' : '沒登入'}・${skin}・${theme === 'dark' ? '深色' : '淺色'}）`;
    if (!(await open('index.html', `!!document.querySelector('.rnu-b')&&document.documentElement.dataset.theme==='${theme}'`))) continue;
    await evaluate(`document.querySelector('.rnu-b').click();1`);
    if (!(await waitFor(signed ? `!!document.querySelector('.rnu.open .rnu-p input')` : `!!document.querySelector('.rnu.open .rnu-p .rnu-alt a')`, tag + (signed ? '打開後的個人資料欄' : '打開後的「開始設定」')))) continue;
    const m = await evaluate(MENU);
    if (m.alpha < 0.95) problems.push(`${tag}：選單背景不透明度只有 ${m.alpha.toFixed(2)}，後面的頁面會透出來（至少 0.95）`);
    if (m.bad.length) problems.push(`${tag}：後面頁面透出來時文字對比不到 4.5（最差 ${m.worst.toFixed(2)}）：${m.bad.join('、')}`);
    if (!signed) await hit(tag, '.rnu.open .rnu-p :is(.rnu-alt a,.rnu-gnote a,.rn-fb-launch)', '文字連結');
  }
  await evaluate(`localStorage.clear();1`);
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  // 時間軸筆記：機制膠囊（外觀 28px，可點範圍 44）
  for (const p of ['tea.html', 'm8s.html']) {
    if (!(await open(p, `!!document.querySelector('.wrap .mech .figbtn')`))) continue;
    await hit(p, '.wrap .mech .figbtn', '機制膠囊', 12);
    // 放大的範圍不能蓋掉別的按鈕：筆記內容裡每個可點的東西，點它的中心都要點到它自己
    const stolen = await evaluate(`(()=>{const out=[];for(const e of [...document.querySelectorAll('.wrap :is(a,button,select,input,summary)')].filter(e=>e.getClientRects().length&&!e.closest('[hidden],dialog,.gn')).slice(0,400)){
      e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;const h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(h&&!(h===e||e.contains(h))&&h.closest('.figbtn,.sedit'))out.push((e.textContent||e.tagName).trim().slice(0,16)+' 被「'+h.closest('.figbtn,.sedit').textContent.trim().slice(0,10)+'」蓋住')}return out})()`);
    for (const x of stolen.slice(0, 5)) problems.push(`${p}：膠囊放大的可點範圍蓋掉別的按鈕：${x}`);
  }
  // 我的配裝抽屜的「⋯」：改名、另存一份、複製分享連結、複製配裝碼、刪除排成一排圖示按鈕，每顆點得到 44×44（站主 2026-12-21）
  const BUILD = JSON.stringify([{ id: 'touch1', build: { v: 1, n: '我的裝備（絕亞歷山大・騎士）', d: 'cruiser', j: 'PLD', p: [] }, src: null, rev: 1, at: 1 }]);
  for (const width of [375, 1366]) {
    const pg = `我的配裝「⋯」（${width}）`;
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width < 600, maxTouchPoints: 5 });
    if (!(await open('usage-privacy.html', `document.readyState==='complete'&&location.pathname==='/usage-privacy.html'`))) continue;
    await evaluate(`localStorage.clear();localStorage.setItem('rn.bischeck.builds.v1',${JSON.stringify(BUILD)});1`);
    if (!(await open('bis-compare.html', `document.readyState==='complete'&&!!document.querySelector('.rn-shelf-tab')`))) continue;
    await evaluate(`document.querySelector('.rn-shelf-tab').click();1`);
    if (!(await waitFor(`!!document.querySelector('[data-bmore="touch1"]')`, pg + '的那一套'))) continue;
    await evaluate(`document.querySelector('[data-bmore="touch1"]').click();1`);
    // 抽屜是滑進來的：等動畫跑完、選單在畫面裡再量，不等固定時間
    if (!(await waitFor(`(()=>{const m=document.querySelector('.bs-menu');if(!m||m.closest('.rn-shelf').getAnimations({subtree:true}).some(a=>a.playState==='running'))return false;const r=m.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()`, pg + '展開的動作'))) continue;
    const m = await evaluate(`(()=>{const bs=[...document.querySelectorAll('.bs-menu button')].filter(b=>b.getClientRects().length);
      return {n:bs.length,rows:new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top))).size,
        bare:bs.filter(b=>!b.getAttribute('aria-label')||!b.querySelector('svg')).map(b=>b.textContent.trim()||b.dataset.bact),last:bs.at(-1)?.dataset.bact}})()`);
    if (m.n !== 5) problems.push(`${pg}：展開後有 ${m.n} 顆按鈕（應該是 5 顆）`);
    if (m.rows !== 1) problems.push(`${pg}：五個動作排成 ${m.rows} 排（要排在同一排）`);
    if (m.bare.length) problems.push(`${pg}：沒有圖示或 aria-label 的按鈕：${m.bare.join('、')}`);
    if (m.last !== 'del') problems.push(`${pg}：刪除不在最右邊`);
    await hit(pg, '.bs-menu button', '動作按鈕');
    await evaluate(`localStorage.clear();1`);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  // 功能導覽：主按鈕一個規格、次要連結一種樣式
  if (await open('guides.html', `!!document.querySelector('main .rng-cta')`)) {
    await hit('功能導覽', 'main .rng-cta', '主按鈕');
    await hit('功能導覽', 'main .rng-links a:not(.rng-cta)', '次要連結');
    const spec = await evaluate(`(()=>{const k=e=>{const s=getComputedStyle(e);return [s.fontSize,s.fontWeight,s.paddingTop,s.paddingLeft,s.borderTopWidth,s.borderRadius,Math.round(e.getBoundingClientRect().height)].join(' ')};
      const g=sel=>[...new Set([...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length).map(k))];
      return {cta:g('main .rng-cta'),link:g('main .rng-links a:not(.rng-cta)')}})()`);
    if (spec.cta.length !== 1) problems.push('功能導覽：主按鈕有 ' + spec.cta.length + ' 種規格（字級 字重 內距 框線 圓角 高）：' + spec.cta.join('／'));
    if (spec.link.length > 1) problems.push('功能導覽：次要連結有 ' + spec.link.length + ' 種樣式：' + spec.link.join('／'));
  }
  // 揪團示範：成員卡上的「想刷」「想幫打」等標籤不拆成兩行（S-4）
  if (await open('pool.html?demo#g=g1', `document.querySelectorAll('.pl .want').length>0`)) {
    const broken = await evaluate(`[...document.querySelectorAll('.pl .want,.pl .mtg')].filter(e=>e.getClientRects().length>1).map(e=>e.textContent.trim())`);
    if (broken.length) problems.push(`揪團示範：${broken.length} 個成員標籤斷成兩行（例如「${broken[0]}」）`);
  }
} catch (e) {
  problems.push('執行失敗：' + (e.stack || e.message));
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
if (problems.length) { for (const p of problems) console.log('FAIL ' + p); process.exit(1); }
console.log('PASS 我的配裝「⋯」一排 44×44；帳號選單（375／1366、三種佈景、深淺色、沒登入／已登入）背景不透明、文字對比 ≥4.5、文字連結點得到 44×44；手機 375：首頁搜尋結果與範例入口、時間軸機制膠囊、功能導覽按鈕都點得到 44×44；功能導覽主按鈕一個規格、次要連結一種樣式；揪團成員標籤不斷行；首頁頁尾有左右留白');
