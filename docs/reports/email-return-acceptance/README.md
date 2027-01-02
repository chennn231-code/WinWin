# 驗證信與返回登入驗收

最新範圍：第二輪密碼重設與重新登入流程通過一組驗收，包含實際收信、有效恢復返回、完整重設與登出、明確密碼登入，以及登入後身分查詢。人工畫面確認與伺服器核對已完成對應

本輪實際採用完整重設與重新登入路徑；原訂「不改密碼、直接取消」沒有執行，不列為通過。同一封連結重用的完整畫面驗收也未完成。第一輪的人工回報及未解決的歷史對應狀態保留，不用第二輪結果回寫歷史

公開證據採匿名功能驗收結果，不公開收件地址、UID、session ID、原始日誌、事件時間序列、JWT、密碼或管理金鑰。程式未代為輸入或更新真實帳號密碼

## 恢復限制的獨立功能驗收

`app/integration/cloudRecoveryBoundary.local.mjs` 在原正式 Supabase 專案使用既有、已確認的合成帳號，取得 otp 恢復登入後，驗證以下 RPC 都被 `WINWIN_PASSWORD_SIGNIN_REQUIRED` 拒絕：

- `winwin_get_own_identity`
- `winwin_enroll_current_account`

此測試不寄信、不更改密碼、不使用真實使用者 session；只有固定失敗代碼可輸出，登出無錯誤才記 PASS。金鑰與合成測試識別資料由 stdin 傳入記憶體，僅限手動執行，不加入 CI

只實測上述兩個 RPC，不把它當成所有 RPC、Storage 或 Realtime 的逐項驗收。還原、搬移專案或改動平台設定後應重跑。測試會留下合成登入與稽核紀錄，不能稱為資料完全未變

## 取消恢復與重用的獨立功能驗收

`app/integration/cloudRecoveryCancel.local.mjs` 使用既有已確認合成帳號，在原 Supabase Auth 取得一次性恢復連結但不寄信，再以實際 SDK、CoreSession 與 callback helper 在 DOM 環境驗證：

- 恢復狀態可設定密碼，但不呼叫密碼更新
- 與取消按鈕相同的控制器方法執行後為未登入，本機 session 與恢復標記已清除
- SDK 已移除 callback 網址中的憑證；canonical 路徑由測試程式自行設定，不當成正式畫面驗證
- 原 refresh token 以明確的失效錯誤碼被拒，不把斷線或限流當成通過
- 同一連結返回 `otp_expired` 且沒有新 tokens
- 原合成密碼仍可登入；全程沒有呼叫受保護 repository

結果見 [recovery-cancel-reuse-functional-results.json](recovery-cancel-reuse-functional-results.json)。SDK 登出及資源清理後才輸出 PASS。這不包含實際收信、正式頁面按鈕點擊或實體 Safari 操作，且會留下合成登入及稽核紀錄

## 發布與裝置範圍

1,160 項既有測試、88 個測試檔與 TypeScript 驗證持續適用。新合成雲端測試結果見 recovery-boundary-results.json；目前已觀察 iPhone Safari 的一般登入工作區，但未完成個案操作、鍵盤操作等完整實機驗收

首次註冊驗證信、非團隊信箱收信、真實信件的取消與同連結重用，以及完整手機操作仍不得列為全部通過。公開註冊持續暫停，請使用虛構資料

正式入口：https://chennn231-code.github.io/WinWin/app/

展示入口：https://chennn231-code.github.io/WinWin/

第二輪最新結果以 synchronized-recovery-r2-results.json 為準；其他報告保留各自當時的範圍與歷史結果

已備妥合成個案、兩個問題與待接受邀請；這是 API 準備，不能列為手機建立個案通過。實機操作請依 [受邀者單次操作卡](../core-v3-database/IPHONE_SAFARI_RUN_CARD.md)，本人方便後再寄一封新信並開始
