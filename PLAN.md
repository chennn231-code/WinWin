# WinWin（高齡支持照顧系統）｜Project Plan

## 2026-12-25 接續計畫

本輪依使用者授權啟動本機 Docker、完成真實多帳號重派／手機尺寸／純鍵盤驗收，並處理可在本機重現的剩餘缺口。進度與限制見 [接續報告](docs/reports/resumed-20261225/README.md)。維持 2026-10-09 產品邊界；不自建第二套權限或責任模型。

1. 保留原隔離資料、migration 及舊證據，重跑既有 Auth／Core／CareNeed／授權自然到期驗收。
2. 實際以 A/B/C 獨立工作階段操作：B 接受並開始、A 撤權、明選 C 重新指派、C 接受／開始／完成；驗證舊責任事實與問題後續分離。
3. 補上失敗與重試安全：過時重試不得復活；不確定操作重送仍去重且明確告知；版本衝突保留記憶體草稿，失權仍清空受保護內容。
4. 修正錯誤追蹤分類與保存後焦點，更新現行文件與可審閱成果；執行對應測試、TypeScript、build，並交 Claude 唯讀複核。
5. 實體手機、外部 SMTP、正式發布與跨副本整合各自記錄依賴。婉拒／收回工作、協作者擴權、同名識別與已解決問題再指派等產品決策，先具體化方案，不自行擴充 authority。

以上本機驗收與修正已完成，Claude 複核通過；補測後 974 項及 TypeScript 通過。[最新複核報告](docs/reports/claude-review-20261225/README.md)記錄本輪證據；[婉拒／收回提案](docs/winwin/WINWIN_ACTION_DECLINE_WITHDRAW_PROPOSAL_2026-12-25.md)僅供決定，尚未實作。

## 2026-10-09 原始計畫（歷史 checkpoint）

下方原始計畫保留。其「本輪」是 10/09 的文件凍結，不表示 12/25 已授權的本機驗收與修正仍未獲准；也不將新的本機成果推論為正式發布完成。

> **Current scope:** 2026-10-09 Product Boundary Freeze
>
> **Authority:** [Product Boundary Decision Record](docs/winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md)
>
> **本輪範圍:** 產品治理文件；不授權 Phase 2、runtime、schema、競賽文件或 GitHub 同步。

## 1. Project Goal

WinWin 是以高齡者／個案為中心的照顧資訊與責任協作平台，讓資訊有來源、責任有狀態、協作可追蹤，並能確認問題的後續結果。

產品邊界已由人工確認；程式分離尚未完成。本計畫不以 Prototype 或本機測試 PASS 宣稱 Production、安全 enforcement 或真實照護成效。

## 2. Problem Definition

跨角色照顧資訊分散，造成需求與變化缺少脈絡、未解決問題難以追蹤、指派與接受混淆、完成後缺少結果確認，或參與關係結束後權限與責任未正確收束。

核心驗證問題是：能否在有效授權下，讓個案的照顧資訊有來源、工作有人明確承擔、責任歷程可查，並確認問題的後續處理結果？

主要照顧者中斷的分析屬獨立的競賽展示應用，不是 Core 定義或必要功能。

## 3. Target Users

- 長者／個案本人、主要照顧者及其他家庭協作者。
- 在明確服務目的、範圍與期間內參與的專業照顧人員。
- 管理 Case 參與關係與協作流程的協作管理者。
- 執行 moderated usability research 的主持人與觀察者。

角色名稱不等於 authority；操作由有效 Membership、Authorization、Record Visibility 與責任狀態共同判定。

## 4. Product Scope

| 分類 | 現行範圍 | 開發邊界 |
| --- | --- | --- |
| A. WinWin Core | 九項核心能力與 Case、CareNeed／Care Structure 事實 | 必須能獨立完成核心協作，不要求分析引擎可用 |
| B. Competition Demonstration Application | 受保護的 72 小時情境、Coverage／Care Gap／衍生計畫與接受後重新分析 | 不是 Core；可使用 Core 的受控介面，不建立第二套授權或責任模型 |
| C. Historical Runtime | 歷史獨立產品的非核心歷史模組 | 先查依賴、Auth、資料與稽核，再分階段退役 |
| D. Shared Infrastructure | Auth、共用 Supabase Client、帳號對應、授權、責任／稽核及 Migration 基礎 | 依實際安全用途保留，不隨舊頁面一併移除 |
| E. Future Development | Core 完整性、分析依賴隔離、競賽保留、runtime 退役與 Production 驗證 | 各切片另經人工核准；本輪不執行 |

這是產品與治理分類，不代表現有程式已依分類拆開。Care Continuity 依用途判讀：一般資訊／責任延續留在 Core；72 小時分析承諾保留於競賽展示應用。

## 5. A — WinWin Core

核心能力：

1. Care Update。
2. Question 與 Question Follow-up。
3. Action。
4. Responsibility Lifecycle。
5. Case Membership。
6. Invitation。
7. Authorization。
8. Record Visibility。
9. Traceability。

