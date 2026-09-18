# WinWin Competition Narrative Revision Draft

> 狀態：**TECHNICAL RELEASE CANDIDATE — FINAL SUBMISSION REQUIRES HUMAN APPROVAL**
> 文件目的：修正 WinWin／備份心產品邊界污染，建立 2026 NTIN-SCIC B 組正文 01–15 頁的 canonical narrative source。
> 固定產品定位：**WinWin 是以高齡者／個案為中心的多角色照顧協作與資訊銜接系統。**

## 全文共同邊界

### Layer 1 — WinWin Collaboration Core

- Care Case／Care Circle
- CareNeed／Care Structure
- Care Update
- Question
- Action
- Assignment／Acceptance／Completion
- Membership／Grant
- Minimum-necessary visibility／record-level visibility
- Timeline／Traceability
- AI Care Draft

### Layer 2 — Care Continuity Application Use Case

- Interruption Scenario
- Occurrences
- Coverage
- Care Gap
- Derived Care Backup Plan
- Backup Action
- Re-analysis
- Resource Direction

Layer 2 是 Phase 3 已實作、可展示且具工程驗證的應用情境，但不是 WinWin 的整體產品定義。

### 全文固定安全表述

- 目前成果是使用完整虛構資料的 in-memory Frontend Prototype。
- Prototype 的前端 guard 不是 Production 安全邊界。
- Local backend／authority foundation 有本機驗證證據，但正式 content persistence、Production RLS／RPC、安全 enforcement 及真實多人 E2E 尚未完成。
- AI Care Draft 是 deterministic mock，只產生需人工檢視與確認的草稿，不建立正式 CareNeed、Care Update、Question、Action、Coverage 或 Backup Plan。
- 不宣稱已投入長照現場、已產生照護成效、已完成商業化或已成為 production-ready 系統。

---

## 正文 01｜執行摘要

### 建議標題

**執行摘要｜讓重要照顧資訊有來源、責任有狀態、協作過程可追蹤**

### 完整文案

#### 一句話說明

WinWin 是以高齡者／個案為中心的多角色照顧協作與資訊銜接系統。它讓家庭照顧者、其他家屬及經適當授權的專業人員，在符合個案關係、照顧目的、資料範圍與有效期間的前提下，共享完成當次協作所需的最低必要資訊，理解發生了什麼、需要處理什麼、由誰承接，以及目前處理到哪裡。

#### 核心協作主幹

```text
Care Case／Care Circle
→ CareNeed 或 Care Update
→ 在適當範圍分享
→ Question 或 Action
→ Assignment
→ Acceptance
→ In Progress
→ Completion
→ 確認結果、持續追蹤或建立新 Action
→ Timeline 保留 Action 狀態、來源、時間與責任歷程
```

WinWin 不把「資訊已出現在畫面」當成對方已理解，也不把「已指派」當成已接受，不把「Action 已完成」當成原始 Question 已解決。產品價值在於清楚區分資訊、責任與處理狀態，讓跨角色協作不再只依靠零散訊息或口頭交代。

#### 目前可展示成果

- Care Case、Care Circle、CareNeed（照顧需求）、Care Structure（照顧角色與責任結構）與主要照顧角色的虛構展示。
- Care Update（照顧近況更新）、Question（待確認問題）、Action（待承接行動事項），以及 Assignment（責任指派）、Acceptance（明確接受承接）、In Progress 與 Completion（完成行動）的狀態區分。
- Invitation、Membership（個案成員關係）、Grant（特定目的與範圍的授權）、服務期間與最低必要資訊投影的 Prototype 流程。
- Timeline／activity history 可呈現 Action 狀態、來源、作者、時間及 responsibility history；Scenario 建立與各次分析尚未形成完整 audit event。
- AI Care Draft 的 deterministic（相同輸入得到相同結果的固定規則）mock 整理、人工修改與確認流程。
- Phase 3 Care Continuity 應用情境：Interruption Scenario、Occurrences、Coverage（備援覆蓋狀態）、Care Gap（照顧缺口）、Derived Care Backup Plan（動態推導的照顧備援整理）、Backup Action 與 Re-analysis（重新分析）。

#### 完成度邊界

上述功能目前是使用虛構資料的 in-memory Frontend Prototype。Supabase migration 與 authority foundation 具有本機驗證證據，但 WinWin 正式 content persistence、Production RLS／RPC、安全 enforcement、真實多帳號協作與 E2E 尚未完成。Prototype 的前端 guard 不是 Production 安全邊界。

### 內容屬性

- **Repository evidence：** README 產品定位；Product Definition & Boundary；Prototype types/state/pages/tests；Phase 3 regression evidence。
- **產品定位：** 個案中心、多角色資訊銜接、責任狀態、最低必要資訊及可追溯性。
- **Prototype：** 所有目前可點擊流程及 Phase 3 Care Continuity use case。
- **Production future work：** persistence、RLS／RPC、正式安全 enforcement、真實多人 E2E。
- **商業假設：** 本頁不提出市場或營收結論。

---

## 正文 02｜問題與場域需求

### 建議標題

**問題與場域需求｜資訊分散、責任狀態不清與交接脈絡中斷**

### 完整文案

臺灣進入超高齡社會後，家庭、社區、長照服務與醫療專業之間的協作需求更加重要。然而，多角色參與不等於資訊自然連續。照顧變化可能分散在通訊軟體、電話、紙本、個人記憶或不同服務單位的正式紀錄中，使下一位參與者難以快速理解必要脈絡。

WinWin 聚焦以下具體問題：

