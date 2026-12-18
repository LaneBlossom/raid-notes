# 發布計畫：2026-12-19 整合批（草稿）

> **草稿，還沒上線**。整合分支 `work/integration-20261219`，從 12-18 發布紀錄 32a4ace 開出，只在本機。要站主核准才發布。

## 範圍

| 合入 | 內容 | 碰到 |
|---|---|---|
| `work/shared-ui-css-20261218`（de7e173、676c926） | **共用樣式**：sched／me／bis 三頁內嵌的同一段 49 KB 樣式，和 pool 的 43 KB 樣式，組裝時抽成 `rn-sched.css?v=<內容 hash>`、`rn-pool.css?v=<內容 hash>`（新的 `sched_css.py`，做法同 `timeline_css.py`）。內容對不上就讓組裝失敗；`tools/check.py` 撤掉這段的暫時放寬，改成檢查共用檔和版本號。`bis-check.html` 沒動。<br>**本機 API 規則**：所有前端打 API 的地方（固定團、個人設定、BiS、揪團、頂端使用者選單、我的這週、筆記同步、筆記分享、意見回饋、使用統計）改用同一段判斷。localStorage 有 `raid-notes-api` 就照它；本機網址（localhost、127.x、*.localhost、[::1]、區網、file://）沒設就不連任何後端，畫面顯示「本機預覽未連後端」；其他網址連正式 API。新增 `api/tests/api-root.test.mjs`。me.html 原本在本機的 console 錯誤（Google 設定被 CORS 擋）跟著消失。 | 只有前端；`api/` 只有測試檔 |
| `work/backup-restore-20261218`（685bde9、054a714） | **從備份檔還原**：新的 `rn-backup.js`／`rn-backup.css`，組裝時產生副本代碼表 `rn-backup-pages.js`。全站入口在首頁「我的筆記」、右下「我的筆記」面板、我的筆記管理頁、時間軸筆記入口的「我的筆記」分頁。選檔後會依檔案裡的副本代碼放回對的副本，並打開那一頁。筆記頁工具列有「⋯ 備份與還原」（下載備份檔、從備份檔還原、換回還原前的筆記）。預設整份取代，取代前自動留一份，可以換回。舊的「編輯 → 分享與備份」那組拿掉，頁面上「分享碼」的字樣也一起改掉，舊備份檔照樣讀得到。<br>**054a714**：從帳號拉下筆記時，這台還沒設定過視角就直接用全隊視角，不再跳「開始前先設定一下」；編輯器的復原鈕改名「↶ 上一步」，和「換回還原前的筆記」分開。 | 只有前端（`rn_ui.py`、`mynotes.py`、`notes_sync.js`、`necron/necronx-redirect.html`） |

兩條合併都**沒有衝突**（ebf93e0、1271001）。兩邊共同改到的只有 `notes_sync.js`，改的是不同段落，git 自動合併，結果兩邊的改動都在：`apiRoot()` 判斷，以及從帳號拉下時補設 `setup`。`rn_ui.py` 只有 backup-restore 改；shared-ui-css 改的是 `userchip.py` 等檔，`rn_ui.py` 沒動。已在上線版的 guide-mine（0c13283）兩邊都以它為基底，合併後我的筆記分組、首頁示範連結都還在。

**沒有後端或 D1 的變更**：`api/worker.js`、`api/*.js`、`api/migrations/`、`schema.sql` 都沒改，`api/` 底下只多了或改了測試檔。這次不用跑 D1 遷移，也不用部署 Worker。

另外補了一處文件（`docs/release-and-checks.md`）：本機連自己的 wrangler 時，網頁來源要同時加進 `api/worker.js` 的 `ORIGINS` 和 `api/usage-summary.js` 的 `origins`，漏了後者使用統計會回 403。這是回歸時發現的，只影響本機測試設定，程式沒有改。

## 相容性（新舊版同時在跑）

