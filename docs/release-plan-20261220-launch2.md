# 2026-12-20 發布計畫：上巴哈前第二批

> **草稿，還沒上線**。整合分支 `work/integration-launch2-20261220`，從第一批整合分支頂端 **fc8dff4** 開出，只在本機做。第一批還在等站主核准，所以這批疊在第一批上面。發布要站主核准，而且要**第一批先上線**。
> **程式 HEAD：d3ae326**。之後的 commit 只改這份計畫。push 時以分支最新的 commit 為準，組裝結果和 d3ae326 相同。
> **只有網站**：沒有 D1 遷移，Worker 不用部署。`api/` 在這批沒有變動。
> **第一批上線後**：如果 build-src 多了第一批的發布紀錄 commit，把這條分支 rebase 或 merge 到新的 build-src 頂端，再重跑 check.py 和乾跑。

## 範圍（依合入順序）

| # | 合入 | 內容 |
|---|---|---|
| 1 | `work/launch-polish-groups-20261220`（到 e937cdc） | 固定團／揪團：<br>- **E3**：建立新團隊對話框的分類「極本」改成「極神」。<br>- **E4**：個人設定分頁的選中狀態改用實心主色（深淺色都清楚）。<br>- **E5**：Discord ID 說明縮成一行，加可展開的「怎麼找？」。<br>- **N9**：揪團建議場次職位格的名字改成換行，不截成「…」；「現在就能打」標題保持一行。<br>- **N13**：個人設定的職業勾選，觸控點擊區 44px（`.rn-hit`）。<br>- **全團時間「能到人數」軸**：手機每欄太窄時只留頭尾兩個時間，不再擠成「1017隔日 00」。 |
| 2 | `work/launch-polish-notes-20261220`（d07a65d、b4da172） | 筆記組「之後再修」：<br>- **A4**：中文旁不再加英文小標（QUICK START、MY NOTES、選單的 SAVAGE 等）。<br>- **A6**：沒有筆記時，「從備份檔還原」改成空狀態下方一行連結。<br>- **A7**：手機首頁快速入口下方少約 210px 空白。<br>- **A8**：搜尋沒結果時列出輸入的字、範例和全部副本連結。<br>- **A9**：搜尋結果連結寫出用途。<br>- **C5**：時間欄的「≈」改成小字「約」，看信號的時機用小字。<br>- **C7**：匯出按鈕寫「存成圖片」。<br>- **G1**：「看操作影片」直接開到影片段，影片先留 16:9 位置。<br>- **G2**：分享用語對上現在的按鈕。<br>- **N12**：TEA 攻略頁開頭一句，其餘收進「這頁怎麼看」。<br>- **N11**：回報表單先說清楚誰會收到；送出成功有完成畫面和編號；斷線、逾時等錯誤用白話說明，文字保留。<br>- **B3（導覽頁）**：`guides.html` 用全站頂欄和主題。<br>- **B4**：手機選單按鈕寫「開啟選單」，抽屜叫「主選單」。 |
| 3 | `work/ui-quality-20261220`（到 bb7858d，10 個 commit） | 全站一致性：<br>- **N6/N7 第 1～6 批**：首頁、筆記頁、我的筆記、固定團／揪團、BiS 健檢、個人設定／TEA 攻略／BiS 來源／回報頁，改用共用的三種按鈕（主要、次要、膠囊），36px（觸控 44px）、共用圓角、標題字型，工具頁寬 1200。BiS 健檢的顏色改成跟網站主題，不只跟系統。<br>- **N8**：全站最小字 12px（滑鼠）／13px（觸控）。<br>- **B2**：帳號選單只剩一個「開始設定」；未設定頭像用人形圖示，不用「?」。<br>- **B3（頂欄）**：每頁帳號和選單按鈕同尺寸；預留捲軸空間，頂欄不會在長短頁之間跳 15px。<br>- **淺色 logo**：淺色主題下 logo 加深；選單圖示線條跟字色。 |
| 4 | `work/bis-center-20261220`（86d8d07） | **F4**：BiS 健檢在 1366 寬置中。原本上限 1380px 比螢幕寬，貼左邊。合入後實際寬度是 1200px（ui-quality 把工具頁寬統一成 1200），左右各留約 75px。 |
| 5 | `work/bis-v2-rest-20261220`（f71feae） | v2 試用版的第 4、9、11、19 項：<br>- **推薦**：裝備挑選先開「推薦」，列出不破 GCD、單擊傷害較高的裝備和要鑲的魔晶石。<br>- **光武配點**編輯器。<br>- 數值文字和 v1 同一套格式。<br>- v2 兩頁的文字對比全部 ≥ 4.5。<br>- `bis-core.js` VERSION 5，新測試 `bis-v2-picks-relic`、`bis-v2-text`。 |
| — | 整合時處理的 | 見下一節的衝突處理。`home_portal.css` 的清理**沒有做**，原因見「待決定」。 |

