# 發布計畫：2026-12-17 整合批

> **已於 2026-12-17 上線**（使用者核准）。結果見文末「發布紀錄」。

## 範圍

| 批 | 分支 | 前端 | Worker | D1 |
|---|---|---|---|---|
| 交接 patch（筆記續寫、我的筆記） | 7af4c19 | 有 | 收藏分享可刪除：`DELETE /api/saved-note-shares/<id>` | 無 |
| 筆記 W3/W4（刪除流程、分享圖片壓縮） | work/notes-w3w4-20261217 | `rn-note-share.js/.css` | 圖片上限：每張 230 KB、每份 1.8 MB（413 訊息） | 無 |
| UI/UX 三批＋logo | claude/ui-ux-polish-30b541 | 首頁、時間軸筆記入口、我的筆記、導覽、隱私頁標題 | 無 | 無 |
| 架構：檢查、CI、build-info、schema、logo、統計降頻 | work/release-ci | `rn-usage.js`、`rn-config.json`（新）、6 頁 logo／網站圖示 | 統計開關 `RN_USAGE_EVENTS`、接受頁面帶來的時段、`keep_vars = true` | 無（只有 `schema.sql` 檔案整理） |
| BiS 第二階段 | work/bis-ocr-20261217（4f3f8e3） | `bis-check.html`：面板值顯示、距下一階、截圖只套用已核對的格子、食物依副本＋職業記住、`cyanRuns` 重複定義修正 | 無 | 無 |
| BiS 建議裝備 | work/bis-ocr-20261217（e655c7c） | `bis-check.html`：每個換裝建議都有圖示、品級和變化的顏色 | 無 | 無 |
| UI/UX 第四批 | work/ui-ux-4-20261217（915c6a5） | 淺色模式 logo 邊緣（全站注入）、回報頁 `feedback.html` 改用全站頂欄 | 無 | 無 |
| 效能：絕亞圖片外移 | work/perf-20261217（3789feb） | tea、tea-blank、tea-guide 的內嵌 base64 圖片搬到 `img/tea/`（128 檔、7.6 MB，原始位元組）；三頁 HTML 從 5.3～7.4 MB 降到 0.4～0.5 MB；`tools/check.py` 加內嵌圖片上限與圖檔存在檢查 | 無 | 無 |

整合分支：`work/integration-20261217`（基底 7af4c19）。BiS 第一階段（e94f640）已在正式站 055a161。

2026-12-17 追加合入 e655c7c、915c6a5、3789feb（合併提交 2c0a953、8cbee2a、74c72fe，無衝突）。合入後 `tools/check.py` 全過（D1 一致、17 項測試、組裝 51 頁、logo、內嵌圖片上限、圖檔存在），`api/tests/pool.local.mjs` 用一次性本機 wrangler 跑過也通過。這三項都只改前端，Worker 和 D1 的範圍不變。

## 已知行為（要先讓使用者知道）

- **BiS 食物選擇改成依副本＋職業各自記住**，儲存鍵從共用的 `meal` 改成 `meal:<副本>:<職業>`（`bis-check.html` 的 `mealPrefKey`）。新版不會讀舊的共用鍵，所以在正式站選過共用食物的人，升級後每個副本／職業都會先回到**原表食物**，要重新選一次。舊設定還留在瀏覽器裡，不會被刪掉；如果退回舊版，舊的共用設定會重新生效。
- 巡洋艦（cruiser）原本「不吃食物」的舊設定（`cruiserMeal=off`）仍然會被讀到，不受影響。

## bis-check.html 和正式站的比對（2026-12-17）

把差異拆成兩部分，三份都用相同的組裝流程組出來，比對時忽略換行字元：
1. **正式站 055a161 對照「e94f640 的 BiS 原始碼＋交接 patch 的共用程式」**：差 47 行，全部是共用注入：
   - 導覽 CSS（`.rn-timeline-tabs`）
   - 「我的筆記」續寫和裝置筆記清單的 JS
   - `rn_ui.css` 的 timeline5 → timeline6
   - 樣式區塊的順序

   BiS 頁面本身的程式一行都沒差，所以正式站的 BiS 就是 e94f640。
