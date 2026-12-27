# 工作婉拒／收回與私有原因投影：資料庫交付

已完成新增 migration `20261226110000_winwin_action_decline_withdraw.sql` 與本機驗收；最終來源 SHA-256：`0e6c51771c28aff4c0f7ff75fc3cd330c8b0ceb5a0c503f6538e9f1fef6e2028`。原 30 個 migration 檔案不變，manifest 只追加第 31 檔。沒有修改 app/src、沒有接前端或部署正式資料庫。

Claude 撰寫 SQL 並在 PostgreSQL 16／Auth 替身驗證；Codex 獨立讀碼、提出原因讀取競爭修正，並以 PostgreSQL 17.6、真實 Supabase Auth／密碼 Session／PostgREST 驗收。以下通過數只計本機結果，不混用雲端測試數。

## 實際結果

| 項目 | 結果與證據 |
| --- | --- |
| 全新安裝 | `fresh/fresh-results.json`：31 份原文 migration 逐一套用 PASS；沿用實際 vendor Auth schema，不複製帳號或 Session 資料 |
| 既有測試庫升級 | 新 SQL 成功提交；既有函式只修改預期的候選名單與直接重派兩支，各放行 WITHDRAWN 的同精確承接者，其餘條件保留 |
| 工作結束主流程 | `api-run-1/results.json`：22 組 PASS，包含 V1 拒絕婉拒、V2 明示升級、精確承接者、讀取與管理權限、原因格式、重試、重派、隱私、回滾與並行 |
| 管理者失權的原因投影 | `manager-privacy/manager-privacy.json`：2 組 PASS，重派權撤銷但獨立閱讀權仍有效；兩種先後都正確，只剩中繼資料時不寫成功原因讀取紀錄 |
| 原邀請流程回歸 | `invitation-regression-main/results.json` 17 組、`invitation-regression-additional/additional-results.json` 3 組、`invitation-regression-discovery/discovery-results.json` 1 組，全 PASS |
| V1 相容性 | `invitation-regression-v1/v1-results.json`：原六類函式／profile、三種雜湊、原工作與有界授權不變；原先已接受的待接受基準邀請可重取收據 |
| 全 public 範圍掃描 | `public-schema-scan.json`：全部 public 儲存表都未含兩個不重複的合成私有原因標記；主流程另檢查一般讀者完整 API 回應不含分類、說明或有無填寫旗標 |
| 來源與清理 | `final-invariants.json`：測試 trigger／function 已移除、app/src 不變、本機 migration history 已對齊 31 份 |

本輪工作結束功能共 24 組通過，另有 21 組邀請回歸。前一輪 V2 複核的額外 15 組（自然過期與六類競爭兩種順序）另見 `docs/reports/invitation-v2-local/README.md`，不重寫其原結果。

### 權限、事實與保密

只有尚未接受的 ASSIGNED 精確週期可結束。婉拒需要精確 Identity／Membership、ACTION_DECLINE／RECORD 與完整閱讀路徑；V1 不自動補權。收回由目前有 ACTION_REASSIGN／RECORD 與獨立閱讀路徑的管理者操作，原始指派者身分不代表權限。

DECLINED 與 WITHDRAWN 各有獨立來源表與精確事件外鍵；結束表不得混用舊撤權／自然失效來源與新來源。私有原因、結束收據與原因讀取稽核皆強制 RLS／不可變，應用及 service_role 無直接存取。三支公開 RPC 僅 authenticated；私有 helper 不向應用角色開放，search_path 固定。

婉拒分類必選、說明選填；「不便透露」有效。收回文字必填，皆依 Unicode 空白正規化及一千字上限驗證。同 key 同內容在目前授權仍有效時回傳原收據，換內容或新 key 重複結束衝突。事件、活動、一般稽核及操作回傳不含分類、說明或有無說明旗標。

原因只給目前仍有閱讀權限的該次精確承接者，或目前有重派權的管理者。一般讀者只取得類型、操作者與時間；同 Identity 換新 Membership 不會取得舊私人原因。讀取原因會寫入受限稽核，請勿讓前端輪詢此 RPC；只有使用者明確展開詳情時讀取。

### 並行與原子性

