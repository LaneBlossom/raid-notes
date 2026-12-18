# 發布計畫：2026-12-18 整合批

> **已於 2026-12-18 上線**（站主核准）。結果見文末「發布紀錄」。

## 範圍

| 合入 | 內容 | 碰到 |
|---|---|---|
| `work/css-share-plan-20261217`（5090cdf、ee1bdcb） | 31 個時間軸頁的共同樣式改成共用檔 `rn-timeline.css?v=<內容 hash>`；我的筆記、時間軸筆記入口也改連它，不再輸出 `rn-share-timeline.css`。M8S 7 張「看圖」截圖搬到 `img/m8s/fig/`。`tools/check.py` 加重複內嵌樣式、共用檔版本兩條檢查。 | 只有前端 |
| `work/groups-fix-20261217`（af05aac、27b17b5） | af05aac：固定團場次改用版本比對（舊頁面互相蓋掉場次 → 409 不覆蓋）；空位算缺人（不再顯示「8/8 人到齊」）；揪團和固定團的對話框 Enter、手機寬度、沒有建議時段的原因等。詳見 `docs/qa-groups-20261217.md`。<br>27b17b5：改團名帶版本，別人剛改過回 409；同一天第二場或時間重疊的場次回 400（只擋新加或改過的）；實穿配裝的職業名稱改成全站用的釤鐮客／蝰蛇劍士（以前這兩職存不進去）；共用的 `weekly_editor.js`「複製到」用鍵盤時方向鍵只選、按 Enter 才複製；固定團對話框捲動、手機團名、團隊頁「退出這團」、揪團偏好連點排隊等。 | Worker、`sched/`、`pool/`、`weekly_editor.js`；**不用 D1 遷移** |
| `work/share-s0-20261217`（3f5eca2） | 分享帶上頁面原本的筆記格式（`native`，私人筆記文字不存），日後可直接回到編輯器；分享列的招式名稱不再變成「時間軸」。 | **D1 遷移 016**、Worker、`rn_ui.py`、`rn-note-share.js` |
| 移除 11 種選不到的面板主題（站主 12/17 同意） | 刪掉 bushido、contrast、cyber、deepsea、fluffy、ink、island、journal、matcha、rgb、sakura 的樣式、SVG 背景，以及只有它們用到的特效動畫。這 11 種在組裝後的頁面已經選不到（舊的頁內主題切換由 `assemble.reskin()` 拿掉，站內選單只接受 future／pixel／crystal）。改的是 23 個時間軸來源頁的第一段 `<style>`，其他內容沒動。`rn-timeline.css` 從 221,876 bytes 降到 34,831 bytes（gzip 24,661 → 7,878）。 | 只有前端 |
| `work/guide-mine-20261218`（0c13283，站主 12/17 同意） | **導覽 A**：拿掉固定團、揪團、BiS 的逐步導覽（`rn-direct-guide.js/.css`）和首頁「功能導覽」區塊。示範入口改成各工具卡下方的次要連結：固定團示範團、揪團示範群組、BiS 操作影片、M8S 完成範例。舊的 `?tour=1` 網址照常打開頁面。固定團還沒確認過任何一場時，給團長一個三步清單；確認第一場後自動收起，也可以手動收起。M8S 導覽頁改名「M8S 範例筆記」，拿掉 8 步導覽。<br>**我的筆記 B**：側欄、首頁、管理頁讀同一份清單，數字一致，並依副本分組，最上面是「接著上次」。收藏移到「待轉換的收藏」，不算在筆記數裡。「＋開新筆記」等筆記第 3 批才開。 | 只有前端（`mynotes.py`、`rn_ui.py`、`sched/`、`pool/`、首頁、`guides.html`）；`api/` 沒動 |
| `work/necronx-redirect-20261218`（7f9d0c7；站主 12/17 回報極永恆黑暗筆記已匯入並存好） | 正式站的 `necronx.html` 改成轉址頁，會保留網址的 `?` 和 `#`，並設 noindex、canonical 指到 `necronx-blank.html`。<br>這台裝置只有舊頁（`necronxb-`）的資料時，先複製到新頁（`necronempty-`）再轉址：只補新頁沒有的鍵，不覆蓋，舊資料保留，並記下 `necronxb-moved`。<br>新舊兩頁都有資料時不轉址，改成顯示搬家說明，讓使用者下載舊的那份當備份檔，再到新頁「從備份復原」匯入。<br>首頁和 TEA 目錄拿掉「時間軸小抄」入口。我的筆記保留舊的鍵，顯示成「極永恆黑暗（舊版）」。 | 只有前端；build-src 的 `necronx.html` 留著，`necronx-blank` 由它產生 |

