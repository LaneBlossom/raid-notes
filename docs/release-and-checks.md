# 一鍵檢查與發布來源紀錄

## 一鍵檢查

```
python tools/check.py              # 全部：Node 測試＋組裝一次到暫存資料夾（約 35 秒）
python tools/check.py --no-build   # 只跑測試（約 10 秒），結果標「部分完成」
python tools/check.py --keep       # 保留組裝輸出，路徑會印出來
cd api && npm test                 # 等同 python tools/check.py
```

- 測試自動收集：`tests-*.mjs`、`api/tests/*.test.mjs`、`api/tests/*.local.mjs`、`tools/*.test.mjs`。新加的測試照這些檔名放就會被跑到，不用登記。
- 排除清單在 `tools/check.py` 的 `EXCLUDED`，每一項都要寫原因。目前只排除 `api/tests/pool.local.mjs`：它打的是 `wrangler dev --local --port 8787` 的真 HTTP，發布前要手動開本機 Worker 再跑。
- 其他 `*.local.mjs` 是在 Node 裡直接載入 `worker.js`，用 `node:sqlite` 的記憶體資料庫，不需要任何憑證或服務，所以會跑。需要 Node 22.13 以上。
- 判定：任何一項失敗、逾時、一項都沒收集到、組裝失敗或組裝輸出缺少必要頁面，就算失敗（結束碼 1）。
- 組裝輸出放在系統暫存資料夾，跑完就刪。

## CI

`.github/workflows/check.yml`：push 或 PR 到 `build-src` 時，在 Ubuntu（Node 24、Python 3.12、時區 Asia/Taipei）跑 `python tools/check.py`。不需要任何密鑰，也不部署、不寫 main。也可以在 Actions 頁手動執行。

## 發布組裝與來源紀錄

```
python tools/build_site.py <輸出資料夾>            # 預覽；未提交改動會記在 build-info.json
python tools/build_site.py <輸出資料夾> --release  # 發布；工作樹不乾淨就拒絕
```

- `assemble.py` 現在一定要給輸出資料夾；`build_site.py` 另外拒絕輸出到原始碼資料夾裡面。
- 組裝成功後，輸出資料夾會有 `build-info.json`：

```json
{
  "format": 1,
  "source": {"repo": "LaneBlossom/raid-notes", "commit": "<build-src 的完整 SHA>", "branch": "build-src", "dirty": false, "changed_files": 0},
  "release": true,
  "built_at": "2026-12-17T02:58:03Z",
  "builder": "tools/build_site.py"
}
```

- 正式站上可以直接開 `https://laneblossom.github.io/raid-notes/build-info.json` 查目前是哪個版本。只有這一個檔會因為來源不同而變，頁面本身不加東西，所以 main 的差異不會變多。
- main 的提交訊息最後一行加上組裝時印出的那一行：

```
Publish <這次的內容>

Source: build-src@<完整 SHA>
```

- 要回退時：看 main 上一個提交的 `Source:`，`git switch --detach <那個 SHA>` 後重新組裝，或直接 revert main 那個提交。

## 發布順序（不變）

1. build-src 改動 commit、`python tools/check.py` 全過、push 到 build-src（CI 會再跑一次）。
2. `python tools/build_site.py ../raid-notes --release`（`../raid-notes` 是 main 的 clone）。
3. 在 main 的資料夾 commit（帶 `Source:` 行），版主同意後 push。

## D1 資料表（schema.sql 和 migrations）

- 正式 D1 的實際來源是 `api/migrations/NNN_*.sql`，依編號套用。
- `api/schema-baseline.sql`：遷移 001 開始前的資料表（取自 2cf2e09），凍結不改。
- `api/schema.sql`：**自動產生**＝基礎表依序套完全部 migrations 的結果，給本機測試和全新建庫用。不要手改，也不要對正式 D1 執行。
- 改資料表的步驟：新增下一個編號的 migration → `python tools/d1_schema.py --write` → `python tools/check.py`。
- `tools/check.py` 會自動比對；忘了重新產生、手改 schema.sql、遷移編號跳號或重複，都會失敗。
- 比對只在記憶體裡的 SQLite 跑，不碰本機或正式 D1。比對的是 SQLite 存下的完整建表語句（含 CHECK、預設值、欄位順序、索引、檢視、觸發器）。

## 本機連後端（raid-notes-api）

