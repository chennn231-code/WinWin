# WinWin Product Boundary Decision Record

> **Decision date:** 2026-10-09
>
> **Authority:** Human Product Decision — Phase 1 Product Boundary Freeze
>
> **Status:** APPROVED PRODUCT BOUNDARY / DOCUMENTATION ONLY
>
> **Implementation status:** 程式依賴尚未解除；本紀錄不代表程式分離、Production 完成或競賽展示遷移完成。

## 1. 正式產品決策

WinWin 是以高齡者／個案為中心的照顧資訊與責任協作平台。核心價值是讓照顧資訊有來源、責任有狀態、協作過程可追蹤，並能確認問題的後續處理結果。

本決策以人工確認的產品邊界取代既有「兩層共同構成現行產品範圍」解讀。情境分析、Coverage Engine、Care Gap 與衍生計畫不再屬於 WinWin Core。競賽展示應用可以使用 Core 的有效授權與一般 Action 語意；Core 的成立、操作及驗證不得以競賽展示應用或情境分析引擎為必要條件。

本輪只落實文件邊界。現有程式仍有直接依賴與混合狀態，需另行核准後分階段隔離。

## 2. 五類產品與技術邊界

### A. WinWin Core

必須保留的核心能力：

- Care Update：有作者、時間與來源的照顧資訊更新。
- Question：問題建立、後續確認與明確的處理結果。
- Action：照顧工作建立與責任指派。
- Responsibility Lifecycle：Assignment、Acceptance、Start、Completion 與完整責任歷程。
- Case Membership：個案協作成員與參與關係。
- Invitation：協作者邀請及各自受控的提案、接受與關係形成。
- Authorization：資料與操作授權。
- Record Visibility：最低必要資訊共享。
- Traceability：資訊、責任及協作歷程追蹤。

CareNeed／Care Structure 中與照顧需求、成員及責任結構有關的事實資料保留於 Core。檔案目前位於情境分析目錄，不構成移除事實資料的理由。特定情境的 Occurrence 展開、Coverage 推導、Care Gap 及衍生計畫不是 Core 事實模型。

核心流程：

```text
Care Update → Question → Action → Assignment → Acceptance
→ Start → Completion → Question Follow-up
```

Case、事實需求／結構、有效 Membership／Authorization、Record Visibility 與 Traceability 貫穿流程。Action Completion 不會自動解決 Question；必須保留後續確認。責任因撤權、到期或成員變更而需要處理的 Core 語意，不等同於情境分析或自動替補。

### B. Competition Demonstration Application

已繳交計畫書明確承諾的 72 小時展示能力暫時保留，作為獨立且可辨識的競賽展示應用。此分類是產品邊界決策，不代表程式、路由、state 或部署已獨立。

受保護的展示鏈：

```text
CareNeed／Care Structure 事實
→ 指定照顧者 72 小時無法照顧
→ 適用 Occurrences
→ Coverage Analysis
→ Care Gap／衍生計畫
→ 一般 Action 的建立、指派與明確 Acceptance
→ Re-analysis
```

- 維持 `COVERED`、`UNCONFIRMED`、`UNCOVERED`、`UNKNOWN` 的區分，不把資料不足或未確認轉為已承接。
- `COVERED` 不是實際到場、服務可得或成功執行保證。
- Care Gap 與衍生計畫是分析結果，不是新的資料授權或責任真相。
- 沿用 Core 的普通 Action lifecycle、授權與可追溯語意，不建立第二套 Membership、Grant 或責任模型。
- 展示應用不得成為 Core 的必要依賴；未來採用受控的單向應用介面，Core 可以獨立完成核心流程。
- 現有 24 小時、7 天或更長情境本輪原樣保留；本決策不新增其 Core 要求或後續擴充授權。
- 保留既有展示所需的人工確認及 deterministic mock 限制，不宣稱 Production AI、風險模型或真實照護成效。

### C. Historical Runtime

歷史獨立產品的舊頁面、路由、state、資料模型及情境流程屬於非核心歷史模組，應分階段退役。不得僅依名稱或目錄直接刪除。

退役前必須完成路由與呼叫鏈盤點，確認 Auth 登入／回呼、共用 Supabase Client、帳號對應、授權、歷史資料與稽核紀錄的存續方式。競賽展示應用不因同樣具有情境分析而自動歸入可退役的 Historical Runtime。

### D. Shared Infrastructure

可被不同應用使用的技術基礎，依實際用途保留：

- Auth、登入回呼及 session 處理。
- 共用 Supabase Client 與必要帳號／Identity 對應。
- Core 的 Membership、Relationship、Grant、Record Visibility enforcement。
- 一般 Action 責任歷程、Timeline／Audit 基礎。
- 既有 Migration 鏈、共用驗證工具與資料完整性機制。

共用不代表繼承歷史獨立產品的產品定位。既有 RLS、RPC、Trigger、Migration 或帳號資料表不得因歷史名稱而移除；必須先證明呼叫、資料與安全影響。

### E. Future Development

後續優先順序：

1. 維持 Core 的九項能力、CareNeed／Care Structure 事實及主要協作流程。
2. 隔離 Core 對情境分析 model、engine、state、event 與副作用的直接依賴。
3. 保留可辨識的 72 小時競賽展示，透過 Core 的受控介面讀取事實與執行授權操作。
4. 在 Auth／共用基礎設施與歷史資料安全確認後，逐步退役非核心歷史模組。
5. 依個別核准切片推進持久化、Production 授權、多人 E2E 與營運驗證。

