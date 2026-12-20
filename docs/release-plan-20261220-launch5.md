# 2026-12-20 發布計畫：首次造訪走查修正＋帳號選單 Google 登入（launch5）

> **2026-12-20 已上線（站主在 planning 回「核准」）**：來源 **d10bf0d**，main **97559ae**（7fcc778→97559ae），build-src 31e1f73→d10bf0d 快轉。正式站 post_release 7/7（54 頁），紀錄 `docs/releases/2026-12-20-d10bf0d.json`。**回退點：main 7fcc778**。

> **草稿，還沒上線**：只在本機整合，**沒有 push**。要等 launch4 上線之後才能上。
> 整合分支 `work/integration-launch5-20261220`，從 launch4 的發布來源 **a631397**（`work/launch4-release-20261220`）開出。
> **程式 HEAD：4f48126**（第二輪加入 dd94903＋e386db4、33a51cf；第三輪加入 userchip-polish e9d1d59）。launch5 內容到此完整。之後的 commit 只改這份計畫；push 時以分支最新的 commit 為準。
> **只有網站**：沒有 D1 遷移，Worker 不用部署。`api/` 改了測試；`api/worker.js` 有一行（33a51cf，Discord 看板的「極」名稱），**要等 Worker 部署才生效，排進 launch6**，這次不部署 Worker。
> **回退點：main 7fcc778**（launch4，2026-12-20 上線，來源 a631397）。build-src 已併到 31e1f73（launch4 上線紀錄）。
> 乾跑對 main 7fcc778（f0e66c4）：修改 64、刪除 1（`bis-data.2bb8023cf4ed.json`，launch3 的 BiS 資料檔）、沒有新增。BiS 資料這版沒變，build_site 把「上一版」算成同一個檔，所以 launch3 那份這次會被刪；launch3 的頁面 launch4 上線時就已換掉，影響只在還開著 launch3 舊分頁的人。launch4 還沒上之前不能上 launch5，因為 launch5 包含 launch4 全部內容。
> **第 4 批（帳號同步配裝、短連結；bis-ocr 8fbde0b＋arch a3c6887）不在這次**：要套正式 D1 migration 020，隱私文字也要站主先看，另排 launch6。

## 範圍

和 a631397 比，動了 45 個檔（+892／−68）。

| # | 合入 | 內容 |
|---|---|---|
| 1 | `work/google-entry-20261220`（35f54bc） | **帳號選單 Google 登入**：沒登入時「使用 Google 帳戶登入」和「用同步碼登入」並排、一樣大；用同步碼登入、還沒綁 Google 時多一個「綁定 Google 登入」（連到個人設定的「用 Google」那格），已綁或用 Google 登入時不顯示；每個 Google 按鈕下面一句「Google 畫面會顯示 laneblossom-dev.workers.dev，那是本站的伺服器」。`userchip.py` 共用，**每一頁都會變** |
| 2 | `work/first-visit-fix-ui-20261220`（ae9fb87） | **首次造訪走查用詞與觸控**：首頁歡迎卡、揪團、固定團空狀態用同一句「什麼時候要填遊戲 ID 和主職」（`names.json` 的 `copy.account_when`，頁面寫 `<!--rn-copy:account_when-->`，鍵名打錯組裝就失敗）；時間軸頁迷你列「看誰的」改「職責」；M8S 範例統一叫「M8S 範例筆記」；功能導覽按鈕一套規格；觸控範圍 44px。check.py 多了用詞檢查和 `tools/touch_targets.mjs` |
| 3 | `work/first-visit-fix-notes-20261220`（2a64a97） | **筆記說出「已存進我的筆記」**：筆記工具列顯示「✓ 已自動儲存」；剛按「套用版主的版本」那一次，版本卡多一行「✓ 已存進我的筆記（只存在這台瀏覽器）・打開我的筆記」 |
| 4 | `work/first-visit-fix-groups-20261220`（c720c77） | **固定團、揪團示範**：全團時間文字放在上面、時間條變成格子底部細條；手機（720px 以下）一次看一天，上面七個日期鈕（今天預設、標幾人有空），不用左右捲；揪團建議把同陣容的連續時段合成一場（最長 120 分鐘）；我的出團示範的「開打中」從目前的半點開始 |
| — | 162a883（固定團週提醒測試的日期） | a631397 已包含，跳過 |
| 5 | `work/bis-v2-c234-20261220`（e386db4，含 dd94903） | **C-2 推薦配裝原表說明**：目標是內建推薦配裝時，「換這件 → 推薦」先說「這件是推薦配裝原表的選擇。下面是本站只算單擊傷害…差距小的照原表穿就好」，不再像是推薦配裝不夠好。**dd94903（fill5 之後的三個小修，launch4 沒有）一起併**：①我的配裝「貼碼匯入」被拒後保留貼上的內容（原本清空要重貼）；②後端的網域清單和前端一致的測試（第 4 批後端不在這次，測試會自動略過）；③check.py 在 cp950 主控台印不出的字不再中斷。都小、①是使用者看得到的修正，所以併 |
| 7 | `work/userchip-polish-20261220`（e9d1d59，ui-ux） | **帳號選單**：每種外觀下面板都不透明（原本 72% 透明，後面的字會透出來）；「開始設定」「問題回報與建議」點擊區 44px；像素風深色模式白底淺字修正。`tools/touch_targets.mjs` 多檢查選單不透明和文字對比。`gnav.py` 有改，每頁都會變 |
| 6 | `work/first-visit-fix-groups-20261220`（33a51cf） | **「極」和副本名連著寫**：揪團、首頁兩則說明、BiS 取得說明、備份頁清單不再寫「極 永恆黑暗」；我的這週示範不再顯示 zelenia 這種代號。`bis-v1-golden.json` 重新凍結的只有兩行取得說明文字。新測試 raid-name-space 防空格回來。Discord 看板名稱在 `api/worker.js`，launch6 部署 Worker 才變 |

