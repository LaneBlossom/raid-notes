// BiS v2 comparator in a real browser, at phone width (375) and desktop width (1366):
// - 貼配裝碼 → 帶入 works at both widths (the desktop rows and the phone panes are both drawn, one hidden; the page
//   once read the hidden, empty copy of the paste box on phones and always said 讀不出這段配裝碼).
// - No id is on the page twice, in the states that draw a panel in both layouts: paste box, gear list (推薦／全部),
//   weapon detail with the 光武配點 editor, and the 目標 GCD box of an empty side.
// - 目標 GCD: the value in the box on screen is the one used.
// - 套用食物 switch: off greys the food list and keeps the choice; 清空這一邊 (trash) then 復原 in the same place.
// - 已改 N 件 is the number of slots that differ from the set as it came in: change one, copy it back, it is gone.
// - 「食物」stays on one line and the food list and switch do not overlap (375 and 1366).
// - Phones: the viewed side's actions are pinned (⇥ reachable and 44px however far the list scrolls, one per side); the
//   slot sheet has a 44px 關閉, names the slot and side, fits the screen, keeps the row in sight, closes on a tap outside.
// - Phones: the pinned area is at most half the window, collapsed and expanded; the full summary and 展開暴擊… scroll.
// - The diff colours (--rn-diff-*) keep text at 4.5:1 or more; the thin lines (--rn-line-*) are 3:1 or more against
//   their cell and their track, in light and dark and every skin.
// - 把這套全部套到… sits in each head; panel values and 單擊傷害・GCD・出手速度 are mirrored thin lines (4-6px), the
//   top three on a zoomed scale (±5%, GCD ±0.05 s); GCD's colour and 快／慢 follow faster/slower.
// Headless Chrome or Edge (CHROME_PATH to choose); only this local server is reachable. Data: the same packed file
// assemble.py writes (bis-data.<hash>.json), built here from bis-check.html's blocks.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/bis-data.test.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(dataFile); return; }
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (p === '/bis-compare.html') body = Buffer.from(body.toString('utf8').replace('<!--BIS-DATA-->', 'bis-data.test.json'));
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chromePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!chromePath) { console.error('bis-compare-ui: 找不到 Chrome／Edge（可設 CHROME_PATH）'); server.close(); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'rn-bis-ui-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-sync', '--mute-audio', '--window-size=1400,1000', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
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
  on('Fetch.requestPaused', ({ requestId, request }) => {
    const u = new URL(request.url);
    const ok = (u.hostname === '127.0.0.1' && u.port === String(port)) || u.protocol === 'data:' || u.protocol === 'blob:';
    send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId } : { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  const pageErrors = [];
  on('Runtime.exceptionThrown', p => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await send('Page.enable');
  await send('Runtime.enable');
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 120000 });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const url = `http://127.0.0.1:${port}/bis-compare.html?duty=tea&job=PLD`;

  // Runs in the page: drive the comparator through its own buttons (only ones on screen), report what happened.
  const SCRIPT = `(async()=>{
    const W=t=>new Promise(r=>setTimeout(r,t||250));
    const vis=s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length);
    const dups=()=>{const m={};for(const e of document.querySelectorAll('[id]'))m[e.id]=(m[e.id]||0)+1;return Object.keys(m).filter(k=>m[k]>1)};
    const seen={};const note=s=>{const d=dups();if(d.length)seen[s]=d};
    const side=sd=>vis(sd==='L'?'#heads>*:first-child, #p0 .paneh':'#heads>*:last-child, #p1 .paneh').map(e=>e.innerText).join(' ');
    // A source for one side: the source buttons of an empty side, else the side's 換來源 menu, else its 這套 menu.
    // Phones show the menus of the side being looked at only, so look at that side first.
    const src=async(sd,txt)=>{if(document.body.classList.contains('mobile')){const p=vis('[data-side="'+(sd==='L'?0:1)+'"]')[0];if(p&&p.getAttribute('aria-pressed')!=='true'){p.click();await W(400)}}let b=vis('[data-src][data-sd="'+sd+'"]').find(x=>x.textContent.trim().startsWith(txt));
      if(!b){vis('[data-menu="'+sd+'"]')[0]?.click();await W();b=vis('.menu button').find(x=>x.textContent.trim().startsWith(txt))}
      if(!b){document.body.click();await W(100);vis('[data-setmenu="'+sd+'"]')[0]?.click();await W();b=vis('.menu button').find(x=>x.textContent.trim().startsWith(txt))}
      if(!b)throw new Error(sd+' 邊找不到「'+txt+'」');b.click();await W()};
    const show=async i=>{const s=vis('[data-side="'+i+'"]')[0];if(s){s.click();await W(400)}};
    const out={mobile:document.body.classList.contains('mobile')};
    // Left: a built-in set (本站建議配裝 for 絕亞, a table of GCD rows: the first row's 畢業); copy its build code.
    await src('L','本站建議配裝');out.ownRows=vis('.panelbox .otier').length;out.ownRef=vis('.panelbox .own-ref summary')[0]?.textContent||'';
    // 畢業／開荒／平衡 cells: nothing sticks out of its cell, and no text is cut into lines of a character or two.
    out.ovCells=vis('.panelbox .ov').length;
    out.ovBad=vis('.panelbox .ov').flatMap(b=>{const r=b.getBoundingClientRect(),bad=[];
      for(const c of b.children){const cr=c.getBoundingClientRect(),cs=getComputedStyle(c);
        if(cr.right>r.right+1||cr.left<r.left-1||c.scrollWidth>c.clientWidth+1)bad.push('sticks out: '+c.textContent);
        const lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.4,lines=Math.max(1,Math.round(cr.height/lh)),n=[...c.textContent].length;
        if(lines>1&&n/lines<4)bad.push(lines+' lines for '+n+' characters: '+c.textContent)}
      return bad});
    vis('.panelbox [data-own]')[0].click();await W(400);out.ownName=window.BisCompareHost.state().L?.name||'';
    let code='';const keepClip=navigator.clipboard;try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{code=t}}})}catch(e){}
    await src('L','複製配裝碼');
    out.code=code.slice(0,7);
    // Right is empty: its 目標 GCD box is drawn in both layouts.
    await show(1);note('goal');
    const g=vis('.goal select')[0];out.goalBox=!!g;
    if(g){const pick=g.options[Math.min(3,g.options.length-1)].value;g.value=pick;g.dispatchEvent(new Event('change',{bubbles:true}));await W();
      vis('[data-act=gen]')[0].click();for(let i=0;i<60&&/配裝中/.test(document.body.innerText);i++)await W(250);await W(300);
      out.goalWant=pick;out.goalGot=(side('R').match(/\\d\\.\\d\\d/g)||[]).includes(pick)||(document.getElementById('cmpLive').textContent+side('R')).includes(pick);
      vis('[data-act=undo]')[0]?.click();await W(400)}
    // Gear list and weapon detail (with the relic editor) on the left.
    await show(0);
    const weapon=()=>vis('.sb, #desk [data-sel]').find(x=>x.textContent.includes('武器'));
    weapon()?.click();await W(400);if(!vis('[data-relic-s],[data-relic-o]').length){weapon()?.click();await W(400)}  // desktop rows toggle
    note('detail');
    out.relic=vis('[data-relic-s],[data-relic-o]').length;
    vis('button').find(x=>x.textContent.trim()==='換這件')?.click();await W(500);note('picker');
    vis('[data-pview]').find(x=>x.getAttribute('aria-pressed')!=='true')?.click();await W(400);note('pickerAll');
    out.pickQ=vis('.picker input[type=search]').length;out.focusOnScreen=!!document.activeElement&&document.activeElement.getClientRects().length>0;
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await W();
    // Right: 貼配裝碼 → 帶入右邊.
    await show(1);await src('R','貼配裝碼');note('paste');
    const box=vis('.panelbox textarea')[0];if(!box)throw new Error('看不到貼上框');
    box.value=code;box.dispatchEvent(new Event('input',{bubbles:true}));
    vis('[data-act=pasteGo]')[0].click();await W(500);
    out.pasteMsg=(vis('.panelbox .msg')[0]||{}).textContent||'';
    out.right=side('R');
    // 套用食物: off keeps the chosen food but greys the list; on again.
    const fs=()=>vis('[data-act=food]')[0];out.foodOn0=fs()?.getAttribute('aria-checked');fs()?.click();await W();
    out.foodOff=fs()?.getAttribute('aria-checked');out.foodSelDisabled=!!vis('.food select')[0]?.disabled;fs()?.click();await W();out.foodOn1=fs()?.getAttribute('aria-checked');
    // 清空這一邊 → 已清空右邊 … 復原 in the head → the set is back.
    const rName=side('R');vis('[data-act=clear][data-sd=R]')[0]?.click();await W(300);
    out.clearedText=vis('.cleared').map(e=>e.innerText).join(' ');out.focusUnclear=document.activeElement?.classList.contains('undoB');
    vis('.undoB')[0]?.click();await W(300);out.restored=side('R')===rName;
    // 把這套全部套到…: one icon button in each head (the big buttons under the table are gone).
    // Phones show only the viewed side's actions (pinned under the 左／右 switcher): look at each side in turn.
    const lab=b=>b.getAttribute('aria-label').replace(/（.*）/,'');
    if(out.mobile){out.allBtns=[];for(const i of [0,1]){await show(i);out.allBtns.push(...vis('[data-act=allR][data-sd=L],[data-act=allL][data-sd=R]').map(lab));
      out['allCount'+i]=vis('[data-act=allR],[data-act=allL]').length;out['paneTools'+i]=vis('.pane .paneh .htools, .pane .paneh [data-act^=all]').length}}
    else out.allBtns=vis('[data-act=allR][data-sd=L],[data-act=allL][data-sd=R]').map(lab);
    out.oldBig=vis('#bar [data-act=allL],#bar [data-act=allR]').length;
    // Desktop heads keep their buttons on one row; phones put 縮成一行 in the pinned summary's own title row.
    out.headRows=vis('#heads .htools').map(t=>new Set([...t.querySelectorAll(':scope>button')].map(b=>Math.round(b.getBoundingClientRect().top))).size);
    // Phones: the pinned area (.mtop) is at most half the window, collapsed and with 暴擊、直擊與面板值 open (that table
    // scrolls with the page instead); the open/close button is not pinned and there is one of it.
    if(out.mobile){const ph=()=>{const m=document.querySelector('.mtop');scrollTo(0,0);return m.getBoundingClientRect().height};out.pin={};
      {const t0=vis('[data-act=ext]')[0];if(t0?.getAttribute('aria-expanded')==='true'){t0.click();await W(400)}}
      out.pin.closed=ph();const tg=vis('[data-act=ext]');out.pin.toggles=tg.length;out.pin.togPinned=vis('.mtop [data-act=ext]').length;
      if(tg[0]?.getAttribute('aria-expanded')!=='true'){tg[0]?.click();await W(400)}
      scrollBy(0,900);await W(400);out.pin.open=document.querySelector('.mtop').getBoundingClientRect().height;out.pin.extPinned=vis('.mtop tr.ext').length;out.pin.extRows=vis('#msum tr.ext.st').length;
      out.pin.vh=innerHeight;out.pin.miniBtn=vis('[data-act=mini]').length;scrollTo(0,0);await W(200)}
    // Panel values: mirrored bars, the middle says 我－目標 in words.
    const ex=vis('[data-act=ext]')[0];if(ex?.getAttribute('aria-expanded')==='false'){ex.click();await W()}
    out.mbars=vis('tr.st .mbar').length;out.lineH=Math.max(...vis('tr.st .mbar>i, tr.key .mbar>i').map(i=>i.getBoundingClientRect().height));
    out.keyBars=vis('tr.key .mbar.kb').length;out.keyScale=vis('tr.keyscale').map(e=>e.textContent).join('');
    out.gcdTone=(()=>{const r=vis('tr.key.gcdrow')[0];if(!r)return null;const i=r.querySelector('td.l .mbar>i'),t=r.querySelector('td.dd').textContent;const lm=r.querySelector('td.l').textContent.match(/\\d\\.\\d\\d/),rm=r.querySelector('td.r').textContent.match(/\\d\\.\\d\\d/);if(!i||!lm||!rm)return {missing:true,l:r.querySelector('td.l').textContent,r:r.querySelector('td.r').textContent};const L=+lm[0],R=+rm[0];return {cls:i.className,word:t.trim(),slower:L>R,faster:L<R}})();
    out.oldBars=document.querySelectorAll('.bui-dv').length;out.stMid=vis('tr.st td.dd').map(e=>e.textContent.trim()).filter(t=>!/^(＝ 一樣|[▲▼] [多少] [\\d,]+)$/.test(t));
    // Diff colours (text on --rn-diff-*) and the thin lines (--rn-line-* against the cell) in both themes.
    const lum=c=>{const m=c.match(/[\\d.]+/g).map(Number),v=c.startsWith('color(')?m.slice(0,3).map(x=>x*255):m.slice(0,3);return v.map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)};
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const keepTheme=document.documentElement.dataset.theme;out.contrast={};
    const keepCs=document.documentElement.style.colorScheme,keepSkin=document.documentElement.dataset.skin;out.lineContrast={};
    // Colour parts (rgb()/rgba()/color(srgb …)) and the colour actually under an element: its own and its ancestors'
    // backgrounds laid over each other, from the page (Canvas) up.
    const parts=c=>{const m=c.match(/[\\d.]+/g).map(Number);if(c.startsWith('color('))return [m[0]*255,m[1]*255,m[2]*255,m.length>3?m[3]:1];return [m[0],m[1],m[2],m.length>3?m[3]:1]};
    const under=el=>{const layers=[];for(let e=el;e;e=e.parentElement)layers.push(parts(getComputedStyle(e).backgroundColor));let c=document.documentElement.style.colorScheme==='dark'?[0,0,0]:[255,255,255];
     for(const l of layers.reverse())c=c.map((x,i)=>x*(1-l[3])+l[i]*l[3]);return 'rgb('+c.join(',')+')'};
    for(const th of ['light','dark']){document.documentElement.dataset.theme=th;document.documentElement.style.colorScheme=th;for(const v of ['--rn-diff-bg','--rn-diff-strong']){const e=document.createElement('span');e.style.cssText='background:var('+v+');color:var(--text)';e.textContent='x';(document.querySelector('#bisCompare')||document.body).appendChild(e);const cs=getComputedStyle(e);out.contrast[th+v]=+ratio(cs.color,cs.backgroundColor).toFixed(2);e.remove()}
     // The thin lines are graphics: 3:1 or more against the cell they sit in and against their own track, in every skin.
     for(const sk of ['crystal','future','pixel']){document.documentElement.dataset.skin=sk;const cell=vis('tr.st td.l')[0],bg=under(cell),track=parts(getComputedStyle(vis('tr.st .mbar')[0],'::before').backgroundColor),b0=parts(bg),trackOn='rgb('+b0.slice(0,3).map((x,i)=>x*(1-track[3])+track[i]*track[3]).join(',')+')';
      for(const v of ['--rn-line-under','--rn-line-ok','--rn-line-target']){const e=document.createElement('i');e.style.cssText='background:var('+v+')';cell.appendChild(e);const c=getComputedStyle(e).backgroundColor;e.remove();
       out.lineContrast[th+'/'+sk+v]=+Math.min(ratio(c,bg),ratio(c,trackOn)).toFixed(2)}}}
    if(keepSkin)document.documentElement.dataset.skin=keepSkin;else delete document.documentElement.dataset.skin;
    document.documentElement.style.colorScheme=keepCs;if(keepTheme)document.documentElement.dataset.theme=keepTheme;else delete document.documentElement.dataset.theme;
    // Both sides set (materia dots in both phone panes): nothing may widen the page past the screen.
    const onlyBox=vis('input[type=checkbox][data-act=only]')[0];if(onlyBox?.checked){onlyBox.click();await W(400)}
    await W(300);out.layoutW=innerWidth;out.screenW=document.documentElement.clientWidth;out.docW=document.documentElement.scrollWidth;out.dotsSr=document.querySelectorAll('.dots .sr, .mcs .mc').length;
    // 已改 N 件 counts slots that differ from the set as it came in: R = L's code, change one piece (1), copy all of L
    // back with ⇥ (the sides are the same: nothing shown), 復原 (1 again).
    await src('L','複製配裝碼');await show(1);await src('R','貼配裝碼');
    {const b=vis('.panelbox textarea')[0];b.value=code;b.dispatchEvent(new Event('input',{bubbles:true}));vis('[data-act=pasteGo]')[0].click();await W(500)}
    const modR=()=>{const h=document.querySelector('#heads>*:last-child .mod, #p1 .paneh .mod');return h?h.textContent:''};
    {const H=window.BisCompareHost,st=H.state(),cx=st.ctx,k=cx.slots.find(k=>st.R.pieces[k]?.gear&&cx.catalog.some(x=>x.slot===st.R.pieces[k].gear.slot&&x.id!==st.R.pieces[k].gear.id&&!x.custom));
     const g=st.R.pieces[k].gear,alt=cx.catalog.find(x=>x.slot===g.slot&&x.id!==g.id&&!x.custom);
     out.editKind=st.R.kind;out.modStart=modR();H.setPieces('R',{[k]:{gear:alt,melds:[],choice:''}},'測試換一件');await W(300);out.modOne=modR();
     const all=vis('[data-act=allR]')[0]||document.querySelector('[data-act=allR]');all.click();await W(400);out.modBack=modR();out.sameAfter=!document.querySelector('[data-act=allR]:not([disabled])');
     out.appliedUndo=vis('.undoB:not([disabled])').length>0;
     vis('.undoB')[0].click();await W(400);out.modUndo=modR()}
    // 食物 stays on one line; the food list and the 套用食物 switch do not overlap.
    {const fl=vis('.food .fl')[0],sel=vis('.food select')[0],sw=vis('.food [role=switch]')[0];
     const fr=fl?.getBoundingClientRect(),a=sel?.getBoundingClientRect(),b=sw?.getBoundingClientRect();
     out.foodLabel=fl?{lines:Math.round(fr.height/parseFloat(getComputedStyle(fl).lineHeight||'20')),h:Math.round(fr.height),w:Math.round(fr.width)}:null;
     out.foodOverlap=!!(a&&b&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom);out.foodSelW=a?Math.round(a.width):0;out.foodSwW=b?Math.round(b.width):0}
    // Phones: scrolled far down, the viewed side's ⇥ is still on top (pinned) and 44px; the slot sheet has a 44px 關閉,
    // says the slot and side, stays inside the screen, and a tap outside it closes it.
    if(out.mobile){await show(0);scrollTo(0,0);await W(200);scrollBy(0,900);await W(500);
      const b=vis('[data-act=allR][data-sd=L]')[0],r=b?.getBoundingClientRect(),t=r&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      out.pinnedAll={found:!!b,hit:!!t&&(t===b||b.contains(t)),w:r?Math.round(r.width):0,h:r?Math.round(r.height):0,inPin:!!b?.closest('.mtop')};
      scrollTo(0,0);await W(200);
      const row=vis('#p0 .sb').find(x=>x.dataset.sel);const k=row.dataset.sel;row.click();await W(600);
      const sh=document.getElementById('sheet'),x=sh.querySelector('[data-act=close]'),sr=sh.getBoundingClientRect();
      const cur=vis('.pane .sb[aria-current=true]')[0]?.getBoundingClientRect(),pinB=document.querySelector('.mtop').getBoundingClientRect().bottom;
      out.sheet={open:!sh.hidden,closeW:x?.offsetWidth||0,closeH:x?.offsetHeight||0,closeText:x?.textContent||'',title:sh.querySelector('.sh b')?.textContent||'',slot:k,
        inside:sr.left>=0&&sr.right<=innerWidth+0.5,vw:innerWidth,screenW:document.documentElement.clientWidth,rowSeen:!!cur&&cur.top>=pinB-2&&cur.bottom<=sr.top+2};
      document.querySelector('.swmeta span:not(.pips)').click();await W(400);
      out.sheet.closedByOutside=sh.hidden&&!vis('.sb[aria-current=true]').length;
      row.click();await W(400);document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await W(300);out.sheet.closedByEsc=sh.hidden}
    out.dups=seen;
    try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:keepClip})}catch(e){}
    return out;
  })()`;

  const results = {};
  for (const [w, h] of [[375, 812], [1366, 768]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(200);
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url });
    await Promise.race([loaded, sleep(30000)]);
    // Both sides empty to start: this duty and job counts as visited before (a first visit puts the BiS set on the right;
    // the 第 5 批 block below covers that).
    await evaluate('localStorage.clear();sessionStorage.clear();localStorage.setItem("rn.biscmp.sets.tea.PLD","{}");true');
    await send('Page.reload', { ignoreCache: true });
    let ready = false;
    for (let i = 0; i < 300 && !ready; i++) { await sleep(100); try { ready = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!document.querySelector("[data-src][data-sd]")'); } catch {} }
    assert.ok(ready, w + ': 頁面沒有載入');
    const r = await evaluate(SCRIPT);
    results[w] = r;
    assert.equal(r.mobile, w < 768, w + ': 版面（手機／桌機）判斷');
    assert.equal(r.code, 'RN-BiS:', w + ': 複製這套的配裝碼');
    assert.equal(r.pasteMsg, '', w + ': 貼配裝碼不該出錯，卻顯示「' + r.pasteMsg + '」');
    assert.match(r.right, /配裝碼/, w + ': 右邊要是用配裝碼帶入的那套');
    assert.ok(r.goalBox && r.goalGot, w + ': 目標 GCD 要用畫面上那一格選的 ' + r.goalWant);
    assert.ok(r.relic > 0, w + ': 武器詳情要有光武配點');
    assert.deepEqual([r.foodOn0, r.foodOff, r.foodSelDisabled, r.foodOn1], ['true', 'false', true, 'true'], w + ': 套用食物開關');
    assert.match(r.clearedText, /已清空右邊.*上一步/, w + ': 清空後原地顯示「已清空右邊・按「上一步」可復原」');
    assert.ok(r.focusUnclear, w + ': 清空後焦點在「上一步」');
    assert.ok(r.restored, w + ': 按「上一步」要放回原本那套');
    assert.deepEqual(r.allBtns, ['把這套全部套到右邊', '把這套全部套到左邊'], w + ': 兩邊標題的整套套用按鈕');
    if (!r.mobile) assert.ok(r.headRows.length === 2 && r.headRows.every(n => n === 1), w + ': 標題列的按鈕要在同一行：' + JSON.stringify(r.headRows));
    if (r.mobile) {
      assert.ok(r.pin.closed <= r.pin.vh / 2 && r.pin.open <= r.pin.vh / 2, w + ': 固定區不能超過視窗高度的一半（收起 ' + r.pin.closed + 'px、展開 ' + r.pin.open + 'px，視窗 ' + r.pin.vh + 'px）');
      assert.deepEqual([r.pin.toggles, r.pin.togPinned, r.pin.extPinned, r.pin.miniBtn], [1, 0, 0, 0], w + ': 展開鈕只有一個且不固定、展開的面板值不在固定區、手機不再有「縮成一行」：' + JSON.stringify(r.pin));
      assert.ok(r.pin.extRows >= 5, w + ': 展開後面板值要在一般內容裡往下展開（' + r.pin.extRows + ' 列）');
    }
    if (r.mobile) {
      assert.deepEqual([r.allCount0, r.allCount1, r.paneTools0, r.paneTools1], [1, 1, 0, 0], w + ': 手機上每邊只有一個 ⇥／⇤（在固定區），分頁標題不再重複');
      assert.ok(r.pinnedAll.found && r.pinnedAll.inPin && r.pinnedAll.hit && r.pinnedAll.w >= 44 && r.pinnedAll.h >= 44, w + ': 捲到下面時 ⇥ 要在固定區、按得到、44px：' + JSON.stringify(r.pinnedAll));
      const sh = r.sheet;
      assert.ok(sh.open && sh.closeW >= 44 && sh.closeH >= 44 && /關閉/.test(sh.closeText), w + ': 格子詳細要有 44px 的「關閉」：' + JSON.stringify(sh));
      assert.ok(sh.title.includes(sh.slot) && /在看[左右]邊/.test(sh.title), w + ': 面板標題要寫是哪一格、在看哪一邊：' + sh.title);
      assert.ok(sh.inside && sh.vw === 375 && sh.screenW === 375, w + ': 面板不能超出畫面、也不能把頁面撐寬：' + JSON.stringify(sh));
      assert.ok(sh.rowSeen, w + ': 打開的那一格要看得到（在固定區和面板之間）');
      assert.ok(sh.closedByOutside, w + ': 點面板外面要關掉');
      assert.ok(sh.closedByEsc, w + ': 按 Esc 也要關掉');
    }
    assert.equal(r.oldBig, 0, w + ': 表格下方不該再有整套套用的大按鈕');
    assert.ok(r.mbars >= 10, w + ': 面板值要有左右兩邊的細線（' + r.mbars + '）');
    assert.ok(r.lineH >= 4 && r.lineH <= 6, w + ': 細線高度要在 4～6px，現在是 ' + r.lineH);
    assert.equal(r.keyBars, 6, w + ': 單擊傷害、GCD、出手速度左右都要有鏡像細線');
    assert.match(r.keyScale, /±5%/, w + ': 前三項要寫明刻度');
    assert.equal(r.oldBars, 0, w + ': 舊的中間差異條要拿掉');
    assert.ok(r.gcdTone && !r.gcdTone.missing, w + ': GCD 列要有左右數字和細線：' + JSON.stringify(r.gcdTone));
    if (r.gcdTone && (r.gcdTone.slower || r.gcdTone.faster)) assert.ok(r.gcdTone.slower ? r.gcdTone.cls === 'under' && /慢/.test(r.gcdTone.word) : r.gcdTone.cls === 'ok' && /快/.test(r.gcdTone.word), w + ': GCD 較慢要琥珀加「慢」、較快要青綠加「快」：' + JSON.stringify(r.gcdTone));
    console.log(w + ' 細線對比（最低）：' + JSON.stringify(Object.fromEntries(Object.entries(r.lineContrast).sort((x, y) => x[1] - y[1]).slice(0, 4))) + '；GCD：' + JSON.stringify(r.gcdTone));
    assert.equal(r.editKind, 'code', w + ': 右邊要是配裝碼帶入的那套');
    assert.equal(r.modStart, '', w + ': 剛帶入時不該顯示「已改」：' + r.modStart);
    assert.match(r.modOne, /已改 1 件/, w + ': 換一件後要顯示「已改 1 件」：' + r.modOne);
    assert.equal(r.modBack, '', w + ': 用 ⇥ 套回去、兩邊一樣後，「已改」要消失，現在是「' + r.modBack + '」');
    assert.ok(r.sameAfter, w + ': 套回去後兩邊一樣，⇥ 要變成不能按');
    assert.match(r.modUndo, /已改 1 件/, w + ': 按「上一步」後回到換過一件的狀態：' + r.modUndo);
    assert.ok(r.foodLabel && r.foodLabel.h <= 24, w + ': 「食物」標籤要一行：' + JSON.stringify(r.foodLabel));
    assert.ok(!r.foodOverlap && r.foodSelW >= 120 && r.foodSwW >= 80, w + ': 食物選單和開關不能互相擠壓：選單 ' + r.foodSelW + 'px、開關 ' + r.foodSwW + 'px');
    for (const [k, v] of Object.entries(r.lineContrast)) assert.ok(v >= 3, w + ': 細線 ' + k + ' 對底色只有 ' + v + ':1');
    assert.deepEqual(r.stMid, [], w + ': 面板值中間只寫「▼ 少 N」「▲ 多 N」「＝ 一樣」');
    for (const [k, v] of Object.entries(r.contrast)) assert.ok(v >= 4.5, w + ': 差異底色 ' + k + ' 上的文字對比只有 ' + v);
    assert.ok(r.ovCells >= 3, w + ': 畢業／開荒／平衡 cells drawn');
    assert.deepEqual(r.ovBad, [], w + ': 本站建議配裝 cells: text fits, no character-per-line columns');
    assert.ok(r.ownRows >= 1 && /^對照：原表 \d+ 套$/.test(r.ownRef), w + ': 本站建議配裝 has GCD rows and the original table under 對照');
    assert.match(r.ownName, /^騎士 2\.50・畢業（本站建議）$/, w + ': the first row\'s 畢業 goes on the left');
    assert.equal(r.pickQ, 1, w + ': 「全部」要有一個看得到的搜尋框');
    assert.ok(r.focusOnScreen, w + ': 焦點要在看得到的元件上');
    assert.deepEqual(r.dups, {}, w + ': 有重複的 id：' + JSON.stringify(r.dups));
    assert.ok(r.dotsSr > 0, w + ': 要看得到魔晶石（圓點的讀屏文字，或比較時的文字標籤）');
    assert.ok(r.layoutW <= w && r.docW <= w, w + ': 頁面比螢幕寬（innerWidth ' + r.layoutW + '、內容 ' + r.docW + '）');
  }
  // 固定團 (1366): the team page opens this page with ?teamGear=&teamGoal=. The member's own set goes on the left (the
  // set looked at last from 我的配裝; nothing saved: an empty side to fill in) and the team's target on the right;
  // 存回固定團 refuses an empty set, then stores the left set under rn.bis.team-return:<id>.
  {
    const rows = await evaluate(`(()=>{const h=window.BisCompareHost,c=h.core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:0}}),d=c.referenceGearDraft({allowExample:false});return h.model.toBuild(c,d.pieces,'x').p})()`);
    await evaluate('localStorage.clear();sessionStorage.clear();true');
    const teamUrl = `http://127.0.0.1:${port}/bis-compare.html?` + new URLSearchParams({ duty: 'cruiser', job: 'WAR', teamGear: 't-ui', teamGoal: JSON.stringify(rows) });
    const loaded = new Promise(r => on('Page.loadEventFired', r));
    await send('Page.navigate', { url: teamUrl });
    await Promise.race([loaded, sleep(30000)]);
    let ready = false;
    for (let i = 0; i < 300 && !ready; i++) { await sleep(100); try { ready = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!document.querySelector("#teamBar [data-act=teamSave]")'); } catch {} }
    assert.ok(ready, '固定團：頁面沒有載入');
    const t = await evaluate(`(()=>{
      const s=window.BisCompareHost.state(),bar=document.getElementById('teamBar'),save=()=>bar.querySelector('[data-act=teamSave]').click();
      const o={hidden:bar.hidden,L:s.L?.kind,R:s.R?.name,Rn:Object.keys(s.R?.pieces||{}).length};
      save();o.empty=bar.querySelector('.teammsg')?.textContent||'';o.stored0=localStorage.getItem('rn.bis.team-return:t-ui');
      [...document.querySelectorAll('button')].find(b=>b.getClientRects().length&&b.getAttribute('aria-label')==='把這套全部套到左邊').click();
      o.cleared=!bar.querySelector('.teammsg');
      save();o.msg=bar.querySelector('.teammsg')?.textContent||'';o.stored=JSON.parse(localStorage.getItem('rn.bis.team-return:t-ui')||'null');
      o.btn=bar.querySelector('[data-act=teamSave]').getBoundingClientRect().height;
      return o;
    })()`);
    assert.deepEqual([t.hidden, t.L, t.R, t.Rn], [false, 'manual', '固定團的畢業目標', rows.length], '固定團：左邊是空的自己那套、右邊固定團的畢業目標：' + JSON.stringify(t));
    assert.match(t.empty, /還沒有選好真實裝備/, '固定團：空的不能存回');
    assert.equal(t.stored0, null, '固定團：空的不寫入');
    assert.ok(t.cleared, '固定團：裝備改了，舊的提示要拿掉');
    assert.match(t.msg, /^已存回 \d+ 件，可以關掉這個分頁/, '固定團：存回後的提示');
    assert.deepEqual([t.stored?.d, t.stored?.j, t.stored?.p?.length], ['cruiser', 'WAR', rows.length], '固定團：存回的是左邊那套');
    assert.ok(t.btn >= 44, '固定團：「存回固定團」要 44px 高');
  }
  // BiS 推薦配裝 list: one GCD per set. The name carries the GCD the page works out; the original table's other number sits
  // in its own line marked 原表 with why (arch 2026-12-22, gcd19). The line comparing with the next set (.pvs) names that set's GCD.
  {
    const g = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,o={rows:[],bad:[]};
      for(const [d,j] of [['tea','WHM'],['top','SCH'],['dsr','SCH'],['cruiser','WHM']]){
        h.setContext(d,j);await w(30);
        if(h.state().L)document.querySelector('[data-act=clear][data-sd=L]')?.click();await w(30);
        document.querySelector('[data-src=preset][data-sd=L]')?.click();await w(30);
        const ref=[...document.querySelectorAll('.own-ref > summary')].find(x=>x.offsetParent);if(ref&&!ref.parentElement.open)ref.click();await w(30);
        for(const b of [...document.querySelectorAll('[data-preset][data-sd=L]')].filter(b=>b.offsetParent)){
          const t=b.innerText.replace(/\\s+/g,' '),orig=b.querySelector('.porig')?.innerText||'',vs=b.querySelector('.pvs')?.innerText||'';
          const nums=[...new Set(t.replace(orig,'').replace(vs,'').match(/[12]\\.\\d{2}/g)||[])];
          o.rows.push(d+' '+j+': '+t);if(nums.length>1||orig&&!/^原表/.test(orig))o.bad.push(d+' '+j+': '+t);
        }
        document.querySelector('[data-act=closePanel]')?.click();await w(30);
      }
      return o})()`);
    assert.deepEqual(g.bad, [], 'BiS 推薦配裝：同一列只有一個 GCD，原表的數字要標「原表」');
    assert.ok(g.rows.some(r => /^tea WHM: GCD2\.3[1-9] RW .*原表標 GCD 2\.30：.*日服 7\.4 食物/.test(r)), '絕亞白魔：主數字是算出的、原表 2.30 和原因在下一行：' + g.rows.filter(r => r.startsWith('tea WHM')).join(' | '));
    assert.ok(g.rows.some(r => /^top SCH: GCD2\.3[2-9] MW .*原表標 GCD 2\.31：.*替代裝備/.test(r)), '絕歐學者：原表 2.31 和替代裝備：' + g.rows.filter(r => r.startsWith('top SCH')).join(' | '));
  }
  // Choosing a BiS 推薦配裝 set puts its table's meal on (使用者 2026-12-22): 絕亞白魔 GCD2.30 RW reads 2.31 in the list and
  // once chosen, the food menu says what was on before with 改回, 復原 takes the food back with the set, and food off is
  // turned on (said). The same pieces pasted as a code leave the food alone.
  {
    const f = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,M=h.model,o={};
      const vis=s=>[...document.querySelectorAll(s)].filter(x=>x.getClientRects().length);
      const sel=()=>vis('[data-act=meal]')[0],note=()=>vis('.mealnote')[0]?.innerText.replace(/\\s+/g,' ')||'',gcd=sd=>h.state()[sd]?M.metrics(h.state().ctx,h.state()[sd].pieces,h.state().meal).gcd.toFixed(2):'';
      h.setContext('tea','WHM');await w(30);
      for(const sd of ['L','R'])if(h.state()[sd]){document.querySelector('[data-act=clear][data-sd='+sd+']')?.click();await w(30)}
      const i=(h.core.presetsFor('tea').WHM||[]).findIndex(p=>p.name==='GCD2.30 RW');o.want=M.presetMeal('tea','WHM',i)?.id;
      const pick=async()=>{vis('[data-src=preset][data-sd=R]')[0]?.click()||(vis('[data-menu=R]')[0]?.click(),await w(30),vis('[data-src=preset][data-sd=R]')[0]?.click());await w(30);
        const ref=vis('.own-ref > summary')[0];if(ref&&!ref.parentElement.open)ref.click();await w(30);
        const b=vis('[data-preset="'+i+'"][data-sd=R]')[0];o.row=b?.querySelector('b')?.textContent||'';b?.click();await w(60)};
      o.before=h.state().meal?.id;await pick();
      o.after=h.state().meal?.id;o.gcd=gcd('R');o.note=note();o.selVal=sel()?.value;
      vis('.mealnote [data-act=mealBack]')[0]?.click();await w(60);
      o.back=h.state().meal?.id;o.backNote=note();o.backSet=h.state().R?.name;
      await pick();vis('[data-act=undo]')[0]?.click();await w(60);
      o.undoMeal=h.state().meal?.id;o.undoR=h.state().R?.name||null;
      // Food off, then the set: food goes on, and the note says it was off.
      vis('[data-act=food]')[0]?.click();await w(30);o.offMeal=h.state().meal;await pick();o.offAfter=h.state().meal?.id;o.offNote=note();
      vis('.mealnote [data-act=mealBack]')[0]?.click();await w(60);o.offBack=h.state().meal;
      // The same pieces as a pasted code: the food stays.
      const code=h.core.pasteCode(M.toBuild(h.state().ctx,h.state().R.pieces,'GCD2.30 RW'));
      vis('[data-act=food]')[0]?.click();await w(30);o.pasteBefore=h.state().meal?.id;
      if(!vis('[data-src=paste][data-sd=L]').length){vis('[data-menu=L]')[0]?.click();await w(30)}vis('[data-src=paste][data-sd=L]')[0]?.click();await w(30);
      const box=vis('.panelbox textarea')[0];box.value=code;box.dispatchEvent(new Event('input',{bubbles:true}));vis('[data-act=pasteGo]')[0]?.click();await w(60);
      o.pasteL=h.state().L?.kind;o.pasteAfter=h.state().meal?.id;o.pasteNote=note();
      return o})()`);
    assert.ok(f.want && f.want !== f.before, '絕亞白魔 GCD2.30 RW 原表的食物不是職業第一套的：' + JSON.stringify(f));
    assert.equal(f.row, 'GCD2.31 RW', '推薦清單裡這套照它的食物算是 2.31');
    assert.deepEqual([f.after, f.gcd, f.selVal], [f.want, '2.31', String(f.want)], '選下去：食物換成那套的，主數字 2.31，食物欄顯示那一餐');
    assert.match(f.note, /已換成「GCD2\.30 RW」原表的食物・原本：高級瑪黛茶餅乾 HQ.*改回/, '食物欄旁說換了、原本是什麼，附改回');
    assert.deepEqual([f.back, f.backNote, f.backSet], [f.before, '', 'GCD2.30 RW'], '改回：食物回原本的，配裝留著，提示收起');
    assert.deepEqual([f.undoMeal, f.undoR], [f.before, 'GCD2.30 RW'], '復原：連食物一起回到選這套之前（右邊回到上一套）');
    assert.equal(f.offMeal, null, '食物先關掉');
    assert.equal(f.offAfter, f.want, '食物關著也照那套的食物打開');
    assert.match(f.offNote, /原本不套用食物/, '提示說原本沒有套用食物');
    assert.equal(f.offBack, null, '改回：回到不套用食物');
    assert.deepEqual([f.pasteL, f.pasteAfter, f.pasteNote], ['code', f.pasteBefore, ''], '貼配裝碼帶入同一套：食物不變、沒有提示');
  }
  // 第 2 批 (1366): 繁中服 version line, 開荒配裝 in the preset list, 補上推薦魔晶石 with 復原, 魔晶石備料, socket counts.
  {
    const u = await evaluate(`(async()=>{
      const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,core=h.core,o={};
      o.ver=document.querySelector('.bui-tcver')?.textContent||'';
      h.setContext('cruiser','WAR');await w(30);
      if(h.state().L)document.querySelector('[data-act=clear][data-sd=L]')?.click();await w(30);
      document.querySelector('[data-src=preset][data-sd=L]')?.click();await w(30);
      // With 本站建議配裝 the original table and 開荒配裝 sit under 對照 (closed): open it the way a person would.
      const ref=[...document.querySelectorAll('.own-ref > summary')].find(x=>x.offsetParent);o.ref=ref?.textContent||'';ref?.click();await w(30);
      o.prog=[...document.querySelectorAll('[data-prog][data-sd=L]>span>b')].filter(b=>b.offsetParent).map(b=>b.textContent);
      [...document.querySelectorAll('[data-prog][data-sd=L]')].find(b=>b.offsetParent)?.click();await w(30);
      o.left=h.state().L?.name||'';
      const bare={};for(const [k,r] of Object.entries(h.state().L.pieces))bare[k]={...r,melds:[]};
      const bis=core.context({duty:'cruiser',job:'WAR',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:false}).pieces;
      // Left bare, right the target: 下一步 is on the page and already melds the left: the left says so, no second button.
      h.put('R',bis,'b');h.put('L',bare,'a');await w(30);
      const ll=document.querySelector('#heads>*:first-child .meldfill');o.leftLine=ll?.textContent||'';o.leftBtn=!!ll?.querySelector('button');
      // The right side keeps its button (the target's own empty sockets): bare on the right, the BiS on the left.
      h.put('L',bis,'b');h.put('R',bare,'a');await w(30);
      const line=document.querySelector('#heads .meldfill');o.right=line?.querySelector('button')?.dataset.sd||'';o.line=line?.textContent||'';o.btnH=line?.querySelector('button')?.getBoundingClientRect().height||0;
      line?.querySelector('button')?.click();await w(50);
      o.after=document.querySelector('#heads .meldfill')?'still':'gone';o.focus=document.activeElement?.dataset?.act||'';
      o.gcd=[h.state().L,h.state().R].map(s=>s&&h.model.metrics(h.core.context({duty:'cruiser',job:'WAR'}),s.pieces,null).gcd);
      document.querySelector('[data-setmenu=R]')?.click();await w(30);document.querySelector('[data-setact=supply][data-sd=R]')?.click();await w(30);
      const p=document.querySelector('.supply');o.table=p?.querySelector('table')?.innerText||'';o.pickClosed=!p?.querySelector('.spick')?.open;
      document.querySelector('[data-act=closePanel]')?.click();await w(30);
      return o;
    })()`);
    assert.match(u.ver, /^繁中服 7\.\d・?推薦配裝依繁中服目前版本計算$/, '版本行：' + u.ver);
    assert.match(u.ref, /開荒配裝 \d+ 套/, '開荒配裝：有本站建議配裝時，「對照」寫出開荒配裝幾套：' + JSON.stringify(u.ref));
    assert.ok(u.prog.length >= 1 && u.prog.every(x => /^開荒・GCD \d\.\d\d/.test(x)) && new Set(u.prog).size === u.prog.length, '開荒配裝：選單裡有、名稱分得開：' + JSON.stringify(u.prog));
    assert.match(u.left, /^開荒・GCD/, '開荒配裝：點了放到左邊');
    assert.match(u.line, /^還有 \d+ 孔沒鑲補上推薦魔晶石$/, '補上推薦魔晶石：沒鑲的孔要提示：' + u.line);
    assert.deepEqual([u.leftLine.replace(/\d+/, 'N'), u.leftBtn], ['還有 N 孔沒鑲（上面「下一步」的換法已經算進去）', false], '補上推薦魔晶石：有下一步時左邊只寫一句，不另給按鈕');
    assert.equal(u.right, 'R', '補上推薦魔晶石：右邊照舊有按鈕');
    assert.ok(u.btnH >= 44, '補上推薦魔晶石：按鈕 44px 高');
    assert.deepEqual([u.after, u.focus], ['gone', 'undo'], '補上推薦魔晶石：補完提示消失，焦點到復原');
    assert.equal(u.gcd[0], u.gcd[1], '補上推薦魔晶石：左邊補完 GCD 跟右邊一樣');
    assert.match(u.table, /魔晶石\t孔數\t建議備料/, '魔晶石備料：答案表在上：' + u.table);
    assert.ok(u.pickClosed, '魔晶石備料：選孔清單先收起來');
  }
  // 下一步 (1366; the line and the card: tools/bis-near-bis-ui.test.mjs): one line where 照差異升級 was; single hit, not DPS;
  // both sides the same: one sentence, nothing to apply.
  {
    const u = await evaluate(`(async()=>{
      const h=window.BisCompareHost,core=h.core,el=document.getElementById('nearPlan');
      const s=i=>core.context({duty:'top',job:'WAR',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false}).pieces;
      h.setContext('top','WAR');h.put('L',s(1),'a');h.put('R',s(3),'b');
      const o={old:!!document.getElementById('upPlan'),hidden:el.hidden};
      const t=Date.now();while(Date.now()-t<60000&&el.querySelector('.bis-load-spin'))await new Promise(r=>setTimeout(r,100));
      o.text=el.textContent;o.dps=/DPS/.test(o.text);o.hit=/單擊|左邊已經比右邊高/.test(o.text);
      h.put('R',s(1),'c');h.put('L',s(1),'d');o.same=el.querySelector('.nb-ltx')?.textContent;o.sameBtn=!!el.querySelector('[data-act=nearApply],.nb-mk');
      return o;
    })()`);
    assert.deepEqual([u.old, u.hidden], [false, false], '下一步：取代照差異升級：' + JSON.stringify(u).slice(0, 200));
    assert.ok(u.hit && !u.dps, '下一步：寫單擊，不寫 DPS：' + u.text);
    assert.deepEqual([u.same, u.sameBtn], ['兩套已經一樣，不用換。', false], '下一步：兩邊一樣只寫一句、沒有按鈕');
  }
  // 第 3 批 (1366): 我的配裝 drawer and unsaved edits. The old 我的裝備 is moved into the list on the first visit (named
  // 我的裝備（副本・職業）, labelled 舊版搬來, its GCD kept as the duty's target) and shown on the left; 換來源 ▸ 我的配裝 opens
  // the drawer for that side; a code imported there is kept and goes on that side; a change is kept as 未儲存 across a
  // reload and 存回這套 clears it; delete has 復原; 另存一套 opens a name box (Enter saves); an in-site link asks once.
  {
    const go3 = async url => {
      const loaded = new Promise(r => on('Page.loadEventFired', r));
      await send('Page.navigate', { url }); await Promise.race([loaded, sleep(30000)]);
      let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!document.querySelector(".rn-shelf-tab")'); } catch {} }
      assert.ok(ok, '第 3 批：頁面沒有載入');
    };
    const url3 = `http://127.0.0.1:${port}/bis-compare.html?duty=cruiser&job=WHM`;
    await evaluate(`(()=>{localStorage.clear();const h=window.BisCompareHost,c=h.core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:0}}),p=c.referenceGearDraft({allowExample:false}).pieces,o={};
      for(const [k,r] of Object.entries(p))if(r&&r.gear)o[k]={gear:r.gear,choice:'',melds:r.melds||[]};
      localStorage.setItem('rn.bischeck.cruiser.whm.v1',JSON.stringify({pieces:o,panel:{},prices:{},gcd:'2.45'}));return true})()`);
    await go3(url3);
    const a = await evaluate(`(async()=>{
      const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,o={},vis=s=>[...document.querySelectorAll(s)].find(x=>x.getClientRects().length);
      const L=()=>JSON.parse(localStorage.getItem('rn.bischeck.builds.v1')||'[]');
      o.moved=L().map(e=>[e.build.n,e.src&&e.src.k]);o.gcd=JSON.parse(localStorage.getItem('rn.bischeck.gcd.v1')||'{}')['cruiser|WHM'];
      o.left=h.state().L?.name;o.tab=document.querySelector('.rn-shelf-tab').getAttribute('aria-label');
      // the right side already has this duty's BiS set (first visit): 換來源 ▾ ▸ 我的配裝
      vis('[data-menu=R]').click();await w(100);vis('.menu [data-src=shelf][data-sd=R]').click();await w(300);
      const sh=document.querySelector('.rn-shelf');o.title=sh.querySelector('h2').textContent;o.focusIn=sh.contains(document.activeElement);
      // import a code: kept in the list (分享連結), then put on the side the drawer was opened for
      const c1=h.core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:1}}),code=h.core.pasteCode(h.model.toBuild(c1,c1.referenceGearDraft({allowExample:false}).pieces,'朋友的白魔'));
      sh.querySelector('.rn-shelf-foot [data-bimp]').click();await w(50);sh.querySelector('#bsImp').value=code;sh.querySelector('[data-bimpgo]').click();await w(80);
      o.imported=L().map(e=>e.build.n);o.importFocus=document.activeElement.dataset.bput||'';
      document.activeElement.click();await w(400);
      o.right=h.state().R?.name;o.closed=!sh.classList.contains('is-open');
      // a change on the right: 未儲存, kept as 暫存
      // (the left side is 我的裝備 only, 第 12 批: empty here, so another piece of the catalog)
      const k=h.state().ctx.slots[0],g=h.state().ctx.catalog.find(x=>x.slot===k&&x.id!==h.state().R.pieces[k]?.gear?.id&&x.jobs?.includes?.('WHM'))||h.state().ctx.catalog.find(x=>x.slot===k&&x.id!==h.state().R.pieces[k]?.gear?.id);
      h.setPiece('R',k,{gear:g,melds:[],choice:''});await w(50);
      o.mod=vis('#heads .mod.draft')?.textContent||'';o.badge=document.querySelector('.rn-shelf-badge').textContent;
      o.drafts=Object.keys(JSON.parse(localStorage.getItem('rn.bischeck.drafts.v1')||'{"items":{}}').items).length;
      return o;
    })()`);
    assert.deepEqual(a.moved, [['我的裝備（中重量級零式・白魔法師）', 'legacy']], '第 3 批：舊的我的裝備搬成一套：' + JSON.stringify(a.moved));
    assert.equal(a.gcd, '2.45', '第 3 批：目標 GCD 存成副本×職業的偏好');
    assert.equal(a.left, undefined, '第 3 批（第 12 批改）：第一次打開，左邊只放截圖存的我的裝備，沒有就空著；搬來的那套在「我的配裝」裡');
    assert.match(a.tab, /^我的配裝，1 套$/, '第 3 批：書籤寫出幾套：' + a.tab);
    assert.deepEqual([a.title, a.focusIn], ['我的配裝：放到右邊', true], '第 3 批：從右邊打開抽屜，標題寫要放哪邊，焦點在抽屜裡');
    assert.deepEqual(a.imported, ['朋友的白魔', '我的裝備（中重量級零式・白魔法師）'], '第 3 批：匯入的存進清單');
    assert.ok(a.importFocus, '第 3 批：匯入後焦點在新的那套');
    assert.deepEqual([a.right, a.closed], ['朋友的白魔', true], '第 3 批：點一套放到右邊，抽屜關上');
    assert.match(a.mod, /^● 未儲存・改了 1 件/, '第 3 批：改過的那邊標「未儲存」：' + a.mod);
    assert.deepEqual([a.badge, a.drafts], ['未存', 1], '第 3 批：書籤標「未存」，改動暫存一份');
    await go3(url3);
    const b = await evaluate(`(async()=>{
      const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,o={},vis=s=>[...document.querySelectorAll(s)].find(x=>x.getClientRects().length);
      const L=()=>JSON.parse(localStorage.getItem('rn.bischeck.builds.v1')||'[]'),D=()=>Object.keys(JSON.parse(localStorage.getItem('rn.bischeck.drafts.v1')||'{"items":{}}').items).length;
      o.kept=vis('#heads .mod.draft')?.textContent||'';o.btnH=vis('[data-act=saveBack][data-sd=R]')?.getBoundingClientRect().height||0;
      // an in-site link asks once, in place; 留在這頁 stays
      const link=document.createElement('a');link.href='bis-sources.html';link.textContent='BiS 推薦說明';document.querySelector('.bc-page').append(link);  // the top bar is added at build time
      link.click();await w(50);o.card=document.querySelector('.rn-leave')?.innerText.replace(/\\s+/g,' ')||'';o.cardFocus=document.activeElement.textContent;
      [...document.querySelectorAll('.rn-leave button')].find(b=>b.textContent==='留在這頁').click();await w(30);o.stayed=location.pathname.endsWith('bis-compare.html')&&!document.querySelector('.rn-leave');
      // 另存一套: the name box opens in place, filled in and selected; Enter saves
      vis('[data-act=saveAsk][data-sd=R]').click();await w(50);
      const nb=document.activeElement;o.nameBox=[nb.matches('[data-name-input]'),nb.value,nb.selectionStart===0&&nb.selectionEnd===nb.value.length];
      nb.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w(50);
      o.asNew=[L().length,h.state().R.name,D()];
      // change it again and 存回這套
      const k=h.state().ctx.slots.find(k=>h.state().R.pieces[k]);h.setPiece('R',k,null);await w(30);
      vis('[data-act=saveBack][data-sd=R]').click();await w(50);
      o.back=[D(),L().find(e=>e.build.n===h.state().R.name)?.rev,!vis('#heads .mod.draft')];
      // delete in the drawer, then 復原
      document.querySelector('.rn-shelf-tab').click();await w(300);
      const id=L().find(e=>e.build.n==='朋友的白魔').id;
      // 第 4 批 (signed out): the drawer says where the sets are and how to sync, no short link in the menu
      o.syncOut=[document.querySelector('.bs-where')?.innerText,document.querySelector('.bs-priv')?.innerText,document.querySelector('.bs-priv a')?.getAttribute('href')];
      document.querySelector('[data-bmore="'+id+'"]').click();await w(30);
      o.menuOut=[...document.querySelectorAll('.bs-menu [data-bact]')].map(b=>b.dataset.bact).join(',');
      document.querySelector('[data-bact=del][data-bid="'+id+'"]').click();await w(50);
      o.del=[L().length,document.querySelector('.rn-shelf-toast').innerText.replace(/\\s+/g,' '),document.activeElement.textContent];
      document.activeElement.click();await w(50);o.undone=L().map(e=>e.build.n);
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await w(300);
      o.escClosed=!document.querySelector('.rn-shelf').classList.contains('is-open');
      return o;
    })()`);
    assert.match(b.kept, /^● 未儲存・改了 1 件/, '第 3 批：重新整理後改動還在');
    assert.ok(b.btnH >= 40, '第 3 批：「存回這套」至少 40px 高');
    assert.match(b.card, /還有 1 件改動沒存。 改動會留在這台瀏覽器，回來還在。 存回再走 先走，改動留著 留在這頁/, '第 3 批：站內連結離開時原地提醒：' + b.card);
    assert.equal(b.cardFocus, '存回再走', '第 3 批：提醒卡焦點在主要按鈕');
    assert.ok(b.stayed, '第 3 批：「留在這頁」不離開');
    assert.deepEqual(b.nameBox, [true, '朋友的白魔 #2', true], '第 3 批：命名框就地出現、名稱已填好並選取');
    assert.deepEqual(b.asNew, [3, '朋友的白魔 #2', 0], '第 3 批：Enter 另存一套，原本那套的暫存清掉');
    assert.deepEqual(b.back, [0, 2, true], '第 3 批：存回這套，暫存清掉、版本 +1');
    assert.deepEqual(b.syncOut, ['存在這台瀏覽器。登入後，換裝置也看得到。', '登入後會跟著帳號同步（最多 80 套）；截圖和未儲存的改動只留在這台。資料怎麼用', 'google-privacy.html#bis'], '第 4 批：沒登入時抽屜說清楚存在哪、隱私說明連到那一段：' + JSON.stringify(b.syncOut));
    assert.equal(b.menuOut, 'ren,dup,link,code,del', '第 4 批：沒登入時選單沒有「複製短連結」：' + b.menuOut);
    assert.equal(b.del[0], 2, '第 3 批：刪除直接刪');
    assert.match(b.del[1], /^已刪除「朋友的白魔」 復原$/, '第 3 批：刪除後就地提示：' + b.del[1]);
    assert.equal(b.del[2], '復原', '第 3 批：焦點在復原');
    assert.equal(b.undone.length, 3, '第 3 批：復原救回來');
    assert.ok(b.escClosed, '第 3 批：Esc 關掉抽屜');
  }
  // 第 5 批 (1366): a first visit (nothing kept): the right side is this duty and job's BiS, the left leads with
  // 匯入目前身上裝備 (screenshot first, then a code); 這格不換 is the → of a diff row (one entry); old addresses: the
  // forward page (built as bis-check.html) sends share links to 分享的配裝 and the team page's links here, which reads
  // them (試穿比較, 試用開荒配裝); ?openGear=1 opens the screenshot reader; 截圖匯入 in the drawer keeps what it reads.
  {
    const go5 = async (url, host = true) => {
      await send('Page.navigate', { url: 'about:blank' }); await sleep(100);
      const loaded = new Promise(r => on('Page.loadEventFired', r));
      await send('Page.navigate', { url }); await Promise.race([loaded, sleep(30000)]);
      let ok = !host; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); try { ok = await evaluate('!!window.BisCompareHost&&!document.getElementById("bisLoad")&&!!document.querySelector(".rn-shelf-tab")'); } catch {} }
      if (!host) await sleep(800);
    };
    const base = `http://127.0.0.1:${port}/`;
    await go5(base + 'bis-compare.html?duty=cruiser&job=SCH');
    await evaluate('localStorage.clear();sessionStorage.clear();true');
    await go5(base + 'bis-compare.html?duty=cruiser&job=SCH');
    const f = await evaluate(`(()=>{const h=window.BisCompareHost,s=h.state(),lead=[...document.querySelectorAll('.emptycol.lead .leadsrcs button')].filter(b=>b.getClientRects().length);
      return {L:s.L?.name||null,R:s.R?.name||'',lead:lead.map(b=>b.dataset.src+(b.classList.contains('primary')?'*':'')),h:lead.map(b=>b.getBoundingClientRect().height),
        title:document.querySelector('.emptycol.lead h3')?.textContent,rest:[...document.querySelectorAll('.emptycol.lead .restsrcs button')].map(b=>b.dataset.src),
        legacy:document.getElementById('legacyLink')?.getAttribute('href')}})()`);
    assert.equal(f.L, null, '第 5 批：第一次來，左邊空著');
    assert.match(f.R, /^學者 \d\.\d\d・畢業（本站建議）$/, '第 5 批：第一次來，右邊放這個副本、職業的本站建議畢業：' + f.R);
    // (第 12 批 乙: the left side is 我的裝備 only: 放我的裝備截圖 first, then 從我的配裝選 and 自己選; a code under 或者)
    assert.equal(f.title, '左邊放你的裝備', '第 5 批：左邊引導放你的裝備');
    assert.deepEqual(f.lead, ['photo*', 'shelf', 'manual'], '第 5 批（第 12 批改）：主要按鈕是截圖，其次從我的配裝選、自己選：' + JSON.stringify(f.lead));
    assert.ok(f.h.every(x => x >= 44), '第 5 批：匯入按鈕至少 44px 高');
    assert.ok(f.rest.includes('preset') && f.rest.includes('paste') && !f.rest.includes('photo') && !f.rest.includes('manual'), '第 5 批：其他來源都還在、不重複：' + JSON.stringify(f.rest));
    assert.equal(f.legacy, 'bis-check-legacy.html?duty=cruiser&job=SCH', '第 5 批：回舊版小連結帶副本和職業');
    // 這格不換: the diff row's → says so; 下一步's line counts one piece fewer that waits (no second button there)
    const k = await evaluate(`(async()=>{const h=window.BisCompareHost,p=i=>h.core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:i}}).referenceGearDraft({allowExample:false}).pieces;
      h.setContext('cruiser','WHM');await new Promise(r=>setTimeout(r,50));h.put('L',p(1),'我身上的');h.put('R',p(0),'BiS');await new Promise(r=>setTimeout(r,80));
      const arrows=[...document.querySelectorAll('.rows.cmp [data-copy][data-to=R]')].filter(b=>b.getClientRects().length);
      const el=document.getElementById('nearPlan'),settle=async()=>{const t=Date.now();while(Date.now()-t<60000&&el.querySelector('.bis-load-spin'))await new Promise(r=>setTimeout(r,100))};
      const waits=()=>+((/今天換不到 (\\d+) 件|(\\d+) 件要等之後/.exec(el.textContent)||[]).slice(1).find(Boolean)||0);
      await settle();const n0=waits();
      arrows[0].click();await new Promise(r=>setTimeout(r,80));await settle();
      return {lab:arrows[0]?.getAttribute('aria-label'),n0,fewer:waits()<n0,mod:document.querySelector('#heads .mod')?.textContent||'',
        upButtons:el.querySelectorAll('[data-copy]').length}})()`);
    assert.match(k.lab, /^這格不換：右邊（目標）的.+改用左邊這件$/, '第 5 批：→ 寫明是「這格不換」：' + k.lab);
    assert.equal(k.upButtons, 0, '第 5 批：下一步裡不另放這格不換的按鈕（只有一個入口）');
    assert.ok(k.n0 > 0 && k.fewer, '第 5 批：按了 →，下一步那一行的今天換不到少一件：' + JSON.stringify(k));
    // old addresses through the forward page
    const code = await evaluate(`(()=>{const h=window.BisCompareHost,J='WHM',cx=i=>h.core.context({duty:'cruiser',job:J,reference:{kind:'preset',index:i}}),own=h.model.toBuild(cx(1),cx(1).referenceGearDraft({allowExample:false}).pieces,'我的實穿'),goal=h.model.toBuild(cx(0),cx(0).referenceGearDraft({allowExample:false}).pieces,'g');
      const have=new Map(own.p.map(r=>[r[0],r[1]]));return {code:h.core.buildCode(own),prog:h.core.buildCode({...own,n:'開荒・白魔'}),rows:JSON.stringify(goal.p.filter(r=>have.get(r[0])!==r[1]).slice(0,1)),short:h.core.shareHash(own,{name:true})}})()`);
    await go5(base + 'bis-check-forward.html?duty=cruiser&job=WHM#rn-bis=' + code.code, false);
    const share = await evaluate('location.pathname+"|"+location.hash.slice(0,8)');  // (this test server prepares the data of bis-compare.html only)
    await go5(base + 'bis-check-forward.html#' + code.short, false);
    const short = await evaluate('location.pathname');
    await go5(base + 'bis-check-forward.html?duty=cruiser&job=WHM&ownLoot=1&lootTrial=' + encodeURIComponent(code.rows) + '#rn-bis=' + code.code);
    const trial = await evaluate(`(()=>{const s=window.BisCompareHost.state();return [location.pathname,s.L?.name,s.R?.name,location.hash]})()`);
    await go5(base + 'bis-check-forward.html?duty=cruiser&job=WHM&progStart=1#rn-bis=' + code.prog);
    const prog = await evaluate(`(()=>{const s=window.BisCompareHost.state();return [s.R?.name,s.R?.src]})()`);
    assert.equal(share, '/bis-set.html|#rn-bis=', '第 5 批：舊分享連結轉到分享的配裝：' + share);
    assert.equal(short, '/bis-set.html', '第 5 批：短碼也轉到分享的配裝');
    assert.deepEqual(trial.slice(0, 2), ['/bis-compare.html', '本團已同步的實穿'], '第 5 批：試穿比較：左邊是本團同步的實穿：' + JSON.stringify(trial));
    assert.match(trial[2], /^試穿：/, '第 5 批：試穿比較：右邊是換上之後');
    assert.equal(trial[3], '', '第 5 批：讀完把 # 拿掉');
    assert.deepEqual(prog, ['開荒・白魔', '固定團的開荒配裝'], '第 5 批：試用開荒配裝放右邊當目標');
    // ?openGear=1: the screenshot reader opens for the left side (once the reader has loaded)
    await evaluate('localStorage.clear();true');
    await go5(base + 'bis-compare.html?duty=cruiser&job=SCH&openGear=1');
    let dlg = ''; for (let i = 0; i < 30 && !dlg; i++) { await sleep(100); dlg = await evaluate(`(()=>{const d=document.querySelector('dialog.bcp');return d?.open?d.innerText.slice(0,7):''})()`); }
    assert.equal(dlg, '左邊：截圖辨識', '第 5 批：openGear 打開左邊的截圖辨識');
    // 截圖匯入 in the drawer: what the reader puts on the side is kept in 我的配裝 (截圖匯入), one 復原 step
    const sh = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost;document.querySelector('dialog.bcp').close();
      document.querySelector('.rn-shelf-tab').click();await w(350);document.querySelector('[data-bshot]').click();await w(300);
      const open=document.querySelector('dialog.bcp').open;document.querySelector('dialog.bcp').close();
      h.put('L',h.core.context({duty:'cruiser',job:'SCH',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:false}).pieces,'截圖辨識');await w(100);
      const list=JSON.parse(localStorage.getItem('rn.bischeck.builds.v1')||'[]');const s=h.state();
      return {open,list:list.map(e=>e.src&&e.src.k),L:s.L?.name,linked:list[0]&&s.L?.name===list[0].build.n}})()`);
    assert.ok(sh.open, '第 5 批：抽屜的「截圖匯入」打開截圖辨識');
    assert.deepEqual(sh.list, ['shot'], '第 5 批：截圖讀出的存進我的配裝，來源「截圖匯入」');
    assert.ok(sh.linked, '第 5 批：放到那一邊的就是存進去的那套');
    // 配裝名稱不能含網址：名稱框就地提示、抽屜改名就地提示、貼碼擋下；連結帶來的名稱只藏起網址
    const nm = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,o={};
      document.querySelector('[data-setmenu=L]').click();await w(150);document.querySelector('[data-setact=saveAs][data-sd=L]')?.click();await w(200);
      let i=document.querySelector('[data-name-input=L]');i.value='加我 line.me/abc';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w(200);
      i=document.querySelector('[data-name-input=L]');o.box=!!i;o.kept=i?.value;o.err=document.querySelector('.nm-err')?.textContent;o.invalid=i?.getAttribute('aria-invalid');o.focus=document.activeElement===i;
      o.n0=JSON.parse(localStorage.getItem('rn.bischeck.builds.v1')||'[]').length;
      i.value='乾淨的名字';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w(200);
      o.n1=JSON.parse(localStorage.getItem('rn.bischeck.builds.v1')||'[]').length;return o})()`);
    assert.deepEqual([nm.box, nm.kept, nm.err, nm.invalid, nm.focus], [true, '加我 line.me/abc', '配裝名稱不能包含網址。', 'true', true], '名稱框：含網址就地提示、留著打的字：' + JSON.stringify(nm));
    assert.equal(nm.n1, nm.n0 + 1, '改掉網址後就存得進去');
    // 貼碼匯入 with a name the worker would refuse: said in place, the pasted code stays in the box; 取消 empties it
    const imp = await evaluate(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),h=window.BisCompareHost,o={};
      const code='RN-BiS:'+h.core.buildCode({...h.model.toBuild(h.core.context({duty:'cruiser',job:'SCH'}),h.core.context({duty:'cruiser',job:'SCH',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:false}).pieces,'x'),n:'一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三'});
      if(!document.querySelector('.rn-shelf.is-open')){document.querySelector('.rn-shelf-tab').click();await w(400)}
      for(let k=0;k<2&&!document.querySelector('#bsImp');k++){document.querySelector('.rn-shelf-foot [data-bimp]').click();await w(250)}
      o.open=!!document.querySelector('#bsImp');if(!o.open){o.tab=!!document.querySelector('.rn-shelf-tab');o.foot=[...document.querySelectorAll('.rn-shelf-foot button')].map(b=>b.textContent+':'+b.getClientRects().length);o.dlg=[...document.querySelectorAll('dialog')].filter(d=>d.open).map(d=>d.className);o.shelf=document.querySelector('.rn-shelf')?.className;return o}
      document.getElementById('bsImp').value=code;document.querySelector('[data-bimpgo]').click();await w(250);
      o.msg=document.querySelector('.bs-msg')?.textContent;o.kept=document.getElementById('bsImp')?.value===code;
      document.querySelector('.rn-shelf-foot [data-bimp]').click();await w(150);document.querySelector('.rn-shelf-foot [data-bimp]').click();await w(250);
      o.emptied=document.getElementById('bsImp')?.value==='';return o})()`);
    assert.equal(imp.msg, '配裝名稱最多 32 字：這段配裝碼的配裝名稱太長，所以沒有存進「我的配裝」。', '貼碼匯入：太長的名稱就地擋下：' + JSON.stringify(imp));
    assert.ok(imp.kept, '貼碼匯入：擋下後貼的碼還在框裡');
    assert.ok(imp.emptied, '貼碼匯入：取消後再打開是空的');
    await go5(base + 'bis-compare.html?duty=cruiser&job=WHM#put=L&rn-bis=' + await evaluate(`window.BisCompareHost.core.buildCode({...window.BisCompareHost.model.toBuild(window.BisCompareHost.core.context({duty:'cruiser',job:'WHM'}),window.BisCompareHost.core.context({duty:'cruiser',job:'WHM',reference:{kind:'preset',index:0}}).referenceGearDraft({allowExample:false}).pieces,'x'),n:'代練找我 discord.gg/xyz'})`));
    const hid = await evaluate(`({L:window.BisCompareHost.state().L?.name,page:document.body.innerText.includes('discord')})`);
    assert.deepEqual(hid, { L: '代練找我 （網址已隱藏）', page: false }, '連結帶來的名稱：網址藏起來、配裝照樣帶入：' + JSON.stringify(hid));
  }
  assert.deepEqual(pageErrors, [], '頁面錯誤：' + pageErrors.join(' / '));
  console.log('bis-compare-ui: ok (第 5 批 第一次來／這格不換／舊網址／openGear／截圖匯入; 固定團 帶入／存回; 下一步; 第 3 批 我的配裝／暫存／命名框／離開提醒; 第 2 批 版本行／開荒／補魔晶石／備料; 375 and 1366: paste, 目標 GCD, picker, relic, food switch, clear/復原, copy-all in heads, 已改 N 件 against the set as it came in, 食物 on one line, pinned side actions, the slot sheet and a pinned area under half the window on phones, mirrored thin lines, diff and line contrast, no duplicate ids)');
} catch (e) {
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  await cleanup();
}
