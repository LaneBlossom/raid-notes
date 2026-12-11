// Raid Notes 團練喬時間 API（Cloudflare Worker + D1）
// 綁定：env.DB（D1 資料庫）。網站：https://laneblossom.github.io/raid-notes/
const ORIGINS = ['https://laneblossom.github.io', 'http://localhost:8765', 'http://127.0.0.1:8765'];
const TZ_OFF = 8 * 60;              // 台灣時間（分鐘）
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
class HttpErr extends Error { constructor(s, m) { super(m); this.s = s; } }
const bad = (s, m) => { throw new HttpErr(s, m); };

/* ---------- 時間（台灣時間的日期字串） ---------- */
const twNow = () => new Date(now() + TZ_OFF * 60000);              // 用 UTC 欄位讀台灣時間
const iso = d => d.toISOString().slice(0, 10);
const addD = (d, n) => new Date(d.getTime() + n * 86400000);
const wdi = d => (d.getUTCDay() + 6) % 7;
const monday = d => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return addD(x, -wdi(x)); };
const tl = m => { if (m === 1440) return '24:00'; const h = Math.floor(m / 60) % 24; return String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const tlL = m => (m > 1440 ? '隔天 ' : '') + tl(m);
const md = d => (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
const dayName = d => `週${WD[wdi(d)]} ${md(d)}`;

/* ---------- 排班計算（跟網頁同一套） ---------- */
const ROLE = s => (s === 'MT' || s === 'ST' || /^T\d/.test(s)) ? 't' : /^H/.test(s) ? 'h' : /^D/.test(s) ? 'd' : 'x';
function dayOf(u, d) {
  if (!u) return { none: true };
  const o = u.ov[iso(d)];
  if (o) return o.off ? { off: true } : { from: o.from, to: o.to };
  const w = u.weekly[wdi(d)];
  return w && w.on ? { from: w.from, to: w.to } : { none: true };
}
const free = (a, t) => a.from != null && t >= a.from && t + STEP <= a.to;
function fill(T, d, t) {
  const comp = T.comp, ms = T.members;
  const avail = ms.filter(m => comp.includes(m.slot) && free(dayOf(T.users[m.uid], d), t)).map(m => m.slot);
  const miss = comp.filter(s => !avail.includes(s));
  const subs = ms.filter(m => m.slot === 'SUB' && free(dayOf(T.users[m.uid], d), t));
  let best = [];
  (function go(i, used, pairs) {
    if (pairs.length > best.length) best = pairs.slice();
    if (i >= miss.length || best.length === subs.length) return;
    subs.forEach(sb => { if (!used.has(sb.uid) && (sb.covers || []).includes(miss[i])) { used.add(sb.uid); pairs.push({ slot: miss[i], m: sb }); go(i + 1, used, pairs); pairs.pop(); used.delete(sb.uid); } });
    go(i + 1, used, pairs);
  })(0, new Set(), []);
  return { n: avail.length + best.length, miss: miss.filter(s => !best.some(b => b.slot === s)), subs: best };
}
function bestOfDay(T, d) {
  const n = SPAN / STEP, res = []; for (let i = 0; i < n; i++) res.push(fill(T, d, i * STEP));
  const cnt = res.map(r => r.n), best = Math.max(...cnt);
  if (best < Math.min(6, T.comp.length)) return null;
  let bi = -1, bl = 0; for (let i = 0; i < n;) { if (cnt[i] === best) { let j = i; while (j < n && cnt[j] === best) j++; if (j - i > bl) { bl = j - i; bi = i; } i = j; } else i++; }
  if (bl * STEP < 90) return null;
  return { date: iso(d), d, from: bi * STEP, to: (bi + bl) * STEP, n: best, total: T.comp.length, miss: res[bi].miss, subs: res[bi].subs };
}
const nameOf = m => m.disp || m.ign || m.job || m.slot;
const wShort = w => String(w || '').split('・').pop().trim();
const lc = x => String(x || '').trim().toLowerCase();
const sameChar = (a, aw, b, bw) => lc(a) && lc(a) === lc(b) && (!lc(aw) || !lc(bw) || lc(aw) === lc(bw));
/* 已確定那場在整段時間內，最少幾人、缺哪些位置；keep＝團長已選「照樣打」（記下當時缺的位置，之後又有人請假會再提醒） */
function confShort(T, c) {
  const d = new Date(c.date + 'T00:00Z'); let n = 99; const miss = new Set();
  for (let t = c.from; t < c.to; t += STEP) { const r = fill(T, d, t); n = Math.min(n, r.n); r.miss.forEach(x => miss.add(x)); }
  const ms = T.comp.filter(x => miss.has(x) && T.members.some(m => m.slot === x)), sig = ms.join(',');   // 還沒人報名的空位不算
  return { n, total: T.comp.length, miss: ms, short: ms.length > 0, warn: ms.length > 0 && c.keep !== sig };
}
const subTxt = b => b.subs && b.subs.length ? '・' + b.subs.map(x => `${x.slot} 由支援 ${nameOf(x.m)} 補`).join('、') : '';

/* ---------- 讀資料 ---------- */
async function userByCode(env, code) {
  if (!code) return null;
  return env.DB.prepare('SELECT * FROM users WHERE code_hash=?').bind(await sha(code.trim().toUpperCase())).first();
}
async function auth(req, env) {
  const h = req.headers.get('Authorization') || '';
  const u = await userByCode(env, h.replace(/^Bearer\s+/i, ''));
  if (!u) bad(401, '同步碼不正確');
  if (now() - u.seen > 3600000) await env.DB.prepare('UPDATE users SET seen=? WHERE id=?').bind(now(), u.id).run();
  return u;
}
const pubUser = u => ({ weekly: J(u.weekly, {}), ov: J(u.ov, {}) });
async function loadTeam(env, id) {
  const t = await env.DB.prepare('SELECT * FROM teams WHERE id=?').bind(id).first();
  if (!t) return null;
  const { results: ms } = await env.DB.prepare('SELECT m.*, u.weekly, u.ov, u.prof FROM members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? ORDER BY m.joined').bind(id).all();
  const users = {};
  ms.forEach(m => { users[m.user_id] = { weekly: J(m.weekly, {}), ov: J(m.ov, {}) }; });
  const mids = new Set(ms.map(m => m.user_id));
  return { id: t.id, name: t.name, raid: t.raid, code: t.code, leader: t.leader, deps: J(t.deps || '[]', []).filter(x => mids.has(x) && x !== t.leader), comp: J(t.comp, DEF_COMP), conf: J(t.conf, []), dc: J(t.dc, {}),
    members: ms.map(m => { const pf = J(m.prof, {}); return { uid: m.user_id, slot: m.slot, job: m.job, ign: m.ign, world: clip(pf.world, 30), jobs: [pf.main, ...(pf.alts || [])].filter(Boolean), tp: pf.tp || 'any', title: pf.title || '', titles: Array.isArray(pf.titles) ? pf.titles : [], covers: J(m.covers, []) }; }).map((m, _, all) => (m.ign && m.world && all.some(x => x.uid !== m.uid && lc(x.ign) === lc(m.ign)) ? Object.assign(m, { disp: m.ign + ' #' + wShort(m.world) }) : m)), users };
}
const teamOut = T => ({ name: T.name, raid: T.raid, code: T.code, leader: T.leader, deps: T.deps, comp: T.comp, conf: T.conf, members: T.members,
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
function boardPayload(T) {
  const ws = monday(twNow()), we = addD(ws, 6);
  const conf = T.conf.filter(c => c.date >= iso(ws) && c.date <= iso(we)).sort((a, b) => a.date < b.date ? -1 : 1);
  const sg = []; for (let k = 0; k < 7; k++) { const b = bestOfDay(T, addD(ws, k)); if (b && !conf.some(c => c.date === b.date)) sg.push(b); }
  sg.sort((a, b) => b.n - a.n || (b.to - b.from) - (a.to - a.from) || a.d - b.d);
  const desc = conf.length ? conf.map(c => { const d = new Date(c.date + 'T00:00Z'); const b = bestOfDay(T, d); const sh = confShort(T, c); return `${sh.warn ? '⚠️' : '⚔️'} **已確定團練：${dayName(d)}　${tl(c.from)} – ${tlL(c.to)}**　${sh.short ? `${sh.n}/${sh.total}・缺 ${sh.miss.join('、')}${sh.warn ? '（等團長決定）' : '（照樣打）'}` : `${sh.total}/${sh.total}`}`; }).join('\n') : '還沒確定團練時間';
  const cand = sg.slice(0, 4).map(x => `${x.n >= x.total ? '🟢' : '🟡'} ${dayName(x.d)}　${tl(x.from)}–${tlL(x.to)}　${x.n}/${x.total}${x.miss.length ? '・缺 ' + x.miss.join('、') : ''}${subTxt(x)}`).join('\n') || '這週還湊不到 6 人以上';
  const byS = {}; T.members.forEach(m => { if (m.slot !== 'SUB') byS[m.slot] = m; });
  // 跟網站一樣：橫軸是星期、縱軸是每個人
  const days = []; for (let k = 0; k < 7; k++) days.push(addD(ws, k));
  let grid = '    ' + WD.map(w => w + ' ').join('') + '\n';
  T.comp.forEach(sl => { const m = byS[sl];
    grid += sl.padEnd(4, ' ') + days.map(d => { if (!m) return '➖ '; const a = dayOf(T.users[m.uid], d); return (a.off ? '🟥' : a.from == null ? '⬛' : '🟩') + ' '; }).join('') + '\n'; });
  grid += '人數' + days.map(d => { const b = bestOfDay(T, d); return String(b ? b.n : 0).padStart(2, ' ') + ' '; }).join('') + '\n';
  grid += '團練' + days.map(d => { const c = conf.find(x => x.date === iso(d)); return c ? (confShort(T, c).warn ? '⚠️ ' : '⚔️ ') : '　 '; }).join('') + '\n';
  const subs = T.members.filter(m => m.slot === 'SUB');
  return { username: 'Raid Notes 團練', allowed_mentions: { parse: [] }, embeds: [{ title: `📅 ${T.name}${RAID_NAME[T.raid] ? '・' + RAID_NAME[T.raid] : ''}｜本週 ${md(ws)}（一）– ${md(we)}（日）`, color: conf.length ? 0x23a55a : 0xf0b232,
    description: desc, url: 'https://laneblossom.github.io/raid-notes/sched.html',
    fields: [{ name: conf.length ? '✨ 其他可以打的時段' : '✨ 可以打的時段', value: cand }, { name: '👥 這週誰有空', value: '```\n' + grid + '```🟩 有空　🟥 請假　⬛ 沒空／沒填　⚔️ 團練' + (subs.length ? `\n支援組：${subs.map(m => nameOf(m) + '（' + (m.covers || []).join('/') + '）').join('、')}` : '') }],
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

/* ---------- 路由 ---------- */
async function handle(req, env, ctx) {
  const url = new URL(req.url), p = url.pathname, M = req.method;
  if (p.startsWith('/cal/') && M === 'GET') return icsFeed(env, p.slice(5).replace(/\.ics$/, ''));
  if (!p.startsWith('/api/')) return new Response('Raid Notes API', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const body = (M === 'GET' || M === 'DELETE') ? {} : await req.json().catch(() => ({}));
  const ip = req.headers.get('CF-Connecting-IP') || 'x';

  // 建立新身分
  if (p === '/api/register' && M === 'POST') {
    const code = newCode(), id = 'u' + rnd(10), cal = rnd(20);
    const prof = cleanProf(body.prof || {}); const av = cleanAvail(body.avail || {});
    await env.DB.prepare('INSERT INTO users(id,code_hash,cal,prof,weekly,ov,created,seen) VALUES(?,?,?,?,?,?,?,?)')
      .bind(id, await sha(code), cal, JSON.stringify(prof), JSON.stringify(av.weekly), JSON.stringify(av.ov), now(), now()).run();
    return { code, id };
  }
  // 用同步碼登入（換裝置）：輸錯太多次會被擋
  if (p === '/api/login' && M === 'POST') {
    const f = await env.DB.prepare('SELECT * FROM fails WHERE ip=?').bind(ip).first();
    if (f && f.n >= 10 && now() - f.t < 600000) bad(429, '輸錯太多次，10 分鐘後再試');
    const u = await userByCode(env, body.code || '');
    if (!u) { await env.DB.prepare('INSERT INTO fails(ip,n,t) VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=CASE WHEN ?-t>600000 THEN 1 ELSE n+1 END, t=?').bind(ip, now(), now(), now()).run(); bad(401, '同步碼不正確'); }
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
  if (p === '/api/state' && M === 'GET') {
    const ids = await myTeamIds(env, u.id), teams = {}, users = { [u.id]: pubUser(u) };
    for (const id of ids) { const T = await loadTeam(env, id); if (!T) continue; teams[id] = teamOut(T); Object.assign(users, T.users); }
    return { me: { id: u.id, prof: J(u.prof, {}), cal: u.cal }, users, teams };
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
  if (p === '/api/rotate' && M === 'POST') {           // 重設同步碼：舊的立刻失效
    const code = newCode();
    await env.DB.prepare('UPDATE users SET code_hash=?, cal=? WHERE id=?').bind(await sha(code), rnd(20), u.id).run();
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
        const c = T.conf.find(x => x.date === n.date), sh = c && confShort(T, c);
        // 那天已經確定團練：只講那場的狀況，不講「最佳時段」，免得兩句互相矛盾
        const t2 = c && t ? t.replace(aft, sh.short ? `→ 已確定的團練變 ${sh.n}/${sh.total}` : '→ 已確定的團練照常 ' + sh.total + '/' + sh.total) : t;
        const extra = sh && sh.warn ? `\n**已確定的 ${dayName(d)} 團練現在缺 ${sh.miss.join('、')}**，請團長到網站決定照打還是取消` : '';
        // 只在影響「這週」或「已確定團練那天」時才發通知，下週以後的一般請假只更新看板
        if (!c && n.date > iso(addD(monday(twNow()), 6))) return null;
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
      const name = body.name != null ? clip(body.name, 30).trim() || T.name : T.name, raid = body.raid != null ? clip(body.raid, 30) : T.raid;
      const comp = body.comp ? cleanComp(body.comp) : T.comp;
      const isMem = x => T.members.some(m => m.uid === x);
      let leader = T.leader, deps = T.deps;
      if (body.deps !== undefined) deps = [...new Set((Array.isArray(body.deps) ? body.deps : []).filter(x => typeof x === 'string' && isMem(x) && x !== leader))].slice(0, 3);
      if (body.leader !== undefined && body.leader !== T.leader) {   // 轉交團長：原團長自動變副團長
        if (!isMem(body.leader)) bad(400, '只能交給這團的成員');
        leader = body.leader; deps = [...new Set([T.leader, ...deps.filter(x => x !== leader)])].slice(0, 3);
      }
      await env.DB.prepare('UPDATE teams SET name=?, raid=?, comp=?, leader=?, deps=? WHERE id=?').bind(name, raid, JSON.stringify(comp), leader, JSON.stringify(deps), id).run();
      ctx.waitUntil(dcNotifyFn(env, [id], null));
      return { ok: true };
    }
    if (sub === '/conf' && M === 'PUT') {
      const T = await requireLeader(env, u, id, true);
      const conf = (Array.isArray(body.conf) ? body.conf : []).filter(c => /^\d{4}-\d\d-\d\d$/.test(c.date)).slice(-200).map(c => ({ date: c.date, ...cleanTime(c), ...(c.keep ? { keep: clip(c.keep, 40) } : {}) }));
      await env.DB.prepare('UPDATE teams SET conf=? WHERE id=?').bind(JSON.stringify(conf), id).run();
      const added = conf.filter(c => !T.conf.some(o => o.date === c.date));
      const who = T.leader === u.id ? '團長' : '副團長', today = iso(twNow());
      const removed = T.conf.filter(o => o.date >= today && !conf.some(c => c.date === o.date));
      const lines = [...added.map(c => ({ k: 'c' + c.date, t: `✅ ${who}確定 **${dayName(new Date(c.date + 'T00:00Z'))} ${tl(c.from)}–${tlL(c.to)}** 團練` })),
        ...removed.map(c => ({ k: 'c' + c.date, t: `❌ ${who}取消了 **${dayName(new Date(c.date + 'T00:00Z'))} ${tl(c.from)}–${tlL(c.to)}** 的團練` }))];
      const note = lines.length ? { uid: 'leader', lines } : null;
      ctx.waitUntil(dcNotifyFn(env, [id], note));
      return { ok: true };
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
    try {
      const r = await handle(req, env, ctx);
      if (r instanceof Response) { Object.entries(h).forEach(([k, v]) => r.headers.set(k, v)); return r; }
      return new Response(JSON.stringify(r), { headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });
    } catch (e) {
      const s = e instanceof HttpErr ? e.s : 500;
      return new Response(JSON.stringify({ error: s === 500 ? '伺服器出錯了' : e.message }), { status: s, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });
    }
  }
};
