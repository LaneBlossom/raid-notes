# 發布計畫：2026-12-19 整合批

> **已於 2026-12-18 上線**（站主核准）。結果見文末「發布紀錄」。
> 程式的最後一個 commit 是 **eb3862b**，之後的 commit 只改這份計畫。push 時以分支最新的 commit 為準，組裝結果和 eb3862b 相同。
> 這批**有 D1 遷移 017，也要部署 Worker**。順序：D1 017 → Worker → 網站。

## 範圍

| 合入 | 內容 | 碰到 |
|---|---|---|
| `work/shared-ui-css-20261218`（de7e173、676c926） | **共用樣式**：sched、me、bis 三頁內嵌的同一段 49 KB 樣式，和 pool 的 43 KB 樣式，組裝時抽成 `rn-sched.css?v=<內容 hash>`、`rn-pool.css?v=<內容 hash>`（新的 `sched_css.py`，做法同 `timeline_css.py`）。內容對不上時組裝失敗；`tools/check.py` 撤掉這段的暫時放寬，改成檢查共用檔和版本號。`bis-check.html` 沒動。<br>**本機 API 規則**：所有前端打 API 的地方都改用同一段判斷。localStorage 有 `raid-notes-api` 就照它連；本機網址沒設就不連任何後端，畫面顯示「本機預覽未連後端」；其他網址連正式 API。新增 `api/tests/api-root.test.mjs`。 | 只有前端 |
| `work/backup-restore-20261218`（685bde9、054a714） | **從備份檔還原**：新增 `rn-backup.js`、`rn-backup.css`，組裝時產生 `rn-backup-pages.js`。全站有「從備份檔還原」入口，筆記頁有「⋯ 備份與還原」；預設整份取代，可以換回還原前的筆記。舊的「分享與備份」那組拿掉。<br>**054a714**：從帳號拉下筆記時，直接用全隊視角；編輯器的復原鈕改名「↶ 上一步」。 | 只有前端 |
| `work/share-s1`（82aa3c1、fb48dc3、b7e61cc、bbe33ae、8574e0e） | **多份筆記第 1～4 批**：<br>1. 刪除只剩一個入口，只刪那份筆記確切的鍵。<br>2. 筆記頁在執行時才決定存在哪組鍵（`notebook.py`）。<br>3. 同一個副本可以有多份筆記：工具列「筆記：名稱 ▾」可以切換、新增、複製、改名、刪除。額外的筆記存成 `nb<id>-`，網址是 `?n=<id>`。新檔 `rn-notebook.js`。<br>4. 多份筆記會同步到帳號，帶名稱和所屬副本。上限：有內容的 100 份、每天新增 20 份、總列數 300；碰到上限時筆記留在本機，並說明原因。<br>**分享 S1**：打開有 native 格式的分享連結時，直接在該副本的筆記頁打開，內容先放暫存 `rnshare-`，可以直接改。「另存成我的筆記」會存成一份新的筆記。舊格式分享照舊用唯讀頁。 | **D1 遷移 017**、Worker、`rn_ui.py`（`rn-note-share.js?v=10`、`rn-backup.css?v=2`）、`rn-note-share.js`、`notes_sync.js`、`mynotes.py` |
| `work/arch-cleanup-20261219`（cbef31e、4182689、cffaa31、2da7c47、e3bd44c） | **圖片網址加內容雜湊**：絕亞（`img/tea/fig`、`img/tea/icons`）和 M8S（`img/m8s/fig`）的圖片網址加 `?v=<sha256 前 8 碼>`（`img_version.py`，組裝的最後一步）。`check.py` 會檢查每個網址都帶版本號，而且和內容相符。<br>**清殘留**：刪掉 23 個時間軸來源頁的 `fxSpawn()`、`themes.json`、`_d.js`；necronx-guide 少了 34 列舊減傷；`build_blank.py` 的暫存檔改放系統暫存資料夾。<br>**停用檔清單**：`tools/build_site.py` 的 `RETIRED` 列出停用的檔案，發布時從 main 刪掉。刪之前會確認沒有任何檔案還在引用，有的話停下來，一個都不刪。目前清單是 `rn-direct-guide.js`、`rn-direct-guide.css`。<br>**`tools/post_release.mjs`**：上線後檢查腳本，期望值從這次的組裝結果算出來。 | 只有前端和組裝工具；`api/` 沒動 |
| `work/topbar-css-20261219`（188895b、75a5a6c、b4b9de8，ui-ux） | **全站頂欄共用 `rn-topbar.css`**：logo、外觀、選單列、圖示與使用者按鈕、我的筆記選單項的樣式，組裝時從產生它的程式取出，接成一份 `rn-topbar.css?v=<內容 hash>`（新的 `topbar_css.py`），51 頁都連它。HTML 合計少約 1.9 MB（gzip 少約 425 KB）。頁面裡的那段對不上就組裝失敗；`check.py` 檢查每頁都連到、版本對，而且沒有再內嵌頂欄樣式。<br>**手機選單**（≤860px）：我的筆記改用清單圖示（桌機頂欄同步）；每項邊框用桌機頂欄的同一色；關閉、漢堡、使用者、外觀按鈕都 ≥44px；說明文字和首頁快速入口一致。 | 只有前端和組裝工具 |
| `work/notes-jk-20261219`（6a3c9cf、8ba8a1c，notes） | 筆記頁還在問設定問題（「開始前先設定一下」「要從哪一版開始？」）、打法又是空的時候，先收起頁首的「打法：還沒填…」，答完就回來。只改 `mynotes.py` 的 CSS（`:has`），舊瀏覽器照舊顯示。<br>**8ba8a1c**：M8S、TEA 選「套用版主的版本」後，打法帶入版主的（M8S 是「MMW、蘇帕」），不再寫「還沒填」。使用者自己填的打法優先；空白版維持空的。`m8s-blank.html`、`tea-blank.html` 手改，`build_blank.py` 同步改（整批重產會動到 20 頁不相關的地方，所以沒重產）。 | 只有前端 |
| `work/theme-css-20261219`（d2936a4） | **佈景主題樣式抽成共用檔**：`theme_head.html` 的時間標籤樣式變成 `rn-theme.css`（45 頁），`theme_body.html` 的外觀按鈕樣式變成 `rn-theme-button.css`（44 頁），各自留在原本的位置，所以樣式的先後順序不變（新的 `theme_css.py`）。HTML 合計再少約 500 KB（gzip 少約 125 KB）。內容對不上就組裝失敗；`check.py` 檢查都連到、版本對、沒有再內嵌。 | 只有前端和組裝工具 |

