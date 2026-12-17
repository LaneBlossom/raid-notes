# 發布計畫：2026-12-17 整合批

> **上線需要使用者另外同意。** 這份是計畫；Worker 部署、push main 都還沒做。

## 範圍

| 批 | 分支 | 前端 | Worker | D1 |
|---|---|---|---|---|
| 交接 patch（筆記續寫、我的筆記） | 7af4c19 | 有 | 收藏分享可刪除：`DELETE /api/saved-note-shares/<id>` | 無 |
| 筆記 W3/W4（刪除流程、分享圖片壓縮） | work/notes-w3w4-20261217 | `rn-note-share.js/.css` | 圖片上限：每張 230 KB、每份 1.8 MB（413 訊息） | 無 |
| UI/UX 三批＋logo | claude/ui-ux-polish-30b541 | 首頁、時間軸筆記入口、我的筆記、導覽、隱私頁標題 | 無 | 無 |
| 架構：檢查、CI、build-info、schema、logo、統計降頻 | work/release-ci | `rn-usage.js`、`rn-config.json`（新）、6 頁 logo／網站圖示 | 統計開關 `RN_USAGE_EVENTS`、接受頁面帶來的時段、`keep_vars = true` | 無（只有 `schema.sql` 檔案整理） |
| BiS OCR | work/bis-ocr-20261217 | 等 BiS 給 SHA 後合入 | 無 | 無 |

整合分支：`work/integration-20261217`（基底 7af4c19）。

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
1. 合入 BiS 那批後，在整合分支跑 `python tools/check.py`，要全過。
2. 開一次性的本機 Worker 跑 `api/tests/pool.local.mjs`（`npx wrangler dev --local --port 8787 --persist-to <暫存>`），跑完關掉、刪掉暫存資料夾。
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
- `git status` 看新增和刪除的檔。應該新增 `rn-config.json`、`build-info.json`，沒有意外刪檔。
- commit 訊息最後一行加 `Source: build-src@<SHA>`，push。

### 5. 上線後驗證（正式站，用測試帳號）
- [ ] `build-info.json` 的 commit 等於整合分支 SHA，`dirty: false`
- [ ] 每頁的 `rn-usage.js?v=5`、`rn-note-share.js?v=8`、`rn-note-share.css?v=4` 都有載入（Network）
- [ ] 前景放 6 分鐘：`usage-summary/event` 只送 2 次左右（開頁一次＋5 分鐘一次），沒有 OPTIONS 預檢請求
- [ ] 切換視窗不會送出；關分頁時送出一筆 beacon
- [ ] 首頁、時間軸筆記入口、我的筆記、固定團、揪團、BiS，手機和桌機各看一次
- [ ] 6 頁有 logo 和網站圖示：`admin-stats`、`feedback`、`guides`、`note-share`、`usage-privacy`、`google-privacy`
- [ ] 分享含 3 張大圖的筆記：前端會先壓縮，分享成功
- [ ] 隔天看 Cloudflare 後台：Workers 請求數、D1 寫入列數比前一天明顯下降（預估見 `docs/usage-budget.md`）

## 回退

| 狀況 | 做法 | 影響 |
|---|---|---|
| 統計用量異常 | `rn-config.json` 改 `"enabled": false` 後發布，或在 Worker 後台設 `RN_USAGE_EVENTS=off` | 不用回退程式 |
| Worker 有錯 | `npx wrangler rollback <步驟 1 的 version id>` | 前端新版照常可用；只有收藏刪除和圖片上限會回到舊行為（刪除收藏會失敗） |
| 前端有錯 | main 上 `git revert <發布提交>` 後 push | Worker 新版照收舊頁面 |
| 兩邊都要退 | 先退前端，再退 Worker | 沒有 D1 變動，資料不用處理 |
| 部署後後台變數不見 | 照步驟 1 的截圖補回 | `keep_vars` 是為了避免這種情況 |
