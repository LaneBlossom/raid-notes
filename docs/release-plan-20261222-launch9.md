# launch9 整合計畫（2026-12-22）

> 只在本機整合，沒有 push、沒有部署。上線要等站主本人在規劃 session 打「核准」；轉述的不算。
> 整合分支 `work/launch9-20261222`，基底 build-src **036f89e**（launch8 上線紀錄）。
> **這批有 Worker 變更**（`api/usage-summary.js`、`api/worker.js`），**沒有 D1 變更**。所以分兩步：**先網站，再 Worker**（原因見下）。每一步都要站主各自核准。

## 合了什麼

| 順序 | 分支（commit） | 內容 | 合併 commit | 衝突 |
|---|---|---|---|---|
| 1 | bis-ocr `work/bis-quick-20261222`（**00d6a20**，含 near-card-icons 的 c7319fd、692fe06） | 新頁「換裝建議」(bis-quick.html)：放一張截圖直接出答案；「下一步」小卡變成兩頁共用，每列都有圖示，魔晶石另起一行；換裝建議交接到配裝比較 | 2b370a8 | 無 |
| 2 | ui-ux `work/shelf-tab-overlap-20261221`（**4047395**） | 手機「我的配裝」把手改成貼底的整條列，不再蓋住卡片 | 937db2e | 無 |
| 3 | 後台 `work/admin-groups-20261222`（e51a501、**d69246a**）＋`work/usage-no-tests-20261222`（**e65f9c9**），照順序 | 後台唯讀：揪團群組名冊、玩家的揪團群組、疑似重複帳號；自動化瀏覽器不算進使用統計（前端不送、Worker 不寫）；post_release 多一項「整趟沒有送出使用統計」；後台標出 12/19 的已知測試 | b3998d6 | 無 |
| 4 | ui-ux `work/pool-join-synccode-20261222`（4b271b8、**267bdd2**）：站主已看過，說「都做」 | 揪團邀請第一次加入：建好新帳號後，頁面上出現「請把同步碼存好」卡片；舊玩家看得到登回入口；群組裡已有同名的人時，先問「你以前加入過嗎？」再建帳號 | 6a03203 | `tools/touch_targets.mjs`：兩邊都在同一個位置加了新的檢查段（把手不蓋內容、揪團第一次加入），兩段都保留，最後一行 PASS 訊息合成一行 |

## Worker 變更（`api/usage-summary.js`、`api/worker.js`）

- 正式站目前的 Worker 是 **ea997be1**（2026-12-20 16:27 UTC 部署，來源 3dcf18f，見 `docs/releases/2026-12-21-3dcf18f-worker.json`）。從 3dcf18f 到 build-src 036f89e，`api/` 除了測試以外都沒有變，所以這次部署的差異就只有 `usage-summary.js`（後台、統計）和 `worker.js` 的 `/api/pool/invite/register`（同名先問）。
- `wrangler.toml` 沒改，不需要新密鑰，也沒有 D1 遷移。
- 新增或改動的端點（前兩個只限管理員，而且唯讀）：
  - `POST /api/usage-summary/directory`：`kind` 可以是 `groups`，玩家多回傳 `pools`。
  - `POST /api/usage-summary/duplicates`：新端點。
  - `POST /api/usage-summary/event`：User-Agent 是無頭 Chrome、Playwright、Puppeteer、Lighthouse 或爬蟲時，回 `{ok:true,ignored:true}`，不寫入。
  - `POST /api/pool/invite/register`：群組裡已經有同名成員（不分大小寫、去掉頭尾空白），而且這次沒帶 `sameName:true` 時，回 409 `{code:'same-name'}`。只多一個讀取查詢，不改資料表。
- 相容性：
  - **舊網站配新 Worker：不行**。同名的人加入揪團會卡住：舊版加入視窗只顯示「群組裡已經有同名的成員」，沒有「不是我，用這個名字加入」可以按（ui-ux 確認）。
  - **新網站配舊 Worker：可以**。
    - 同名不會先問，等於照舊。
    - 自動化瀏覽器不送統計是前端判斷的，照常生效。
    - 只有後台的「揪團群組」和「可能重複的帳號」會顯示讀取失敗，而且只有管理員看得到，到 Worker 上好為止。
  - 所以**先網站、後 Worker**；回退反過來，**先退 Worker、再退網站**。