1. **不知道發生了什麼。** 同一項照顧變化由不同角色在不同時間看到，來源、發生時間與紀錄時間可能混在一起。
2. **不知道哪些資訊可以分享。** 家屬與專業人員需要的資訊不同，為了方便交接而分享完整紀錄，可能超出當次協作的最低必要範圍。
3. **不知道目前需要處理什麼。** Care Update、Question 與 Action 若混在同一則訊息中，容易把「知道了」誤認為「已有人處理」。
4. **不知道由誰負責或是否已接受。** 指派不等於接受；接受不等於已開始；完成也不代表原始問題已解決。
5. **不知道處理到哪裡。** 缺少清楚的 Timeline、責任週期與 completion note，後續人員只能重複詢問。
6. **關係失效後仍可能留下錯誤存取或未完成責任。** 專業服務到期、Membership 撤銷或成員離開時，內容存取與 Action reassignment 必須分開處理。

通訊群組適合快速聯絡，但不天然提供 record-level visibility、明確 responsibility lifecycle 或可追溯的版本與歷程；機構正式紀錄則服務於各自的法定與營運目的，不一定直接解決家庭與跨服務角色間的協作銜接。WinWin 不取代這些工具，而是補足不同角色之間「必要資訊如何安全地被理解、責任如何明確承接、後續如何追蹤」的缺口。

Care Continuity 是其中一個重要情境：當某位照顧成員在一段期間不可用時，既有 CareNeed、Care Structure 與 Action 狀態可進一步用來檢查哪些需求已有安排、哪些仍待確認。此情境說明 WinWin Collaboration Core 的延伸價值，但不取代上述整體問題定義。

### 內容屬性

- **Repository evidence：** README 核心問題；Product Boundary 第 3、7、8、9、10 節。
- **產品定位：** 六項跨角色資訊與責任斷點。
- **Prototype：** Care Update／Question／Action、最低必要投影、到期／撤權與 reassignment 展示。
- **Care Continuity use case：** 僅最後一段，作為其中一種高影響情境。
- **Production future work：** 正式 record-level enforcement 與撤權後端行為。
- **商業假設：** 尚未證明問題發生頻率或節省時間幅度。

---

## 正文 03｜目標使用者與使用情境

### 建議標題

**目標使用者與使用情境｜同一個案，不同角色、目的與資訊範圍**

### 完整文案

WinWin 以高齡者／個案為協作中心，不把個案永久綁定單一家庭成員、帳號或服務單位。核心角色包括：

| 核心角色 | 主要協作需求 | Prototype 可展示內容 |
|---|---|---|
| 高齡者／個案 | 在適用情境參與自己的照顧安排，或由照顧圈協助 | 產品概念；直接操作仍待驗證 |
| 家庭照顧者 | 建立 CareNeed、記錄照顧變化、提出問題、建立及追蹤 Action | CareNeed、Care Update、Question、Action 與 Timeline |
| 家屬／其他協作者 | 在適當範圍理解個案資訊、回應責任、完成被指派事項 | 最低必要資訊投影、Acceptance、Completion |
| 經適當授權的專業人員 | 提供專業協作資訊、提出或回應問題、完成與服務目的相符的事項 | 虛構護理師情境、專業紀錄 Prototype、服務期間權限 |

WinWin 的典型協作情境包括：家屬記錄食量減少並請其他家人持續觀察；照服員回報移位方式需要確認；護理師在服務目的與分享範圍內提供照顧更新；某項 Action 被指派、接受、處理並留下 completion note；原始 Question 再由有權角色判斷已解決、需追蹤或需建立新 Action。

Alternative／Backup Caregiver 不作為 WinWin 的核心通用角色，而是 Care Continuity 應用情境中的特定角色：當某項 CareNeed 在指定期間需要替代安排時，具適當 Membership 與 Grant 的家屬、協作者或服務角色可被指派為該項 Backup Action 的 assignee。

### 內容屬性

- **Repository evidence：** Prototype identities、Care Circle、professional records、Question／Action tests。
- **產品定位：** 四類核心角色與個案中心協作。
- **Prototype：** 角色切換、虛構個案、最低必要投影及 action lifecycle。
- **Care Continuity use case：** Alternative／Backup Caregiver 僅在最後一段出現。
- **Production future work：** 真實使用者驗證、正式 professional verification、Production authorization。
- **商業假設：** 尚未確認主要採購者或最常使用角色。

---

## 正文 04｜現有方案與市場缺口

### 建議標題

**現有方案與市場缺口｜方案類型與功能設計比較**

### 完整文案

本頁是依公開資料整理的「方案類型與功能設計比較」，不是對所有市場產品完成的全面功能驗證。公開資料顯示，臺灣已有家庭照顧紀錄、共享行事曆、機構照護 SaaS、跨專業紀錄與照護人力媒合等方案。WinWin 不宣稱取代上述產品，也不宣稱臺灣唯一。其待驗證的差異化在於：以個案為中心，把資訊來源、分享範圍、Question、Action、責任狀態及 Timeline 放在同一個協作脈絡中。

| 比較面向 | 通訊／共享紀錄 | 一般任務工具 | 機構照護系統 | WinWin Prototype |
|---|---|---|---|---|
| 照顧資訊來源與時間 | 可記錄，但格式不一 | 非主要設計 | 視系統而定 | 可展示作者、來源、occurred／recorded time |
| Question 與 Action 分離 | 通常靠文字理解 | 任務為主 | 視流程而定 | Prototype 明確分離 |
| Assignment／Acceptance／Completion | 容易以訊息回覆替代 | 通常支援部分狀態 | 視系統而定 | 狀態語意可展示，完成不自動解決 Question |
| Case／record visibility | 群組成員通常看到相同內容 | 多為專案層權限 | 視產品與機構治理而定 | Prototype 展示 case access 與 record projection 分離 |
| Membership／Grant／有效期間 | 非主要設計 | 非照顧情境設計 | 視系統而定 | 產品概念及前端流程可展示 |
| Care Continuity 分析 | 非主要功能 | 非主要功能 | 公開資料未確認 | Phase 3 deterministic use case 可展示 |

