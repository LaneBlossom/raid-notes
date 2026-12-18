-- 監控 A1～A7（匿名彙總，不含帳號、同步碼、筆記內容、錯誤訊息全文、完整網址）。
-- 新欄位都允許空值或有預設值：舊版 Worker 和舊頁面照常運作，可以單獨回退 Worker 或網站。

-- A1＋A3：API 結果的每日次數。route 是「方法＋路徑類別」（id 換成 :id），
-- outcome 是 ok／conflict／notes_rate／notes_quota／bad／auth／rate／notfound／error；
-- kind 只在 outcome=error 時填錯誤種類（TypeError、D1_ERROR 之類），其他是空字串。
CREATE TABLE IF NOT EXISTS rn_api_daily(
 day TEXT NOT NULL, route TEXT NOT NULL, outcome TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '',
 n INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,route,outcome,kind)
);

-- A2：前端錯誤位置的每日次數。file 只放自家檔名（外部腳本記成 external，頁面內嵌記成 inline），
-- 不存錯誤訊息和堆疊。version 是網站版本（build-src commit 前 7 碼），不知道時是 unknown。
CREATE TABLE IF NOT EXISTS rn_client_errors_daily(
 day TEXT NOT NULL, version TEXT NOT NULL, feature TEXT NOT NULL, page TEXT NOT NULL,
 file TEXT NOT NULL, line INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,version,feature,page,file,line,kind)
);

-- A4：測試帳號名單（只在後台用；統計資格和網站規模都會排除）。
CREATE TABLE IF NOT EXISTS rn_test_accounts(
 uid TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
);

-- A5：回報分類追蹤。status 沿用 open（新回報）、resolved（已上線／已處理），另加 checking、planned、wontfix。
-- source：site＝站內表單；baha、discord、other＝管理員手動記的站外回報（只寫摘要，不記對方帳號）。
ALTER TABLE rn_feedback ADD COLUMN category TEXT DEFAULT NULL;
ALTER TABLE rn_feedback ADD COLUMN priority TEXT DEFAULT NULL;
ALTER TABLE rn_feedback ADD COLUMN note TEXT DEFAULT NULL;
ALTER TABLE rn_feedback ADD COLUMN version TEXT DEFAULT NULL;
ALTER TABLE rn_feedback ADD COLUMN page TEXT DEFAULT NULL;
ALTER TABLE rn_feedback ADD COLUMN source TEXT NOT NULL DEFAULT 'site';

-- A6：從哪裡來（只存分類）和時間軸的副本代號。
ALTER TABLE rn_usage_daily ADD COLUMN source TEXT DEFAULT NULL;
ALTER TABLE rn_usage_daily ADD COLUMN duty TEXT DEFAULT NULL;
