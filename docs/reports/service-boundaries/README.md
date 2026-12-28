# 服務界線與 GitHub Pages 交付

主展示網址：https://chennn231-code.github.io/WinWin/
保留網址：https://winwin-care-demo.m6rj56mqwj.chatgpt.site

## 已交付

本人依精確個案／Identity／Membership 保存服務日與班別。未確認時段不釋出站內提醒；下班與休息日延至下個服務時段，休假可暫停。服務時段不改變授權、期限、邀請或工作責任。尚未接受時明示「受邀者（尚未承接）」與「希望完成時間（尚未承諾）」，只有本人明確接受後才承接；未接受不能直接開始或完成。

此版為站內提醒排程展示，不含外部推播或持久化設定。模擬時間明確標示；重新整理後重置。產品制度與後端接續要求見 `docs/winwin/SERVICE_BOUNDARIES.md`。

## 驗收與發布

- 1042 項本機測試通過，新增 20 項服務界線測試。
- GitHub Actions run 52406449183 成功完成全套測試、Pages 建置與發布，功能來源提交 567b4d97c37f17270efefd87acc6cb88c8256fe2。
- 原 Sites 展示版 v3 發布成功，來源 ab99ca101b9924f76c1210f063fd6bc706df0394。
- 公開瀏覽器：護理人員自行保存平日 09:00–17:00，週五 20:00 延至週一 09:00；切回時段不會自動承接，按接受後才移出待接受提醒。320px 無水平溢出。
- Pages 的 `/WinWin/` 子路徑、導覽、個案子頁重整、圖片與 canonical 均已驗證。Google 介紹首頁有實際 HTML、HTTP 200、index,follow；個案頁設 noindex，sitemap 只含介紹首頁。
- CI 最初缺少獨立測試環境值，已在測試步驟加入 localhost 與虛構公開 fixture。後續發現既有重試測試等待競態：表單隱藏時沒有處理中按鈕，已改等待持續存在的導覽更新按鈕解除 busy/loading，保留原衝突與冪等斷言。沒有略過測試或改變產品行為。

## Google 狀態

Search Console 的 GitHub Pages 網址前置字元資源已通過 HTML 檔案所有權驗證；驗證檔必須保留。Sitemap 提交成功，但 Google 首次讀取回報「無法擷取／無法讀取」。獨立 HTTP 檢查為 200、有效 XML，所列首頁也是 200，沒有 noindex 或 X-Robots-Tag 阻擋。尚未確認 Google 後續重讀成功，不把提交成功當作擷取或收錄成功。

首頁要求建立索引已獲 Google 確認：「已將網址加入優先檢索佇列」。目前仍未編入索引；不保證立即可搜尋或排名。後續查看 Search Console 的讀取與索引狀態，不重複提交相同首頁要求。

參考：https://developers.google.com/search/docs/fundamentals/get-on-google

## Claude 複核

本輪桌面輸入連線失敗、網頁版需登入，未取得新複核。使用者已指示先完成發布，Claude 複核稍後補。接續應複核精確本人設定、下班不提醒、授權變動時的提醒投影、接受前後責任界線與手機操作。不得將獨立驗收寫成 Claude 已通過。
