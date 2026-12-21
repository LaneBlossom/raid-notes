# launch8 整合計畫（2026-12-21）

> 只在本機整合，沒有 push、沒有部署。上線要等站主本人在規劃 session 打「核准」。
> 整合分支 `work/integration-launch8-20261221`，基底 build-src **8b3b184**（launch7 上線紀錄）。只有前端靜態檔，不動 Worker、不動 D1。

## 合了什麼

| 順序 | 分支（commit） | 合併 commit | 衝突 |
|---|---|---|---|
| 1 | `work/bis-sync-flaky-20261221`（8f0186d）：`bis-sync.local.mjs` 的 since 測試照 `updated>=since` 的規則比，不再假設只回刪除那一筆 | 32eef3c | 無 |
| 2 | bis-ocr `work/bis-near-bis-20261221`（d960e3c、**299d455**）：配裝比較「下一步」結論卡（取代「照差異升級」）、物品圖示載入失敗時改顯示格子的第一個字 | a7d40cc | 無 |

## 驗證（a7d40cc）

- check.py（BelowNormal、隱藏視窗，跑前確認沒有別的 check.py）：**通過，61 項測試**，排除 1 項（pool.local）。相關的：`bis-near-bis.test.mjs` 63.6 秒、`bis-near-bis-ui.test.mjs` 37.7 秒、`bis-sources-ui.test.mjs`（圖示 404／慢的圖示）、`bis-sync.local.mjs` 都通過。
- 組裝對 main 2e36f07（launch7）：新增 0、修改 11（bis-check-legacy.html、bis-compare-photo.js、bis-compare.html、bis-compare.js、bis-core.js、bis-set.html、bis-set.js、bis-sources.html、bis-sources.js、bis-ui.js、build-info.json）。
- post_release（本機組裝站）：7/7。
- 預覽站（組好的 release，無頭 Chrome）截圖在共用筆記 `launch8-preview/`：
  1. 結論卡 1366：戰士，左邊半套零式＋製作裝、右邊 2.50 畢業 → 95.29% → 97.40%，照這套換 5 格。
  2. 結論卡 375：同上，「剩下差在這幾格」預設收起。
  3. 套用後：「已照這套換 5 格（95.29% → 97.40%）・復原」，焦點在「復原」；再算一次是「目前已經是今天能拿到的最好配置。」
  4. 復原後：卡片回到套用前（截圖和 1 逐位元組相同）。
  5. 算久時：騎士全身製作裝，先出 85.41% 和「正在算今天能做完的換法…」，約 3 秒後多一句「和目標差比較多時要算久一點（手機上可能十幾秒）…」。為了截到這一刻，截圖時把 Worker 的結果先扣住、拍完放行（只在預覽的瀏覽器裡，網站程式沒改）；算完是 85.41% → 90.33%、照這套換 11 格。
  6. 絕本：絕伊甸・忍者 → 「目前已經是今天能拿到的最好配置。（GCD 2.12 用這些裝備到不了。）」，另有「願意存神典石」選項。絕亞・騎士、絕龍詩・白魔是有方案（3 格、5 格）。
  - 全程頁面沒有 JS 錯誤。

## 看到但不擋上線

- 手機 375：右邊固定的「我的配裝」抽屜把手會蓋住卡片清單右側一小塊（截圖 2「左戒」那列）。全站共用元件，不是這次的改動。
- 圖示載入失敗的備援只靠 `bis-sources-ui` 測試（404、慢的圖示），預覽站沒有另外造失敗的圖示來看。
- 沒有真手機；沒有登入狀態下看結論卡。

## 上線步驟（核准後）

1. `python tools/build_site.py <main worktree> --release`，dry run 應是上面 11 個檔。
2. commit（`Source: build-src@<SHA>`），build-src 快轉推送，再推 `HEAD:refs/heads/main`。
3. 輪詢 build-info.json，正式站 post_release，紀錄放 `docs/releases/`。
4. 回退：main 回到 **2e36f07**。
