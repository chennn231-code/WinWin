# WinWin（高齡支持照顧系統）｜Project Plan

## 1. Project Goal

WinWin 的目標是建立一套以跨角色照顧資訊與責任連續性為核心的高齡照顧協作系統，使長者、家屬與專業照顧人員能在適當權限下理解照顧需求、留下有來源的照顧變化、提出問題、建立行動，並追蹤責任從指派到完成的完整歷程。

本專題以可解釋、可追溯與最低必要資訊為優先，不以未經驗證的風險分數取代具體照顧事實，也不把Prototype工程測試宣稱為真實照護、臨床或Production成效。

## 2. Problem Definition

家庭與專業照顧常由不同角色在不同時間、場域與服務期間共同完成。現有資訊可能分散在口頭交接、訊息與個別紀錄中，造成：

- 照顧需求、變化與來源缺少共同脈絡。
- 後續人員不知道哪些問題仍未解決。
- 指派、接受、進行與完成被混成單一狀態。
- 專業服務結束後，權限與責任可能沒有同步收束。
- 主要照顧者中斷時，家庭只能感覺「有風險」，卻無法指出哪項需求、哪個時間缺少承接。

WinWin要驗證的核心問題是：

> 能否以同一套Case、Membership、照顧需求、責任與Timeline語意，讓照顧資訊可理解、責任可確認，並在照顧中斷情境中指出具體Care Gap？

## 3. Target Users

### Primary users

- 長者或被照顧者本人。
- 主要家庭照顧者。
- 其他家屬與實際協助者。
- 居家服務、日間照顧、護理或其他專業照顧人員。

### Supporting roles

- 負責管理Case參與關係與協作流程的協作管理者。
- 在明確服務目的、範圍與期間內查看或更新資料的專業人員。
- 進行moderated usability testing的主持人與觀察者。

角色名稱不直接等於authority。正式操作必須由有效Membership、Authorization、資料可見性與Action責任狀態共同判定。

## 4. Product Scope

WinWin由兩層構成：

- **Layer 1 — WinWin Collaboration Core：** 產品核心，處理跨角色照顧資訊、責任與可追溯性。
- **Layer 2 — WinWin Care Continuity Application：** 建立在Layer 1上的照顧中斷情境應用。

Layer 2不重新定義WinWin，也不建立第二套membership、authorization、Action lifecycle、Timeline或authority truth。

## 5. Layer 1 — Collaboration Core

Layer 1包括：

- Case
- Membership／Authorization
- CareNeed
- Care Structure
- Care Update
- Question
- Action
- Assignment
- Acceptance
- In Progress
- Completion
- Timeline／Traceability

核心規則：

- Assignment不等於Acceptance。
- Acceptance不等於工作已開始或已完成。
- Action Completion不等於Question Resolution。
- CareNeed是持續照顧需求；Action是需要被承擔與追蹤的協作工作。
- Published content與責任歷程應保留作者、來源、時間與版本關係。
- Membership只表示Case關係，不代表可以查看所有資料。
- 任何正式操作都必須由一條完整且有效的authorization path獨立通過。

## 6. Layer 2 — Care Continuity Application

Layer 2使用Layer 1的CareNeed、Care Structure、Membership、Authorization、Action lifecycle、Timeline與authority semantics，支援「如果明天我不能照顧呢？」情境。

Scenario方向包括：

- 主要照顧者無法照顧24小時。
- 主要照顧者無法照顧72小時。
- 主要照顧者無法照顧7天。
- 長期無法照顧。

分析流程：

```text
Interruption Scenario
→ Occurrence
→ Coverage Analysis
→ Care Gap
→ Derived Care Backup Plan
→ Backup Action
→ Acceptance
→ Re-analysis
```

Coverage states：

- `COVERED`：目前資料中已有符合條件且已接受的安排。
- `UNCONFIRMED`：存在可能安排，但尚待接手確認。
- `UNCOVERED`：目前資料中沒有替代安排。
- `UNKNOWN`：資訊不足，需要人工確認。

`COVERED`只表示目前資料中存在符合條件且已接受的安排，不保證人員或服務實際到場，也不保證照顧一定成功完成。

Care Gap與Derived Care Backup Plan是derived results。Backup Action必須沿用Layer 1的一般Action lifecycle。

## 7. Core User Flow

### Collaboration Core

```text
Case
→ Care Structure／CareNeed
→ Care Update／Question／Action
→ Assignment
→ Acceptance
→ In Progress
→ Completion
→ Timeline／Traceability
```

### Care Continuity Application

```text
Primary Caregiver Interruption
→ Occurrences
→ Coverage Analysis
→ Care Gaps
→ Backup Actions
→ Acceptance
→ Re-analysis
```

Re-analysis只能依據已存在的Case、CareNeed、Occurrence、Coverage與Action狀態重新推導結果，不能建立平行authority。

## 8. MVP Scope

### MUST HAVE