### 合併與衝突

| 合併 | 結果 |
|---|---|
| shared-ui-css（ebf93e0）、backup-restore（1271001） | 沒有衝突。`notes_sync.js` 兩邊改的是不同段落，git 自動合併。 |
| share-s1（da5fedb） | 沒有文字衝突（`assemble.py`、`notes_sync.js`、`rn-note-share.js` 都自動合併）。<br>share-s1 是從 054a714 開的，backup-restore 那兩個 commit 本來就包含在裡面，不會重複套用。<br>**語意衝突**：新檔 `rn-notebook.js` 自己判斷後端位址，本機一律打 `127.0.0.1:8765`，違反本機 API 規則。1220d64 改用共用的判斷式；本機沒設後端時，打開分享連結會顯示「本機預覽未連後端，讀不到這份分享」。`api-root.test.mjs` 同時加了一條檢查：之後新加的前端檔只要寫死正式 API 網址，測試就失敗。 |
| arch-cleanup（2beea6e） | **`assemble.py` 有衝突**：兩邊都在組裝的最後加了一步。兩步都保留，先 `sched_css`（抽出 sched／pool 樣式），再 `img_version`（改圖片網址）。`img_version` 只改 HTML 裡的圖片網址，不碰樣式，兩步的順序不影響結果。<br>`tools/check.py` 自動合併：圖片版本號檢查和共用樣式檢查都在。<br>fxSpawn 刪除和樣式共用沒有衝突：組裝後時間軸頁仍然連 `rn-timeline.css?v=ed55fb22`，版本號和內容一致。 |
| topbar-css（f3139bb） | **`assemble.py` 有衝突**：兩邊都在組裝最後加步驟。順序定為 `sched_css` → `topbar_css`（兩個都是把內嵌樣式抽成共用檔）→ `img_version` → `asset_version`（這兩個只改網址，放最後才看得到最終頁面）。頂欄樣式裡只引用 `img/brand/`，`img_version` 不改它，順序不影響結果。`tools/check.py` 自動合併：頂欄檢查和圖片、程式檔版本號檢查都在。 |
| notes-jk（6843b68） | 沒有衝突。 |
| notes-jk 8ba8a1c（dcd85d5）、theme-css（9cde7eb） | 都沒有衝突。theme-css 從 515a6f6 開，`assemble.py` 的順序變成 `sched_css` → `topbar_css` → `theme_css` → `img_version` → `asset_version`。 |
| eb3862b（統籌決定） | `rn-theme.css`、`rn-theme-button.css` 也加進 `asset_version.ASSETS`。`theme_css.py` 本來就用內容 hash，但它的檢查只看有帶 `?v=` 的引用；加進來後，引用忘了帶 `?v=` 也會讓 `check.py` 失敗（已實測：拿掉 m8s 的 `?v=`，theme_css 的檢查 0 筆，asset_version 抓到）。組裝重算出來的 hash 相同，不會改動輸出。 |
| c1ad8a0（統籌決定） | `rn-usage.js`、`rn-feedback.js` 的 `?v=` 原本是手寫的數字（5、4），本機 API 規則改了內容卻沒升。新增 `asset_version.py`：組裝最後一步把所有頁面引用的 `?v=` 換成檔案內容的 sha256 前 8 碼，來源裡手寫的數字只是佔位。`check.py` 會檢查每一處引用都帶版本號、而且等於內容 hash，所以內容改了、版本號沒跟著變時會失敗。要納入別的檔，加進 `ASSETS` 即可。 |
| 515a6f6（統籌決定） | 再把 9 個檔改成內容 hash 版本號（加進 `ASSETS`）：`rn_ui.css`、`rn-note-share.js`、`rn-note-share.css`、`rn-backup.js`、`rn-backup.css`、`rn-backup-pages.js`（組裝時產生，原本固定 `v=1`）、`rn-notebook.js`、`rn-guides.css`、`rn-first-visit.js`。只改緊接在引號後面的網址，註解裡提到檔名不會被改。管理後台的 `rn-stats-admin.js`、`rn-stats-trend.css`、`rn-admin-theme.css` 照舊手寫。`rn-timeline.css`、`rn-sched.css`、`rn-pool.css`、`rn-topbar.css` 由各自的模組算 hash。 |
| 0761ee6 | 合併後 `note-delete.test.mjs` 失敗。這個測試的模擬頁面網址是 localhost，在本機 API 規則下沒設後端就不會連。改成在測試裡設 `raid-notes-api`，並多測一種情況：這台綁了帳號、本機沒設後端時，不刪除，並說明原因。程式沒改。 |

