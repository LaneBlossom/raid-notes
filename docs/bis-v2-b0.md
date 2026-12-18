# BiS v2 第 0 批：共用計算核心 `bis-core.js`＋對拍測試（2026-12-17）

> 分支 `work/bis-v2-b0`，從 `build-src` 的 `6fb92b7` 開出。只在本機 commit，沒有 push，也沒有部署。
> 這一批**不改 v1 畫面，也不做 v2 頁面**；`bis-check.html` 一個字都沒動，也沒有任何頁面載入 `bis-core.js`。
> 背景和決策：`docs/bis-compare-tech-20261217.md`（在 `work/bis-ocr-20261217`），站主 12/17 定案的 5 項都照那份的建議。

## 1. 做了什麼

| 檔案 | 內容 |
|---|---|
| `bis-core.js` | 純計算核心。不碰 DOM、不讀寫儲存、不讀頁面全域變數。用 `BisCore.create(data)` 載入資料，再用 `.context({duty, job, pieces, meal, target, reference, pool, excluded})` 取得某個副本＋職業的計算 |
| `api/tests/bis-core-parity.test.mjs` | 對拍測試：同一份資料、同一組輸入，分別跑 v1（整份 `bis-check.html` 的 script 放進 Node，DOM 換成空殼）和 `bis-core.js`，結果逐值相同才算通過 |
| `docs/bis-v2-b0.md` | 這份說明 |

`tools/check.py` 會自動收集 `api/tests/*.test.mjs`，所以新測試**不用登記就會跑**（已實際用 `python tools/check.py --no-build` 確認，見第 4 節）。

### 1.1 `bis-core.js` 怎麼來的

- 從 v1 **逐字移植**，每個函式上面都註明來源行號（例如 `// v1 :3391-3394`），方便日後對照。
- v1 讀頁面狀態的地方，全部改成讀 context 的參數：

  | v1 的頁面狀態 | context 參數 |
  |---|---|
  | `dutyKey`、`gearJob` | `duty`、`job`（建立後不可變） |
  | `plan.pieces` | `pieces` |
  | `activeCruiserMeal()` | `meal`（食物物件或 `null`） |
  | `gcdOverride` | `target`（例如 `'2.42'`；空字串表示用參考套的 GCD） |
  | `goalMode`、`playerReference()` | `reference`：`{kind:'author'}`、`{kind:'preset',index}`、`{kind:'sync'}`、`{kind:'shared',ref}` |
  | `gearOptionsBySlot` | `pool`（不壓品級的副本才用到） |
  | `routeExcluded()` | `excluded` |

- v1 的 `hydrateBuild` 和 `makePlayerReference` 會暫時改掉全域的 `gearJob`／`dutyKey`，算完再改回來。核心改成「另開一個該副本＋職業的 context 來驗」，不再改任何共用狀態。
- 快取（各職業的裝備目錄、展開後的配裝、食物、魔晶石候選）放在 `create()` 這一層，由同一份資料產生的所有 context 共用；快取的 key 都包含副本或職業，所以不會混用。

### 1.2 對拍涵蓋的範圍

（數字見第 4 節的實測結果）

- **常數**：`levelData`、`profiles`。
- **每個副本 × 每個職業**：
  - 部位、屬性名稱、同步上限；
  - 裝備目錄；
  - 每件裝備不鑲魔晶石時的同步結果；
  - 「要先通關才拿得到」的判斷；
  - TEA 底下每件裝備的來源分類；
  - 食物選單和副本預設食物。
- **每一套內建配裝**：
  - 原表食物；
  - 每個部位；
  - 參考值；
  - 整套草稿（含同步示例）；
  - 加總；
  - 魔晶石實際加值；
  - 不吃食物、選單前兩種食物各一次的：GCD、只算裝備的 GCD、單擊估算、含食物屬性、只算分數的快速路徑、食物封頂；
  - 暴擊、直擊、信念、技速／詠速、堅韌五項的「距上一階／下一階」數值和文字；
  - 暴擊率、直擊率文字；
  - 配裝碼的產生、讀回、驗證，以及壞魔晶石被擋下。
- **光武配點**：每個副本抽 3 套（騎士劍盾一定包含），目標是「這套自己的 GCD」和「快一檔」。
- **配到目標速度的路線**：TEA 的絕槍、白魔、龍騎，各 3 個目標：
  - 這套自己的 GCD（已達標）；
  - 快 0.03 秒；
  - 1.90 秒（做不到，會找最接近的）。

  比對的是主路線和較難的路線，包括是否達標、終點 GCD 和分數、每一步的部位／標題／說明／難度／可省略、每一步之後的 GCD 和分數、最快／最慢、卡住的部位、最接近的結果。測試也會確認「已達標」和「做不到」兩種情況真的出現過。
