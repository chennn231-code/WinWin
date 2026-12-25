# Verification

本目錄保存可重現的工程驗證與歷史報告。每份報告只證明其執行範圍、時間與環境，不自動代表目前 Production 狀態。

## Current anchors

- Invitation Proposal 021B：[2026-10-09 local verification](WINWIN_INVITATION_PROPOSAL_VERIFICATION_2026-10-09.md)，COMPLETE；23 grouped SQL、5 real proposal client tests／concurrency、021A→021B preservation、fresh full regression、443 unit tests/typecheck/build PASS；只做 immutable proposal／minimal recipient disclosure，不新增 participation／authority，非 Production evidence。

- Basic Collaborator profile/terms 021A：[2026-10-09 local verification](WINWIN_BASIC_COLLABORATOR_TERMS_FOUNDATION_VERIFICATION_2026-10-09.md)，COMPLETE；固定四 tuple、private immutable role boundary、15 grouped SQL checks、020→021 preservation、fresh 021 regression、443 unit tests/typecheck/build PASS；只做 foundation，不新增有效權限，非 Production evidence。

- Membership revocation + responsibility closure：[2026-10-08 local verification](WINWIN_MEMBERSHIP_REVOCATION_RESPONSIBILITY_CLOSURE_VERIFICATION_2026-10-08.md)，COMPLETE；443 unit tests、32 real public-client tests、19 grouped fresh SQL checks、019→020 upgrade、fresh full regression、prior-harness compatibility 與四組 observed-lock races PASS；exact recorded issuer backend-only，非 Production evidence。

- Membership issuer provenance：[2026-10-08 local verification](WINWIN_MEMBERSHIP_ISSUANCE_PROVENANCE_VERIFICATION_2026-10-08.md)，443 unit tests、17 grouped SQL checks、018→019 upgrade、service-only same-key concurrency 與既有 27 real-client/browser regressions PASS；僅可信建立前置，尚無 Membership revoke RPC，非 Production evidence。

- Action responsibility UI：[2026-10-08 local verification](WINWIN_ACTION_RESPONSIBILITY_UI_VERIFICATION_2026-10-08.md)，443 unit tests、27 real public-client tests、browser/SQL/races/chain consistency PASS；1H flag 預設關閉，非 Production evidence。

- Ended Action reassignment：[2026-10-08 local verification](WINWIN_ACTION_REASSIGNMENT_VERIFICATION_2026-10-08.md)，434 unit tests、27 real public-client tests、browser/SQL/target-revocation-race/chain consistency PASS；後端與 typed adapter，未新增完整 UI，非 Production evidence。

- Issuer Grant revocation：[2026-10-08 local verification](WINWIN_GRANT_REVOCATION_VERIFICATION_2026-10-08.md)，429 unit tests、21 real public-client tests、browser/SQL/public-revocation-race/atomic consistency PASS；僅新 public 撤銷命令，非完整 access governance 或 Production evidence。

- Exact Action completion：[2026-10-08 local verification](WINWIN_ACTION_COMPLETION_VERIFICATION_2026-10-08.md)，429 unit tests、18 real adapter tests、browser/SQL/revocation-race/atomic consistency PASS；非 Production evidence。

- Exact Action start：[2026-10-08 local verification](WINWIN_ACTION_START_VERIFICATION_2026-10-08.md)，426 unit tests、14 real adapter tests、browser/SQL/revocation-race/atomic consistency PASS；非 Production evidence。

- Exact Action acceptance：[2026-10-08 local verification](WINWIN_ACTION_ACCEPTANCE_VERIFICATION_2026-10-08.md)，423 unit tests、10 real adapter tests、browser/SQL/revocation-race/atomic consistency PASS；非 Production evidence。

- Action creation + initial assignment：[2026-10-07 local verification](WINWIN_ACTION_ASSIGNMENT_VERIFICATION_2026-10-07.md)，420 unit tests、6 real adapter tests、browser/SQL/revocation-race PASS；非 Production evidence。

- Care Update application Slice 1B：[2026-10-07 local verification](WINWIN_SLICE_1B_APPLICATION_VERIFICATION_2026-10-07.md)，415 unit tests、3 real adapter tests、Chrome browser flows PASS；非 Production evidence。

- Frozen Prototype baseline：`145b0c8b7c2e887e76ab946f313e315728f6eb34`
- Foundation checkpoint：`13cfa1ac23c68a9312014790731517087fe4bbb2`
- Foundation deterministic default suite：662／662 PASS（該 checkpoint 的已核准 evidence）
- Production-local verifier：`BLOCKED / INSUFFICIENT_EVIDENCE`，evidence code `CONFIG_RESERVATION_CARDINALITY`

Production-local BLOCKED 表示缺少符合 contract 的本機 reservation evidence，不是 Production failure，也不是 Production readiness PASS。不得建立假的 reservation 來改變結果。

`V2_MIGRATION_007_*`、`winwin-foundation-slice-*` 等報告屬特定階段 evidence；閱讀時須保留其日期、環境與限制。