- **Worker 不變**，新舊頁面打的 API、帶的欄位都跟 12-18 一樣。
- **正式站行為不變**：正式網址沒設 `raid-notes-api`，一律連正式 API，跟以前一樣。
- **本機行為改變（只影響開發）**：以前本機不設定時，揪團、筆記同步、我的這週會自動連 8787，分享、回饋、統計會自動連 8765。現在本機要先設 `raid-notes-api` 才會連。各 session 怎麼設見 `docs/release-and-checks.md`「本機連後端」一節。
- **快取**：
  - 新檔：`rn-sched.css?v=0885716f`、`rn-pool.css?v=214b416c`（版本號就是內容 hash）、`rn-backup.js?v=1`、`rn-backup.css?v=1`、`rn-backup-pages.js?v=1`。
  - `rn-usage.js?v=5`、`rn-feedback.js?v=4`、`rn-note-share.js?v=9` 的內容有改（API 判斷），但**版本號沒升**。在正式站，新舊兩版算出來的 API 位址一樣，所以讀到舊快取也不會出錯，等快取過期就換新。要不要升版號請站主決定，不升也不影響正式站。
  - `rn-backup-pages.js` 是組裝時產生的，版本號固定 `v=1`。以後新增或改名副本時，內容會變但版本號不會跟著變，舊快取可能暫時認不出新副本的備份檔。這次是第一次上，沒有舊快取。
  - `rn_ui.css?v=timeline7`、`rn-timeline.css?v=ed55fb22`、`rn-note-share.css?v=4` 不變。
- **使用者資料**：還原時會多寫 `<前綴>import-undo`（localStorage）和 `<圖片鍵>-undo`（IndexedDB）當「換回」用；從帳號拉下筆記時可能寫 `<前綴>setup=party`。都是新鍵或原本就有的鍵，舊版頁面不讀 `import-undo`，留著無害。

## 發布前已驗（本機，2026-12-18，整合分支）

- **`python tools/check.py`**（低優先權執行）：全過。D1 資料表一致、20 項 Node 測試全過（含 `api-root`、`usage-client`、`note-share-native`）、組裝 51 頁、每頁 logo／網站圖示、內嵌圖片放寬 0 頁、重複樣式檢查通過（時間軸頁連 `rn-timeline.css`，固定團系列連 `rn-sched.css`／`rn-pool.css`，版本號都和內容一致）、`img/` 引用都在。
  - `api/tests/pool.local.mjs` 照例排除（它寫死 8787，要開 wrangler 才能跑）。這次沒有後端變更，沒有另外跑。
  - repo 裡沒有 check.py 以外的單元測試。
- **組裝前後對照（和 32a4ace 的組裝比）**：新增 5 個檔（上面列的），沒有刪除；改了 46 頁 HTML 和 `rn-feedback.js`、`rn-note-share.js`、`rn-usage.js`。

  | 頁面 | 32a4ace（bytes，gzip） | 這批 |
  |---|---|---|
  | sched | 567,092（164,782） | 517,135（155,540） |
  | me | 835,375（225,242） | 785,418（216,271） |
  | bis | 567,019（164,754） | 517,062（155,513） |
  | pool | 400,816（115,554） | 358,063（107,274） |
  | rn-sched.css | — | 51,697（10,871） |
  | rn-pool.css | — | 44,404（9,421） |

  共用樣式的逐字還原比對、四頁桌機／手機的計算後樣式比對，在 shared-ui-css 分支上做過（見那邊的回報），這次合併沒有再改這段。
- **本機回歸**（網站 `http.server`、本機 Worker 副本 `wrangler dev --local`，都用低優先權；瀏覽器是 app 內建的瀏覽器，桌機寬度）：
  - **沒設 `raid-notes-api`**：sched、me、bis、pool、m8s、首頁、我的筆記管理頁、時間軸筆記入口都只向本機網站要檔案，唯一的外部請求是 Google 字型，沒有任何 API 請求，console 沒有錯誤。sched 顯示「本機預覽未連後端：目前用示範資料……」，pool 顯示「本機預覽未連後端，不會讀寫正式群組……」。四頁都連到 `rn-sched.css?v=0885716f`／`rn-pool.css?v=214b416c`。
  - **從備份檔還原（沒連後端）**：在 m8s 先放一則舊筆記，從首頁「從備份檔還原」選一份 m8s 的備份檔，看到「還原到『M8S 版主筆記』」的確認框（列出備份內容和目前內容），按「還原並取代目前筆記」後跳到 m8s，顯示「✓ 已從『m8s-backup.json』還原並存好」，備份裡的筆記出現在對的那一列，不是編輯模式。按「換回還原前的筆記」後回到舊筆記，`import-undo` 清掉。
  - **我的筆記**：m8s 工具列有「⋯ 備份與還原」；右下面板底部、管理頁標題旁、時間軸筆記入口的「我的筆記」分頁都有「從備份檔還原」。管理頁顯示「1 份筆記・依副本分組」和「接著上次」。編輯器的復原鈕叫「↶ 上一步」。
  - **設成本機 Worker**：在 me 存個人資料會註冊並拿到同步碼。首頁「筆記同步 → 把舊筆記加入帳號」後顯示「筆記已同步」，m8s 筆記 PUT 到本機 Worker。接著清掉這台 m8s 的所有本機資料（模擬新瀏覽器）再開 m8s：從帳號拉回筆記，`m8s-setup` 自動是 `party`，沒有出現「開始前先設定一下」。sched、bis、pool 的請求（state、pool、raid-status、personal-notes、usage-summary）全部打到本機 Worker，沒有送到正式站。
  - 測試時看到兩筆不是程式問題的錯誤：本機 Worker 副本一開始只在 `worker.js` 加了網頁來源，所以統計回 403，補上 `usage-summary.js` 之後就是 200（文件已補）；網站伺服器有一次拒絕連線（低優先權的 `http.server`），重整後正常。

