# 監控 A1～A7 ＋ fails IP 定期刪除（2026-12-18）

站主同意（「監控7項可以改」）。只收匿名彙總：不收帳號、同步碼、筆記內容、錯誤訊息全文、完整網址。
提案原文在協作筆記資料夾 `monitoring-plan-20261219/proposal.md`。

## 做了什麼

| 代號 | 內容 | 程式 |
|---|---|---|
| A1 | 正式站 5xx：D1 記「方法＋路徑類別、錯誤種類、次數」；Workers Logs 另寫一行 `{"rn":"5xx",route,kind,at}`（`at` 是程式位置，不含訊息） | `api/monitor.js`、`api/worker.js` 最外層 |
| A2 | 前端錯誤位置：自家檔名、行號、錯誤類別、網站版本；外部腳本記成 external、頁面內程式記成 inline；每頁次最多 4 個、每個只送一次 | `rn-usage.js`、`api/usage-summary.js` |
| A3 | 筆記同步與分享的結果次數：成功、版本衝突、撞每日上限、撞總數上限、格式錯誤、找不到、伺服器錯誤 | `api/monitor.js`（`TRACKED`） |
| A4 | 測試帳號名單：後台名冊用「遊戲 ID＋伺服器」標記；統計資格、網站規模都排除；帳號編號不離開伺服器 | `api/usage-summary.js`、`rn-stats-admin.js` |
| A5 | 回報附版本和頁面；階段（新回報／確認中／已排入／已上線／不處理）、分類、優先度、一行備註；手動記站外回報（巴哈、Discord、其他） | `rn-feedback.js`、`api/usage-summary.js` |
| A6 | 來源只存分類（巴哈、Discord、搜尋、站內、直接開、其他）；時間軸頁記副本代號 | `rn-usage.js`、`api/usage-summary.js` |
| A7 | `post_release.mjs --json` 存結果到 `docs/releases/`；後台「最近一次發布」卡比較上線前後的每日平均 | `tools/post_release.mjs`、`rn-stats-admin.js` |
| 清理 | 每天台灣 03:00（cron）：刪 1 天前的 `fails`（同步碼輸錯的 IP）、過期統計（185 天／72 小時）和監控（90 天）、`note_quota_daily`（3 天）、結案回報的聯絡方式、結案滿 1 年的回報 | `api/monitor.js` `purge`、`wrangler.toml` `[triggers]` |

後台新增「上線後先看」區（最上面）：最近一次發布、伺服器健康、同步與分享、前端錯誤。
`usage-privacy.html` 已同步說明。

## 對免費額度的影響（D1 每天寫 10 萬列、讀 500 萬列）

| 來源 | 多寫的列數 | 巴哈貼文那幾天的估計（每天 500 位訪客） |
|---|---|---|
| A3 同步與分享 | 每次被追蹤的請求 1 列（`rn_api_daily` 的 upsert） | 約 30% 登入、每人同步 5 次 ≈ 750；開分享連結 ≈ 200 → 約 1,000 列 |
| A1 伺服器錯誤 | 只有出錯時 1 列 | 正常 0 |
| A2 前端錯誤 | 只有出錯的頁次，最多 4 列；另多 1 次 Worker 請求（帶版本號再送一次） | 假設 5% 頁次出錯：75 頁次 ≈ 300 列、75 次請求 |
| A6 來源、副本 | 0（同一列多兩欄） | 0 |
| A4、A5 | 後台手動操作 | 幾列 |
| 每日清理 | 9 個刪除陳述；刪幾列就算幾列寫入 | 幾十列 |
| **合計** | | **約 1,500 列／天，約 1.5% 的寫入上限** |

- 讀取：後台「上線後先看」每次開讀近 14 天的 `rn_api_daily`、`rn_client_errors_daily`（各幾百列以內），可以忽略。
- Worker 請求：只有 A2 的「出錯頁次多送 1 次」，估計每天不到 100 次（上限 10 萬）。
- 止血：Worker 變數 `RN_MONITOR=off` 停 A1／A3 寫入（清理照跑）；`RN_USAGE_EVENTS=off` 或 `rn-config.json` 的 `usage.enabled:false` 停所有前端統計（含 A2、A6）。

## 上線順序（要站主核准）

1. **D1**：`npx wrangler d1 execute raid-notes --remote --file migrations/018_monitoring.sql`（第三批整合後再套 `019_google_create.sql`）。不要用 `migrations apply`：正式 D1 的遷移紀錄表是空的，會從 001 重套。細節見 `docs/release-plan-backend.md`。
2. **Worker**：`npx wrangler deploy`（含 cron）。部署後在 Cloudflare 後台 Worker → Settings → Triggers 確認有 `0 19 * * *`。
3. **網站**：照慣例組裝、推 main。
- 順序不能反：Worker 的統計事件會寫新欄位 `source`、`duty`，D1 沒套用 018 時那筆統計會失敗（頁面不受影響，但會少記）。A1／A3 的寫入失敗一律吞掉，不影響回應。
- **migration 編號**：第三批整合（`work/integration-backend-20261220`）已定為 018＝監控、019＝Google 方案 B。

## 回退

- 網站：revert 發布 commit。舊頁面不送新欄位，後端照收。
- Worker：回到上一版。新表和新欄位留著不影響舊 Worker（全部允許空值或有預設值）。
- D1：不用回退；要停寫入就設 `RN_MONITOR=off`。

## 驗證（本機）

- `python tools/check.py`：D1 資料表一致、33 項測試全過。
- `api/tests/monitoring.local.mjs`（新）：5xx 只存路徑類別和種類（D1 錯誤代碼、TypeError 都試過）、回應不洩漏原因、日誌不含訊息和同步碼；同步結果分類；沒追蹤的成功請求不寫；錯誤位置過濾外部網址和含訊息的種類、最多 4 個；來源和副本；測試帳號（標記、排除、同名擋下、不回傳帳號編號）；回報分類與結案清聯絡方式、站外回報；上線前後比較；`RN_MONITOR=off`；每日清理（fails 只留 1 天）和 `scheduled` 入口；表還沒建時清理跳過。
- `api/tests/usage-client.test.mjs`：錯誤位置、版本、來源，同一位置只送一次，不送錯誤訊息，關閉統計時不送。
- 故意弄壞對照 12 項全部變紅：fails 保留太久、成功也全記、存錯誤訊息、不認 D1 錯誤代碼、錯誤位置不過濾、測試帳號仍計入、結案不清聯絡方式、規模不扣測試帳號、來源存原字串、前端重送同一位置、前端送錯誤訊息、5xx 日誌帶訊息。
- 後台用假資料走一遍（1366、375，截圖在協作筆記 `monitoring-a1-a7/`）：20/20。過程中抓到 375 寬被健康卡撐到 534px，已修。
- `docs/releases/2026-12-18-fc8dff4.json`：用新的 `--json` 對正式站跑的結果（7/7）。

## 沒驗的

- 真的 Cloudflare：cron 觸發、Workers Logs 的格式、D1 的 `ON CONFLICT … DO UPDATE` 行為（本機是 Node 的 SQLite）。
- 真瀏覽器的錯誤位置：Chrome 以外的堆疊格式（Safari、Firefox）可能抓不到行號，會記成行 0。
- 巴哈的 referrer：巴哈若不送來源網址，會被記成「直接開啟」；這時可在貼文連結加 `?ref=baha`。
- 真機、螢幕閱讀器。
