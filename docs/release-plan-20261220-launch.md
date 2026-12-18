# 2026-12-20 發布計畫：上巴哈前第一批

> **草稿，還沒上線**。整合分支 `work/integration-launch-20261220`，從 build-src 頂端 **d51a076**（12-20 BiS 發布紀錄，main 355b643）開出，只在本機做。發布要站主核准。
> **程式 HEAD：2104192**。之後的 commit 只改這份計畫。push 時以分支最新的 commit 為準，組裝結果和 2104192 相同。
> **只有網站**：沒有 D1 遷移，Worker 不用部署（`api/` 只有 `api/tests/` 有變）。
> **不在這批**：Google 方案 B、全站 N6、N7。

## 範圍（依合入順序）

| # | 合入 | 內容 |
|---|---|---|
| 1 | `work/launch-fixes-groups-20261219`（到 3e8b041，含 ui-quality 51b6613） | 固定團與揪團的上巴哈前修正：<br>- **E1**：沒有團時，空狀態有 3 步驟說明和示範入口，「我的這週」收起來。<br>- **E2**：揪團的「建立新群組」在原處說明要先填個人資料，按「去填」到 `me.html?back=pool`，填完自動回 `pool.html#create`。<br>- **N4**：所有 fetch 錯誤改成白話中文（新測試 `fetch-errors.test.mjs`）。<br>- **N2**：「取消這場」、「退出」、「移除」改用 `rn-ui-button rn-ui-danger`，觸控 44px 點擊區。<br>- **原處確認**：上面三個動作按下後，在按鈕旁展開一行確認，寫清對象和後果，有「確定○○」和「先不要」，Esc 等於先不要。「照樣打」不用確認。<br>- 51b6613：全站動畫、間距、圓角、陰影、按鈕的共用規格 v2；手機輸入框 16px；首頁版面平衡。 |
| 2 | `work/ui-quality-20261220`（到 0c0fe4e） | - 對比修正：主要按鈕和標籤改實心色（取自頁面顏色），淺色主題小字對比 ≥ 4.5:1。<br>- 全站職業名稱表：`names.json` → 新檔 `rn-names.js`，每頁載入；畫面顯示站主慣用名稱，存檔和送 Worker 仍用原本的名稱（Worker 不用改）。 |
| 3 | `work/launch-fixes-notes-20261219`（到 2ca32da） | A1～A3（首頁副標、歡迎框、帳號用語）、B1 與 C6（頂欄按鈕寫「外觀」，「換底稿」改為「改用其他版本」）、C1～C5（筆記頁版本標記、手機篩選列、更多顯示選項等）、N3、N5、使用紀錄隱私頁、書籤分頁 B 款（右緣直立「我的筆記」分頁和滑出面板）、**C4**（手機上分頁底下有按鈕時，分頁自動讓開）。 |
| 4 | `work/bis-route-tidy-20261219`（到 ce4589c） | BiS 路線收尾：套用路線後重跑不會再多出一步；路線搜尋約快 2 倍、結果相同。parity 基準已重凍（0920d39），新測試 `bis-route-fixpoint.test.mjs`。 |
| 5 | `work/bis-light-topbar-20261219`（408d599） | 沒有設定網站主題時，BiS 頁的共用頂欄仍看得清楚。 |
| 6 | `work/bis-v2-ocr`（b2db8ee）：**v2 試用版** | 新頁 `bis-compare.html`（兩套並排比較，含上傳截圖辨識）、`bis-set.html`（單套總覽）。<br>- 兩頁標「試用版」、`noindex`，不在全站選單。<br>- 唯一入口：現行版 `bis-check.html` 標題下一行「試用｜新版：兩套並排比較」，連結帶目前的副本和職業（`?duty=&job=`）。 |
| — | 整合時修的（這條分支自己的） | - **374bd64**：固定團「全團時間」表在 375 寬時，左邊職責標籤（MT、ST…）文字貼齊左緣、看起來被切到。標籤是 inline-flex，`text-align:center` 不起作用，改用 `justify-content:center` 置中。隊伍設定成員列的同款標籤一起修好。<br>- **2104192**：`bis-set.html` 的「試用版｜回現行版」那行在 1366 寬貼著頁面左緣，內容卻置中在 1080px 欄，改成和內容同寬對齊。<br>- check.py 的 BiS 載入檢查涵蓋三頁（見下節）。 |

