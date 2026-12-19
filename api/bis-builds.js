// 我的配裝跟著帳號同步（/api/bis-builds）和配裝分享短連結（/api/bis-shares）。第 4 批，migration 020。
// 同步的做法比照個人筆記（personal-notes）：每套一列、伺服器版本 rev、存的時候帶 base（從第幾版改的），
// 版本對不上就不覆蓋，回 409 並附上雲端那一列，由前端把兩邊都留下。刪除留墓碑（build 為 NULL、不留內容），
// 讓別台裝置跟著刪；墓碑 180 天後由每日清理刪掉（monitor.js purge）。
// 只同步配裝本身：未儲存的改動、最後看的那套、目標 GCD 偏好、舊版的 panel/prices 都只留在瀏覽器。
// 格式以前端 bis-builds.js／bis-core.js 的配裝碼 v:1 為準（共用筆記 bis-builds-format-for-arch.md）。

export const BIS_LIMITS = { sets: 80, newPerDay: 40, rows: 300, shareActive: 80, sharePerDay: 30 };

// 配裝名稱規則（前端 bis-builds.js 要用同一套；共同樣本在 api/tests/fixtures/bis-names.json）。
// 名稱會出現在公開的短連結頁，所以不收網址。先去掉控制字元和頭尾空白，再數字數（一個中文字、一個英文字母都算 1）。
export const BIS_NAME_MAX = 32;
const TLD = 'com|net|org|edu|gov|tw|io|gg|cc|me|ly|co|app|dev|xyz|link|info|jp|cn|hk|kr|us|uk|top|site|shop|online|club|live|tv|to|so|be|in|ru|biz|pro|fun|vip|win|page|blog|store|tech|ai|ee|gl|sh|icu|bet|asia|tk|ml|ga|cf|gq';   // 和前端 bis-core.js nameHasUrl 同一份
const URLISH = [/https?:/, /:\/\//, /www\./, new RegExp('[a-z0-9][a-z0-9-]*\\.(?:' + TLD + ')(?![a-z])'), /\d{1,3}(?:\.\d{1,3}){3}/];
export function nameProblem(raw) {
  const name = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  if ([...name].length > BIS_NAME_MAX) return '配裝名稱最多 ' + BIS_NAME_MAX + ' 字';
  // 全形字母、全形點、句點「。」、點前後的空白都先換成一般寫法再比，避免「discord ． gg」這種寫法鑽過去。
  const flat = name.normalize('NFKC').toLowerCase().replace(/[。｡]/g, '.').replace(/\s*\.\s*/g, '.');
  if (URLISH.some(re => re.test(flat))) return '配裝名稱不能包含網址';
  return '';
}
const BUILD_MAX_BYTES = 4096;          // 一套配裝碼 JSON 的上限（實際約 0.5～1 KB）
const BODY_MAX = 400 * 1024;           // import 最多 80 套 × 4 KB，再加一點餘裕
const SRC_KINDS = new Set(['rn', 'share', 'shot', 'legacy', 'team']);
const BUILD_KEYS = new Set(['v', 'tv', 'd', 'j', 'n', 'g', 'r', 'c', 'p']);
const ID = /^[A-Za-z0-9-]{8,64}$/;
const SHARE_ID = /^[A-Za-z0-9]{8}$/;
const FP = /^[0-9a-f]{16}$/;
const BAD_KEY = k => k === '__proto__' || k === 'constructor' || k === 'prototype';
const DAY = 86400000;
const twDay = at => new Date(at + 8 * 3600000).toISOString().slice(0, 10);
const text = (v, max) => typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, max).join('') : null;   // 依字數切，不切壞 emoji
const isPlain = v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const short = v => (typeof v === 'string' && v.length <= 24 && !/[\u0000-\u001f\u007f]/.test(v)) || (Number.isFinite(v) && Math.abs(v) <= 1e6);

// 光武配點（每格第 4 欄）：null、三個屬性的順序，或各屬性的點數。只收短字串和小數字，最多 8 項。
function relicOk(q) {
  if (q === null) return true;
  if (Array.isArray(q)) return q.length <= 8 && q.every(short);
  if (isPlain(q)) { const e = Object.entries(q); return e.length <= 8 && e.every(([k, v]) => !BAD_KEY(k) && k.length <= 24 && short(v)); }
  return false;
}