- 所有呼叫 API 的前端程式（sched/me/bis、pool、頂端使用者選單、我的這週、筆記同步、筆記分享、意見回饋、使用統計）都用同一段 `/*rn-api-root*/` 判斷後端位址，`api/tests/api-root.test.mjs` 會檢查各處一字不差、沒有別處寫死正式 API。
- 規則：有設 localStorage 的 `raid-notes-api` 就用它（結尾斜線會去掉）；本機網址（localhost、127.x、*.localhost、[::1]、10.x／192.168.x／172.16–31.x 區網、file://）沒設時不連任何後端；其他網址（正式站）連正式 API。
- 本機沒設時：固定團／個人設定／BiS 改用示範資料並顯示「本機預覽未連後端」；揪團顯示同樣的提示和示範群組連結；筆記同步、分享、意見回饋會顯示沒有送出；使用統計完全不送。
- 連自己的 wrangler：`cd api && npx wrangler dev --local --port <埠>`（網頁的來源，例如 `http://127.0.0.1:8765`，要同時在 `api/worker.js` 的 `ORIGINS` 和 `api/usage-summary.js` 的 `origins` 裡；用別的網頁埠時，只在自己的暫存副本兩處都加，漏了後者使用統計會回 403），然後在網頁的 Console 執行 `localStorage.setItem('raid-notes-api','http://127.0.0.1:<埠>')` 再重整。取消：`localStorage.removeItem('raid-notes-api')`。
- 管理後台的 `rn-stats-admin.js` 不在此列（本機固定打 8765）。

## 組裝後的全站檢查

- 每個輸出 HTML 都要有網站圖示（`img/brand/favicon`）和全站 logo（`img/brand/rn-logo.png`），少一頁就失敗。
- 2026-12-17 曾因注入步驟早於 `rn_ui.install`，漏掉 6 頁；`google-privacy.html` 因為原始檔沒有 `<head>` 只拿到 logo、沒拿到網站圖示。
- 內嵌圖片（data URI）有上限：PNG／JPEG／GIF／WebP 的 base64 一張不能超過 4 KB，其他 data URI（例如面板主題的 SVG 背景）一個不能超過 128 KB。大圖請放 `img/` 底下的獨立檔案，用 `<img src>` 引用；不在首屏的加 `loading="lazy"` 和 `width`／`height`。
- 暫時放寬的頁面列在 `tools/check.py` 的 `DATA_URI_ALLOW`，每一項要寫原因。2026-12-17 M8S 的 7 張截圖搬到 `img/m8s/fig/` 之後清單已清空。
- 同一段 20 KB 以上的 `<style>` 內嵌在 3 頁以上就失敗，要做成共用檔。暫時放寬的列在 `SHARED_STYLE_ALLOW`（目前沒有）。
- 時間軸頁（31 頁）共同的樣式在組裝最後一步由 `timeline_css.py` 換成共用檔 `rn-timeline.css?v=<內容 hash>`，來源是 `m8s.html` 的第一段 `<style>`；改時間軸樣式就改 `m8s.html`，版本號會自動變。某頁的樣式開頭和共用內容不同時組裝會失敗。我的筆記、時間軸筆記入口也連同一個檔。檢查會確認每個時間軸頁都連到它、`?v=` 等於內容 hash、頁面裡沒有再內嵌那段樣式。
- 固定團系列的大段樣式也在組裝最後一步由 `sched_css.py` 換成共用檔：sched、me、bis 三頁連 `rn-sched.css?v=<內容 hash>`（來源是 `sched/sched.html` 第一段 `<style>` 加上 titles.py、mywk.py 的樣式），pool 連 `rn-pool.css?v=<內容 hash>`（來源是 `pool/pool_main.html` 的 `<style>`）。三頁組出來的內容不一致、找不到或出現在清單外的頁面，組裝就失敗；check.py 會核對每頁的 `?v=` 和檔案內容。bis-check.html 不在這裡處理。
- 頁面裡寫死的 `img/...` 路徑都要在輸出裡真的有檔案；新增圖片資料夾時，記得在 `assemble.py` 加複製那一行。
- 2026-12-17 絕亞三頁（tea、tea-blank、tea-guide）的 base64 圖片搬到 `img/tea/`（`fig/` 影片截圖、`icons/` 狀態圖示、`guide/` 重繪圖），檔案是原本的位元組，沒有重新壓縮。這三頁的 HTML 就是來源：`tea/build.py`、`tea/build_guide.py`、`tea/stpaths.py` 已經不能在本機重跑，只同步改成輸出路徑。