2. **整合版對照「同一份但 BiS 原始碼換回 e94f640」**：刪 57 行、加 145 行，**逐行等於** e94f640 → 4f3f8e3 的原始碼差異，沒有多出或少掉任何一行。
   - 移除的元素 id 和 localStorage 鍵：無。
   - 移除的 4 個函式（`expected`、`panelReady`、`projection`、`statRateNote`）新版都沒有任何地方再呼叫，已由 `statTier*`、`statPanelParts` 等取代。
   - `cyanRuns` 從 2 份變 1 份，保留的是有 `relaxed` 參數的那份。
   - 10 段內嵌 script 都能通過語法檢查。

結論：除了第二階段的功能和組裝注入，沒有其他差異，正式站已有的 BiS 功能沒有被蓋掉或退回。

**追加合入後重比（74c72fe）：**
- 整合版對照「同一份但 BiS 原始碼換回 e94f640」：341 行，**逐行等於** e94f640 → e655c7c 的原始碼差異。
- 正式站對照「e94f640 的 BiS 原始碼＋目前的共用程式」：244 行。其中 BiS 原始檔的 13 行只是 `bis-page-heading` 樣式區塊換了位置，內容相同。其餘都是共用注入（`rn_ui.py`、`assemble.py`、gnav）：頂欄、我的筆記清單、淺色 logo、時間軸筆記用語等。比上次的 47 行多，是因為 notes／UI/UX 的共用改動也注入到這頁。

## D1：不需要遷移

- `api/migrations/` 從 d042551 到現在沒有新增或修改，仍然是 001～015。
- 這批 Worker 用到的表（`saved_note_shares`、`saved_note_annotations`、`note_share_images`、`rn_usage_*`）都在 011～015。上一次發布（2754b91，「我的筆記」）已經在用，所以正式庫應該已經套到 015。
- **建議（唯讀，要使用者同意才查）：**
  ```
  npx wrangler d1 execute raid-notes --remote --command "SELECT name FROM sqlite_master WHERE name IN ('saved_note_annotations','rn_usage_flows','rn_feedback')"
  npx wrangler d1 execute raid-notes --remote --command "SELECT name FROM pragma_table_info('rn_feedback') WHERE name='origin'"
  ```
  三張表和 `origin` 欄都在，就代表 015 已套用。
- `api/schema.sql` 的改動只影響本機測試和全新建庫，**不要**對正式 D1 執行。

## 快取版本號（`?v=`）總表

以正式站 main 055a161 為準；比對時忽略換行字元。

| 檔案 | 內容有沒有變 | 正式站 | 這次 | 處理 |
|---|---|---|---|---|
| `rn-note-share.css` | 有 | v3 | **v4** | 交接 patch 已升，notes／UI/UX 沿用 v4（從沒發布過） |
| `rn-note-share.js` | 有 | v7 | **v8** | 同上 |
| `rn_ui.css` | 有 | timeline5（部分頁沒有版本號） | **timeline6** | 交接 patch 已升 |
| `rn-usage.js` | 有 | v4 | **v5** | 整合時升版（cdbc7fe） |
| `rn-config.json` | 新檔 | 無 | 不帶版本號 | 每次開頁都用 `no-cache` 重新驗證 |
| `rn-admin-theme.css`、`rn-direct-guide.css/.js`、`rn-feedback.js`、`rn-first-visit.js`、`rn-guides.css`、`rn-share-timeline.css`、`rn-stats-admin.js`、`rn-stats-trend.css` | 沒有（只有換行字元） | — | 不變 | 不升 |
| `bis-icon-match.js` | 沒有 | — | 不變 | — |

注意：這台電腦 `core.autocrlf=true`，組裝出來的檔是 CRLF。commit 到 main 時 git 會轉回 LF，不會造成整檔差異；但用 `diff` 直接比對檔案時要忽略 `\r`。