bis-launch-fixes 的 **f2e451b** 已在 build-src（d51a076 之前），沒有重複套用：bis-route-tidy 的分支本來就包含它，合併時 git 視為已有。

## 合併與衝突

| 步驟 | 結果 |
|---|---|
| 1 launch-fixes-groups | 沒有衝突（5b7ae9d）。 |
| 2 ui-quality | `sched/sched.html` 一處：`renderMyFixed` 的「我的位置」。取 ui-quality 的 `JN(m.job)`（顯示站主慣用職業名），保留 groups 分支的原處確認「退出」按鈕。（d0ff4a7） |
| 3 launch-fixes-notes | 沒有衝突（28057d7）。 |
| 4 bis-route-tidy | 沒有衝突（dbda31d）。 |
| 5 bis-light-topbar | 沒有衝突（aa6aab6）。 |
| 6 bis-v2-ocr | 5 個檔衝突（40b38ad），原則是「已上線的內容＋兩邊的檢查」：<br>- `bis-check.html`：保留已上線的 f2e451b（「下一步：放入我的裝備 →」、「試穿整組／先試穿」），加上 v2 的試用入口那一行。`?v=` 佔位取 v2 的。<br>- `bis-ui.css`：兩邊都留（v2 多了試用版標記的樣式）。`bis-ui.js`：`VERSION='3'`。<br>- `assemble.py`：取 v2 的組法（從 `bis-check.html` 抄資料區塊組出兩頁）。<br>- `tools/check.py`、`asset_version.py`：**保留 build-src 的內容雜湊版本號**。v2 原本要求 `?v=` 等於檔案的 `VERSION`，改成：v2 的 4 個新程式加進 `asset_version.ASSETS`；`bis_core_problems` 檢查三頁各載入自己的程式和樣式剛好一次、v2 兩頁有帶到資料區塊。`EXPECTED` 取兩邊聯集。<br>- 來源頁的 `?v=` 佔位和 `VERSION` 保持一致，v2 自己的測試（讀來源頁）照樣過。 |

## 快取（內容雜湊版本號）

組裝輸出裡全部 `.js`、`.css` 引用都帶 `?v=`（掃過每一頁）；`asset_version` 管的 22 個檔、535 處引用都等於內容雜湊。

| 檔案 | 組裝後的網址 |
|---|---|
| `bis-core.js` | `?v=763fffd1`（路線收尾，內容變了） |
| `bis-ui.js` | `?v=bd1a13b6`（VERSION 3） |
| `bis-ui.css` | `?v=cc724085`（多試用版標記） |
| `bis-icon-match.js` | `?v=db84b1d8`（沒變） |
| `bis-compare.js` | `?v=d8759456`（新檔） |
| `bis-set.js` | `?v=87d5238b`（新檔） |
| `bis-shot-engine.js` | `?v=03827848`（新檔） |
| `bis-compare-photo.js` | `?v=27334b5e`（新檔） |
| `rn-names.js` | 新檔，由 `asset_version` 算雜湊 |

## 發布前已驗（本機，2026-12-18，整合分支 2104192）

- **`python tools/check.py`**（低優先權）：全過。D1 資料表一致、**32 項 Node 測試**、組裝一次；排除 1 項（`pool.local.mjs` 要 8787 埠上的 wrangler，CI 也不跑）。
  - BiS：`bis-core-parity`（和重凍的基準一致）、`bis-route-fixpoint`、`bis-route-sync-melds`、`bis-easier-alternatives`、`bis-compare-model`、`bis-compare-mine`。
  - 辨識：`bis-photo-current`、`bis-compare-photo`。
  - 斷網：`fetch-errors`（白話中文錯誤）。
