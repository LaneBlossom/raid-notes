// 逐格比較的左邊不會掉（第 12 批 企劃 2026-12-27 定案：不收左邊；arch launch12 的 fuzz.mjs、repro12.mjs 改成固定檢查）。
// A seeded random walk over the three BiS pages (5 people at once: 3 at 1366, 2 at 375) and fixed steps at 1366 and 375:
// a left side never saved stays where the user can get it back unless they replaced it themself; a screenshot set with a
// slot changed keeps the change; the team page shows the member's own set and 存回固定團 saves what is on screen;
// 這是上次留下的 with 改放我的裝備／清空 and 上一步; back from 我該換什麼 by the tab row keeps the left side; old 收起來 data
// reads without breaking. Own server port and browser profile; nothing of anyone else's storage is touched.
// SEED, STEPS: another walk; SHOTS=<folder>: screenshots of 這是上次留下的.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
// SITE=<folder>: serve an assembled site (tools/build_site.py output: theme, top bar, the real data file) instead of
// the source pages, for screenshots that look like the site.
let hangIcons = false;
const SERVE = process.env.SITE ? resolve(process.env.SITE) : ROOT;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
let slowNext = false;
// The row on top of the three BiS pages, as the build puts it in (gnav.bis_pages at <!--BIS-PAGES-->).
const ROWS = JSON.parse(spawnSync(PY, ['-c', 'import json,gnav;print(json.dumps({p:gnav.bis_pages(p) for p in ["bis-quick.html","bis-compare.html","bis-sources.html"]}))'], { cwd: ROOT, encoding: 'utf8' }).stdout);
// ownHold: 'hold' keeps bis-own/*.json back until ownRelease() (the site's own sets arriving late); 'fail' answers 500.
let ownHold = '', ownHeld = [];
const ownRelease = () => { const h = ownHeld; ownHeld = []; for (const f of h) f(); };
// A duty whose 本站建議 file is served with 開荒 taken off every tier (every real file has some since bis-calc engine 5).
let noProg = '';
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    // /__slow-next: the next bis-compare.js (the worker loading it, on a slow phone) answers after 4.5 s.
    if (p === '/__slow-next') { slowNext = true; res.writeHead(204); res.end(); return; }
    const file = resolve(SERVE, '.' + p);
    if (!file.startsWith(SERVE + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (noProg && p.startsWith('/bis-own/' + noProg + '.')) {
      const o = JSON.parse(body.toString('utf8'));
      for (const j of Object.values(o.jobs || o)) for (const t of j.tiers || []) for (const k of ['p', 'ps', 'pk', 'pw', 'pu', 'pn']) delete t[k];
      body = Buffer.from(JSON.stringify(o));
    }
    if (p.startsWith('/bis-own/') && ownHold === 'fail') { res.writeHead(500); res.end(); return; }
    if (p.startsWith('/bis-own/') && ownHold === 'hold') { const b = body; ownHeld.push(() => { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); res.end(b); }); return; }
    if (p === '/bis-compare.js' && slowNext) { slowNext = false; const b = body; setTimeout(() => { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); res.end(b); }, 4500); return; }
    if (p === '/bis-compare.html' || p === '/bis-quick.html' || p === '/bis-sources.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json').replace('<!--BIS-PAGES-->', ROWS[p.slice(1)]));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