主驗收強制六類操作的兩種排隊先後：接受／婉拒、接受／收回、婉拒／收回、完成／收回、婉拒／停止協作、讀原因／停止協作。先觀察第一個請求已阻塞再啟動第二個，兩者均等待 Case 鎖後放行；記錄明確結果碼，deadlock 不得當作正常衝突。完成／收回在 IN_PROGRESS 下，收回按規則總是拒絕，不宣稱兩者可同時合法成功。

另以測試 trigger 暫停真正已寫入、尚未提交的 Grant 撤銷交易，再開始讀原因。撤權提交後讀取被拒絕，沒有原因回應或成功讀取稽核。管理者僅失去重派權的兩種先後另驗，仍可看結束中繼資料，但撤權先完成時原因欄位完全不出現。

在一般稽核與最後收據寫入處，分別對婉拒／收回注入錯誤，確認結束、原因、事件、活動、計數器與稽核全部回滾，移除故障後可正常重試。測試用 helper 與 trigger 都已移除。

### 讀碼發現與修正

初稿的原因投影先判斷權限，之後才讀原因及寫稽核，沒有 Case 鎖。Codex 指出競爭窗口，Claude 在隔離環境重現撤權先完成卻仍回傳原因的情況。修正版在 Case-first 鎖取得後重驗 Session／帳號及目前完整閱讀／管理路徑，直到交易結束才釋放。只有修正版套用至本機，未將初稿部署到正式環境。

Session 本身不由 Case 鎖保護：等待後會重驗；若 Session 恰在最後重驗後、交易提交前失效，該次已授權讀取仍可能完成，與現有 RPC 相同。本輪不宣稱提供全系統即時中斷在途請求。

## 介面

前三支共用前四個參數：`p_selected_identity_id, p_case_id, p_action_id, p_cycle_id`，回傳 JSONB。

| RPC | 其餘參數 |
| --- | --- |
| winwin_decline_action | p_expected_version, p_reason_category, p_idempotency_key, p_reason_detail（選填） |
| winwin_withdraw_assigned_action | p_expected_version, p_reason, p_idempotency_key |
| winwin_get_action_ending | 無 |

分類代碼為 TIME_CONFLICT、BEYOND_ABILITY、HEALTH_OR_PERSONAL、OTHER、PREFER_NOT_TO_SAY。新增工作結束與既有邀請收回是不同 RPC，不可混用。

WITHDRAWN 後名單及直接重派都可明選同一精確承接者；DECLINED 後兩者都排除前一精確 Identity／Membership。新週期仍須重新接受／開始／完成；原問題不自動解決。未擴大為永久排除整個 Identity，未變更 V1 撤權再邀規則。

## 重現與範圍

沿用前輪私有 V2 fixture，設定 `WINWIN_V2_STATE`，新設 `WINWIN_ENDING_EVIDENCE` 指向未使用的證據目錄，分別執行 `node app/integration/actionEnding.local.mjs` 與 `node app/integration/actionEnding.managerPrivacy.mjs`。不要公開私有 state 或原始 Session 資料。全新套用使用 `verify-winwin-invitation-v2-fresh.py --latest-migration 20261226110000_winwin_action_decline_withdraw.sql --evidence <新的證據目錄>`，manifest 名單及雜湊必須相符。

此處記錄資料庫交付時點：當時前端操作、V2 邀請畫面、草稿保留體驗及新功能手機／鍵盤／讀屏整合驗收尚未完成；也未部署正式環境。未重跑未修改的前端 979 項或舊 16＋5 組瀏覽器驗收，不能將舊結果冒稱為本輪新功能結果。剩餘工作見 `docs/winwin/REMAINING_WORK.md`。Claude 最終交付證據複核已完成，見下一節。

## Claude 交付證據複核

Claude 已確認此資料庫交付沒有阻擋項，核對 SQL、31 檔 manifest、七份驗收來源雜湊與 22＋2 組結果。這次是證據複核，未重跑本機測試；SQL 作者為 Claude，獨立讀碼與本機驗收由 Codex 執行。仍保留兩項補強：承接者／管理者的一般個案 API 尚未做本機完整原因掃描，以及另外三個回滾寫入點只有雲端證據。這些不是本輪介面修改的已完成驗收。