guide-mine（0c13283）已經在上線版裡，各分支都以它為基底；合併後，我的筆記依副本分組、首頁的示範連結都還在。

## 後端與 D1 的變更

- **D1 017**（`api/migrations/017_personal_note_meta.sql`）：`personal_notes` 加兩個可為空的欄位 `title`、`page`，另外新增計數表 `note_quota_daily`。只加欄位和新表，不改、不刪既有的資料。
  - `ALTER TABLE ... ADD COLUMN` **不能重跑**，第二次執行會報欄位已存在。套用前一定要先查過。
- **Worker**：`api/worker.js` 的個人筆記同步有三個改動：
  - `nb<id>-` 筆記可以帶名稱和所屬副本。
  - 上限從「每帳號 80 列」改成：有內容 100 份、每天新增 20 份、總列數 300。
  - 碰到上限時回應帶錯誤代碼 `notes_quota`、`notes_rate`。
- 新 Worker 讀寫 `title`、`page`，**一定要先套 017 再部署 Worker**；順序反過來，新 Worker 讀寫個人筆記時會出錯。

## 相容性（新舊版同時在跑）

- **D1 017 ＋ 舊 Worker**（套完 017、還沒部署 Worker，或 Worker 回退）：本機 wrangler 實測可用。舊 Worker 在 017 上讀清單、改筆記、讀舊分享都正常；它的 INSERT 有列出欄位名稱，所以新欄位不影響。
- **新 Worker ＋ 舊頁面**：
  - 舊頁面只同步頁面前綴的筆記，不帶名稱，照舊可用。
  - 上限改了：同一個帳號第一次把很多舊筆記推上雲端時，一天超過 20 份會被擋（回 429）。舊頁面只會顯示一般的同步失敗，筆記留在本機，隔天再同步就會補上；新頁面會說明原因。
- **新頁面 ＋ 舊 Worker**（Worker 回退）：
  - 舊 Worker 會忽略名稱和所屬副本，多份筆記照樣上得去，但雲端存不到名稱，回到每帳號 80 列的上限。
  - 新頁面碰到不認得的錯誤時，筆記會留在本機。
- **前端回退**：
  - `nb<id>-` 的筆記留在使用者的瀏覽器裡，舊頁面看不到，但也不會刪掉。
  - 雲端的 `nb` 列也留著，舊頁面不會碰。
  - 再上新版時就看得到了。
