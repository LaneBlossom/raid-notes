// BiS 配裝三頁最上面那排「換裝建議｜配裝比較｜配裝來源」（gnav.bis_pages）在組裝好的網站上：
//   node tools/bis_pages_look.mjs <組裝輸出資料夾>
// 375 和 1366、淺色和深色，三頁那排要在同一個位置、同樣大小、同樣顏色，切頁時才不會左右跳或變色：
// 外框的 x／y／寬／高、大標左緣（也要和那排對齊）；字型、字重、字級；目前這頁、其他頁、滑鼠滑過的字色和底色；鍵盤焦點的外框（目前這頁本身沒有外框，分得出來）。
// 也看名稱和順序跟導覽列 BiS 配裝選單一樣、只標目前這頁、三格都 44px 以上、不截字、不橫向捲動。
// 有捲軸（不加 --hide-scrollbars），因為頁面長短不同時捲軸會讓置中的東西移位。
// 有問題時列出來並以結束碼 1 結束；找不到瀏覽器時結束碼 3（check.py 視為略過）。
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join, resolve, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

const OUT = resolve(process.argv[2] || '');
if (!process.argv[2] || !existsSync(join(OUT, 'index.html'))) { console.error('用法：node tools/bis_pages_look.mjs <組裝輸出資料夾>'); process.exit(2); }
const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis_pages_look: 找不到 Chrome／Edge（可設 CHROME_PATH）'); process.exit(3); }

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

