# 2026-12-20 發布計畫：BiS 健檢（現行版）更新

> **草稿，還沒上線**。整合分支 `work/integration-bis-20261220`，從 build-src 頂端 **123446a**（12-19 發布紀錄，main b618478）開出，只在本機做。發布要站主核准。
> 程式的最後一個 commit 是 **3315cf7**，之後的 commit 只改這份計畫。push 時以分支最新的 commit 為準，組裝結果和 3315cf7 相同。
> **只有網站**：沒有 D1 遷移，Worker 不用部署（`api/` 只有測試檔有變）。

## 範圍

| 合入 | 內容 |
|---|---|
| `work/bis-v2-b1`（到 3c0f7bb：76c4935、8f3a4d2、0b274b4、0b23644、14206bb、4130084、6bdfd64、3c0f7bb） | **計算核心抽成 `bis-core.js`**：現行版 `bis-check.html` 的計算改由共用核心做，另有 parity 測試，對照抽出前凍結的 v1 結果（`api/tests/fixtures/bis-v1-golden.json`）。<br>**屬性區**：進本／城內 GCD 分開顯示、組成看得到、需要時才展開各階。<br>**同步裝等以下＋魔晶石的路線**：所有有同步上限的副本，路線都會考慮「上限以下的裝備＋魔晶石」，因為同步壓下來的裝備魔晶石會失效。上限從各副本設定讀取：UCOB 345、UWU 375、TEA 475、DSR 605、TOP 635、FRU 735。零式沒有上限，不受影響。<br>**更好拿的平替**：每個部位列出比較好拿、配好魔晶石後 GCD 不變、單擊只略降（最多 0.5%）的替代裝。<br>**達不到的目標**：搜尋不再跑好幾分鐘，會給出這套能達到、最接近的 GCD。<br>**計算加速**：TEA、DSR／TOP 騎士路線在 1 秒內算完。 |
| `work/bis-v2-page` 的 **a554342**（只取這一個 commit） | 現行版 `bis-check.html` 改用 bis-ui 共用規格：<br>- GCD 改成「進本／城內」圖示標籤（原本寫「進本後／城裡（未壓制）」）。<br>- 數值說明框改用 bis-ui 樣式：粗體標題、▲ 綠、▼ 琥珀。<br>- 長的原生 title 提示移進說明框或拿掉；三段提示縮短。<br>- parity、photo 兩個測試跟著改。 |
| 3315cf7（這條分支自己的） | 合入 a554342，加上兩件事：<br>- 內容雜湊版本號：`bis-core.js`、`bis-ui.js`、`bis-ui.css`、`bis-icon-match.js` 加進 `asset_version.ASSETS`。<br>- `check.py` 的 BiS 檢查改寫（見下節）。 |

### 這次**沒有**帶進來的（v2 還沒準備好取代現行版）

- `bis-compare.html`、`bis-set.html`、`bis-compare.js`、`bis-set.js`，以及它們的入口（`gnav.py` 的選單項、`assemble.py` 組這兩頁的那段）。
- bis-v2-page 的 7214be7、8aaa2d2、01cd865、ae28c0c 都沒合入。
- 確認方式：組裝輸出裡沒有 `bis-compare.html`，打開回 404；`bis-check.html` 不連到 v2 頁面。

### 從 bis-v2-page 帶進來的共用規格檔（a554342 需要）

| 檔案 | 版本 | 用途 |
|---|---|---|
| `bis-ui.js` | a554342 的版本（`VERSION='2'`） | `BisUI.tag()`（進本／城內標籤）、`BisUI.gcd()`、說明框（`withTip`、`tipHTML`、`inline`）。不依賴 v2 頁面的程式。 |
| `bis-ui.css` | a554342 的版本 | `.bui-st`、`.bui-gcd`、`.bui-tipbox` 等，顏色吃全站主題變數。 |