- **8 頁 × 1366／375 寬 × 深色／淺色**（本機網站，內建瀏覽器，共 32 個畫面）：首頁、M8S、我的筆記（`note-share.html?mine=1`）、固定團（示範團）、揪團（示範）、BiS 健檢、v2 比較、v2 單套。版面沒有破、沒有被撐寬；主控台沒有錯誤。
  - 有兩次 `ERR_CONNECTION_REFUSED`，都是本機低優先權的 `http.server` 偶爾沒接住連線（一次是重新組裝時，一次是 `rn-note-share.js`），同一個檔重新載入都是 200，不是頁面問題。
- **書籤分頁在手機（375）**：M8S 從頂端捲到底（每 200px 一格），分頁在畫面內時沒有蓋住任何按鈕或連結；底下有按鈕時分頁往下讓開（`translateY(48px)`，移出畫面），對到的按鈕也在畫面外。
- **v2 入口**：在 BiS 健檢選絕龍詩、學者，試用連結變成 `bis-compare.html?duty=dsr&job=SCH`；點進去比較器的職業是學者、副本是絕龍詩。
- **固定團 375 職責標籤**：改前、改後截圖在共用筆記 `integration-launch-20261220/shots/`。
- **原處確認**（第 1 項）：在 launch-fixes-groups 分支上用本機 wrangler＋本機 D1 實際按過取消、移除、退出，見那條分支的共用筆記。
- **乾跑 `build_site --release`**：把 main 355b643 檢出到暫存資料夾，組 2104192（結果見下一節），之後刪掉。

## 上線

只有網站，沒有 D1 和 Worker。

### 1. 組裝

在 build-src 乾淨的工作樹執行：`python tools/build_site.py <main 資料夾> --release`

在 main 的資料夾 `git diff --ignore-cr-at-eol --stat`（乾跑結果）：

- **修改 62 個檔**：
  - 幾乎所有頁面：共用頂欄、按鈕規格、對比、職業名稱表、書籤分頁帶來的變化（時間軸頁各約 +130 行，`index*.html` 約 +160，`sched.html`、`me.html` 約 +300，`pool.html` 約 +220，`usage-privacy.html` 約 +630）。
  - 共用檔：`rn_ui.css`、`rn-topbar.css`、`rn-theme.css`、`rn-sched.css`、`rn-guides.css`、`rn-note-share.js`、`rn-notebook.js`。
  - BiS：`bis-check.html`、`bis-core.js`、`bis-ui.js`、`bis-ui.css`、`bis-sources.html`、`bis.html`。
  - `admin-stats.html`（只多載入 `rn-names.js`，以及共用樣式的版本號變了；管理後台程式沒動）、`build-info.json`。
- **新增 7 個檔**：`bis-compare.html`（約 3.2 MB，內含和 bis-check 相同的資料區塊）、`bis-set.html`（約 3.2 MB）、`bis-compare.js`（70 KB）、`bis-shot-engine.js`（32 KB）、`bis-compare-photo.js`（26 KB）、`bis-set.js`（10 KB）、`rn-names.js`（3 KB）。
- **刪除**：沒有。`build-info.json` 的 `retired` 是空的。
- 在 Windows 上 `git status` 可能把很多檔標成 M，那只是換行字元，請用 `--ignore-cr-at-eol` 看。

commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 2. 上線後驗收（正式站，網址加 `?qa=1`）

- [x] `tools/post_release.mjs` 全過（各頁沒有失敗請求、例外或主控台錯誤）。
- [x] 首頁、M8S、我的筆記、固定團、揪團、BiS、v2 兩頁，手機寬各看一次，深色和淺色各一次。
- [x] `bis-check.html` 標題下有「試用｜新版：兩套並排比較」；選副本、職業後點進去，比較器帶到同一組。
- [x] `bis-compare.html`、`bis-set.html` 回 200，標「試用版」，原始碼有 `noindex`；全站選單沒有它們。
- [ ] BiS 健檢絕伊甸、絕龍詩各算一次路線；套用後不會再建議多一步。
- [x] 固定團（示範）375 寬：全團時間的職責標籤完整、文字置中；「取消這場」展開確認列，「先不要」收起。
- [x] M8S 手機寬：右下「我的筆記」分頁沒有蓋住按鈕。
- [x] 揪團沒有群組時：「建立新群組」說明要先填個人資料，「去填」後回到揪團。