- **快取**：
  - 新檔：`rn-sched.css?v=0885716f`、`rn-pool.css?v=214b416c`、`rn-backup.js?v=1`、`rn-backup-pages.js?v=1`、`rn-notebook.js?v=1`。
  - 改版號：`rn-backup.css?v=2`、`rn-note-share.js?v=10`。
  - 圖片網址：絕亞和 M8S 的圖片都帶 `?v=<內容 hash>`，第一次上線時會重新下載一次。
  - 前端共用檔一律用內容 hash，內容一改網址就跟著變（515a6f6 的值）：
    - `rn-topbar.css?v=f192ec3e`、`rn-theme.css?v=15fca5e3`、`rn-theme-button.css?v=0539b689`（新檔，後兩個是 eb3862b 的值）
    - `rn-usage.js?v=56122ce2`、`rn-feedback.js?v=f062d876`（原本 `?v=5`、`?v=4`）
    - `rn_ui.css?v=cb003514`（原本 `timeline7`）、`rn-note-share.js?v=d10ea15a`（原本 10）、`rn-note-share.css?v=c4c62432`（原本 4）
    - `rn-backup.js?v=70128805`、`rn-backup.css?v=b66acbea`、`rn-backup-pages.js?v=4ebd48e1`、`rn-notebook.js?v=767d383e`
    - `rn-guides.css?v=584a7bfe`、`rn-first-visit.js?v=af4905b0`
  - `rn-backup-pages.js` 是組裝時產生的，版本號固定 `v=1`。之後新增或改名副本時，內容會變但版本號不會跟著變。
  - 不變：`rn-timeline.css?v=ed55fb22`、`rn_ui.css?v=timeline7`、`rn-note-share.css?v=4`。
- **本機開發（不影響正式站）**：本機要先設 `raid-notes-api` 才會連後端。設定方法見 `docs/release-and-checks.md`「本機連後端」；網頁來源要同時加進 `worker.js` 的 `ORIGINS` 和 `usage-summary.js` 的 `origins`。

## 發布前已驗（本機，2026-12-18，整合分支 0761ee6；c1ad8a0、515a6f6、eb3862b 再跑 check.py）

- **eb3862b（合入 notes-jk 8ba8a1c、theme-css 之後）**：
  - `check.py` 全過：D1 一致、23 項測試、組裝 51 頁（HTML 合計 13.9 MB）；頂欄和佈景主題都連共用檔、沒有重複內嵌；13 個檔共 453 處引用的版本號都等於內容 hash；225 處圖片網址帶版本號。
  - `rn-theme.css?v=15fca5e3`、`rn-theme-button.css?v=0539b689` 回 200，每頁兩個樣式表都有載入規則。
  - `m8s-blank.html` 選「套用版主的版本」：打法從收起變成「MMW、蘇帕」。
  - **四種佈景主題**（預設＝沒存過風格，會套用未來科技；future、pixel、crystal）× 首頁、m8s × 1366、375：截圖都沒跑版；頁面沒有被撐寬（首頁跑馬燈本來就在裁切框裡）；外觀按鈕位置和大小在各主題一致。首頁會依主題轉到 `index-b.html`、`index-c.html`，正常。
  - m8s 打開外觀選單、切到淺色，選單和頁面正常。

- **515a6f6（合入 topbar-css、notes-jk，加 9 個 hash 版本號之後）**：
  - `check.py` 全過：D1 一致、23 項測試、組裝 51 頁；頂欄全連 `rn-topbar.css` 且沒有重複內嵌；11 個程式／樣式檔共 364 處引用的版本號都等於內容 hash；225 處圖片網址帶版本號。
  - **頂欄比對**：首頁、m8s、sched、我的筆記（`note-share.html?mine=1`）、BiS，各在 1366 和 375 寬，把合入前（c1c226a）和合入後的組裝結果逐一比對頂欄每個元素的位置、大小和 19 項計算樣式。差異只有 ui-ux 說明裡有意改的：我的筆記圖示 book → sheet；手機寬使用者、外觀、漢堡按鈕變 44px 高（使用者 36×34 → 44×44、漢堡 40 → 44）。桌機和手機的截圖跟 ui-ux 的改後截圖一致。
  - **手機選單點一輪**（375 寬）：首頁 → 我的筆記 → 固定團 → 揪團 → BiS 都正確換頁，所在那一項有亮框；時間軸筆記展開、零式分類展開、點副本進到 m7s；Esc 關閉，焦點回到漢堡按鈕。每項邊框顏色依 ui-ux 的設計（我的筆記紫、固定團琥珀、揪團主色、BiS 中性）。
  - `rn-topbar.css?v=f192ec3e` 回 200。
  - m7s 新筆記頁在設定問題還沒答時，頁首沒有「打法：還沒填」（notes-jk）。

