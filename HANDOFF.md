# Raid Notes 交接說明（2026-12-11）

給接手的人（或 AI）：先讀完這份再動手。

## 基本規則（版主要求）
- 改完先給版主看預覽（截圖或本機網址），**版主說「上傳」才 push、才部署後端**。
- 版主用繁體中文溝通，回覆也用繁中。
- 介面不要用 emoji；說明文字越少越好，只留重點。
- 版主：繁中服 ST 騎士。GitHub 帳號 LaneBlossom。

## 網站與程式放在哪
| 東西 | 位置 |
|---|---|
| 網站（GitHub Pages） | https://laneblossom.github.io/raid-notes/ ，repo `LaneBlossom/raid-notes` 的 **main** 分支（全是組好的 HTML，不要直接改） |
| 原始檔 | 同一個 repo 的 **build-src** 分支（這份文件就在這裡） |
| 後端 API | Cloudflare Worker `raid-notes-api`：https://raid-notes-api.laneblossom-dev.workers.dev |
| 資料庫 | Cloudflare D1 `raid-notes`（id 寫在 `api/wrangler.toml`），帳號 laneblossom.dev@gmail.com |

建議把兩個分支各 clone 一份：
```
git clone -b build-src https://github.com/LaneBlossom/raid-notes work
git clone -b main      https://github.com/LaneBlossom/raid-notes raid-notes
```
輸出資料夾一定要在指令上指定（不給會報錯）；`W` 是 `assemble.py` 所在的資料夾，不用改。

## 怎麼產生網站
```
cd work
python3 build_blank.py   # 只有改到空白筆記／小抄引擎時才需要
python3 tools/check.py   # 一鍵檢查：所有 Node 測試＋組裝一次到暫存資料夾
python3 tools/build_site.py ../raid-notes --release   # 發布組裝：工作樹要乾淨，會寫 build-info.json
```
預覽可以用 `python3 tools/build_site.py <暫存資料夾>`（不加 --release，未提交改動會記在 build-info.json）。詳見 `docs/release-and-checks.md`。
然後到 raid-notes 資料夾 `python3 -m http.server 8765`，開 http://127.0.0.1:8765/ 預覽。
上傳：先把 work 的改動 commit 並 push 到 build-src，再用 `--release` 組裝；raid-notes 資料夾 commit 時，訊息最後一行加上組裝時印出的 `Source: build-src@<commit>`，再 push 到 main。

## 主要檔案
| 檔案 | 用途 |
|---|---|
| `sched/sched.html` | 團練喬時間（`sched.html`）＋ 個人設定（`me.html` 用同一份，`data-page="me"`）。`?demo` 是試用版假資料 |
| `pool/pool_main.html` | 揪團頁（`pool.html`）。**目前是預覽版，資料全是模擬的，存在 localStorage，還沒接後端** |
| `api/worker.js`、`api/schema.sql` | 後端（團隊、成員、時間、確定團練、Discord 看板與通知、行事曆訂閱 .ics） |
| `titles.py` | 稱號（條件、名稱、徽章），揪團／團練／個人設定共用 |
| `mywk.py` | 「我的這週」總表（團練＋揪團確定的場次） |
| `userchip.py` | 右上角使用者選單 |
| `mynotes.py` | 「我的筆記」選單、小抄的復原／放棄編輯 |
| `gnav.py` | 上方導覽列 |
| `img/jobs/`、`img/badges/` | 職業圖示、稱號徽章（DOT 畫的，96px webp） |
| `m8s.before-nav.html` | 所有時間軸小抄頁的共用模板 |

## 後端部署
- 用 Cloudflare 後台的線上編輯器：Workers → raid-notes-api → 編輯程式碼，把 `api/worker.js` 整份貼上 → 部署。
- 或用 wrangler：`cd api && npx wrangler deploy`（需要 Cloudflare 登入或 API token）。
- 資料表有變動時，要到 D1 主控台手動執行 SQL（例如之前加過 `ALTER TABLE teams ADD COLUMN deps TEXT NOT NULL DEFAULT '[]';`）。
- 本機測試：`cd api && npx wrangler dev --local --port 8787`，網頁在 localStorage 設 `raid-notes-api` = `http://127.0.0.1:8787` 就會連本機後端。本機網址沒設時一律不連後端（不會打到正式站），詳見 docs/release-and-checks.md 的「本機連後端」。

## 安全注意
- 每個人用「同步碼」登入，網頁上要遮起來，只在自己按「顯示」時才看得到。不要放進 repo 或截圖。
- Discord Webhook 網址只存在後端，前端拿不到。
- 版主帳號的同步碼、Cloudflare 登入都不要寫進任何檔案。

