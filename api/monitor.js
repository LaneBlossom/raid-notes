// 監控（A1、A3）和每日清理。只存匿名彙總：方法＋路徑類別、結果、錯誤種類、次數。
// 不存帳號、同步碼、請求內容、IP、錯誤訊息全文。
// 開關：Worker 變數 RN_MONITOR=off 會停止寫入（每日清理照跑）。
const DAY = 86400000;
export const twDay = (at = Date.now()) => new Date(at + 8 * 3600000).toISOString().slice(0, 10);

// 路徑換成類別：/api/personal-notes/m8s- → personal-notes/:id。只留英文小寫和 - 組成的固定段落。
export function routeKey(method, path) {
  if (path.startsWith('/cal/')) return method + ' cal/:id';
  if (!path.startsWith('/api/')) return method + ' other';
  const parts = path.slice(5).split('/').filter(Boolean).slice(0, 3);
  // 配裝短連結的 id 是 8 碼英數，偶爾會剛好全是小寫字母：寫死成 :id，不靠下面的猜法（否則每則連結各成一條路由）。
  // 我的配裝只有 import 是固定段落，其他都是 id。
  if (parts[0] === 'bis-shares' && parts.length > 1) return method + ' bis-shares/:id';
  if (parts[0] === 'bis-builds' && parts.length > 1) return method + ' bis-builds/' + (parts[1] === 'import' && parts.length === 2 ? 'import' : ':id');
  const out = parts.map((s, i) => i > 0 && (parts[0] === 'personal-notes' || !/^[a-z][a-z-]{0,23}$/.test(s)) ? ':id' : /^[a-z][a-z-]{0,23}$/.test(s) ? s : ':id');
  return method + ' ' + (out.join('/') || 'root');
}

// 這幾條是 A3（同步與分享）：成功和各種失敗都記；其他路由只記伺服器錯誤。
export const TRACKED = new Set([
  'PUT personal-notes/:id', 'GET personal-notes/:id',
  'POST note-shares', 'GET note-shares/:id', 'POST note-shares/:id/save',
  // 我的配裝同步與配裝短連結（第 4 批，migration 020）
  'GET bis-builds', 'PUT bis-builds/:id', 'POST bis-builds/import', 'POST bis-shares', 'GET bis-shares/:id'
]);

export function outcomeOf(status, code) {
  if (status >= 500) return 'error';
  if (status < 400) return 'ok';
  if (code === 'notes_rate' || code === 'notes_quota' || code === 'bis_rate' || code === 'bis_quota' || code === 'bis_share_rate') return code;
  if (code === 'bis_share_closed') return 'closed';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 413) return 'bad';
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'notfound';
  if (status === 429) return 'rate';
  return 'other';
}

// 錯誤種類：D1／SQLite 的錯誤代碼優先，否則用錯誤類別名稱。不留訊息內容。
export function errorKind(e) {
  const m = String(e?.message || '').match(/\b(D1_[A-Z_]{2,40}|SQLITE_[A-Z_]{2,40})\b/);
  if (m) return m[1];
  const name = String(e?.name || '');
  return /^[A-Z][A-Za-z]{0,39}$/.test(name) ? name : 'Error';
}

export function recordApi(env, ctx, method, path, status, code, kind = '') {
  if (String(env.RN_MONITOR || '').toLowerCase() === 'off' || !env.DB) return;
  const route = routeKey(method, path), outcome = outcomeOf(status, code);
  if (outcome !== 'error' && !TRACKED.has(route)) return;
  // 監控寫入失敗（例如 D1 還沒套用 018、表不存在）一律吞掉，絕不影響原本的回應。
  const write = (async () => {
    try {
      await env.DB.prepare('INSERT INTO rn_api_daily(day,route,outcome,kind,n) VALUES(?,?,?,?,1) ON CONFLICT(day,route,outcome,kind) DO UPDATE SET n=n+1')
        .bind(twDay(), route, outcome, outcome === 'error' ? kind || 'Error' : '').run();
    } catch { }
  })();
  if (ctx?.waitUntil) ctx.waitUntil(write); else return write;
}

// 每天跑一次（wrangler.toml 的 cron）。管理員開後台時另外也會清使用統計，兩邊互不影響。
export async function purge(env, at = Date.now()) {
  const db = env.DB, day = n => twDay(at - n * DAY);
  const hour = new Date(at + 8 * 3600000 - 72 * 3600000).toISOString().slice(0, 13);
  const done = [];
  for (const [name, sql, args] of [
    ['fails', 'DELETE FROM fails WHERE t<?', [at - DAY]],                         // 同步碼輸錯的 IP：1 天後刪
    ['usage_daily', 'DELETE FROM rn_usage_daily WHERE day<?', [day(185)]],
    ['usage_flows', 'DELETE FROM rn_usage_flows WHERE day<?', [day(185)]],
    ['usage_hourly', 'DELETE FROM rn_usage_hourly WHERE period<?', [hour]],
    ['api_daily', 'DELETE FROM rn_api_daily WHERE day<?', [day(90)]],
    ['client_errors', 'DELETE FROM rn_client_errors_daily WHERE day<?', [day(90)]],
    ['note_quota', 'DELETE FROM note_quota_daily WHERE day<?', [day(3)]],
    // 我的配裝（020）：刪除紀錄只留 id 和時間，180 天後刪；每日新增計數 3 天；關閉的短連結 30 天後刪。
    // 有內容的配裝、開著的短連結不自動刪（使用者自己的資料）；個人筆記的刪除紀錄照舊，不在這裡清。
    ['bis_tomb', 'DELETE FROM rn_bis_builds WHERE build IS NULL AND updated<?', [at - 180 * DAY]],
    ['bis_quota', 'DELETE FROM rn_bis_quota_daily WHERE day<?', [day(3)]],
    ['bis_share_revoked', 'DELETE FROM rn_bis_shares WHERE revoked IS NOT NULL AND revoked<?', [at - 30 * DAY]],
    ['feedback_contact', "UPDATE rn_feedback SET contact=NULL WHERE contact IS NOT NULL AND status IN ('resolved','wontfix')", []],
    ['feedback_old', "DELETE FROM rn_feedback WHERE status IN ('resolved','wontfix') AND updated<?", [at - 365 * DAY]]
  ]) {
    try { const r = await db.prepare(sql).bind(...args).run(); done.push([name, r.meta?.changes || 0]); }
    catch (e) { done.push([name, 'skip:' + errorKind(e)]); }   // 某張表還沒建時，其他照清
  }
  return Object.fromEntries(done);
}
