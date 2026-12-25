# iPhone 真機驗收 — 2026-12-10

使用者確認 iPhone 16 Pro／Safari，iOS 27.2.1 為使用者回報，尚未由裝置核對。同一私人 Wi-Fi 已由使用者確認。

隔離後端與桌機入口已恢復，保留既有資料。新增 `app/integration/phone.serve.mjs` 可在私人 IPv4 提供短期 HTTPS 靜態產品與受限 Auth／REST 代理；私鑰僅位於權限受限的暫存目錄，不納入專案／證據。憑證下載只提供公開 CA，無 SMTP 管理或 Auth admin 代理。

已執行本機 CA 鏈驗證、產品頁與 Auth 設定讀取，以及 admin／非白名單拒絕檢查；桌機 Chromium 手機尺寸檢查確認 secure context、randomUUID 及無水平溢出。詳見 https-smoke.json、browser-smoke.json。這些均不是實體 Safari 驗收。

使用者明確選擇不安裝憑證，先保留真機驗收。已停止本輪 HTTPS 5443 與公開憑證下載 5080 listener；沒有在手機安裝或信任憑證。桌機入口 http://127.0.0.1:5192/winwin/core 繼續運作。之後須先有使用者接受的可信任 HTTPS 路徑，才能繼續真機流程；未建立公開 tunnel 或部署。