三條合併都沒有衝突；groups-fix 第三輪 27b17b5 之後再合入一次（3daed58），也沒有衝突。guide-mine 以 391a629 為基底，合入（55f510b）也沒有衝突。necronx-redirect 的基底比較舊（a8259b7），但合入（085dbf0）沒有衝突。BiS v2 第 0 批**不在這一批**。share-s0 沒有動到 note-share 的樣式連結，組裝後由 `timeline_css.py` 改連 `rn-timeline.css`。

## 相容性（新舊版同時在跑）

- **D1 016** 只加一個可為空的欄位 `note_shares.native`。舊 Worker 的 INSERT 有列出欄位名稱，所以不受影響；舊分享的 `native` 是 NULL，照舊顯示。
- **新 Worker ＋ 舊頁面**：
  - 分享時沒帶 `native`，照舊存。
  - 固定團沒帶 `base`，照舊接受；但寫入改成「讀到的那份沒被改過才寫」，被插隊時回 409，舊頁面會顯示一般的錯誤訊息。
  - 改團名沒帶 `base` 照舊接受。
  - 同一天第二場、時間重疊的場次，舊頁面也會被擋（回 400，顯示一般錯誤）；已經存在的舊場次不受影響。
- **新頁面 ＋ 舊 Worker**（例如 Worker 回退後）：
  - 舊 Worker 會忽略 `native` 和 `base`。
  - 新頁面只在回應帶有 `conf` 時才採用（`Array.isArray(r.conf)`），沒有就照舊。
  - 改團名的衝突檢查、同日場次的阻擋都會消失，回到舊行為。
  - 釤鐮客／蝰蛇劍士的實穿配裝又會存不進去（400）。
- **快取**：
  - `rn-note-share.js?v=9`（原本 v=8）。
  - `rn-timeline.css?v=ed55fb22`（刪主題前是 9a24a069），內容一改版本號就會跟著變。
  - 存著舊主題名的使用者，不管存在 `raid-notes-skin`，還是舊頁內切換寫進的 `raid-notes-theme`，都會落回 future，和刪之前一樣。
  - `rn-note-share.css?v=4` 不變。
  - `rn_ui.css?v=timeline7`（原本 timeline6）。
  - 新頁面不再引用 `rn-direct-guide.js`／`.css`，組裝也不再輸出這兩個檔；但發布時不會自動刪掉 main 上的舊檔。留著無害，還開著舊頁面的人照常載入；之後要清再單獨刪。
  - 固定團和揪團的程式都內嵌在頁面裡，跟著 HTML 更新。

## 發布前已驗（本機，2026-12-18，整合分支 3daed58）

- **`python tools/check.py`**：全過。D1 資料表一致、20 項測試（含 `note-share-native`、`team-conf-version`、`team-loot-jobs`）、組裝 51 頁；內嵌圖片放寬 0 頁；時間軸頁都連到共用檔，版本號和內容一致。
  - 重複樣式的暫時放寬只剩 bis／me／sched 那段 49 KB。合入 groups-fix 後這 3 頁仍各內嵌同一份（pool 是另一份 43 KB），所以先維持。
- **本機 D1（一次性 wrangler 4.173.1，資料放暫存資料夾）**：13/13。
  - 基礎表加上 001–016 依序套用，結果和 `schema.sql` 一致（42/42 個物件），`native` 欄位存在。
  - `wrangler dev` 起來後，`pool.local.mjs` 通過。
  - 透過 HTTP：帶 `native` 的分享成功，讀回時有 native、沒有私人筆記；不帶 `native` 的舊格式分享照常；`v:2` 的 native 回 400。
  - 改團名：第一次帶 base 成功；第二次帶舊的 base 回 409，團名維持第一次的。
  - 同一天排第二場回 400（「同一天只能排一場團練」），排在另一天回 200。
  - 釤鐮客、蝰蛇劍士的實穿配裝都存得進去（200）。
  - 有一次 wrangler 執行 016 時出現「fetch failed」（工具連線問題，不是 SQL 錯誤），重跑就通過。正式套用時如果遇到同樣的錯，先查欄位在不在再重試。
