# WinWin 暫停與接續檢查點

此檢查點已於 13:21 接續執行；最新成果、阻擋與下次起點見 [接續報告](../resumed-20261225/README.md)。以下保留當時暫停狀態。

暫停：2026-12-25 11:40（Asia/Taipei）。使用者因 Claude 用量僅剩 11%，要求現在先收尾，1 小時 41 分鐘後繼續。此時沒有執行中的驗收指令；Docker 與五個本機隔離服務保持運作。不要現在再呼叫 Claude 或繼續實作。

已建立此裝置上的單次接續排程：2026-12-25 13:21:10（Asia/Taipei），狀態 ACTIVE，automation id `122569e8-752a-4491-a583-1f43d9607f93`。執行依賴此 Mac 與 Codex 可用；此為本機排程，不是電腦關閉時仍可執行的雲端工作。

## 本輪已完成

- Docker Desktop 已啟動，daemon 版本 29.6.2。Docker socket 需要 exec 的 sandbox escalation；使用者已授權本機 Docker 與虛構資料驗收，不需再次詢問同一動作。
- `/private/tmp/winwin-release-final-20261209` 原設定資料夾不存在，但同名五個停止容器與 postgres volume 尚存。用 `prepareReleaseEnvironment()` 補回設定／模板／migration 副本，再以 `docker start` 啟動原容器。沒有刪除、重設或重建資料卷。沒有在恢復前建立備份或紀錄原筆數，不能聲稱已做這兩項檢查。
- 既有 `release.acceptance.mjs`：16 組 PASS，exit 0。涵蓋真實本機 SMTP、獨立帳號、Core lifecycle、撤權、重試、恢復／全域登出、手機尺寸慢網路與 72 小時展示保全。證據：`acceptance.log`、`acceptance/results.json` 與截圖。
- `release.facts.mjs`：5 組 PASS，exit 0。證據：`facts.log`、`care-facts.json`。
- 原有 29 個 migration manifest 檢查通過：`migrations.log`。
- 本輪所有輸出寫入新目錄，未刻意覆寫 12/09 歷史證據。沒有建立執行前舊證據雜湊基準，因此不能將現在雜湊當成執行前保全證明。

## 正在處理但未通過

新腳本：`app/integration/release.reassignment.mjs`。只新增此檔，尚未改本輪 runtime。

測試使用真實本機 Auth／SMTP／PostgreSQL、三個獨立帳號 A/B/C。API 建立 fixture；登入、B 接受／開始、A 撤權等受測畫面操作使用 Tab／Enter／鍵盤輸入，沒有 click/fill/selectOption 驅動流程。已通過 B 接受並開始 → A 撤權 → B 畫面清除與 API 拒絕，舊週期接受／開始／結束歷史保留。

第一跑 exit 1：重新載入 A 畫面後，`getByLabel('新的承接者', {exact:true})` 等待逾時。`reassignment/failure-0.txt` 明確包含重新指派表單、空白提示及 A/C 候選人；先檢查 accessible name／locator 是否包含 select 的 option 文字，不要誤判表單不存在。可合理修正 label 語意或測試定位，但須保留必須明選的實際行為驗收。

尚未跑到：鍵盤明選 C、未選 0 requests、成功回應遺失後相同 idempotency retry、C 接受／開始／完成、逐欄比對 B 舊歷史、問題仍 OPEN、320/390/768/1365 reflow／200% 文字／focus。這些不能宣稱通過。

執行方式（在 repo root；需 Docker/local socket 權限）：

```sh
node app/integration/release.reassignment.mjs
```

腳本預設輸出本輪 `reassignment/`；重跑前保留第一跑失敗證據，可改 `WINWIN_REASSIGNMENT_EVIDENCE` 到新子目錄。避免重複啟動 5192 前端；此時先前腳本已關閉其 Vite。驗收腳本保存新測試帳號於隔離 DB，不清除舊資料。

## Claude 協作

對話：https://claude.ai/chat/269cfef4-7b85-3a7f-81c1-59b616363322

使用者已授權讀取 Claude 畫面、傳送 WinWin 摘要及分工。Claude 僅唯讀盤點／審查，不同時編輯專案。本輪分工訊息已送達，Claude 在 11:35 左右回覆完整審查。

Claude 本輪獨立在隔離副本核對上一輪測試補強及 hash，重跑 949 tests 通過。它不能直接重跑我們的 Docker 結果；最終須標明是依本機證據複核。

操作注意：CUA 偶有延遲／舊視窗，發送前重新 getApp/getAXState，確認目前是 WinWin 對話；不要在另一個競賽專案送訊息。前一段 getApp(Docker) 曾工具逾時很久，但現在 Docker 已啟動，不必再次嘗試啟動。Native UI 用 CUA；開發驗收腳本使用 Playwright。

## Claude 指出的防漏與剩餘工作

1. UI 重派驗收補強：B 先接受並開始；至少 A/C 兩個候選；C 新週期 version 1、接受／開始時間不可沿用；B 舊歷史逐欄不變；問題與 followups 不因工作完成改變；回應遺失重試僅一個後繼週期。
2. 補驗 B 不按更新時，15 秒授權輪詢（容許 22 秒）會清除內容；C 不能看到 CareNeed／成員／重新指派／問題確認表單。
3. 手機目前新腳本僅 viewport，後續補觸控／行動裝置模擬、320/390、44px 按鈕、長姓名／標題；不能宣稱 iPhone／Safari 或實體手機通過。
4. 記錄保存後焦點位置，真實驗證焦點是否掉回頁首；收集 console/page errors 與非預期 HTTP 4xx/5xx，與刻意中斷分開。
5. 獨立重現的待修 bug：手動重新讀取後過時的 retry ref 可能在下一次讀取失敗時復活；回應遺失後重新讀取，再提交相同內容會默默重用舊 operation key，顯示已保存卻沒有新增；版本衝突清空草稿且重試一直沿用舊版。應作「失敗與重試安全」切片，先補重現測試再修，不能直接取消去重造成重複寫入。
6. telemetry 的 `collaboration.ts` 仍用舊 RPC 名稱分類，case details／care facts 被算為 workspace。可本機修正及測試。
7. README／PLAN／審閱包落後於 Core 實際進度，需依新證據更新現行入口，歷史 checkpoint 原文保留。
8. 檢查環境時鐘；Auth rate limit 保持不變，遇 429 記為環境問題，不降低保護。Claude 建議兩批登入腳本間留 5 分鐘。不要因舊文件要求未授權而反覆詢問已獲使用者授權的本機工作。

候選設計方向（尚未實作）：手動重新讀取可清除記憶體 retry，但不能抹掉不確定操作的去重憑證。若相同 payload 有未確認舊 key，新提交須明確告知並讓使用者確認先前操作，不可靜默當成新紀錄成功。已知版本衝突不重送舊版，保留記憶體草稿並要求讀取新資料；失權時仍須清空受保護資料。此方向需先測試／review，不是已完成結果。

## 外部依賴／產品決策

實體手機仍缺裝置與可信任 HTTPS 連線條件；外部寄信缺供應商、已驗證寄件者與安全設定位置；正式部署缺具體目標環境／網域／callback 與遠端操作授權。不得請使用者貼密碼／API key，也不得把本機 PASS 寫成正式上線。

尚待產品決策：婉拒／收回未接受工作、協作者是否可發布／提問、同名協作者識別、已解決問題能否再指派。涉及 authority／責任規則的擴充應先具體化方案再確認，不自行擴權。本輪保留 Downloads 為可回復工作副本，尚未整合桌面或 USB 原件。