## 上線步驟（每一步都要站主本人核准）

| 步驟 | 做什麼 | 確認 | 回退 |
|---|---|---|---|
| 0 | 只讀：`wrangler deployments list` 確認現在還是 ea997be1；main 還是 6d19a81 | — | — |
| 1 網站 | `build_site.py --release` → 乾跑 diff → 提交 `Source: build-src@<SHA>` → 推 build-src → 推 main → 等 build-info.json → `post_release.mjs` | post_release 8/8（新的第 8 項：整趟沒有送出使用統計）；揪團邀請頁開得起來 | main 推回 6d19a81（launch8）。這時 Worker 還是舊版，不用動 |
| 2 Worker | 在 `api/` 跑 `wrangler deploy`（從整合分支），記下新版本號，寫 `docs/releases/…-worker.json` | 不登入時 `POST /api/usage-summary/duplicates` 回 401；同步碼登入、筆記同步正常；`wrangler tail` 沒有例外；站主登入後台，看得到揪團群組和可能重複的帳號 | `wrangler rollback ea997be1-272d-4e4e-bbad-101520b9df0a`。D1 沒變，回退不會留下資料問題。**要連網站一起退時，先退 Worker 再退網站** |
| 3 實測（上線後） | 站主或 ui-ux 用 Google 登回、再從揪團邀請加入一次；真手機看存碼卡片 | ui-ux 標的沒驗項目 | — |

## 驗證

全部在整合分支 **ff33efc**（6a03203 加上這份計畫）上做。

- **check.py**：BelowNormal、隱藏視窗，跑前確認沒有別的 check.py。**通過，64 項測試**，D1 資料表一致，組裝一次，排除 1 項（pool.local，和平常一樣）。
  - 這次新加或改到的測試都有跑到而且通過：`pool-same-name.local`、`usage-client`、`usage-summary.local`、`bis-quick-ui`（39.5 秒）、`touch_targets`（把手不蓋內容、揪團第一次加入）。
  - 合 pool-join 之前那一輪我自己停掉了，沒有用那輪的結果。
- **本機 workerd**：`wrangler dev --local`，本機 D1 照 `schema.sql` 建，port 8799。17 項通過：
  - 無頭 Chrome 和 Playwright 的統計回 `ignored`；D1 只有一般 Chrome 那一筆。
  - 揪團群組名冊、玩家的揪團群組、疑似重複帳號都正常，不含 id、邀請碼或 webhook。
  - 非管理員 403、沒登入 401。
  - 揪團邀請：同名（大小寫、空白不同也算）回 409 `same-name`，回答前不建帳號；帶 `sameName:true` 才建。
- **故意放錯**：
  - 統計那支 5/5 都抓到（前端不看 webdriver、不看無頭 Chrome、連一般瀏覽器也不送、Worker 不擋、Worker 連一般 Chrome 也擋）。
  - post_release 新的第 8 項做過對照：同一份組裝每頁偷塞一行送統計 → FAIL；乾淨的 → PASS。
  - 其他分支的故意放錯見各自的說明（bis-quick 14 個抓到 13 個，抓不到的那個是現有資料不會出現的情況；shelf-tab M1～M4 全抓到）。
- **組裝對 main 6d19a81**（照正式流程，`build_site.py <main 的資料夾> --release`）：新增 4（bis-near-card.js、bis-quick.html、bis-quick.js、rn-synccode.js）、修改 64、刪除 0。修改多是因為每頁導覽選單都多了「換裝建議」。
  - 我第一次乾跑是先清空資料夾再複製，結果多出 README.md、rn-bis-demo.mp4 兩個刪除。這兩個檔只在 main 上，正式流程不會刪，那次是乾跑的做法錯了。