合併順序：a631397 ← 35f54bc（fc898bf）← ae9fb87（adaa3b0，解衝突）← 2a64a97（d34a1a1）← c720c77（7d21dce）← e386db4（dbcf399）← 33a51cf（b9588b8）← e9d1d59（4f48126，沒有衝突）。

### 衝突怎麼處理

- **`assemble.py` 首頁快速入口**（launch4 × ae9fb87）：
  - BiS 入口：留 launch4 的 `bis-compare.html`「BiS 配裝」。ae9fb87 這行是從 6bfe7e1 帶來的舊值（`bis-check.html`「配裝健檢」），不是它要改的地方；launch4 已把 bis-check.html 改成轉址頁。
  - 範例連結文字：用 ae9fb87 的「看 M8S 範例筆記」（它的用詞統一，check.py 的用詞檢查也要求這個叫法）。
  - 歡迎卡說明句：用 ae9fb87 的 `<!--rn-copy:account_when-->`（共用說明句）。
- **e386db4、33a51cf 沒有文字衝突。** 33a51cf 的 `bis-v1-golden.json` 是在 6bfe7e1 的 bis-core 上凍結的，合進來後用 launch4（bis-ocr）的 bis-core 重跑 `bis-core-parity`：40342 項全過，所以不用重新凍結；bis-core.js 兩邊合併後只差那兩行取得說明文字。
- **`tools/check.py` 的 NEEDS_BROWSER**（2a64a97 × c720c77）：兩邊各加一個瀏覽器測試（notes-saved-state、groups-demo-ui），兩行都留。

## 存檔格式

- localStorage：沒有新鍵。「已存進我的筆記」用的是原本就有的 `<筆記鍵>mt`。
- sessionStorage：`raid-notes-google-linked`（這個分頁記住「這個帳號綁過 Google 沒」，`{id, linked}`），關掉分頁就沒了。
- 回退到 launch4 的 main：沒有要處理的資料。

## 驗證：第三輪（2026-12-20，HEAD 4f48126）

- `tools/check.py`：通過，48 項測試；「觸控大小與版面、帳號選單不透明與文字對比（touch_targets）」有跑到。
- 對 main e677d62 乾跑：新增 5、修改 67、沒有刪除，檔案清單和第二輪相同。
- 本機 post_release：7/7。
- 實際點（375，沒登入）：選單背景 rgb(5,7,13) 不透明，後面首頁的字不再透出來；「用同步碼登入」「開始設定」「問題回報與建議」點擊區都是 44px。
- 沒親手點：像素風深色模式（touch_targets 有檢查文字對比）；這次沒開本機後端，所以沒再看 Google 按鈕（第一輪看過）。

## 驗證：第二輪（2026-12-20，HEAD b9588b8）

- `tools/check.py`：通過，48 項測試（多了 raid-name-space）；bis-builds、bis-core-parity、bis-upgrade-plan、bis-compare-ui、groups-demo-ui 都有跑到。
- 對 main e677d62 乾跑：新增 5、修改 67、沒有刪除；比第一輪多 `rn-backup-pages.js`（四個「極」副本的空白筆記名稱去掉空格，只是顯示名稱，備份用的鍵不變）。
- 本機 post_release：7/7。
- 實際點：配裝比較切到絕亞・騎士，右邊推薦配裝的項鍊「換這件 → 推薦」先出現原表說明，再列改良型影淵禦敵項鍊 +0.06%；中重量級零式・騎士的頭、武器等格沒有更好的單件，照舊顯示「已經是這格最好的選擇」。揪團示範頁全是「極艷翼蛇鳥」「極佐拉加」這種寫法、沒有英文代號。
- 沒親手點：「貼碼匯入」被拒後保留內容（bis-compare-ui 瀏覽器測試有測，拿掉修正會失敗）。