保留 CareNeed／Care Structure 中照顧需求、成員及責任結構的事實資料。Occurrence 展開、Coverage Engine、Care Gap 與衍生計畫不是 Core 事實模型。

核心不變規則：

- Assignment ≠ Acceptance；Acceptance ≠ Start／Completion。
- Action Completion ≠ Question Resolution。
- CareNeed 表示照顧需求；Action 表示需要明確承擔及追蹤的工作。
- 來源、作者、時間、版本及責任歷史不能被後續分析覆寫。
- Membership 不直接等於資料權限；必須獨立通過完整且有效的 authorization path。
- 撤權／到期／成員變更的責任處理及稽核保留，不自動替補。

## 6. B — Competition Demonstration Application

已繳交計畫書中的 72 小時能力暫時保留，必須可被辨識為競賽展示應用：

```text
CareNeed／Care Structure 事實
→ 指定照顧者 72 小時無法照顧
→ Occurrences → Coverage Analysis → Care Gap／衍生計畫
→ 一般 Action → Assignment → Acceptance → Re-analysis
```

- 保留 `COVERED`、`UNCONFIRMED`、`UNCOVERED`、`UNKNOWN`，不得把未確認或資料不足轉為已承接。
- `COVERED` 不保證實際到場、服務可得或成功執行。
- 分析結果不是權限來源或新的責任真相。
- 建立及操作普通 Action 必須通過 Core 授權與責任語意。
- 競賽展示應用不得成為 Core 的必要依賴。
- 現有 24 小時、7 天或更長情境本輪不變；不新增 Core 要求或擴充授權。
- 正式已繳交 PDF／DOCX、source／generator 原樣保留，不為配合新敘事重新生成。
- 會破壞受保護展示鏈的切片為 BLOCKED，須先提出保留方案並取得人工確認。

## 7. Core User Flow

```text
Care Update → Question → Action → Assignment → Acceptance
→ Start → Completion → Question Follow-up
```

以 Case、事實需求／結構、有效參與關係、授權、資料可見性及可追溯歷程支持流程。未來必須驗證關閉競賽展示應用及分析引擎後，此流程仍可完整運作。

## 8. MVP Scope and Priority

### Core MUST HAVE

- 有來源的 Care Update、可追蹤的 Question 與明確的後續確認。
- Action 指派、接受、開始、完成及不可覆寫的責任歷程。
- Case、CareNeed／Care Structure 事實與協作成員。
- Invitation 的受控提案、接受與關係形成；能力列入 Core 不代表所有階段已完成。
- Authorization、Record Visibility、Traceability 及拒絕／待確認狀態。
- 成員、授權及責任變更時的資料一致性。

### Protected competition capability

依 §6 保留 72 小時展示。分析能力不列入 Core MUST HAVE，也不成為 Core 驗收前置條件。

### Subsequent Core improvements

專業服務期間、最低必要資訊、專業照顧紀錄、追加式更正、多 Case 工作區與研究驗證，依核准切片安排。若保留 Resource Direction，只作資訊方向，不推論資格、名額、額度或核准。

### Out of Core scope

情境分析、Coverage Engine、Care Gap、衍生計畫、獨立風險／韌性評分。GPS 監控、跌倒偵測、醫療診斷／疾病預測、長照資格判定與緊急服務替代方案也不納入本計畫。

## 9. C／D — Historical Runtime and Shared Infrastructure

先盤點舊 routes、Auth redirect／callback、session、共用 Supabase Client、帳號／Identity、auth.users 相關 trigger、RLS／RPC 及歷史資料與稽核。證明其存續方式後，才可分階段隔離或停用非核心歷史入口。

Shared Infrastructure 保留依實際呼叫與安全責任判定。所有已存在 Migration 原樣保留，不刪除、改寫或重新編號。若需 schema 調整，另行提出 additive Migration、資料保留／遷移及權限方案。

## 10. Data／Authorization Direction

```text
Authenticated account → Logical Identity → Case Membership → Relationship
→ one complete Grant path → record visibility or responsibility decision
→ controlled mutation → Timeline／Audit evidence
```

- 不以顯示角色直接授權，不跨多個 Grant 拼接不完整條件。
- Case、Membership、Relationship、Grant 與 Record Visibility 分離。
- Responsibility Cycle 歷史不得被覆寫。
- 展示應用只使用允許的事實及受控操作，不建立平行 authority。
- Migration／RLS／RPC／Production apply 需各自 review 與授權。

## 11. Prototype、AI and Evidence Boundary

現有 Prototype 使用虛構資料與 React in-memory state，重新整理會重置。前端角色切換與 access guard 是流程展示，不是 Production enforcement。現有 Core 與情境展示仍共用部分 state、型別、事件及分析副作用。

AI Care Draft 維持 deterministic mock 與人工檢視／修改／確認；不自動產生正式紀錄、責任或分析計畫，不宣稱 Production 外部 AI。測試、案例與展示不得改寫成真實研究、臨床或照護成效。

## 12. Privacy／Safety Boundary

