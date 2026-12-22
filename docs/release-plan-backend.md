# 第三批發布計畫：監控 A1～A7 ＋ Google 方案 B（後端批）

> **2026-12-20 Google 實測 B 完成**：站主把開發用 Google 帳號綁到自己的同步碼帳號，另一台用 Google 登入是同一個帳號、筆記都在（站主原話「可以 登入了 筆記在」）。正式 D1 唯讀：users 16（沒變）、rn_google_links 1、有效 Google 工作階段 1、有內容的筆記 4（沒變）。第一次綁定出錯（POST google/finish TypeError）是 Worker fetch 用了 redirect:'error'，已由 624e3b2 修正、Worker 1ba4d9e0 上線（回退點 7fd5031a，見 docs/releases/2026-12-20-624e3b2-worker.json）。Discord 綁定同一個修正，正式站還沒實際操作。

> **2026-12-18 已上線（站主本人核准）**：D1 018、019 → Worker a96681d6（回退點 492c0663）→ main 9092aa8（回退點 d4a1af1，來源 build-src aa17dc9）。
> - D1：新表和欄位都在；users 16、personal_notes 7、rn_usage_daily 26、rn_feedback 0 筆，套用前後不變；舊帳號 code_set 全部是 1。
> - Worker：`/api/google/config` 回 `{"enabled":false}`；排程 `0 19 * * *` 已部署。
> - 網站：post_release 7/7（`docs/releases/2026-12-18-aa17dc9.json`）。
> - 監控有寫入：`rn_api_daily` 記到 `GET note-shares/:id auth 1`（查不存在的分享）；`rn_usage_daily` 有一筆 `timeline/direct/m8s`（內建瀏覽器開 m8s）。這兩筆是驗證時留下的。
> - **還沒做**：第 4 步由站主輸入 Google 密鑰；Google 實測（帳號先問站主）；隔天看第一次每日清理的日誌。


- 分支：`work/integration-backend-20261220`，只在本機 commit，**沒有 push、沒有部署**。
- 基底：build-src `9fef451`（第一批上線紀錄），2026-12-18 再確認仍是頂端，不用 rebase。
- **站主決定第三批先上線，不等第二批**。第二批之後改成 rebase 到第三批上（由 group-qa 處理）。
- 內容：
  - `work/monitoring-a1-a7-20261220`（f6b2049）：監控 A1～A7，以及同步碼輸錯 IP 的每日刪除。細節見 `docs/monitoring-a1-a7.md`。
  - `work/google-login-ui-20261219`（6cae7e7、8badded、4e5167d）：Google 方案 B，用同步碼和用 Google 兩種方式並列；第一次用 Google 登入要先確認才建立帳號；同一個 Google 碰到兩個帳號時由玩家選一個。原本的說明在協作筆記 `google-login-20261219/launch-plan-b.md`，本文件取代它的上線順序。
- 合併時的處理（merge commit f1eb9f6）：
  - D1 遷移改成 **018＝監控（`018_monitoring.sql`）、019＝Google 方案 B（`019_google_create.sql`，原本是 018）**，並重新產生 `api/schema.sql`。
  - `api/worker.js` 同時載入 `monitor.js` 和 `device-kind.js`。
  - `sched_google.js`：方案 B 的 `adopt()` 保留第一批加的中文斷網提示。
  - `userchip.py`：保留第一批的職業顯示名稱，也加上方案 B 的「Google 登入不顯示成同步碼」判斷。

## 1. 上線順序（每一步都要站主核准；密鑰由站主本人輸入）

方案 B 的舊網頁看不懂新 Worker 的回應：舊頁面遇到還沒用過的 Google 帳號會顯示錯誤。所以要先把 D1、Worker、網站三樣都上好，**最後才由站主輸入 Google 密鑰，打開 Google 登入**。