// 配裝碼 v:1 → 只留已知欄位的新物件；不合格就丟 400，太大丟 413。
export function cleanBuild(b, bad) {
  if (!isPlain(b) || b.v !== 1) bad(400, '這不是配裝碼');
  if (Object.keys(b).some(k => !BUILD_KEYS.has(k))) bad(400, '配裝碼內有不支援的欄位');
  if (typeof b.d !== 'string' || !/^[a-z0-9]{2,24}$/.test(b.d) || typeof b.j !== 'string' || !/^[A-Z]{3}$/.test(b.j)) bad(400, '配裝的副本或職業不正確');
  if (typeof b.n !== 'string') bad(400, '配裝名稱不正確');
  const np = nameProblem(b.n); if (np) bad(400, np, 'bis_name');
  if (b.tv !== undefined && (typeof b.tv !== 'string' || !/^\d{1,2}\.\d{1,2}$/.test(b.tv))) bad(400, '配裝的版本不正確');
  for (const k of ['g', 'r', 'c']) if (b[k] !== undefined && (typeof b[k] !== 'string' || b[k].length > 40)) bad(400, '配裝欄位不正確');
  const p = b.p, slots = new Set();
  if (!Array.isArray(p) || p.length > 15) bad(400, '配裝的裝備格不正確');
  const rows = p.map(r => {
    if (!Array.isArray(r) || r.length !== 5) bad(400, '配裝的裝備格不正確');
    const [slot, item, melds, relic, opt] = r;
    if (!Number.isInteger(slot) || slot < 0 || slot > 14 || slots.has(slot)) bad(400, '配裝的部位不正確');
    slots.add(slot);
    if (!Number.isSafeInteger(item) || item < 0 || item > 9999999) bad(400, '配裝的裝備不正確');
    if (!Array.isArray(melds) || melds.length > 5 || !melds.every(m => (Number.isSafeInteger(m) && m >= 0 && m <= 9999999) || (typeof m === 'string' && /^\d{1,7}$/.test(m)))) bad(400, '配裝的魔晶石不正確');
    if (!relicOk(relic)) bad(400, '配裝的光武配點不正確');
    if (typeof opt !== 'string' || opt.length > 24) bad(400, '配裝的選項不正確');
    return [slot, item, [...melds], relic === null ? null : JSON.parse(JSON.stringify(relic)), opt];
  });
  const out = { v: 1, ...(b.tv !== undefined ? { tv: b.tv } : {}), d: b.d, j: b.j, n: text(b.n, BIS_NAME_MAX) || '配裝' };
  for (const k of ['g', 'r', 'c']) if (b[k] !== undefined) out[k] = b[k];
  out.p = rows;
  if (new TextEncoder().encode(JSON.stringify(out)).length > BUILD_MAX_BYTES) bad(413, '這套配裝太大');
  return out;
}

// 來源標籤：只收已知種類；其他欄位丟掉。null＝在網站上手動存的。
export function cleanSrc(s) {
  if (!isPlain(s) || !SRC_KINDS.has(s.k)) return null;
  return { k: s.k, ...(Number.isSafeInteger(s.at) && s.at > 0 ? { at: s.at } : {}), ...(s.edited === true ? { edited: true } : {}) };
}

const json = (status, v) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const rowOut = r => ({ id: r.id, rev: r.rev, build: r.build === null ? null : JSON.parse(r.build), src: r.src ? JSON.parse(r.src) : null, updated: r.updated, deleted: r.build === null });
const SELECT = 'SELECT id,rev,build,src,updated FROM rn_bis_builds';

async function readBody(req, bad, max) {
  const size = Number(req.headers.get('Content-Length') || 0); if (size > max) bad(413, '資料太大');
  const r = req.body?.getReader(); if (!r) bad(400, '請提供資料');
  let total = 0, out = ''; const dec = new TextDecoder();
  try { for (;;) { const { done, value } = await r.read(); if (done) break; total += value.byteLength; if (total > max) { await r.cancel(); bad(413, '資料太大'); } out += dec.decode(value, { stream: true }); } out += dec.decode(); }
  catch (e) { if (e.s) throw e; bad(400, '資料讀取失敗'); }
  try { const v = JSON.parse(out); if (!isPlain(v)) throw 0; return v; } catch { bad(400, '資料格式不正確'); }
}

