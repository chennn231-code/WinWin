# WinWin（高齡支持照顧系統）階段性開發成果報告

> 報告及資料核對日期：2026 年 10 月 31 日（Asia/Taipei）  
> 專題規劃、設計與開發：陳育婷（沿用原稿署名）  
> 文件版本：主任審閱版・資料核對修正版  
> 文件性質：階段性開發成果報告

## 摘要

WinWin 是以高齡者／個案為中心的照顧資訊與責任協作平台，協助家屬與專業照顧人員整理照顧更新、提出問題、建立行動，並追蹤責任從指派、接受、開始到完成的過程。核心目標是讓資訊有來源、責任有狀態、協作有歷程，並保留問題的後續確認。

截至本次核對，專案已有使用虛構資料的互動原型、多項後端授權與責任生命週期切片，以及獨立的 Core MVP Slice A 登入、身分登錄與最小工作區探索實作。這些成果仍分屬原型、本機後端驗證及局部整合，尚不能視為完整正式服務已完成。

依 2026 年 10 月 9 日產品邊界決策，情境分析、Coverage、Care Gap 與衍生備援計畫不屬於 WinWin Core。既有 72 小時競賽展示仍保留；產品範圍的區分不代表程式依賴已全部解除。[S1][S2]

## 1. 專題背景與目標

多人共同參與照顧時，資訊可能分散在訊息、口頭交接或不同人的紀錄中。WinWin 以此作為需求假設，嘗試讓參與者能確認資訊來源、理解尚待處理的問題、辨識責任是否已被接受，並追蹤後續結果。

本階段目標包括：

1. 以個案為單位組織照顧資訊與協作關係。
2. 區分照顧更新、問題與行動，保留各自用途。
3. 區分指派、接受、開始與完成，避免混淆責任狀態。
4. 依有效授權提供最低必要資訊，並保留責任與授權歷史。
5. 建立可重現的工程驗證基礎，逐步完成後端整合。

上述目標尚未由真實使用者研究證實能改善照護成效、效率或安全性。

## 2. 產品定位與範圍

### 2.1 WinWin Core

核心能力為 Care Update、Question、Action、責任生命週期、Case Membership、Invitation、Authorization、Record Visibility 與 Traceability。Case 及 CareNeed／Care Structure 中關於照顧需求、成員與責任結構的事實資料保留於 Core。[S1]

固定設計語意：

- 指派不等於接受；接受不等於開始或完成。
- Action 完成不會自動使相關 Question 成為已解決。
- 成員資格不代表可以查看個案所有資料。
- 資訊來源、作者、時間與責任狀態變化應可追溯。
- 授權失效後的責任處理屬於核心議題，但各失效原因的實作完成度須分別核對。

### 2.2 競賽展示應用

既有 72 小時照顧中斷展示暫時保留，展示鏈包含照顧需求、時段展開、Coverage 分析、缺口、衍生計畫、一般 Action、明確接受及重新分析。現有其他時長情境也依產品決策保留；不因此新增 Core 功能要求。[S1]

Coverage 的狀態區分已承接、待確認、未承接及資料不足；分析上的已承接不保證實際到場、服務可得或照顧執行成功。展示應用沿用 Core 授權與責任語意，不建立第二套授權真相。程式中的共享狀態、型別與分析副作用仍需逐步隔離。

### 2.3 使用與成果界線

WinWin 的定位不包含醫療診斷、處方或緊急服務替代。互動原型、工程測試、正式環境可用性與真實使用成效是不同層次的證據；本報告分別呈現。

## 3. 目標使用者與協作流程

設計對象包括高齡者／個案本人、家屬、家庭照顧者、專業照顧人員及協作管理者。各角色應在有效授權及必要協助下參與；角色名稱本身不構成完整資料權限。[S1][S2]

以下為目標協作流程，並非整條流程已接上正式後端的證明：

```text
個案及照顧需求脈絡
→ Care Update（照顧更新）
→ Question（問題與後續確認）
→ Action（後續工作）
→ Assignment（指派）
→ Acceptance（接受）
→ Start（開始）
→ Completion（完成）
→ Question Follow-up（問題後續確認）
```

有效成員資格、授權、紀錄可見性及歷程追蹤貫穿流程。實際操作可依需求建立更新、問題或行動，流程圖不代表每次都必須逐項建立。

目前資料不足以證實「Question 固定進入主要協調窗口、依特定條件由備援窗口接手」及原稿列出的確認按鈕文字已形成正式決策，因此本版不將它們列為已定案或已完成能力。Question 的完整角色流程與後端操作仍待規格及驗收確認。

## 4. 功能與實作狀態