// ---- browser (one headless profile of its own; each lane its own browser context, like separate people)
const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-left-keep: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const B = `http://127.0.0.1:${port}/`;
const profile = mkdtempSync(join(tmpdir(), 'rn-left-keep-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1366,900',
  ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
let ws;
for (let i = 0; i < 150 && !ws; i++) { try { const [p, path] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'); ws = new WebSocket(`ws://127.0.0.1:${p.trim()}${path.trim()}`); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }); } catch { ws = null; await sleep(100); } }
if (!ws) { try { chrome.kill(); } catch {} server.close(); throw new Error('瀏覽器沒有啟動'); }
let seq = 0; const pend = new Map(), pageErr = [], navErr = [];
ws.onmessage = e => {
  const m = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString());
  if (m.id && pend.has(m.id)) { const { a, b } = pend.get(m.id); pend.delete(m.id); m.error ? b(new Error(m.error.message)) : a(m.result); }
  else if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId).catch(() => {});
  else if (m.method === 'Runtime.exceptionThrown') pageErr.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) || m.params.exceptionDetails.text);
  else if (m.method === 'Fetch.requestPaused') {
    const u = new URL(m.params.request.url), ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:' || (process.env.ICONS === 'online' && u.hostname === 'v2.xivapi.com');
    send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId: m.params.requestId } : { requestId: m.params.requestId, errorReason: 'BlockedByClient' }, m.sessionId).catch(() => {});
  }
};
const send = (method, params = {}, sessionId) => new Promise((a, b) => { const id = ++seq; pend.set(id, { a, b }); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const CT = [['cruiser', 'WAR'], ['tea', 'WAR'], ['tea', 'WHM']], key = (d, j) => d + '.' + j;
// Page helpers, put in before each page's own scripts.
const HELP = `window.__f={
 sig:b=>b&&Array.isArray(b.p)&&b.p.length?JSON.stringify(b.p.slice().sort((a,b)=>a[0]-b[0])):null,
 js:k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}},
 deep(o,out=[]){if(o&&typeof o==='object'){if(Array.isArray(o.p)&&o.d&&o.j){const s=__f.sig(o);if(s)out.push(s)}else for(const k in o)__f.deep(o[k],out)}return out},
 vis:s=>[...document.querySelectorAll(s)].find(e=>e.checkVisibility()&&!e.disabled),
 click(s){const b=__f.vis(s);if(!b)return false;b.click();return true},
 fake(a){const real=document.querySelector('[data-src],[data-act]');if(!real)return false;const b=document.createElement('button');Object.assign(b.dataset,a);real.parentNode.appendChild(b);b.click();b.remove();return true},
 read(){const o={L:{},mine:{},saved:[]};for(const [d,j] of ${JSON.stringify(CT)}){const k=d+'.'+j,x=__f.js('rn.biscmp.sets.'+k);o.L[k]=x?.L?{s:__f.sig(x.L.build),kind:x.L.kind,name:x.L.name}:null;o.mine[j]=__f.sig(__f.js('rn.bisquick.mine.'+j))}
  o.saved=[...__f.deep(__f.js('rn.bischeck.builds.v1')),...__f.deep(__f.js('rn.bischeck.drafts.v1')),...__f.deep(__f.js('rn.bis.team-return:T1'))];
  const h=/bis-compare/.test(location.pathname)&&window.BisCompareHost?.state?.();if(h){o.at=h.duty+'.'+h.job;o.scr=h.L?__f.sig(BisCompareHost.model.toBuild(h.ctx,h.L.pieces,'x')):null;o.sto=o.L[o.at]?.s||null;o.L[o.at]=h.L?{s:o.scr,kind:h.L.kind,name:h.L.name}:null}else if(window.BisQuick){const q=BisQuick.state();o.at=q.duty+'.'+q.job}
  o.old=!!__f.vis('.oldleft');o.page=location.pathname.slice(1);return o},
 tiers(d,j){return RNBisOwn.duties[d].jobs[j].tiers},
 set(d,j,i,v){const t=__f.tiers(d,j),x=t[i%t.length];return Array.isArray(x[v])?x[v]:x.g},
 build(d,j,p){const H=BisCompareHost,c=H.core.context({duty:d,job:j}),h=c.hydrateBuild({v:1,tv:H.core.TC_PATCH,d,j,n:'x',g:'author',r:'',c:'',p});return {c,pieces:h.pieces,b:H.model.toBuild(c,h.pieces,'帶來的')}}
};`;
// One person: a browser context of their own with tabs; w×h the screen.
async function person(w, h) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const me = { tabs: [], cur: null };
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, me.cur.sessionId); if (r.exceptionDetails) throw new Error(x.slice(0, 140) + ' :: ' + r.exceptionDetails.exception?.description?.slice(0, 300)); return r.result.value; };
  const ready = async () => { for (let i = 0; i < 400; i++) { let ok = false; try { ok = await ev(`!window.__left&&document.readyState==='complete'&&!document.getElementById('bisLoad')&&(()=>{const s=(window.BisCompareHost&&/bis-compare/.test(location.pathname)?BisCompareHost.state():window.BisQuick?.state());return !!s&&(!window.RNBisOwn||!!RNBisOwn.duties?.[s.duty])})()`); } catch {} if (ok) { await sleep(60); return; } await sleep(40); } throw new Error('頁面沒有就緒 ' + await ev('location.href')); };
  // A navigation the browser itself fails (seen once at start-up: chrome-error, all tabs at once) is tried again, up to 3 times.
  const go = async u => {
    for (let t = 0; ; t++) {
      try { await ev('window.__left=1'); } catch {}
      const r = await send('Page.navigate', { url: B + u }, me.cur.sessionId);
      if (r.errorText && t < 3) { navErr.push(r.errorText); await sleep(500); continue; }
      if (!r.loaderId) await send('Page.reload', {}, me.cur.sessionId);
      return ready();
    }
  };
  const open = async u => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId }); const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Page.enable', {}, sessionId); await send('Runtime.enable', {}, sessionId); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }, sessionId);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: HELP }, sessionId);
    const t = { targetId, sessionId }; me.tabs.push(t); me.cur = t; await go(u); return t;
  };
  const close = async t => { me.tabs = me.tabs.filter(x => x !== t); await send('Target.closeTarget', { targetId: t.targetId }); };
  const left = async f => { await ev('window.__left=1'); const r = await f(); await sleep(120); if (r === false) await ev('window.__left=0'); await ready(); return r; };
  const newTab = async (u, keep) => { const old = me.cur; await open(u); if (!keep && old) await close(old); };
  const done = () => send('Target.disposeBrowserContext', { browserContextId });
  return Object.assign(me, { ev, go, open, newTab, left, done, ready });
}
const cmpU = (d, j, x = '') => `bis-compare.html?duty=${d}&job=${j}${x}`;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); };