## 合併與衝突

原則是「已上線（含第一批）的內容＋兩邊的檢查」。

| 步驟 | 結果 |
|---|---|
| 1 launch-polish-groups | 沒有衝突（7a52851，基底本來就是 fc8dff4）。 |
| 2 launch-polish-notes | 3 個檔（20893bf）：<br>- `gnav.py`：BiS 健檢的「目前頁」清單保留第一批加的 v2 兩頁，拿掉 notes 依 B4 刪的 `GEAR` 英文小標。<br>- `rn_ui.py`：兩邊都留，`usage-privacy.html`（第一批 N3）和 `guides.html`（B3）都套全站頂欄。<br>- `rn-guides.css`：取 notes 的版本（導覽頁樣式限定在 `main` 裡），再接上第一批 A2 的歡迎框按鈕 44px 規則。 |
| 3 ui-quality | 3 個檔（89bd5eb）：<br>- `assemble.py` 筆記頁寬：保留 notes 的 C5／C7（匯出按鈕樣式），寬度取 ui-quality 的 `--rn-width-tool`（1200）。<br>- `assemble.py` 首頁歡迎框：保留第一批已核准的 A1～A3 文案（「看功能導覽」「知道了」），加上 ui-quality 的共用按鈕 class（主要、文字）。ui-quality 那邊是舊文案（「設定個人資料」「先不用」），只取樣式。<br>- `usage-privacy.html`：保留第一批的頁面（N3 重點框、44px 切換鈕、詳細說明箭頭）。ui-quality 改的是舊版頁面，被第一批取代；它想修的「旧」錯字在第一批版本裡已經沒有。<br>- `rn_ui.py`：兩邊都替 `usage-privacy.html` 加了全站頂欄，只留一次。 |
| 4 bis-center | 沒有衝突（6980510）。 |
| 5 bis-v2-rest | 沒有衝突（d3ae326）。 |

## 發布前已驗（本機，2026-12-18，整合分支 d3ae326）

- **`python tools/check.py`**（低優先權）：全過。D1 一致、**34 項 Node 測試**（第一批 32 項，加上 `bis-v2-picks-relic`、`bis-v2-text`）、組裝一次；539 處資產引用版本號都等於內容雜湊。排除 1 項（`pool.local.mjs`，要 8787 埠上的 wrangler）。
- **11 頁 × 1366／375 × 深色／淺色，共 44 個畫面**（本機網站、內建瀏覽器；375 用手機模擬，觸控為真）：
  - 頁面：首頁、M8S、我的筆記、固定團（示範）、揪團（示範）、BiS 健檢、v2 比較、v2 單套、BiS 來源、個人設定、回報頁。
  - 全部沒有橫向捲動。1366 寬有幾頁量到 -15，那是 B3 預留的捲軸空間，不是溢出。
  - 主控台沒有錯誤：先用一個故意的錯誤確認過主控台讀得到 iframe 裡的錯誤，再看全部 44 個畫面。
- **抽查合併後的地方**（截圖在共用筆記 `integration-launch2-20261220/shots/`）：
  - 首頁歡迎框：1366 淺色、375 深色。文案是第一批的，按鈕是共用樣式；觸控 44px，滑鼠 36px。
  - 使用統計說明頁：1366 淺色，頂欄只有一條。
  - 個人設定：375 深色，E4、E5、N13 合併後仍正常（分頁選中是實心色、職業勾選點擊區 44px、有「怎麼找？」）。
  - BiS 健檢：1366 置中、寬 1200。
- **乾跑 `build_site --release`**：見下一節。暫存資料夾用完已刪。

## 上線

只有網站，沒有 D1 和 Worker。**第一批要先上線。**

### 1. 組裝

在 build-src 乾淨的工作樹執行：`python tools/build_site.py <main 資料夾> --release`

乾跑結果（在 main 的資料夾 `git diff --ignore-cr-at-eol --stat`）：

**對 main 355b643（第一批還沒上線時）**
- 修改 66 個檔，新增 7 個檔（v2 兩頁、v2 四個程式、`rn-names.js`，都是第一批帶來的），沒有刪除。

