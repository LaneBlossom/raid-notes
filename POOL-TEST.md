# 揪團後端｜本機驗收
這一版整理在 build-src 來源，不直接編輯 main 的生成頁，也沒有部署。要上線，先取得版主同意。

## 本機環境
```sh
# 原始碼 checkout
python3 assemble.py ../raid-notes-preview
# 在另一個終端機，從 api 目錄跑
npm ci
npx wrangler d1 execute raid-notes --local --persist-to .wrangler/pool-test --file schema.sql
npx wrangler dev --local --port 8787 --persist-to .wrangler/pool-test
# 在組裝輸出的資料夾，另開終端機
python3 -m http.server 8765
```
用 http://127.0.0.1:8765 開頁面。以獨立瀏覽器設定檔登入，不要使用正式同步碼。本機網址（localhost、127.x、*.localhost、區網）沒設後端時不會連任何 API，頁面會顯示「本機預覽未連後端」。先在瀏覽器 Console 設 `localStorage.setItem('raid-notes-api','http://127.0.0.1:8787')` 再重整，固定團、揪團、個人設定、筆記同步、分享、意見回饋和使用統計都會改連這個測試後端；接著到個人設定填遊戲 ID 和主職，等同步碼產生。一般揪團頁讀自己的群組；`pool.html?demo` 仍保留原本試用模式，假資料不匯入資料庫。

在另開的終端機，從 api 目錄執行 `node tests/pool.local.mjs`。測試會在本機測試資料庫建立假帳號及群組，不要把測試環境指往正式資料庫。

## 行為
- 群組資料沿用同步碼身分。群組上限 30 人，團主可移除成員、換加入碼和設定通知。
- 各群組的狀態、時間、職業順序和稱號分開；坐騎、圖騰、熟度、每週陪打與 Discord ID 跟個人帳號走。
- 同一團可以在同一天排不重疊的兩場。後端也會比對同一人其他群組與固定團已定案時間；凌晨延伸的時段跨日比對，不只比日期字串。
- 揪團畫面自動用裝置時區顯示和填寫，資料用台灣時間的日期與分鐘保存。週期時間欄仍以台灣週日界線分組，跨日會在時間上標示；台灣和日本沒有夏令時間。既有固定團編輯表單這次未改。
- Discord 新 Webhook 僅接受 discord.com 的 HTTPS webhook 格式，後端儲存，匯出資料不包含網址。定案會用成員自填的 Discord 使用者 ID 通知，沒有設定的群組仍可定案。沒有在正式 Discord 頻道試送。

## 版主說「上傳」之後
先確認兩個遠端分支沒有後續衝突。正式 D1 只跑新增揪團表的 `api/migrations/001_pool.sql`，不重建表、不搬入測試資料。部署 Worker 後，使用不含真實團員的測試群組做簡短驗證，再推組裝結果到 main、來源到 build-src。不要把同步碼、Webhook、測試資料庫或本機設定一起提交。