| 步驟 | 誰做 | 做什麼 | 確認方式 |
|---|---|---|---|
| 0 | 我 | 回退點（2026-12-18 只讀查過）：<br>・Worker **492c0663-a28f-4756-9736-8212c24135bf**（12-18 02:52 UTC 部署）<br>・main **d4a1af1**（第一批）<br>・正式 D1 停在 017（`personal_notes.title` 在；018、019 的表和欄位都還沒有）。發布前再查一次 | — |
| 1 | 我（站主核准） | D1：照以前的做法**逐檔套用**：先只讀確認還沒有新結構，再跑<br>`npx wrangler d1 execute raid-notes --remote --file migrations/018_monitoring.sql`<br>確認後再跑<br>`npx wrangler d1 execute raid-notes --remote --file migrations/019_google_create.sql`<br>**不要用 `migrations apply`**：正式 D1 的遷移紀錄表是空的（以前都用 `execute --file`），`migrations apply` 會從 001 重套，ALTER TABLE 會失敗，而且可能停在一半 | 新表 `rn_api_daily`、`rn_client_errors_daily`、`rn_test_accounts`、`rn_device_kinds`、`rn_google_tickets` 都在；`users.code_set`、`rn_feedback` 和 `rn_usage_daily` 的新欄位都在；舊資料筆數不變 |
| 2 | 我（站主核准） | Worker：在 `api/` 跑 `npx wrangler deploy`。`wrangler.toml` 已經有用戶端 ID 和每日排程，但**還沒有密鑰，所以 Google 登入仍是關的** | ・`/api/google/config` 回 `{"enabled":false}`<br>・同步碼登入、筆記同步照常<br>・Cloudflare 後台 Worker → Settings → Triggers 有 `0 19 * * *`<br>・`wrangler tail` 沒有例外 |
| 3 | 我（站主核准） | 網站：照慣例組裝，推上 main | ・`post_release.mjs` 全過，用 `--json docs/releases/<日期>-<版本>.json` 存結果<br>・個人設定頁的 Google 區塊仍隱藏<br>・後台「上線後先看」打得開 |
| 4 | **站主本人** | 輸入 Google 密鑰：在 `api` 資料夾跑 `npx wrangler secret put GOOGLE_CLIENT_SECRET`。步驟見 `launch-plan-b.md` 第 2 節。**密鑰不要貼給 Claude**，也不要放進 repo、Discord、網頁或截圖 | `/api/google/config` 回 `{"enabled":true}`；個人設定頁出現「用同步碼／用 Google」兩種方式並排 |
| 5 | 站主＋我 | 正式站實測（第 2 節）；我開 `wrangler tail`，D1 只讀查筆數 | 全部打勾 |

- 1～3 可以同一次核准連著做，第 4 步一定由站主自己做。
- **順序不能反**：
  - Worker 比 D1 先上：監控的統計事件要寫新欄位，那幾筆會失敗。頁面不受影響，但會少記。Google 建立帳號也會失敗。
  - 網站比 Worker 先上：新網頁的 Google 選擇視窗等不到回應。
- wrangler 要登入時，由站主自己登入。

### 網站這次會看到的變化

乾跑（main d4a1af1 ＋ 這批）改 56 個檔，沒有新增或刪除：
- 每一頁共用程式的版本號（`rn-usage.js`、`rn-feedback.js`）。
- 全站頂欄選單：未登入時「我有同步碼」改成「**換裝置登入**」；用 Google 登入的裝置不顯示同步碼，改顯示「登入方式」和「管理 Google 登入」。
- 個人設定頁（`me.html`）的登入區：同步碼和 Google 兩種方式並排。密鑰輸入前，Google 這半邊會隱藏。
- 後台（`admin-stats.html`）、兩頁隱私說明。

## 2. 上線後實測

**監控**：
1. 後台最上面的「上線後先看」有四張卡，「最近一次發布」顯示這次的版本。
2. 在一般頁面同步一份筆記，隔幾分鐘看「同步與分享」多一次「成功」。
3. 後台的「查玩家 ID」：把站主的 QA 測試帳號標成測試帳號，規模卡出現「另有 N 個測試帳號（不計）」。**要標哪幾個帳號，到時候問站主。**
4. 回饋收件匣：改一次分類和優先度；用「記一則站外回報」記一則測試回報，看完再改成「不處理」。
5. 隔天早上：`wrangler tail` 或 Workers Logs 有一行 `{"rn":"purge",...}`，`fails` 表沒有一天以前的資料（只查筆數）。