// ---- A random walk over the three BiS pages (arch launch12 fuzz.mjs): a left side never saved must stay where the user can
// get it back (the left side, 我的配裝 or its unsaved edits, or what the team page got back), unless the user replaced it
// themself; the team page opened without a set shows the member's own set; the screen shows the stored left side.
const all = { steps: 0, viol: [], team: [], ops: {} };
async function lane(n, seed, steps, w, h) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], log = [];
  const P = await person(w, h); const { ev, go, newTab, left } = P;
  await P.open(cmpU(...CT[0]));
  const code = async (d, j, i, v) => ev(`(async()=>{await RNBisOwn.load('${d}');const x=__f.build('${d}','${j}',__f.set('${d}','${j}',${i},'${v}'));return BisCompareHost.core.buildCode(x.b)})()`);
  const V = () => pick(['g', 'b', 'p']), I = () => Math.floor(R() * 4);
  // [name, weight, 1: the user replaces the left side here (what was there is let go; a link carrying a set for the left
  // side counts: the person opened it to put that set there, as in 第 11 批), fn]
  const C = (d, j) => [
    ['換一格', 3, 1, async () => { const i = I(), v = V(), r = R(); return ev(`(()=>{const s=BisCompareHost.state();if(!s.L)return false;const c=s.ctx,w=__f.set('${d}','${j}',${i},'${v}').filter(p=>{const k=c.slots[p[0]];return k&&p[0]>0&&s.L.pieces[k]?.gear?.id!==p[1]});if(!w.length)return false;const p=w[Math.floor(${r}*w.length)];return __f.fake({sd:'L',k:c.slots[p[0]],gear:p[1]})})()`); }],
    ['放推薦配裝', 2, 1, () => ev(`(()=>{const n=__f.tiers('${d}','${j}').length;return __f.fake({sd:'L',own:(${I()}%n)+':${V()}'})})()`)],
    ['複製右邊', 1, 1, () => ev(`(()=>{if(!BisCompareHost.state().R)return false;return __f.fake({sd:'L',src:'copyOther'})})()`)],
    ['清空左邊', 1, 1, () => ev(`__f.click('[data-act=clear][data-sd=L]')`)],
    ['左右互換', .6, 1, () => ev(`__f.click('[data-act=swap]')`)],
    ['上一步', 2, 1, () => ev(`__f.click('[data-act=undo]')`)],
    ['改放我的裝備', 1.5, 1, () => ev(`__f.click('[data-act=oldMine]')`)],
    ['清空上次留下的', .8, 1, () => ev(`__f.click('[data-act=oldClear]')`)],
    ['存成一套', .8, 0, async () => { const a = await ev(`__f.click('[data-act=saveNew][data-sd=L]')`); if (!a) return false; await sleep(30); return ev(`__f.click('[data-act=nameGo][data-sd=L]')`); }],
    ['讀截圖到左邊', 1.5, 1, () => ev(`(()=>{const x=__f.build('${d}','${j}',__f.set('${d}','${j}',${I()},'${V()}'));return BisCompareHost.put('L',x.pieces,'')!==false})()`)],
    ['重新整理', 2, 0, () => go(cmpU(d, j)).then(() => true)],
    ['開新分頁', 2, 0, () => newTab(cmpU(d, j)).then(() => true)],
    ['開新分頁（沒指定副本）', 1, 0, () => newTab('bis-compare.html').then(() => true)],
    ['點「我該換什麼」', 3.5, 0, () => left(() => ev(`__f.click('nav.bis-pages a[data-page="bis-quick.html"]')`))],
    ['換副本或職業', 2.5, 0, async () => { const o = CT.filter(c => key(...c) !== key(d, j)), [a, b] = pick(o); await ev(`(()=>{for(const [act,v] of [['duty','${a}'],['job','${b}']]){const s=[...document.querySelectorAll('select[data-act='+act+']')].find(e=>e.checkVisibility());if(s&&s.value!==v){s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))}}})()`); await P.ready(); return true; }],
    ['固定團打開', 2.5, 0, () => newTab(cmpU('cruiser', 'WAR', '&teamGear=T1')).then(() => true)],
    ['固定團打開（帶配裝碼）', .7, 1, async () => newTab(cmpU('cruiser', 'WAR', '&teamGear=T1') + '#rn-bis=' + await code('cruiser', 'WAR', I(), V())).then(() => true)],
    ['存回固定團', .8, 0, () => ev(`__f.click('[data-act=teamSave]')`)],
    ['分享連結放右邊', .6, 0, async () => newTab(`bis-compare.html#put=R&rn-bis=` + await code(d, j, I(), V())).then(() => true)],
    ['分享連結放左邊', .6, 1, async () => newTab(`bis-compare.html#put=L&rn-bis=` + await code(d, j, I(), V())).then(() => true)],
    ['舊連結帶配裝碼', .5, 1, async () => newTab(cmpU(d, j) + '#rn-bis=' + await code(d, j, I(), V())).then(() => true)],
    ['分頁裡直接開「我該換什麼」', .8, 0, () => go(`bis-quick.html?duty=${d}&job=${j}`).then(() => true)]];
  const wait = () => ev(`(async()=>{for(let i=0;i<80;i++){const q=BisQuick.state();if(!q.full||!q.target?.deciding)return;await new Promise(r=>setTimeout(r,50))}})()`);
  const Q = (d, j) => [
    ['點「逐格比較」分頁', 4, 0, async () => { await wait(); return left(() => ev(`__f.click('nav.bis-pages a[data-page="bis-compare.html"]')`)); }],
    ['按「逐格比較這兩套」', 2, 1, async () => { await wait(); return left(() => ev(`__f.click('#bqToCmp')`)); }],
    ['改用你的截圖裝備', 3, 0, () => ev(`__f.click('[data-bq=dropcmp]')`)],
    ['在「我該換什麼」讀新截圖', 1.5, 0, async () => { const i = I(), v = V(); await ev(`(()=>{const p=__f.set('${d}','${j}',${i},'${v}'),q=BisQuick,c=q.core.context({duty:'${d}',job:'${j}'}),h=c.hydrateBuild({v:1,tv:q.core.TC_PATCH,d:'${d}',j:'${j}',n:'x',g:'author',r:'',c:'',p});localStorage.setItem('rn.bisquick.mine.${j}',JSON.stringify({...q.M.toBuild(c,h.pieces,'截圖裝備'),at:Date.now()}))})()`); await go(`bis-quick.html?duty=${d}&job=${j}`); return true; }],
    ['刪除截圖裝備', .4, 0, () => ev(`__f.click('[data-bq=dropmine]')`)],
    ['開新分頁', .7, 0, () => newTab(cmpU(d, j)).then(() => true)]];
  const owe = Object.fromEntries(CT.map(c => [key(...c), new Map()])), user = {}, shots = { WAR: new Set(), WHM: new Set() }, isMine = (o, k, s) => s === o.mine[k.split('.')[1]];
  let o = await ev('__f.read()');
  for (let n2 = 0; n2 < steps;) {
    if (!o.at || !owe[o.at]) { await go(cmpU(...CT[0])); o = await ev('__f.read()'); continue; }
    const [d, j] = o.at.split('.'), ops = (o.page === 'bis-quick.html' ? Q : C)(d, j), sum = ops.reduce((s, x) => s + x[1], 0); let r = R() * sum; const op = ops.find(x => (r -= x[1]) < 0) || ops[0];
    const b = o, did = await op[3](); if (did === false) continue;
    await sleep(30); o = await ev('__f.read()'); n2++; all.steps++; all.ops[op[0]] = (all.ops[op[0]] || 0) + 1;
    log.push(`${op[0]}〔${o.at}｜左 ${o.L[o.at]?.kind || '空'}${isMine(o, o.at, o.L[o.at]?.s) ? '=截圖' : ''}${o.old ? '｜上次留下的' : ''}〕`);
    for (const x in shots) if (o.mine[x]) shots[x].add(o.mine[x]);
    // (a link opens its own duty + job: the left side let go is the one that was there)
    if (op[2] === 1) for (const k of new Set([b.at, o.at])) { const s = owe[k] && b.L[k]?.s; if (s) owe[k].delete(s); }
    for (const k in owe) for (const [s, wv] of owe[k]) { if (o.L[k]?.s === s || o.saved.includes(s)) continue; owe[k].delete(s); all.viol.push({ lane: n, w, step: n2, op: op[0], ctx: k, was: wv.kind, log: log.slice(-7) }); }
    if (op[0] === '固定團打開') { const u = user['cruiser.WAR']; if (u?.s && o.L['cruiser.WAR']?.s !== u.s) all.team.push({ lane: n, w, step: n2, had: u.kind, now: o.L['cruiser.WAR']?.kind || '空', log: log.slice(-7) }); }
    if (o.at === 'cruiser.WAR' && o.page === 'bis-compare.html') { const x = o.L[o.at]; user[o.at] = x?.s ? { s: x.s, kind: x.kind } : null; }
    for (const k in user) if (user[k] && shots[k.split('.')[1]].has(user[k].s) && !isMine(o, k, user[k].s)) user[k] = null;
    if (o.page === 'bis-compare.html' && (o.scr || null) !== o.sto && !isMine(o, o.at, o.scr)) all.viol.push({ lane: n, w, step: n2, op: op[0], why: '畫面的左邊和存的不一樣', log: log.slice(-4) });
    for (const k in owe) { const x = o.L[k]; if (x?.s && !shots[k.split('.')[1]].has(x.s) && !owe[k].has(x.s)) owe[k].set(x.s, { kind: x.kind }); }
  }
  await P.done();
}