- **post_release**（本機 release 組裝站）：**8/8**。55 頁沒有失敗請求、例外或主控台錯誤；整趟沒有送出使用統計。
- **截圖**在共用筆記 `launch9-preview/`：
  - `quick/`（39 張）：換裝建議 1366／375 × 深淺色，圖示照正式站從 xivapi 載入。
    - 包含空白、辨識失敗、待確認、結果（零式 cruiser 騎士、絕亞）、和目標一樣、已經是最好、已經比目標高、沒有內建 BiS，以及交接到配裝比較（compare-from-quick-*）。
    - 和 00d6a20 單獨組出來的網站、同一個測試拍的比對：29 張逐位元組相同；1366 的差異都在 40 以下（反鋸齒）。
    - 375 的 compare-from-quick 不同，是因為合了 shelf-tab，把手改成整條貼底，這是預期的。
  - `icons-offline/`：圖示載不到時（離線，全部擋掉）。每格顯示格子的第一個字，沒有空框。
    - 用線上圖示跑時，375 淺色那張「圖示載不到」會從快取讀到圖示，所以那張改用離線版。測試本身只檢查沒有空框，所以兩種都會過。
  - `admin/`：後台假資料。揪團群組名冊、玩家的固定團／揪團群組和跳轉、疑似重複帳號，1366 和 375 各一張。不橫向捲動；非管理員看到「沒有權限」，API 回 403。
  - `handle/`：手機把手，配裝比較 375 × 深淺色 × 空的／兩邊都有配裝 × 最上／中間／最底。都是 375×52 貼底；捲到底時「回舊版配裝健檢」在把手上面。

## 看到但不擋上線

- 換裝建議的真手機觸控、拍照上傳、iOS Safari 貼上都沒試，只在無頭 Chrome 模擬 375。
- 揪團同步碼提醒：真的 Google 登入畫面、真手機都沒走過（ui-ux 標的），要上線後用 Google 登回、再從揪團邀請加入一次。
- `bis-quick-ui` 開線上圖示時，「圖示載不到」那張可能讀到快取的圖示。不影響功能，只影響截圖，請 bis-ocr 之後改成每次用新的設定檔。
- App 內建瀏覽器和一般裝置看起來就是一般瀏覽器，擋不掉。在那裡開正式站還是要加 `?qa=1`。

## 上線紀錄：第 1 步，網站（站主 2026-12-22 本人在規劃 session 打「核准」）

- 上線前只讀確認：main 6d19a81、build-src 036f89e、Worker ea997be1，都和計畫一樣。
- `build_site.py <main 的資料夾> --release`，來源 b818448。乾跑新增 4、修改 64、刪除 0，和預覽時相同。
- 推送：build-src 036f89e→**b818448**，main 6d19a81→**928a1f4**（`Source: build-src@b8184483d74d4a5af17c9b90faf660d24a23c65d`）。
- 約 50 秒後 build-info.json 換成 b818448。
- post_release（正式站，每個網址都加 `?qa=1`）：**8/8**，55 頁沒有失敗請求、例外或主控台錯誤，整趟沒有送出使用統計。紀錄在 `docs/releases/2026-12-22-b818448.json`。
- 回退：main 推回 6d19a81。Worker 還是舊版 ea997be1，不用動。
- **第 2 步 Worker 還沒做**，要站主另外核准。在那之前：
  - 後台的「揪團群組」和「疑似重複帳號」會顯示讀取失敗，只有管理員看得到。
  - 揪團邀請不會問同名，照舊建帳號；存同步碼的提醒照常出現。

## 上線紀錄：第 2 步，Worker（站主 2026-12-22 本人打「核准 Worker」）

- 部署前確認：正式站是 ea997be1。
- 探測：送格式錯誤的統計事件，瀏覽器型號設成無頭 Chrome。這個探測不會寫入任何資料。
  - 部署前回 400。
- 06:17 UTC 部署，來源 632b142（`api/` 和 b818448 相同），新版本 **54aa2646-d277-4bcd-ac23-8e1afc58e0b6**。
  - wrangler.toml 和密鑰都沒改，D1 沒動。排程 `0 19 * * *` 照舊。
- 部署後：
  - 同一個探測回 200 `{"ok":true,"ignored":true}`。
  - 不登入時 duplicates、directory、eligibility、pool 都回 401。
  - google/config 仍然是 `{"enabled":true}`。
  - `wrangler tail` 35 秒：3 筆請求，0 個例外。
- 紀錄在 `docs/releases/2026-12-22-b818448-worker.json`。
- 回退：`wrangler rollback ea997be1-272d-4e4e-bbad-101520b9df0a`；要連網站一起退時，先退 Worker 再退 main 到 6d19a81。
- 還沒做：站主登入後台看揪團群組和疑似重複帳號；用 Google 登回、從揪團邀請加入一次；真手機。
