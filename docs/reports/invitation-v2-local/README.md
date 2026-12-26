# V2 邀請資料庫實作與本機驗收

本輪完成資料庫層的 V2 預覽、提案、收件／寄件清單、接受與收回；新增 `20261226090000_winwin_invitation_v2.sql`。原 29 個 migration 檔案逐一雜湊比對不變，manifest 僅追加新檔。本機套用與驗收完成後，已將隔離 Supabase migration history 登記為 applied，避免下次重複套用。沒有修改 `app/src`，沒有啟用 V2 畫面，也沒有實作工作婉拒。

Claude 撰寫 migration，Codex 獨立讀碼並在本機 PostgreSQL 17.6、真實 Supabase Auth／確認信／密碼登入與 PostgREST 驗收。Claude 先前的 PostgreSQL 16 相容調整版與 Auth 替身測試不計入本機結果。

## 結果

| 驗收 | 實際結果 |
| --- | --- |
| 全新安裝 | 同隔離 Docker server 的新空白資料庫，逐一套用 30 個原文 migration 全 PASS；沿用實際 vendor Auth schema，沒有複製 Auth 資料，兩個專案 Auth trigger 由原 migration 建立 |
| 既有資料庫升級 | 在保存 V1 基準後套用新增檔，成功；六類 V1 函式／profile 不變，原有界成員、Grant、Relationship、formation 與工作不變；全部 V2 測試後再次比對，結果保存在 `v1-final/v1-results.json` |
| V1 相容性 | terms、request、proposal 三種雜湊實際重算相符；migration 前待接受的 V1 邀請由真實帳號正常接受，只有四項原能力 |
| V2 主流程與負向 | `api-run-2/results.json` 的 17 組 PASS，包含精確五項能力、兩天 Membership 上界、同成員升級、V1 旁路拒絕、錯誤版本／tuple／期限／微秒、精確收件者、收據重試及清單讀取 |
| 既有工作 | 升級前指派的工作在升級後仍能依序接受、開始、完成；Question 仍 OPEN，不自動解決 |
| 撤權與暫停 | 撤 V2 後可重新明示同意；停止 Membership 後舊邀請不能復活它，新 V2 邀請可建立新世代；UPGRADE 不新建／改綁成員；暫停的 V2／Membership 不可繞過 |
| 提出者路徑 | 預覽所選 Grant 撤銷後，即使同人另有有效邀請 Grant，提案／接受也不改走其他路徑 |
| 原子性 | 在 formation 最後寫入處注入測試故障；UPGRADE 與 NEW 的部分 Grant／Relationship／Membership／簽發／啟用／結果全回滾，移除測試故障後可重試；測試 helper 已移除 |
| RLS／ACL／不可變 | 20 個函式的固定 search_path 與執行權限正確；七支公開 RPC 僅 authenticated；四張 private 表強制 RLS，應用與 service_role 無直接讀寫，owner 刪除也被不可變 trigger 拒絕 |
| 補充驗收 | `api-additional/additional-results.json` 的 3 組 PASS：新成員競爭、完整新成員回滾、逾時收據重試 |
| manifest | 精確檔名順序與 SHA-256，30 檔 PASS |

另有 `api-discovery/discovery-results.json` 的 1 組收件／寄件清單權限與接受／收回狀態驗收通過。共 21 組本機主流程／補充測試通過。其中六類實際 PostgREST 並行測試：兩份升級接受、接受與收回、接受與停止協作、接受與提出者 Grant 撤銷、同一預覽兩個 key 提案、兩份 NEW 接受。每類先由第三個資料庫會話持有 Case 鎖，觀察兩個 API 請求都在等待後才放行，檢查唯一結束事實及狀態相容；沒有只以 Promise.all 推定同時發生。

十五分鐘的邊界使用管理者插入式歷史 fixture，沒有修改系統時鐘或關閉不可變保護；不是實際等待十五分鐘的時間測試。歷史收據只能在目前身分與原邀請路徑仍有效時重試，換內容或撤權皆拒絕。

## 介面與實作

七支 RPC 回傳 JSONB，第一個參數都是 `p_selected_identity_id`：

| RPC | 其餘參數 |
| --- | --- |
| winwin_preview_invitation_v2 | p_case_id, p_intent, p_recipient_email, p_target_membership_id, p_source_invitation_id |
| winwin_propose_invitation_v2 | p_case_id, p_preview_id, p_terms, p_idempotency_key |
| winwin_get_invitation_v2 | p_invitation_id |
| winwin_list_received_invitations_v2 | 無 |
| winwin_list_sent_invitations_v2 | p_case_id |
| winwin_accept_invitation_v2 | p_case_id, p_invitation_id, p_terms_hash, p_proposal_hash |
| winwin_withdraw_invitation_v2 | p_case_id, p_invitation_id |