- 使用虛構資料建立可理解的Case。
- 建立CareNeed與Care Structure。
- 顯示Care Update、Question與Action的不同目的。
- 顯示Assignment、Acceptance、In Progress與Completion的不同狀態。
- 保留Timeline與責任歷程。
- 支援主要照顧者中斷情境。
- 將CareNeed展開為具體Occurrence。
- 以`COVERED`、`UNCONFIRMED`、`UNCOVERED`、`UNKNOWN`呈現Coverage。
- 指出具體Care Gap，而不是只給風險分數。
- 從Care Gap建立Backup Action並等待明確Acceptance。
- 接受後重新分析Coverage與Derived Care Backup Plan。

### SHOULD HAVE

- Invitation與多Case工作區。
- 專業服務期間與最低必要資訊展示。
- 專業照顧紀錄與追加式更正。
- Resource Direction資訊方向，但不推論資格、名額、額度或核准。
- 跨角色可理解的錯誤、拒絕與待確認狀態。

### OUT OF SCOPE

- GPS監控。
- 跌倒偵測。
- 情緒聊天或一般陪聊產品。
- 一般健康日誌平台。
- 單純吃藥提醒App。
- 未授權的醫療診斷、疾病預測或臨床風險評估。
- 長照資格、補助、服務名額或核准判定。
- 緊急醫療或即時救援替代方案。

## 9. Prototype Scope

目前Prototype使用React in-memory state與完整虛構資料，目的是驗證：

- 使用者能否理解Case、照顧需求、來源與責任狀態。
- Assignment與Acceptance是否能被正確區分。
- Action Completion與Question Resolution是否不會被混淆。
- 24／72小時等中斷情境是否能指出具體Occurrence與Care Gap。
- Backup Action接受後，使用者是否能理解Coverage重新分析結果。

Prototype重新整理後會重置資料。前端access guard與角色切換只用於產品流程展示，不是Production安全邊界。

## 10. Data／Authorization Direction

Canonical authority方向為：

```text
Authenticated account
→ Logical Identity
→ Case Membership
→ Relationship
→ one complete Grant path
→ record visibility or responsibility decision
→ controlled mutation
→ Timeline／Audit evidence
```

設計原則：

- 不以顯示角色名稱直接授權。
- 不跨多個Grant拼接不完整的權限條件。
- Case、Membership、Relationship、Grant與Record Visibility必須分離。
- Action目前責任由Responsibility Cycle語意表示，歷史不得被覆寫。
- Care Gap與Backup Plan不成為第二套authority。
- Migration、RLS、RPC與Production apply必須另經review及authorization。

## 11. AI Scope

目前合理AI範圍：

- 將自然語言照顧敘述整理成結構化草稿。
- 將來源、時間、需求與待確認欄位整理供使用者檢查。
- 協助使用者辨識尚缺哪些資訊。

固定流程：

```text
照顧敘述
→ 結構化草稿
→ 使用者檢視與修改
→ 使用者確認後使用
```

目前AI Care Draft仍是deterministic mock。它不會自動建立正式CareNeed、Care Update、Question、Action、Coverage或Backup Plan；也沒有已部署的外部生成式AI Production inference。

## 12. Privacy／Safety Boundary

- 開發、測試與展示只使用虛構資料。
- 不將虛構案例描述成真實使用者研究、臨床資料或正式風險評估。
- 不收集超出協作目的的個人、醫療或家庭資訊。
- 專業存取受服務目的、範圍與有效期間限制。
- 衍生摘要、列印與AI草稿不得突破原始資料權限。
- WinWin不提供醫療診斷、處方、緊急服務或長照資格判定。
- 不使用未經研究驗證的醫療風險或照顧韌性分數。
- 顯示`COVERED`不構成服務可取得、到場或成功執行保證。

## 13. Validation Plan

### Functional validation

- CareNeed能產生符合時間範圍的Occurrences。
- 主要照顧者unavailable後，不得把依賴他的Occurrence繼續視為covered。
- 正式服務只能覆蓋實際適用時段。
- 遠距協調不能自動等同實際照顧。
- 未接受的candidate不得自動成為confirmed coverage。
- `UNKNOWN`不得被轉成`COVERED`。
- 24小時與72小時可以產生不同結果。
- Derived Plan能隨Action Acceptance重新分析。

### Usability validation

- 驗證參與者是否理解照顧資訊來源與責任狀態。
- 驗證Assignment與Acceptance的差異。
- 驗證Care Gap與Coverage狀態是否可理解。
- 驗證使用者能否在不閱讀內部技術文件下完成核心任務。

Prototype目前具備moderated usability testing條件；正式human usability evidence只有在真實研究完成、資料經審查後才能宣稱。

### Engineering validation

- Frontend unit、scenario、authorization與regression tests。
- TypeScript typecheck與Production build。
- Migration／RLS／RPC structural及security tests。
- Foundation contract、schema、digest與fail-closed tests。

工程測試PASS不等於Production、使用者、臨床或照護成效驗證。

## 14. Current Completed Work