- `assemble.py` 只把這兩個檔複製到輸出，不組 v2 頁面。
- `bis-compare.js` 裡的 `BisCompareModel.tierTip` 沒帶進來，現行版不用它（說明框內容由 `bis-check.html` 自己產生）。

## 合併與衝突

| 步驟 | 結果 |
|---|---|
| 合入 bis-v2-b1（97b08f9） | b1 是從 6fb92b7（12-17 發布）開的，只有 `tools/check.py` 衝突：<br>- `EXPECTED` 加 `bis-core.js`，並保留 12-19 的共用檔。<br>- bis-core 版本檢查排在共用樣式檢查之後。<br>- 結果兩項都要過。<br>`bis-check.html`、`assemble.py` 自動合併。 |
| 只取 a554342（3315cf7，用 cherry-pick 不自動 commit 再手動整理） | `tools/check.py` 衝突。a554342 那版的 `bis_core_problems` 會檢查 v2 兩頁，而且要求 `?v=` 等於檔案的 `VERSION`，改成內容雜湊後就不成立了。改寫成：<br>- `bis-check.html` 載入 `bis-core.js`、`bis-ui.js`、`bis-ui.css` 各剛好一次，而且都帶 `?v=`。<br>- 版本號對不對交給 `asset_version.problems` 檢查。<br>- `bis-core.js`、`bis-ui.js` 裡的 `VERSION` 常數保留（parity 測試會讀），但不再用來當網址版本號。來源頁裡的 `?v=4`、`?v=2`、`?v=1` 只是佔位。 |

## 快取（內容雜湊版本號）

| 檔案 | 組裝後的網址 |
|---|---|
| `bis-core.js` | `bis-core.js?v=92232949`（新檔） |
| `bis-ui.js` | `bis-ui.js?v=b6bdcf20`（新檔） |
| `bis-ui.css` | `bis-ui.css?v=60498e8c`（新檔） |
| `bis-icon-match.js` | `bis-icon-match.js?v=db84b1d8`（原本手寫 `?v=1`，內容沒變，網址會變一次） |

其他共用檔（`rn-topbar.css`、`rn-theme.css` 等）的版本號和 12-19 相同。

## 發布前已驗（本機，2026-12-18，整合分支 3315cf7）

- **`python tools/check.py`**（低優先權）：全過。
  - D1 資料表一致。
  - **26 項 Node 測試**，其中 BiS 4 項：
    - `bis-core-parity`（15.0 秒，和凍結的 v1 結果一致）
    - `bis-easier-alternatives`
    - `bis-photo-current`
    - `bis-route-sync-melds`
  - 組裝 51 頁；各項共用檔、圖片、版本號檢查都過。
  - `bis-check.html` 各載入一次 `bis-core.js`、`bis-ui.js`、`bis-ui.css`。
  - 17 個納入雜湊的檔，所有引用的版本號都等於內容雜湊。
- **反向驗證**：
  - 拿掉頁面裡 `bis-ui.css` 的 `?v=`：`asset_version` 和 `bis_core_problems` 都會報錯。
  - 改 `bis-core.js` 內容但頁面不重組：抓到版本號不對。
