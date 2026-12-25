# WinWin｜Claude 複核與修正

此輪接續 [13:21 本機驗收](../resumed-20261225/README.md)。Claude 桌面連線已恢復，已對上一輪 source／diff／雜湊與審閱包獨立核對，並在隔離副本重跑 961 項測試、TypeScript 與 build。它依腳本、日誌及截圖複核真實重派／手機模擬／鍵盤流程通過，未獨立重跑本機 Docker 驗收。

## 退回項目與修正

Claude 在臨時副本重現：首次發布已保存但回應中斷後，若重試遇登入撤銷／權限不足，舊程式會刪除尚未確認的 operation key；同一瀏覽器工作階段恢復存取並再送相同內容時，可能取得新 key 而重複寫入。

修正後：首次即收到明確拒絕仍清除 key；沿用不確定舊 key 時，登入／權限／帳號資格錯誤會清空受保護畫面與 retry 提案，但保留僅含雜湊及 UUID 的 key。恢復存取後相同內容須先明確確認原操作，仍沿用原 key。依既有 receipt-first 契約，確切 CONFLICT 的清理行為保留。沒有改 migration、授權或責任模型。

同時修正四個非阻擋改善：

- 衝突後再次提交時，焦點回到原衝突訊息，不再無聲忽略。
- `WINWIN_INVALID_INPUT` 使用修正內容的提示並保留記憶體草稿；失權仍清空內容。
- 明確更新／重新讀取成功後，焦點落在個案標題；失敗則落在錯誤訊息。
- 兩支真實瀏覽器驗收腳本必須收到自身 Vite 子行程的 ready URL 才開始讀取前端，避免誤測已占用 5192 的舊服務。

## 驗證

新增 7 項測試於 `coreMutationRecovery.test.tsx`：三種拒絕重試後的恢復存取流程、確切 conflict 清理、無效輸入草稿與提示、重複衝突時焦點、明確重新讀取後標題焦點。原測試未刪減。

| 檢查 | 本輪結果 |
| --- | --- |
| 修改前 recovery tests | 12 項中 6 失敗／6 通過，行為斷言失敗，exit 1；`before.log` |
| 修改後針對性測試 | recovery 12／reassignment 10 全部通過；`after.log` |
| 全套測試 | 68 檔／968 項通過，exit 0；`unit.log` |
| TypeScript、build | 通過，exit 0；`typecheck.log`、`build.log` |
| 真實重派／手機模擬／純鍵盤 | 5 組 PASS，exit 0；`reassignment.log`、`reassignment/results.json`。另驗證手動更新後焦點在 H2 |
| 16 組真實 Auth／Core 瀏覽器回歸 | 16 組 PASS，exit 0；`acceptance.log`、`acceptance/results.json` |

`pre-change/` 保存此輪修改前檔案，`changes.patch` 是相對上一輪交付的差異，`hashes.sha256` 是本輪六個變更檔（含補測新增檔）的雜湊。上一個審閱包及歷史日誌保留，不覆寫成新成果。

## 複核與外部條件

Claude 已複核通過，沒有必修項目；它獨立重跑 68 檔／968 項、TypeScript／build，核對五檔雜湊與修改前 6 項行為失敗，並在臨時副本加測連續拒絕、未知碼、換身分、無效內容修正與首次載入焦點。真實環境結果仍屬依 Codex 證據複核。

使用者已提供 iPhone 16 Pro、Safari、系統版本 27.2.1（依使用者回報），尚缺手機可連入的可信任 HTTPS 網址。實體手機、外部寄信與正式部署未驗收；讀屏也未驗收。不得把桌面 Chrome 觸控／尺寸模擬寫成實體 Safari 通過。

唯讀預檢見 `device-preflight.json`、`smtp-preflight.json`：本機沒有 adb；目前執行環境未注入 SMTP 設定，沒有寄送外部郵件。正式部署仍缺具體目標環境與 callback 等設定；不把本機通過宣稱為正式發布完成。

## 複核後補測

正式加入未知 WINWIN 錯誤碼、連續兩次拒絕與重新進入後仍用原 key／一筆寫入、同分頁換 Identity 使用新 key、INVALID_INPUT 直接修改再送出、新載入不搶焦點，以及 CoreApp → CoreSession 實際 15 秒授權輪詢兩次後保留同一個輸入元素／草稿／焦點。均為 jsdom 與模擬後端測試，未宣稱真實全域登出後跨未確認 key 的端到端流程已驗收。

補測後為 69 檔／974 項，exit 0（`supplement-unit.log`）；TypeScript exit 0（`supplement-typecheck.log`）。沒有修改 runtime 或 E2E 腳本，因此上列最後版的真實 5 組與 16 組驗收仍適用。`reviewed-runtime-hashes.sha256` 保存 Claude 已複核的原五檔 manifest；其中測試檔後續增加案例，兩個 runtime 與兩支 E2E 腳本的雜湊保持相同。原 `unit.log` 仍保存 968 項時的輸出，沒有覆寫。

下一階段只有[婉拒／收回提案](../../winwin/WINWIN_ACTION_DECLINE_WITHDRAW_PROPOSAL_2026-12-25.md)，尚未新增 migration 或變更已同意條款；待使用者決定具體規則。

## Claude 最終補測複核與產品提案審查

Claude 已在隔離副本獨立重跑補測後的 69 檔／974 項與 TypeScript，全部通過；確認實際 CoreApp／CoreSession 輪詢與四個 runtime／E2E 檔雜湊不變。它對初版提案要求補上結束後能否派回同一人，以及利用既有接受邀請流程保留 Membership 的 V2 升級方式；已修訂，初版另存 `decline-proposal-before-peer-review.md`。這是產品草案審查，非新功能驗收。

本輪新審閱包為 `winwin-local-review-v2.tar.gz`，檔案清單與封裝雜湊見 `review-inventory.json`／`review-package.json`。來源、測試與本機證據採明列目錄／副檔名篩選，沒有包含 .env、node_modules、.vite 或使用者憑證；解包逐檔比對清單成功。舊包 SHA-256 仍為 `962f235d59f8ea0a210424b4b5e72becc1f3c5ed1abd1cc8432c5ccc9865baec`。

Claude 再次唯讀審查修訂提案後，確認文字可交使用者決定，沒有阻擋問題，29 個 migration 未變；其追加的四組候選／直接 API／原因投影／V1-V2 相容驗收條件已寫入提案。未執行產品擴權。