## 回退

- 網站：main 回到 **355b643**（12-20 BiS 發布），用 revert 這次的發布 commit，再 push。
- 沒有 D1、Worker 變動，不用處理後端。
- 存檔格式：
  - 職業名稱表只影響畫面顯示，存檔和送 Worker 的仍是原本的名稱，回退後舊頁面照樣讀得到。
  - v2 的「我的裝備」「我的配裝」沿用現行版的存檔；配裝碼仍是 `v:1`。
  - 回退後 v2 兩頁消失，帶著 `bis-compare.html` 連結的人會看到 404。

## 沒驗的

- 正式站（還沒發布）。
- 真機、Safari、Firefox（只在 Chromium 內建瀏覽器看過）。
- v2 上傳截圖：沒有在瀏覽器實際上傳截圖，只靠 `bis-compare-photo`、`bis-photo-current` 測試。
- 有開 Discord 看板時「取消這場」確認列的那句文案（本機沒有 Discord，只讀過程式）。
- 書籤分頁只在 M8S 量過，其他時間軸頁沒有逐頁捲。
- 螢幕閱讀器朗讀、實體觸控。
- 32 個畫面只看第一屏和主要區塊，沒有逐頁捲到底。

## 已知未修（下一批）

- 固定團「全團時間」底下「能到人數」那排的時間標籤，在 375 寬寫成「1017隔日 00」之類，看起來像跑掉的格式。這次沒動，建議下一批查。

## 發布紀錄（2026-12-18 站主核准）

- 站主本人在發布 session 回「核准」後發布。
- build-src：d51a076 → **fc8dff4**（快轉）。
- main：355b643 → **d4a1af1**（`Source: build-src@fc8dff44aad10a4a5620a0eb4702b1c81709229a`），69 個檔：改 62、新增 7、刪 0。
- 乾跑：`check.py` 全過（32 項）；`post_release` 對本機乾跑 7/7。
- 正式站：`post_release` 7/7（53 頁沒有失敗請求、例外或主控台錯誤；build-info 指向 fc8dff4，不是 dirty）。
- 正式站驗收（全新無痕設定檔、375 寬，網址加 `?qa=1`）：
  - 首頁、M8S、我的筆記、固定團示範、揪團、BiS 健檢、v2 兩頁，深色和淺色各一次：16/16 沒有錯誤、沒被撐寬。
  - BiS 健檢的「試用｜新版：兩套並排比較」入口在；選絕伊甸＋騎士後點進去，網址帶 `duty=fru&job=PLD`，比較器帶到同一組。
  - `bis-compare.html`、`bis-set.html` 回 200、有 noindex、標「試用版」；首頁頂欄和選單沒有它們。
  - 路線：絕伊甸 6.7 秒、絕龍詩 7.3 秒有結果。
  - 固定團示範：「取消這場」展開確認列，「先不要」收起；職責和人數標籤沒有被截斷。
  - M8S：逐屏捲到底，「我的筆記」分頁沒有蓋住其他按鈕。
  - 揪團：沒填個人資料時按「建立新群組」，會出現「去填個人設定（填完會回到這裡）」，連到 `me.html?back=pool`。
- 這次沒驗：
  - 「套用路線後不會再建議多一步」只看了路線摘要，沒有真的按套用再看一次。
  - 職責標籤只確認沒被截斷，置中只靠截圖目視。
  - 其餘同「沒驗的」一節：真機、Safari、Firefox，v2 實際上傳截圖，Discord 看板文案，螢幕閱讀器。
- 截圖：協作筆記資料夾 `launch-20261220-release/live/`（不進 repo）。