NEW_COLLABORATOR 預覽只帶 email；UPGRADE 只帶精確 Membership 與來源 V1 邀請，不可互轉。提案原樣傳回預覽 terms（含六位微秒）；接受綁定兩個原始雜湊。四張不可變證據表位於 private schema，不修改 V1 表與驗證器；新成員仍寫入既有 Membership 簽發證據，所以原停止協作命令可沿用。

驗收程式 `app/integration/invitationV2.local.mjs` 依序提供 `--prepare`、`--prepare-action`、`--baseline-check`、套用新增 migration 後的 `--verify-v1`、`--verify-v2`、`--verify-additional` 與 `--verify-discovery`。需設定 `WINWIN_V2_STATE` 指向專用私有暫存檔，實際帳號登入資訊只存該檔且 mode 0600；後三階段另設 `WINWIN_V2_EVIDENCE` 指向新的結果目錄。不得上傳私有 fixture。全新 migration 驗證另用 `scripts/verification/verify-winwin-invitation-v2-fresh.py --evidence <新的本機證據目錄>`。

初次建立 fixture 未先由確認信 Session 改成密碼登入，被既有 PASSWORD_SIGNIN_REQUIRED 拒絕；已修正測試接線。第一輪 API 測試誤用既有 revoke-membership RPC 參數名，在第五組後中止；修正測試參數後第二輪 17 組全過。未放寬既有授權或修改產品 migration 以配合測試，失敗原始紀錄留在本機。

## 範圍與後續

本輪 SQL 及本機驗收通過；Claude 已讀碼、核對全部結果與來源雜湊，最終交付複核無阻擋，未另行重跑本機測試。沒有執行正式／遠端資料庫部署，也沒有重跑未修改的前端 979 項單元或瀏覽器 16＋5 組，不能把以前結果當成此次完整回歸。V2 前端、工作婉拒、原因保密投影、實體 Safari、外部寄信與正式部署仍未完成。

預覽目前沒有自動去重或清理；V2 直接加入者若只撤單一 V2 Grant，須停止整個 Membership 後再以 NEW 重新邀請。舊 V1 的撤權再邀限制未修改。暫停或撤權後，先前準備的 V2 邀請採保守失效，不可復活原權限。這些行為與本輪契約相符。

公開證據只包含本文件、無帳號資料的結果 JSON 與相對路徑 SHA-256；私有狀態、原始執行輸出與本機操作筆記不發布。

## Claude 最終複核與證據版本註記

Claude 確認 21 組結果有實際斷言，六類競爭有先等候再放行的控制；原 SQL 與 30 檔 manifest 相符，公開版未發現登入憑證或個人路徑。這份 migration 由 Claude 撰寫，獨立性來自 Codex 的讀碼與本機實測；Claude 本次複核是證據審查。

`invitationV2.local.mjs` 的最終雜湊是在各階段累積後保存。主流程 17 組通過後才新增補充模式；補充 3 組後新增清單模式；清單 1 組後，V1 模式新增 JSON 證據輸出與 CLI 提示整理，並實際執行 v1-final。原成功階段的斷言沒有因這些新增模式而改寫。v1-final 的「migration 前待接受 V1」在該次執行是取回先前接受的收據；第一次接受已在套用 V2 後、主流程之前實際通過。

第一輪六類並行各執行一次，沒有記錄哪一方先勝；只能證明該次狀態相容，不能宣稱涵蓋兩種順序。接受／收回當時僅斷言一方成功，失敗碼未單獨斷言，可能漏分辨 deadlock；此證據缺口由獨立 follow-up 程式補驗，原結果保持原樣。

Claude 亦指出原本尚未在本機證明精確十五分鐘邊界、七天邀請到期及預覽已過期而邀請仍有效的接受。原插入式歷史 fixture 的範圍保持上述說明；新增補驗另存結果，不回寫舊結果。未改產品 SQL、未放寬時間或授權驗證。

### V2 複核補驗完成

`review-followup-1/review-followup.json` 共 15 組 PASS：六類競爭各兩種排隊先後（12 組），每次等第一請求已阻塞才啟動第二個，記錄先後與兩個明確結果碼；預期外錯誤（含 deadlock）不能算成功。另有自然過期預覽下原始提案收據重試與原始待接受邀請接受兩組，直接使用前輪保留資料，並非插入式歷史 fixture；七天過期拒絕另以插入式歷史 fixture 驗證。精確十五分鐘相等的瞬間尚未以可控時鐘測試，保留此限制。

為避免複製 Auth／fixture 程式，`invitationV2.local.mjs` 只新增 helper exports 和直接執行的入口判斷，原先成功階段的測試斷言保持不變。補驗的來源雜湊另存 `review-followup-tested.sha256`，原 `tested.sha256` 保留對應上一輪交付版本，不冒稱它仍是後續擴充檔案的雜湊。