## 目前狀態（截至這份文件）
已上線：團練（列表→各團、平常時間、週／月顯示、確定團練、缺人處理、Discord 看板、行事曆訂閱）、個人設定（稱號最多 3 個、坦位偏好）、稱號徽章、淺色主題調整。

本機已做、**還沒上傳**的（在 build-src 最新 commit 裡）：
- 揪團頁：狀態（有空／今天不排／這週不排／暫停）、時間摘要＋大視窗編輯、熟度下拉、已有坐騎、圖騰數量、這週只陪打、每個群組自己的稱號、同一天可排兩場不重疊、「我的這週」總表、團主（不叫會長）。
- 首頁選單不換行修正。

## 接下來要做
1. **揪團接後端**（最重要）：建立／加入群組（加入碼、上限約 30 人、團主可踢人和換碼）、各群組的時間／狀態／補位順序／稱號、個人的坐騎進度、開團定案與確認、Discord 開團通知（可選填 Discord ID 來 @ 人）。排人在前端算，人多時每個位置只取分數最高的幾人。
2. 「我的這週」接真實資料（固定團的確定團練＋揪團定案場次）。
3. 「我的坐騎」完整清單頁（所有極本、圖騰）。
4. 極本清單缺 6.0 終焉、7.2 澤蕾妮雅的繁中名稱（等版主確認）。
5. 其他：網站快速導覽、貼文字自動辨識減傷軸、回報／建議信箱、筆記雲端同步、「版主做的其他工具」頁（ReFlo、Dressearch）、贊助按鈕（等版主給連結）。

### 繁中 7.3 空白筆記、新手導覽與前後端同步更新
- 用 assemble.py 建置；新站頁 m8s-tour.html、necronx-blank.html、seiryu-un.html、cloud-of-darkness-chaotic.html、forked-tower-blood.html 首次發布需一併新增到 Pages 的 main，不只是覆蓋既有頁。保持 GitHub 原本分支和部署順序，不發布未經同意的版本。
- 新的減傷文字匯入不傳資料，只在確認後追加本機減傷；M8 示範和正式頁的儲存鍵分開。即時多人共編尚未開放。
- extra_notes.py 從 cb/ 固定版本 Cactbot 資料組裝。力之塔和滅本的減傷欄以一個 8 人小隊為單位；分支時間只是參考。首頁的絕本仍按開放版本排序，Dancing Mad 標示國際服 7.51。
- 揪團群組上限 5 個副本；既有超量群組保留。Discord 看板已改用色塊，依照原流程部署後於看板下一次更新才生效。這批不需要 D1 新欄位。

### 下一批待發布：手機揪團與分團時間
- 發布新版 Worker 前，先在既有 raid-notes D1 只套用尚未執行的 008_team_member_availability.sql。它新增固定團成員的獨立週時段／單日請假及帳號全站出團狀態；既有單日例外保留在原本加入的固定團內。007 已在線上，不要手動重跑。
- 先驗證手動與邀請連結加入新群組、群組管理只對團主顯示、帳號時段與各團互不覆寫、指定日期請假和取消。相機掃碼有本機合成影像測試，手機瀏覽器實機需在 HTTPS 下測。jsQR 1.4.0 隨 me.html 內嵌，授權附在頁面原始碼。整批不需新增公開頁面。
- 這批沒有改 Google 帳號功能，仍維持停用。開團通知會列待確認名字，只有已綁定且在群組開啟通知的人會被提及；Webhook 建議放只限團員可見的頻道。

### 個人筆記同步（本機測試版）
- 正式發布前驗證 008 已存在，再套用新的 009_personal_notes.sql。先發布 Worker，再發布網站；不要重跑舊 SQL 或以實際帳號測試上傳。
- 使用既有同步碼，登入後自動同步；只有尚未綁定帳號的舊瀏覽器筆記，需要在「我的筆記 → 筆記同步」確認一次。資料依帳號與筆記分隔，兩邊都有改動時保留原版，附可匯入的 JSON 備份。只同步文字、減傷與自訂內容，圖片仍在原裝置。示範頁不啟用。

### BiS 的版本與零式層級
- 繁中服目前版本以官方更新筆記為準；頁首分開標示伺服器版本與實際適用層級。
- 繁中服 M9～M12 開放時，另外新增該層的各職業 BiS、資料來源及分裝規則，依團隊所選零式層級套用。M5～M8 留作舊層查詢，不把原套裝或團隊配置覆蓋成新層。


### 揪團一飯時段
- 正式發布順序：先套用 D1 migration 010_pool_session_duration.sql，再部署 Worker，確認場次 API 傳回 duration，最後上傳 Pages。舊場次／舊版送出的請求保留 120 分鐘，新版建議從 30 分鐘起。
- 本機已驗證：23:30 的一飯建議、僅有完整共同時段才能加長、既有 120 分鐘場次不變、跨日撞團以及相鄰場次可定案。
