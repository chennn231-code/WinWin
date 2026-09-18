# WinWin Current Project Status

## Current Snapshot — 2026-09-18

WinWin（高齡支持照顧系統）目前是一套以跨角色照顧資訊與責任連續性為核心的高齡照顧協作Prototype。產品核心是Layer 1 Collaboration Core；Layer 2 Care Continuity Application建立在相同的資料、責任、Action lifecycle、Timeline與authority semantics上，不建立第二套authority truth。

目前狀態必須區分為：已完成的產品治理與Prototype、已驗證的本機Foundation，以及尚未完成的Production整合與human evidence。

## Product Definition

### Layer 1 — WinWin Collaboration Core

產品核心包括：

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

固定語意：

- Assignment不等於Acceptance。
- Action Completion不等於Question Resolution。
- Membership不代表可以查看所有Case內容。
- Published content與責任歷程必須保留來源、作者、時間與狀態變化。

### Layer 2 — WinWin Care Continuity Application

Layer 2支援24小時、72小時、7天與長期主要照顧者中斷情境，並處理：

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
- `UNCONFIRMED`：可能安排尚待接手確認。
- `UNCOVERED`：目前沒有替代安排。
- `UNKNOWN`：資料不足，必須人工確認。

`COVERED`不保證人員或服務實際到場，也不保證照顧一定成功執行。Care Gap與Derived Care Backup Plan是derived results，不是獨立authority。Backup Action沿用一般Action lifecycle。

## Product Governance

Layer 1／Layer 2 Human Product Decision已完成，正式記錄於：

- [`WINWIN_PRODUCT_DECISION_RECORD_2026-09-18_CARE_CONTINUITY_APPLICATION.md`](../winwin/WINWIN_PRODUCT_DECISION_RECORD_2026-09-18_CARE_CONTINUITY_APPLICATION.md)
- [`WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0_CARE_CONTINUITY_AMENDMENT_2026-09-18.md`](../winwin/WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0_CARE_CONTINUITY_AMENDMENT_2026-09-18.md)

Product Governance checkpoint：

```text
00b89c27ce341b9278531155c548fd8d11fa7239
```

該決策不繼承歷史產品的schema、migration、UI、authority或完整功能，也不表示Production persistence、RLS或RPC已完成。

## Usability Prototype

WinWin Usability Prototype v1已Freeze。

Freeze commit：

```text
145b0c8b7c2e887e76ab946f313e315728f6eb34
```

Frozen Prototype目前使用虛構React in-memory資料，具備以下可展示能力：

- 身分、Case、Invitation與多Case Workspace。
- CareNeed與Care Structure。
- Care Update、Question與Action的分離語意。
- Assignment、Acceptance、In Progress與Completion流程。
- Timeline與責任／活動追蹤。
- 專業照顧紀錄、分享預覽與追加式更正。
- 主要照顧者中斷、Occurrence、Coverage與Care Gap。
- Derived Care Backup Plan、Backup Action、Acceptance與Re-analysis。
- Resource Direction資訊方向。
- AI Care Draft deterministic mock。

Prototype重新整理後會重置資料。其前端access guard、角色切換與權限展示不是Production安全邊界。

## Usability Research

Prototype已具備moderated usability testing條件，包括可執行的核心任務、虛構案例、狀態語意與可觀察的責任流程。

目前不得宣稱已完成的項目：

- 正式human usability evidence。
- 真實長者、家屬或專業人員研究結果。
- 已證實的照護、理解度、效率或安全改善。
- 臨床、法規或長照實務效度。

工程tests、虛構scenario validation與Human Usability Evidence必須分開記錄。

## Foundation

Foundation checkpoint：

```text
13cfa1ac23c68a9312014790731517087fe4bbb2
```

Checkpoint驗證結果：

- Deterministic Foundation suite：**662／662 PASS**
- Fail：0
- Skipped：0
- `git diff --check`：PASS
- Production-local read-only verification：`BLOCKED / INSUFFICIENT_EVIDENCE`
- Mutation：NONE

`BLOCKED / INSUFFICIENT_EVIDENCE`表示目前本機缺少符合exact-cardinality contract的Production reservation evidence。它不是Production runtime failure，也不能解讀為Production readiness已通過。