此比較只能說明公開功能與 WinWin Prototype 的設計假設，不能把競品網站未提及的功能直接判定為不存在。WinWin 是否能以較低操作負擔改善跨角色理解與責任銜接，仍需透過使用者任務測試與場域驗證。

### 內容屬性

- **Repository evidence：** competitor evidence review；Prototype collaboration／authorization contracts。
- **產品定位：** 比較軸改為資訊、責任、授權與追蹤。
- **Prototype：** WinWin 欄位均限於目前可展示能力。
- **Care Continuity use case：** 僅作最後一項差異化能力。
- **Production future work：** 正式權限、機構整合及跨系統 interoperability。
- **商業假設：** 差異化與操作負擔尚待驗證。

---

## 正文 05｜WinWin 解決方案

### 建議標題

**WinWin 解決方案｜把照顧資訊、問題與責任放回同一個協作脈絡**

### 完整文案

| 現場問題 | WinWin 對應方法 | 預期輸出 |
|---|---|---|
| 照顧需求與最新變化散落 | 以 Care Case 整理 CareNeed、Care Structure 與 Care Update | 個案中心的必要協作脈絡 |
| 不知道資訊從哪裡來 | 保留 author、source、occurred／recorded time 與版本關係 | 可理解、可追溯的資訊來源 |
| 問題與待辦混在同一則訊息 | 分開建立 Question 與 Action | 問題狀態與工作狀態不互相代替 |
| 指派被誤認為已承接 | 分離 Assignment、Acceptance、In Progress、Completion | 可判斷目前責任狀態 |
| Action 完成後仍不知道結果 | completion note 與 Question／後續狀態分開確認 | 已解決、持續追蹤、轉介或新 Action |
| 為了交接而過度分享 | Membership、Grant、目的、範圍、期限與 record projection | 最低必要資訊視圖 |
| 成員離開後責任中斷 | 撤權與歷史追溯分離，未完成 Action 標示 reassignment | 不延續錯誤存取，也不消失歷史責任 |

#### 核心價值

- **對家庭：** 讓重要照顧變化不只停留在聊天訊息，而能看見來源、問題與處理狀態。
- **對家屬／協作者：** 清楚知道自己被請求處理什麼、需要何時回應，以及完成後應留下什麼結果。
- **對專業人員：** 在不取代正式紀錄的前提下，依服務目的與資料範圍提供完成協作所需的資訊。
- **對服務單位：** 未來可在不擴大資料揭露的前提下，降低跨角色交接中的責任模糊與重複詢問；此效益仍待實證。

#### Care Continuity 應用情境

Phase 3 經明確產品決策，將 deterministic Care Continuity capabilities 作為 WinWin Collaboration Core 下的一個應用情境整合。它利用既有 CareNeed、Care Structure、Membership 與 Action lifecycle，建立中斷情境、分析 Coverage，並把具體缺口轉成仍須明確接受的 Backup Action。

### 內容屬性

- **Repository evidence：** CareNeed、Care Update、Question、Action、Membership／Grant、professional record projection、Phase 3 source/tests。
- **產品定位：** 表格七項方法與四項核心價值。
- **Prototype：** 目前所有流程均為 in-memory 展示。
- **Care Continuity use case：** 最後一節，明確置於 Collaboration Core 之下。
- **Production future work：** 正式 persistence、RLS／RPC、audit write 與真實多人協作。
- **商業假設：** 降低責任模糊與重複詢問尚待驗證。

---

## 正文 06｜Care Continuity 應用情境

### 建議標題

**Care Continuity 應用情境｜林奶奶的 72 小時虛構示範**

### 完整文案

> 本頁是用來說明 WinWin Care Continuity 邏輯的虛構情境示意，不是 WinWin 的整體產品定義。林奶奶及所有人物、服務、照顧事項與時間均為完整虛構資料；下表不是 current Prototype fixture 的逐項輸出，也不是真實個案、服務紀錄、系統執行結果或臨床案例。

#### 情境流程

```text
既有 CareNeed 與 Care Structure
→ 選擇一位暫時不可用的成員與 72 小時期間
→ 產生該期間 Care Occurrences
→ 依目前成員、責任類型與接受狀態分析 Coverage
→ 區分 COVERED／UNCONFIRMED／UNCOVERED／UNKNOWN
→ 對具體 Care Gap 推導 Prototype Care Backup Plan
→ 建立 Backup Action
→ 替代者明確接受
→ Re-analysis
→ 更新為目前資料已有備援
```

| 時間 | CareNeed | 協作狀態 | 分析結果 | 下一步 |
|---|---|---|---|---|
| 第 1 日 08:30 | 早餐協助 | 女兒不可用；兒子已接受相符 Action | COVERED／已有備援 | 保留接受來源與責任歷程 |
| 第 1 日 12:00 | 午餐協助 | 已指派、尚未接受 | UNCONFIRMED／尚待確認 | 請 assignee 明確回應 |
| 第 1 日 20:00 | 如廁／移位協助 | 目前無相符安排 | UNCOVERED／沒有替代安排 | 建立 Backup Action |
| 每日晚間 | 安全確認 | 只有 daypart、無可信確切時間 | temporal uncertainty | 補齊時間資訊後再分析 |

Backup Action 使用 WinWin 一般 Action lifecycle：建立不等於接受，接受不等於完成。接受後的 Re-analysis 只表示目前 Prototype 資料中已有相符安排，不保證實際到場、服務品質、長照資格、資源名額或政府核准。Derived Care Backup Plan 是動態推導的 Prototype view，不是正式醫療／長照照護計畫，也未持久化至 Production database。