| 模組 | 可確認的階段成果 | 目前限制 |
| --- | --- | --- |
| Case／CareNeed／Care Structure | 有核心模型、虛構資料原型及照顧事實相關程式 | Slice A 不提供建立 Case 或完整個案內容畫面；不能由模型存在推定全流程完成 |
| Care Update | 原型可展示；已有本機實驗頁發布、讀取及重載等驗證紀錄 | 實驗切片與主要原型須分開理解，尚未完成完整 Production 整合 [S4] |
| Question | 已列入核心範圍；原型有問題相關資料與操作語意 | 完整獨立操作、治理規則與後端生命週期仍待確認 |
| Action | 指派、接受、開始、完成有後端切片與本機驗證紀錄 | 不代表主要產品所有入口都已接上真實後端 [S5]–[S8] |
| 重新指派／責任歷史 | 已有後端與預設關閉的實驗介面驗證紀錄 | 重新指派限定已明確結束且未完成的工作等契約條件，完整產品整合仍待驗收 [S9][S10] |
| Membership／Authorization | 有授權與特定原簽發者撤銷切片及本機測試紀錄 | 不等於所有退出、Relationship 終止與自然到期均已整合 [S11][S12] |
| Invitation | 原型有模擬流程；已有受控邀請提案的後端驗證紀錄 | 提案不等於接受或加入；不得從提案證據推定完整邀請生命週期完成 [S13] |
| Core MVP Slice A | 登入、明確本人身分登錄、最小工作區探索與 Session 隔離 | 僅供隔離測試及人工驗收，不含 Case 建立、Invitation UI、Question、Action 或 Scenario 實作 [S3] |
| Coverage／Backup Plan | 有情境與備援原型展示；72 小時競賽展示受產品決策保留 | 非 Core，非經驗證的風險工具，技術隔離未完成 [S1] |
| AI Care Draft | deterministic mock，展示草稿整理與人工確認 | 沒有已部署的外部生成式 AI Production inference 證據 [S2] |

## 5. 技術架構與目前整合程度

前端使用 React、TypeScript、React Router 與 Vite；測試使用 Vitest。後端基礎使用 Supabase／PostgreSQL，程式庫含 Migration、RLS、RPC 及驗證工具。版本依本機 `app/package.json` 核對：React 為 19 系列；依賴版本範圍與實際鎖定版本應分別閱讀。[S14]

目前架構應分成三部分理解：

| 部分 | 現況 |
| --- | --- |
| 互動原型 `/v2/prototype` | 以虛構資料及前端狀態展示協作流程；前端角色切換與權限展示不是正式安全邊界 |
| 實驗性後端切片 | Care Update、Action、撤權與重新指派等有局部後端及實驗介面；各自有功能開關與驗證範圍 |
| Core MVP Slice A `/winwin/core` | 獨立延遲載入的真實後端入口，提供登入、本人身分登錄與最小工作區探索 |

Slice A 的工作區僅呈現最小且不透明的授權入口與權限提示，不提供照顧紀錄、成員名單或完整 Case 畫面。後端政策與命令驗證是安全設計的一部分；完整正式環境的前後端整合仍待完成。[S3]

## 6. 開發歷程與階段成果

| 階段 | 可確認成果 | 證據界線 |
| --- | --- | --- |
| 產品定義與原型 | 建立個案、需求、更新、問題、行動、成員及邀請的展示脈絡 | 原型與產品文件，不代表正式後端完成 |
| 授權與責任切片 | Care Update、Action 指派／接受／開始／完成、特定撤權與重新指派有實作及驗證文件 | 既有本機測試紀錄；本次未重跑完整資料庫與瀏覽器整合 |
| 2026-10-09 產品邊界決策 | 明確區分 Core、競賽展示、歷史模組與共用基礎設施 | 決策與文件更新不等於程式分離完成 |
| 原型表單修復 | 有空白情境時間及選單顯示／狀態一致性的修復與回歸測試 | 本次前端測試整體通過，不另外推定人工瀏覽器驗收 |
| 2026-10-31 Slice A 驗證報告 | 本人身分登錄、工作區探索、Session 隔離及 23→25 Migration 升級等 | Migration 檔名日期為 10 月 30 日；現存報告日期為 10 月 31 日，仍待人工驗收 |

## 7. 測試與證據

### 7.1 本次重新執行的檢查

以下檢查於 2026 年 10 月 31 日，在當前本機工作目錄重新執行並通過：

| 檢查 | 指令 | 結果 |
| --- | --- | --- |
| 前端自動化測試 | `npm --prefix app test -- --reporter=dot` | 60 個測試檔、904 個測試全部通過 |
| TypeScript 檢查 | `npm --prefix app run typecheck` | 通過 |
| Migration manifest | `bash scripts/verification/verify-migration-manifest.sh` | 25 個檔案的有序清單與雜湊比對通過 |

