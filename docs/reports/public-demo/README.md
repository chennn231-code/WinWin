# WinWin 公開展示版

目前對外網址：https://chennn231-code.github.io/WinWin/

以下為最初部署的歷史驗收；歷史站點識別資料見 deployment.json。

2026-12-28 已透過 Sites／Cloudflare 發布成功。此網址可直接繳交；後續可更新同一個 Site，不必更換連結。

## 展示範圍

- 保留目前 WinWin V2 展示介面、角色切換、照顧紀錄、常用選項及協作流程。
- 只使用虛構資料；互動狀態保留於當前頁面記憶體，重新整理後重置。不要輸入真實個資或照顧資料。
- 公開展示建置將所有非 `/v2/prototype` 路徑導回展示首頁，不啟動 Core、舊版登入、驗證回呼或實驗資料庫流程。
- 獨立 `vite.demo.config.ts` 不讀取本機環境檔，將 Supabase 設定明確留空。未上傳環境檔、測試帳密、私有 fixture 或原始日誌。
- 這不是正式照顧服務部署。V2 真實介面、外部寄信、正式資料庫、備份與實體 iPhone Safari 驗收仍按剩餘工作處理。

## 驗收

1022 項自動化測試通過（含新增 8 項公開展示隔離測試），TypeScript／Vite 展示建置通過。公開 HTTPS 首頁、個案導覽、個案子頁重整及 `/auth` 回到展示首頁均在瀏覽器驗證；393px 個案頁無水平溢出，品牌圖片正常載入。未把桌面手機尺寸當作實體 iPhone 驗收。

## 更新方式

在 `app/` 執行 `npm ci`、`npm run build:demo`。使用同一 Site ID 與 `.openai/hosting.json` 的靜態 SPA 設定。發布時將經檢查的 `src`、`engine`、套件與建置設定複製到隔離 Sites checkout；不複製 `.env*`、測試日誌或私有資料。隔離 checkout 的預設 build 應使用 `build:demo`。依 Sites source workflow 保存原始碼與建置封裝，再保存版本及發布到原 Site。公開程式修改同步 WinWin GitHub，Site 原始碼另由 Sites workflow 管理。