- **`python tools/check.py`**（低優先權）：全過。
  - D1 資料表一致：`schema.sql` 等於基礎表加 001–017。
  - 23 項 Node 測試全過，包括 `api-root`、`note-delete`、`notebook`、`personal-notes-multi`、`note-share-native`、`usage-client`。
  - 組裝 51 頁；共用樣式檢查通過；`rn-usage.js`、`rn-feedback.js` 的 92 處引用版本號都等於內容 hash（c1ad8a0）；圖片網址檢查 225 處都帶版本號，而且和內容一致；`img/` 引用的圖檔都在。
  - `pool.local.mjs` 照例排除（寫死 8787）。
- **本機 wrangler D1（`wrangler d1 execute --local`，資料放暫存資料夾，沒有碰正式 D1）**：
  1. 用 baseline 加 001–016 建出和正式站同樣狀態的 D1：`personal_notes` 沒有 `title`／`page`，`note_shares` 有 `native`。
  2. **12-18 版 Worker** 跑在這份 D1 上，寫入舊資料：註冊帳號、存 `m8s-` 筆記、舊格式分享、帶 native 的分享，4/4。
  3. 舊 Worker 還在跑的時候套 017：成功，`personal_notes` 多了 `title`、`page`，`note_quota_daily` 建好了。
  4. **舊 Worker 在 017 上**（模擬 Worker 回退）：讀清單、改筆記、讀舊分享，3/3。
  5. **新 Worker 在 017 上**，13/13：
     - 舊列的 `title`／`page` 是 NULL，舊筆記讀得到。
     - 新增 `nb` 筆記時帶名稱和副本；沒帶副本回 400。
     - 改名後 rev 變 2、副本不變；用舊版本寫入回 409。
     - 刪除後留刪除紀錄。
     - 當天第 21 份回 429 `notes_rate`，訊息是「今天新增的雲端筆記已達 20 份，其餘先存在這台裝置，明天會自動補上同步。」達上限後，改既有的、刪除都照常。
     - 016 時存的舊格式分享、native 分享都照常讀得到；另一個帳號收藏成功。
- **瀏覽器回歸**（app 內建瀏覽器，桌機寬度；網站和 Worker 都用低優先權）：
  - **沒設 `raid-notes-api`**：
    - sched、me、bis、pool、我的筆記、時間軸筆記入口都沒有任何 API 請求，也沒有失敗的請求。
    - sched、me、bis 連 `rn-sched.css?v=0885716f`，pool 連 `rn-pool.css?v=214b416c`。sched 和 pool 顯示「本機預覽未連後端」。
    - 本機打開分享連結，顯示「本機預覽未連後端，讀不到這份分享」。
  - **圖片**：
    - tea.html 引用 59 個圖片網址，m8s.html 7 個，全部帶 `?v=`，逐張下載都回 200，也都能解碼。
    - m8s 有 19 顆「看圖」。
    - 第一次測時 59 張同時下載，把本機的 `http.server` 塞爆，有 4 張連線被拒。逐張重測都正常，版本號也和檔案內容一致。這是測試伺服器的限制，不是頁面的問題。
  - **備份還原**：從首頁選 m8s 的備份檔還原，內容寫進 `m8s-`（多份筆記的第一份），畫面上也看得到。
  - **設成本機 Worker，用另一個帳號**：
    - **打開分享連結**：`m8s.html?share=<native 分享>` 打開時，內容帶進暫存 `rnshare-`，自己的 `m8s-` 沒有被動到。
    - **修改**：改隊伍職業，重開同一個連結，修改還在。
    - **另存**：按「另存成我的筆記」後跳到 `?n=<id>`，提示「已另存成『S0 分享』，原本的筆記沒有變動」，接著自動同步。雲端多出 `nb…-`，名稱是「S0 分享」、副本是 `m8s-`，內容是改過的版本。
    - **筆記選單**：
      - 「複製這份」：建出「M8S 筆記 2」並同步。
      - 「改名…」：改成「QA 改名後」，按 Enter 儲存。
      - 「刪除這份…」：確認後回到第一份。
      - 雲端那一列依序是 rev 1 → 2 → 3，最後是刪除紀錄，名稱也有跟著改。
    - **換裝置**：清掉本機資料、保留帳號後重開 m8s，從帳號拉回「S0 分享」（含名稱），已刪除的那份沒有回來。
    - **舊格式分享**：在筆記頁打開時，顯示「這份分享是舊格式」，附唯讀版連結；`note-share.html?...&view=1` 照常顯示。
    - **我的筆記**：管理頁顯示 1 份筆記、「待轉換的收藏（1）」。
    - pool、sched、me 的請求全部打到本機 Worker，沒有送到正式站。