### 內容屬性

- **Repository evidence：** Phase 3 careNeedModel、careStructure、occurrenceEngine、coverageEngine、backupPlan、相關 tests。
- **產品定位：** 無；本頁明確是 Layer 2 use case。
- **Prototype：** 全頁均為 deterministic in-memory Prototype。
- **Care Continuity use case：** 全頁。
- **Production future work：** persistence、正式資源資料、eligibility／availability 整合均未完成。
- **商業假設：** 尚未驗證家庭是否願意以此流程建立備援。

---

## 正文 07｜核心功能與完成度

### 建議標題

**核心功能與完成度｜Collaboration Core 為主，Care Continuity 為應用情境**

### 完整文案

| 產品層級／模組 | 目前可展示內容 | 真實完成度 |
|---|---|---|
| Care Case／Care Circle | 多角色個案空間、目前有效參與者與關係投影 | in-memory Frontend Prototype |
| CareNeed／Care Structure | 持續照顧需求、目前責任者、explicit Primary Caregiver | Phase 3 in-memory Prototype |
| Care Update | Observation／Arrangement 等照顧更新、來源、時間與分享範圍 | in-memory Frontend Prototype |
| Question | 建立、回答、獨立解決；不因 Action 完成自動解決 | in-memory Frontend Prototype |
| Action lifecycle | Assignment、Acceptance、In Progress、Completion、completion note、reassignment | in-memory Frontend Prototype |
| Invitation／Membership／Grant | 邀請、最低必要預覽、接受／拒絕／撤回／逾期；服務期間與 grant path 模擬 | Product contracts＋Frontend Prototype；非 Production enforcement |
| Record visibility | case access 與 content projection 分開；家屬最低必要投影 | Frontend selectors／guards；非 Production RLS |
| Timeline／責任歷程 | Action lifecycle、Assignment、Acceptance、In Progress、Completion、作者、來源與責任歷程 | in-memory Prototype；Scenario／analysis／plan derivation／re-analysis 尚未形成完整 event trace |
| AI Care Draft | deterministic mock、可編輯草稿與人工確認 | 非正式 LLM；不寫入正式紀錄 |
| Care Continuity use case | Scenario、Occurrences、Coverage、Care Gap、Derived Plan、Backup Action、Re-analysis | Phase 3 Prototype 已實作；Gap／Plan 依目前 state 動態推導，未 Production 持久化 |
| Backend／authority foundation | Migration、ACL／RLS design 與 local verification evidence | 本機 foundation；尚未 formal Production cutover，正式 content backend 未整合 |
| Production deployment | 真實多人 persistence、RLS／RPC、安全 enforcement、E2E | 尚未完成／未驗證 |

#### 工程驗證

2026-09-18 本輪重跑結果為 App 32 個 test files、389 tests、0 failures，typecheck 與 Vite build PASS；Foundation default suite 662／662 PASS；Migration manifest 10／10 PASS。Production-local 驗證為 `BLOCKED / INSUFFICIENT_EVIDENCE` (`CONFIG_RESERVATION_CARDINALITY`)，這是本機 evidence 不足，不是 Production failure。上述數字只代表 Prototype／foundation engineering verification。

這些是 Prototype engineering verification，不等於使用者驗證、臨床有效性、照護成效、Production security、商業模式或市場驗證。

### 內容屬性

- **Repository evidence：** 全表與工程數字。
- **產品定位：** Collaboration Core／use-case 分層方式。
- **Prototype：** 表中明示為 Prototype 的模組。
- **Care Continuity use case：** 單獨一列，不主導整張表。
- **Production future work：** 最後兩列及安全說明。
- **商業假設：** 無。

---

## 正文 08｜Care Continuity 模組

### 建議標題

**Care Continuity 模組｜以 Collaboration Core 資料進行可解釋分析**

### 完整文案

Care Continuity 模組不是獨立 authority 系統，也不建立第二套成員、權限或任務模型。它使用 WinWin Collaboration Core 已存在的 CareNeed、Care Structure、Membership 與 Action lifecycle，在一個指定情境與期間內進行 deterministic analysis。Care Gap 與 Derived Care Backup Plan 都是依目前 Prototype state 動態推導的結果，不是另一套 authority source，也不是 Production database 中的正式紀錄。

| 概念 | Prototype 定義 | 產品邊界 |
|---|---|---|
| CareNeed | 平常持續存在或一次性需要完成的照顧需求 | 不等同協作 Action |
| Care Structure | 成員、主要照顧者及目前責任的可見結構 | 不推論法律或臨床責任 |
| Interruption Scenario | 指定一位不可用成員與有限期間 | 只是 Layer 2 情境輸入 |
| Care Occurrence | 依 recurrence 與可信時間產生的單次需求 | 時間不足保留 temporal uncertainty |
| Coverage | 依責任種類、成員可用性及 Action 接受狀態判斷 | 不把可能人選當成已確認 |
| Care Gap | 目前資料支持沒有相符替代安排的 occurrence | 不是醫療風險或危急分數 |
| Derived Care Backup Plan | 依 Scenario、CareNeeds、Occurrences、Coverage 與 Actions 動態推導 | 非正式照護計畫、未 Production 持久化 |
| Backup Action | 針對具體缺口建立的一般 Action | 建立不等於接受；沿用通用 lifecycle |
| Re-analysis | 在 Action 狀態改變後重新執行 deterministic analysis | 不代表實際服務已發生 |
| Resource Direction | 顯示可進一步了解的支援方向 | 不代表資格、可用性、名額或核准 |