使用最低必要資訊與虛構開發／展示資料。專業存取受目的、範圍與期間限制；衍生摘要、列印或草稿不得超出原始資料權限。不以未驗證風險或韌性分數替代具體照顧事實。

## 13. Validation Plan — 後續實作切片

### Core regression

- 不啟用情境展示／分析引擎時，§7 核心流程完整成立。
- Question Follow-up 不因 Action Completion 自動結案。
- Invitation、Membership、Authorization、Record Visibility 與責任歷程維持既有契約。
- 撤權、到期、並發及歷史事件完整性依受影響範圍驗證。

### Competition preservation

- 72 小時 Occurrence／Coverage／Care Gap／衍生計畫與普通 Action Acceptance 後重新分析維持可展示。
- 未確認及資料不足不誤報 `COVERED`。
- 受控介面保留授權、來源及一般責任語意。

### Runtime／infrastructure regression

- 登入、Auth 回呼、session、Supabase Client、帳號對應與 Core 授權不因舊入口退役而失效。
- Migration 及既有資料／稽核原樣保存；必要新 Migration 另有 upgrade／security 證據。
- 依切片執行適當 unit／integration／SQL／race／E2E、typecheck 與 build。
- Human usability、Production 多帳號、部署與復原能力需各自實際證據。

本輪為文件修改，只檢查文件差異、連結及受保護內容保存，不執行或宣稱上述 runtime 回歸。

## 14. Current Status

- Product Boundary Freeze 已落實於本輪現行文件及新決策。
- 程式分離尚未完成；既有 import、混合 state／event 與分析副作用仍待隔離。
- 既有 Prototype、Migration／Foundation 及 invitation 切片的驗證保留為原 checkpoint 證據。
- 本輪未寫入 021C 未提交成果；保全比對發現至少三個 SQL 檔案與執行前內容不同，來源未知，詳見 Current Status。本輪不覆蓋、不回復、不驗收或宣告 021C 完成。
- 正式競賽提交狀態依人工確認；72 小時承諾與正式檔案受保護。
- 既有 Prototype／本機 PASS 不代表 Production 完成。

最新狀態見 [Current Status](docs/project-status/WINWIN_CURRENT_STATUS.md)。

## 15. E — Future Development Roadmap

以下為計畫，不是本輪執行授權。

| 階段 | 工作與完成標準 | 風險／驗證 | 回復策略 |
| --- | --- | --- | --- |
| Phase 1 — Product Boundary Freeze | 新決策、README、PLAN、Current Status、必要索引一致；本輪至此停止 | 歷史、021C、Migration、正式競賽檔案原樣保存；文件檢查 | 單獨回復本輪文件差異，保留原有未提交成果 |
| Phase 2 — Dependency Isolation | 將 CareNeed／Care Structure 事實留在 Core，分離 scenario 型別、state、event、分析副作用與 adapter；Core 無 engine 依賴 | 關閉展示應用的 Core 回歸及 72 小時展示雙向驗收；授權／歷程不可受損 | 每切片保留可回復的介面與路由方案；不改歷史 Migration |
| Phase 3 — Safe Removal／Retirement | 僅處理已證明無 Core／競賽／安全依賴的非核心歷史入口 | Auth、Supabase Client、資料／稽核存續及相關安全回歸；未證明者 BLOCKED | 先隔離／停用再移除；保留歷史與資料復原方式 |
| Phase 4 — Documentation Alignment | 依實際完成切片更新現行文件；歷史以新紀錄宣告取代 | 文件與程式／驗證狀態一致；正式競賽檔案不改寫 | 回復當次現行文件，不覆寫歷史 |
| Phase 5 — Regression Verification | Core、權限、責任、Auth、資料完整性及 72 小時展示均有相應證據 | Prototype、本機、Production 與 human evidence 分開報告 | 失敗切片回復或修復後重驗，未通過不進下一 gate |
| Phase 6 — GitHub Synchronization | 人工確認具體 diff、保護清單及證據後，另行提出提交／同步方案 | 比對最新遠端及本機，避免混入 021C 或其他成果 | 保留獨立文件／實作提交與可回復 checkpoint；本輪不提交或同步 |

Production 實作及營運 readiness 依另外核准切片推進，不由上述產品分類或 Prototype PASS 自動推論。

## 16. Documentation Authority and Definition of Done

- [Product Boundary Decision Record](docs/winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md)：現行產品邊界。
- README：產品入口；PLAN：範圍與優先順序；Current Status：本輪狀態與歷史 checkpoint。
- [Documentation index](docs/README.md)：現行及歷史入口。

2026-09-18 兩層產品範圍解讀已取代；原紀錄與 Frozen 文件原文保留，不搬動、不改寫。未衝突的 Core 授權及責任語意繼續有效。

Phase 1 完成標準：A–E 清楚、Core 不依賴分析引擎的目標明確、競賽承諾保留、未宣稱程式分離、原有未提交成果及禁止修改範圍均原樣保存。完成後停止，等待人工確認。