- **格式化字串**：
  - 「單擊傷害 ±x%・出手速度 ±x%」；
  - ±% 的正負號和四捨五入；
  - 千分位；
  - 百分比；
  - 「i660 → 同步 i475」；
  - 魔晶石名稱。
- **壞碼**：空字串、只有前綴、非法字元、內容不完整、超長。

## 2. 故意改壞，測試要抓到

每次只在 `bis-core.js` 改一個地方，跑對拍測試，跑完還原。7 種改法全部被抓到（結束碼 1），之後確認檔案已還原（`cmp` 相同）：

| 改壞的地方 | 第一個被抓到的檢查 |
|---|---|
| GCD 公式中間的 `floor` 改成 `round` | `ucob/MNK set 0 meal none tier s` |
| 同步時每個屬性多加 1 | `ucob/PLD assess(all gear)` |
| 食物上限多 1 | `ucob/PLD set 0 meal 46003 metrics` |
| 路線「分數差多少算平手」從 0.05% 改成 0.5% | `tea/GNB route 2.50` |
| ±% 文字的負號從全形「−」改成半形「-」 | `tea/GNB route text 2.47` |
| 「GCD 再快 0.01 秒」少一個「再」字 | `ucob/PLD set 0 meal none tier text s` |
| 騎士盾牌光武的次要屬性 21 改成 22 | `tea/PLD set 1 presetPiece 盾牌` |

## 3. 發現的問題（沒有修，列給後續）

1. **FRU 目標做不到時，路線要算兩分多鐘**：FRU 龍騎把目標設成 1.90 秒，單次路線搜尋要 127 秒，整組（主路線＋其他）要 133 秒。原因是 `routeSearch` 做不到目標時，會從最接近的 GCD 開始逐檔往回重跑完整搜尋（`bis-check.html:3672` 起）。v1 在頁面上是分段跑、不會卡死畫面，但使用者要等很久。核心照搬了這個行為，所以 v2 也一樣。
   - 建議：第 2 批之後另案處理，例如先用上下界估出可達的 GCD 範圍，只重跑一次。
   - 對拍測試因此沒有放 FRU 的路線案例，只用 TEA。
2. **`trialReference` 在 v1 裡永遠是 null**：28 處讀它，但沒有任何地方把它設成別的值，是舊功能留下的狀態。核心固定為 null，跟 v1 行為一致。第 1 批可以一併清掉。
3. **v1 切換副本／職業一次約 0.28 秒**（`switchContext` 會重畫整頁）。這不影響使用者，但讓對拍測試比較慢。

## 4. 驗證結果

- **對拍**：`node api/tests/bis-core-parity.test.mjs` 通過，結果是：
  > bis-core.js matches bis-check.html: 39358 checks, 7 duties x 21 jobs, 492 reference sets, 30 relic allocations, 9 routes (44.4 s).
  - 路線的 9 個案例裡，「已達標」「做得到」「做不到」三種情況都出現過，測試本身會檢查這一點。
- **`python tools/check.py`（全部測試＋組裝）**：通過。新測試自動被收集，在 check.py 裡跑了 42.4 秒（單項上限 180 秒）。其他 17 項照常通過，組裝 51 頁正常。
- **改壞要被抓到**：見第 2 節，7 種改法全部被抓到。
- **v1 沒動**：`git status` 只有三個新增檔案；`bis-check.html`、`assemble.py`、`tools/check.py` 都沒有改。
- **沒驗的**：
  - 沒開瀏覽器，因為這一批沒有頁面載入 `bis-core.js`；
  - FRU 和零式的路線不在對拍案例內（原因見第 3 節第 1 點）。零式路線還要頁面傳入候選清單（`pool`），v2 用到時要先補。
- **測試速度**：第一版對拍要 170 秒，太接近上限。改成在測試裡把 v1 切換副本時的整頁重畫換成空函式（只影響畫面，不影響計算），並沿用迴圈裡的路線結果來確認三種情況，降到 44 秒。改完重跑上面 7 種改壞，仍全部被抓到。

## 5. 第 1 批計畫：v1 改用 `bis-core.js`

站主定案第 (3) 項：替換前，v1 先改用共用計算檔，**單獨一批上線、觀察一段時間**。

### 5.1 目標

做完以後：

- `bis-check.html` 不再內嵌計算，改載入 `bis-core.js`；
- 畫面、文字、數字跟改之前一模一樣；
- 之後計算只有一份。

### 5.2 先凍結「改之前的答案」

第 1 批一改，v1 自己就變成呼叫核心，對拍測試會變成「自己跟自己比」，失去意義。所以要**先**留下改之前的答案：