// 短連結 id：8 碼 base62（約 47 bits）。
function shareId() {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', out = [];
  while (out.length < 8) for (const v of crypto.getRandomValues(new Uint8Array(16))) if (v < 248 && out.length < 8) out.push(A[v % 62]);
  return out.join('');
}
async function sha16(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].slice(0, 8).map(v => v.toString(16).padStart(2, '0')).join('');
}

// 管理員處理檢舉（後台 usage-summary.js 的 /bis-share 用）。只接受 8 碼 id，或含 ?id 的短連結網址。
export function shareIdFrom(text) {
  const s = String(text ?? '').trim(), m = s.match(/(?:^|[?=/])([A-Za-z0-9]{8})$/);
  return m && SHARE_ID.test(m[1]) ? m[1] : null;
}
export async function findBisShare(db, id) {
  if (!SHARE_ID.test(String(id))) return null;
  return await db.prepare("SELECT id,json_extract(build,'$.n') AS name,json_extract(build,'$.d') AS duty,json_extract(build,'$.j') AS job,created,revoked,closed_by FROM rn_bis_shares WHERE id=?").bind(id).first();
}
export async function revokeBisShare(db, id, at = Date.now()) {
  if (!SHARE_ID.test(String(id))) return false;
  return !!(await db.prepare("UPDATE rn_bis_shares SET revoked=?,closed_by='admin' WHERE id=? AND revoked IS NULL").bind(at, id).run()).meta.changes;
}

