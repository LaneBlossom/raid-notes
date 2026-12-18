# 2026-12-20 發布計畫：第二批之後的小更新（launch2b）

> **草稿，還沒上線**。整合分支 `work/integration-launch2b-20261220`，從第二批整合分支的 1dea543 開出，只在本機做。
> **程式 HEAD：3edcd36**（合入 `work/bis-v2-375-sticky-20261220` 的 7e42f9d）。之後的 commit 只改這份計畫。push 時以分支最新的 commit 為準。
> **前提**：第二批（`docs/release-plan-20261220-launch2.md`，HEAD 1dea543）先上線，再發這個小更新。
> **只有網站，只有 bis-compare**：沒有 D1 遷移，Worker 不用部署，資料檔沒動。

## 範圍

| # | 合入 | 內容 |
|---|---|---|
| 1 | `work/bis-v2-375-sticky-20261220`（7e42f9d，從 ee1b4af 開出） | **配裝比較 375 寬固定區不再太高**：手機上固定在上方的只剩一行摘要、「左／右」切換鈕和這一邊的動作列（375×812 約 200–220px，展開與否都一樣）。完整比較表和「展開暴擊、直擊與面板值」移到頁面裡，往下展開，不再讓固定區比畫面還高；「縮成一行／展開摘要」拿掉。打開格子詳細時，那一格捲到固定區下方、底部面板上方。改 `bis-compare.html`、`bis-compare.js`，`tools/bis-compare-ui.test.mjs` 加測試。 |

合併：沒有衝突（3edcd36）。和 1dea543 比，只有上面 3 個檔變動。

## 驗證（2026-12-18，HEAD 3edcd36）

- **`python tools/check.py`**（低優先權）：全過，D1 一致、36 項測試（`bis-compare-ui.test.mjs` 含 7e42f9d 新加的測試）、組裝一次；排除 1 項（`pool.local.mjs`，同第二批）。
- 本機網站（`tools/build_site.py` 組出，build-src@3edcd36）、內建瀏覽器，`bis-compare.html` 左右都放「BiS 推薦配裝」，實際點擊操作：
  - **375 深色**（手機模擬含觸控）：固定區收起時 222px；按「展開暴擊、直擊與面板值」後捲到最下面，固定區仍是 222px（畫面一半是 406px），切換鈕和動作列都看得到，⇥ 沒被蓋住。打開「腳」格：那一格在 341–402px，固定區底 222px、面板頂 406px，完整露出；面板標題「腳・在看左邊」。按「關閉 ✕」關掉，再按「收起」，固定區仍是 222px。
  - **375 淺色**：同樣流程，固定區 202px（展開後捲到最下面也是），動作列看得到；「腳」格 341–402px，在固定區底 202px 和面板頂 406px 之間；點面板外面關掉。頁寬全程 375。
  - **1366 深色抽看**：版面和第二批一樣，動作在兩邊頭列，手機固定區不顯示；展開面板值正常往下展開。
  - 主控台都沒有錯誤。
  - 截圖：共用筆記 `integration-launch2-20261220/shots/launch2b-7e42f9d/`（`375-dark-expanded-pinned`、`375-dark-slot-sheet-row-visible`、`375-light-expanded-pinned`、`375-light-slot-sheet-row-visible`、`1366-dark-expanded`）。
- 沒驗：對 main 的乾跑（第二批還沒上線，等上線後以那時的 main 為基準跑）；1366 淺色；淺色「收起」後捲動中的高度（深色有驗，UI 測試兩種都涵蓋）。

## 上線

1. 確認第二批已上線，記下那時的 main SHA（填在下面「回退」）。
2. 在 build-src 乾淨的工作樹執行 `python tools/build_site.py <main 資料夾> --release`。
3. 乾跑預期：只有 `bis-compare.html`、`bis-compare.js` 改動（加上 `build-info.json` 等組裝本來就會變的檔），沒有新增、刪除；資料檔 `bis-data.*.json` 不變。不符就先停下來查。
4. commit 訊息最後一行寫 `Source: build-src@<SHA>`，然後 push。

### 上線後驗收（正式站，網址加 `?qa=1`）

- [ ] `tools/post_release.mjs` 全過。
- [ ] 手機寬 `bis-compare.html`（深色、淺色各一次）：兩邊放一套，展開面板值再往下捲，固定區不超過畫面一半，切換鈕和 ⇥⇤ 看得到、按得到；打開一格，那一格完整露在固定區和底部面板之間。
- [ ] 1366 寬 `bis-compare.html` 看一次，版面和第二批相同。

## 回退

- 網站：main 回到 **第二批上線後的 main**（SHA：**26e1f5a**，build-src 1dea543，2026-12-18 上線）。用 revert 這次的發布 commit，再 push。
- 沒有 D1、Worker、存檔格式或資料檔變動，不用處理後端。