- **`node tools/post_release.mjs <組裝輸出> http://127.0.0.1:8963/`**：7/7。這次是對本機網站跑，確認這支腳本對合併後的組裝能用，期望值都從這次的組裝算出來。

## 上線順序：D1 017 → Worker → 網站

### 0. 發布前
1. 站主核准後，把 `work/integration-20261219` push 到 build-src（CI 會再跑一次 check）。
2. 記下回退點：
   ```
   cd api
   npx wrangler deployments list     # 目前 active 應該是 14082aa5-d1a3-4a97-9580-0d795e6b60c7（12-18 發布）
   ```
   前端回退點是 main `d782828`（12-18 發布）。

### 1. D1 遷移 017（要站主核准）
先確認還沒套過：
```
npx wrangler d1 execute raid-notes --remote --command "SELECT name FROM pragma_table_info('personal_notes') WHERE name IN ('title','page') UNION ALL SELECT name FROM sqlite_master WHERE name='note_quota_daily'"
```
沒有結果才執行（**不能重跑**，第二次會報欄位已存在）：
```
npx wrangler d1 execute raid-notes --remote --file migrations/017_personal_note_meta.sql
```
再跑一次上面的查詢，應該回 3 列：`title`、`page`、`note_quota_daily`。這一步不影響目前上線的 Worker 和頁面（本機實測過）。

如果只套了一半（例如 `title` 有了、`page` 沒有），**不要重跑整個檔案**，只補缺的那幾句。

### 2. 部署 Worker（要站主核准）
```
npx wrangler deploy
```
- 先用 `--dry-run` 確認綁定只有 `DB`（raid-notes）和 `DISCORD_CLIENT_ID`，並且 `keep_vars = true`。
- 部署後到後台確認變數還在。

### 3. 用測試帳號實測正式 Worker（前端還是舊版）
- [ ] 舊版頁面同步一份個人筆記：照常成功。
- [ ] 用 API 送一份 `nb<id>-` 筆記，帶 `page` 和 `title`：成功；讀回時名稱和副本都對。改名後 rev +1；用舊 base 寫入回 409。最後送 `payload:null` 刪掉。
- [ ] `nb` 筆記不帶 `page`：回 400。
- [ ] 讀一份 12-18 以前的分享（舊格式和 native 各一份）：都照常。
- [ ] `wrangler tail` 沒有例外或 5xx。
- 每天 20 份的上限在正式站不另外測（會留下 20 列測試資料），本機已經驗過。

任何一項失敗就跳到「回退」。

### 4. 發布前端（要站主核准）
```
python tools/build_site.py ../raid-notes --release
```
執行時會印出「已刪除停用的舊檔：rn-direct-guide.js、rn-direct-guide.css」。如果印出「停用的檔案還有人引用，沒有刪」，就停下來查。

在 main 的資料夾執行 `git status`，應該看到：
- 新增：`rn-topbar.css`、`rn-theme.css`、`rn-theme-button.css`、`rn-sched.css`、`rn-pool.css`、`rn-backup.js`、`rn-backup.css`、`rn-backup-pages.js`、`rn-notebook.js`。
- **刪除（main 上的停用檔）**：`rn-direct-guide.js`、`rn-direct-guide.css`。組裝工具會自動刪掉，並寫進 `build-info.json` 的 `retired`。
  - `themes.json`、`_d.js` 只在 build-src，組裝從來沒有輸出過；main 上不應該有。如果 `git ls-files themes.json _d.js` 有結果，也一起刪掉（沒有任何頁面讀它們）。
- 修改：46 頁 HTML、`rn-feedback.js`、`rn-note-share.js`、`rn-usage.js`、`build-info.json`。頁面裡共用檔的 `?v=` 都變成內容 hash（見「快取」）。HTML 合計比 12-18 版少約 1.9 MB（頂欄樣式抽到 `rn-topbar.css`）。
- README 不用改。

commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 5. 上線後驗收（正式站，用測試帳號；網址加 `?qa=1` 避免計入統計）
- [ ] **先跑腳本**：`node tools/post_release.mjs ../raid-notes`（組裝輸出就是 main 資料夾）。這支腳本會檢查：
  - `build-info.json` 的 commit 等於這次的來源，而且不是 dirty。
  - 51 頁沒有失敗請求、例外或主控台錯誤。
  - 時間軸頁載入 `rn-timeline.css`，版本號和規則數都對。
  - m8s 的 7 張看圖都載入。
  - 沒有頁面請求已停用的檔案。
  - necronx 轉址正常。

  結束碼不是 0 就停下來查。