export async function bisRoute(req, env, auth, bad) {
  const url = new URL(req.url), p = url.pathname, m = req.method, db = env.DB;

  // ---- 短連結：打開不用登入
  const sh = p.match(/^\/api\/bis-shares\/([^/]+)$/);
  if (sh && m === 'GET') {
    if (!SHARE_ID.test(sh[1])) bad(404, '連結不存在或已關閉');   // 關閉超過 30 天、已被每日清理刪掉的也是 404
    const r = await db.prepare('SELECT id,build,created,revoked FROM rn_bis_shares WHERE id=?').bind(sh[1]).first();
    if (!r) bad(404, '連結不存在或已關閉');
    if (r.revoked !== null) bad(410, '這則分享已關閉', 'bis_share_closed');
    return { id: r.id, build: JSON.parse(r.build), created: r.created };
  }

  const u = await auth(req, env), at = Date.now();

  if (p === '/api/bis-shares' && m === 'POST') {
    const body = await readBody(req, bad, 16 * 1024), build = cleanBuild(body.build, bad);
    const fp = await sha16(JSON.stringify(build));
    const same = await db.prepare('SELECT id FROM rn_bis_shares WHERE publisher=? AND fp=? AND revoked IS NULL').bind(u.id, fp).first();
    if (same) return { id: same.id, existing: true };
    for (let i = 0; i < 4; i++) {
      const id = shareId();
      const q = await db.prepare('INSERT INTO rn_bis_shares(id,publisher,build,fp,created) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM rn_bis_shares WHERE id=?) AND (SELECT COUNT(*) FROM rn_bis_shares WHERE publisher=? AND created>?)<? AND (SELECT COUNT(*) FROM rn_bis_shares WHERE publisher=? AND revoked IS NULL)<?')
        .bind(id, u.id, JSON.stringify(build), fp, at, id, u.id, at - DAY, BIS_LIMITS.sharePerDay, u.id, BIS_LIMITS.shareActive).run();
      if (q.meta.changes) return { id };
      if (!await db.prepare('SELECT 1 AS x FROM rn_bis_shares WHERE id=?').bind(id).first())
        bad(429, '已達短連結上限（每 24 小時 ' + BIS_LIMITS.sharePerDay + ' 則、同時開著 ' + BIS_LIMITS.shareActive + ' 則）。可以先關掉不用的連結，或改用一般分享連結。', 'bis_share_rate');
    }
    bad(503, '請再試一次');
  }
  if (p === '/api/bis-shares' && m === 'GET') {
    const rows = (await db.prepare("SELECT id,json_extract(build,'$.n') AS name,json_extract(build,'$.d') AS duty,json_extract(build,'$.j') AS job,created FROM rn_bis_shares WHERE publisher=? AND revoked IS NULL ORDER BY created DESC LIMIT ?").bind(u.id, BIS_LIMITS.shareActive).all()).results;
    return { shares: rows };
  }
  if (sh && m === 'DELETE') {
    if (!SHARE_ID.test(sh[1])) bad(404, '找不到這則連結');
    const r = await db.prepare("UPDATE rn_bis_shares SET revoked=?,closed_by='owner' WHERE id=? AND publisher=? AND revoked IS NULL").bind(at, sh[1], u.id).run();
    if (!r.meta.changes) bad(404, '找不到這則連結');
    return { ok: true };
  }

  // ---- 我的配裝（只碰自己帳號的資料）
  if (p === '/api/bis-builds' && m === 'GET') {
    // since：上次拿到的最大 updated。用 >=，同一毫秒的寫入不會漏；重複回傳的那幾列，前端看 rev 一樣就略過。
    const since = Number(url.searchParams.get('since'));
    const rows = url.searchParams.has('since') && Number.isSafeInteger(since) && since >= 0 ?
      (await db.prepare(SELECT + ' WHERE uid=? AND updated>=? ORDER BY updated').bind(u.id, since).all()).results :
      (await db.prepare(SELECT + ' WHERE uid=? ORDER BY updated').bind(u.id).all()).results;
    return { items: rows.map(rowOut), now: at };
  }

  if (p === '/api/bis-builds/import' && m === 'POST') {
    const body = await readBody(req, bad, BODY_MAX), items = body.items;
    if (!Array.isArray(items) || items.length > BIS_LIMITS.sets) bad(400, '一次最多搬 ' + BIS_LIMITS.sets + ' 套');
    const have = (await db.prepare('SELECT id,fp,build IS NULL AS gone FROM rn_bis_builds WHERE uid=?').bind(u.id).all()).results;
    const ids = new Set(have.map(r => r.id)), fps = new Map(have.filter(r => !r.gone && r.fp).map(r => [r.fp, r.id]));
    let active = have.filter(r => !r.gone).length, total = have.length;
    const skipped = [], todo = [];
    for (const it of items) {
      const id = isPlain(it) && typeof it.id === 'string' && ID.test(it.id) ? it.id : null;
      if (!id) { skipped.push({ id: isPlain(it) && typeof it.id === 'string' ? it.id.slice(0, 64) : null, reason: 'bad' }); continue; }
      let build; try { build = cleanBuild(it.build, (s, msg, c) => { throw { s, msg, c }; }); } catch (e) { if (e?.s) { skipped.push({ id, reason: e.c === 'bis_name' ? 'name' : 'bad' }); continue; } throw e; }
      const fp = typeof it.fp === 'string' && FP.test(it.fp) ? it.fp : null;
      if (ids.has(id)) { skipped.push({ id, reason: 'exists' }); continue; }          // 另一台已經搬過，或已刪除：不覆蓋、不復活
      if (fp && fps.has(fp)) { skipped.push({ id, reason: 'dup', cloudId: fps.get(fp) }); continue; }
      if (active >= BIS_LIMITS.sets || total >= BIS_LIMITS.rows) { skipped.push({ id, reason: 'quota' }); continue; }
      ids.add(id); if (fp) fps.set(fp, id); active++; total++;
      const created = Number.isSafeInteger(it.at) && it.at > 0 && it.at <= at ? it.at : at;
      todo.push({ id, build, fp, src: cleanSrc(it.src), created });
    }
    const added = [];
    if (todo.length) {
      const res = await db.batch(todo.map(t => db.prepare('INSERT OR IGNORE INTO rn_bis_builds(uid,id,rev,build,name,duty,job,tv,src,fp,created,updated) VALUES(?,?,1,?,?,?,?,?,?,?,?,?)')
        .bind(u.id, t.id, JSON.stringify(t.build), t.build.n, t.build.d, t.build.j, t.build.tv ?? null, t.src ? JSON.stringify(t.src) : null, t.fp, t.created, at)));
      todo.forEach((t, i) => res[i]?.meta?.changes ? added.push({ id: t.id, rev: 1, updated: at }) : skipped.push({ id: t.id, reason: 'exists' }));
    }
    return { added, skipped };
  }

  const one = p.match(/^\/api\/bis-builds\/([^/]+)$/);
  if (one && m === 'PUT') {
    const id = one[1]; if (!ID.test(id)) bad(404, '找不到這一套');
    const body = await readBody(req, bad, 16 * 1024), base = body.base;
    if (!Number.isSafeInteger(base) || base < 0 || base > 2147483646 || !Object.hasOwn(body, 'build')) bad(400, '配裝版本不正確');
    const conflict = async () => {
      const cur = await db.prepare(SELECT + ' WHERE uid=? AND id=?').bind(u.id, id).first();
      return json(409, { error: '這套配裝在別處改過了，兩邊都會留下', code: 'bis_conflict', current: cur ? rowOut(cur) : null });
    };
    if (body.build === null) {
      if (base === 0) bad(400, '雲端還沒有這一套，不用刪');
      const r = await db.prepare('UPDATE rn_bis_builds SET rev=rev+1,build=NULL,name=NULL,tv=NULL,src=NULL,fp=NULL,updated=? WHERE uid=? AND id=? AND rev=?').bind(at, u.id, id, base).run();
      return r.meta.changes ? { rev: base + 1, updated: at } : conflict();
    }
    // 沒帶 src＝保留原本的來源標籤（改名、改內容時前端不一定會送）；帶 null＝在網站上手動存的。
    const keepSrc = !Object.hasOwn(body, 'src'), build = cleanBuild(body.build, bad), src = cleanSrc(body.src), fp = typeof body.fp === 'string' && FP.test(body.fp) ? body.fp : null;
    // 多一套有內容的（新增，或把刪掉的寫回）才檢查上限；修改、改名、刪除永遠放行。
    const prev = base === 0 ? null : await db.prepare('SELECT rev,build IS NULL AS gone FROM rn_bis_builds WHERE uid=? AND id=?').bind(u.id, id).first();
    if (base > 0 && (!prev || prev.rev !== base)) return conflict();
    const adding = base === 0 || !!prev?.gone;
    if (adding) {
      const c = await db.prepare('SELECT COUNT(*) AS rows,SUM(build IS NOT NULL) AS sets FROM rn_bis_builds WHERE uid=?').bind(u.id).first();
      if ((c.sets || 0) >= BIS_LIMITS.sets || (base === 0 && c.rows >= BIS_LIMITS.rows))
        bad(409, '帳號的雲端配裝已滿（' + BIS_LIMITS.sets + ' 套），這套先存在這台裝置。刪掉不用的配裝後，會自動補上同步。', 'bis_quota');
      const q = await db.prepare('SELECT n FROM rn_bis_quota_daily WHERE uid=? AND day=?').bind(u.id, twDay(at)).first();
      if ((q?.n || 0) >= BIS_LIMITS.newPerDay)
        bad(429, '今天新增的雲端配裝已達 ' + BIS_LIMITS.newPerDay + ' 套，其餘先存在這台裝置，明天會自動補上同步。', 'bis_rate');
    }
    const w = base === 0 ?
      await db.prepare('INSERT OR IGNORE INTO rn_bis_builds(uid,id,rev,build,name,duty,job,tv,src,fp,created,updated) VALUES(?,?,1,?,?,?,?,?,?,?,?,?)')
        .bind(u.id, id, JSON.stringify(build), build.n, build.d, build.j, build.tv ?? null, src ? JSON.stringify(src) : null, fp, at, at).run() :
      await db.prepare('UPDATE rn_bis_builds SET rev=rev+1,build=?,name=?,duty=?,job=?,tv=?,src=CASE WHEN ?=1 THEN src ELSE ? END,fp=?,updated=? WHERE uid=? AND id=? AND rev=?')
        .bind(JSON.stringify(build), build.n, build.d, build.j, build.tv ?? null, keepSrc ? 1 : 0, src ? JSON.stringify(src) : null, fp, at, u.id, id, base).run();
    if (!w.meta.changes) return conflict();
    if (adding) await db.prepare('INSERT INTO rn_bis_quota_daily(uid,day,n) VALUES(?,?,1) ON CONFLICT(uid,day) DO UPDATE SET n=n+1').bind(u.id, twDay(at)).run();
    return { rev: base + 1, updated: at };
  }
  bad(404, '沒有這個功能');
}
