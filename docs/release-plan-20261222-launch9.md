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

VERIFY_PLACEHOLDER

## 看到但不擋上線

- 換裝建議的真手機觸控、拍照上傳、iOS Safari 貼上都沒試，只在無頭 Chrome 模擬 375。
- App 內建瀏覽器和一般裝置看起來就是一般瀏覽器，擋不掉。在那裡開正式站還是要加 `?qa=1`。