// ---- Fixed steps (arch launch12 repro12.mjs and the cases of 企劃's 定案), at one screen size.
async function fixed(w, h) {
  const P = await person(w, h); const { ev, go, newTab } = P, tag = w + '：';
  await P.open('bis-compare.html');
  const fresh = () => ev(`Object.keys(localStorage).filter(k=>k.startsWith('rn.')).forEach(k=>localStorage.removeItem(k));sessionStorage.clear();true`);
  const LP = `(()=>{const s=BisCompareHost.state();return s.L?JSON.stringify(BisCompareHost.model.toBuild(s.ctx,s.L.pieces,'x').p):null})()`;
  const stored = (d, j) => ev(`(()=>{const x=JSON.parse(localStorage.getItem('rn.biscmp.sets.${d}.${j}')||'null');return x?.L?JSON.stringify(x.L.build.p):null})()`);
  const mineSave = (d, j, i) => ev(`(async()=>{await RNBisOwn.load('${d}');const x=__f.build('${d}','${j}',__f.set('${d}','${j}',${i},'g'));localStorage.setItem('rn.bisquick.mine.${j}',JSON.stringify({...BisCompareHost.model.toBuild(x.c,x.pieces,'截圖裝備'),at:Date.now()}));return true})()`);
  // one slot changed the way a person picks it (the page's own pickGear)
  const pickOne = (d, j) => ev(`(()=>{const s=BisCompareHost.state(),c=s.ctx;for(const t of __f.tiers('${d}','${j}'))for(const v of ['b','p','g'])if(Array.isArray(t[v]))for(const p of t[v]){const k=c.slots[p[0]];if(p[0]>0&&p[0]<9&&s.L?.pieces[k]&&s.L.pieces[k].gear?.id!==p[1])return __f.fake({sd:'L',k,gear:p[1]})}return false})()`);
  const copyR = () => ev(`__f.fake({sd:'L',src:'copyOther'})`);
  const line = () => ev(`(()=>{const e=__f.vis('.oldleft');return e?e.textContent:''})()`);
  const tabOpen = async u => { await newTab(u); };
  const d = 'tea', j = 'WHM', CU = cmpU(d, j);
  // A. A screenshot on the left with one slot changed: a reload and a new tab keep the change (it went back to the screenshot).
  await fresh(); await go(CU);
  await ev(`(()=>{const x=__f.build('${d}','${j}',__f.set('${d}','${j}',2,'g'));return BisCompareHost.put('L',x.pieces,'')})()`);
  await sleep(200); check(await pickOne(d, j), tag + 'A 換一格（前提）'); await sleep(300);
  const A = await ev(LP);
  await go(CU); check(await ev(LP) === A, tag + 'A 截圖裝備換一格：重新整理後還是改過的');
  await tabOpen(CU); check(await ev(LP) === A, tag + 'A 截圖裝備換一格：開新分頁後還是改過的');
  // B. Team member with a screenshot: their set on the team page, 逐格比較 the ordinary way, the team page again; 存回固定團 saves it.
  await fresh(); await go(cmpU('cruiser', 'WAR')); await mineSave('cruiser', 'WAR', 2);
  const T = cmpU('cruiser', 'WAR', '&teamGear=T1');
  await tabOpen(T); if (await ev('!!BisCompareHost.state().L')) { await ev(`__f.click('[data-act=clear][data-sd=L]')`); await sleep(200); }
  await copyR(); await sleep(300); await pickOne('cruiser', 'WAR'); await sleep(300); const X = await ev(LP);
  await tabOpen(T); check(await ev(LP) === X, tag + 'B 固定團再開：左邊是那套');
  await tabOpen(cmpU('cruiser', 'WAR')); check(await ev(LP) === X, tag + 'B 一般方式開：左邊還是那套（不收、不換成截圖）');
  await tabOpen(T); check(await ev(LP) === X, tag + 'B 再從固定團開：左邊是那套，不是截圖');
  await ev(`__f.click('[data-act=teamSave]')`); await sleep(300);
  check(await ev(`JSON.stringify(JSON.parse(localStorage.getItem('rn.bis.team-return:T1')||'null')?.p||null)`) === X, tag + 'B 存回固定團：存的是畫面上那套');
  // C. 這是上次留下的: a left side not saved, a new tab: it stays, says so; 改放我的裝備 / 上一步; without a screenshot 清空 / 上一步.
  await fresh(); await go(CU); await mineSave(d, j, 1); await copyR(); await sleep(300); await pickOne(d, j); await sleep(300); const Y = await ev(LP);
  await tabOpen(CU);
  check(await ev(LP) === Y, tag + 'C 新分頁：左邊還是上次那套');
  check(/這是上次留下的/.test(await line()) && await ev(`!!__f.vis('[data-act=oldMine]')`), tag + 'C 新分頁：寫「這是上次留下的」，旁邊有改放我的裝備');
  if (process.env.SHOTS) await shot(P, 'old-left-' + w);
  await go(CU); check(await ev(LP) === Y && /這是上次留下的/.test(await line()), tag + 'C 重新整理：一樣');
  await ev(`__f.click('[data-act=oldMine]')`); await sleep(300);
  check(await ev(`!!BisCompareHost.state().L?.mine`), tag + 'C 改放我的裝備：左邊是我的裝備');
  await ev(`__f.click('[data-act=undo]')`); await sleep(300);
  check(await ev(LP) === Y, tag + 'C 上一步：拿回上次那套');
  await ev(`localStorage.removeItem('rn.bisquick.mine.${j}');true`);
  await tabOpen(CU);
  check(await ev(`!!__f.vis('[data-act=oldClear]')&&!__f.vis('[data-act=oldMine]')`), tag + 'C 沒有截圖：旁邊是清空');
  await ev(`__f.click('[data-act=oldClear]')`); await sleep(300); check(!(await ev(LP)), tag + 'C 清空：左邊空了');
  await ev(`__f.click('[data-act=undo]')`); await sleep(300); check(await ev(LP) === Y, tag + 'C 清空後上一步：拿回來');
  // D. 我該換什麼 and back by the tab row: the left side not saved stays; 逐格比較這兩套 puts 我該換什麼's set there (上一步).
  await mineSave(d, j, 2); await go(`bis-quick.html?duty=${d}&job=${j}`);
  await ev(`__f.click('[data-bq=dropcmp]')`); await sleep(200);
  await ev(`(async()=>{for(let i=0;i<200;i++){const q=BisQuick.state();if(q.full&&!q.target?.deciding&&document.querySelector('#nearPlan'))return;await new Promise(r=>setTimeout(r,50))}})()`);
  await P.left(() => ev(`__f.click('nav.bis-pages a[data-page="bis-compare.html"]')`));
  check(await ev(LP) === Y, tag + 'D 上方分頁回來：沒存過的左邊不換');
  await go(`bis-quick.html?duty=${d}&job=${j}`); await ev(`__f.click('[data-bq=dropcmp]')`); await sleep(200);
  await ev(`(async()=>{for(let i=0;i<200;i++){const q=BisQuick.state();if(q.full&&!q.target?.deciding&&document.querySelector('#nearPlan'))return;await new Promise(r=>setTimeout(r,50))}})()`);
  await P.left(() => ev(`__f.click('#bqToCmp')`));
  check(await ev(LP) !== Y, tag + 'D 逐格比較這兩套：左邊換成我該換什麼那套');
  await ev(`__f.click('[data-act=undo]')`); await sleep(300); check(await ev(LP) === Y, tag + 'D 上一步：拿回原本那套');
  // E. Truly empty: 我的裝備 goes there; a first visit without a screenshot stays empty, nothing from 我的配裝 put there.
  await fresh(); await mineSave(d, j, 1); await tabOpen(CU);
  check(await ev(`!!BisCompareHost.state().L?.mine`), tag + 'E 空的左邊：放我的裝備');
  await fresh(); await ev(`(()=>{const B=BisBuilds.create({core:BisCompareHost.core,model:BisCompareHost.model}),x=__f.build('${d}','${j}',__f.set('${d}','${j}',1,'g')),r=B.add(x.b,{force:true});B.setLast('${d}','${j}',r.entry.id);return true})()`);
  await tabOpen(CU); check(!(await ev(LP)), tag + 'E 沒有截圖、我的配裝有一套：左邊空著');
  // F. Old 收起來 data (these versions were local only): read, nothing breaks, the left side is as stored.
  await fresh(); await go(CU); await copyR(); await sleep(300); const Z = await ev(LP);
  await ev(`localStorage.setItem('rn.biscmp.parked.${d}.${j}',JSON.stringify([{name:'x',build:{v:1,p:[[0,1]]}},null,'壞的']));localStorage.setItem('rn.biscmp.parked.tea.WAR','{壞');true`);
  await tabOpen(CU); check(await ev(LP) === Z, tag + 'F 舊的收起來資料：左邊照存的');
  check(await stored(d, j) === Z, tag + 'F 存的左邊沒變');
  await P.done();
}
async function shot(P, name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, P.cur.sessionId);
  writeFileSync(join(resolve(process.env.SHOTS), name + '.png'), Buffer.from(r.data, 'base64'));
}