const profile = mkdtempSync(join(tmpdir(), 'rn-bispages-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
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
  // 等明確的條件成立，不等固定時間：每 100ms 看一次，最多等 30 秒（電腦忙的時候也夠）。
  // 等不到時把當下頁面狀態一起列出來，方便看是卡在哪一步。
  const WAIT_MS = 30000;
  const waitFor = async (expr, what) => {
    for (const end = Date.now() + WAIT_MS; Date.now() < end;) { if (await evaluate(expr).catch(() => false)) return true; await sleep(100); }
    const at = await evaluate(`[location.pathname,document.readyState,window.__rnLeaving?'導航前的舊頁':'新頁'].join('・')`).catch(() => '讀不到');
    problems.push(`等不到：${what}（${WAIT_MS / 1000} 秒；當下 ${at}）`); return false;
  };
  await send('Page.enable'); await send('Runtime.enable');
  const PAGES = [['bis-quick.html', `!!window.BisQuick&&!document.getElementById('bisLoad')`],
    ['bis-compare.html', `!!window.BisCompareHost&&!document.getElementById('bisLoad')`],
    ['bis-sources.html', `!!document.querySelector('#libResult .lib-sec')`]];
  const open = async (url, ready, what) => {
    const loaded = new Promise(r => { const f = m => { const x = JSON.parse(typeof m.data === 'string' ? m.data : Buffer.from(m.data).toString()); if (x.method === 'Page.loadEventFired') { ws.removeEventListener('message', f); r(); } }; ws.addEventListener('message', f); });
    await send('Page.navigate', { url: origin + '/' + url }); await Promise.race([loaded, sleep(WAIT_MS)]);
    return waitFor(ready, what);
  };
  const LOOK = `(()=>{const n=document.querySelector('nav.bis-pages');if(!n)return null;const r=n.getBoundingClientRect(),a=[...n.querySelectorAll('a')];
    const c=e=>{const s=getComputedStyle(e);return s.color+' on '+s.backgroundColor+' outline '+s.outlineStyle+' shadow '+s.boxShadow+' '+s.fontSize+' '+s.fontWeight+' '+s.fontFamily};
    const cur=a.filter(x=>x.getAttribute('aria-current')==='page'),off=a.find(x=>!x.getAttribute('aria-current'));const ob=off.getBoundingClientRect();
    const menu=[...document.querySelectorAll('a.gn-bis-a')].map(x=>x.getAttribute('href')+' '+x.querySelector('b').textContent);
    const h1=document.querySelector('main h1');
    return {box:[r.left,r.top+scrollY,r.width,r.height].map(Math.round),h1:h1?Math.round(h1.getBoundingClientRect().left):null,cur:cur.length===1?c(cur[0]):'標了 '+cur.length+' 個',off:c(off),at:[ob.left+ob.width/2,ob.top+ob.height/2],
      order:a.map(x=>x.dataset.page+' '+(x.querySelector('.bp-n')||x).textContent.trim()).join('｜')===menu.join('｜')?'ok':a.map(x=>(x.querySelector('.bp-n')||x).textContent.trim()).join('｜')+' ≠ 選單 '+menu.join('｜'),
      curPage:cur.map(x=>x.dataset.page).join(),
      fit:a.every(x=>{const b=x.getBoundingClientRect(),nm=x.querySelector('.bp-n'),sm=x.querySelector('.bp-s');
        // 第 12 批: the name on one line, the small line at least 12 px
        return b.height>=44&&x.scrollWidth<=x.clientWidth+1&&b.left>=0&&b.right<=innerWidth&&(!nm||nm.getClientRects().length===1&&nm.getBoundingClientRect().height<(parseFloat(getComputedStyle(nm).lineHeight)||parseFloat(getComputedStyle(nm).fontSize)*1.3)*1.5+2)&&(!sm||parseFloat(getComputedStyle(sm).fontSize)>=12)})&&document.documentElement.scrollWidth<=innerWidth+1}})()`;
  for (const [w, h] of [[1366, 900], [375, 812]]) for (const theme of ['light', 'dark']) {
    const n = w + (theme === 'dark' ? ' 深色' : ' 淺色');
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    const seen = [];
    for (const [pg, ready] of PAGES) {
      await open('usage-privacy.html', 'document.readyState==="complete"', '說明頁');
      await evaluate(`localStorage.clear();sessionStorage.clear();localStorage.setItem('raid-notes-theme','${theme}');1`);
      if (!await open(pg + '?duty=tea&job=PLD', ready, n + ' ' + pg)) continue;
      const l = await evaluate(LOOK);
      if (!l) { problems.push(`${n} ${pg}：最上面沒有那排`); continue; }
      if (l.order !== 'ok') problems.push(`${n} ${pg}：那排名稱或順序跟導覽列選單不同：${l.order}`);
      if (l.curPage !== pg) problems.push(`${n} ${pg}：標成目前這頁的是「${l.curPage}」`);
      if (l.h1 !== l.box[0]) problems.push(`${n} ${pg}：大標的左緣（${l.h1}）要和那排（${l.box[0]}）對齊`);
      if (!l.fit) problems.push(`${n} ${pg}：三格要 44px 以上、不截字、不超出畫面、不橫向捲動`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: l.at[0], y: l.at[1] }); await sleep(200);
      const hover = await evaluate(`(()=>{const s=getComputedStyle(document.elementFromPoint(${l.at[0]},${l.at[1]}).closest('a'));return s.color+' on '+s.backgroundColor})()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: h - 2 });
      // 鍵盤焦點：按 Tab 走到目前這頁那格（真的鍵盤，:focus-visible 才會亮）。
      await evaluate(`document.activeElement?.blur();window.scrollTo(0,0);1`);
      let ring = '走不到';
      for (let i = 0; i < 40; i++) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
        const f = await evaluate(`(()=>{const e=document.activeElement;if(!e?.matches('nav.bis-pages a[aria-current]'))return null;const s=getComputedStyle(e);return s.outlineStyle+' '+s.outlineColor+' '+s.outlineWidth})()`);
        if (f) { ring = f; break; }
      }
      if (/^none|走不到/.test(ring)) problems.push(`${n} ${pg}：鍵盤焦點在目前這頁時看不到外框（${ring}）`);
      if (!/outline none/.test(l.cur)) problems.push(`${n} ${pg}：目前這頁本身不要有外框，才和鍵盤焦點分得出來（${l.cur}）`);
      if (l.cur.split(' outline')[0] === l.off.split(' outline')[0] || hover === l.off.split(' outline')[0]) problems.push(`${n} ${pg}：目前這頁、其他頁、滑過要看得出不同`);
      seen.push([pg, JSON.stringify({ 位置大小: l.box, 大標左緣: l.h1, 目前這頁: l.cur, 其他頁: l.off, 滑過: hover, 鍵盤焦點: ring })]);
    }
    for (const [pg, s] of seen.slice(1)) if (s !== seen[0][1]) problems.push(`${n}：${pg} 那排和 ${seen[0][0]} 不一樣（切頁會跳或變色）：${s} ≠ ${seen[0][1]}`);
  }
} catch (e) {
  problems.push('執行失敗：' + (e.stack || e.message));
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
if (problems.length) { for (const p of problems) console.log('FAIL ' + p); process.exit(1); }
console.log('PASS BiS 三頁最上面那排（375／1366、深淺色）：同位置、同大小、同顏色（目前、其他、滑過、鍵盤焦點），名稱順序同選單');