家屬端可呈現「已有備援、尚待確認、沒有替代安排、資料不足、時間資訊需要確認」。正式 engine 狀態仍維持 COVERED、UNCONFIRMED、UNCOVERED、UNKNOWN，temporal uncertainty 另行處理。此模組不建立 risk score 或 resilience score。

### 內容屬性

- **Repository evidence：** Phase 3 source、types 與 tests。
- **產品定位：** 第一段說明它依附 Collaboration Core，而非產品本體。
- **Prototype：** 全部功能均是 Prototype。
- **Care Continuity use case：** 全頁。
- **Production future work：** 正式 persistence、服務資料與規則治理。
- **商業假設：** 無。

---

## 正文 09｜系統與技術架構

### 建議標題

**系統與技術架構｜產品概念、Frontend Prototype 與 Production foundation 分層**

### 完整文案

#### 目前 Frontend Prototype

```text
React／TypeScript UI
→ PrototypeState
   ├─ Identity／Invitation／Membership／Grant
   ├─ Care Case／Care Circle
   ├─ CareNeed／Care Update／Question／Action
   ├─ Timeline／Professional Record projection
   └─ Care Continuity deterministic engines
→ Fictional in-memory data
```

所有頁面共用一個 PrototypeState graph；不得將身份、個案、問題、Action 或權限重新建立成頁面各自的 competing truth。重新整理後狀態重置，Prototype 不連線正式 WinWin content backend。

#### Authority 與資料邊界

- Identity verification 不等於 case access。
- Invitation 不等於 Membership。
- Membership 不等於擁有全部資料權限。
- Grant 必須在特定目的、範圍、能力與有效期間內成立。
- Case access 與 record/content visibility 是不同判斷。
- Action assignment 不得自動建立 Membership 或 Grant。
- 前端 selectors 與 guards 僅展示產品流程，不構成 Production authorization boundary。

#### Production 尚需

未來正式系統仍需完成 content persistence、正式 session、SECURITY DEFINER RPC／mutation boundary、record-level RLS、audit write、撤權與資料保留政策、error handling、監控、備份還原、效能驗證及真實多帳號 E2E。現有 local authority foundation 不代表上述能力已上線。

### 內容屬性

- **Repository evidence：** Technical Handoff、authorization contracts、PrototypeState、migrations／verification docs。
- **產品定位：** Authority 是協作治理，不是產品主流程的替代品。
- **Prototype：** React／PrototypeState 與 guards。
- **Care Continuity use case：** 架構樹中的 application engine 分支。
- **Production future work：** 最後一節全部。
- **商業假設：** 無。

---

## 正文 10｜AI 與智慧科技應用

### 建議標題

**AI 與智慧科技應用｜AI 協助整理，責任與授權由明確規則控制**

### 完整文案

WinWin 將 AI 與 deterministic rules 分工處理：自然語言輸入具有彈性，未來可由語言模型協助找出可能的照顧事項、時間與待確認欄位；責任狀態、授權、Action transition、Occurrence 邊界與 Coverage 則必須使用可重現、可測試、可說明的規則。

目前 AI Care Draft 是固定虛構案例的 deterministic mock：

```text
照顧敘述輸入
→ 形成結構化草稿
→ 標示缺漏或不確定資訊
→ 使用者檢視與修改
→ 使用者確認草稿
→ 目前停止，不自動正式寫入
```

AI 不建立正式 CareNeed、Care Update、Question 或 Action；不決定 Membership、Grant 或分享範圍；不決定 Coverage；不建立正式 Care Backup Plan；不自動指派任何人；不進行醫療診斷、風險分數、資格判定或服務可用性推論。

若未來導入正式模型，仍需建立資料最小化、合法目的、同意、去識別化、模型版本、輸出評估、錯誤回復及人工覆核機制。AI 的角色是降低整理負擔，不取代高齡者、家庭照顧者或專業人員的決策。

### 內容屬性

- **Repository evidence：** AI Care Draft source 與 13／13 tests。
- **產品定位：** AI 是 assistive input mechanism，不是 WinWin 本體。
- **Prototype：** deterministic mock 與 human confirmation。
- **Care Continuity use case：** 只在「不決定 Coverage／Plan」邊界中提及。
- **Production future work：** 正式模型治理與合法資料流程。
- **商業假設：** 尚未驗證 AI 是否降低輸入負擔。

---

## 正文 11｜商業與營運模式假設

### 建議標題

**商業與營運模式假設｜以多角色協作價值逐步驗證**

### 完整文案

目前無付費客戶、正式合作、營收、市占率或場域成效證據。以下 B2C、B2B、B2B2C、收益模式、通路與合作對象均為待驗證的商業模式假設，不是已確認的 business model 或既成營運成果。

| Business Model Canvas | 保守假設 |
|---|---|
| 潛在服務對象／客群假設 | B2C 家庭照顧者與家屬；B2B 長照／社區／照顧服務單位；B2B2C 由服務單位支持家庭使用；均待驗證 |
| 核心價值 | 讓重要照顧資訊有來源、責任有狀態、協作過程可追蹤，並在適當資訊範圍內減少責任混淆 |
| 家庭價值假設 | 讓不同家屬理解最新變化、待處理事項、承接者與處理進度 |
| 服務單位價值假設 | 在不取代正式紀錄的前提下，改善跨角色銜接、最低必要資訊分享與服務到期後的責任處理 |
| 通路假設 | 家庭照顧者支持據點、長照／社區單位、專業人員轉介、校園與社會創新場域 |
| 收益假設 | 家庭基礎功能免費或低門檻；機構依個案、帳號或服務模組訂閱；價格與付費意願待驗證 |
| 關鍵活動 | 產品開發、可用性測試、專業審查、資安／法規、導入與客服 |
| 關鍵夥伴假設 | 家庭照顧支持單位、長照服務提供者、社區據點及學研／育成資源；目前未宣稱已建立合作 |
| 成本結構 | 開發維運、雲端、模型、資安／法規、研究、導入與教育訓練；金額待詢價 |