## 上線順序

### 0. 發布前（本機）
1. ~~在整合分支跑 `python tools/check.py`~~：6c82706 已全過（D1 一致、17 項測試、組裝 51 頁）。
2. ~~`api/tests/pool.local.mjs`~~：6c82706 已用一次性本機 wrangler（4.173.1，資料庫放暫存資料夾）跑過，通過；wrangler 已關閉。
3. `python tools/build_site.py <暫存資料夾>` 組一次，用瀏覽器看：
   - 首頁、時間軸筆記入口、我的筆記（刪除流程）
   - 分享一份含圖片的筆記
   - BiS 截圖
   - 隱私頁有沒有網站圖示
4. 整合分支 push 到 build-src（CI 會再跑一次；**要使用者同意**）。

### 1. 記下 Worker 回退點
```
cd api
npx wrangler deployments list     # 記下目前 active 的 version id
```
同時到 Cloudflare 後台 → Workers → raid-notes-api → 設定 → 變數，截圖目前所有變數。這是第一次加 `keep_vars`，要確認部署後變數都還在。

### 2. 部署 Worker（要使用者同意）
```
npx wrangler deploy
```
這次的 Worker 改動：
- 收藏分享刪除（`DELETE /api/saved-note-shares/<id>`）
- 分享圖片上限（413）
- 統計開關 `RN_USAGE_EVENTS`
- 統計時段可由頁面帶入
- `keep_vars = true`

全部向後相容，舊頁面不受影響。舊頁面送超過 230 KB 的圖會收到 413，訊息會請他重新整理。依 notes 的說明，舊版 JPEG 每張最多 225,000 bytes，不會被擋。

### 3. 用測試帳號實測正式 Worker（前端還是舊版）
- [ ] 後台變數都還在（和步驟 1 的截圖比對）
- [ ] 正式站任一頁，Network 裡 `usage-summary/event` 回 200
- [ ] 測試帳號：分享一份筆記（含 1 張小圖）成功；收藏後在「我的筆記」刪除收藏，`DELETE` 回 200，重新整理後消失
- [ ] 後台統計頁打得開，今天的趨勢有資料

任何一項失敗就跳到「回退」。

### 4. 發布前端（要使用者同意）
```
python tools/build_site.py ../raid-notes --release
```
- `../raid-notes` 是 main 的 clone，先 `git pull` 到 055a161 以後。
- 只能輸出到 main 的 clone。這次計畫階段只輸出到暫存資料夾。

接著在 main 的資料夾：
- `git status` 看新增和刪除的檔。應該新增 `rn-config.json`、`build-info.json`、`img/tea/`（128 檔），沒有意外刪檔。
- commit 訊息最後一行加 `Source: build-src@<SHA>`，push。

### 5. 上線後驗證（正式站，用測試帳號）
- [ ] `build-info.json` 的 commit 等於整合分支 SHA，`dirty: false`
- [ ] 每頁的 `rn-usage.js?v=5`、`rn-note-share.js?v=8`、`rn-note-share.css?v=4` 都有載入（Network）
- [ ] 前景放 6 分鐘：`usage-summary/event` 只送 2 次左右（開頁一次＋5 分鐘一次），沒有 OPTIONS 預檢請求
- [ ] 切換視窗不會送出；關分頁時送出一筆 beacon
- [ ] 首頁、時間軸筆記入口、我的筆記、固定團、揪團、BiS，手機和桌機各看一次
- [ ] 6 頁有 logo 和網站圖示：`admin-stats`、`feedback`、`guides`、`note-share`、`usage-privacy`、`google-privacy`
- [ ] 分享含 3 張大圖的筆記：前端會先壓縮，分享成功
- [ ] BiS（騎士、任一副本）：
  - 面板值和「距下一階」有顯示。
  - 截圖只套用已核對的格子。
  - 換副本或職業時，食物各自記住。
  - 第一次進來是原表食物（已知行為）。