## 上線順序：只有網站

### 0. 發布前
1. 站主核准後，把 `work/integration-20261219` push 到 build-src（CI 會再跑一次 check）。
2. 前端回退點：main `d782828`（12-18 發布）。
3. Worker 不部署，回退點不用記；目前 active 版本應該還是 `14082aa5-d1a3-4a97-9580-0d795e6b60c7`。

### 1. D1：不用動

### 2. Worker：不用部署

### 3. 發布前端（要站主核准）
```
python tools/build_site.py ../raid-notes --release
```
在 main 的資料夾執行 `git status`，應該看到：
- 新增：`rn-sched.css`、`rn-pool.css`、`rn-backup.js`、`rn-backup.css`、`rn-backup-pages.js`。
- 刪除：沒有。
- 修改：46 頁 HTML、`rn-feedback.js`、`rn-note-share.js`、`rn-usage.js`、`build-info.json`。
- README 不用改。

commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 4. 上線後驗收（正式站，用測試帳號；網址加 `?qa=1` 避免計入統計）
- [ ] `build-info.json` 的 commit 等於 build-src 的 SHA，而且 `dirty: false`。
- [ ] sched、me、bis 載入 `rn-sched.css?v=0885716f`，pool 載入 `rn-pool.css?v=214b416c`，都回 200；四頁桌機、手機版面和上線前一樣，淺色和深色各看一次。
- [ ] 正式站的 sched、me、pool：API 請求打到 `raid-notes-api.laneblossom-dev.workers.dev`，沒有出現「本機預覽未連後端」。
- [ ] 測試帳號在 me 存個人資料、在 pool 看群組，正常。
- [ ] 筆記同步：已登入的瀏覽器改一格筆記後同步成功；另一個沒設定過的瀏覽器登入同一帳號，打開那份筆記時不會跳「開始前先設定一下」。
- [ ] m8s 工具列「⋯ 備份與還原」：下載備份檔 → 改一格 → 從備份檔還原 → 內容回到備份 → 「換回還原前的筆記」回到改過的樣子。
- [ ] 首頁「我的筆記」的「從備份檔還原」：選另一個副本的備份檔，會跳到那個副本並顯示還原結果。
- [ ] 舊的分享碼備份檔（例如 12-18 necronx 說明頁下載的 `NECRONXB1:`）還原得進 `necronx-blank.html`。
- [ ] 筆記頁沒有「分享碼」字樣；編輯模式的復原鈕叫「↶ 上一步」。
- [ ] 意見回饋送出一則測試回報，後台看得到（測完處理掉）。
- [ ] 51 頁沒有失敗請求或主控台錯誤。

## 回退

| 狀況 | 做法 | 影響 |
|---|---|---|
| 前端有錯 | main 上 `git revert <發布提交>` 後 push（回到 d782828 的內容） | Worker 沒變，不用動。已經寫進使用者瀏覽器的 `import-undo`、`setup=party` 留著無害；舊頁面又會內嵌樣式，不再請求 `rn-sched.css`／`rn-pool.css`／`rn-backup.*` |

不用退 Worker 和 D1，這批沒有動它們。

## 沒驗的

- 正式站（這批還沒發布）。
- 手機寬度、深色主題、鍵盤操作：這次回歸只在桌機寬度看。共用樣式的手機計算後樣式比對在 shared-ui-css 分支做過；backup-restore 的手機版（選單從底部滑出）看 notes 那邊的驗收。
- 筆記頁裡「⋯ 備份與還原 → 下載備份檔」實際下載，以及從筆記頁選單直接還原（這次走的是首頁入口）；含圖片的備份檔。
- 意見回饋實際送出，以及筆記分享在沒連後端時的提示，只有單元測試涵蓋。
- Google 登入（本機沒有設定）。
- `pool.local.mjs`（寫死 8787，這次沒有後端變更，沒跑）。
- 真機和 Safari。