Manifest 通過代表清單及檔案完整性符合檢查，不等於已將 25 個 Migration 套用至正式資料庫。904 個測試通過也不代表真實使用者、Production 或完整瀏覽器驗收通過。

### 7.2 核對既有紀錄，未重新執行的檢查

Slice A 報告記錄了真實本機 Auth、RPC 權限、RLS、跨帳號隔離、八個並行 Session 登錄、故障注入回滾、撤權及瀏覽器流程，以及全新 25 個 Migration 安裝的驗證。本次亦讀取其所列暫存 `results.json`，其中包含這些通過項目；該 JSON 是既有執行結果，並非本次獨立重跑或完整原始日誌。[S3]

早期責任切片另有 SQL 安全性、升級資料保存、冪等性、真實 public-client 與雙連線競爭的驗證文件。[S5]–[S12]

本次未重新執行上述資料庫／Auth／瀏覽器整合驗證，也未重新執行 Production build。暫存證據可能被清除，正式交付時應另行保存必要的非敏感測試摘要與可重現指令。

## 8. 授權與責任歷史的實作界線

後端切片的設計包含檢查目前帳號與 Identity、有效 Membership／Relationship／Grant、操作及讀取權限，並保留責任事件、作者、伺服器時間、稽核及重試回執。不得僅憑畫面角色或成員資格推定授權。

目前特定原簽發者 Grant／Membership 撤銷命令，具有在同一交易內結束受影響未完成責任週期的本機驗證紀錄。完成歷史不因重新授權而改寫，重新授權也不代表舊週期自動恢復。[S11][S12]

此保證限定相應公開命令及契約條件。既有私有維護 helper、Relationship 終止與自然到期處理尚未全部整合成相同的責任結束流程；不得將特定撤銷切片寫成「所有離開或撤權情境均已完成」。

## 9. GitHub 與本機版本差異

本次同一輪核對透過 GitHub 連線讀取倉庫 metadata、遠端分支清單與公開 README：