情境分析、Coverage Engine、Care Gap、衍生計畫與獨立風險評分不是 Core 的開發優先項。本決策不是 Phase 2、schema 改動、部署或新增產品功能的執行授權。

## 3. Supersession 與仍有效的規則

| 原紀錄 | 被本決策取代的解讀 | 保留的內容 |
| --- | --- | --- |
| [2026-09-18 Product Decision Record](WINWIN_PRODUCT_DECISION_RECORD_2026-09-18_CARE_CONTINUITY_APPLICATION.md)，§1、§4 的產品範圍解讀 | 將情境分析層納入現行產品範圍及以該兩層作為文件總體範圍 | Core 定位、§2 授權與衍生規則、普通 Action 語意、§5 保護範圍、歷史原文及當時決策證據 |
| [2026-09-18 Product Definition Amendment](WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0_CARE_CONTINUITY_AMENDMENT_2026-09-18.md)，§2–3、§5–6 的產品範圍解讀 | 兩層產品範圍、將情境 golden scenario 納入現行產品展示範圍、24 小時／72 小時／7 天等共同產品範圍；72 小時展示改依競賽應用保護 | 事實模型、來源與責任可追溯、授權及 Action 不可繞過、分析結果非服務保證、歷史原文 |
| [Frozen Product Definition v1.0](WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0.md) | 受前述 amendment 影響的現行產品範圍改以本紀錄解讀 | 原文不修改；未衝突的 Core、安全、責任及歷史保護原則繼續保留 |

Supersession 只涉及現行產品範圍與優先順序，不追溯否定原設計、驗證結果或競賽承諾。其他歷史設計、verification、migration 及正式競賽文件全部保留原文。

## 4. Competition Commitment Preservation

依使用者確認，正式計畫書已繳交且包含 72 小時展示承諾。先前審查的 Repository 本機副本：

- `competition/deliverables/B_馬偕醫護管理專科學校_先吃飯再解決問題.pdf`
- SHA-256：`a321134ea035d7e2d3216f754b347d276b4ecf7dc4d9848228a3496af4247610`
- 正文第 6 頁（PDF 第 7 頁）：72 小時情境、Occurrence／Coverage／Care Gap／衍生計畫、一般 Action 與 Acceptance 後重新分析。
- 正文第 8 頁（PDF 第 9 頁）：分析結果不得形成平行 authority 或冒充 Production 持久化能力。

原指定 Desktop 路徑於先前審查時不存在；此本機副本與實際提交檔案的位元一致性尚未另行確認。本紀錄依人工確認保護已繳交承諾，不宣稱副本一致性已證實。正式 PDF／DOCX、本機副本、source 及 generator 本輪均不修改。

若後續隔離或移除可能影響此展示鏈，該切片必須標示 BLOCKED，先提出保留方式及人工確認。

## 5. Core Dependency Isolation Plan — 尚未執行

已知隔離候選包括：

- `app/src/v2/state/prototypeState.ts` 對 scenario model、Occurrence／temporal engine 的 import、Action 接受後分析副作用及混合 activity sequence。
- `app/src/v2/types/prototype.ts` 的 scenario 型別與共享 Prototype state。
- `app/src/v2/state/PrototypeProvider.tsx` 的情境操作整合。
- `app/src/v2/scenario/` 中事實 CareNeed／Care Structure 與衍生分析模型的邊界。
- 混合 Core／scenario event 的 Timeline selector、demo data、navigation／route integration。

未來切片須先驗證實際檔案及呼叫鏈，將事實模型與授權／責任狀態留在 Core，再隔離分析 adapter 與應用 state。普通 Action 的接受、開始、完成不得要求分析引擎可用；應用的重新分析由應用端觸發。Timeline 必須保留事件身分、來源、順序與歷史可追溯性。

驗收需同時證明「停用展示應用後 Core 仍完整運作」及「受保護的 72 小時展示仍成立」。本輪未變更上述程式或執行其回歸驗收。

## 6. Historical Runtime Retirement Plan — 尚未執行

1. 盤點舊路由、Auth redirect／callback、Supabase Client、帳號 trigger、共用 RLS／RPC、資料與稽核依賴。
2. 先建立或確認可獨立運作的 Auth／共用基礎設施存續入口；不得破壞 session 或授權路徑。
3. 對獨立且無 Core／競賽依賴的舊展示入口，另行核准停用或隔離切片。
4. 若仍有持久化資料，先制定停止寫入、保留歷史、資料遷移及權限策略；有需要時僅提出新的 additive Migration。
5. 每一退役切片通過 Core、Auth、授權、責任歷程與競賽回歸後，才可提出下一切片。

既有 Migration 不刪除、不改寫、不重新編號。本決策不授權 DROP、DELETE、TRUNCATE、歷史資料清除或正式競賽文件改寫。

## 7. 本輪落實範圍與驗收

本輪只新增本紀錄，更新 README、PLAN、Current Status 與必要現行文件索引。既有歷史決策保留原文，以本紀錄宣告取代關係。

驗收要求：

- 現行入口清楚區分 A–E，不再將分析引擎當成 Core 必要依賴。
- 明確標示產品邊界已決定、程式分離尚未完成。
- 72 小時競賽承諾、正式文件、Migration 與歷史紀錄原樣保留。
- 021C 及所有執行前未提交成果原樣保留，不在本輪驗收或宣告完成。
- 文件差異及連結檢查通過；不把既有 Prototype／本機測試 PASS 推論為 Production。
- 不提交、不同步 GitHub、不部署、不開始 Phase 2。

本輪完成後停止，等待人工確認。
