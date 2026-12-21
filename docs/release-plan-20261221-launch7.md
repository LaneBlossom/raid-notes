# launch7 整合計畫（2026-12-21）

> **只在本機整合，沒有 push、沒有部署。** 上線要站主本人在規劃 session 打「核准」。
> 整合分支 `work/integration-launch7-20261221`，基底 build-src **8b89402**（launch6 上線後）。

## 合了什麼

| 順序 | 分支（commit） | 合併 commit | 衝突 |
|---|---|---|---|
| 1 | ui-ux `work/sched-week-editor-20261220`（cae3799、0f1cb7c、144f86b；0f1cb7c 已在基底） | 415e040 | 無 |
| 2 | ui-ux `work/build-actions-row-20261221`（58bbad1） | 5f13932 | `bis-compare.js` 的「⋯」選單：launch6 加的「複製短連結」（登入才有）、「也存到這個帳號」（另一個帳號的配裝才有）做成圖示按鈕，條件不變，短字「短連結」「存到帳號」 |
| 3 | notes `work/card-mitigation-20261219`（42c9b73） | （自動） | 無 |
| 4 | bis-ocr `work/bis-sources-full-20261220`（**e765f9a**，含 bis-own-presets 到 9a5a4a1） | 60aa2b0 | 都是兩邊各加：`assemble.py`／`asset_version.py` 同時列 `bis-own.js`、`bis-sync.js`，保留 `s/` 轉址（bis-sources.html 改走共用頁面迴圈）；`check.py` 兩邊的 CI 略過和 EXPECTED 合併；`bis-compare.js` 取 e765f9a 的 export 和推薦說明，抽屜列同時保留同步標籤和來源標籤 |
| 5 | bis-ocr `work/ocr-friend-fix-20261221`（cb08d9c） | 33acd68 | 只有 `check.py` 各加一行。`bis-compare.js` 自動合併；核對過 e765f9a 沒動搜尋，cb08d9c 的 `searchKey`／注音 composition 處理完整在 |

bis-own 資料用 e765f9a 打包的版本（group-qa 引擎 4 重算後另外更新）。

## 驗證（33acd68）

- check.py（BelowNormal、背景）：**通過，59 項測試**，排除 1 項（pool.local）；team-conf-version.local 在新基底通過。`bis-ocr-friend.test.mjs` 0.1 秒：本機沒有朋友的截圖，測試自己 SKIP。
- 組裝對 main cfb7bc9：新增 21（bis-own.js＋7 個 bis-own/*.json、bis-sources.js、rn-card-mit.js／.css、10 張 img/tea/skills/*.png）、修改 22。
- post_release（本機組裝站）：7/7。
- 預覽站看過：配裝來源頁（絕亞・騎士，沒有失敗請求、沒有橫向捲動）、TEA 攻略 P3 ST 一圖流（技能圖示 22 張都載入）、個人設定每週時間（展開一天就是可拖的時間條）、配裝比較右邊預設是本站建議。截圖在共用筆記 `launch7-preview/`。

- bis-ocr 確認 e765f9a、cb08d9c 都是分支最新，之後沒有新 commit；依它的要求另外跑：`extract-shot-engine.mjs --check`（一致）、`bis-search-key.test.mjs`（ok）、`bis-compare-equiv.test.mjs`（ok，1366／375）、`bis-ocr-friend.test.mjs --dir <ocr-friend-fix worktree>/.ocr-runs/friend-20261221`（**ok**：截切圖對上圖示、整窗的腿是信條禦敵馬褲、注音找得到信條）。另外沒有 `.ocr-runs/samples/crop-720.png`，舊樣本定位那一項略過。

## 擋上線

- **「⋯」圖示排登入後超出抽屜**：帳號乙看帳號甲的配裝（7 顆）按鈕總寬 508px，選單內寬 357px，「存到帳號」和「刪除」被切掉，抽屜出現橫向捲軸。自己的配裝登入後 6 顆，約 406px，也超出。58bbad1 的 touch_targets 只測沒登入的 5 顆，所以沒抓到。已交給 ui-ux 決定設計（站主定過「一排」和「兩個複製加短字」），並請補登入後的測試。

## 不擋上線、請相關 session 看

- 配裝來源頁 絕亞・騎士 的盾「女王之堅毅」圖示是空的（bis-ocr）。

## 上線（站主核准後）

網站只有前端（沒有 D1、Worker 變更）：重組對 main、乾跑、commit `Source: build-src@<sha>`、推 build-src（快轉）再推 main、等 build-info、正式站 post_release、寫紀錄。回退：main cfb7bc9。