首要商業驗證問題包括：哪一類使用者最常遇到跨角色資訊與責任斷點；誰願意持續輸入或確認資訊；誰擁有採購權；何種導入方式不增加第一線重複登打；家庭端與機構端分別願意為何種價值付費。

Care Continuity 可作為未來可選應用模組之一，但不作為 WinWin 唯一價值主張或唯一收費理由。

### 內容屬性

- **Repository evidence：** 核心價值與功能邊界；無營運數字證據。
- **產品定位：** 核心價值、家庭與服務單位價值。
- **Prototype：** 支持價值假設的可展示流程。
- **Care Continuity use case：** 最後一段，僅為可選模組假設。
- **Production future work：** 正式導入、維運與安全能力。
- **商業假設：** 本頁除現況聲明外均為待驗證假設。

---

## 正文 12｜市場需求與競爭定位

### 建議標題

**市場需求與競爭定位｜以家庭照顧情境為起點的多角色協作工具**

### 完整文案

人口高齡化與長照政策發展支持「照顧協作重要性提高」的需求背景，但不能直接換算成 WinWin 可取得的市場規模。家庭紀錄、共享行事曆、機構 SaaS、醫療／護理正式系統與人力媒合服務皆已存在，WinWin 必須以具體任務證明其協作價值，而不能只靠功能數量主張差異。

#### 競爭定位假設

WinWin 的競爭定位假設為：**以家庭照顧情境為起點，讓經適當授權的家屬與專業角色參與，並以個案資訊銜接、責任狀態與協作歷程為核心的多角色照顧協作工具。** 此定位尚未經市場驗證。

其差異化假設包括：

- Care Update、Question 與 Action 的語意分離。
- Assignment、Acceptance、In Progress、Completion 與 Question resolution 的狀態分離。
- 個案關係、目的、資料範圍與有效期間的治理概念。
- Case access 與 record-level minimum-necessary projection 分開。
- Timeline 保留 Care Update、專業紀錄、Action 狀態與責任歷程；Scenario 建立及各次分析尚未形成完整 event trace。
- Care Continuity deterministic use case 可在上述核心資料上提供進一步分析。

#### SWOT

| 優勢 | 限制 | 機會 | 風險 |
|---|---|---|---|
| 問題聚焦於多角色資訊與責任銜接；狀態語意及治理邊界清楚；已有可點擊 Prototype | Prototype 與正式產品仍有落差；尚無場域、使用者成效與付費驗證；輸入負擔待測 | 超高齡社會、家庭支持、醫照銜接與服務整合需求；跨域合作可能 | 既有產品擴充相似能力；個資與法規風險；重複登打；錯誤或過期資訊形成假安全感 |

### 內容屬性

- **Repository evidence：** 功能與治理差異；競品 evidence ledger。
- **產品定位：** 競爭定位與差異化六點。
- **Prototype：** 目前差異化只能以 Prototype 證明可展示。
- **Care Continuity use case：** 差異化的最後一點，不是主定位。
- **Production future work：** 正式整合及降低輸入負擔。
- **商業假設：** 定位與 SWOT 均待市場／使用者驗證。

---

## 正文 13｜推廣策略與發展路徑

### 建議標題

**推廣策略與發展路徑｜先驗證協作閉環，再進入小規模場域**

### 完整文案

| 階段 | 核心工作 | 通過條件 | 對外表述 |
|---|---|---|---|
| 1 Prototype | 維持 Collaboration Core 與 Care Continuity use case 的可展示流程及 regression baseline | 核心流程可完成、狀態可理解、錯誤可回復 | 目前所在階段 |
| 2 Usability validation | 測試 CareNeed／Update、Question、Action、Assignment、Acceptance、Completion 與 Timeline 任務 | 不同角色能正確理解資訊、責任與進度；問題清單可追蹤 | 預計驗證 |
| 3 Professional review | 邀請長照、護理、社工／個管等角色審查詞彙、最低必要資訊與專業邊界 | 無誤導專業、服務資格或正式紀錄的表述 | 規劃中 |
| 4 Security／backend completion | 完成正式 persistence、RLS／RPC、audit、撤權與 multi-account E2E | A／B 可協作，未授權 C 無法存取；錯誤與復原機制明確 | 未完成 |
| 5 Pilot | 以去識別或低風險方式進行小規模場域試行 | 倫理、同意、退出、事故處理及人工支持完成 | 未開始 |
| 6 Partnership／commercial validation | 比較 B2C／B2B／B2B2C 導入成本、採購與付費價值 | 形成經驗證的價值與成本假設 | 未建立合作 |

#### 第一輪核心任務

```text
User A 建立 Care Update 或 Question
→ 在適當範圍分享
→ 建立並指派 Action 給 User B
→ User B 明確接受
→ User B 處理並完成，留下 completion note
→ 授權成員從 Timeline 理解來源、責任與結果
→ Action 完成後另行確認原始 Question 狀態
```

Care Continuity 情境作為第二組任務，測試使用者能否理解 Coverage、等待確認、Care Gap、Derived Plan 與 Re-analysis。推廣不以醫療成效或已降低照顧中斷作為宣稱。

### 內容屬性

- **Repository evidence：** Collaboration Core happy path、Prototype limitations、Phase 3 use case。
- **產品定位：** 第一輪任務完整呈現 WinWin 協作主幹。
- **Prototype：** 階段 1–2。
- **Care Continuity use case：** 第二組驗證任務。
- **Production future work：** 階段 4–6。
- **商業假設：** partnership／commercial validation 尚未開始。