- [ ] tea-guide 的圖片（攤開段落、點大圖）、tea 的「看圖」彈窗都有顯示；Network 裡 `img/tea/...` 回 200
- [ ] 回報頁（feedback）有全站頂欄；淺色模式 logo 邊緣正常
- [ ] BiS 建議裝備有圖示、品級和顏色
- [ ] 隔天看 Cloudflare 後台：Workers 請求數、D1 寫入列數比前一天明顯下降（預估見 `docs/usage-budget.md`）

## 回退

| 狀況 | 做法 | 影響 |
|---|---|---|
| 統計用量異常 | `rn-config.json` 改 `"enabled": false` 後發布，或在 Worker 後台設 `RN_USAGE_EVENTS=off` | 不用回退程式 |
| Worker 有錯 | `npx wrangler rollback <步驟 1 的 version id>` | 前端新版照常可用；只有收藏刪除和圖片上限會回到舊行為（刪除收藏會失敗） |
| 前端有錯 | main 上 `git revert <發布提交>` 後 push | Worker 新版照收舊頁面 |
| 兩邊都要退 | 先退前端，再退 Worker | 沒有 D1 變動，資料不用處理 |
| 部署後後台變數不見 | 照步驟 1 的截圖補回 | `keep_vars` 是為了避免這種情況 |

## 發布紀錄（2026-12-17）

- **Worker `raid-notes-api`**：回退點 `d8f20330-6d66-4320-8563-14f984958d7e`（2026-12-17 00:05 UTC）→ 新版 `97f8481b-261e-493f-83e1-2d784ea04cba`。部署前 dry-run 綁定只有 `DB`（raid-notes）和 `DISCORD_CLIENT_ID`；secret 只有 `RN_ANALYTICS_SETUP`；`keep_vars = true`。
- **Worker 實測（前端還是舊版時）**：16/16 通過。用新建的測試帳號 `uJL9SEWRS6X`（ign「QA測試」）：分享含 1 張圖的筆記、未登入可開、收藏、刪除收藏回 200 且清單消失、作者的分享還在、240 KB 圖回 413、統計 eligibility 200、格式錯的統計事件回 400（不寫入）、後台 access 200（非管理員）；測完撤下分享（再開回 404）。`wrangler tail` 抓到 11 筆，沒有例外或 5xx。測試帳號沒有刪除 API，留在 D1。
- **前端**：main `055a161` → `962cc35`（作者 Raid Notes，`Source: build-src@8895c2e`）。新增 131 檔（`img/tea/` 128、`build-info.json`、`rn-config.json`、`timeline-notes.html`）、修改 54 檔、沒有刪檔。Pages 更新後 289 個檔案逐一和提交內容比對 SHA-256，全部相同。
- **上線後（無頭 Chrome、全新設定檔、全部 `?qa=1`）**：51 頁沒有失敗請求或主控台錯誤；版本號 `rn_ui.css=timeline6`、`rn-usage.js=5`、`rn-note-share.css=4`、`rn-note-share.js=8`；統計事件 0 筆（qa）；tea-guide 128 張圖全部載入；tea「看圖」載入 `img/tea/fig/s01.jpg`。首頁、我的筆記、時間軸筆記、M8S 工具列、回報頁頂欄、BiS（建議裝備圖示、品級、顏色）、淺色 logo 截圖目視正常（桌機 1280、手機 390）。
- **未驗證**：5 分鐘心跳和關分頁 beacon（要不加 qa 才會送）、後台統計頁畫面（只有站長帳號能看）、BiS 面板值和距下一階（要填自己的裝備）、真機和 Safari、隔天的 Cloudflare 用量。
- `admin-stats`、`google-privacy`、`guides`、`necronx-reap`、`usage-privacy` 這 5 頁本來就沒有頂欄 logo 元素（055a161 也一樣），這次多了網站圖示；`tools/check.py` 的 logo 檢查只比對字串，看不出這件事。
- 整合分支還沒 push 到 build-src，`Source:` 指的 8895c2e 目前只在本機。
