// 時間軸筆記：存進「我的筆記」要說出來（第一次來走查 C-1）。
// 按「套用版主的版本」後，這份就已經自動存進我的筆記，但原本畫面一句都沒說，想「存成自己的筆記」的人找不到存檔鈕。
// 這裡在組好的網站上（mynotes.py 是組裝時才插進筆記頁的），用乾淨的瀏覽器走一遍，1366 和 375 各一次：
// - 還沒選版本：工具列沒有「已自動儲存」，也沒有「已存進我的筆記」；
// - 按「套用版主的版本」（頁面會重新載入）：筆記工具列「筆記：…」旁出現「✓ 已自動儲存」，
//   選版本的那張卡裡多一行「已存進我的筆記…」和「打開我的筆記」（連到 note-share.html?mine=1，那頁真的列出這份）；
// - 重新整理：「已自動儲存」還在，那一行不再出現（只在剛存進去那一次說）；
// - 按「編輯減傷」：改由編輯工具列說「已自動存在這台瀏覽器」，「已自動儲存」先收起來，結束編輯後回來；
// - 沒選過版本、也沒改過的別本筆記（M7S）不顯示；375 不出現橫向捲動；整段沒有 JS 錯誤。
// Headless Chrome 或 Edge（CHROME_PATH 可指定）；只連本機伺服器。
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = mkdtempSync(join(tmpdir(), 'rn-notes-saved-site-'));
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const b = spawnSync(py, ['-c', 'import sys;sys.path.insert(0,"tools");import build_site;from pathlib import Path;build_site.build(Path(sys.argv[1]),quiet=True)', SITE],
  { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
if (b.status !== 0) { console.error('notes-saved-state: 組裝失敗\n' + b.stdout + b.stderr); rmSync(SITE, { recursive: true, force: true }); process.exit(1); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = resolve(SITE, '.' + p);
    if (!file.startsWith(SITE + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('notes-saved-state: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); rmSync(SITE, { recursive: true, force: true }); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-notes-saved-prof-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let cleaned = false;
async function cleanup() {
  if (cleaned) return; cleaned = true;
  try { chrome.kill(); } catch {}
  server.close(); await sleep(500);
  for (const d of [profile, SITE]) try { rmSync(d, { recursive: true, force: true }); } catch {}
}
const wsUrl = await new Promise((ok, no) => {
  let buf = ''; const t = setTimeout(() => no(new Error('Chrome 沒有回報除錯埠')), 20000);
  chrome.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); ok(m[1]); } });
});
const page = (await (await fetch(wsUrl.replace(/^ws/, 'http').replace(/\/devtools\/browser\/.*/, '/json/new?about:blank'), { method: 'PUT' })).json()).webSocketDebuggerUrl;
const ws = new WebSocket(page); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const errors = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval'); return r.result?.result?.value; };
async function go(url) { await send('Page.navigate', { url: base + url }); await waitFor('document.readyState==="complete"'); await sleep(600); }
async function waitFor(x, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(x)) return; } catch {} await sleep(150); } throw new Error('等不到：' + x); }
// 使用者看得到的狀態：有沒有出現、在不在畫面上、文字、連結
const STATE = `(()=>{const v=e=>!!e&&!e.hidden&&!!e.offsetParent&&e.getBoundingClientRect().width>0;
  const s=document.getElementById('rn-saved'),n=document.getElementById('rn-saved-now'),a=n&&n.querySelector('a'),entry=document.querySelector('.rn-edit-entry'),eb=document.getElementById('edit-btn');
  const r=s&&s.getBoundingClientRect(),er=entry&&entry.getBoundingClientRect();
  return {chip:v(s),chipText:s?s.textContent.trim():'',chipInBar:!!(r&&er&&r.top>=er.top-1&&r.bottom<=er.bottom+1),
    now:v(n),nowText:n?n.textContent.trim():'',nowInSetup:!!(n&&n.closest('#setup')),href:a?a.getAttribute('href'):'',linkText:a?a.textContent.trim():'',
    editing:eb&&eb.getAttribute('aria-pressed')==='true',hscroll:document.documentElement.scrollWidth>innerWidth}})()`;

try {
  await send('Runtime.enable'); await send('Page.enable');
  for (const [w, h] of [[1366, 768], [375, 812]]) {
    const at = w + '：';
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
    await go('/rn-config.json'); await ev('localStorage.clear();sessionStorage.clear();1');

    await go('/tea-blank.html?qa=1');
    let s = await ev(STATE);
    assert.ok(!s.chip && !s.now, at + '還沒選版本時不該說已儲存');

    await ev(`[...document.querySelectorAll('#setup button')].find(b=>b.textContent.includes('套用版主的版本')).click();1`);
    await sleep(300); await waitFor('document.readyState==="complete"&&!!document.getElementById("edit-btn")'); await sleep(800);
    s = await ev(STATE);
    assert.ok(s.chip, at + '套用版主的版本後，筆記工具列要出現「已自動儲存」');
    assert.match(s.chipText, /已自動儲存/, at + '工具列文字');
    assert.ok(s.chipInBar, at + '「已自動儲存」要在筆記工具列裡（大家找存檔鈕的地方）');
    assert.ok(s.now && s.nowInSetup, at + '剛套用時，選版本的那張卡裡要說「已存進我的筆記」');
    assert.match(s.nowText, /已存進我的筆記/, at + '原地那行文字');
    assert.equal(s.linkText, '打開我的筆記', at + '旁邊要有「打開我的筆記」');
    assert.equal(s.href, 'note-share.html?mine=1', at + '連到我的筆記');
    assert.ok(!s.hscroll, at + '不能出現橫向捲動');

    await ev(`document.getElementById('edit-btn').click();1`); await sleep(500);
    s = await ev(STATE);
    assert.ok(s.editing && !s.chip, at + '編輯中由編輯工具列說「已自動存」，「已自動儲存」先收起來');
    assert.ok(await ev(`(()=>{const t=document.querySelector('.rn-et-status');return !!t&&!!t.offsetParent&&t.textContent.includes('已自動存')})()`), at + '編輯工具列要說已自動存');
    await ev(`document.querySelector('.rn-et-done').click();1`); await sleep(500);
    s = await ev(STATE);
    assert.ok(!s.editing && s.chip, at + '結束編輯後「已自動儲存」回來');

    await go('/tea-blank.html?qa=1');
    s = await ev(STATE);
    assert.ok(s.chip, at + '重新整理後「已自動儲存」還在');
    assert.ok(!s.now, at + '「已存進我的筆記」那行只在剛存進去那次出現');

    await go('/note-share.html?mine=1&qa=1');
    await waitFor(`document.body.innerText.includes('絕亞歷山大')`);
    assert.ok(await ev(`document.body.innerText.includes('絕亞歷山大')`), at + '「打開我的筆記」那頁要真的列出這份');

    await go('/m7s.html?qa=1');
    s = await ev(STATE);
    assert.ok(!s.chip && !s.now, at + '沒選過版本、也沒改過的筆記不顯示「已自動儲存」');
  }
  assert.deepEqual(errors, [], 'JS 錯誤：' + errors.join('\n'));
  console.log('notes-saved-state: ok');
} catch (e) {
  console.error('notes-saved-state: FAIL ' + e.message);
  process.exitCode = 1;
} finally {
  ws.close(); await cleanup();
}