- **組裝後抽查（無頭 Chrome）**：16/16。
  - m1s、tea、necronx、note-share、timeline-notes：都載入 `rn-timeline.css`（482 條規則），頁面沒有再內嵌那段樣式，沒有失敗請求。
  - m8s、m8s-blank、m8s-tour：19 顆「看圖」，7 張圖都載入，尺寸正確。
  - 分享快照：m8s 73 列、m1s 74 列、tea 87 列，沒有一列被叫成「時間軸」。native 的列數和快照相同，也沒有私人筆記。
  - 固定團（`sched.html?demo`）：全員到時顯示「8/8 人到齊」；把 D4 移出團隊後，顯示「⚠ 缺 D4（空位） 7/8 人」。
  - weekly editor（`me.html?demo` →「平常能玩的時間」→ 週二）：「複製到」按方向鍵選到平日、週末、每天時，都沒有套用；按 Enter 才把時間複製到每天（2 個「不排時段」變成 0）。用滑鼠選「每天」會立刻複製。
  - 對照組：拿合併 27b17b5 之前的 3c7556d 跑同一組，「方向鍵不套用」那項會失敗（按第一下就套用平日，選不到每天）。
- **時間軸共用樣式的逐像素／計算後樣式比對**：見 `docs/perf-phase3-plan.md` 的「實作結果」。
- **刪除 11 種主題（a8259b7 之上，改前＝a8259b7 的組裝）**：
  - `check.py` 全過。
  - 舊主題名落回：localStorage 分別存 `raid-notes-skin=sakura`＋`theme=dark`、只存 `raid-notes-theme=bushido`（舊頁內切換的寫法）、`skin=rgb`＋`theme=ink` 三種情況。m1s、tea、首頁、me，桌機和手機改前改後的 `data-skin`、`data-theme`、body 背景和文字顏色都相同，時間軸頁一律是 future。
  - 計算後樣式：33 頁 × 桌機／手機＝66 組、83,720 個元素，65 組完全一致；m8s 手機有 8 個元素不同，重跑後是 0（和上一輪一樣是載入時間差）。
  - 截圖：m1s、m8s、tea × future／pixel／crystal × 淺／深 × 桌機／手機＝36 組，主題都有套用，沒有錯誤。有像素差的組合，最多差 5,238 像素（70/255），都在噪訊範圍內：同一份改前頁面拍兩次最多差 10,575 像素（85/255）。

- **導覽 A＋我的筆記 B（合入 0c13283 後，整合分支 55f510b）**：
  - `check.py` 全過，19 項測試（`tests-direct-coach.mjs` 隨導覽一起刪掉）。
  - 本機 D1：13/13，和上一輪同一組（`api/` 沒有改動）。
  - 回歸抽查：14/14（時間軸共用檔、m8s 看圖、分享列招式名稱、固定團 7/8、「複製到」鍵盤）。
  - 新增抽查：19/19。本機同時開 wrangler dev 和網站伺服器（`/api` 轉給 wrangler），用真的帳號測收藏。
    - 首頁沒有「功能導覽」區塊。工具卡的示範連結有 4 個：固定團示範團、揪團示範群組、BiS 操作影片、M8S 範例，都打得開，沒有錯誤。
    - 舊網址 `sched.html?demo&tour=1`、`pool.html?demo&tour=1`、`bis-check.html?tour=1` 都打得開，沒有載入舊導覽程式，也沒有導覽遮罩。
    - 我的筆記：放 4 份本機筆記（M1S、M8S 空白頁、M8S 版主頁、TEA）。首頁顯示「4 份」，依副本分成 TEA 1、M8S 2、M1S 1。側欄是「4 份」加同樣的分組和「接著上次」。管理頁是「4 份筆記・依副本分組」，分組相同。
    - 收藏：另一個帳號分享、這個帳號收藏之後，管理頁多出「待轉換的收藏（1）」，筆記數還是 4；首頁也還是 4。
    - 固定團：已確認過場次的團沒有清單。把場次清空後，團長看到「開始排第一場團練」三步（完成 2／3，目前在「確認第一場團練」）。按「收起」後消失，重新整理也不會再出現。
    - 整個過程沒有請求到不存在的檔案。