---

## 正文 14｜可行性、效益與驗證方法

### 建議標題

**可行性、效益與驗證方法｜區分工程證據、使用價值與 Production 安全**

### 完整文案

| 面向 | 已驗證／可重跑證據 | 尚待驗證 |
|---|---|---|
| 工程可行性 | 本輪重跑 App：32 test files／389 tests／0 failures；typecheck／build PASS。Foundation：662／662 PASS | 整合測試、效能、failure recovery 及 Production operation；Production-local 目前為 BLOCKED／INSUFFICIENT_EVIDENCE，不是 Production failure |
| 協作流程 | Prototype 可展示 Care Update／Question／Action／Assignment／Acceptance／Completion，以及 Action 與責任歷程的 Timeline | 真實使用者任務完成率、理解錯誤、完成時間與質性回饋；Scenario／analysis event trace 尚未完成 |
| 責任語意 | Tests 保留指派、接受、開始、完成與 Question resolution 的區分 | 不同角色是否能正確判斷目前責任狀態 |
| 資訊最小化 | Prototype 可展示 sharing scope 與 professional／family projection | 真實情境是否提供足夠但不過度的資訊 |
| 存取治理 | Authority foundation 與 local harness 有證據 | 正式 content persistence、RLS／RPC、撤權、audit、multi-account E2E |
| Care Continuity | 虛構案例可產生 Occurrences、Coverage、Care Gap、Derived Plan 與重析 | 使用者是否理解狀態、專業人員是否認為結果可行且不誤導 |
| AI Draft | deterministic mock 與 13／13 boundary tests | 正式模型品質、隱私、錯誤率及是否降低輸入負擔 |

#### 建議最小驗證指標

1. **資訊理解正確率：** 能否指出發生什麼、來源、需要處理什麼。
2. **責任狀態理解率：** 能否分辨 assigned、accepted、in progress、completed 及 Question resolved。
3. **最低必要資訊適切性：** 是否足以完成任務，且未暴露不必要內容。
4. **協作閉環完成率：** 從 Care Update／Question 到 Action completion 與後續確認能否完成。
5. **操作負擔：** 完成時間、放棄點、重複輸入與角色差異。
6. **Care Continuity-specific comprehension：** 能否分辨 covered、unconfirmed、gap、unknown 與 temporal uncertainty。

所有門檻先建立基線，不預先捏造改善百分比。工程 tests 不得改寫成使用者、臨床、照護成效、市場或 Production security 驗證。

### 內容屬性

- **Repository evidence：** 工程數字與目前 Prototype contracts。
- **產品定位：** 指標 1–5。
- **Prototype：** 已驗證欄位中前端流程與 deterministic rules。
- **Care Continuity use case：** 表格第 6 列與指標 6。
- **Production future work：** 存取治理尚待驗證項目。
- **商業假設：** 尚未設定效益門檻或改善數字。

---

## 正文 15｜團隊、里程碑、法規與結論

### 建議標題

**團隊、里程碑、法規與結論｜以可追溯協作走向可驗證產品**

### 完整文案

#### 團隊分工

| 成員 | 角色 | 真實分工 |
|---|---|---|
| 陳育婷 | 專題主要設計與開發 | 負責 WinWin 核心概念與專題方向、App 架構與功能規劃、Codex／程式開發及 GitHub／版本管理；主要負責 Scenario／Timeline／Coverage、Care Structure／Backup Plan、Prototype 問題修正，以及虛構長照案例、UX／文字與長照官方資源採用的最終決策；主要撰寫及整合競賽計畫書、App 截圖與展示素材、Demo 系統操作與說明、簡報主架構及比賽現場主要系統說明。 |
| 黃唯茜 | 專題協作與測試 | 協助 WinWin 核心概念討論，從使用者角度提供 App 規劃回饋；執行 Scenario／Timeline／Coverage 情境測試、Care Structure／Backup Plan 案例與理解度檢查、Prototype 操作測試及 UX／文字理解檢查；主要協助虛構長照案例設計，並協助整理長照官方資源、競賽資料、App 截圖與展示素材、Demo 測試、簡報整理與練習，以及比賽現場案例、使用情境與測試說明。 |

#### 6 至 12 個月里程碑

| 期間 | 工作 | 所需支持／資源 |
|---|---|---|
| 0–2 月 | 完成競賽資料、Prototype 穩定化與 Collaboration Core usability plan | 依上列真實分工協作 |
| 2–4 月 | 家庭照顧者／家屬任務測試；長照專業審查；修正詞彙與最低必要資訊 | 需研究倫理、招募與專業支持 |
| 4–6 月 | 規劃正式 content backend、Production authorization、audit 與資料治理 | 需資安、法規與 backend 能力 |
| 6–12 月 | 視前階段證據決定 low-risk pilot、合作探索與商業模式驗證 | 不承諾尚未取得的合作 |

#### 智慧財產與法規

程式、設計及內容的權利歸屬須由團隊與學校確認；可評估 WinWin 商標及特定技術流程的保護可能。若處理個人或健康資料，需遵守目的特定、資料最小化、安全維護及適當告知／同意原則。若進行人體研究或蒐集可識別個案資料，應先確認倫理與審查需求。WinWin 不宣稱醫療器材效能，也不取代正式醫療、護理、長照或機構法定紀錄。

#### 結論

WinWin 的核心不是單一照顧中斷模擬，也不是單純保存資料。它以高齡者／個案為中心，讓家庭照顧者、家屬與經適當授權的專業人員，在符合照顧目的、資料範圍與有效期間的條件下，理解重要照顧資訊的來源、辨識尚待處理的 Question 或 Action、明確看見責任是否已被接受，以及追蹤處理進度與後續結果。

