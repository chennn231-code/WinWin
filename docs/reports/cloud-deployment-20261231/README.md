# 原 Supabase 專案正式接線與發布驗收

原 care-continuity-mvp 已恢復 ACTIVE_HEALTHY，PostgreSQL 17.6。既有六份 migration 與版本庫前六份完全對應；未建立新專案、變更方案、seed、reset、repair 或更新 vault

## 備份與資料保留

官方 CLI 分別取得 public／Auth／migration 的結構、資料與角色備份，另補齊 CLI 預設略過的 Auth 版本紀錄。完整內容加密封存，金鑰分開私下保存，不上傳 GitHub

從完整加密備份還原到隔離 PostgreSQL 副本，38 張表資料指紋及 39 個物件的擁有者、ACL、RLS 全部一致。其後僅在副本試套 27 份待更新 migration，既有資料及六份原 migration 行保持不變

確認雲端資料仍與備份一致後，以官方 CLI `db push --project-ref … --skip-vault --yes` 套用相同 27 份更新。雲端現共 33 份 migration；部署後再次核對原 38 表及舊 migration 行，全部保持不變

## 真實雲端 Auth／API

另建立三個合成測試帳號，透過真正的 Auth 密碼登入與正式前端同一 repository 驗收，沒有借用原帳號或個案

- V3 精確條款、本人同意後授權、接受重試
- 自願回覆只新增一筆收據，不建立工作或解決問題
- B 婉拒不填原因 → 管理者重派 C → C 明確接受、開始、完成，問題仍待確認
- 提問者另行確認解決；已解決不可新增回覆，既有收據仍可重試
- 停止協作後立即無法讀取或回覆

帳密、私有 fixture、測試 session、原資料、備份及金鑰皆未公開。測試帳號由管理 API 明確標為已確認，只代表真實 Auth／API 驗收，**不代表驗證信已成功投遞**

## 網站發布分流

共同與 Claude 確認：原 `/WinWin/` 展示首頁保留，獨立正式驗收入口 `/WinWin/app/` 使用真實資料庫，限使用虛構個案

兩份獨立建置合為一份 Pages artifact；只有正式建置取得既有 publishable key，拒絕管理金鑰。正式區 noindex、不加入 sitemap；展示 artifact 掃描確認不含正式 URL 或金鑰

固定登入／callback 產生實體 HTML，動態個案路徑由根 404 僅保留符合 UUID 格式的路徑再還原，不轉送 query／fragment；callback 不經展示頁轉送。正式站返回展示的連結指向原首頁

本機 1148 項測試／87 檔、展示與正式兩份建置及合成 artifact 通過。Claude 已完成發布與路由複核，轉址期間停止展示頁渲染，以及精確插入根 404 腳本的修正均已補上。使用者已明確同意驗收期間暫停公開註冊及限縮返回網址，設定已套用並核對。GitHub Pages run [53095224449](https://github.com/chennn231-code/WinWin/actions/runs/53095224449) build／deploy 成功，正式入口已開啟：[正式驗收入口](https://chennn231-code.github.io/WinWin/app/)；原 [展示首頁](https://chennn231-code.github.io/WinWin/) 保留

實際 HTTPS 檢查：正式入口、core、callback 與 callback.html 均 HTTP 200，使用正式資產並有 noindex；展示首頁仍正常。桌面瀏覽器確認無效合成 callback 會清除參數並顯示錯誤，UUID 個案路徑經 404 還原及重新整理後保留，錯誤正式網址會丟棄 query／fragment 回正式登入頁

Auth 政策套用後，三個既有合成帳號仍能登入並讀取工作區，新註冊請求實際回覆 `signup_disabled`。郵件確認保持開啟，密碼與登入時效原設定不變；返回白名單僅保留精確正式 callback。登入資料私下提供，不公開到 GitHub

實體 iPhone Safari 依使用者安排暫緩：已讀取 iPhone 鏡像的 Mac Touch ID 鎖定畫面，未操作實體 Safari、不以桌面或尺寸測試代替。仍待外部驗證信投遞驗收。尚未設定自訂 SMTP，不將 API 驗收當作寄信成功；實機步驟沿用 `docs/reports/core-v3-database/IPHONE_SAFARI_CHECKLIST.md`


2027-01-02 後續狀態：一個測試信箱已完成實際收信、密碼重設與重新登入，見[信件返回驗收](../email-return-acceptance/README.md)；合成帳號取消／重用另有 Auth＋DOM 功能證據，不能視為真實信件操作或實機通過。首次註冊驗證信、其他信箱投遞及完整手機操作仍待驗
