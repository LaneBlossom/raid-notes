import { analyticsRoute } from './usage-summary.js';
import { noteShareRoute } from './note-shares.js';
import { bisRoute } from './bis-builds.js';
import { googleRoute, googleUser, googleBearer } from './google-auth.js';
import { recordApi, errorKind, routeKey, purge } from './monitor.js';
import { recordDevice } from './device-kind.js';
// Raid Notes 團練喬時間 API（Cloudflare Worker + D1）
// 綁定：env.DB（D1 資料庫）。網站：https://laneblossom.github.io/raid-notes/
const ORIGINS = ['https://laneblossom.github.io', 'http://localhost:8765', 'http://127.0.0.1:8765'];
const TZ_OFF = 8 * 60;              // 台灣時間（分鐘）
// 個人筆記同步的防濫用上限（介面不顯示上限，只在真的擋下時說明）：
// notes＝有內容的筆記份數（刪除紀錄不算）、newPerDay＝每天新增幾份、rows＝連刪除紀錄的總列數。單份大小 96 KB 在 PUT 裡檢查。
const NOTE_LIMITS = { notes: 100, newPerDay: 20, rows: 300 };
const STEP = 30, SPAN = 28 * 60;    // 時段：00:00～隔天 04:00，每 30 分鐘
const DEF_COMP = ['MT', 'ST', 'H1', 'H2', 'D1', 'D2', 'D3', 'D4'];
const RAID_NAME = {"m1s": "M1S 黑貓", "m2s": "M2S 蜂蜂小甜心", "m3s": "M3S 野蠻炸彈", "m4s": "M4S 狡雷", "m5s": "M5S 青蛙舞者", "m6s": "M6S 糖彩狂潮", "m7s": "M7S 野蠻憎惡", "m8s": "M8S 呼嘯之劍", "m9s": "M9S 致命美人", "m10s": "M10S 極限兄弟", "m11s": "M11S 霸王", "m12s": "M12S 林德布魯姆", "necronx": "EX 極永恆黑暗", "ucob": "UCOB 絕巴哈", "uwu": "UWU 絕神兵", "tea": "TEA 絕亞歷山大", "dsr": "DSR 絕龍詩", "top": "TOP 絕歐米茄", "fru": "FRU 絕伊甸", "dmu": "DMU Dancing Mad"};   // 副本 id → 顯示名稱（跟網站選單同步）
const WD = ['一', '二', '三', '四', '五', '六', '日'];

