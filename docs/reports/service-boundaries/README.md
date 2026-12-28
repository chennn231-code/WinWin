# 服務界線與 GitHub Pages 交付

實作服務時段、自主管理、下班延後提醒、休假暫停、未設定先不提醒，以及受邀者／承接者與希望完成時間的區分。提醒是站內展示，不含外部推播。

本機 1042 項測試通過；新增 20 項涵蓋半開區間、週末延後、固定時區、暫停、無效設定、精確本人與授權、未接受不可直接開始／完成，以及排程不會自動承接。

GitHub Pages 已啟用 Actions 發布，工作流程先跑測試再建置並部署。支援 `/WinWin/` 子路徑、SPA 404 fallback、真實的展示首頁 HTML、canonical、robots、sitemap。個案／表單頁在 JS 執行後設為 noindex，網站地圖只含公開介紹首頁。

Google 收錄不是部署成功的保證；網站所有權驗證與 Search Console 送出要求仍須另外完成，不能聲稱已收錄。參考：https://developers.google.com/search/docs/fundamentals/get-on-google

Claude 本輪複核暫未取得：桌面 AX 視窗可讀外框但輸入失敗，網頁版停在登入頁。保留複核請求，未將此寫成 Claude 已通過。

公開 Sites v2 已驗證：護理人員自行保存平日 09:00–17:00，週五 20:00 延至週一 09:00，恢復時段仍未自動接受，明確按下接受後移出待接受提醒。320px 無水平溢出；個案頁 robots 為 noindex。首次 GitHub CI 因缺少獨立測試環境值停止，已在測試步驟加入 localhost 與虛構公開 fixture，未把測試環境放入部署設定。

GitHub Actions 修正版已成功：run 52405249721 完成測試、Pages 建置與發布，提交 4ac8450390b3ac0547b5fdafc75d2edd1d328264。Google Search Console 網址前置字元資源已建立，公開驗證檔加入 app/public；驗證與網站地圖送出結果另行記錄。

Google 驗證檔版本的 CI 暴露既有重試測試的等待競態：表單隱藏時沒有「處理中」按鈕，測試可能在異步操作結束前檢查 sessionStorage。已改為等待持續存在的導覽更新按鈕解除 busy/loading，保留原有衝突與冪等斷言，不變更產品行為或跳過測試。
