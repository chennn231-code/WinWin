# WinWin Product Definition and Boundary v1.0 Care Continuity Amendment

> **Effective date:** 2026-09-18
> **Authority:** Human Product Review
> **Status:** APPROVED FORMAL AMENDMENT
> **Amends:** `WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0.md`
> **Related decision:** `WINWIN_PRODUCT_DECISION_RECORD_2026-09-18_CARE_CONTINUITY_APPLICATION.md`

## 1. Amendment purpose

The frozen Product Definition and Boundary v1.0 remains unchanged as historical evidence. This amendment supplies the authoritative reading for its Sections 1, 2, 5, 13, 14 and 15 after the approved Human Product Decision dated 2026-09-18. All v1.0 provisions not addressed below remain in force.

## 2. Amendment to Section 1

The frozen boundary between WinWin and 「備份心」means that the two retain independent product identities and that legacy 備份心 assets are not automatically inherited by WinWin. It does not prohibit WinWin from establishing a WinWin-native Care Continuity Application through a later explicit Human Product Decision.

The approved product structure is:

- **Layer 1 — WinWin Collaboration Core:** cross-role care collaboration, information continuity and responsibility continuity.
- **Layer 2 — Care Continuity Application:** an application use case built on Layer 1 for finite caregiver interruption scenarios and derived continuity analysis.

This amendment freezes the layer relationship and authority boundary. It does not freeze a new database schema, API, engine implementation or UI.

## 3. Amendment to Section 2

The core definition in v1.0 Section 2 remains unchanged. WinWin is still a cross-role care collaboration and responsibility-continuity platform rather than a product defined solely by backup planning.

Care Continuity is an accepted application of that core. Layer 2 uses Layer 1 CareNeed, Care Structure, Membership and authorization, Care Update, Question and Action, responsibility lifecycle and Timeline semantics. Layer 2 must not establish a second authority truth.

## 4. Amendment to Section 5

The core collaboration backbone remains authoritative. When a Care Continuity analysis identifies a Care Gap and a person creates a Backup Action, that action must follow the ordinary WinWin flow:

```text
建立 Action
→ 指派
→ 明確接受
→ 處理
→ 完成
→ 確認結果與後續狀態
```

Scenario analysis, Coverage and a Derived Care Backup Plan do not bypass Assignment, Acceptance, Completion or outcome confirmation. A possible helper, suggested assignee or assigned person is not committed coverage until the applicable WinWin responsibility semantics support that conclusion.

## 5. Amendment to Section 13

The following fifth Golden Scenario is added without changing WinWin’s core product identity.

### Care Continuity application caregiver interruption

An authorized participant selects a finite interruption scenario for an explicitly identified caregiver
→ the application uses existing CareNeeds and Care Structure to generate applicable Occurrences
→ Coverage analysis distinguishes supported coverage, unconfirmed arrangements, uncovered occurrences and insufficient information
→ Care Gaps and a Derived Care Backup Plan are calculated from current state
→ a Backup Action may be created through the ordinary Action lifecycle
→ an authorized assignee explicitly accepts responsibility
→ Re-analysis updates the derived result
→ the existing Timeline preserves traceable scenario, analysis and Action events.

This scenario must not create a second Membership, Grant, Action, Timeline or authority model. Analysis results do not prove actual service delivery, clinical safety, service eligibility, resource availability or government approval.

## 6. Replacement interpretation for Section 14

WinWin and 「備份心」remain independent product identities.

### WinWin Collaboration Core

- Cross-role information and responsibility continuity.
- CareNeed and Care Structure.
- Care Circle collaboration under explicit Membership and authorization boundaries.
- Care Update, Question, Action, Assignment, Acceptance, Completion, outcome and Timeline semantics.
- Minimum-necessary information sharing and traceability.

### WinWin Care Continuity Application

- Explicit caregiver interruption scenarios such as 24 hours, 72 hours, 7 days or a separately governed longer period.
- Occurrence generation from existing CareNeeds and trustworthy temporal information.
- Deterministic Coverage analysis and specific Care Gap identification.
- Derived Care Backup Plan views.
- Backup Actions that use the ordinary WinWin Action lifecycle.
- Re-analysis after relevant authorized state changes.

### Legacy 備份心 assets

Legacy Coverage Engine, Scenario, Backup Assignment, handoff, UI, schema, data model, routes, data and migrations do not become WinWin authority merely because similar capabilities or terminology are used. Migrations 001–006 and the existing remote baseline retain their prior classification. No direct domain mapping or migration bridge is authorized by this amendment.

## 7. Replacement interpretation for Section 15

The “Next authorized design stage: Core Domain Object Model” statement records the stage that followed v1.0 at the time it was frozen. It is no longer the current repository status.

Core, logical, physical and Prototype design work completed after v1.0 remains governed by its own review records. As of this amendment, the authorized action is product-governance correction and documentation reconciliation only. No new application implementation, Production persistence, schema, migration, RLS, RPC or deployment work is authorized.

Any future implementation slice for the Care Continuity Application requires a separate Human authorization and must preserve the Layer 1 authority boundaries defined by this amendment.