- 公開倉庫：[chennn231-code/care-continuity](https://github.com/chennn231-code/care-continuity)。
- 預設分支：`main`。
- 查得 `main` commit：`021d1482b76c285e138ae35baf59ffb2d45220a0`。
- metadata 建立日期：2026-08-22；最近推送日期：2026-09-21（兩者為 GitHub UTC 紀錄換算日期，換算 Asia/Taipei 後仍為同日）。
- 其他列出分支：`mvp-engine-implementation`、`codex/product-mvp-ux-spec`、`codex/v2-frontend-prototype`、`codex/v2-proposed-pivot`、`codex/winwin-status-2026-08-31`。

本機核對基準為分支 `codex/winwin-next-development`、HEAD `91d053207215f36ec19873ade3b236384374c7f1`。工作目錄另有修改及未追蹤檔案，包含 Slice A 程式、Migration 與報告；單靠 HEAD 無法重現全部本機現況。

GitHub 本次列出的分支不包含 `codex/winwin-next-development`。公開 `main` README 仍採較早的兩層產品敘述，與本機 10 月 9 日產品邊界存在差異。因此主任查看公開主分支時，不能以該版本作為 10 月最新本機成果的完整證據。

供核對的固定版本：[公開 README](https://github.com/chennn231-code/care-continuity/blob/021d1482b76c285e138ae35baf59ffb2d45220a0/README.md)、[公開 PLAN](https://github.com/chennn231-code/care-continuity/blob/021d1482b76c285e138ae35baf59ffb2d45220a0/PLAN.md)。日期及分支清單只代表查詢當時狀態。本次報告製作未執行 commit、push 或部署。

## 10. 尚待完成與後續工作

1. **Slice A 人工驗收：** 在隔離環境確認登入、信箱確認設定、回呼、身分登錄、工作區探索、帳號切換及撤權後狀態。公開部署前另需處理密碼重設、帳號復原與營運設定。[S3]
2. **核心流程整合：** 確認 Question 的詳細規格與端到端操作，逐步整合 Care Update、Action、成員與邀請；已有局部實作的功能須延續其契約，不能視為全部重做。
3. **責任生命週期補齊：** 明確核對 Relationship 終止、自然到期等尚未整合的路徑，以及重新指派的完整產品驗收。
4. **程式邊界整理：** 解除 Core 對情境分析的必要依賴，同時保留既有 72 小時競賽展示、歷史資料與共用授權基礎。
5. **交付證據整理：** 保存非敏感測試輸出、實際功能截圖與版本清單，審查後將適合公開的成果同步至 GitHub。
6. **正式環境與使用者研究：** 完成部署、資料保護、備份復原、多人端到端與實際情境任務研究，再評估正式服務可用性及使用效益。

目前不能宣稱完整 WinWin Core MVP 已完成正式環境驗收、所有核心功能可在 Production 使用，或已證實臨床／長照現場成效。展示網址存在與正式服務驗收完成也應分開認定。

## 11. 學習成果與階段價值

本專題涵蓋產品邊界定義、使用者流程、前端介面、資料模型、授權規則、責任生命週期、版本控制及測試設計。階段成果在於建立可展示、可追溯且能逐步驗證的照顧協作基礎。

後續以資訊來源清楚、責任狀態可理解及問題後續處理可追蹤為主要目標。工程檢查提供程式品質與特定契約的證據，實際照護價值則仍需使用者研究及現場驗證。

## 附錄 A：本機證據索引

以下連結相對於本報告所在的 `docs/reports/`；應與相同本機版本的專案檔案一起查閱。這些路徑不表示檔案已存在於公開 GitHub `main`。

| 編號 | 文件 | 用途 |
| --- | --- | --- |
| S1 | [2026-10-09 產品邊界決策](../winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md) | 現行 Core 與競賽展示範圍 |
| S2 | [專案狀態](../project-status/WINWIN_CURRENT_STATUS.md) | 頂部為新決策，下方歷史 checkpoint 不得全當作最新狀態 |
| S3 | [Core MVP Slice A 實作與驗證報告](../winwin/WINWIN_CORE_MVP_SLICE_A_IMPLEMENTATION.md) | 2026-10-31 範圍、測試紀錄及人工驗收界線 |
| S4 | [Care Update 應用驗證](../verification/WINWIN_SLICE_1B_APPLICATION_VERIFICATION_2026-10-07.md) | 本機發布與讀取等實驗流程 |
| S5 | [Action 指派驗證](../verification/WINWIN_ACTION_ASSIGNMENT_VERIFICATION_2026-10-07.md) | 首次指派切片 |
| S6 | [Action 接受驗證](../verification/WINWIN_ACTION_ACCEPTANCE_VERIFICATION_2026-10-08.md) | 接受切片 |
| S7 | [Action 開始驗證](../verification/WINWIN_ACTION_START_VERIFICATION_2026-10-08.md) | 開始切片 |
| S8 | [Action 完成驗證](../verification/WINWIN_ACTION_COMPLETION_VERIFICATION_2026-10-08.md) | 完成切片 |
| S9 | [重新指派驗證](../verification/WINWIN_ACTION_REASSIGNMENT_VERIFICATION_2026-10-08.md) | 後端契約與驗證 |
| S10 | [責任介面驗證](../verification/WINWIN_ACTION_RESPONSIBILITY_UI_VERIFICATION_2026-10-08.md) | 預設關閉的實驗介面 |
| S11 | [Grant 撤銷驗證](../verification/WINWIN_GRANT_REVOCATION_VERIFICATION_2026-10-08.md) | 特定原簽發者撤銷切片 |
| S12 | [Membership 撤銷與責任結束驗證](../verification/WINWIN_MEMBERSHIP_REVOCATION_RESPONSIBILITY_CLOSURE_VERIFICATION_2026-10-08.md) | 原子結束範圍與未整合事項 |
| S13 | [邀請提案驗證](../verification/WINWIN_INVITATION_PROPOSAL_VERIFICATION_2026-10-09.md) | 證明提案切片，不等於完整接受流程 |
| S14 | [前端 package.json](../../app/package.json) | 技術依賴與檢查指令 |

## 附錄 B：交付前行政與附件確認

- [ ] 由作者確認姓名、組員、班級及學校格式；原稿署名未以外部資料驗證。
- [ ] 人工驗收 Slice A，記錄驗收人、環境、日期與結果。
- [ ] 保存必要測試輸出與當時版本，避免只依賴會清除的暫存證據。
- [ ] 補上實際系統截圖，標明原型、實驗功能或真實後端入口。
- [ ] 確認主任可取得附錄 A 的對應本機文件；公開主分支不能替代它們。
- [ ] 公開前檢查附件，移除金鑰、個資及敏感資料。

> **編製說明：** 本版依原稿、當前本機程式與文件、同一輪 GitHub 查詢及 2026-10-31 本次重跑的三項工程檢查編製。缺乏證據的詳細 Question 規則未列為既定成果；既有資料庫與瀏覽器紀錄已明確區分為未重跑。個人署名沿用原稿，行政資料與尚未驗收事項保留待確認。
