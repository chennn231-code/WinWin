# 服務界線與 GitHub Pages 交付

實作服務時段、自主管理、下班延後提醒、休假暫停、未設定先不提醒，以及受邀者／承接者與希望完成時間的區分。提醒是站內展示，不含外部推播。

本機 1042 項測試通過；新增 20 項涵蓋半開區間、週末延後、固定時區、暫停、無效設定、精確本人與授權、未接受不可直接開始／完成，以及排程不會自動承接。

GitHub Pages 已啟用 Actions 發布，工作流程先跑測試再建置並部署。支援 `/WinWin/` 子路徑、SPA 404 fallback、真實的展示首頁 HTML、canonical、robots、sitemap。個案／表單頁在 JS 執行後設為 noindex，網站地圖只含公開介紹首頁。

Google 收錄不是部署成功的保證；網站所有權驗證與 Search Console 送出要求仍須另外完成，不能聲稱已收錄。參考：https://developers.google.com/search/docs/fundamentals/get-on-google

Claude 本輪複核暫未取得：桌面 AX 視窗可讀外框但輸入失敗，網頁版停在登入頁。保留複核請求，未將此寫成 Claude 已通過。
