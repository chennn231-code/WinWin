# WinWin UI／UX 獨立複核

保留 Claude 完成的原始 logo、奶油白／深綠排版、工作優先順序、三項加「更多」導覽、兩欄桌面與相對字級。沒有重做設計，沒有新增資料庫功能。

## 本機檢查

- 70 個測試檔、979 項通過：`codex-unit.log`，exit 0。
- TypeScript 與 build：`codex-build.log`，exit 0。
- 收合表單補強：既有 recovery 測試改為先展開表單再送出，並斷言版本衝突與輸入無效後仍展開、草稿保留。17 項通過：`codex-disclosure-tests.log`，exit 0。
- 16 組真實本機 Auth／Core 瀏覽器回歸：`../uiux-20261225/acceptance-resumed.log` 與相鄰 results.json，exit 0。收合表單與慢網路流程通過；這次受測 acceptance 腳本與 Claude 的最終版本一致。
- 重派腳本另增加純鍵盤驗證：登入頁跳轉真的聚焦到主要內容；「更多」可以展開、選時間軸、收合並捲到目標。

首次重派執行在 fixture 階段收到本機 API「JWT issued at future」，未進入介面流程。核對主機、Auth、資料庫時間相同後，只重啟隔離 PostgREST 再跑，不重設資料或放寬驗證。失敗紀錄保留於 `codex-reassignment.log`；重試結果見 `codex-reassignment-retry.log`。

`codex-tested.sha256` 對應來源與驗收檔案，原始日誌／截圖留在本機。公開版僅發布原始碼、可讀摘要與相對路徑雜湊；排除本機操作資訊、憑證、原始瀏覽器輸出與封裝包。

## 版面證據的範圍

Claude 提供的同環境 Linux Chrome 虛構 fixture 量測，在 390 寬時：接受工作底部 632px，完成工作底部 832px；管理者頁面 3185px，短於同 fixture 修改前 4609px。這些是 Claude 的版面量測，不冒稱本機重新量出的數字。

本機真實流程的頁面以長標題與長姓名驗證重排，尺寸模擬仍不能取代實體 Safari。實體 iPhone、讀屏、外部 SMTP 與正式部署仍有待各自驗收。

最終重派重試 5 組 PASS，exit 0。登入跳轉與更多選單鍵盤斷言通過；200% 字級斷言與重排通過，沒有頁面錯誤。受測 runtime 與單元／帳號回歸相同，只有驗收腳本新增上述斷言。

## 最後複核與腳本可攜性

Claude 已依來源雜湊、日誌、腳本與截圖複核本機最後驗收通過，沒有 UI 必修項目；未獨立重跑 Docker。補充指出桌機全頁截圖有重複擷取現象，因此本機 `owner-reflow-1365.png` 不作視覺證據；DOM 重排、無水平溢出與鍵盤斷言仍有效，桌機設計截圖另採 Claude 同版 fixture。實體 Safari 與讀屏未驗收。

三支本機瀏覽器驗收腳本移除寫死的工作站路徑，改為必須設定 `WINWIN_PLAYWRIGHT_MODULE`。已各實際啟動一次確認缺少設定時 exit 2、給出說明，且於測試資料建立前結束；語法檢查通過。這是驗收工具設定清理，runtime 未改，不把前述完整回歸宣稱為修改後腳本的重新完整執行。

最後測試檔修改後 TypeScript 再跑通過，exit 0（`codex-typecheck-final.log`）。資料庫時間相關的 API 啟動問題保留為正式部署前的已知環境問題，不以重啟當作根因修正。

GitHub 儲存庫已改名為 `chennn231-code/WinWin`，保留原公開設定與既有歷史。公開版文件已遮蔽本機路徑、私網位址與內部對話連結；舊提交仍可包含先前版本，未強制推送或改寫歷史。

## Playwright 載入預檢補強

三支腳本現在都在讀取本機服務狀態、建立 evidence 目錄或測試帳號前實際載入 Playwright，並確認 Chromium launcher 可用。測試了未設定、檔案不存在、模組語法錯誤、缺少 launcher 四種設定，共 12 項全數 exit 2，沒有 fixture 輸出；錯誤訊息不包含設定的完整路徑。三支語法檢查均通過。此輪未重跑完整 16 組／5 組流程；那些證據仍對應先前腳本版本，應用 runtime 與資料庫未改。

兩份舊交付摘要的工作站磁碟路徑改為專案根目錄相對表示。V2 邀請升級另有設計契約草稿，尚未實作，不能列為已驗收功能。