- **necronx 轉址（合入 7f9d0c7 後，整合分支 085dbf0）**：
  - `check.py` 全過（19 項測試、組裝 51 頁；時間軸共用檔檢查照常，`necronx.html` 不再是時間軸頁）。
  - 站內連結：組裝後所有 HTML、JS、JSON 都搜過，沒有任何頁面連到 `necronx.html`；唯一出現的地方是我的筆記的舊版筆記清單（刻意保留，讓舊筆記點得開，點了會經過轉址頁）。
  - 轉址三種情況（無頭 Chrome），9/9：
    1. 沒有舊資料：直接轉到 `necronx-blank.html?qa=1#st`，保留 `?` 和 `#`，沒有寫入任何搬移資料。
    2. 只有舊頁資料：`custom`、`mt` 照原值複製到 `necronempty-`，舊的鍵還在，並標記 `necronxb-moved`；轉到新頁後，新頁讀得到搬過來的減傷。之後再開舊網址，因為新頁已經有資料，就改顯示說明頁，不會覆蓋。
    3. 新舊都有：停在說明頁「極永恆黑暗 時間軸筆記搬家了」，不轉址，新頁資料沒被改。「下載舊的那份」產生的檔案是 `NECRONXB1:` 備份格式，內容是舊的減傷；新頁的復原功能認得這個代碼。
  - 我的筆記：只有舊鍵資料時，列成「EX 極永恆黑暗（舊版）」，連到 `necronx.html`，會經過轉址頁。
  - 觀察到但不影響資料：舊頁存的檢視角色（`necronxb-role=mt`）會被複製過去，但新頁打開時依網址 `#` 重設成全隊（`team`）。減傷、筆記內容不受影響。

## 上線順序：D1 016 → Worker → 網站

### 0. 發布前
1. 站主核准後，把 `work/integration-20261218` push 到 build-src（CI 會再跑一次 check）。
2. 記下回退點：
   ```
   cd api
   npx wrangler deployments list     # 目前 active 應該是 97f8481b-261e-493f-83e1-2d784ea04cba（12-17 發布）
   ```
   前端回退點是 main `962cc35`。

### 1. D1 遷移 016（要站主核准）
先確認還沒套過：
```
npx wrangler d1 execute raid-notes --remote --command "SELECT name FROM pragma_table_info('note_shares') WHERE name='native'"
```
沒有結果才執行：
```
npx wrangler d1 execute raid-notes --remote --file migrations/016_note_share_native.sql
```
再跑一次上面的查詢，應該回一列 `native`。這一步不影響目前上線的 Worker 和頁面。

### 2. 部署 Worker（要站主核准）
```
npx wrangler deploy
```
- 先用 `--dry-run` 確認綁定只有 `DB`（raid-notes）和 `DISCORD_CLIENT_ID`，並且 `keep_vars = true`。
- 部署後到後台確認變數還在。

### 3. 用測試帳號實測正式 Worker（前端還是舊版）
- [ ] 舊版頁面分享一份筆記：成功；讀回時沒有 `native`。
- [ ] 用 API 送一份帶 `native` 的分享：成功；讀回時有 native、沒有 `custom.notes`。測完撤下。
- [ ] 固定團：用測試帳號建一個團，確定一場後讀回，`conf` 正確。帶錯的 `base` 更新，回 409，場次沒變。
- [ ] 同一個團在同一天加第二場：回 400，原本那場還在。
- [ ] 改團名：帶舊的 `base` 回 409，團名沒變；不帶 `base` 照常改。
- [ ] 用釤鐮客、蝰蛇劍士的測試帳號存一份實穿配裝：回 200。
- [ ] 測完把團刪掉；沒有刪除方法的話，記下團的 id。
- [ ] `wrangler tail` 沒有例外或 5xx。

任何一項失敗就跳到「回退」。

### 4. 發布前端（要站主核准）
```
python tools/build_site.py ../raid-notes --release
```
在 main 的資料夾執行 `git status`，應該看到：
- 新增：`rn-timeline.css`、`img/m8s/fig/`（7 個檔）。
- 刪除：`rn-share-timeline.css`。
- 不會自動刪：`rn-direct-guide.js`、`rn-direct-guide.css`（新頁面已不引用，留著無害）。
- `necronx.html` 變成小的轉址頁（約 9 KB）。

**main 的 README 要手動改**（README 只在 main，組裝不會產生）：第 23 行「極永恆黑暗」那列的「時間軸小抄」連結改指 `necronx-blank.html`，改成：
```
| 極神 | 極永恆黑暗 | [空白筆記](https://laneblossom.github.io/raid-notes/necronx-blank.html)・[攻略整合](https://laneblossom.github.io/raid-notes/necronx-guide.html) |
```
和網站發布放在同一個 commit。
- 修改：所有時間軸頁、note-share、timeline-notes、sched、pool 等。

commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 5. 上線後驗收（正式站，用測試帳號；網址加 `?qa=1` 避免計入統計）
- [ ] `build-info.json` 的 commit 等於 build-src 的 SHA，而且 `dirty: false`。
- [ ] 時間軸頁（m1s、m8s、tea、任一絕本）載入 `rn-timeline.css?v=ed55fb22` 回 200；版面和上線前截圖相同（桌機、手機各看一次，淺色和深色各一次）。
- [ ] m8s「看圖」7 張都顯示，Network 裡 `img/m8s/fig/*.jpg` 回 200。
- [ ] 正式站已經沒有 `rn-share-timeline.css`（回 404），但沒有任何頁面還在請求它。
- [ ] 我的筆記、時間軸筆記入口、分享頁版面正常（它們也改用共用檔）。
- [ ] 分享一份 m8s 筆記：分享頁的招式名稱正確（不是「時間軸」）；這份分享在 D1 裡有 `native`。
- [ ] 固定團：確定場次後顯示真實人數，少人時顯示「⚠ 缺 …（空位）」；Discord 看板的文字也一樣。
- [ ] 兩個分頁同時改同一團的場次：後送的那邊顯示「別人剛改過這團的排程」，沒有蓋掉對方的場次。
- [ ] 兩個分頁同時改團名：後送的那邊跳提示「別人剛改過這團的團名或設定」，團名是先送的那個；改團名可以按 Enter 存、按 Esc 取消。
- [ ] 在同一天排第二場：被擋下，並顯示「同一天只能排一場團練」。
- [ ] 釤鐮客、蝰蛇劍士的實穿配裝存得進去，重新整理後還在。
- [ ] 個人設定「平常能玩的時間」、固定團「本團可參團時間」：「複製到」用鍵盤方向鍵選到「每天」不會先套用，按 Enter 才複製；用滑鼠選則立刻複製。
- [ ] 固定團頁捲到下面再打開對話框，對話框留在畫面上，頁面不會跳；團隊頁有「退出這團」，而且要確認兩次。
- [ ] 揪團：確認之後可以「改成不能來」；建立群組時按 Enter 會建立，不會取消。
- [ ] 手機 375 寬的固定團頁沒有橫向捲動。
- [ ] 開 `necronx.html`：沒有舊資料的瀏覽器直接轉到 `necronx-blank.html`，並保留 `?qa=1`。
- [ ] 首頁、TEA 的目錄沒有「時間軸小抄」；main 的 README 第 23 行指到 `necronx-blank.html`。
- [ ] 站長自己的瀏覽器（已經匯入過）開 `necronx.html`：看到的是說明頁或轉到新頁，新頁的筆記沒有被改動。
- [ ] 首頁沒有「功能導覽」區塊；工具卡下的 4 個示範連結都打得開。
- [ ] 舊網址 `sched.html?demo&tour=1`、`pool.html?demo&tour=1`、`bis-check.html?tour=1` 打得開，不會跳出導覽。
- [ ] 我的筆記：側欄、首頁、管理頁的筆記數相同，依副本分組；收藏在「待轉換的收藏」，不算在筆記數裡。
- [ ] 用測試帳號建一個新固定團：團長看到「開始排第一場團練」三步；確認第一場後自動收起；按「收起」後重新整理也不會再出現。
- [ ] 51 頁沒有失敗請求或主控台錯誤。

## 回退

| 狀況 | 做法 | 影響 |
|---|---|---|
| 前端有錯 | main 上 `git revert <發布提交>` 後 push（回到 962cc35 的內容） | 新 Worker 照收舊頁面；舊頁面又會連 `rn-share-timeline.css`，revert 會把這個檔放回來 |
| Worker 有錯 | `npx wrangler rollback <步驟 0 記下的 version id>` | 新頁面照常可用：`native`、`base` 會被忽略，固定團回到可能互蓋的舊行為；帶 native 存過的分享仍保留在 D1 |
| 兩邊都要退 | 先退前端，再退 Worker | D1 016 **不用退**：多一個可為空的欄位，舊 Worker 不讀它 |
| D1 016 套用失敗 | 不部署 Worker，停在這一步 | 舊 Worker 和舊頁面不受影響 |

不要對正式 D1 刪除 `native` 欄位：已經有分享存了資料，刪掉會遺失，而且舊程式也不需要刪。

## 沒驗的