/* ---------- 小工具 ---------- */
const rnd = n => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map(x => a[x % 32]).join(''); };
const newCode = () => `${rnd(4)}-${rnd(4)}-${rnd(4)}`;
async function sha(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const J = (v, d) => { try { return JSON.parse(v); } catch (_) { return d; } };
const now = () => Date.now();
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
function cors(req) {
  const o = req.headers.get('Origin') || '';
  return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
}
class HttpErr extends Error { constructor(s, m, c) { super(m); this.s = s; if (c) this.c = c; } }
const bad = (s, m, c) => { throw new HttpErr(s, m, c); };

/* ---------- 時間（台灣時間的日期字串） ---------- */
const twNow = () => new Date(now() + TZ_OFF * 60000);              // 用 UTC 欄位讀台灣時間
const iso = d => d.toISOString().slice(0, 10);
const addD = (d, n) => new Date(d.getTime() + n * 86400000);
const wdi = d => (d.getUTCDay() + 6) % 7;
const resetWeek = d => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return addD(x, -((wdi(x)+6)%7)); };
const tl = m => { if (m === 1440) return '24:00'; const h = Math.floor(m / 60) % 24; return String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const tlL = m => (m > 1440 ? '隔天 ' : '') + tl(m);
const md = d => (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
const dayName = d => `週${WD[wdi(d)]} ${md(d)}`;

/* ---------- 排班計算（跟網頁同一套） ---------- */
const ROLE = s => (s === 'MT' || s === 'ST' || /^T\d/.test(s)) ? 't' : /^H/.test(s) ? 'h' : /^D/.test(s) ? 'd' : 'x';
const raidStatus=u=>J(u?.raid_status||'{}',{})||{};
const raidStatusAt=(p,date)=>p?.from&&date>=p.from&&(p.kind==='busy'||(['today','week'].includes(p.kind)&&date<=p.until))?p.kind:'free';
function dayOf(u, d) {
  if (!u) return { none: true };
  if(raidStatusAt(u.status,iso(d))!=='free')return {off:true};
  const o = u.ov[iso(d)];
  if (o) return o.off ? { off: true } : { from: o.from, to: o.to };
  const w = u.weekly[wdi(d)];
  return w && w.on ? { from: w.from, to: w.to } : { none: true };
}
const free = (a, t, duration=STEP) => a.from != null && t >= a.from && t + duration <= a.to;
function fill(T,d,t,duration=STEP){
  const comp = T.comp, ms = T.members;
  const avail = ms.filter(m => comp.includes(m.slot) && free(dayOf(T.users[m.uid], d), t, duration)).map(m => m.slot);
  const miss = comp.filter(s => !avail.includes(s));
  const subs = ms.filter(m => m.slot === 'SUB' && free(dayOf(T.users[m.uid], d), t, duration));
  let best = [];
  (function go(i, used, pairs) {
    if (pairs.length > best.length) best = pairs.slice();
    if (i >= miss.length || best.length === subs.length) return;
    subs.forEach(sb => { if (!used.has(sb.uid) && (sb.covers || []).includes(miss[i])) { used.add(sb.uid); pairs.push({ slot: miss[i], m: sb }); go(i + 1, used, pairs); pairs.pop(); used.delete(sb.uid); } });
    go(i + 1, used, pairs);
  })(0, new Set(), []);
  return { n: avail.length + best.length, miss: miss.filter(s => !best.some(b => b.slot === s)), subs: best };
}
function bestOfDay(T, d, minDuration=30, earliest=0){
  const total=T.comp.length, minimum=Math.min(6,total);
  let best=null;
  // Score a whole window, with the same lineup for all of it.
  for(let from=earliest;from+minDuration<=SPAN;from+=STEP){
    let fit=fill(T, d,from,minDuration);
    if(fit.n<minimum||(best&&fit.n<best.n))continue;
    let lo=minDuration/STEP,hi=(SPAN-from)/STEP;
    while(lo<hi){
      const mid=Math.ceil((lo+hi)/2),candidate=fill(T, d,from,mid*STEP);
      if(candidate.n>=fit.n){lo=mid;fit=candidate}
      else hi=mid-1;
    }
    const to=from+lo*STEP;
    if(!best||fit.n>best.n||to-from>best.to-best.from)best={date:iso(d),d,from,to,n:fit.n,total,miss:fit.miss,subs:fit.subs};
    if(best.n===total&&best.to===SPAN)return best;
  }
  return best;
}
const nameOf = m => m.disp || m.ign || m.job || m.slot;
const wShort = w => String(w || '').split('・').pop().trim();
const lc = x => String(x || '').trim().toLowerCase();
const sameChar = (a, aw, b, bw) => lc(a) && lc(a) === lc(b) && (!lc(aw) || !lc(bw) || lc(aw) === lc(bw));
/* 已確定那場在整段時間內，最少幾人、缺哪些位置；keep＝團長已選「照樣打」（記下當時缺的位置，之後又有人請假會再提醒） */
function confShort(T, c) {
  const d = new Date(c.date + 'T00:00Z'); let n = 99; const miss = new Set();
  for (let t = c.from; t < c.to; t += STEP) { const r = fill(T, d, t); n = Math.min(n, r.n); r.miss.forEach(x => miss.add(x)); }
  // 空位（還沒人報名的位置）也算缺人，顯示時標「空位」；n 是實際能到的人數
  const open = T.comp.filter(x => !T.members.some(m => m.slot === x)), ms = T.comp.filter(x => miss.has(x)), sig = ms.join(',');
  return { n, total: T.comp.length, miss: ms, open, missTxt: ms.map(x => open.includes(x) ? x + '（空位）' : x), short: ms.length > 0, warn: ms.length > 0 && c.keep !== sig };
}
/* 場次版本比對用：只看會影響排程的欄位，順序不影響 */
const confKey = list => JSON.stringify((Array.isArray(list) ? list : []).filter(c => c && typeof c === 'object').map(c => [String(c.date), +c.from, +c.to, String(c.keep || ''), !!c.done, Array.isArray(c.floors) ? c.floors.map(String) : []]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
const CONF_CONFLICT = '別人剛改過這團的排程，已重新載入';
const subTxt = b => b.subs && b.subs.length ? '・' + b.subs.map(x => `${x.slot} 由支援 ${nameOf(x.m)} 補`).join('、') : '';

/* ---------- 讀資料 ---------- */
const SAVAGE_TIER=new Set(['m1','m5','m9']);
const savageFloors=t=>SAVAGE_TIER.has(t)?[0,1,2,3].map(i=>'m'+(Number(t.slice(1))+i)+'s'):[];
const savageLabel=t=>'M'+t.slice(1)+'–M'+(Number(t.slice(1))+3);
const floorLabel=id=>id.toUpperCase();
const planLabel=T=>T.savage?(savageLabel(T.savage.tier)+'｜'+(T.savage.progress==='clear'?'純消化':'開荒 '+floorLabel(T.savage.progress))):(RAID_NAME[T.raid]||POOL_NAMES[T.raid]||'');

async function userByCode(env, code) {
  if (!code) return null;
  return env.DB.prepare('SELECT * FROM users WHERE code_hash=?').bind(await sha(code.trim().toUpperCase())).first();
}
async function authorizeUser(req, env) {
  const h = req.headers.get('Authorization') || '';
  const token=h.replace(/^Bearer\s+/i,'');
  const u=googleBearer(token)?await googleUser(env,token,sha):await userByCode(env,token);
  if (!u) bad(401, '同步碼不正確');
  return u;
}
async function auth(req, env) {
  const u=await authorizeUser(req,env);
  if (now() - u.seen > 3600000) {
    await env.DB.prepare('UPDATE users SET seen=? WHERE id=?').bind(now(), u.id).run();
    await recordDevice(env, u.id, req);
  }
  return u;
}
// 二擇一畫面用的帳號摘要：只在玩家已證明兩個帳號都是自己的之後才回傳。
async function accountSummary(env, uid) {
  const [u, notes, teams, pools, devices] = await Promise.all([
    env.DB.prepare('SELECT prof, seen, code_set FROM users WHERE id=?').bind(uid).first(),
    env.DB.prepare('SELECT count(*) AS n FROM personal_notes WHERE uid=? AND payload IS NOT NULL').bind(uid).first(),
    env.DB.prepare('SELECT count(DISTINCT team_id) AS n FROM members WHERE user_id=?').bind(uid).first(),
    env.DB.prepare('SELECT count(*) AS n FROM pool_members WHERE uid=?').bind(uid).first(),
    env.DB.prepare('SELECT kind, last FROM rn_device_kinds WHERE uid=? ORDER BY last DESC LIMIT 2').bind(uid).all()
  ]);
  if (!u) return null;
  const p = J(u.prof, {});
  return { ign: p.ign || '', main: p.main || '', notes: notes?.n || 0, teams: teams?.n || 0, pools: pools?.n || 0,
    seen: u.seen, devices: devices.results, googleOnly: Number(u.code_set) === 0 };
}
const pubUser = u => ({ weekly: J(u.weekly, {}), ov: J(u.ov, {}), status:raidStatus(u) });
async function loadTeam(env, id) {
  const t = await env.DB.prepare('SELECT t.*, p.tier AS savage_tier, p.progress AS savage_progress FROM teams t LEFT JOIN team_savage_plan p ON p.team_id=t.id WHERE t.id=?').bind(id).first();
  if (!t) return null;
  const { results: ms } = await env.DB.prepare('SELECT m.*, u.weekly, u.ov, u.prof, u.raid_status FROM members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? ORDER BY m.joined').bind(id).all();
  const users = {}, baseUsers = {}, avail = {};
  ms.forEach(m => {
    const a=J(m.team_avail||'{}',{})||{}, uid=m.user_id;
    baseUsers[uid]=pubUser(m);
    avail[uid]=a;
    users[uid]={weekly:a.weekly??baseUsers[uid].weekly,ov:a.ov||{},status:baseUsers[uid].status};
  });
  const mids = new Set(ms.map(m => m.user_id));
  return { id: t.id, name: t.name, raid: t.raid, savage:t.savage_tier?{tier:t.savage_tier,progress:t.savage_progress}:null, code: t.code, leader: t.leader, deps: J(t.deps || '[]', []).filter(x => mids.has(x) && x !== t.leader), comp: J(t.comp, DEF_COMP), conf: J(t.conf, []), confRaw: t.conf, dc: J(t.dc, {}),
    members: ms.map(m => { const pf = J(m.prof, {}); return { uid: m.user_id, slot: m.slot, job: m.job, ign: m.ign, world: clip(pf.world, 30), jobs: [pf.main, ...(pf.alts || [])].filter(Boolean), tp: pf.tp || 'any', title: pf.title || '', titles: Array.isArray(pf.titles) ? pf.titles : [], covers: J(m.covers, []) }; }).map((m, _, all) => (m.ign && m.world && all.some(x => x.uid !== m.uid && lc(x.ign) === lc(m.ign)) ? Object.assign(m, { disp: m.ign + ' #' + wShort(m.world) }) : m)), users, baseUsers, avail };
}
const teamOut = T => ({ name: T.name, raid: T.raid, savage:T.savage, code: T.code, leader: T.leader, deps: T.deps, comp: T.comp, conf: T.conf, members: T.members, avail:T.avail,
  dc: { on: !!T.dc.url, notify: T.dc.notify !== false } });
async function myTeamIds(env, uid) {
  const { results } = await env.DB.prepare('SELECT team_id FROM members WHERE user_id=?').bind(uid).all();
  return results.map(r => r.team_id);
}
async function requireLeader(env, u, id, dep) {
  const T = await loadTeam(env, id); if (!T) bad(404, '找不到團隊');
  if (T.leader !== u.id && !(dep && T.deps.includes(u.id))) bad(403, dep ? '只有團長或副團長可以確定時間' : '只有團長可以改');
  return T;
}

/* ---------- Discord ---------- */
const confTime=(c,key)=>Date.parse(c.date+'T00:00Z')+c[key]*60000;
const confClosed=(c,at=twNow())=>!!c.done||confTime(c,'to')<=at.getTime();
function boardPayload(T) {
  const at = twNow(), ws = resetWeek(at), we = addD(ws, 6);
  const conf = T.conf.filter(c => c.date >= iso(ws) && c.date <= iso(we)).sort((a, b) => a.date < b.date ? -1 : 1);
  const sg = [];
  for(let k=0;k<7;k++){
    const d=addD(ws,k),earliest=Math.max(0,Math.floor((at-d)/(STEP*60000))+1)*STEP;
    const b=bestOfDay(T,d,STEP,earliest);
    if(!b||conf.some(c=>c.date===b.date))continue;
    const long=bestOfDay(T,d,Math.max(60,b.to-b.from+30),earliest);
    sg.push(b);
    if(long)sg.push(long);
  }
  sg.sort((a, b) => (a.d - b.d) + (a.from - b.from) * 60000 || b.n - a.n || (b.to - b.from) - (a.to - a.from));
  const desc = conf.length ? conf.map(c => { const d = new Date(c.date + 'T00:00Z'); const sh = confShort(T, c);
    if(confClosed(c,at))return `**${c.done?'已完成團練':'團練時段已過'}：${dayName(d)}　${tl(c.from)} – ${tlL(c.to)}**`;
    return `${sh.warn ? '⚠️' : '⚔️'} **已確定團練：${dayName(d)}　${tl(c.from)} – ${tlL(c.to)}**　${sh.short ? `${sh.n}/${sh.total}・缺 ${sh.missTxt.join('、')}${sh.warn ? '（等團長決定）' : '（照樣打）'}` : `${sh.total}/${sh.total}`}${c.floors?.length?'｜這場打 '+c.floors.map(floorLabel).join('、'):''}`; }).join('\n') : '還沒確定團練時間';
  const cand = sg.slice(0, 4).map(x => `${x.n >= x.total ? '◆' : '·'} ${dayName(x.d)}　${tl(x.from)}–${tlL(x.to)}　${(x.to-x.from)/STEP} 飯・${x.n}/${x.total}${x.miss.length ? '・缺 ' + x.miss.join('、') : ''}${subTxt(x)}`).join('\n') || '這週沒有還能預約的推薦時段';
  const byS = {}; T.members.forEach(m => { if (m.slot !== 'SUB') byS[m.slot] = m; });
  // 跟網站一樣：橫軸是星期、縱軸是每個人
  const days = []; for (let k = 0; k < 7; k++) days.push(addD(ws, k));
  // Outside a code fence, Discord draws keycaps and squares at its normal emoji width.
  const keycap=n=>String(n)+'\uFE0F\u20E3';
  const row=(title,cells)=>'`'+title.padEnd(4,'\u00A0')+'` '+cells.join(' ')+'\n';
  let grid=row('WD',[2,3,4,5,6,7,1].map(keycap));
  for(const sl of T.comp){
    const m=byS[sl];
    grid+=row(sl,days.map(d=>{if(!m)return '⬜';const a=dayOf(T.users[m.uid],d);return a.off?'🟥':a.from==null?'⬛':'🟩'}));
  }
  grid+=row('#',days.map(d=>keycap(bestOfDay(T,d)?.n||0)));
  grid+=row('*',days.map(d=>{const c=conf.find(x=>x.date===iso(d));return c?(c.done?'🟪':confClosed(c,at)?'⬛':confShort(T,c).warn?'🟥':'🟦'):'⬛'}));
  const subs = T.members.filter(m => m.slot === 'SUB');
  return { username: 'Raid Notes 團練', allowed_mentions: { parse: [] }, embeds: [{ title: `📅 ${T.name}${planLabel(T) ? '・' + planLabel(T) : ''}｜本週 ${md(ws)}（二）– ${md(we)}（一）`, color: conf.length ? 0x23a55a : 0xf0b232,
    description: desc, url: 'https://laneblossom.github.io/raid-notes/sched.html',
    fields: [{ name: conf.length ? '✨ 其他可以打的時段' : '✨ 可以打的時段', value: cand }, { name: '👥 這週誰有空', value: grid + '週二至下週一｜🟩 有空・🟥 請假・⬛ 沒空／沒填・⬜ 空位\n# 可打人數・🟦 已排團練・🟥 團練缺人・🟪 已完成' + (subs.length ? `\n支援組：${subs.map(m => nameOf(m) + '（' + (m.covers || []).join('/') + '）').join('、')}` : '') }],
    footer: { text: 'Raid Notes 團練喬時間・自動更新' }, timestamp: new Date().toISOString() }] };
}
async function dcCall(url, body, msgId) {
  const base = url.replace(/\?.*$/, '');
  const r = await fetch(msgId ? `${base}/messages/${msgId}` : `${base}?wait=true`, { method: msgId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('discord ' + r.status);
  return r.json();
}
async function dcBoard(env, T) {
  const dc = T.dc; if (!dc.url) return 'off';
  if (dc.msg) { try { await dcCall(dc.url, boardPayload(T), dc.msg); return 'updated'; } catch (e) { dc.msg = null; } }
  const j = await dcCall(dc.url, boardPayload(T)); dc.msg = j.id;
  await env.DB.prepare("UPDATE teams SET dc=json_set(dc,'$.msg',?) WHERE id=?").bind(j.id, T.id).run();
  return 'sent';
}
// 通知不洗版：同一個人 10 分鐘內的變動合併成同一則（改舊訊息不會再跳通知）；看板本身永遠是「編輯」同一則
const MERGE_MS = 10 * 60000;
async function dcNotify(env, teamIds, note) {
  for (const id of teamIds) {
    const T = await loadTeam(env, id); if (!T || !T.dc.url) continue;
    try {
      const n = typeof note === 'function' ? note(T) : note;
      if (n && T.dc.notify !== false) {
        const key = n.uid || '_', lines = n.lines || [{ k: 'x' + now(), t: n }], nt = (T.dc.notes = T.dc.notes || {}), cur = nt[key];
        if (cur && now() - cur.t < MERGE_MS && cur.msg) {
          lines.forEach(l => { const i = cur.lines.findIndex(o => o.k === l.k); if (i >= 0) cur.lines[i] = l; else cur.lines.push(l); });
          cur.lines = cur.lines.filter(l => l.t); cur.t = now();
          try { await dcCall(T.dc.url, { content: cur.lines.map(l => l.t).join('\n') || '（已改回原本的時間）', allowed_mentions: { parse: [] } }, cur.msg); }
          catch (e) { nt[key] = null; }
        }
        if (!nt[key] || now() - nt[key].t >= MERGE_MS || !nt[key].msg) {
          const ls = lines.filter(l => l.t);
          if (ls.length) { const j = await dcCall(T.dc.url, { username: 'Raid Notes 團練', allowed_mentions: { parse: [] }, content: ls.map(l => l.t).join('\n') }); nt[key] = { msg: j.id, t: now(), lines: ls }; }
        }
        Object.keys(nt).forEach(k => { if (nt[k] && now() - nt[k].t > 86400000) delete nt[k]; });
        await env.DB.prepare("UPDATE teams SET dc=json_set(dc,'$.notes',json(?)) WHERE id=?").bind(JSON.stringify(nt), T.id).run();
      }
      await dcBoard(env, T);
    } catch (e) { /* Discord 掛了不影響存檔 */ }
  }
}

/* ---------- 行事曆訂閱 ---------- */
async function icsFeed(env, cal) {
  const u = await env.DB.prepare('SELECT id FROM users WHERE cal=?').bind(cal).first();
  if (!u) return new Response('not found', { status: 404 });
  const ids = await myTeamIds(env, u.id);
  const z = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = [];
  for (const id of ids) {
    const T = await loadTeam(env, id); if (!T) continue;
    T.conf.forEach(c => {
      const base = Date.parse(c.date + 'T00:00:00Z') - TZ_OFF * 60000;
      ev.push(['BEGIN:VEVENT', `UID:${c.date}-${T.id}@raid-notes`, `DTSTAMP:${z(now())}`, `DTSTART:${z(base + c.from * 60000)}`, `DTEND:${z(base + c.to * 60000)}`,
        `SUMMARY:${T.name} 團練${confShort(T, c).warn ? '（缺人）' : ''}`, 'URL:https://laneblossom.github.io/raid-notes/sched.html', 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:30 分鐘後團練', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    });
  }
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Raid Notes//Sched//ZH', 'X-WR-CALNAME:Raid Notes 團練', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...ev, 'END:VCALENDAR'].join('\r\n');
  return new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}

/* ---------- 驗證輸入 ---------- */
const okSlot = s => /^(MT|ST|T\d|H\d|D\d|SUB)$/.test(s);
function cleanTime(o) {
  const t = v => Math.max(0, Math.min(SPAN, Math.round(+v / STEP) * STEP || 0));
  return o && o.off ? { off: true } : { from: t(o.from), to: Math.max(t(o.to), t(o.from) + STEP) };
}
function cleanAvail(b) {
  const weekly = {}; for (let k = 0; k < 7; k++) { const w = (b.weekly || {})[k] || {}; const c = cleanTime(w); weekly[k] = { on: !!w.on, from: c.from, to: c.to }; }
  const ov = {}; const today = iso(addD(twNow(), -60));
  Object.entries(b.ov || {}).forEach(([k, v]) => { if (/^\d{4}-\d\d-\d\d$/.test(k) && k >= today) ov[k] = cleanTime(v); });
  if (Object.keys(ov).length > 400) bad(400, '太多筆');
  return { weekly, ov };
}
const cleanProf = p => ({ ign: clip(p.ign, 40), world: clip(p.world, 30), main: clip(p.main, 12), alts: (Array.isArray(p.alts) ? p.alts : []).slice(0, 25).map(x => clip(x, 12)),
  tp: ['MT', 'ST'].includes(p.tp) ? p.tp : 'any', title: clip(p.title, 12), titles: (Array.isArray(p.titles) ? p.titles : []).slice(0, 3).map(x => clip(x, 12)) });
function cleanComp(c) { if (!Array.isArray(c) || c.length !== 8 || !c.every(okSlot)) bad(400, '配置不正確'); return c; }

/* ---------- 揪團：沿用同步碼身分，群組資料和固定團分開 ---------- */
const POOL_NAMES = {"ifrit":"極伊弗利特","garuda":"極迦樓羅","titan":"極泰坦","levi":"極利維坦","ramuh":"極拉姆","shiva":"極濕婆","bism":"極俾斯麥","ravana":"極羅波那","sephi":"極魔神賽菲羅特","nidhogg":"極尼德霍格","sophia":"極女神索菲亞","zurvan":"極鬼神祖爾宛","susano":"極須佐之男","lakshmi":"極吉祥天女","shinryu":"極神龍","byakko":"極白虎","tsuku":"極月讀","suzaku":"極朱雀","seiryu":"極青龍","rath":"極火龍","titania":"極緹坦妮雅","innoc":"極無瑕靈君","hades":"極黑迪斯","ruby":"極紅寶石武器","wol":"極光之戰士","emerald":"極綠寶石武器","diamond":"極鑽石武器","zodiark":"極佐狄亞克","hydae":"極海德林","endsinger":"極終極之戰","barba":"極巴爾巴莉希亞","rubi":"極盧比坎特","golbez":"極高貝扎","zeromus":"極澤羅姆斯","vali":"極艷翼蛇鳥","zoraal":"極佐拉加","queen":"極永恆女王","zelenia":"極澤蓮尼亞","necron":"極永恆黑暗","unreal":"本期幻巧戰"};
const POOL_RAIDS = new Set(Object.keys(POOL_NAMES));
const MAX_POOL_RAIDS = 5;
const POOL_ROLES = [['騎士','戰士','暗黑騎士','絕槍戰士'],['白魔法師','占星術士'],['學者','賢者'],['武僧','龍騎士','忍者','武士','釤鐮客','蝰蛇劍士','吟遊詩人','機工士','舞者','黑魔法師','召喚師','赤魔法師','繪靈法師']];
const POOL_TITLES = new Set('one sprout tank tank2 pure shield both heal4 melee melee2 range caster dps2 dps3 dps13 crys crys1'.split(' '));
for(const job of 'pld war drk gnb whm sch ast sge mnk drg nin sam rpr vpr brd mch dnc blm smn rdm pct'.split(' '))POOL_TITLES.add('one-'+job);
const poolDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d+'T00:00Z')) && iso(new Date(d+'T00:00Z'))===d;
const poolList = (v,n,f) => Array.isArray(v)?[...new Set(v.filter(f))].slice(0,n):[];
const poolMap = (input, valid, transform) => Object.fromEntries(Object.entries(input||{}).filter(([k,v])=>valid(k,v)).map(([k,v])=>[k,transform(v)]));
const poolSetting = p => ({
  raids:poolList(p.raids,40,r=>POOL_RAIDS.has(r)), open:p.open==='staff'?'staff':'all',
  minExp:Number.isInteger(p.minExp)?Math.min(8,Math.max(0,p.minExp)):0, unrealName:clip(p.unrealName,45).trim(), selfFill:p.selfFill===true
});
function weeklyWindow(w0){
  const out={};
  for(let i=0;i<7;i++){
    const w=w0?.[i],f=w?.from,t=w?.to;
    out[i]=w?.on&&Number.isInteger(f)&&Number.isInteger(t)&&f%STEP===0&&t%STEP===0&&f>=0&&t<=SPAN&&t>f?{on:true,from:f,to:t}:{on:false,from:1140,to:1380};
  }
  return out;
}
function poolPrefs(b) {
  const st=['today','week','busy'].includes(b.st?.k)?b.st.k:'free';
  const jobs=POOL_ROLES.flat();
  const r={
    st:{k:st,until:st==='today'?iso(twNow()):st==='week'?iso(addD(resetWeek(twNow()),6)):''},
    notify:b.notify===true,
    interest:poolMap(b.interest,(k,v)=>POOL_RAIDS.has(k)&&['need','help','no'].includes(v),v=>v),
    ord:poolList(b.ord,21,j=>jobs.includes(j)), joff:poolList(b.joff,21,j=>jobs.includes(j)),
    off:poolMap(b.off,(k,v)=>poolDay(k)&&k>=iso(addD(twNow(),-1))&&k<=iso(addD(twNow(),120))&&v===true,()=>true)
  };
  if(Array.isArray(b.ttl)) r.ttl=poolList(b.ttl,3,t=>POOL_TITLES.has(t));
  if(b.wk && typeof b.wk==='object')r.wk=weeklyWindow(b.wk);
  return r;
}
function poolProgress(b) {
  const end=addD(resetWeek(twNow()),6), week=iso(end), legacy=iso(addD(end,-1)), today=iso(twNow());
  return {
    st:poolMap(b.st,(r,x)=>POOL_RAIDS.has(r)&&['need','help','no','un'].includes(x),x=>x),
    got:poolMap(b.got,(r,x)=>POOL_RAIDS.has(r)&&x===true,()=>true),
    lv:poolMap(b.lv,(r,x)=>POOL_RAIDS.has(r)&&Number.isInteger(x)&&x>=0&&x<=4,x=>x),
    tot:poolMap(b.tot,(r,x)=>POOL_RAIDS.has(r)&&Number.isInteger(x)&&x>=0&&x<=99,x=>x),
    wkov:poolMap(b.wkov,(r,x)=>POOL_RAIDS.has(r)&&['help','no'].includes(x?.k)&&(x.until===week||(today<=legacy&&x.until===legacy)),x=>({k:x.k,until:x.until})),
    discordId:/^\d{17,20}$/.test(b.discordId||'')?String(b.discordId):''
  };
}
function poolProfile(row, own) {
  const p=J(row.prof,{}), pr=poolProgress(J(row.progress, {}) || {});
  if(!own)delete pr.discordId;
  return {...cleanProf(p), ign:clip(p.ign,40)||'未設定名稱',...pr};
}
async function poolMember(env,gid,uid) {
  const g=await env.DB.prepare('SELECT g.* FROM pool_groups g JOIN pool_members m ON m.gid=g.id WHERE g.id=? AND m.uid=?').bind(gid,uid).first();
  if(!g)bad(404,'找不到群組，或你已不在群組裡');
  return g;
}
const poolRows = async function(env,gid) {
  return (await env.DB.prepare('SELECT m.uid,m.prefs,u.prof,u.weekly,u.ov,u.raid_status,p.data AS progress FROM pool_members m JOIN users u ON u.id=m.uid LEFT JOIN pool_progress p ON p.uid=m.uid WHERE m.gid=? ORDER BY m.joined,m.uid').bind(gid).all()).results;
};
function poolSess(r){
  return {id:r.id,date:r.day,from:r.start,duration:r.duration??120,raid:r.raid,lu:J(r.lineup,[]),by:r.by_uid,ok:J(r.yes,[]),no:J(r.no,[]),state:r.state,started:r.started_at||null,revision:r.revision};
}
async function poolState(env,u) {
  const users={},groups={},ext={};
  const own=await env.DB.prepare('SELECT data AS progress FROM pool_progress WHERE uid=?').bind(u.id).first();
  users[u.id]={prof:poolProfile({...u,...own},true),...pubUser(u)};
  const gs=(await env.DB.prepare('SELECT g.* FROM pool_groups g JOIN pool_members m ON m.gid=g.id WHERE m.uid=? ORDER BY g.created').bind(u.id).all()).results;
  const floor=iso(addD(twNow(),-30)), peopleByGroup={}, sessionsByGroup={}, fillsBySession={};
  if(gs.length){
    const [pm,ps,pf]=await env.DB.batch([
      env.DB.prepare('SELECT m.gid,m.uid,m.prefs,u.prof,u.weekly,u.ov,u.raid_status,p.data AS progress FROM pool_members own JOIN pool_members m ON m.gid=own.gid JOIN users u ON u.id=m.uid LEFT JOIN pool_progress p ON p.uid=m.uid WHERE own.uid=? ORDER BY m.joined,m.uid').bind(u.id),
      env.DB.prepare("SELECT s.* FROM pool_members own JOIN pool_sessions s ON s.gid=own.gid WHERE own.uid=? AND s.day>=? AND s.state IN ('lock','done') ORDER BY s.day,s.start").bind(u.id,floor),
      env.DB.prepare(`SELECT f.* FROM pool_fill_requests f JOIN pool_sessions s ON s.id=f.sid
        JOIN pool_groups g ON g.id=s.gid JOIN pool_members own ON own.gid=s.gid AND own.uid=?
        JOIN pool_members applicant ON applicant.gid=s.gid AND applicant.uid=f.uid
        WHERE s.state='lock' AND s.started_at IS NULL AND s.day>=? AND (f.uid=own.uid OR g.owner=own.uid OR s.by_uid=own.uid)
        ORDER BY f.created,f.uid`).bind(u.id,floor)
    ]);
    for(const r of pm.results)(peopleByGroup[r.gid]||=[]).push(r);
    for(const r of ps.results)(sessionsByGroup[r.gid]||=[]).push(r);
    for(const r of pf.results)(fillsBySession[r.sid]||=[]).push(r);
  }
  for(const gr of gs) {
    const ms=peopleByGroup[gr.id]||[], members=ms.map(m=>m.uid), allowed=new Set(members);
    const g=groups[gr.id]={name:gr.name,owner:gr.owner,code:gr.code,dcOn:!!gr.webhook,notifyMe:false,deps:[],...poolSetting(J(gr.settings,{})),members,sess:[],plays:{},wk:{},ttl:{},customTitle:{},st:{},ord:{},off:{},dateSlots:{},joff:{},interest:{}};
    for(const m of ms){
      if(!users[m.uid])users[m.uid]={prof:poolProfile(m,false),weekly:J(m.weekly,{}),ov:{},status:raidStatus(m)};
      const p=J(m.prefs,{})||{};
      if(m.uid===u.id)g.notifyMe=p.notify===true;
      if(typeof p.customTitle==='string'&&p.customTitle)g.customTitle[m.uid]=p.customTitle;
      for(const k of ['wk','ttl','st','ord','off','joff','interest'])if(p[k]!=null)g[k][m.uid]=p[k];
      const dateSlots=poolMap(p.dateSlots,(date,slot)=>poolDay(date)&&date>=iso(addD(twNow(),-1))&&date<=iso(addD(twNow(),120))&&slot?.on===true,x=>x);
      if(Object.keys(dateSlots).length)g.dateSlots[m.uid]=dateSlots;
    }
    const ss=sessionsByGroup[gr.id]||[];
    g.sess=ss.filter(r=>r.state!=='done'||gr.owner===u.id||r.by_uid===u.id||(J(r.lineup,[]).some(x=>x?.uid===u.id)&&!J(r.no,[]).includes(u.id))).map(r=>{const s=poolSess(r);s.lu=s.lu.map(x=>x&&allowed.has(x.uid)?x:null);s.no=s.no.filter(x=>allowed.has(x));s.fills=(fillsBySession[s.id]||[]).filter(f=>(!s.lu[f.slot]||s.no.includes(s.lu[f.slot].uid))&&!s.lu.some(x=>x?.uid===f.uid&&!s.no.includes(f.uid))).map(f=>({uid:f.uid,slot:f.slot,job:f.job}));s.rn=(s.raid==='unreal'&&g.unrealName)||POOL_NAMES[s.raid]||s.raid;return s});
    for(const s of g.sess)if(s.date>=iso(resetWeek(twNow()))) for(const x of s.lu){if(x&&!s.no.includes(x.uid))g.plays[x.uid]=(g.plays[x.uid]||0)+1}
  }
  // 其他群組及固定團只分享忙碌時間，不分享群組、人員或副本細節。
  const ids=Object.keys(users);
  if(ids.length){
    for(let i=0;i<ids.length;i+=45){
      const part=ids.slice(i,i+45), params=part.map(()=>'?').join(',');
      const q=env.DB.prepare(`SELECT b.uid,s.day,s.start,s.gid,'pool' AS kind,s.duration AS len FROM pool_bookings b JOIN pool_sessions s ON s.id=b.id WHERE b.uid IN (${params}) AND s.day>=?
        UNION ALL SELECT m.user_id,json_extract(j.value,'$.date'),json_extract(j.value,'$.from'),'', 'team',json_extract(j.value,'$.to')-json_extract(j.value,'$.from')
         FROM members m JOIN teams t ON t.id=m.team_id,json_each(t.conf) j WHERE m.user_id IN (${params}) AND json_extract(j.value,'$.date')>=?`);
      // 分兩批以配合 D1 SQL 綁定數上限（見下面的 chunk 大小）。
      const {results}=await q.bind(...part,floor,...part,floor).all();
      for(const b of results)if(b.kind==='team'||!groups[b.gid]) (ext[b.uid]||=[]).push({date:b.day,from:b.start,to:b.start+b.len,what:'其他場次'});
    }
  }
  return {me:u.id,users,groups,ext,discordLinkAvailable:dcLinkEnabled(env)};
}
function poolLineup(body,ms) {
  if(!Array.isArray(body.lu)||body.lu.length!==8||!body.lu.some(Boolean))bad(400,'名單格式不正確');
  const m=new Map(ms.map(x=>[x.uid,x])), seen=new Set();
  return body.lu.map((x,i)=>{
    if(x===null)return null;
    const user=m.get(x?.uid),p=J(user?.prof,{}),roles=POOL_ROLES[i<2?0:i===2?1:i===3?2:3];
    if(!user||seen.has(x.uid)||!roles.includes(x.job)||![p.main,...(Array.isArray(p.alts)?p.alts:[])].includes(x.job)||J(user.prefs,{}).joff?.includes(x.job))bad(400,'名單有重複或不能打該位置的成員');
    seen.add(x.uid);return {uid:x.uid,job:x.job};
  });
}
const poolMentionId = m => (J(m.prefs,{})||{}).notify===true
  ? poolProgress(J(m.progress,{})||{}).discordId : '';
export function poolDiscordMentions(ms,ids) {
  const targets=new Set(ids);
  return [...new Set(ms.filter(m=>targets.has(m.uid)).map(poolMentionId).filter(Boolean))];
}
const poolDiscordPlain = (value,max) => clip(value,max)
  .replace(/[\\`*_~|\[\]>]/g,'\\$&')
  .replace(/</g,'＜').replace(/@/g,'＠').replace(/[\r\n\u2028\u2029]+/g,' ');
function poolOpenNotice(g,raid,date,from,members,lineup,yes,duration=120) {
  const pending=lineup.filter(x=>x&&!yes.includes(x.uid)).map(x=>x.uid);
  const byId=new Map(members.map(m=>[m.uid,m]));
  const mentions=poolDiscordMentions(members,pending);
  const names=pending.map(uid=>{
    const m=byId.get(uid);
    const dc=m&&poolMentionId(m);
    return dc?'<@'+dc+'>':poolDiscordPlain(J(m?.prof,{}).ign||'未設定名稱',40);
  });
  const title=poolDiscordPlain(g.name,50)+'｜'+poolDiscordPlain(raid,60);
  const time=date+' '+tlL(from)+'–'+tlL(from+duration)+'（台灣時間）';
  const status=names.length?'待確認（'+names.length+' 人）：'+names.join('、'):'目前沒有人需要確認。';
  const link='https://laneblossom.github.io/raid-notes/pool.html#g='+encodeURIComponent(g.id);
  return {mentions,content:title+'\n'+time+'\n'+status+'\n到揪團頁回覆是否能到：<'+link+'>'};
}
async function poolPing(env,g,label,ids=[],prepared=null) {
  if(!g.webhook)return false;
  const mentions=prepared?.mentions??(ids.length?poolDiscordMentions(await poolRows(env,g.id),ids):[]);
  const content=prepared?.content??(clip(label,1300)+(mentions.length?'\n'+mentions.map(x=>'<@'+x+'>').join(' '):''));
  // Never follow a webhook redirect: its URL contains a credential.
  const r=await fetch(g.webhook+'?wait=true',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json'},body:JSON.stringify({
    username:'Raid Notes 揪團',allowed_mentions:{parse:[],users:mentions},content
  })});
  if(!r.ok){
    const code=(await r.json().catch(()=>null))?.code;
    throw Object.assign(new Error('discord delivery failed'),{discordStatus:r.status,discordCode:Number.isInteger(code)?code:null});
  }
  return true;
}
async function poolSendOpenNotice(env,g,raid,date,from,members,lu,yes,duration){
  if(!g.webhook)return 'not_configured';
  const started=now();
  let stage='compose';
  try{
    const notice=poolOpenNotice(g,raid,date,from,members,lu,yes,duration);
    stage='send';
    await poolPing(env,g,'',[],notice);
    console.info('pool_open_discord_sent',now()-started);
    return 'sent';
  }catch(e){
    // Log only known error categories: messages and response bodies may contain webhook credentials.
    const kind=['TimeoutError','AbortError','TypeError','ReferenceError','RangeError','SyntaxError'].includes(e?.name)?e.name:'Error';
    console.warn('pool_open_discord',e?.discordStatus||null,e?.discordCode||null,stage,kind,now()-started);
    if(e?.discordCode===220001)return 'thread_required';
    if(e?.discordStatus===401||e?.discordStatus===403||e?.discordStatus===404)return 'check_webhook';
    return e?.discordStatus?'rejected':'unconfirmed';
  }
}
async function poolPersist(stmt){
  try{return await stmt.run()}catch(e){if(String(e.message).includes('pool_time_conflict'))bad(409,'時間重疊，請更新名單或改時段');throw e}
}
/* Discord identify only. Sync code remains the Raid Notes login. */
const DC_LINK_PATH='/api/pool/discord/';
const DC_REDIRECT='https://raid-notes-api.laneblossom-dev.workers.dev'+DC_LINK_PATH+'callback';
const DC_RETURN='https://laneblossom.github.io/raid-notes/me.html';
const DC_ID=/^\d{17,20}$/;
const dcLinkEnabled=env=>DC_ID.test(env.DISCORD_CLIENT_ID||'');
const dcProof=/^[A-Z2-9]{56}$/;
async function dcChallenge(verifier){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function discordCallback(url){
  const q=url.searchParams;
  const state=q.get('state')||'',code=q.get('code')||'',issuer=q.get('iss');
  const view=new URL(DC_RETURN);
  const data=new URLSearchParams();
  if(dcProof.test(state))data.set('state',state);
  if(q.has('error'))data.set('result','cancelled');
  else if(dcProof.test(state)&&code&&code.length<=512&&(!issuer||issuer==='https://discord.com'))data.set('code',code);
  else data.set('result','invalid');
  view.hash='discord-return&'+data.toString();
  return new Response(null,{status:303,headers:{Location:view.href,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}
async function discordStart(env,u){
  if(!dcLinkEnabled(env))bad(503,'網站還沒開放 Discord 連結，可以先手動填 ID');
  const state=rnd(56),proof=rnd(56), until=now()+10*60000;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM discord_link_states WHERE expires<=?').bind(now()),
    env.DB.prepare(`INSERT INTO discord_link_states(uid,state_hash,proof_hash,expires) VALUES(?,?,?,?)
      ON CONFLICT(uid) DO UPDATE SET state_hash=excluded.state_hash,proof_hash=excluded.proof_hash,expires=excluded.expires`)
      .bind(u.id,await sha(state),await sha(proof),until)
  ]);
  const url=new URL('https://discord.com/oauth2/authorize');
  url.search=new URLSearchParams({
    client_id:env.DISCORD_CLIENT_ID,response_type:'code',redirect_uri:DC_REDIRECT,scope:'identify',state,
    code_challenge:await dcChallenge(proof),code_challenge_method:'S256'
  });
  return {url:url.href,state,proof,until};
}
async function discordFinish(env,u,b){
  if(!dcLinkEnabled(env))bad(503,'網站還沒開放 Discord 連結');
  if(typeof b.state!=='string'||typeof b.proof!=='string'||!dcProof.test(b.state)||!dcProof.test(b.proof)||
     typeof b.code!=='string'||!b.code||b.code.length>512)bad(400,'連結資料不正確，請重試');
  const match=await env.DB.prepare('DELETE FROM discord_link_states WHERE uid=? AND state_hash=? AND proof_hash=? AND expires>? RETURNING uid')
    .bind(u.id,await sha(b.state),await sha(b.proof),now()).first();
  if(!match)bad(400,'這次連結已失效，請回個人設定重試');
  const params=new URLSearchParams({grant_type:'authorization_code',client_id:env.DISCORD_CLIENT_ID,
    code:b.code,redirect_uri:DC_REDIRECT,code_verifier:b.proof});
  // PKCE does not require a shared secret. If the app has one configured, keep it server-side.
  if(env.DISCORD_CLIENT_SECRET)params.set('client_secret',env.DISCORD_CLIENT_SECRET);
  const token=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',body:params,redirect:'manual',signal:AbortSignal.timeout(10000)});
  if(!token.ok)bad(502,'Discord 沒有完成授權，請再試一次');
  const t=await token.json();
  if(typeof t.access_token!=='string'||String(t.token_type).toLowerCase()!=='bearer')bad(502,'Discord 授權回應不完整');
  const r=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+t.access_token},redirect:'manual',signal:AbortSignal.timeout(10000)});
  if(!r.ok)bad(502,'Discord 沒有回傳帳號資料，請再試一次');
  const profile=await r.json();
  if(typeof profile.id!=='string'||!DC_ID.test(profile.id))bad(502,'無法辨識 Discord 使用者');
  await env.DB.prepare(`INSERT INTO pool_progress(uid,data) VALUES(?,?)
    ON CONFLICT(uid) DO UPDATE SET data=json_set(data,'$.discordId',?)`)
    .bind(u.id,JSON.stringify({discordId:profile.id}),profile.id).run();
  // Access/refresh tokens, username, guilds and other data are never saved.
  return {ok:true,discordId:profile.id};
}

function fillRoles(slot){return POOL_ROLES[slot<2?0:slot===2?1:slot===3?2:3]}
async function fillTimeConflict(env,s,uid) {
  return env.DB.prepare(`SELECT 1 AS conflict FROM pool_bookings b
    WHERE b.uid=? AND b.id<>? AND b.start_min<julianday(?)*1440+? AND b.end_min>julianday(?)*1440+?
    UNION ALL SELECT 1 FROM members m JOIN teams t ON t.id=m.team_id, json_each(t.conf) c
    WHERE m.user_id=?
      AND (julianday(json_extract(c.value,'$.date'))-julianday(?))*1440+json_extract(c.value,'$.from') < ?
      AND (julianday(json_extract(c.value,'$.date'))-julianday(?))*1440+json_extract(c.value,'$.to') > ?
    LIMIT 1`).bind(uid,s.id,s.date,s.from+s.duration,s.date,s.from,uid,s.date,s.from+s.duration,s.date,s.from).first();
}
async function handlePoolFill(env,s,id,u,b,staff,settings) {
  const {action}=b;
  if(action==='fill-withdraw'||action==='fill-reject'){
    if(action==='fill-reject'&&!staff)bad(403,'只有開團者或團主能審核補位');
    const target=action==='fill-withdraw'?u.id:b.uid;
    if(typeof target!=='string'||!target)bad(400,'找不到申請人');
    await env.DB.prepare('DELETE FROM pool_fill_requests WHERE sid=? AND uid=?').bind(s.id,target).run();
    return {ok:true};
  }
  if(Date.parse(s.date+'T00:00Z')+(s.from+s.duration-TZ_OFF)*60000<=now())bad(409,'這場時間已經過了');
  const approving=action==='fill-approve';
  if(approving&&!staff)bad(403,'只有開團者或團主能審核補位');
  const who=approving?b.uid:u.id;
  if(typeof who!=='string'||!who)bad(400,'找不到申請人');
  const request=approving?await env.DB.prepare('SELECT * FROM pool_fill_requests WHERE sid=? AND uid=?').bind(s.id,who).first():null;
  if(approving&&!request)bad(409,'這份補位申請已不在清單中');
  if(approving&&(b.slot!==request.slot||b.job!==request.job))bad(409,'補位申請已更新，請重新確認');
  const slot=approving?request.slot:b.slot,job=approving?request.job:b.job;
  if(!Number.isInteger(slot)||slot<0||slot>=8||typeof job!=='string'||!fillRoles(slot).includes(job))bad(400,'這個職業不能補該站位');
  const at=s.lu[slot];
  if(at&&!s.no.includes(at.uid))bad(409,'這個位置已經有人，請重新選擇');
  if(s.lu.some(x=>x?.uid===who)&&!s.no.includes(who))bad(409,'你已經在這場名單裡');
  const candidate=await env.DB.prepare('SELECT u.prof,m.prefs FROM pool_members m JOIN users u ON u.id=m.uid WHERE m.gid=? AND m.uid=?').bind(id,who).first();
  const p=J(candidate?.prof,{}), prefs=J(candidate?.prefs,{});
  if(!candidate||![p.main,...(Array.isArray(p.alts)?p.alts:[])].includes(job)||prefs.joff?.includes(job))bad(400,'這個職業未登記，或已在這個群組停用');
  if(await fillTimeConflict(env,s,who))bad(409,'你在同一時間已經有其他場次');
  if(!approving&&!settings.selfFill){
    const q=await env.DB.prepare(`INSERT INTO pool_fill_requests(sid,uid,slot,job,created)
      SELECT id,?,?,?,? FROM pool_sessions WHERE id=? AND gid=? AND revision=? AND state='lock'
      ON CONFLICT(sid,uid) DO UPDATE SET slot=excluded.slot,job=excluded.job,created=excluded.created`)
      .bind(who,slot,job,now(),s.id,id,s.revision).run();
    if(!q.meta.changes)bad(409,'場次已更新，請重新確認');
    return {ok:true,mode:'requested'};
  }
  // The revision condition and the existing booking trigger guarantee a single winner.
  const next=s.lu.map(x=>x?.uid===who?null:x);
  next[slot]={uid:who,job};
  const no=s.no.filter(x=>x!==who&&x!==at?.uid);
  const ok=[...s.ok.filter(x=>x!==who&&x!==at?.uid),who];
  const q=await poolPersist(env.DB.prepare(`UPDATE pool_sessions SET lineup=?,yes=?,no=?,revision=revision+1
    WHERE gid=? AND id=? AND revision=? AND state='lock'
    AND EXISTS(SELECT 1 FROM pool_members WHERE gid=? AND uid=?)
    AND (?=0 OR EXISTS(SELECT 1 FROM pool_fill_requests WHERE sid=? AND uid=? AND slot=? AND job=?))
    AND (?=1 OR EXISTS(SELECT 1 FROM pool_groups WHERE id=? AND json_extract(settings,'$.selfFill')=1))`)
    .bind(JSON.stringify(next),JSON.stringify(ok),JSON.stringify(no),id,s.id,s.revision,id,who,
      approving?1:0,s.id,who,slot,job,approving?1:0,id));
  if(!q.meta.changes)bad(409,'場次或補位申請已更新，請重新確認');
  await env.DB.prepare('DELETE FROM pool_fill_requests WHERE sid=? AND (uid=? OR slot=?)').bind(s.id,who,slot).run();
  return {ok:true,mode:'joined'};
}

async function handlePool(p,M,b,u,env,ctx) {
  if(p===DC_LINK_PATH+'start'&&M==='POST')return discordStart(env,u);
  if(p===DC_LINK_PATH+'finish'&&M==='POST')return discordFinish(env,u,b);
  if(p==='/api/pool'&&M==='GET')return poolState(env,u);
  if(p==='/api/pool/weekly'&&M==='PUT'){
    if(!b.weekly||typeof b.weekly!=='object')bad(400,'請填平常能玩的時間');
    const weekly=weeklyWindow(b.weekly);
    await env.DB.prepare('UPDATE users SET weekly=? WHERE id=?').bind(JSON.stringify(weekly),u.id).run();
    const ids=await myTeamIds(env,u.id);
    if(ids.length)ctx.waitUntil(dcNotifyFn(env,ids,null));
    return {ok:true,weekly};
  }
  if(p==='/api/pool/progress'&&M==='PUT'){
    if(Object.hasOwn(b,'discordId')){
      if(typeof b.discordId!=='string'||(b.discordId.trim()&&!/^\d{17,20}$/.test(b.discordId.trim())))bad(400,'Discord 使用者 ID 必須是 17～20 位數字');
      b.discordId=b.discordId.trim();
    }
    const updates=[];
    if(Object.hasOwn(b,'tp')){
      if(!['MT','ST','any'].includes(b.tp))bad(400,'坦位只能選 MT、ST 或都可以');
      updates.push(env.DB.prepare("UPDATE users SET prof=json_set(prof,'$.tp',?) WHERE id=?").bind(b.tp,u.id));
    }
    const valid=poolProgress(b), partial=Object.fromEntries(Object.keys(valid).filter(k=>Object.hasOwn(b,k)).map(k=>[k,valid[k]]));
    const keys=Object.keys(partial);
    if(keys.length)updates.push(env.DB.prepare(`INSERT INTO pool_progress(uid,data) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET data=json_set(data,${keys.map(()=> '?,json(?)').join(',')})`)
      .bind(u.id,JSON.stringify(partial),...keys.flatMap(k=>['$.'+k,JSON.stringify(partial[k])])));
    if(updates.length)await env.DB.batch(updates);
    return {ok:true};
  }
  if(p==='/api/pool/groups'&&M==='POST'){
    const name=clip(b.name,50).trim();if(!name)bad(400,'請輸入群組名稱');
    const initial=poolSetting(b);
    if(initial.raids.length>MAX_POOL_RAIDS)bad(400,'群組最多可選 5 個副本');
    const id='p'+rnd(12), code=rnd(4)+'-'+rnd(4);
    const n=await env.DB.prepare('SELECT count(*) AS n FROM pool_members WHERE uid=?').bind(u.id).first();
    if(n.n>=30)bad(409,'已加入 30 個群組');
    await env.DB.batch([
      env.DB.prepare('INSERT INTO pool_groups(id,name,code,owner,settings,created) VALUES(?,?,?,?,?,?)').bind(id,name,code,u.id,JSON.stringify(initial),now()),
      env.DB.prepare('INSERT INTO pool_members(gid,uid,joined) VALUES(?,?,?)').bind(id,u.id,now())
    ]);return {id};
  }
  if(p==='/api/pool/join'&&M==='POST'){
    const code=clip(b.code,12).toUpperCase().trim();
    const g=await env.DB.prepare('SELECT id FROM pool_groups WHERE code=?').bind(code).first();
    if(!g)bad(404,'找不到這組加入碼');
    const s=await env.DB.prepare(`INSERT OR IGNORE INTO pool_members(gid,uid,joined)
      SELECT id,?,? FROM pool_groups WHERE id=? AND code=?
      AND (SELECT count(*) FROM pool_members WHERE gid=?)<30
      AND (SELECT count(*) FROM pool_members WHERE uid=?)<30`).bind(u.id,now(),g.id,code,g.id,u.id).run();
    if(!s.meta.changes&&!await env.DB.prepare('SELECT uid FROM pool_members WHERE gid=? AND uid=?').bind(g.id,u.id).first())bad(409,'群組已滿，或加入碼已更換');
    return {id:g.id,joined:!!s.meta.changes};
  }
  const path=p.match(/^\/api\/pool\/groups\/([\w-]+)(?:\/([\w-]+))?(?:\/([\w-]+))?$/);
  if(!path)bad(404,'沒有這個功能');
  const [,id,act,arg]=path, g=await poolMember(env,id,u.id), owner=g.owner===u.id, settings=poolSetting(J(g.settings,{}));
  if(act==='titles'&&arg&&M==='PUT'){
    if(!owner)bad(403,'只有團主可以授予群組稱號');
    if(typeof b.title!=='string')bad(400,'請輸入稱號');
    const title=b.title.trim();
    if(Array.from(title).length>24||/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(title))bad(400,'稱號最多 24 個字，不能含換行或控制字元');
    const sql=title?"json_set(prefs,'$.customTitle',?)":"json_remove(prefs,'$.customTitle')";
    const update=await env.DB.prepare('UPDATE pool_members SET prefs='+sql+' WHERE gid=? AND uid=? AND EXISTS (SELECT 1 FROM pool_groups WHERE id=? AND owner=?)')
      .bind(...(title?[title]:[]),id,arg,id,u.id).run();
    if(!update.meta.changes)bad(404,'找不到可設定稱號的團員');
    return {ok:true};
  }
  if(act==='prefs'&&M==='PUT'){
    const clean=poolPrefs(b);
    const set=[],remove=[];
    if(Object.hasOwn(b,'dateChanges')){
      if(!b.dateChanges||typeof b.dateChanges!=='object'||Array.isArray(b.dateChanges)||Object.hasOwn(b,'off'))bad(400,'單日時段格式不正確');
      const edits=Object.entries(b.dateChanges),today=twNow();
      if(!edits.length||edits.length>16)bad(400,'一次最多更改 16 天');
      for(const [date,slot] of edits){
        if(!poolDay(date)||date<iso(today)||date>iso(addD(today,120)))bad(400,'只能調整今天起 120 天內的日期');
        const path='$.dateSlots."'+date+'"';
        if(slot===null){remove.push(path);continue}
        const from=slot?.from,to=slot?.to;
        if(!Number.isInteger(from)||!Number.isInteger(to)||from%STEP||to%STEP||from<0||to>SPAN||to<=from)bad(400,'單日時段需要有效的開始與結束');
        set.push(path,JSON.stringify({on:true,from,to}));
        remove.push('$.off."'+date+'"');
      }
    }
    for(const k of ['st','off','wk','ord','joff','ttl','notify','interest'])if(Object.hasOwn(b,k)){
      if(clean[k]===undefined)remove.push('$.'+k);
      else set.push('$.'+k,JSON.stringify(clean[k]));
    }
    if(set.length||remove.length){
      let sql='prefs';
      if(set.length)sql=`json_set(${sql},${Array(set.length/2).fill('?,json(?)').join(',')})`;
      if(remove.length)sql=`json_remove(${sql},${remove.map(()=>'?').join(',')})`;
      await env.DB.prepare(`UPDATE pool_members SET prefs=${sql} WHERE gid=? AND uid=?`).bind(...set,...remove,id,u.id).run();
    }
    return {ok:true};
  }
  if(act==='settings'&&M==='PATCH'){
    if(!owner)bad(403,'只有團主能改群組設定');
    const next=poolSetting({...settings,...b});
    if(next.raids.length>MAX_POOL_RAIDS&&next.raids.some(r=>!settings.raids.includes(r)))bad(400,'群組最多可選 5 個副本，請先取消原有項目');
    const name=clip(b.name,50).trim()||g.name;
    let hook=g.webhook;
    if(Object.hasOwn(b,'webhook')){
      hook=clip(b.webhook,240).trim();
      if(hook&&!/^https:\/\/discord\.com\/api\/webhooks\/\d{17,20}\/[\w-]{30,160}$/.test(hook))bad(400,'Discord Webhook 格式不正確');
    }
    await env.DB.prepare('UPDATE pool_groups SET name=?,settings=?,webhook=? WHERE id=?').bind(name,JSON.stringify(next),hook,id).run();
    return {ok:true};
  }
  if(act==='rotate'&&M==='POST'){
    if(!owner)bad(403,'只有團主可以換碼');
    await env.DB.prepare('UPDATE pool_groups SET code=? WHERE id=?').bind(rnd(4)+'-'+rnd(4),id).run();return {ok:true};
  }
  if(act==='members'&&arg&&M==='DELETE'){
    if(!owner&&arg!==u.id)bad(403,'只有團主能移除其他成員');
    if(arg===g.owner)bad(400,'團主不能退出自己的群組');
    await env.DB.prepare('DELETE FROM pool_members WHERE gid=? AND uid=?').bind(id,arg).run();return {ok:true};
  }
  if(act==='ping'&&M==='POST'){
    if(!owner)bad(403,'只有團主可以發集合訊息');
    if(!POOL_RAIDS.has(b.raid)||!settings.raids.includes(b.raid))bad(400,'副本不在群組清單內');
    if(!g.webhook)bad(409,'群組還沒設定 Discord 通知');
    const time=now();
    const claim=await env.DB.prepare('UPDATE pool_groups SET ping_at=? WHERE id=? AND ping_at<=?').bind(time,id,time-60000).run();
    if(!claim.meta.changes)bad(429,'剛發過通知，等一分鐘再發');

    try{await poolPing(env,g,g.name+'｜'+((b.raid==='unreal'&&settings.unrealName)||POOL_NAMES[b.raid])+'：'+(b.ready?'人已齊，可以集合':'還缺人，有空的可以來'));return {ok:true}}
    catch{await env.DB.prepare('UPDATE pool_groups SET ping_at=0 WHERE id=? AND ping_at=?').bind(id,time).run();bad(502,'Discord 沒有接受訊息')}
  }
  if(act==='sessions'&&!arg&&M==='POST'){
    if(!owner&&settings.open!=='all')bad(403,'只有團主可以開團');
    const duration=b.duration===undefined?120:b.duration;
    if(![30,60,90,120].includes(duration))bad(400,'場次時長需為 1～4 飯');
    if(!poolDay(b.date)||b.date<iso(addD(twNow(),-1))||b.date>iso(addD(twNow(),30))||!Number.isInteger(b.from)||b.from%30||b.from<0||b.from+duration>SPAN||!settings.raids.includes(b.raid))bad(400,'場次時間或副本不正確');
    if(Date.parse(b.date+'T00:00Z')+(b.from+duration-TZ_OFF)*60000<=now())bad(400,'這場時間已經過了');
    const members=await poolRows(env,id);
    const paused=members.some(m=>(Array.isArray(b.lu)?b.lu:[]).some(x=>x?.uid===m.uid)&&raidStatusAt(raidStatus(m),b.date)!=='free');
    if(Array.isArray(b.lu)&&paused)bad(409,'名單有人已設為不排團，請更新名單');
    const lu=poolLineup(b,members),sid='s'+rnd(12), yes=lu.some(x=>x?.uid===u.id)?[u.id]:[];
    await poolPersist(env.DB.prepare("INSERT INTO pool_sessions(id,gid,day,start,raid,by_uid,lineup,yes,duration) VALUES(?,?,?,?,?,?,?,?,?)")
      .bind(sid,id,b.date,b.from,b.raid,u.id,JSON.stringify(lu),JSON.stringify(yes),duration));
    const raid=(b.raid==='unreal'&&settings.unrealName)||POOL_NAMES[b.raid];
    const discord=await poolSendOpenNotice(env,g,raid,b.date,b.from,members,lu,yes,duration);
    return {ok:true,id:sid,discord};
  }
  if(act==='sessions'&&arg&&M==='PATCH'){
    const raw=await env.DB.prepare("SELECT * FROM pool_sessions WHERE gid=? AND id=? AND state='lock'").bind(id,arg).first();
    if(!raw)bad(404,'找不到有效場次');
    const s=poolSess(raw), staff=owner||s.by===u.id;
    if(b.revision!==s.revision)bad(409,'場次已更新，請重新確認');
    if(b.action==='start'||b.action==='finish'){
      if(!staff)bad(403,'只有開團者或團主可以變更出團狀態');
      const starting=b.action==='start';
      if(starting&&s.started)bad(409,'這場已經開打');
      if(!starting&&!s.started)bad(409,'請先標記開打');
      if(starting&&Date.parse(s.date+'T00:00Z')+(s.from+s.duration-TZ_OFF)*60000<=now())bad(409,'這場時間已經過了');
      const result=await env.DB.prepare("UPDATE pool_sessions SET started_at=?,state=?,revision=revision+1 WHERE gid=? AND id=? AND state='lock' AND revision=?")
        .bind(starting?now():s.started,starting?'lock':'done',id,arg,s.revision).run();
      if(!result.meta.changes)bad(409,'場次已更新，請重新確認');
      return {ok:true};
    }
    if(s.started)bad(409,'這場已開打，不能再改名單或取消；可標記結束');
    if(['fill','fill-approve','fill-reject','fill-withdraw'].includes(b.action))return handlePoolFill(env,s,id,u,b,staff,settings);
    let {lu,ok,no,state}=s,next=lu;
    if(b.action==='yes'||b.action==='no'){
      if(!lu.some(x=>x?.uid===u.id)||no.includes(u.id))bad(403,'你不在這場的待確認名單');
      ok=ok.filter(x=>x!==u.id);
      if(b.action==='yes')ok.push(u.id); else no.push(u.id);
    }else if(!staff)bad(403,'只有開團者或團主可以修改場次');
    else if(b.action==='cancel')state='cancel';
    else if(b.action==='lineup'){
      next=poolLineup(b,await poolRows(env,id));
      const keep=x=>next.some(n=>n?.uid===x&&lu.some(v=>v?.uid===x&&v.job===n.job));
      ok=ok.filter(keep); no=no.filter(x=>!next.some(n=>n?.uid===x));
    }else bad(400,'不支援的場次操作');
    const changes=b.action==='lineup'?
      await poolPersist(env.DB.prepare('UPDATE pool_sessions SET lineup=?,yes=?,no=?,revision=revision+1 WHERE gid=? AND id=? AND revision=?').bind(JSON.stringify(next),JSON.stringify(ok),JSON.stringify(no),id,arg,s.revision)):
      await poolPersist(env.DB.prepare('UPDATE pool_sessions SET yes=?,no=?,state=?,revision=revision+1 WHERE gid=? AND id=? AND revision=?').bind(JSON.stringify(ok),JSON.stringify(no),state,id,arg,s.revision));
    if(!changes.meta.changes)bad(409,'場次已更新，請重新確認');
    if(g.webhook&&b.action==='no')ctx.waitUntil(poolPing(env,g,`${g.name}｜${poolProfile(u,true).ign} 無法參加 ${s.date} ${tlL(s.from)}（台灣時間），請看候補。`,[s.by]).catch(()=>{}));
    if(g.webhook&&b.action==='lineup'){
      const changed=next.filter(n=>n&&!lu.some(v=>v?.uid===n.uid&&v.job===n.job)).map(n=>n.uid);
      if(changed.length)ctx.waitUntil(poolPing(env,g,`${g.name}｜${s.date} ${tlL(s.from)}（台灣時間）的名單已更新，請確認。`,changed).catch(()=>{}));
    }
    return {ok:true};
  }
  bad(404,'沒有這個功能');
}

/* ---------- 路由 ---------- */
async function handle(req, env, ctx) {
  const url = new URL(req.url), p = url.pathname, M = req.method;
  if(p===DC_LINK_PATH+'callback'&&M==='GET')return discordCallback(url);
  if (p.startsWith('/cal/') && M === 'GET') return icsFeed(env, p.slice(5).replace(/\.ics$/, ''));
  if (!p.startsWith('/api/')) return new Response('Raid Notes API', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (/^\/api\/(?:note-shares|saved-note-shares)(?:\/|$)/.test(p)) return noteShareRoute(req,env,auth,bad);
  if (/^\/api\/bis-(?:builds|shares)(?:\/|$)/.test(p)) return bisRoute(req,env,auth,bad);
  if(p==='/api/usage-summary'||p.startsWith('/api/usage-summary/'))return analyticsRoute(req,env,auth,bad,authorizeUser);
  const body = (M === 'GET' || M === 'DELETE') ? {} : await req.json().catch(() => ({}));
  if(p.startsWith('/api/google/'))return googleRoute(req,env,body,auth,sha,bad,{newCode,rnd,cleanProf,cleanAvail,now,recordDevice,accountSummary});
  const ip = req.headers.get('CF-Connecting-IP') || 'x';

  // First-time pickup invite: create the account and membership together, or neither.
  if(p==='/api/pool/invite/register' && M==='POST'){
    const invite=typeof body?.invite==='string'?body.invite.trim().toUpperCase():'';
    const ign=typeof body?.ign==='string'?body.ign.trim():'';
    const main=body?.main;
    if(!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(invite))bad(400,'加入碼格式不正確');
    if(!ign||ign.length>40||/[\u0000-\u001f\u007f-\u009f]/.test(ign))bad(400,'請輸入 1～40 字的遊戲名稱');
    if(!POOL_ROLES.some(jobs=>jobs.includes(main)))bad(400,'請選擇主職');
    const target=await env.DB.prepare('SELECT id FROM pool_groups WHERE code=?').bind(invite).first();
    if(!target)bad(404,'找不到這組加入碼，請向團主確認');
    // 同一群組已有同名（不分大小寫、去頭尾空白）的成員：先讓前端問「你以前加入過嗎？」，回答「不是我」才帶 sameName:true 建帳號。
    // 只透露這個名字在群組裡有沒有人用；拿到加入碼的人本來就能加入並看到全部成員。
    if(body?.sameName!==true){
      const same=await env.DB.prepare(`SELECT 1 FROM pool_members m JOIN users u ON u.id=m.uid
        WHERE m.gid=? AND lower(trim(json_extract(u.prof,'$.ign')))=lower(?) LIMIT 1`).bind(target.id,ign).first();
      if(same)bad(409,'群組裡已經有同名的成員','same-name');
    }
    const id='u'+rnd(10), code=newCode(), at=now(), prof=cleanProf({ign,main});
    const [,seat]=await env.DB.batch([
      env.DB.prepare(`INSERT INTO users(id,code_hash,cal,prof,weekly,ov,created,seen)
        SELECT ?,?,?,?,'{}','{}',?,? FROM pool_groups g WHERE g.id=? AND g.code=?
        AND (SELECT count(*) FROM pool_members WHERE gid=g.id)<30`)
        .bind(id,await sha(code),rnd(20),JSON.stringify(prof),at,at,target.id,invite),
      env.DB.prepare('INSERT INTO pool_members(gid,uid,joined) SELECT ?,id,? FROM users WHERE id=?').bind(target.id,at,id)
    ]);
    if(!seat.meta.changes)bad(409,'群組已滿，或加入碼已更換');
    return {id:target.id,userId:id,code,prof,joined:true};
  }

  // 建立新身分
  if (p === '/api/register' && M === 'POST') {
    const code = newCode(), id = 'u' + rnd(10), cal = rnd(20);
    const prof = cleanProf(body.prof || {}); const av = cleanAvail(body.avail || {});
    await env.DB.prepare('INSERT INTO users(id,code_hash,cal,prof,weekly,ov,created,seen) VALUES(?,?,?,?,?,?,?,?)')
      .bind(id, await sha(code), cal, JSON.stringify(prof), JSON.stringify(av.weekly), JSON.stringify(av.ov), now(), now()).run();
    await recordDevice(env, id, req);
    return { code, id };
  }
  // 用同步碼登入（換裝置）：輸錯太多次會被擋
  if (p === '/api/login' && M === 'POST') {
    const f = await env.DB.prepare('SELECT * FROM fails WHERE ip=?').bind(ip).first();
    if (f && f.n >= 10 && now() - f.t < 600000) bad(429, '輸錯太多次，10 分鐘後再試');
    const u = await userByCode(env, body.code || '');
    if (!u) { await env.DB.prepare('INSERT INTO fails(ip,n,t) VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=CASE WHEN ?-t>600000 THEN 1 ELSE n+1 END, t=?').bind(ip, now(), now(), now()).run(); bad(401, '同步碼不正確'); }
    await recordDevice(env, u.id, req);
    return { ok: true, id: u.id };
  }
  // 用加入碼查團（還沒登入也能看團名）
  if (p === '/api/lookup' && M === 'GET') {
    const t = await env.DB.prepare('SELECT id FROM teams WHERE code=?').bind((url.searchParams.get('code') || '').trim().toUpperCase()).first();
    if (!t) bad(404, '找不到這組加入碼');
    const T = await loadTeam(env, t.id);
    return { id: T.id, name: T.name, raid: T.raid, comp: T.comp, members: T.members.map(m => ({ uid: m.uid, slot: m.slot })) };
  }

  const u = await auth(req, env);
  // Private note rows are always scoped to the authenticated account.
  if(p==='/api/personal-notes'&&M==='GET'){
    return {notes:(await env.DB.prepare('SELECT note_key AS key,rev,updated,payload IS NULL AS deleted,title,page FROM personal_notes WHERE uid=?').bind(u.id).all()).results};
  }
  const notePath=p.match(/^\/api\/personal-notes\/([a-z0-9-]{2,40})$/);
  if(notePath){
    const key=notePath[1];
    if(key==='m8stour-'||!key.endsWith('-'))bad(404,'這個筆記無法同步');
    if(M==='GET'){
      const row=await env.DB.prepare('SELECT rev,payload,updated,title,page FROM personal_notes WHERE uid=? AND note_key=?').bind(u.id,key).first();
      if(!row)bad(404,'雲端還沒有這份筆記');
      return {rev:row.rev,payload:row.payload===null?null:JSON.parse(row.payload),updated:row.updated,title:row.title??null,page:row.page??null};
    }
    if(M==='PUT'){
      if(!body||!Number.isSafeInteger(body.base)||body.base<0||body.base>2147483646||!Object.hasOwn(body,'payload'))bad(400,'筆記版本不正確');
      let payload=null;
      if(body.payload!==null){
        const v=body.payload,c=v?.custom;
        if(!v||typeof v!=='object'||Array.isArray(v)||!c||c.v!==1||Array.isArray(c)||![null,'author','blank','empty'].includes(v.tpl))bad(400,'筆記格式不正確');
        const map=k=>c[k]===undefined||(c[k]&&typeof c[k]==='object'&&!Array.isArray(c[k]));
        if(!['party','rows','press','notes','pos','tags'].every(map)||(c.strat!==undefined&&typeof c.strat!=='string'))bad(400,'筆記欄位格式不正確');
        const valid=(o,depth=0)=>depth<12&&(!o||typeof o!=='object'||Object.entries(o).every(([k,x])=>!['__proto__','constructor','prototype'].includes(k)&&valid(x,depth+1)));
        if(!valid(c)||Object.keys(c).some(k=>!['v','party','rows','press','notes','pos','tags','strat'].includes(k)))bad(400,'筆記內有不支援的欄位');
        const all=(value,predicate)=>Object.values(value||{}).every(predicate), str=x=>typeof x==='string';
        if(!all(c.rows,entries=>Array.isArray(entries)&&entries.every(x=>x&&str(x.s)&&str(x.k)&&(x.t==null||str(x.t))))||
           !['party','press','notes','pos'].every(k=>all(c[k],str))||!all(c.tags,x=>Array.isArray(x)&&x.every(str)))bad(400,'筆記內容格式不正確');
        payload=JSON.stringify({custom:c,tpl:v.tpl});
        if(new TextEncoder().encode(payload).length>96*1024)bad(413,'這份筆記太大，請先匯出備份');
      }
      // 多份筆記：nb<id>- 帶名稱和所屬副本頁；舊的頁面前綴筆記不帶（送了也忽略）
      const extra=/^nb[a-z0-9]{4,16}-$/.test(key);
      const title=extra&&typeof body.title==='string'?body.title.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,40)||null:null;
      const page=extra&&typeof body.page==='string'?body.page:null;
      if(page!==null&&(!/^[a-z0-9]{2,40}-$/.test(page)||page==='m8stour-'||page.startsWith('nb')))bad(400,'筆記所屬的副本不正確');
      if(extra&&payload!==null&&body.base===0&&!page)bad(400,'筆記所屬的副本不正確');
      const at=now();
      // 防濫用上限只在「多一份有內容的筆記」時檢查；修改既有筆記、刪除永遠放行
      let added=false;
      if(payload!==null){
        const prev=body.base===0?null:await env.DB.prepare('SELECT payload IS NULL AS gone FROM personal_notes WHERE uid=? AND note_key=?').bind(u.id,key).first();
        if(body.base===0||prev?.gone){
          added=true;
          const {n}=await env.DB.prepare('SELECT COUNT(*) AS n FROM personal_notes WHERE uid=? AND payload IS NOT NULL').bind(u.id).first();
          if(n>=NOTE_LIMITS.notes)bad(409,'帳號的雲端筆記已滿（'+NOTE_LIMITS.notes+' 份），這份先存在這台裝置。刪掉不用的筆記後，會自動補上同步。','notes_quota');
          const day=iso(twNow()),q=await env.DB.prepare('SELECT n FROM note_quota_daily WHERE uid=? AND day=?').bind(u.id,day).first();
          if((q?.n||0)>=NOTE_LIMITS.newPerDay)bad(429,'今天新增的雲端筆記已達 '+NOTE_LIMITS.newPerDay+' 份，其餘先存在這台裝置，明天會自動補上同步。','notes_rate');
        }
      }else if(body.base===0){
        const {n}=await env.DB.prepare('SELECT COUNT(*) AS n FROM personal_notes WHERE uid=?').bind(u.id).first();
        if(n>=NOTE_LIMITS.rows)bad(409,'帳號的雲端筆記紀錄太多，請稍後再試。','notes_quota');
      }
      const wrote=body.base===0?
        await env.DB.prepare('INSERT OR IGNORE INTO personal_notes(uid,note_key,rev,payload,updated,title,page) VALUES(?,?,1,?,?,?,?)').bind(u.id,key,payload,at,title,page).run():
        await env.DB.prepare('UPDATE personal_notes SET rev=rev+1,payload=?,updated=?,title=COALESCE(?,title),page=COALESCE(?,page) WHERE uid=? AND note_key=? AND rev=?').bind(payload,at,title,page,u.id,key,body.base).run();
      if(!wrote.meta.changes)bad(409,'這份筆記已有另一個版本，請先重新同步');
      if(added)await env.DB.prepare('INSERT INTO note_quota_daily(uid,day,n) VALUES(?,?,1) ON CONFLICT(uid,day) DO UPDATE SET n=n+1').bind(u.id,iso(twNow())).run();
      // 刪除紀錄保留 180 天後清掉；每日計數只留 3 天
      ctx?.waitUntil?.(Promise.all([
        env.DB.prepare('DELETE FROM personal_notes WHERE uid=? AND payload IS NULL AND updated<?').bind(u.id,at-180*86400000).run(),
        env.DB.prepare('DELETE FROM note_quota_daily WHERE uid=? AND day<?').bind(u.id,iso(new Date(twNow().getTime()-3*86400000))).run()]).catch(()=>{}));
      return {rev:body.base+1,updated:at};
    }
  }
  if (p === '/api/pool' || p.startsWith('/api/pool/')) {
    if(!body || typeof body!=='object' || Array.isArray(body)) bad(400,'資料格式不正確');
    return handlePool(p,M,body,u,env,ctx);
  }
  if(p==='/api/raid-status'&&M==='GET')return {status:raidStatus(u)};
  if(p==='/api/raid-status'&&M==='PUT'){
    const kind=body.kind;if(!['free','today','week','busy'].includes(kind))bad(400,'請選擇出團狀態');
    const day=twNow(),from=iso(day),until=kind==='today'?from:kind==='week'?iso(addD(resetWeek(day),6)):'';
    const status=kind==='free'?{}:{kind,from,until};
    await env.DB.prepare('UPDATE users SET raid_status=? WHERE id=?').bind(JSON.stringify(status),u.id).run();
    const ids=await myTeamIds(env,u.id);
    if(ids.length)ctx.waitUntil(dcNotifyFn(env,ids,null));
    return {ok:true,status};
  }
  if (p === '/api/state' && M === 'GET') {
    const ids = await myTeamIds(env, u.id), teams = {}, users = { [u.id]: pubUser(u) };
    for (const id of ids) { const T = await loadTeam(env, id); if (!T) continue; teams[id] = teamOut(T); Object.assign(users, T.baseUsers); }
    return { me: { id: u.id, prof: J(u.prof, {}), cal: u.cal, raidStatus:raidStatus(u), ...(Number(u.code_set)===0?{googleOnly:true}:{}) }, users, teams };
  }
  if (p === '/api/me' && M === 'PUT') {
    const np = cleanProf(body.prof || {}), op = J(u.prof, {});
    await env.DB.prepare('UPDATE users SET prof=? WHERE id=?').bind(JSON.stringify(np), u.id).run();
    const clash = [];
    if (np.ign.trim() && (lc(np.ign) !== lc(op.ign) || lc(np.world) !== lc(op.world))) {
      const { results: mine } = await env.DB.prepare('SELECT team_id, ign FROM members WHERE user_id=?').bind(u.id).all();
      const renamed = [];
      for (const r of mine) {
        const T = await loadTeam(env, r.team_id); if (!T) continue;
        if (T.members.some(m => m.uid !== u.id && sameChar(m.ign, m.world, np.ign, np.world))) { clash.push(T.name); continue; }
        if (r.ign === np.ign) continue;
        await env.DB.prepare('UPDATE members SET ign=? WHERE team_id=? AND user_id=?').bind(np.ign, r.team_id, u.id).run();
        renamed.push([r.team_id, r.ign]);
      }
      if (renamed.length) ctx.waitUntil(dcNotifyFn(env, renamed.map(r => r[0]), null));   // 不發改名通知，只更新看板上的名字
    }
    return { ok: true, clash };
  }
  if (p === '/api/rotate' && M === 'POST') {
    // 重設同步碼：舊的立刻失效。已有同步碼的帳號，Google 登入的裝置不能重設（避免工作階段被偷時連同步碼都被換掉）；
    // 用 Google 建立、還沒拿過同步碼的帳號（code_set=0），可以用 Google 登入產生第一組。
    const viaGoogle=googleBearer(req.headers.get('Authorization')?.replace(/^Bearer\s+/i,''));
    if(viaGoogle&&Number(u.code_set)!==0)bad(403,'請使用原本的同步碼登入後再重設');
    const code = newCode();
    const r=await env.DB.prepare('UPDATE users SET code_hash=?, cal=CASE WHEN code_set=0 THEN cal ELSE ? END, code_set=1 WHERE id=? AND code_set=?').bind(await sha(code), rnd(20), u.id, viaGoogle?0:Number(u.code_set)).run();
    if(!r.meta.changes)bad(409,'同步碼剛剛已經產生過，請重新整理');
    return { code };
  }
  if (p === '/api/avail' && M === 'PUT') {
    const av = cleanAvail(body);
    await env.DB.prepare('UPDATE users SET weekly=?, ov=? WHERE id=?').bind(JSON.stringify(av.weekly), JSON.stringify(av.ov), u.id).run();
    const ids = await myTeamIds(env, u.id), n = body.note;
    let note = null;
    if (n && /^\d{4}-\d\d-\d\d$/.test(n.date)) {
      const d = new Date(n.date + 'T00:00Z');
      note = T => { const m = T.members.find(x => x.uid === u.id); if (!m) return null; const who = (m.slot === 'SUB' ? '支援 ' : m.slot + ' ') + nameOf(m);
        const b = bestOfDay(T, d), aft = b ? `→ ${dayName(d)} 變 ${b.n}/${b.total}${b.miss.length ? '，缺 ' + b.miss.join('、') : ''}` : `→ ${dayName(d)} 湊不到 6 人`;
        const t = n.mode === 'off' ? `🙋 **${who}** ${dayName(d)} 請假　${aft}` : n.mode === 'custom' ? `🕐 **${who}** ${dayName(d)} 改成 ${tl(+n.from)}–${tlL(+n.to)}　${aft}` : null;
        const c = T.conf.find(x => x.date === n.date); if(c&&confClosed(c))return null; const sh = c && confShort(T, c);
        // 那天已經確定團練：只講那場的狀況，不講「最佳時段」，免得兩句互相矛盾
        const t2 = c && t ? t.replace(aft, sh.short ? `→ 已確定的團練變 ${sh.n}/${sh.total}` : '→ 已確定的團練照常 ' + sh.total + '/' + sh.total) : t;
        const extra = sh && sh.warn ? `\n**已確定的 ${dayName(d)} 團練現在缺 ${sh.miss.join('、')}**，請團長到網站決定照打還是取消` : '';
        // 只在影響「這週」或「已確定團練那天」時才發通知，下週以後的一般請假只更新看板
        if (!c && n.date > iso(addD(resetWeek(twNow()), 6))) return null;
        return { uid: u.id, lines: [{ k: n.date, t: t2 && t2 + extra }] }; };
      if (n.date < iso(twNow()) || n.date > iso(addD(twNow(), 13))) note = null;   // 兩週外的變動一律不通知
    }
    ctx.waitUntil(dcNotifyFn(env, ids, note));
    return { ok: true };
  }
  if (p === '/api/teams' && M === 'POST') {
    const name = clip(body.name, 30).trim(); if (!name) bad(400, '請填團名');
    const id = 't' + rnd(10); let code; for (let i = 0; i < 5; i++) { code = rnd(4) + '-' + rnd(3); if (!await env.DB.prepare('SELECT 1 FROM teams WHERE code=?').bind(code).first()) break; }
    await env.DB.prepare('INSERT INTO teams(id,name,raid,code,leader,comp,created) VALUES(?,?,?,?,?,?,?)').bind(id, name, clip(body.raid, 30), code, u.id, JSON.stringify(cleanComp(body.comp || DEF_COMP)), now()).run();
    return { id, code };
  }
  if (p === '/api/join' && M === 'POST') {
    const t = await env.DB.prepare('SELECT id FROM teams WHERE code=?').bind(clip(body.code, 12).trim().toUpperCase()).first();
    if (!t) bad(404, '找不到這組加入碼');
    const T = await loadTeam(env, t.id), slot = String(body.slot || '');
    if (!okSlot(slot) || (slot !== 'SUB' && !T.comp.includes(slot))) bad(400, '定位不正確');
    if (slot !== 'SUB' && T.members.some(m => m.slot === slot && m.uid !== u.id)) bad(409, '這個定位已經有人了');
    const covers = slot === 'SUB' ? (Array.isArray(body.covers) ? body.covers : []).filter(s => T.comp.includes(s)) : [];
    if (!T.members.some(m => m.uid === u.id) && T.members.length >= 20) bad(400, '這團人數已滿');
    const myWorld = J(u.prof, {}).world;   // 同一個角色（ID＋伺服器）不能用兩個身分加同一團（多半是換了裝置沒登入）；不同伺服器同名可以
    if (T.members.some(m => m.uid !== u.id && sameChar(m.ign, m.world, body.ign, myWorld))) bad(409, '這團已經有「' + clip(body.ign, 40).trim() + '」了。如果是你換了裝置，請到個人設定用同步碼登入原本的身分，不要重新加入');
    await env.DB.prepare('INSERT INTO members(team_id,user_id,slot,job,ign,covers,joined) VALUES(?,?,?,?,?,?,?) ON CONFLICT(team_id,user_id) DO UPDATE SET slot=excluded.slot, job=excluded.job, ign=excluded.ign, covers=excluded.covers')
      .bind(T.id, u.id, slot, clip(body.job, 12), clip(body.ign, 40), JSON.stringify(covers), now()).run();
    ctx.waitUntil(dcNotifyFn(env, [T.id], null));
    return { id: T.id };
  }
  const tm = p.match(/^\/api\/teams\/([\w-]+)(\/[\w-]+)?(\/[\w-]+)?$/);
  if (tm) {
    const id = tm[1], sub = tm[2] || '', arg = (tm[3] || '').slice(1);
    if (sub === '' && M === 'PATCH') {
      const T = await requireLeader(env, u, id);
      // 版本檢查：base＝前端上次載入時的團名／副本／配置；和現在不一樣代表別人剛改過，不覆蓋（沒帶 base 的舊頁面照舊接受）
      const base = body.base && typeof body.base === 'object' ? body.base : null;
      if (base && ((base.name !== undefined && base.name !== T.name) || (base.raid !== undefined && base.raid !== T.raid) || (base.comp !== undefined && JSON.stringify(base.comp) !== JSON.stringify(T.comp)))) bad(409, '別人剛改過這團的團名或設定，已重新載入');
      const name = body.name != null ? clip(body.name, 30).trim() || T.name : T.name, raid = body.raid != null ? clip(body.raid, 30) : T.raid;
      const comp = body.comp ? cleanComp(body.comp) : T.comp;
      const isMem = x => T.members.some(m => m.uid === x);
      let leader = T.leader, deps = T.deps;
      if (body.deps !== undefined) deps = [...new Set((Array.isArray(body.deps) ? body.deps : []).filter(x => typeof x === 'string' && isMem(x) && x !== leader))].slice(0, 3);
      if (body.leader !== undefined && body.leader !== T.leader) {   // 轉交團長：原團長自動變副團長
        if (!isMem(body.leader)) bad(400, '只能交給這團的成員');
        leader = body.leader; deps = [...new Set([T.leader, ...deps.filter(x => x !== leader)])].slice(0, 3);
      }
      let plan=Object.hasOwn(body,'savage')?body.savage:((raid===T.raid)?T.savage:null);
      if(plan!==null){
        if(!plan||!SAVAGE_TIER.has(plan.tier)||!(plan.progress==='clear'||savageFloors(plan.tier).includes(plan.progress)))bad(400,'請選擇零式組別與開荒進度');
        if(raid!==(plan.progress==='clear'?savageFloors(plan.tier)[3]:plan.progress))bad(400,'主副本和零式進度不一致');
      }
      const update=env.DB.prepare('UPDATE teams SET name=?, raid=?, comp=?, leader=?, deps=? WHERE id=?').bind(name, raid, JSON.stringify(comp), leader, JSON.stringify(deps), id);
      const tierChange=plan?env.DB.prepare('INSERT INTO team_savage_plan(team_id,tier,progress) VALUES(?,?,?) ON CONFLICT(team_id) DO UPDATE SET tier=excluded.tier,progress=excluded.progress').bind(id,plan.tier,plan.progress):
        env.DB.prepare('DELETE FROM team_savage_plan WHERE team_id=?').bind(id);
      await env.DB.batch([update,tierChange]);
      ctx.waitUntil(dcNotifyFn(env, [id], null));
      return { ok: true };
    }
    if (sub === '/loot-profile' && M === 'PUT') {
      if(arg!=='m5')bad(400,'這個階段還沒有配裝資料');
      const t=await loadTeam(env,id), me=t?.members.find(m=>m.uid===u.id);
      if(!me)bad(404,'找不到團隊');
      if((t.savage?.tier||(/^m[5-8]s$/.test(t.raid)?'m5':''))!=='m5'||!t.comp.includes(me.slot)||me.slot==='SUB'||!me.job||me.job!==body.job)
        bad(400,'請先設定團隊出戰職業');
      if(body.variant!==null&&(!Number.isInteger(body.variant)||body.variant<0||body.variant>3))bad(400,'無效的畢業套裝');
      if(body.build!=null){
        const build=body.build, p=build?.p;
        const jobs='騎士 戰士 暗黑騎士 絕槍戰士 白魔法師 學者 占星術士 賢者 武僧 龍騎士 忍者 武士 釤鐮客 蝰蛇劍士 吟遊詩人 機工士 舞者 黑魔法師 召喚師 赤魔法師 繪靈法師'.split(' ');
        const codes='PLD WAR DRK GNB WHM SCH AST SGE MNK DRG NIN SAM RPR VPR BRD MCH DNC BLM SMN RDM PCT'.split(' ');
        if(build?.j!==codes[jobs.indexOf(me.job)])bad(400,'實穿職業不符');
        if(build?.d!=='cruiser'||!/^([A-Z]{3})$/.test(build?.j||'')||!Array.isArray(p)||!p.length||p.length>12||new Set(p.map(x=>x?.[0])).size!==p.length||
          p.some(r=>!Array.isArray(r)||r.length!==5||!Number.isInteger(r[0])||r[0]<0||r[0]>11||!Number.isInteger(r[1])||r[1]<1||r[1]>999999||
            !Array.isArray(r[2])||r[2].length>5||r[2].some(n=>!Number.isInteger(n)||n<0||n>999999)))
          bad(400,'只能分享真實選好的裝備');
      }
      const row=await env.DB.prepare('SELECT revision,entries FROM team_loot_boards WHERE team_id=? AND tier=?').bind(id,arg).first();
      const saved=J(row?.entries,[]), revision=row?.revision||0;
      if(body.revision!==revision)bad(409,'資料剛更新，請重試');
      const rec=Array.isArray(saved)?{firstClear:[null,null,null,null],teamDps:null,gains:{}}:saved.recommendation||{firstClear:[null,null,null,null],teamDps:null,gains:{}};
      const profiles={...rec.profiles}, builds={...rec.builds};
      if(Number.isInteger(body.variant))profiles[u.id]={job:me.job,variant:body.variant};
      if(Object.hasOwn(body,'build')){
        if(body.build){
          const {j,p}=body.build;
          builds[u.id]={job:me.job,build:{v:1,d:'cruiser',j,n:'團隊實穿',g:'author',c:'',p:p.map(r=>[r[0],r[1],r[2],null,''])}};
        }else delete builds[u.id];
      }
      for(const uid of Object.keys(builds))if(!t.members.some(m=>m.uid===uid))delete builds[uid];
      const payload={entries:Array.isArray(saved)?saved:saved.entries||[],recommendation:{...rec,profiles,builds}};
      const result=await env.DB.prepare(`INSERT INTO team_loot_boards(team_id,tier,entries)
        SELECT id,?,? FROM teams WHERE id=? AND EXISTS(SELECT 1 FROM members WHERE team_id=? AND user_id=?)
        ON CONFLICT(team_id,tier) DO UPDATE SET entries=excluded.entries,revision=team_loot_boards.revision+1
        WHERE team_loot_boards.revision=?`).bind(arg,JSON.stringify(payload),id,id,u.id,revision).run();
      if(!result.meta.changes)bad(409,'資料或成員資格剛變更，請重試');
      return {revision:revision+1,...payload,canEdit:t.leader===u.id||t.deps.includes(u.id)};
    }
    if (sub === '/loot' && (M === 'GET' || M === 'PUT')) {
      if(!['m1','m5','m9'].includes(arg))bad(400,'選擇要記錄的零式階段');
      const T=await loadTeam(env,id);
      if(!T||(!T.members.some(m=>m.uid===u.id)&&T.leader!==u.id))bad(404,'找不到團隊');
      const canEdit=T.leader===u.id||T.deps.includes(u.id);
      if(M==='PUT'&&!canEdit)bad(403,'只有團長和副團長可以編輯裝備分配');
      const board=await env.DB.prepare('SELECT revision,entries FROM team_loot_boards WHERE team_id=? AND tier=?').bind(id,arg).first();
      const revision=board?.revision||0,stored=J(board?.entries,[]);
      const entries=Array.isArray(stored)?stored:(stored?.entries||[]);
      const previousRecommendation=Array.isArray(stored)?null:(stored?.recommendation||null);
      if(M==='GET')return {revision,entries,canEdit,recommendation:previousRecommendation};
      if(!body||body.revision!==revision)bad(409,'分配表剛被更新，請重新載入後再改');
      if(!Array.isArray(body.entries)||body.entries.length>480)bad(400,'這張分配表最多記錄 480 筆');
      const old=new Map(entries.map(r=>[r.id,r])),used=new Set(),members=new Map(T.members.map(m=>[m.uid,m]));
      const member=(r,k,n)=>{
        const uid=r[k];if(!uid)return ['',''];
        const m=members.get(uid);if(m)return [uid,clip(m.ign||uid,40)];
        const previous=old.get(r.id);if(previous?.[k]===uid)return [uid,clip(previous[n]||uid,40)];
        bad(400,'只能分給固定團名單上的團員');
      };
      const clean=body.entries.map(r=>{
        if(!r||typeof r.id!=='string'||!/^[-a-zA-Z0-9]{6,64}$/.test(r.id)||used.has(r.id)
          ||!Number.isInteger(r.week)||r.week<1||r.week>99||!Number.isInteger(r.floor)||r.floor<1||r.floor>4
          ||typeof r.item!=='string'||!clip(r.item,45).trim())bad(400,'請填週次、層數與掉落項目');
        used.add(r.id);
        const [plan,planName]=member(r,'plan','planName'),[got,gotName]=member(r,'got','gotName');
        const item=clip(r.item,45).trim();
        const weaponMatch=r.floor===4&&item==='直武'&&got&&['current','other'].includes(r.weaponMatch)?r.weaponMatch:null;
        return {id:r.id,week:r.week,floor:r.floor,item,plan,planName,got,gotName,note:clip(r.note,100).trim(),...(r.roll===true&&!plan?{roll:true}:{}),...(weaponMatch?{weaponMatch}:{})};
      });
      let recommendation=previousRecommendation;
      if(Object.hasOwn(body,'recommendation')){
        const config=body.recommendation, firstClear=config?.firstClear,teamDps=config?.teamDps;
        const validDps=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
        if(!Array.isArray(firstClear)||firstClear.length!==4||firstClear.some(w=>w!==null&&(!Number.isInteger(w)||w<1||w>99))
          ||(teamDps!==null&&!validDps(teamDps,1,1000000))||!config.gains||typeof config.gains!=='object'||Array.isArray(config.gains))
          bad(400,'推薦設定格式不正確');
        const keys=Object.entries(config.gains);
        const items=[['項鍊','耳環','手鐲','戒指'],['頭盔','手套','鞋子','硬化藥','神典石'],['衣服','褲子','強化纖維','強化藥'],['武器']];
        if(keys.length>14)bad(400,'增傷估算項目過多');
        const gains=Object.fromEntries(keys.map(([key,people])=>{
          if(!items[Number(key[0])-1]?.includes(key.slice(2))||key[1]!==':'||!people||typeof people!=='object'||Array.isArray(people))
            bad(400,'裝備增傷估算格式不正確');
          const estimates=Object.entries(people);
          if(estimates.length>30)bad(400,'裝備增傷估算人數過多');
          return [key,Object.fromEntries(estimates.filter(([uid])=>members.has(uid)).map(([uid,gain])=>{
            if(!validDps(gain?.dps,0,100000)||typeof gain.job!=='string')bad(400,'請填有效的個人增傷 DPS');
            const variant=gain.variant??0;if(!Number.isInteger(variant)||variant<0||variant>3)bad(400,'套裝選項不正確');
            return [uid,{job:clip(gain.job,24),variant,dps:gain.dps}];
          }))];
        }));
        const rawBooks=config.books, bookPolicy=config.bookPolicy??'fiber';
        if(!['fiber','weapon-ok'].includes(bookPolicy)||rawBooks!=null&&(
          typeof rawBooks!=='object'||Array.isArray(rawBooks)||Object.keys(rawBooks).length>30))bad(400,'斷章設定格式不正確');
        const bookSlots=['武器','頭盔','手套','鞋子','衣服','褲子','項鍊','耳環','手鐲','戒指'];
        const balance=x=>x==null?null:(Number.isInteger(x)&&x>=0&&x<=999?x:bad(400,'斷章餘額不正確'));
        const books=rawBooks==null?(previousRecommendation?.books||{}):Object.fromEntries(Object.entries(rawBooks)
          .filter(([uid])=>members.has(uid)).map(([uid,row])=>{
            if(!row||typeof row.job!=='string'||!row.owned||typeof row.owned!=='object'||Array.isArray(row.owned)||Object.keys(row.owned).length>bookSlots.length)
              bad(400,'待強化部位格式不正確');
            const owned=Object.fromEntries(Object.entries(row.owned).map(([k,v])=>{
              if(!bookSlots.includes(k)||v!==null&&!validDps(v,0,100000))bad(400,'待強化部位的 DPS 不正確');
              return [k,v];
            }));
            const variant=row.variant??0;if(!Number.isInteger(variant)||variant<0||variant>3)bad(400,'套裝選項不正確');
            return [uid,{job:clip(row.job,24),variant,page2:balance(row.page2),page3:balance(row.page3),owned}];
          }));
        const rawProfiles=config.profiles;
        if(rawProfiles!=null&&(typeof rawProfiles!=='object'||Array.isArray(rawProfiles)||Object.keys(rawProfiles).length>30))bad(400,'套裝設定格式不正確');
        const profiles=rawProfiles==null?(previousRecommendation?.profiles||{}):Object.fromEntries(Object.entries(rawProfiles)
          .filter(([uid])=>members.has(uid)).map(([uid,row])=>{
            if(typeof row?.job!=='string'||!Number.isInteger(row.variant)||row.variant<0||row.variant>3)bad(400,'套裝設定格式不正確');
            return [uid,{job:clip(row.job,24),variant:row.variant}];
          }));
        recommendation={firstClear,teamDps,gains,profiles,builds:previousRecommendation?.builds||{},bookPolicy:config.bookPolicy??previousRecommendation?.bookPolicy??'fiber',books};
      }
      const result=await env.DB.prepare(`INSERT INTO team_loot_boards(team_id,tier,entries)
        SELECT id,?,? FROM teams WHERE id=? AND (leader=? OR EXISTS(SELECT 1 FROM json_each(deps) WHERE value=?))
        ON CONFLICT(team_id,tier) DO UPDATE SET entries=excluded.entries,revision=team_loot_boards.revision+1
        WHERE team_loot_boards.revision=?`).bind(arg,JSON.stringify(recommendation?{entries:clean,recommendation}:clean),id,u.id,u.id,revision).run();
      if(!result.meta.changes)bad(409,'分配表或編輯權限已變更，請重新載入');
      return {revision:revision+1,entries:clean,canEdit:true,recommendation};
    }
    if (sub === '/avail' && M === 'PUT') {
      const set=[],remove=[];
      if(Object.hasOwn(body,'weekly')){
        if(body.weekly===null)remove.push('$.weekly');
        else if(typeof body.weekly==='object')set.push('$.weekly',JSON.stringify(weeklyWindow(body.weekly)));
        else bad(400,'可參團時間格式不正確');
      }
      if(Object.hasOwn(body,'ov')){
        if(!body.ov||typeof body.ov!=='object')bad(400,'請假時間格式不正確');
        set.push('$.ov',JSON.stringify(cleanAvail({ov:body.ov}).ov));
      }
      if(!set.length&&!remove.length)bad(400,'沒有要更新的時間');
      let a='team_avail';
      if(set.length)a="json_set("+a+","+Array(set.length/2).fill('?,json(?)').join(',')+")";
      if(remove.length)a="json_remove("+a+","+remove.map(()=>'?').join(',')+")";
      const q=await env.DB.prepare('UPDATE members SET team_avail='+a+' WHERE team_id=? AND user_id=?')
        .bind(...set,...remove,id,u.id).run();
      if(!q.meta.changes)bad(404,'找不到團隊，或你不在這團');
      const stored=await env.DB.prepare('SELECT team_avail FROM members WHERE team_id=? AND user_id=?').bind(id,u.id).first();
      const n=body.note;
      const note=n&&Object.hasOwn(body,'ov')&&poolDay(n.date)&&n.date>=iso(twNow())&&n.date<=iso(addD(twNow(),13))
        ? T=>{
            const m=T.members.find(x=>x.uid===u.id);if(!m)return null;
            const c=T.conf.find(x=>x.date===n.date);if(c&&confClosed(c))return null;
            const d=new Date(n.date+'T00:00Z'),day=dayName(d),x=T.users[u.id]?.ov?.[n.date];
            const who=(m.slot==='SUB'?'支援 ':m.slot+' ')+nameOf(m);
            if(!c&&n.date>iso(addD(resetWeek(twNow()),6)))return null;
            const fit=c?confShort(T,c):bestOfDay(T,d);
            const rest=fit?'　→ '+fit.n+'/'+fit.total+(fit.miss?.length?'・缺 '+fit.miss.join('、'):''):'';
            const text=x?.off?'**'+who+'** '+day+' 請假':x?'**'+who+'** '+day+' 改成 '+tl(x.from)+'–'+tlL(x.to):'';
            return text?{uid:u.id,lines:[{k:n.date,t:text+rest}]}:null;
          }:null;
      ctx.waitUntil(dcNotifyFn(env,[id],note));
      return {ok:true,avail:J(stored?.team_avail||'{}',{})};
    }
    if (sub === '/conf' && M === 'PUT') {
      const T = await requireLeader(env, u, id, true);
      const conf = (Array.isArray(body.conf) ? body.conf : []).filter(c => /^\d{4}-\d\d-\d\d$/.test(c?.date)).slice(-200).map(c=>{
        const result={date:c.date,...cleanTime(c),...(c.keep?{keep:clip(c.keep,40)}:{})};
        const old=T.conf.find(o=>o.date===c.date&&o.from===result.from&&o.to===result.to);
        if(old&&confTime(result,'from')<=twNow().getTime()&&(c.done===true||(old.done&&c.done!==false)))result.done=true;
        if(old?.floors){result.floors=old.floors;return result}
        if(T.savage&&!old){
          const floors=savageFloors(T.savage.tier).filter(f=>Array.isArray(c.floors)&&c.floors.includes(f));
          if(!floors.length||floors.length!==c.floors.length)bad(400,'至少選一個本團零式樓層');
          result.floors=floors;
        }
        return result;
      });
      // 同一天只能一場、時間不能重疊（行事曆的 UID 用日期，重複會互相蓋掉）；只擋這次新加或改過的場次，舊資料不會卡住整團
      { const isOld = c => T.conf.some(o => o.date === c.date && o.from === c.from && o.to === c.to);
        const at = (c, k) => Date.parse(c.date + 'T00:00Z') + c[k] * 60000, list = [...conf].sort((a, b) => at(a, 'from') - at(b, 'from'));
        for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i];
          if ((a.date === b.date || at(b, 'from') < at(a, 'to')) && !(isOld(a) && isOld(b))) bad(400, a.date === b.date ? '同一天只能排一場團練' : '這場和另一場團練時間重疊'); } }
      // 版本檢查：base＝前端上次載入時看到的場次。和現在的不一樣，代表別人剛改過，不覆蓋。
      // 沒帶 base 的舊頁面照舊接受，但寫入時仍以「讀到的那份」為條件，避免讀寫之間被插隊。
      if (body.base !== undefined && confKey(body.base) !== confKey(T.conf)) bad(409, CONF_CONFLICT);
      const w = await env.DB.prepare('UPDATE teams SET conf=? WHERE id=? AND conf=?').bind(JSON.stringify(conf), id, T.confRaw).run();
      if (!w.meta?.changes) bad(409, CONF_CONFLICT);
      const added = conf.filter(c => !T.conf.some(o => o.date === c.date));
      const who = T.leader === u.id ? '團長' : '副團長', today = iso(twNow());
      const removed = T.conf.filter(o => o.date >= today && !conf.some(c => c.date === o.date));
      const lines = [...added.map(c => ({ k: 'c' + c.date, t: `✅ ${who}確定 **${dayName(new Date(c.date + 'T00:00Z'))} ${tl(c.from)}–${tlL(c.to)}** 團練${c.floors?'｜這場打 '+c.floors.map(floorLabel).join('、'):''}` })),
        ...removed.map(c => ({ k: 'c' + c.date, t: `❌ ${who}取消了 **${dayName(new Date(c.date + 'T00:00Z'))} ${tl(c.from)}–${tlL(c.to)}** 的團練` }))];
      const note = lines.length ? { uid: 'leader', lines } : null;
      ctx.waitUntil(dcNotifyFn(env, [id], note));
      return { ok: true, conf };
    }
    if (sub === '/discord' && M === 'PUT') {
      const T = await requireLeader(env, u, id);
      const dcUrl = String(body.url || '').trim();
      if (dcUrl && !/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(dcUrl)) bad(400, '這不像 Discord 的 Webhook 網址');
      if (body.url !== undefined) { if (dcUrl !== T.dc.url) T.dc.msg = null; T.dc.url = dcUrl || undefined; }
      if (body.notify !== undefined) T.dc.notify = !!body.notify;
      await env.DB.prepare('UPDATE teams SET dc=? WHERE id=?').bind(JSON.stringify(T.dc), id).run();
      if (!T.dc.url) return { status: 'off' };
      try { return { status: await dcBoard(env, T) }; } catch (e) { return { status: 'error', msg: '發送失敗（網址錯了，或 Webhook 被刪掉了）' }; }
    }
    if (sub === '/members' && M === 'PATCH' && arg) {
      const T = await requireLeader(env, u, id);
      const m = T.members.find(x => x.uid === arg), slot = body.slot;
      if (!m) bad(404, '找不到這位團員');
      if (!T.comp.includes(slot) && slot !== 'SUB') bad(400, '這團沒有這個位置');
      const dest = slot === 'SUB' ? [] : T.members.filter(x => x.slot === slot && x.uid !== arg);
      const other = dest[0];
      if (dest.length > 1 || m.slot !== body.from || (other?.uid || null) !== body.withUid)
        bad(409, '站位剛變更，請重新選擇');
      if (m.slot === slot) return {ok:true};
      const jobFits=(job,pos)=>pos==='SUB'||(
        (ROLE(pos)==='t'&&POOL_ROLES[0].includes(job))||
        (ROLE(pos)==='h'&&(POOL_ROLES[1].includes(job)||POOL_ROLES[2].includes(job)))||
        (ROLE(pos)==='d'&&POOL_ROLES[3].includes(job)));
      if (!jobFits(m.job,slot) || (other&&(!T.comp.includes(m.slot)||!jobFits(other.job,m.slot))))
        bad(400, '站位要符合兩位團員現在選的職業');
      const result=await env.DB.prepare(
        "WITH ready AS MATERIALIZED (SELECT 1 FROM teams t WHERE t.id=? AND t.leader=?"+
        " AND (?='SUB' OR EXISTS (SELECT 1 FROM json_each(t.comp) WHERE value=?))"+
        " AND EXISTS (SELECT 1 FROM members WHERE team_id=t.id AND user_id=? AND slot=? AND job=?)"+
        " AND (?='SUB' OR (SELECT count(*) FROM members WHERE team_id=t.id AND slot=?) = ?)"+
        " AND (?='' OR EXISTS (SELECT 1 FROM members WHERE team_id=t.id AND user_id=? AND slot=? AND job=?)))"+
        " UPDATE members SET slot=CASE WHEN user_id=? THEN ? ELSE ? END,"+
        " covers=CASE WHEN user_id=? THEN ? ELSE '[]' END"+
        " WHERE team_id=? AND user_id IN (?,?) AND EXISTS(SELECT 1 FROM ready)"
      ).bind(id,u.id,slot,slot,arg,m.slot,m.job,slot,slot,other?1:0,
        other?.uid||'',other?.uid||'',slot,other?.job||'',
        arg,slot,m.slot,arg,JSON.stringify(slot==='SUB'&&T.comp.includes(m.slot)?[m.slot]:[]),
        id,arg,other?.uid||'').run();
      if (result.meta.changes!==(other?2:1)) bad(409, '站位剛變更，請重新選擇');
      return {ok:true};
    }
    if (sub === '/members' && M === 'DELETE') {       // 團長踢人，或自己退出
      const T = await loadTeam(env, id); if (!T) bad(404, '找不到團隊');
      if (arg !== u.id && T.leader !== u.id) bad(403, '只有團長可以移除別人');
      if (arg === T.leader) bad(400, '團長不能退出自己的團');
      await env.DB.prepare('DELETE FROM members WHERE team_id=? AND user_id=?').bind(id, arg).run();
      ctx.waitUntil(dcNotifyFn(env, [id], null));
      return { ok: true };
    }
  }
  bad(404, '沒有這個功能');
}
const dcNotifyFn = (env, ids, note) => dcNotify(env, ids, note).catch(() => {});

export default {
  async fetch(req, env, ctx) {
    const h = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const path = new URL(req.url).pathname;
    try {
      const r = await handle(req, env, ctx);
      recordApi(env, ctx, req.method, path, r instanceof Response ? r.status : 200);
      if (r instanceof Response) { Object.entries(h).forEach(([k, v]) => r.headers.set(k, v)); return r; }
      return new Response(JSON.stringify(r), { headers: { ...h, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    } catch (e) {
      const s = e instanceof HttpErr ? e.s : 500;
      if (s===500 && ['localhost','127.0.0.1'].includes(new URL(req.url).hostname)) console.error(e.stack);
      // 正式站的 5xx：Workers Logs 留一行（3 天，只有站主看得到），D1 只累加「路徑類別＋錯誤種類」的次數。
      else if (s===500) console.error(JSON.stringify({ rn: '5xx', route: routeKey(req.method, path), kind: errorKind(e), at: String(e.stack || '').split('\n').slice(1, 3).map(x => x.trim()).join(' | ').slice(0, 300) }));
      recordApi(env, ctx, req.method, path, s, e?.c, s >= 500 ? errorKind(e) : '');
      return new Response(JSON.stringify({ error: s === 500 ? '伺服器出錯了' : e.message, ...(s !== 500 && e.c ? { code: e.c } : {}) }), { status: s, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  },
  // 每天台灣 03:00（wrangler.toml 的 cron）：刪 1 天前的同步碼輸錯 IP、過期的統計和監控資料、處理完的回報聯絡方式。
  async scheduled(event, env, ctx) {
    ctx.waitUntil(purge(env, event?.scheduledTime || Date.now()).then(r => console.log(JSON.stringify({ rn: 'purge', ...r }))));
  }
};