Foundation tests維持：

- exact one active reservation requirement。
- zero／duplicate reservation fail-closed behavior。
- exact session-root binding。
- immutable image approval requirements。
- healthcheck binding requirements。
- materialization gates。

## Repository Hygiene

Repository Hygiene checkpoint：

```text
1ca870932fec2903384a27a912a22f1359b18390
```

該checkpoint只修改`.gitignore`，將generated、cache、temporary、QA render與isolated LibreOffice profile排除於一般Git status。Ignore不等於delete；原始本機檔案沒有因checkpoint被刪除。

後續Competition review已將public-safe source/tooling與本機formal submission assets分離。Formal artifacts與正式封面已用exact `.gitignore`路徑保護，不會因一般`git add .`誤公開。

## Competition

目前狀態：

- Canonical narrative與Layer 1／Layer 2產品邊界已對齊。
- Formal DOCX／PDF已完成metadata、privacy、cover preservation、16-page與逐頁visual review。
- Formal artifacts與official cover依Human public-data-minimization決定不進入public repository；這不是QA failure。
- Canonical narrative、generation tooling、App 32／389、Foundation 662／662與Migration manifest 10／10 evidence已同步。
- 最終Competition submission與未獨立重驗的official-rule compliance仍需Human final confirmation。

Public-safe Competition source/tooling已獲核准納入repository，但不得因此宣稱競賽文件已submitted、released或通過官方審核。

## AI Status

AI Care Draft目前是deterministic mock，用於展示：

```text
照顧敘述
→ 結構化草稿
→ 使用者檢視與修改
→ 使用者確認
```

目前沒有已部署的外部生成式AI Production inference。AI Draft不會自動建立正式CareNeed、Care Update、Question、Action、Coverage或Backup Plan。

## Production Status

**Production status：NOT COMPLETE／NOT FORMALLY VERIFIED**

尚未完成或尚未正式證實：

- Full Production content persistence。
- Complete Production RLS／RPC enforcement。
- 真實multi-account Production E2E。
- 正式Production cutover。
- WinWin Prototype與Production authority backend的完整整合。
- Production backup／restore與operational readiness。
- 外部AI inference Production deployment。
- 正式privacy、legal、clinical或institutional approval。

Prototype test PASS、本機migration verification或Foundation deterministic tests都不能被描述為Production完成。

## Current Evidence Boundaries

| Area | Current status | What it does not prove |
|---|---|---|
| Product governance | Layer 1／Layer 2 approved | Production implementation complete |
| Frozen Prototype | Implemented with fictional in-memory data | Real-user or Production performance |
| Automated frontend tests | Repository contains regression coverage | Human usability or care outcomes |
| Foundation suite | 662／662 PASS at checkpoint | Production-local evidence or deployment |
| Production-local verifier | BLOCKED／INSUFFICIENT_EVIDENCE | Production failure |
| Competition source | Canonical public source/tooling committed; formal artifacts technical QA PASS and local-only | Submitted／released／officially approved |
| AI Care Draft | Deterministic mock | External generative AI deployment |

## Current Repository Work

Current priority sequence：

1. Complete root authority rewrite and Human review。
2. Canonicalize product、architecture、research、usability與verification documentation。
3. Archive or clearly mark historical product documents。
4. Obtain Human final Competition submission and official-rule confirmation。
5. Review legacy routes、package naming與Migrations 001–008 runtime dependencies。
6. Canonicalize GitHub repository identity and public-facing links。
7. Implement Production work only through separately authorized slices。

Detailed roadmap：[`PLAN.md`](../../PLAN.md)

## Legacy Boundary

Repository仍保留歷史「備份心」documents、routes、migrations與research assets，供migration history、regression與研究稽核使用。它們不是目前WinWin的產品定義或Project Plan。

Care Continuity本身不是legacy。Current WinWin Layer 2中的Occurrence、Coverage、Care Gap、Derived Care Backup Plan與Backup Action應保留；需要遷移的是把Care Continuity當成完整產品身份、或建立第二套authority truth的舊敘事與實作。

Legacy內容將在後續canonical migration中另行archive或進行runtime dependency review。本snapshot不刪除、搬動或重新定義歷史migration與runtime assets。