- 正式 D1、正式 Worker、正式站（這批還沒發布）。
- 真機和 Safari。
- Discord 看板實際送出的文字（只跑了 Worker 單元測試）。
- 27b17b5 的其他畫面修正（固定團對話框捲動、手機團名、退出這團、揪團偏好連點排隊、群組管理連結）只在 group-qa 那邊驗過，這裡沒有逐項抽查。
- 兩個真人同時改固定團（只有單元測試和 QA 報告裡的重現）。
- 刪掉的 11 種主題沒有截圖比對：使用者選不到，刪除後也會落回 future。
- 導覽 A＋我的筆記 B 只在桌機 1280 寬抽查過，手機版面和鍵盤操作沒有另外檢查（看 guide-mine 那邊的驗收）。另外，有 `rn-notebook` 索引的多份筆記（同一個副本多份）要等筆記第 3 批才會寫入，這次只測了從各頁舊資料推出來的清單。
- 頁面裡還留著已經不會被呼叫的 `fxSpawn()` 特效程式（幾百 bytes），以及沒有被引用的 `themes.json`。這次沒動。

## 發布紀錄（2026-12-18）

- **build-src**：6fb92b7 → f4b216b（整合分支 fast-forward）。
- **D1 016**：套用前查 `native` 欄位不存在，套用後存在（1 列）。這次沒有遇到「fetch failed」。
- **Worker `raid-notes-api`**：回退點 `97f8481b-261e-493f-83e1-2d784ea04cba`（12-17 發布）→ 新版 `14082aa5-d1a3-4a97-9580-0d795e6b60c7`。dry-run 綁定只有 `DB`（raid-notes）和 `DISCORD_CLIENT_ID`，`keep_vars = true`。
- **Worker 實測（前端還是舊版時）**：16/16。新建測試帳號 `uWNB5PVBYXN`（ign「QA測試二」；12-17 那個帳號的同步碼沒有保存）：
  - 舊格式分享 200，讀回沒有 native；帶 native 的分享 200，讀回有 native、沒有私人筆記；native `v:2` 回 400；兩份都撤下（再開回 404）。
  - 測試團 `t443NPNJ2AD`：確定一場後讀回正確；帶舊的 base 回 409，場次沒變；同一天第二場回 400，原本那場還在。
  - 改團名：帶舊 base 回 409、團名維持；不帶 base 照常改。
  - 釤鐮客、蝰蛇劍士的實穿配裝都回 200。測完清空場次。
  - `wrangler tail` 抓到 18 筆，狀態只有 200／400／404／409，沒有例外或 5xx。
  - 沒有刪團、刪帳號的 API，測試帳號和測試團留在 D1。
- **前端**：main 962cc35 → d782828（作者 Raid Notes，`Source: build-src@f4b216b`）。新增 `rn-timeline.css`、`img/m8s/fig/`（7 檔），刪除 `rn-share-timeline.css`，修改 54 檔；README 第 23 行改指 `necronx-blank.html`。Pages 更新後 295 個檔案逐一和提交內容比對 SHA-256，全部相同。
- **上線後（無頭 Chrome、全新設定檔、全部 `?qa=1`）**：
  - `build-info.json` 的 commit 是 f4b216b，`dirty: false`。
  - 51 頁沒有失敗請求、例外或主控台錯誤；沒有任何頁面請求 `rn-share-timeline.css` 或 `rn-direct-guide.*`（直接開 `rn-share-timeline.css` 回 404）。
  - m1s、m8s、tea、dsr、note-share、timeline-notes 都載入 `rn-timeline.css?v=ed55fb22`（200，362 條規則）。
  - m8s 19 顆「看圖」，7 張圖都載入。
  - `necronx.html?qa=1#st` 轉到 `necronx-blank.html?qa=1#st`。
  - 首頁沒有「功能導覽」、沒有「時間軸小抄」、沒有連到 `necronx.html`；4 個示範連結都打得開。TEA 目錄也沒有「時間軸小抄」。
  - `sched.html?demo&tour=1`、`pool.html?demo&tour=1`、`bis-check.html?tour=1` 打得開，沒有導覽。
  - 固定團示範頁 375 寬沒有橫向捲動。首頁、m8s（桌機 1280、手機 390）、固定團（手機 375）截圖目視正常。
- **未驗證**：
  - 兩個分頁同時改場次／團名的畫面提示、揪團「改成不能來」、對話框捲動、「退出這團」。只驗了 Worker 回應。
  - 新固定團的三步清單、我的筆記數字和收藏（正式站要登入，只在本機驗過）。
  - 站長自己的瀏覽器開 `necronx.html` 的情況、Discord 看板文字、淺色主題截圖、真機和 Safari。
