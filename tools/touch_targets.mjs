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
  // 等明確的條件成立，不等固定時間：每 100ms 看一次，最多等 30 秒（電腦忙的時候也夠）。
  // 等不到時把當下頁面狀態一起列出來，方便看是卡在哪一步。
  const WAIT_MS = 30000;
  const waitFor = async (expr, what) => {
    for (const end = Date.now() + WAIT_MS; Date.now() < end;) { if (await evaluate(expr).catch(() => false)) return true; await sleep(100); }
    const at = await evaluate(`[location.pathname,document.readyState,window.__rnLeaving?'導航前的舊頁':'新頁'].join('・')`).catch(() => '讀不到');
    problems.push(`等不到：${what}（${WAIT_MS / 1000} 秒；當下 ${at}）`); return false;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // 換頁：先在舊頁做記號再導航，然後等「記號不見（已經換成新頁）、網址是預期的最終頁、載入完成、ready 成立」。
  // 不能只等元素出現：佈景是 crystal／pixel 時 index.html 會在 <head> 轉到 index-c／index-b，
  // 但轉走前瀏覽器仍會把 index.html 解析完，元素一樣會出現；在那頁點按鈕，轉過去後選單是關的（2026-12-20 負載下偶發逾時的原因）。
  const open = async (path, ready = 'true', final = path) => {
    await evaluate('window.__rnLeaving=1').catch(() => {});
    await send('Page.navigate', { url: origin + '/' + path });
    const want = '/' + final.split(/[?#]/)[0];
    return waitFor(`!window.__rnLeaving&&location.pathname===${JSON.stringify(want)}&&document.readyState==='complete'&&(${ready})`, final);
  };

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

  // 下拉選單：自己畫箭頭（appearance:none＋背景圖）的 select，選到的文字不能壓到右邊的箭頭；框也不能被 clip-path 切掉一角
  const SELECTS = `window.__sel=()=>{const cx=document.createElement('canvas').getContext('2d');const out=[];
    for(const s of document.querySelectorAll('select')){if(!s.getClientRects().length)continue;const c=getComputedStyle(s),o=s.options[s.selectedIndex],t=o?o.text.trim():'';
      const name=(s.getAttribute('aria-label')||s.closest('label')?.textContent.trim()||s.id||'select').slice(0,14);
      if(c.clipPath!=='none'){out.push(name+'：框被切掉一角（clip-path）');continue}
      if(c.appearance!=='none'||!/gradient|url\\(/.test(c.backgroundImage))continue;
      const r=s.getBoundingClientRect(),bl=parseFloat(c.borderLeftWidth),br=parseFloat(c.borderRightWidth),pl=parseFloat(c.paddingLeft),pr=parseFloat(c.paddingRight);
      cx.font=[c.fontStyle,c.fontWeight,c.fontSize,c.fontFamily].join(' ');
      const textRight=Math.min(r.left+bl+pl+cx.measureText(t).width,r.right-br-pr),arrowLeft=r.right-br-19;
      if(textRight>arrowLeft-2)out.push(name+'「'+t+'」文字壓到箭頭（右邊只留 '+Math.round(pr)+'px）')}
    return [...new Set(out)]};1`;
  const selects = async page => { await evaluate(SELECTS); for (const b of await evaluate('__sel()')) problems.push(`${page}：下拉選單${b}`); };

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
  // 選單連續 2 次打不開多半是同一個原因（例如點擊沒綁上），不再每個組合各等 30 秒
  let menuStuck = 0;
  for (const width of [375, 1366]) for (const signed of [false, true]) for (const skin of ['future', 'crystal', 'pixel']) for (const theme of ['dark', 'light']) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 800, deviceScaleFactor: 1, mobile: width < 600 });
    if (!(await open('usage-privacy.html'))) continue;
    await evaluate(`localStorage.clear();localStorage.setItem('raid-notes-skin','${skin}');localStorage.setItem('raid-notes-theme','${theme}');${signed ? `localStorage.setItem('raid-notes-sched',${JSON.stringify(SIGNED_IN)});` : ''}1`);
    const tag = `帳號選單（${width}・${signed ? '已登入' : '沒登入'}・${skin}・${theme === 'dark' ? '深色' : '淺色'}）`;
    // 就緒＝已經在這個佈景的首頁、選單按鈕已由程式畫好（畫按鈕和綁點擊是同一段同步程式，畫好就代表點得動）
    const home = { future: 'index.html', crystal: 'index-c.html', pixel: 'index-b.html' }[skin];
    if (menuStuck >= 2) { problems.push(`${tag}：略過（前面的選單連續打不開，先修那個）`); continue; }
    if (!(await open('index.html', `document.documentElement.dataset.theme==='${theme}'&&document.querySelector('.rnu-b')?.childElementCount>0`, home))) continue;
    await evaluate(`document.querySelector('.rnu-b').click();1`);
    if (!(await waitFor(signed ? `!!document.querySelector('.rnu.open .rnu-p input')` : `!!document.querySelector('.rnu.open .rnu-p .rnu-alt a')`, tag + (signed ? '打開後的個人資料欄' : '打開後的「開始設定」')))) { menuStuck++; continue; }
    menuStuck = 0;
    const m = await evaluate(MENU);
    if (m.alpha < 0.95) problems.push(`${tag}：選單背景不透明度只有 ${m.alpha.toFixed(2)}，後面的頁面會透出來（至少 0.95）`);
    if (m.bad.length) problems.push(`${tag}：後面頁面透出來時文字對比不到 4.5（最差 ${m.worst.toFixed(2)}）：${m.bad.join('、')}`);
    if (!signed) await hit(tag, '.rnu.open .rnu-p :is(.rnu-alt a,.rnu-gnote a,.rn-fb-launch)', '文字連結');
  }
  await evaluate(`localStorage.clear();1`);
  // 選單迴圈最後停在 1366；後面都是手機檢查，要切回 375（2026-12-20 前這裡漏了，後面的檢查其實在 1366 跑）
  const phone = async () => { await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); };
  await phone();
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
  // 我的配裝抽屜的「⋯」：圖示按鈕，每顆點得到 44×44、不超出選單（站主 2026-12-21）。
  // 沒登入 5 顆要一排；登入後多「複製短連結」（6 顆），看另一個帳號的配裝再多「也存到這個帳號」（7 顆）：
  // 放不下時只能整組換行（「存／改名」一組、「複製＋刪除」一段），刪除在最右、不單獨落單。登入用假帳號，API 指到測試伺服器的 /api（回 503）。
  const BUILD = JSON.stringify([{ id: 'touch1', build: { v: 1, n: '我的裝備（絕亞歷山大・騎士）', d: 'cruiser', j: 'PLD', p: [] }, src: null, rev: 1, at: 1 }]);
  const MENU_CASES = [
    { tag: '沒登入', keys: 'ren,dup,link,code,del', setup: '' },
    { tag: '已登入・自己的', keys: 'ren,dup,link,slink,code,del', setup: `localStorage.setItem('raid-notes-sched',${JSON.stringify(SIGNED_IN)});localStorage.setItem('raid-notes-api',location.origin+'/api');` },
    { tag: '已登入・另一個帳號的', keys: 'ren,dup,also,link,slink,code,del', setup: `localStorage.setItem('raid-notes-sched',${JSON.stringify(SIGNED_IN)});localStorage.setItem('raid-notes-api',location.origin+'/api');localStorage.setItem('rn.bischeck.sync.v1',JSON.stringify({'u-touch-other':{items:{touch1:{rev:1}},gone:{},waiting:{}}}));` },
  ];
  for (const width of [375, 1024, 1366]) for (const c of MENU_CASES) {
    const pg = `我的配裝「⋯」（${width}・${c.tag}）`;
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width < 600, maxTouchPoints: 5 });
    if (!(await open(`usage-privacy.html?menu=${width}-${MENU_CASES.indexOf(c)}`, `document.readyState==='complete'&&location.pathname==='/usage-privacy.html'`))) continue;
    await evaluate(`localStorage.clear();localStorage.setItem('rn.bischeck.builds.v1',${JSON.stringify(BUILD)});${c.setup}1`);
    if (!(await open(`bis-compare.html?menu=${width}-${MENU_CASES.indexOf(c)}`, `document.readyState==='complete'&&!!document.querySelector('.rn-shelf-tab')`))) continue;
    await evaluate(`document.querySelector('.rn-shelf-tab').click();1`);
    if (!(await waitFor(`!!document.querySelector('[data-bmore="touch1"]')`, pg + '的那一套'))) continue;
    await evaluate(`document.querySelector('[data-bmore="touch1"]').click();1`);
    // 抽屜是滑進來的：等動畫跑完、選單在畫面裡再量，不等固定時間
    if (!(await waitFor(`(()=>{const m=document.querySelector('.bs-menu');if(!m||m.closest('.rn-shelf').getAnimations({subtree:true}).some(a=>a.playState==='running'))return false;const r=m.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()`, pg + '展開的動作'))) continue;
    const m = await evaluate(`(()=>{const menu=document.querySelector('.bs-menu'),cs=getComputedStyle(menu),mr=menu.getBoundingClientRect();
      const L=mr.left+parseFloat(cs.borderLeftWidth)+parseFloat(cs.paddingLeft)-0.5,R=mr.right-parseFloat(cs.borderRightWidth)-parseFloat(cs.paddingRight)+0.5;
      const bs=[...menu.querySelectorAll('button')].filter(b=>b.getClientRects().length),top=b=>Math.round(b.getBoundingClientRect().top);
      const del=bs.find(b=>b.dataset.bact==='del'),dt=del&&top(del);
      return {keys:bs.map(b=>b.dataset.bact).sort().join(),rows:new Set(bs.map(top)).size,
        out:bs.filter(b=>{const r=b.getBoundingClientRect();return r.left<L||r.right>R}).map(b=>b.dataset.bact),
        split:[...menu.querySelectorAll('.bs-grp,.bs-tail')].filter(g=>new Set([...g.querySelectorAll('button')].map(top)).size>1).map(g=>g.getAttribute('aria-label')||'複製＋刪除'),
        bare:bs.filter(b=>!b.getAttribute('aria-label')||!b.querySelector('svg')).map(b=>b.textContent.trim()||b.dataset.bact),
        delRight:!!del&&bs.every(b=>b===del||top(b)!==dt||b.getBoundingClientRect().right<del.getBoundingClientRect().left),
        delAlone:!!del&&bs.filter(b=>top(b)===dt).length===1}})()`);
    const want = c.keys.split(',');
    if (m.keys !== [...want].sort().join()) problems.push(`${pg}：展開後的按鈕是 ${m.keys}（應該是 ${want.join('、')}）`);
    if (want.length === 5 && m.rows !== 1) problems.push(`${pg}：五個動作排成 ${m.rows} 排（沒登入時要排在同一排）`);
    if (m.rows > 2) problems.push(`${pg}：動作排成 ${m.rows} 排（最多兩排）`);
    if (m.out.length) problems.push(`${pg}：按鈕超出選單、被切掉：${m.out.join('、')}`);
    if (m.split.length) problems.push(`${pg}：同一組被拆到兩排：${m.split.join('、')}`);
    if (m.bare.length) problems.push(`${pg}：沒有圖示或 aria-label 的按鈕：${m.bare.join('、')}`);
    if (!m.delRight) problems.push(`${pg}：刪除不在它那一排的最右邊`);
    if (m.delAlone) problems.push(`${pg}：刪除單獨落在一排`);
    // 字型（佈景）或抽屜寬度一變，換行點就會移：把選單寬度從 320 掃到 640，每個寬度都不能超出、拆組、刪除落單
    if (width === 1366 && want.length > 5) {
      const bad = await evaluate(`(()=>{const menu=document.querySelector('.bs-menu'),out=[],top=b=>Math.round(b.getBoundingClientRect().top);
        for(let w=320;w<=640;w+=4){menu.style.width=w+'px';const cs=getComputedStyle(menu),mr=menu.getBoundingClientRect(),R=mr.right-parseFloat(cs.borderRightWidth)-parseFloat(cs.paddingRight)+0.5;
          const bs=[...menu.querySelectorAll('button')],del=bs.find(b=>b.dataset.bact==='del'),dt=top(del),why=[];
          if(bs.some(b=>b.getBoundingClientRect().right>R))why.push('超出');
          if([...menu.querySelectorAll('.bs-grp,.bs-tail')].some(g=>new Set([...g.querySelectorAll('button')].map(top)).size>1))why.push('拆組');
          if(bs.filter(b=>top(b)===dt).length===1)why.push('刪除落單');
          if(new Set(bs.map(top)).size>2)why.push('超過兩排');
          if(why.length)out.push(w+'px '+why.join('／'))}
        menu.style.width='';return out})()`);
      if (bad.length) problems.push(`${pg}：選單寬度改變時版面會壞：${bad.slice(0, 4).join('；')}${bad.length > 4 ? ` 等 ${bad.length} 個寬度` : ''}`);
    }
    await hit(pg, '.bs-menu button', '動作按鈕');
    await evaluate(`localStorage.clear();1`);
  }
  // 固定浮動的元件（「我的配裝」把手等）不能蓋住主要卡片的文字或按鈕（arch 2026-12-21：手機把手蓋住卡片右下角）。
  // 整頁從上捲到底，每一段都把會自己躲開的把手叫回來，看它底下有沒有字或按鈕。
  // 例外只有一種：貼齊畫面左右兩邊、不透明的整條列（像畫面的下緣），而且捲到底時最後的內容不在它底下（頁尾有留位置）。
  const FLOAT = `(async()=>{const out=new Set(),vw=document.documentElement.clientWidth,vh=innerHeight,frame=r=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
    const opaque=e=>{const c=getComputedStyle(e).backgroundColor,m=c.match(/[\\d.]+/g);return !!m&&(/^color\\(/.test(c)?(m.length<4||+m[3]===1):(m.length<4||+m[3]===1))};
    const floats=()=>[...document.querySelectorAll('body *')].filter(e=>{if(getComputedStyle(e).position!=='fixed'||e.closest('[inert],[aria-hidden=true],[hidden]'))return false;const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)return false;
      const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<vh&&r.right>0&&r.left<vw&&r.width*r.height<vw*vh*0.5});
    const under=(f,label)=>{const r=f.getBoundingClientRect(),keep=f.style.visibility;f.style.visibility='hidden';
      for(let x=Math.max(0,r.left)+3;x<Math.min(vw,r.right);x+=6)for(let y=Math.max(0,r.top)+3;y<Math.min(vh,r.bottom);y+=6){const e=document.elementFromPoint(x,y);if(!e||f.contains(e))continue;
        const c=e.closest('button,a,input,select,textarea,summary,label'),t=c||([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())?e:null);
        if(t&&!t.closest('.rn-shelf-space'))out.add(label+'：「'+(f.textContent||f.className).trim().replace(/\\s+/g,'').slice(0,8)+'」蓋住「'+(t.textContent||t.value||t.tagName).trim().replace(/\\s+/g,'').slice(0,14)+'」')}
      f.style.visibility=keep};
    // 「底」每一步重量：頁面量到一半還在長高（例如右邊的預設配裝晚一點才填上）時，舊的高度會把中段當成底（2026-12-23 負載下偶發的原因）
    const bottom=()=>Math.max(0,document.documentElement.scrollHeight-vh);let maxY=bottom();
    for(let y=0;;y=Math.min(maxY,y+Math.round(vh/3))){scrollTo(0,y);await frame();maxY=bottom();if(y>maxY)y=maxY,scrollTo(0,y);await frame();document.querySelectorAll('.is-away').forEach(e=>e.classList.remove('is-away'));await frame();
      for(const f of floats()){const r=f.getBoundingClientRect(),bar=r.left<=0.5&&r.right>=vw-0.5&&(r.bottom>=vh-0.5||r.top<=0.5)&&opaque(f);
        if(!bar)under(f,'捲到 '+y);else if(y===maxY)under(f,'捲到底（整條列）')}
      if(y>=maxY&&y===bottom())break}
    scrollTo(0,0);return [...out]})()`;
  for (const width of [375, 1024, 1366]) for (const theme of ['dark', 'light']) {
    const pg = `配裝比較（${width}・${theme === 'dark' ? '深色' : '淺色'}）`;
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width < 600, maxTouchPoints: 5 });
    if (!(await open(`usage-privacy.html?float=${width}${theme}`, `document.readyState==='complete'`))) continue;
    await evaluate(`localStorage.clear();localStorage.setItem('raid-notes-theme','${theme}');1`);
    // 第一次打開時右邊會填上本站建議的畢業套，但要等那個副本的檔案讀完（bis-compare.js firstTarget）；先等它填上，量的才是使用者看到的完整頁面
    if (!(await open(`bis-compare.html?float=${width}${theme}`, `!!document.querySelector('.rn-shelf-tab')&&!!document.querySelector('.pane button')&&!!document.querySelector('#deck .pane .pnm')`))) continue;
    for (const x of (await evaluate(FLOAT)).slice(0, 6)) problems.push(`${pg}：固定的浮動元件蓋住內容，${x}`);
    await hit(pg, '.rn-shelf-tab', '「我的配裝」把手');
    // 兩邊都有配裝時，比較下面多一行「下一步」（兩邊一樣時寫「兩套已經一樣，不用換。」），表格也比較長：再看一次
    await evaluate(`[...document.querySelectorAll('.pane button')].find(b=>b.textContent.includes('複製右邊那套'))?.click();1`);
    if (await waitFor(`document.body.innerText.includes('兩套已經一樣，不用換。')`, pg + '兩邊都有配裝'))
      for (const x of (await evaluate(FLOAT)).slice(0, 6)) problems.push(`${pg}・兩邊都有配裝：固定的浮動元件蓋住內容，${x}`);
    await evaluate(`localStorage.clear();1`);
  }

  // 揪團邀請第一次加入（站主 2026-12-22：從源頭減少重複帳號）。後端用本機假的 API（另一個 port，假資料、假同步碼）：
  // 1. 「以前用過 Raid Notes？」的登回入口看得到、點得到 44×44
  // 2. 建了新帳號 → 頁面上出現「請把同步碼存好」卡片：在畫面裡、焦點在卡片上、同步碼預設遮住、不是對話框（群組按鈕照樣點得到）
  // 3. 只有「我已存好」收得起來，重新整理也不會再出現；帳號選單的「存好同步碼」可以再打開
  // 4. 群組裡已經有同名的人（假 API 回 409 same-name）→ 先問「你以前加入過嗎？」，回答前不建帳號；選「不是我」才建
  const FAKE = 'TEST-ONLY-0000';
  let regs = [];
  const mock = createServer(async (req, res) => {
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'content-type': 'application/json' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    let body = ''; for await (const c of req) body += c; let j = {}; try { j = JSON.parse(body || '{}'); } catch {}
    const u = new URL(req.url, 'http://x'), send = (st, o) => { res.writeHead(st, cors); res.end(JSON.stringify(o)); };
    if (u.pathname === '/api/pool/invite/register' && req.method === 'POST') {
      if (j.ign === '撞名測試' && !j.sameName) { regs.push('409'); return send(409, { error: '群組裡已經有同名成員', code: 'same-name' }); }
      regs.push('ok'); return send(200, { id: 'gqa', userId: 'uqa1', code: FAKE, prof: { ign: j.ign, main: j.main }, joined: true });
    }
    if (u.pathname === '/api/pool' && req.method === 'GET') return send(200, { me: 'uqa1', users: { uqa1: { prof: { ign: '測試甲', main: '騎士' }, weekly: {}, ov: {} } }, groups: {}, ext: {} });
    if (u.pathname === '/api/raid-status') return send(200, { status: {} });
    if (u.pathname === '/api/google/status') return send(200, { linked: false });
    return send(404, { error: 'qa mock' });
  });
  await new Promise(r => mock.listen(0, '127.0.0.1', r));
  const mockApi = `http://127.0.0.1:${mock.address().port}`;
  try {
    for (const width of [375, 1366]) for (const theme of ['dark', 'light']) {
      const pg = `揪團第一次加入（${width}・${theme === 'dark' ? '深色' : '淺色'}）`;
      await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 600 });
      await send('Emulation.setTouchEmulationEnabled', { enabled: width < 600, maxTouchPoints: 5 });
      if (!(await open(`usage-privacy.html?qa=1&pj=${width}${theme}`, `document.readyState==='complete'`))) continue;
      await evaluate(`localStorage.clear();localStorage.setItem('raid-notes-theme','${theme}');localStorage.setItem('raid-notes-api',${JSON.stringify(mockApi)});1`);
      regs = [];
      if (!(await open(`pool.html?qa=1&pj=${width}${theme}#join=QAQA-0001`, `!!document.querySelector('#poolInviteDlg[open]')`))) continue;
      const back = await evaluate(`(()=>{const b=document.querySelector('#poolInviteBack');return !!b&&!b.hidden&&!!b.getClientRects().length&&!!document.querySelector('#poolInviteHave')&&!!document.querySelector('#poolInviteGoogle')})()`);
      if (!back) problems.push(`${pg}：加入視窗沒有「以前用過 Raid Notes？」的登回入口`);
      await hit(pg, '#poolInviteBack button', '登回按鈕');
      // 同名：先問，回答前不能建帳號
      await evaluate(`document.querySelector('#poolInviteName').value='撞名測試';const s=document.querySelector('#poolInviteJob');s.value=[...s.options].find(o=>o.value)?.value;document.querySelector('#poolInviteForm').requestSubmit();1`);
      if (await waitFor(`(()=>{const e=document.querySelector('#poolInviteSame');return !!e&&!e.hidden})()`, pg + '同名時先問「你以前加入過嗎？」')) {
        const acct = await evaluate(`!!localStorage.getItem('raid-notes-sched')`);
        if (acct || regs.includes('ok')) problems.push(`${pg}：還沒回答「你以前加入過嗎？」就建了帳號`);
        await hit(pg, '#poolInviteSame button', '同名時的選項');
        await evaluate(`document.querySelector('#poolInviteSameNew').click();1`);
      }
      if (!(await waitFor(`!document.querySelector('#poolInviteDlg[open]')&&!!localStorage.getItem('raid-notes-sched')`, pg + '選「不是我」後加入'))) continue;
      if (!regs.includes('ok')) problems.push(`${pg}：選「不是我」後沒有建帳號`);
      // 建了新帳號：卡片在畫面裡、焦點在卡片上、碼遮住、不擋操作
      if (await waitFor(`(()=>{const c=document.querySelector('#syncBackup');if(!c||c.hidden)return false;const h=c.querySelector('h2').getBoundingClientRect(),x=document.elementFromPoint(h.left+20,h.top+h.height/2);return document.activeElement===c&&h.top>=0&&h.bottom<innerHeight&&!!x&&c.contains(x)})()`, pg + '加入後「請把同步碼存好」卡片的標題在畫面裡沒被蓋住、焦點在卡片上')) {
        const st = await evaluate(`(()=>{const c=document.querySelector('#syncBackup');return {leak:c.innerText.includes(${JSON.stringify(FAKE)}),modal:!!document.querySelector('dialog[open]'),
          btns:[...c.querySelectorAll('button')].map(b=>b.dataset.sc).join(),google:!!c.querySelector('a[href*="googleLoginBox"]')}})()`);
        if (st.leak) problems.push(`${pg}：同步碼沒有遮住（按「顯示」才該看得到）`);
        if (st.modal) problems.push(`${pg}：存碼提醒變成對話框，擋住其他操作`);
        for (const k of ['copy', 'file', 'ack']) if (!st.btns.includes(k)) problems.push(`${pg}：存碼卡片少了按鈕 ${k}`);
        if (!st.google) problems.push(`${pg}：存碼卡片沒有綁定 Google 的入口`);
        await hit(pg, '#syncBackup button', '存碼卡片的按鈕');
        // 存成檔案：檔名對、內容有同步碼（攔下來看，不真的下載）
        const file = await evaluate(`(async()=>{let got=null;const o=URL.createObjectURL;URL.createObjectURL=b=>{got=b;return o.call(URL,b)};const a=HTMLAnchorElement.prototype.click;let name='';HTMLAnchorElement.prototype.click=function(){name=this.download};
          document.querySelector('#syncBackup [data-sc=file]').click();URL.createObjectURL=o;HTMLAnchorElement.prototype.click=a;return {name,has:got?(await got.text()).includes(${JSON.stringify(FAKE)}):false}})()`);
        if (file.name !== 'raid-notes-sync-code.txt' || !file.has) problems.push(`${pg}：「存成檔案」沒有存出含同步碼的 raid-notes-sync-code.txt`);
        // 只有「我已存好」收得起來；重新整理不會再出現；帳號選單可以再打開
        await evaluate(`document.querySelector('#syncBackup [data-sc=ack]').click();1`);
        if (!(await evaluate(`document.querySelector('#syncBackup').hidden`))) problems.push(`${pg}：按「我已存好」後卡片沒有收起來`);
        if (await open(`pool.html?qa=1&pj=${width}${theme}r`, `!!document.querySelector('#syncBackupHost')&&document.querySelector('.rnu-b')?.childElementCount>0`)) {
          if (await evaluate(`!!document.querySelector('#syncBackup')&&!document.querySelector('#syncBackup').hidden`)) problems.push(`${pg}：按過「我已存好」，重新整理後卡片又出現`);
          await evaluate(`document.querySelector('.rnu-b').click();1`);
          if (await waitFor(`!!document.querySelector('.rnu-p [data-act=sc-open]')`, pg + '帳號選單的「存好同步碼」')) {
            await evaluate(`document.querySelector('.rnu-p [data-act=sc-open]').click();1`);
            if (!(await waitFor(`(()=>{const c=document.querySelector('#syncBackup');return !!c&&!c.hidden})()`, pg + '從帳號選單再打開存碼卡片'))) {}
          }
        }
      }
      await evaluate(`localStorage.clear();1`);
    }
  } finally { mock.close(); }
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
  // 每週時段（個人設定）：編輯中的那天，那一列的時間條就是拉桿，不能再多一條；手機、桌機都拖得動，鍵盤也能調；跨午夜正確；其他天只顯示
  for (const width of [375, 1366]) {
    const pg = `每週時段（${width}）`, ED = '#personalWeeklyEditor';
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width < 600, maxTouchPoints: 5 });   // 1366 當一般滑鼠桌機
    if (!(await open('me.html?demo', `!!document.querySelector('[data-my-settings="weekly"]')`))) continue;
    await evaluate(`document.querySelector('[data-my-settings="weekly"]').click();1`);
    if (!(await waitFor(`!!document.querySelector('${ED} [data-av-day="1"]')`, pg + '的週二'))) continue;
    await evaluate(`document.querySelector('${ED} [data-av-day="1"]').click();1`);
    if (!(await waitFor(`!!document.querySelector('${ED} [data-av-row="1"] [data-av-from]')`, pg + '週二的編輯'))) continue;
    // 先設成 20:00～隔日 01:00（站主回報的例子）
    await evaluate(`(()=>{const r=document.querySelector('${ED} [data-av-row="1"]'),f=r.querySelector('[data-av-from]');f.value='1200';f.dispatchEvent(new Event('change',{bubbles:true}));const t=r.querySelector('[data-av-to]');t.value='1500';t.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`);
    const bars = await evaluate(`(()=>{const ed=document.querySelector('${ED}'),v=e=>e.getClientRects().length&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0;
      const row=ed.querySelector('[data-av-day="1"]').closest('li');return {inRow:[...row.querySelectorAll('.rn-av-mini,.rn-av-range')].filter(v).length,all:[...ed.querySelectorAll('.rn-av-range')].filter(v).length,
        others:[...ed.querySelectorAll('[data-av-day]:not([data-av-day="1"])')].filter(b=>b.querySelector('input')).length}})()`);
    if (bars.inRow !== 1 || bars.all !== 1) problems.push(`${pg}：編輯週二時看得到 ${bars.all} 條拉桿、週二那一列有 ${bars.inRow} 條時間條（應該都是 1：直接在那一列上拖）`);
    if (bars.others) problems.push(`${pg}：其他天的時間條也能調（應該只顯示）`);
    await selects(pg);
    if (bars.all !== 1) continue;
    await hit(pg, `${ED} [data-av-row="1"] [data-av-hit]`, '時間條把手');
    const st = () => evaluate(`(()=>{const r=document.querySelector('${ED} [data-av-row="1"]'),q=s=>r.querySelector(s),rg=q('.rn-av-range').getBoundingClientRect(),h=q('[data-av-hit="to"]').getBoundingClientRect(),f=q('[data-av-hit="from"]').getBoundingClientRect();
      return {from:+q('[data-av-from]').value,to:+q('[data-av-to]').value,toText:q('[data-av-to]').selectedOptions[0]?.text,y:rg.top+rg.height/2,tx:h.left+h.width/2,fx:f.left+f.width/2,right:rg.right,
        thu:document.querySelector('${ED} [data-av-day="3"]').textContent}})()`);
    const drag = async (x0, y, x1, check) => {
      if (width < 600) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
        for (let i = 1; i <= 6; i++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 6, y }] });
        if (check) await check();
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y, button: 'left', clickCount: 1, buttons: 1 });
        for (let i = 1; i <= 6; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 6, y, button: 'left', buttons: 1 });
        if (check) await check();
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y, button: 'left', clickCount: 1, buttons: 0 });
      }
    };
    await evaluate(`document.querySelector('${ED} [data-av-row="1"]').scrollIntoView({block:'center'});1`);
    const a = await st();
    if (a.from !== 1200 || a.to !== 1500 || !/隔日/.test(a.toText || '')) problems.push(`${pg}：20:00～隔日 01:00 顯示不對（開始 ${a.from}、結束 ${a.to}「${a.toText}」）`);
    await drag(a.tx, a.y, a.right + 30);     // 結束把手拖到最右邊：隔日 04:00
    const b = await st();
    if (b.to !== 1680 || !/隔日\s*04:00/.test(b.toText || '') || b.from !== 1200) problems.push(`${pg}：把結束把手拖到最右邊，結果是開始 ${b.from}、結束 ${b.to}「${b.toText}」（應該是 20:00～隔日 04:00）`);
    await drag(b.fx, b.y, b.fx - (b.tx - b.fx) / 4);   // 開始把手往左拖：提早
    const c = await st();
    if (!(c.from < 1200 && c.from % 30 === 0 && c.to === 1680)) problems.push(`${pg}：把開始把手往左拖，開始時間沒有提早（開始 ${c.from}、結束 ${c.to}）`);
    // 鍵盤：Tab 到結束把手，按 ← 一次提早 30 分
    await evaluate(`document.querySelector('${ED} [data-av-row="1"] [data-av-handle="to"]').focus();1`);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
    const d = await st();
    if (d.to !== 1650) problems.push(`${pg}：鍵盤在結束把手按 ← 後結束是 ${d.to}（應該是隔日 03:30＝1650）`);
    // 其他天的時間條只顯示：在週四那列上拖（還沒放開時看），週四和週二都不變（放開算點一下，會改成編輯週四，那是原本的行為）
    const mini = `document.querySelector('${ED} [data-av-day="3"] .rn-av-mini').innerHTML`;
    const th = await evaluate(`(()=>{const m=document.querySelector('${ED} [data-av-day="3"] .rn-av-mini');m.scrollIntoView({block:'center'});const r=m.getBoundingClientRect();return [r.left+r.width*.3,r.left+r.width*.8,r.top+r.height/2]})()`);
    const thuBefore = await evaluate(mini), dd = await st();
    await drag(th[0], th[2], th[1], async () => {
      const now = await evaluate(mini), e = await st();
      if (now !== thuBefore || e.from !== dd.from || e.to !== dd.to) problems.push(`${pg}：在週四的時間條上拖，時段跟著變了（週四 ${now === thuBefore ? '沒變' : '變了'}、週二 ${e.from}～${e.to}）`);
    });
  }
  await phone();
  if (await open('sched.html?demo', `!!document.querySelector('.sc')`)) await selects('固定團示範');

  // 揪團示範：成員卡上的「想刷」「想幫打」等標籤不拆成兩行（S-4）
  if (await open('pool.html?demo#g=g1', `document.querySelectorAll('.pl .want').length>0`)) {
    const broken = await evaluate(`[...document.querySelectorAll('.pl .want,.pl .mtg')].filter(e=>e.getClientRects().length>1).map(e=>e.textContent.trim())`);
    if (broken.length) problems.push(`揪團示範：${broken.length} 個成員標籤斷成兩行（例如「${broken[0]}」）`);
    await selects('揪團示範');
  }
} catch (e) {
  problems.push('執行失敗：' + (e.stack || e.message));
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
if (problems.length) { for (const p of problems) console.log('FAIL ' + p); process.exit(1); }
console.log('PASS 配裝比較（375／1024／1366、深淺色）固定浮動元件不蓋住卡片的字或按鈕、把手 44×44；揪團第一次加入：登回入口、同名先問、建帳號後存碼卡片（遮碼、不擋操作、只有「我已存好」收得起來、帳號選單找得到）；我的配裝「⋯」（375／1024／1366；沒登入 5 顆一排，登入後 6～7 顆整組換行、不超出）44×44；帳號選單（375／1366、三種佈景、深淺色、沒登入／已登入）背景不透明、文字對比 ≥4.5、文字連結點得到 44×44；手機 375：首頁搜尋結果與範例入口、時間軸機制膠囊、功能導覽按鈕都點得到 44×44；功能導覽主按鈕一個規格、次要連結一種樣式；揪團成員標籤不斷行；首頁頁尾有左右留白');