- [ ] 這支腳本**不會檢查**共用樣式、備份還原和多份筆記，以下手動看：
  - [ ] sched、me、bis 載入 `rn-sched.css?v=0885716f`，pool 載入 `rn-pool.css?v=214b416c`，都回 200。四頁桌機、手機版面和上線前一樣（淺色、深色各看一次）。
  - [ ] 頁面載入 `rn-usage.js?v=56122ce2`、`rn-feedback.js?v=f062d876`，都回 200。
  - [ ] 每頁載入 `rn-topbar.css?v=f192ec3e` 回 200；首頁、m8s、sched、我的筆記、BiS 的頂欄在桌機和手機都正常（logo、選單列、外觀、使用者按鈕；手機選單打得開、點得到、Esc 能關）。
  - [ ] 每頁載入 `rn-theme.css?v=15fca5e3`、`rn-theme-button.css?v=0539b689` 回 200；首頁和 m8s 在四種風格（未來科技、像素、冰藍羽翼，加上沒設過風格的新訪客）都正常，外觀選單打得開、切得了明暗。
  - [ ] m8s 新筆記選「套用版主的版本」，打法顯示「MMW、蘇帕」。
  - [ ] 頁面的 `rn_ui.css`、`rn-note-share.*`、`rn-backup*`、`rn-notebook.js` 都帶 8 碼 hash，回 200。
  - [ ] 絕亞、M8S 的圖片網址都帶 `?v=`，回 200；直接開 `rn-direct-guide.js` 回 404。
  - [ ] sched、me、pool 的 API 請求打到 `raid-notes-api.laneblossom-dev.workers.dev`，沒有出現「本機預覽未連後端」。
  - [ ] m8s 筆記選單：新增一份 → 改名 → 在另一個瀏覽器登入同一個帳號，看得到新名稱 → 刪除後，另一個瀏覽器同步後也消失。
  - [ ] 分享 S1：分享一份 m8s 筆記，用另一個帳號打開連結，在筆記頁直接看到內容；改一格後重開連結，修改還在；「另存成我的筆記」後原本的筆記不變，新的那份同步上去。
  - [ ] 12-18 以前的分享連結照常打開；舊格式的顯示唯讀頁。
  - [ ] 從備份檔還原：首頁入口和筆記頁「⋯ 備份與還原」各走一次，「換回還原前的筆記」正常。
  - [ ] 意見回饋送出一則測試回報，後台看得到（測完處理掉）。
  - [ ] 測完把測試帳號的 `nb` 筆記刪掉，分享撤下。

## 回退

| 狀況 | 做法 | 影響 |
|---|---|---|
| 前端有錯 | main 上 `git revert <發布提交>` 後 push（回到 d782828 的內容）。revert 會把 `rn-direct-guide.*` 放回來，無害 | 新 Worker 照收舊頁面。使用者瀏覽器裡的 `nb` 筆記和雲端的 `nb` 列都留著，舊頁面看不到也不會刪；再上新版時就看得到。 |
| Worker 有錯 | `npx wrangler rollback 14082aa5-d1a3-4a97-9580-0d795e6b60c7` | 舊 Worker 在 017 上可以正常運作（本機實測過）。新頁面的多份筆記照樣同步，但雲端存不到名稱，回到每帳號 80 列的上限。 |
| 兩邊都要退 | 先退前端，再退 Worker | D1 017 **不用退**：只多兩個可為空的欄位和一張計數表，舊 Worker 不讀它們 |
| D1 017 套用失敗 | 不部署 Worker，停在這一步 | 舊 Worker 和舊頁面不受影響 |

不要對正式 D1 刪除 `title`、`page` 欄位或 `note_quota_daily`：已經有使用者存了名稱，刪掉會遺失，而且舊程式也不需要刪。

## 沒驗的

- 正式 D1、正式 Worker、正式站（這批還沒發布）。
- **手機寬度、深色主題、鍵盤操作**：這次回歸只在桌機寬度看。share-s1 在手機 375 寬實際點過一輪（見 notes 的交接）；共用樣式的手機計算後樣式在 shared-ui-css 分支比對過。
- **分享相關**：
  - 修改分享內容是用頁面自己的存檔函式改隊伍職業，沒有在編輯器裡逐格點。
  - 「結束編輯時提醒另存」沒點；含圖片的分享另存也沒測。
- **多份筆記**：
  - 「＋ 新增一份」沒有直接點，測的是「複製這份」，兩者走同一條建立和同步的路徑。
  - 每天 20 份、總數 100 份的上限，只用 API 和單元測試驗過，沒在畫面上碰到過。