**對「第一批上線後的 main」（用 fc8dff4 組在 355b643 上模擬）：這批實際新增的變化**
- **修改 64 個檔**：
  - 全部時間軸頁、`index*.html`、`guides.html`、`me.html`、`sched.html`、`pool.html`、`note-share.html`、`timeline-notes.html`、`top.html`、`feedback.html`、`usage-privacy.html`、`google-privacy.html`、BiS 四頁（`bis.html`、`bis-check.html`、`bis-sources.html`、v2 兩頁）。
  - 共用檔：`rn_ui.css`、`rn-topbar.css`、`rn-guides.css`、`rn-sched.css`、`rn-pool.css`、`rn-note-share.js`、`rn-backup.js`、`rn-backup.css`、`rn-feedback.js`。
  - BiS 程式：`bis-core.js`（VERSION 5，多 `slotPicks`）、`bis-compare.js`。
  - `admin-stats.html`：只有共用樣式和 `rn-feedback.js` 的版本號變了。管理後台程式 `rn-stats-admin.js` 和第一批完全相同。
- **新增、刪除**：都沒有。
- Windows 上 `git status` 可能把很多檔標成 M，那是換行字元，請用 `--ignore-cr-at-eol` 看。

commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 2. 上線後驗收（正式站，網址加 `?qa=1`）

- [ ] `tools/post_release.mjs` 全過。
- [ ] 首頁、M8S、我的筆記、固定團、揪團、BiS、v2 兩頁、BiS 來源、個人設定、回報頁：手機寬看一次，深色、淺色各一次。
- [ ] 首頁沒有 QUICK START、MY NOTES 等英文小標（標準首頁）；歡迎框兩顆按鈕是共用樣式。
- [ ] 手機選單按鈕寫「開啟選單」；功能導覽頁有全站頂欄。
- [ ] 回報頁：送出成功後出現完成畫面和編號。可以先用斷網測錯誤訊息，不要真的送假回報。
- [ ] 固定團「建立新團隊」分類寫「極神」；手機全團時間的「能到人數」軸只有頭尾兩個時間。
- [ ] 個人設定：分頁選中是實心色；Discord 說明一行，「怎麼找？」可展開；手機上職業勾選好按。
- [ ] 揪團（示範）手機寬：建議場次的名字完整，沒有「…」。
- [ ] BiS 健檢 1366 寬置中；v2 比較的「推薦」分頁有內容；光武可以改配點。

## 回退

- 網站：main 回到**第一批上線後的那個 commit**（第一批的發布 commit；現在還沒有 SHA，第一批上線後補上）。用 revert 這次的發布 commit，再 push。
  - 如果第一批也要一起退，再 revert 第一批，回到 **355b643**。
- 沒有 D1、Worker 變動，不用處理後端。
- 存檔格式：這批沒改存檔。v2 的配裝碼仍是 `v:1`，光武配點本來就在配裝碼裡。

## 待決定

- **`home_portal.css` 的 `.cph small`、`.sec small`、Cinzel 規則沒有刪**。ui-ux 說合入 A4 後就沒在用，但 grep 組裝結果發現還有地方用：
  - `index-c.html`（水晶佈景首頁）快速入口還有 `<small>QUICK START</small>`，用的就是 `html[data-home="c"] :is(.sec,.cph) small{font-family:Cinzel}`。
  - `index-b.html`（像素佈景首頁）還有 `<small>PRESS START</small>`，用到 `.cph small`。
  - A4 只拿掉標準首頁（`index.html`）的英文小標，b、c 兩款還在，來源是 `home_b.html`、`home_c.html`。
  - `.sec small` 目前組裝結果裡確實沒有頁面用到，但它和 `.cph small` 寫在同一條規則裡。
  - 建議二選一：A4 也套到 b、c 兩款首頁，之後再刪這些規則；或者保留規則。需要 notes 或 ui-ux 決定。

## 沒驗的

- 正式站（還沒發布）。
- 真機、Safari、Firefox（只在 Chromium 內建瀏覽器看過）。
- 44 個畫面只看第一屏和主要區塊，沒有逐頁捲到底。只量了有沒有橫向捲動和主控台錯誤，版面細節只抽查上面列的幾處。
- 回報頁的送出、斷網錯誤（notes 分支用本機假後端驗過，這裡沒重驗）。
- v2 推薦、光武配點的操作（只靠 check.py 裡的新測試）。
- 首頁 b、c 兩款佈景、TEA 攻略頁、時間軸頁的 C5／C7 細節沒有逐一看。