- WinWin Usability Prototype v1已Freeze。
- Layer 1／Layer 2 Product Governance決策已核准。
- CareNeed、Care Structure、Occurrence、Coverage、Care Gap、Derived Backup Plan、Backup Action、Acceptance與Re-analysis已有Prototype展示與tests。
- Invitation、多Case Workspace與Professional Care Record已有in-memory Prototype展示。
- AI Care Draft deterministic mock及其boundary已有Prototype與tests。
- Foundation deterministic suite在checkpoint時為662／662 PASS。
- Repository hygiene已將generated／cache／temporary artifacts排除於一般Git status。

## 15. Remaining Work

### Product and research

- 完成canonical product、architecture、research、usability與verification documentation structure。
- 正式納入可追溯的虛構家庭案例source。
- 執行並審查moderated human usability research。
- 將Competition source與formal artifacts同步至canonical產品敘事。

### Prototype

- 在不破壞Frozen Prototype的前提下，另行設計後續implementation slices。
- 補足recurrence、applicability與部分Coverage語意時，先以source-faithful test cases證明必要性。
- 保持Care Continuity reuse Collaboration Core的Action與authority語意。

### Production

- 完成內容持久化設計與實作。
- 完成Production RLS／RPC enforcement。
- 完成真實multi-account E2E。
- 完成正式migration／cutover review。
- 建立可稽核的deployment、backup、recovery與operational verification。
- 若導入外部AI，完成資料治理、供應商與安全review。

## 16. Competition Preparation

- 使用canonical README、Plan與Current Status作為唯一產品敘事基準。
- 明確呈現Layer 1產品核心與Layer 2 Care Continuity應用。
- 不把虛構案例、工程tests或Prototype展示改寫成真實成效。
- 更新Competition engineering evidence與current limitations。
- 審查DOCX／PDF author metadata、個資與文件可編輯性。
- 重新生成後逐頁QA並取得Human final approval。

## 17. Repository Canonicalization

### Root authority

- `README.md`：對外專案入口。
- `PLAN.md`：current WinWin Project Plan。
- `docs/project-status/WINWIN_CURRENT_STATUS.md`：單一current snapshot。

### Documentation migration

- 建立`docs/product/`、`docs/usability/`與清楚的verification分類。
- 將current product decisions與architecture移到canonical位置。
- 將歷史資料標示為superseded或移至archive。
- 保留migration與治理audit evidence，但不讓它們冒充current Plan。

### Legacy review

- 歷史「備份心」文件之後另行archive。
- Legacy routes與Migrations 001–008必須先完成runtime dependency review，不能只因名稱較舊而刪除。
- Repository與package名稱只在內容canonicalization完成後變更。

## 18. Roadmap

### Phase A — Root authority

- 完成README、PLAN與Current Status。
- Human review後建立獨立checkpoint。

### Phase B — Canonical documentation

- Product、Architecture、Research、Usability、Verification分類與索引。
- 建立fictional scenario與human research evidence boundary。

### Phase C — Legacy cleanup

- Archive過時root documents與legacy research／specs。
- Review並移除誤導性directory README。

### Phase D — Competition synchronization

- 更新source、generators、DOCX、PDF與metadata。
- Human approval後決定正式artifact tracking方式。

### Phase E — Code／schema legacy review

- 建立legacy routes與migration dependency map。
- 決定保留、隔離、遷移或移除策略。
- 維持migration history與authority safety。

### Phase F — Repository identity

- 內容canonicalization完成後，評估將GitHub repository改名為`winwin-care-collaboration`。
- 更新package、Supabase local project、deployment與external links。

### Phase G — Production implementation

- 依Human review逐slice實作persistence、authorization、RLS／RPC與E2E。
- 通過security、backup／restore、deployment及operational gates後才可宣稱Production readiness。

## 19. Definition of Done

### Canonical repository

- 老師或新協作者只讀README、PLAN與Current Status即可理解WinWin。
- Root documents不再把歷史產品當成current authority。
- Current product、research、usability與verification都有明確canonical入口。
- Legacy內容有清楚archive／supersession標示。

### Prototype

- 使用虛構資料完成Layer 1核心流程與Layer 2中斷情境展示。
- Assignment、Acceptance、Completion與Question Resolution語意不混淆。
- Coverage結果能追溯到Occurrence與來源資料。
- `UNKNOWN`、`UNCONFIRMED`與`UNCOVERED`不被誤報為`COVERED`。
- Prototype限制與Production gaps清楚可見。

### Validation

- Automated tests、typecheck與build通過當次核准gate。
- Human usability evidence只來自實際執行且經審查的研究。
- Competition claims與Repository evidence一致。

### Production

- Persistence、authorization、RLS／RPC、multi-account E2E、deployment、backup與recovery均有可重跑證據。
- 沒有第二套membership、Action lifecycle、Timeline或authority truth。
- Production readiness必須經Human review明確核准，不能由Prototype或本機tests自動推論。

## Legacy Boundary

Repository仍含歷史「備份心」文件、routes、migrations與research assets。它們只保留歷史、regression或migration價值，不是current WinWin Plan。Care Continuity本身不是legacy；只有把它當成整個產品身份或建立平行authority的舊敘事與實作需要被archive、rewrite或遷移。
