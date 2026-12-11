# Discord 連結：版主設定
此功能只用 Discord 的 `identify` 權限帶入使用者 ID，不替代網站同步碼，不讀信箱、伺服器清單或訊息，也不改 Webhook。

1. 在 [Discord Developer Portal](https://discord.com/developers/applications) 建立「Raid Notes」應用程式。
2. 在該應用程式的 OAuth2 → Redirects 加入並儲存：
   `https://raid-notes-api.laneblossom-dev.workers.dev/api/pool/discord/callback`
3. 取得 Application ID，設為 Worker 的 `DISCORD_CLIENT_ID`。用 S256 PKCE 交換授權碼，不把密鑰放前端或 repo。如果該應用程式要求密鑰，使用 Worker secret `DISCORD_CLIENT_SECRET`，勿經聊天轉傳。
4. 版主確認上傳後，在正式 D1 套用 `api/migrations/002_discord_link.sql`、部署 Worker 再發佈 Pages。先用自己的 Discord 帳號試一次連結與取消，確認個人設定有顯示，無須向正式 Discord 頻道發測試訊息。

未設 Application ID 時仍可手填 ID。帳號連結後，各組的 @ 通知仍要各自開啟。要解開關聯可清空個人設定的 ID 並儲存。
