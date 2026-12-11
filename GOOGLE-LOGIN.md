# Google 選填綁定（本機測試版）
- 先用原同步碼登入，再綁定；選錯已綁過的 Google 或網站帳號時不會合併。
- 用 Google 復原同一個站內身分，不改同步碼、不改行事曆連結。只保存 Google 的穩定帳號識別碼及站內登入記錄的雜湊，不索取 Gmail 或頭像。
- Google 登入的裝置可登出；要解除綁定，先用同步碼登入。解除會使所有 Google 登入的裝置失效。
- 跨裝置只帶回本站已同步的資料。僅保存在瀏覽器的筆記不受影響，不會自動同步。
## 未上線。公開真實登入前
1. Google Auth Platform 建立 Web 應用程式 OAuth 用戶端；網站： https://laneblossom.github.io/raid-notes/ ，隱私說明使用同網站的 google-privacy.html。依 Google 主控台提示完成網域和品牌驗證。只需要 openid。
2. 正式授權回呼使用 https://raid-notes-api.laneblossom-dev.workers.dev/api/google/callback 。提供本機測試時，另建立測試用 OAuth 用戶端，使用 http://127.0.0.1:8787/api/google/callback 及本機網站 http://127.0.0.1:8765/ 。僅測試 Worker 設 GOOGLE_LOCAL_TEST=1，不可用於正式部署。
3. 設 GOOGLE_CLIENT_ID 為 Worker 設定、GOOGLE_CLIENT_SECRET 為 Worker 的 Secret，不要放 GitHub、網頁或聊天。D1 套用 api/migrations/005_google_auth.sql；網站、Worker、D1 均等站長同意上傳。沒有憑證時按鈕隱藏。
4. 用非正式測試帳號確認：綁定 → 另一個乾淨瀏覽器 Google 登入 → 同一身分 → 解除 → 已有 Google 工作階段失效；同步碼仍可用。
- 本機測試：node api/tests/google-auth.local.mjs（SQLite 記憶體資料庫、使用測試私鑰簽 token，無外部請求）。
