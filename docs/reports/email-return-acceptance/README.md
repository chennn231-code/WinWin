# 驗證信與返回登入驗收

已與 Claude 共同檢查並修正預設驗證信返回流程

- 在建立 Auth SDK 前取出 signup/email 返回憑證並清除網址，不儲存返回的登入狀態
- 由真實 Auth 接受撤銷後才顯示「信箱已驗證，請使用密碼登入」；無法確認時使用中性提示
- 驗證完成停在密碼登入，未讀取工作區；撤銷後原 refresh token 無法續期
- 預設 implicit 流程、token_hash 流程與恢復密碼分開處理
- SDK 只在正確 callback、無 query 的 recovery 返回讀取網址登入資訊；混用 query/hash 與其他路徑不接受網址 session
- 恢復模式在 SDK 初始化前即限制為設定密碼，不先讀取工作區
- 過期或已使用連結提示可重新申請；先前已驗證者可直接使用密碼登入；已登入者仍可在工作區上方看見連結錯誤提示
- 重新寄送使用中性「會嘗試寄送」提示，不把不洩漏帳號狀態的回應當作投遞成功

驗證：1,160 項測試、88 個測試檔、TypeScript、展示與正式建置及整合產物通過

真實原 Supabase Auth 驗收使用獨立合成帳號，涵蓋首次 /verify、正確返回、撤銷、refresh token 拒絕續期、同一連結再次使用失敗、明確密碼登入、無效 token 與 recovery。恢復 SDK 初始化在 DOM 測試環境進行，並非實機 Safari

**外部郵件投遞尚未驗收**：本輪 generateLink 僅用於測試 Auth 返回，沒有寄送郵件。內建寄信尚受團隊成員地址與每小時額度限制，須由使用者提供可收信測試地址，再確認實際收到郵件與點擊返回。未開放公開註冊，未更動原帳號確認狀態或密碼

**iPhone 實機驗收依使用者要求暫緩**，等方便解鎖後再進行

正式入口：https://chennn231-code.github.io/WinWin/app/

展示入口：https://chennn231-code.github.io/WinWin/

驗收程式：`app/integration/cloudConfirmation.local.mjs`，管理金鑰僅由 stdin 傳入記憶體，不寫入程式、報告或 fixture