**Google**（`launch-plan-b.md` 第 4 節）：
- 在 Google 選帳號、輸入密碼，**一定是站主本人做**。**實測用哪個網站帳號、要不要另建測試帳號，到時候先問站主。**
- 實測項目：
  - 第一次用 Google 時，先按取消，確認沒有建立帳號；再按建立。
  - 產生同步碼。
  - 已有同步碼的帳號綁定 Google。
  - 二擇一（兩邊都沒預選，按取消兩邊都不變）。
  - 用手機以 Google 登入。
  - 登出、解除綁定。
  - 全程 `wrangler tail` 沒有例外或 5xx。

## 3. 回退

| 狀況 | 做法 | 影響 |
|---|---|---|
| 要**立刻關掉 Google 登入** | 站主跑 `npx wrangler secret delete GOOGLE_CLIENT_SECRET` | ・Google 區塊隱藏，用 Google 登入的裝置要改用同步碼<br>・**只用 Google 建立的帳號這時進不去**，重新打開後一樣能用 Google 進去<br>・綁定資料都留在 D1 |
| 監控寫太多，或想先停 | Worker 變數 `RN_MONITOR=off`（停 A1、A3 寫入，清理照跑）；前端統計用 `RN_USAGE_EVENTS=off` 或 `rn-config.json` 的 `usage.enabled:false` | 功能本身不受影響 |
| Worker 有問題 | `npx wrangler rollback <步驟 0 記下的版本>` | 舊 Worker 不認得新表和新欄位，這些資料留在 D1 不影響。**舊 Worker 沒有每日清理**，`fails` 的 IP 會恢復成不會自動刪 |
| 網站有問題 | main 用 revert 撤掉這次的發布 commit | 舊網頁遇到還沒用過的 Google 帳號會顯示錯誤，所以**要同時關掉 Google**（第一列） |
| D1 | 不回退。018、019 只加表和欄位（都允許空值或有預設值），舊程式讀不到也不影響 | — |

## 4. 要請站主看的隱私說明新措辭

### 4-1 `google-privacy.html`（Google 登入與資料）

- **開頭改成**：Raid Notes 有兩種登入方式，地位相同，擇一或兩個都用都可以：同步碼不用任何帳號；用 Google 登入的話，換裝置時按一下就能回到原本的帳號。第一次用 Google 登入時，會先問你要不要建立新帳號，你同意後才會建立。用 Google 建立的帳號之後也可以在個人設定產生同步碼。
- **新增「裝置類別」一節**：為了讓你在「兩個帳號要留哪一個跟著 Google」時認得出哪個是哪台裝置，網站會記下每個帳號最近用過的裝置類別和最後使用時間，例如「iPhone・Safari，3 天前」。只記作業系統和瀏覽器的大類（例如 Windows、iPhone、Chrome、Safari），時間取整到小時。不記 IP 位址、完整的瀏覽器識別字串、裝置型號或任何裝置指紋。每個帳號最多保留 5 筆，帳號刪除時一起刪除。這些資料只在你登入兩個帳號、選擇要留哪一個時顯示給你本人看。
- **「怎麼解除或刪除」加一句**：只用 Google 建立、還沒產生同步碼的帳號，要先產生同步碼才能解除，避免帳號回不來。

### 4-2 `usage-privacy.html`（使用統計說明）

- **重點「記什麼」**：哪些功能被打開、停留多久、流程有沒有走完、從哪類網站點進來，以及發生了哪種錯誤、在程式哪一行。
- **重點「不記什麼」**：筆記內容、截圖、遊戲 ID、同步碼、完整網址和錯誤訊息都不會送出，統計也對不到個人。
- **詳細說明新增三段**：
  1. 從哪裡來只記分類（巴哈、Discord、搜尋引擎、站內連結、直接開啟、其他網站），不記上一頁的網址。時間軸頁會記是哪個副本（例如 M8S）。發生錯誤時，只記本站的檔名、行號、錯誤類別（例如 TypeError）和網站版本，不記錯誤訊息和堆疊，因為訊息可能夾帶你輸入的內容；外掛或其他網站的程式只記成「外部」。這些位置資料保留 90 天。
  2. 伺服器端會記每天各功能的成功與失敗次數（例如筆記同步成功、版本衝突、撞到每日上限、伺服器錯誤），只有次數，不分帳號，保留 90 天。為了防止有人亂試同步碼，輸錯時會暫存連線的 IP 和次數，一天後自動刪除。
  3. 網站管理員可以把自己用來測試的帳號標成「測試帳號」，這些帳號不計入統計和網站規模。