## 驗證：第一輪（2026-12-20，本機）

- `tools/check.py`：通過（D1 資料表一致、47 項測試、組裝一次、用詞統一）。新加的 google-entry-ui、groups-demo-ui、notes-saved-state、touch_targets 都有實際跑到；排除 1 項 pool.local.mjs（照舊，要本機 wrangler）。
- 對 main e677d62 乾跑（launch4 還沒上，所以是 launch4＋launch5 一起對 e677d62）：新增 5、修改 66、沒有刪除。比 launch4 單獨乾跑多改 8 個檔：`admin-stats.html`、`necronx.html`、`rn-guides.css`、`rn-names.js`、`rn-pool.css`、`rn-sched.css`、`rn-topbar.css`、`rn_ui.css`。
- 本機 `post_release.mjs`：7/7，54 頁沒有失敗請求、例外或主控台錯誤。
- 在 in-app 瀏覽器實際點（本機網站 127.0.0.1:8765＋本機 wrangler 8787，本機 D1）：
  - 帳號選單沒登入（1366、375）：Google 和同步碼兩顆並排，375 都是 44px 高、同寬；下面有網域說明。
  - 用同步碼登入、沒綁 Google：出現「綁定 Google 登入」，點了到個人設定，畫面停在「用 Google」那格。
  - 已綁 Google（本機 D1 加一筆綁定）：「綁定 Google 登入」不顯示。
  - 絕亞筆記（乾淨的瀏覽器資料）按「套用版主的版本」：工具列「✓ 已自動儲存」、版本卡「✓ 已存進我的筆記…・打開我的筆記」，點進去我的筆記列出這份。
  - 固定團示範（375）：預設今天（週日），切到週四正常；「20:00–隔日 00:00」放得下；頁面沒有橫向捲動。
  - 揪團示範（375）：週日 19:00–21:00 一張卡（以前 19:00、19:30 會變兩張一樣的）；同一天兩張卡陣容不同；沒有橫向捲動。
- **沒驗**：用 Google 登入後的選單狀態（要真的 Google 帳號）；正式站。

## 上線步驟（站主本人在 arch 回「核准 launch5」後）

1. 確認 launch4 已上線，記下那時的 main commit，填進上面的回退點。
2. build-src 若在 launch4 之後有新 commit，先合進本分支再組裝。
3. `python tools/build_site.py <main> --release`，乾跑對 launch4 上線後的 main：應該只有 launch5 動到的檔（約 62 個）變。
4. push build-src，再 push main；等 `build-info.json` 換成新的來源。
5. `node tools/post_release.mjs <out> https://laneblossom.github.io/raid-notes/ --json`。
6. 寫發布紀錄 `docs/releases/2026-12-20-<sha>.json`。

### 上線後驗收（正式站，網址加 `?qa=1`）

- [x] 沒登入：帳號選單有 Google 和同步碼兩顆；按 Google 會到 Google 畫面（站主自己按，不要我登入）。
- [ ] 站主的帳號（已綁 Google）：選單不出現「綁定 Google 登入」。
- [x] 首頁歡迎卡、揪團、固定團空狀態那句一樣。
- [x] 任一時間軸頁「套用版主的版本」：出現「已存進我的筆記」。
- [x] 手機看固定團示範、揪團示範。
- 2026-12-20 正式站（全新無頭設定檔、375、未登入）15/15：選單兩顆都 44px、背景 rgb(5,7,13) 不透明、沒有「綁定」；三頁說明句相同；TEA 空白頁套用後出現「✓ 已自動儲存」「已存進我的筆記」；兩個示範無橫向溢出、揪團顯示「極佐拉加」。**沒驗**：按 Google 進 Google 畫面（站主自己按）、站主已綁帳號的選單。

## 排進 launch6

- Discord 看板的「極」名稱（33a51cf 的 `api/worker.js`）：Worker 部署後才會變。
- 第 4 批：帳號同步配裝、短連結（D1 migration 020、隱私文字給站主看）。

## 已知、沒在這次處理

- （ui-ux 正在 `work/userchip-polish-20261220` 修，做完併進 launch5）帳號選單面板背景是 72% 不透明、沒有模糊，打開時後面的首頁大字會透出來，手機上比較明顯。正式站現在就是這樣（不是這次造成的），另案處理。
- 沒登入選單裡「開始設定」是文字中的連結，高 17px，不到 44px。正式站也一樣。