- 筆記頁選單的「下載備份檔」實際下載；含圖片的備份檔。
- 意見回饋實際送出；Google 登入（本機沒有設定）。
- `pool.local.mjs`（寫死 8787，這次只有個人筆記和分享的後端變更，沒跑）。
- 真機和 Safari。
- 佈景主題只抽看首頁和 m8s，淺色只看了 m8s 的未來科技；TEA 的「套用版主的版本」沒在瀏覽器點。
- 頂欄比對只在深色主題、Chromium 做；淺色主題和其他 46 頁靠 ui-ux 分支的 51 頁計算樣式比對。

## 發布紀錄（2026-12-18 晚）

- **build-src**：32a4ace → 1776176（整合分支 fast-forward）。
- **乾跑**（發布前）：在暫存資料夾開 main d782828，用 `--release` 組 1776176：新增 9、刪除 2（`rn-direct-guide.js`、`.css`）、修改 55（51 頁 HTML 加 `rn-feedback.js`、`rn-note-share.js`、`rn-usage.js`、`build-info.json`）。計畫寫 46 頁，實際 51 頁，因為頂欄共用檔 51 頁都連。HTML 合計 16,600,547 → 13,900,954 bytes。`check.py` 全過；`post_release.mjs` 對本機架起的乾跑結果 7/7。
- **D1 017**：套用前查詢沒有結果，套用 3 句成功，套用後查回 `title`、`page`、`note_quota_daily` 3 列。
- **Worker `raid-notes-api`**：回退點 `14082aa5-d1a3-4a97-9580-0d795e6b60c7`（12-18 發布）→ 新版 `492c0663-a28f-4756-9736-8212c24135bf`。dry-run 綁定只有 `DB`（raid-notes）和 `DISCORD_CLIENT_ID`，`keep_vars = true`。
- **Worker 實測（前端還是舊版時）**：新建測試帳號 `uGX4AZD6FYV`（ign「QA測試三」，同步碼沒有保存），12/12：
  - 舊頁面式 `m8s-` 同步成功，清單讀回 `title`／`page` 是 null。
  - `nb` 筆記帶名稱和副本：讀回正確；改名 rev 2、副本不變；舊 base 回 409；刪除後 rev 3、留刪除紀錄。不帶副本回 400。
  - 還開著的舊格式分享（2 份）回 200；已撤下的回 404。目前正式站沒有開著的 native 分享，沒有讀到。
  - 測完把 `m8s-` 也刪掉（留刪除紀錄）。
  - `wrangler tail` 從部署後到前端上線後共 22 筆，狀態只有 200／204／400／404／409，沒有例外或 5xx。
- **前端**：main d782828 → b618478（作者 Raid Notes，`Source: build-src@1776176`），檔案變化和乾跑相同。Pages 更新後 303 個檔案逐一和提交內容比對 SHA-256，全部相同（`rn-note-share.css` 第一次抓到 CDN 舊版，重抓三次都相同）。`rn-direct-guide.js`、`.css` 回 404。
- **上線後（無頭 Chrome、全新設定檔、全部 `?qa=1`）**：
  - `post_release.mjs` 7/7：build-info 是 1776176、不 dirty；51 頁沒有錯誤；32 個時間軸頁 `rn-timeline.css?v=ed55fb22`、362 條規則；m8s 7 張看圖；沒有頁面請求停用檔；necronx 轉址正常。
  - 首頁、m8s、sched、我的筆記、BiS、pool、me 在 1366 和 375 寬：`rn-topbar.css?v=f192ec3e`、`rn-theme.css?v=15fca5e3`、`rn-theme-button.css?v=0539b689`、`rn-sched.css?v=0885716f`、`rn-pool.css?v=214b416c` 都 200、都有規則，頁面沒有被撐寬。首頁、sched、pool、m8s-blank 截圖目視正常。
  - m8s 的 13 個帶 `?v=` 的程式和樣式都 200。
  - 沒帳號時 sched、pool 不打 API（和以前一樣），me 打到正式 Worker；都沒有「本機預覽未連後端」。
  - m8s-blank 點「套用版主的版本」後，頁首打法顯示「MMW、蘇帕」。
- **未驗證（正式站）**：要登入的流程都沒在畫面上走，包括多份筆記選單、兩個瀏覽器同步名稱、分享 S1 開啟／修改／另存、從備份檔還原、意見回饋送出；佈景主題只看了預設風格；淺色主題、真機和 Safari。後端部分已用 API 驗過。