- **問題回報那段加上**：回報會附上當時的網站版本和頁面檔名（不含網址參數），方便找問題。回報標成「已上線／已處理」或「不處理」時，聯絡方式會立刻刪除；結案滿一年的回報會整筆刪除。

## 5. 本機驗證（2026-12-18，f1eb9f6）

- `python tools/check.py`：D1 資料表一致、33 項測試全過，組裝 53 頁（12f4635 再跑一次也全過）。
- 乾跑：對 main d4a1af1 用 `--release` 組裝，改 56 個檔、新增 0、刪除 0；本機架起後 `post_release` 7/7。用 Python 的 `http.server` 跑時，會零星出現連線被拒（每次是不同的檔），改用 Node 的靜態伺服器後全過，問題在本機伺服器，不在網站。
- 正式環境（只讀）：Worker 目前版本、正式 D1 的結構（見步驟 0）。
- **本機 D1 依序套用**：用 wrangler `--local` 建一個暫存資料庫，順序是基礎表 → 001～017 → `migrations list` 只列 018 → 套用 018 → 只列 019 → 套用 019。套完後 49 個表和索引的結構與 `api/schema.sql` 完全一致，`d1_migrations` 依序記到 019。
- **Google 方案 B 走查**（本機 Worker 用 `wrangler dev` 跑在真的 workerd 上，加本機 D1 和組好的網站；Google 往返那一步用預先放進本機 D1 的憑證模擬），1366 和 375 寬各一次，截圖在協作筆記 `backend-batch-20261220/google/`：
  - 新訪客看到兩種方式並排（375 寬改成上下）。
  - 建立前先確認 → 建立後只有 Google → 產生第一組同步碼。
  - 二擇一：一開始沒預選、確認鈕不能按；選「另一台的」要先複製或勾選才能按；選「這台」會顯示結果說明。
  - 留這台：另一個帳號拿到同步碼，按 Esc 關不掉。
  - 375 寬走「留另一台的」：切換成功，原帳號不變；按取消時兩邊都沒變。
  - 主控台沒有錯誤。
- **監控在 workerd 上**：
  - 同步成功和版本衝突各記一次。
  - 前端錯誤位置和來源、副本都有寫入。
  - 用 `--test-scheduled` 觸發每日清理：兩天前的 IP 刪掉，一分鐘前的留著，日誌有 `{"rn":"purge",...}`。
- **後台走查**（假資料，1366 和 375 寬，截圖在 `backend-batch-20261220/admin/`）：20/20。項目包括：
  - 四張卡、測試帳號（含名冊標記後規模數字更新）、來源和副本。
  - 回報結案前確認、按「先不要」會還原、優先度和備註、站外回報。
  - 375 寬沒有元素超出畫面，主控台沒有錯誤。

**沒驗的**：
- 正式的 Cloudflare 環境：排程觸發、Workers Logs、`--remote` 的遷移。
- 真的連 Google（要等站主輸入密鑰之後，在正式站做）。
- 真機、Safari、Firefox（錯誤行號可能抓不到）、螢幕閱讀器。
- rebase 到第二批之後要重跑本節的驗證。

## 6. 建議：巴哈貼文連結加 `?ref=baha`

巴哈有時不會把來源網址帶過來，這時後台會把巴哈來的人算成「直接開啟」。建議巴哈貼文裡的連結都加上 `?ref=baha`，例如：

- `https://laneblossom.github.io/raid-notes/?ref=baha`
- `https://laneblossom.github.io/raid-notes/m8s.html?ref=baha`

`ref` 只認 `baha` 和 `discord` 兩個值，其他值都照來源網址判斷。Discord 公告的連結可以用 `?ref=discord`。這個參數只用來分類，不會存下網址。