- **現行版 `bis-check.html?qa=1`**（本機網站，Chromium）：
  - **絕伊甸騎士，目標 2.42**：
    - 用站主那套 760 零式裝（武器 i735 加 2 顆直擊、盾 740、右戒 750）的配裝碼，從「匯入分享配裝」貼入。
    - 單擊 97.70%。「配到目標速度」算出 12 步、達到 2.42，計算 43 ms。
    - 其中 8 件換成 i730～735 並鑲魔晶石：手、手鐲、左戒（綠咬鵑＋直擊／技速／信念石）；頭、腿、項鍊、右戒（黑馬冠軍）；身體（黯雲）。另有武器換 2 顆技速石。
    - 「更好拿的平替：11 個部位」展開正常，每件標「容易／做新光武」和單擊損失。
  - **絕亞歷山大騎士**：用參考裝替換、目標 2.40，算出 4 步（改光武配點＋換腿＋換耳環），91 ms；平替 10 個部位。
  - **絕龍詩騎士**：同樣做法，4 步（改光武配點＋換手＋換腿），87 ms；平替 12 個部位。
  - **進本／城內 GCD 標籤**：帶圖示，進本是主數字，城內較小、灰色。
  - **數值說明框**：
    - 1366 寬滑過暴擊數字，出現粗體標題「暴擊率 24.0%」、▲ 綠「再加 6 點 → 24.1%」、▼ 琥珀「少 9 點 → 23.9%」。
    - 375 寬點一下會出現同樣的框。
  - **1366 和 375 寬**都看過，375 寬頁面沒有被撐寬；「配到目標速度」面板在手機寬是全螢幕。
  - **主控台**沒有錯誤；頁面載入的 `bis-*`、`rn-*` 檔都回 200；`bis-compare.html` 回 404（確認 v2 沒帶進來）。
  - 截圖放在共用筆記 `integration-bis-20261220/`（9 張，1366 和 375）。
- **乾跑 `build_site --release`**：把 main b618478 檢出到暫存資料夾，在裡面組裝（結果見下一節），之後刪掉。

## 上線

只有網站，沒有 D1 和 Worker。

### 1. 組裝

在 build-src 乾淨的工作樹執行：`python tools/build_site.py <main 資料夾> --release`

在 main 的資料夾 `git diff --ignore-cr-at-eol --stat`（乾跑結果）：

- **修改**：`bis-check.html`（+264／−1120，計算改由 `bis-core.js` 做）、`build-info.json`（來源 commit；`retired` 這次是空的，因為 12-19 已刪過停用檔）。
- **新增**：`bis-core.js`（104 KB）、`bis-ui.js`（6 KB）、`bis-ui.css`（4 KB）。
- **不應該出現**：`bis-compare.*`、`bis-set.*`；其他頁面不該有內容變化。
  - 在 Windows 上 `git status` 可能把很多檔標成 M，那只是換行字元。用 `--ignore-cr-at-eol` 看應該只剩上面兩個檔。

commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 2. 上線後驗收（正式站，網址加 `?qa=1`）

- [ ] `bis-check.html` 載入 `bis-core.js?v=92232949`、`bis-ui.js?v=b6bdcf20`、`bis-ui.css?v=60498e8c` 都回 200，主控台沒有錯誤。
- [ ] 絕伊甸騎士：放站主那套 760 裝、目標 2.42，「配到目標速度」出現 730～735 加魔晶石的路線；「更好拿的平替」可以展開。
- [ ] 絕亞歷山大、絕龍詩各算一次路線，幾秒內出結果。
- [ ] GCD 顯示「進本／城內」標籤；滑過（手機點一下）屬性數字有說明框。
- [ ] 手機寬看一次 bis-check。
- [ ] `bis-compare.html` 回 404（v2 沒上）。
- [ ] 其他頁抽看首頁、m8s 正常（這次不該有變化）。

## 回退

- 網站：main 回到 **b618478**（12-19 發布），用 revert 這次的發布 commit，再 push。
- 沒有 D1、Worker 變動，不用處理後端。
- 使用者瀏覽器裡的 BiS 存檔格式沒有改（配裝碼仍是 `v:1`），回退後照樣能讀。

## 需要站主決定

- 無（v2 頁面不上線已由統籌確認）。

## 沒驗的

- 正式站（還沒發布）。
- 真機、Safari、淺色主題下的 bis-check。
- **上傳裝備截圖**（`bis-icon-match.js`）：沒實際上傳圖片，只確認檔案回 200；`bis-photo-current` 測試有過。
- 絕伊甸以外只用騎士算；其他職業、UCOB／UWU／TOP、零式沒在瀏覽器點，靠 parity 和路線測試。
- 平替的「試穿」、路線面板的「套用到我的裝備」「逐步試穿」沒點。
- 鍵盤操作說明框（focus 開、Esc 關）沒在現行版測，bis-ui 規格寫了有支援。