try {
  // Fixed seeds: the same steps every run. Lanes 0–2 at 1366, 3–4 at 375.
  const SEED = +(process.env.SEED || 12), STEPS = +(process.env.STEPS || 60);
  const lanes = [0, 1, 2, 3, 4].map(i => lane(i, SEED * 1000 + i, STEPS, i < 3 ? 1366 : 375, i < 3 ? 900 : 812));
  const rs = await Promise.allSettled([...lanes, fixed(1366, 900), fixed(375, 812)]);
  for (const r of rs) if (r.status === 'rejected') failures.push('跑到一半出錯：' + String(r.reason?.stack || r.reason).slice(0, 400));
  for (const v of all.viol) failures.push('隨機第 ' + v.lane + ' 條（' + v.w + '）第 ' + v.step + ' 步「' + v.op + '」：' + (v.why || v.ctx + ' 沒存過的左邊（' + v.was + '）不見了') + '\n    ' + v.log.join('\n    '));
  for (const v of all.team) failures.push('隨機第 ' + v.lane + ' 條（' + v.w + '）第 ' + v.step + ' 步：固定團左邊原本是 ' + v.had + '，打開變成 ' + v.now + '\n    ' + v.log.join('\n    '));
  for (const e of new Set(pageErr)) failures.push('頁面錯誤：' + e);
} finally { try { chrome.kill(); } catch {} server.close(); await sleep(300); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
const sec = Math.round((Date.now() - t0) / 1000);
if (navErr.length) console.log('bis-left-keep: 瀏覽器導覽失敗後重試 ' + navErr.length + ' 次：' + [...new Set(navErr)].join('、'));
if (failures.length) { console.error('bis-left-keep: FAIL（' + failures.length + ' 項，' + sec + ' 秒）\n' + failures.slice(0, 12).join('\n')); process.exit(1); }
console.log('bis-left-keep: ok（隨機 ' + all.steps + ' 步、5 條、1366／375；固定步驟 1366／375；' + sec + ' 秒）');
process.exit(0);