目前 Repository 已建立可展示的 Collaboration Core Prototype，並保留清楚的資訊與責任語意；Phase 3 進一步把 deterministic Care Continuity capabilities 整合成其中一個應用情境，證明同一套 CareNeed、Care Structure 與 Action lifecycle 可以支援中斷期間的 Coverage、Care Gap、Derived Care Backup Plan 與 Re-analysis。

現階段成果仍是使用虛構資料的 in-memory Prototype。工程 tests 證明契約可重跑，但不等於使用者、臨床、照護成效、商業模式或 Production security 已驗證。下一步應先驗證不同角色能否在適當資訊範圍內正確理解並完成協作，再逐步完成正式 backend authorization 與小規模場域驗證。

**WinWin 的產品價值是：讓重要照顧資訊有來源、責任有狀態、協作過程可追蹤。**

### 內容屬性

- **Repository evidence：** Collaboration Core、Phase 3 implementation、Prototype／Production limitations。
- **產品定位：** 結論第一段及最後一句。
- **Prototype：** 結論第二、三段中的已完成能力。
- **Care Continuity use case：** 結論第二段，明確標示為其中一個應用情境。
- **Production future work：** backend authorization、場域與成效驗證。
- **商業假設：** 合作、pilot 與商業模式仍待驗證。

---

## 新舊敘事差異摘要

| 面向 | 原文件主敘事 | 修正後主敘事 |
|---|---|---|
| 產品定義 | 主要照顧者中斷時建立備援 | 以個案為中心的多角色照顧協作與資訊銜接 |
| 核心問題 | 誰在中斷期間接手照顧 | 不同角色不知道發生什麼、需要做什麼、由誰負責及處理到哪裡 |
| 核心流程 | Scenario → Coverage → Gap → Backup Plan | Care Update／Question → Action → Assignment → Acceptance → Completion → Outcome／Timeline |
| 核心角色 | 主要照顧者與替代照顧者 | 高齡者、家庭照顧者、家屬／協作者、經授權專業人員 |
| 替代照顧者 | 核心角色 | Care Continuity use case 的特定 assignee |
| 權限治理 | 技術背景 | Collaboration Core 的必要產品能力，但仍非 Production enforcement |
| Phase 3 | WinWin 完整產品 value loop | Collaboration Core 下已實作的 Care Continuity application use case |
| 差異化 | 24h／72h／7d 與 Coverage | 資訊、問題、責任、授權及歷程在同一協作脈絡中 |
| 商業價值 | 將中斷擔心轉成備援安排 | 讓資訊有來源、責任有狀態、協作過程可追蹤 |
| AI | 整理中斷相關輸入 | 通用照顧敘述整理草稿；人工確認；不直接正式寫入 |
| Production 表述 | 已有技術基礎但容易被功能表弱化 | 每頁明確區分 product design、Prototype、local foundation 與 Production future work |

## Human Review checkpoints

1. 是否核准第 01、05、15 頁的新核心價值句。
2. 是否核准第 06、08 頁保留完整 Phase 3，但以 Care Continuity use case 命名。
3. 是否核准第 04 頁的新競品比較軸。
4. 是否核准第 11、12 頁的新商業價值與市場定位。
5. 是否核准第 13、14 頁把 Collaboration Core happy path 設為第一驗證任務。
6. 團隊／學校／指導老師等真實資料是否維持現有封面內容。
7. 團隊成員姓名、角色與實際分工已由 Human Review 提供並納入。
8. 本輪 final audits 通過後，可進入正式文件產生階段。

## Human Review final diff summary

### 本輪已完成的 minor revisions

1. **正文 04：** 標題改為「方案類型與功能設計比較」，並新增限制語句，明確說明這不是對所有市場產品完成的全面功能驗證。保留「不能把競品網站未提及的功能直接判定為不存在」及原有 evidence boundary，未新增任何無證據競品判斷。
2. **正文 11：** `客群` 改為 `潛在服務對象／客群假設`。正文明列 B2C、B2B、B2B2C、收益模式、通路及合作對象全部是待驗證商業假設，不是已確認 business model。
3. **正文 12：** 競爭定位改為「以家庭照顧情境為起點，讓經適當授權的家屬與專業角色參與，並以個案資訊銜接、責任狀態與協作歷程為核心的多角色照顧協作工具」，並明列尚未經市場驗證。頁面標題同步改為「以家庭照顧情境為起點」。
4. **正文 15：** 已移除舊版未完成的團隊分工欄位文字，並依 Human Review 提供的真實資料加入陳育婷與黃唯茜的角色及分工。文案只做篇幅濃縮，未改變責任歸屬；未將黃唯茜描述為程式開發、版本管理或系統架構主要設計者，也未把陳育婷描述為獨立完成全部工作。

### 全文不變的核准邊界

- Layer 1 固定為 WinWin Collaboration Core。
- Layer 2 固定為 Care Continuity Application Use Case。
- 核心價值保留：「讓重要照顧資訊有來源、責任有狀態、協作過程可追蹤。」
- Phase 3 全部工程能力保留，且只描述為 Collaboration Core 下已整合的 Care Continuity application use case。
- 保留「Prototype 的前端 guard 不是 Production 安全邊界。」
- 不宣稱 Production readiness、真實多人安全協作、使用者／臨床／照護成效、市場驗證、正式合作、營收或已降低照顧中斷。

### Pre-generation status

團隊資料已完整。若 final 未完成欄位、product-boundary 及 Prototype／Production claim audits 全部通過，即可解除正式文件產生 blocker；本輪仍不直接產生 PDF。
