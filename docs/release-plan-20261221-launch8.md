# launch8 整合計畫（2026-12-21）

> 只在本機整合，沒有 push、沒有部署。上線要等站主本人在規劃 session 打「核准」。
> 整合分支 `work/integration-launch8-20261221`，基底 build-src **8b3b184**（launch7 上線紀錄）。只有前端靜態檔，不動 Worker、不動 D1。

## 合了什麼

| 順序 | 分支（commit） | 合併 commit | 衝突 |
|---|---|---|---|
| 1 | `work/bis-sync-flaky-20261221`（8f0186d）：`bis-sync.local.mjs` 的 since 測試照 `updated>=since` 的規則比，不再假設只回刪除那一筆 | 32eef3c | 無 |
| 2 | bis-ocr `work/bis-near-bis-20261221`（d960e3c、**299d455**）：配裝比較「下一步」結論卡（取代「照差異升級」）、物品圖示載入失敗時改顯示格子的第一個字 | a7d40cc | 無 |
| 3 | bis-ocr `work/near-bis-speed-20261221`（**682568d**，整支，取代先前 cherry-pick 的 9fb981c）：9fb981c 光武修正、0a87abc 核心提速（全身製作裝 CPU×4 最慢 16→2.6 秒，對拍一致）、76f7ffc 3 秒提示測試、97df435 結論卡三個顯示問題、682568d「調光武配點」 | fc2b69e | 無 |

（先前的 91de8df／2e70d99 留在本機分支 `backup/launch8-before-speed-20261221`。）

## 驗證（fc2b69e，換成整支分支後全部重跑）

- check.py（BelowNormal、隱藏視窗，跑前確認沒有別的 check.py）：**通過，62 項測試**，排除 1 項（pool.local）。相關的：`bis-near-bis.test.mjs` 9.4 秒（原 52.7）、新的 `bis-route-meld.test.mjs` 4.7 秒、`bis-near-bis-ui.test.mjs` 37.8 秒、`bis-compare-ui.test.mjs` 69.1 秒、`bis-compare-equiv.test.mjs`、`bis-sources-ui.test.mjs`（圖示 404／慢的圖示）、`bis-sync.local.mjs` 都通過。
- 組裝對 main 2e36f07（launch7）：新增 0、修改 11（fc2b69e 重組後一樣；bis-check-legacy.html、bis-compare-photo.js、bis-compare.html、bis-compare.js、bis-core.js、bis-set.html、bis-set.js、bis-sources.html、bis-sources.js、bis-ui.js、build-info.json）。
- post_release（本機組裝站）：7/7。
- 預覽站（組好的 release，無頭 Chrome）截圖在共用筆記 `launch8-preview/`：
  1. 結論卡 1366：戰士，左邊半套零式＋製作裝、右邊 2.50 畢業 → 95.29% → 97.40%，照這套換 5 格。
  2. 結論卡 375：同上，「剩下差在這幾格」預設收起。
  3. 套用後：「已照這套換 5 格（95.29% → 97.40%）・復原」，焦點在「復原」；再算一次是「目前已經是今天能拿到的最好配置。」
  4. 復原後：卡片回到套用前（截圖和 1 逐位元組相同）。
  5. 算久時：騎士全身製作裝，先出 85.41% 和「正在算今天能做完的換法…」，約 3 秒後多一句「和目標差比較多時要算久一點（手機上可能十幾秒）…」。為了截到這一刻，截圖時把 Worker 的結果先扣住、拍完放行（只在預覽的瀏覽器裡，網站程式沒改）；算完是 85.41% → 90.33%、照這套換 11 格。
  6. 絕本：絕伊甸・忍者 → 「目前已經是今天能拿到的最好配置。（GCD 2.12 用這些裝備到不了。）」，另有「願意存神典石」選項。絕亞・騎士、絕龍詩・白魔是有方案（3 格、5 格）。
  7. 有光武的內建配裝（左，最強那套）→ 目標全身製作裝（右）：絕龍詩 MNK 3 格（換完比目標高 1.38%）、絕神兵 MNK 7 格（高 4.49%）；絕歐米茄 MNK、絕亞 SAM 顯示「已經比目標高」＋「只是 GCD 不同：你是 a，目標 b」。都沒有錯誤。
  8～9. 絕亞 PLD：左＝第二套內建、右＝最強內建。加神典石是 3 格（項鍊換裝、盾牌和武器「調光武配點」），套用後「目前已經是今天能拿到的最好配置。」，剩下只列 1 格（手鐲，舊零式），不再有「今天・製作」的項鍊、不再多出步驟。
  10. 絕亞 SAM 每套內建配裝（9 套）各當左邊、右邊分別是最強內建和全身製作，共 18 張卡：「調光武配點」的列（暴擊 +72／直擊 −1／信念 +47／技能速度 −118）、「已經比目標高」、「已經和目標一樣」、「換完比目標高 X%」都看過；套用調光武那套後是「已經是最好」。
  11. 「已經比目標高」375。
  - 全部卡片文字自動掃過：沒有「+-」「還差 0.00%」「剩下 0.00%」「算不出」；頁面沒有 JS 錯誤。
  - **修正前對照**（a7d40cc，`launch8-preview/before-9fb981c/`）：絕龍詩 MNK、絕歐米茄 MNK「這次算不出換法」；絕亞 PLD 套用後多出「盾牌／武器：重鑲」；絕亞 SAM「+-0.55%」「還差 0.00%」。
  - 1～6 換成整支分支後重拍，數字和前兩輪相同；4 和 1 仍逐位元組相同。5 的「算久一點」：提速後桌機 1 秒左右就算完，截圖照舊是把 Worker 結果扣住才拍到。
  - 沒看到：「維持 GCD」那種步驟，18 張卡裡沒有碰到，只靠 bis-ocr 的瀏覽器測試（1366／375）。

## 看到但不擋上線

- 手機 375：右邊固定的「我的配裝」抽屜把手會蓋住卡片清單右側一小塊（截圖 2「左戒」那列）。全站共用元件，不是這次的改動。
- 圖示載入失敗的備援只靠 `bis-sources-ui` 測試（404、慢的圖示），預覽站沒有另外造失敗的圖示來看。
- 沒有真手機（提速只在 CPU 降速下量過）；沒有登入狀態下看結論卡。

## 上線步驟（核准後）

1. `python tools/build_site.py <main worktree> --release`，dry run 應是上面 11 個檔。
2. commit（`Source: build-src@<SHA>`），build-src 快轉推送，再推 `HEAD:refs/heads/main`。
3. 輪詢 build-info.json，正式站 post_release，紀錄放 `docs/releases/`。
4. 回退：main 回到 **2e36f07**。

## 上線紀錄（站主 2026-12-21 在規劃 session 打「核准」）

- 重組對 main 2e36f07，乾跑是上面那 11 個檔（424 增、95 刪）。
- main **6d19a81**（`Source: build-src@976da94`），build-src 8b3b184→976da94 快轉。
- 推送後約 1 分鐘 build-info.json 換成 976da94；正式站 post_release **7/7**（`docs/releases/2026-12-21-976da94.json`）。
- 正式站 bis-compare.js 含「調光武配點」「已經比目標高」「換完比目標高」的行數和本機組裝一樣（6）。
- 回退：main 回到 **2e36f07**。