1. 在第 1 批的第一個 commit，用現在的對拍測試骨架，從**未修改的** v1 產生一份「標準答案」：`api/tests/fixtures/bis-v1-golden.json`。內容是每一項檢查的名稱和結果的 SHA-256。估計約 4 萬項、2 MB 以內；只存雜湊，不存整份結果。
2. 新增 `api/tests/bis-v1-golden.test.mjs`：用改過的 v1 頁面（已經呼叫核心）重跑同一批檢查，每一項的雜湊都要等於標準答案。對不上時，印出是哪一項。
3. `bis-core-parity.test.mjs` 改成「核心 vs 標準答案」，持續看守核心本身。v2 頁面以後也用同一份標準答案。

標準答案只能在「確定要改數字」時重產。重產要寫原因，並在 commit 裡列出哪些項目變了。

### 5.3 v1 要改的地方

| 步驟 | 內容 |
|---|---|
| 1 | `bis-check.html` 在主 script 前加 `<script src="bis-core.js?v=1"></script>`。`assemble.py` 跟 `bis-icon-match.js` 一樣把它複製到輸出（`assemble.py:307` 旁邊）。`tools/check.py` 的 `EXPECTED` 加上 `bis-core.js`，組裝漏掉時會報錯 |
| 2 | 頁面開頭用自己的 JSON 區塊建立 `const core=BisCore.create({...})`；加一個 `pageCtx()`，把頁面狀態轉成 context：`dutyKey`、`gearJob`、`plan.pieces`、`activeCruiserMeal()`、`gcdOverride`、`goalMode`／`playerReference()`、`gearOptionsBySlot`、`routeExcluded()`。context 依這些值的指紋快取，狀態沒變就重用 |
| 3 | 純函式改成一行轉呼叫，名稱不變，畫面程式完全不用改。例如 `function assess(g,m){return pageCtx().assess(g,m)}`。先換不讀 `plan` 的（同步、魔晶石、食物、GCD、單擊、階段、來源分類、配裝碼），再換讀 `plan` 的（光武、路線） |
| 4 | 刪掉 v1 裡已經轉呼叫的原始函式本體，以及只有它們用到的資料常數（`profiles`、`cruiserMealData`、`verifiedDungeonGear` 等）。刪完 `bis-check.html` 約少 900 行 |
| 5 | 清掉從來沒被設過值的 `trialReference`（第 3 節第 2 點） |

`routeWithPieces`（暫時換掉 `plan.pieces`）在 v1 只有路線搜尋內部用；改成核心後，這個暫時替換只發生在核心自己的 context 裡，頁面上的 `plan` 不會被碰到。

### 5.4 驗收

- **自動**：
  - `python tools/check.py`：全部測試＋組裝；
  - 標準答案測試約 4 萬項全對。
- **瀏覽器（本機組裝後開 v1）**：
  - 抽 5 組副本＋職業：TEA 騎士、TEA 白魔、FRU 龍騎、UCOB 武僧、零式學者；
  - 改之前和改之後各存一份畫面文字（用 `get_page_text`），比對加總表、GCD、單擊、路線、推薦這幾區要相同；
  - 再看 console 沒有錯誤；
  - 手機 375 寬和桌機各截一張圖。
- **效能**：
  - 頁面載入時間、第一次路線計算時間，改之前和改之後各量 3 次，不能變慢超過 10%；
  - 核心多了一層 context，路線搜尋內部直接用核心函式，不經過轉呼叫。

### 5.5 上線與退回

- 單獨一個 commit（或一組只含這件事的 commit）上線，不跟其他功能混在一起。
- 觀察期建議一週：看站內回報和使用量統計裡 BiS 頁的錯誤。
- **退回**：還原這一批的 commit 即可。這一批不改任何儲存資料，也不改配裝碼格式，退回不會掉資料。`bis-core.js` 留在站上也沒有影響，因為沒有其他頁面載入它。

### 5.6 第 1 批的風險

1. **漏換**：某個畫面程式直接讀了被刪掉的常數，會在執行時才出錯。對策：刪除後跑完整的標準答案測試，並在瀏覽器抽測 5 組；`node --check` 抓不到這種錯。
2. **context 快取沒跟上狀態**：例如換食物後還在用舊的 context，數字就會錯。對策：指紋包含所有輸入；標準答案測試裡涵蓋「換食物」「換參考套」「換目標」的順序操作。
3. **快取版本號**：`bis-core.js?v=1` 之後每次改核心都要加一，不然使用者會拿到舊核心配新頁面。對策：`tools/check.py` 檢查頁面引用的版本號跟核心檔裡的 `VERSION` 一致。
4. **零式的路線候選（`pool`）** 來自 v1 的推薦清單（`gearOptionsBySlot`），核心沒有移植推薦演算法，只接受頁面傳進來的清單。v2 頁面要用零式路線時，得先把推薦演算法也移進核心；這不影響第 1 批（v1 照樣自己算推薦，再傳給核心）。
