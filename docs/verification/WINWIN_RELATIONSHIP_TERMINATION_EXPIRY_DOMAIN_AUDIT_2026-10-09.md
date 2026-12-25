# Relationship Termination / Natural Expiry Domain Audit

Date: 2026-10-09 (Asia/Taipei). Read-only source audit, plus this single permitted document. No runtime database inventory, new SQL execution, migration, implementation, deployment, or commit. Existing tests were inspected, not rerun; their assertions are distinguished from source-derived findings below.

## Subsequent Review Correction

The follow-up `WINWIN_RELATIONSHIP_TERMINATION_PRE_IMPLEMENTATION_CLOSURE_REVIEW_2026-10-09.md` supersedes this audit's section I item 1 and any suggestion that two active Memberships could mask each other in the resolver. Migration 010 enforces UNIQUE(identity_id,case_id) in the resolver's starting active projection. Isolated execution of unchanged migrations 009-020 confirmed that a second active Membership is rejected, old Membership Grants are excluded, and insufficient Grants are filtered before LIMIT. Classification: NOT A DEFECT for the alleged exact-Membership false negative; no resolver repair blocker for 020. The initial audit missed this invariant. Section I's PARTIAL lifecycle finding remains valid. Follow-up execution evidence belongs to that review, not this initial source-only audit.

## A. Preflight

- Branch: `codex/winwin-next-development`.
- Approved/current HEAD: `4aa1666bc82b6adea1b95d8a98b9c44cfd72988d`.
- Initial and post-interruption staging/worktree: clean.
- All 20 migration hashes passed `shasum -a 256 -c ../tests/migration-manifest.sha256` from `supabase/migrations`.
- Migration 020 SHA-256: `ec5ce1a6f7c31db51616dd560df99ce1ec3f3a4cdfe286cb3e2f56ca2d58aacc`. No changes to 001-020 or manifest.
- HEAD contains the complete Membership revocation implementation, tests and documentation. Its authority, immutable provenance, exact closure, receipts and ACL boundaries remain unchanged.
- The first hash command used the repository root, while manifest names are migration-directory relative; correcting its working directory produced all 20 OK results. This was not a content-integrity failure.

## B. Existing Relationship Model And Inventory

Relationship is immutable participation/service context for one exact Membership/Identity/Case generation; it alone grants nothing. It is not an organization role, issuer identity, permission, or responsibility assignment.

Canonical inventory:

- Migration 009 `20260830120000_winwin_authority_foundation.sql:188-248`: `winwin_case_relationships` and `winwin_relationship_lifecycle_events`. Relationship columns: `relationship_id`, `membership_id`, `identity_id`, `case_id`, `relationship_type`, `service_purpose`, `valid_from`, `valid_until`, `created_at`. Type vocabulary: SELF/FAMILY/PROFESSIONAL_SERVICE/OTHER. Composite FK binds the exact Membership tuple; validity checks enforce a positive interval when bounded. There is no unique-one-Relationship-per-Membership constraint.
- Event columns: event ID/order, exact Relationship/Member/Identity/Case tuple, event type, optional paired actor Identity/Member, correlation, occurred_at and reason. Composite FKs preserve attribution and Case boundaries. UPDATE/DELETE immutable triggers exist on both tables (`009:513-520`). The canonical comment at `009:561` explicitly says Relationship alone grants nothing.
- Grant relationship FK (`009:254-278`) binds Grant/Relationship/Member/grantee/Case. Grant lifecycle rows carry the same path. Capability/scope maps remain attached to one Grant.
- Migration 010 `20260912090000_winwin_authority_hardening.sql`: `has_authority` (96-174), private `record_relationship_lifecycle_event` (270-325), Grant activation prerequisites (368-379), shared immutable `winwin_lifecycle_command_receipts`, direct table ACL revocation (402-422), helper ACLs (450-457), forced RLS (478-481). No direct table privileges or client policies grant anonymous/authenticated/service_role CRUD. The private Relationship helper is explicitly executable by service_role; clients cannot execute it. SECURITY DEFINER uses empty search_path.
- Migrations 011/012 consume `has_authority` for care-update read/publish and context discovery. Migration 013 supplies `resolve_action_path`, assignee discovery, assignment, Action projection and proof FKs. Migrations 014-016 use this path for acceptance/start/completion. Migrations 017/018 use it for revocation/reassignment and maintain end/history guards. Migrations 019/020 use it for issuer Membership commands. These functions lock Relationship rows but do not implement Relationship termination cascades.
- Public APIs expose current context/actions/assignees/history, not a Relationship termination command. `app/src/slice1c/contracts.ts` exposes `relationshipLabel` plus exact assignee Identity/Member, but no Relationship ID or lifecycle mutation. `supabaseActionRepository.ts` and `slice1h/supabaseActionReassignmentRepository.ts` map server DTOs; the latter supports only ACCESS_REVOKED end reasons. Assignment/Responsibility panels display labels, not authority grants.
- Tests: `winwin-authority-foundation/{structural,invariants,runtime-inventory,upgrade-winwin-data-snapshot}.sql`; authorized-context-discovery structural/security; care-update security-idempotency/concurrency fixtures; Action assignment/acceptance/start/completion/reassignment security; Membership issuance/revocation security and fixture; slice-1b fixture. The foundation invariants explicitly test expired Relationship denial (93-105), idempotent ENDED and forbidden reactivation (125-131). Action completion security (43-46) ends the assignee Relationship and expects mutation denial. These do not assert atomic Relationship-caused responsibility closure.
- Integration/contract consumers: `app/integration/slice1c.local.ts`, `app/src/slice1c/*`, `app/src/slice1h/*`; existing browser verification scripts exercise these adapters. No Relationship lifecycle TypeScript command contract was found.
- Domain documents: `WINWIN_IA3A_SCHEMA_DECISION_CLOSURE_V1.md` (exact path and non-authorizing context); `WINWIN_LOGICAL_DATA_MODEL_DESIGN_REVIEW_DRAFT.md` (independent generations, loss-of-access expectations); Action assignment/acceptance/start/completion/reassignment/responsibility-UI contracts; Grant and Membership revocation contracts and verification reports. Draft desired semantics are not proof that a runtime closure exists. Earlier contracts' broad Membership-ending limitations are narrowed by 020 only for its public issuer revoke command.
- Older migrations 007/008 and `app/src/v2` Prototype contain embedded relationship_kind, service timing and simulated expiry. They are distinct legacy/demo models, not canonical WinWin Relationship generations or evidence of a backend expiry worker.

## C. Actual Dependency Graph

```text
Account -> Actor -> selected Identity
                         |
Case + Identity -> exact Membership generation
                         |
                         +-> Relationship generation (type/purpose/period/events)
                               |
                               +-> Grant (same Member/Identity/Case/Relationship)
                                     +-> capability + scope + period + lifecycle
                                           |
                                           +-> effective authority proof

Action -> responsibility cycle -> exact assignee Identity + Membership + Case
            |
            +-> assignment/work audit proofs -> historical Grants/Relationships
            +-> acceptance/start/completion facts (versions 2/3/4)
            +-> explicit end fact -> successor cycle (when explicitly reassigned)
```

Membership is the parent of Relationship, not its child. A cycle has no assignee Relationship/Grant FK. Historical TARGET_ACCEPT/TARGET_READ and later work proofs explain the authority used at the time; they do not pin perpetual responsibility to that historical Relationship. Current transitions independently revalidate current paths for the cycle's exact Membership. The assigner's historical Relationship is not ongoing assignee authority.

## D. Existing Lifecycle Semantics

Relationship events: ACTIVATED, SUSPENDED, ENDED only. Helper transitions: absent -> ACTIVATED; ACTIVATED -> SUSPENDED or ENDED; no reactivation from either state. Latest event is selected by event_order. Validity is `[valid_from, valid_until)`; NULL upper bound means unbounded, not missing/expired data. There is no Relationship EXPIRED/REVOKED/TERMINATED event, status column, ended_at or expires_at. `occurred_at` on ENDED is the explicit end time.

## E. Explicit Termination

Exists only as trusted private `record_relationship_lifecycle_event(...,'ENDED',...)`. It locks the Relationship, validates transition, appends its event and resource/key-scoped receipt atomically. Same key/hash returns the original event; changed hash conflicts. It does not prove auth.uid ownership, ACCESS_REVOKE or original issuer authority, lock Case first, write Action audit/activity, remove active Membership, or create cycle ends. Optional actor attribution is structural evidence, not authorization. No authenticated public termination RPC exists.

## F. Natural Expiry

Exists logically: both `has_authority` and `resolve_action_path` check Relationship valid_from/valid_until against database time, independently of its latest ACTIVATED event. Expired latest-ACTIVATED Relationships therefore cannot support normal current authority. Queries use statement_timestamp; public locked mutations use post-lock clock_timestamp passed to the resolver.

No Relationship expiry trigger, scheduled process, worker or explicit reconciliation command was found in migrations, verification scripts or persisted slice source; there is no `supabase/functions` directory. Time passing does not execute SQL and does not append ENDED, cycle-end, activity, audit or receipt rows. This is logical expiry, not a physical lifecycle transition. Frontend context reconciliation is not database lifecycle reconciliation.

## G. Authority Consequences

Relationship ending/expiry does not alter canonical Membership or its active projection, nor append Grant REVOKED events. Dependent Grants remain historical/latest-ACTIVATED rows but cease to form an effective path through that Relationship. Another valid Relationship/Grant on the same exact Membership can still support authority. A different Membership can support new work for the Identity, but cannot replace the old cycle's exact assignee Membership.

Normal public care-update/context checks require Relationship activation. Private `has_authority(...,p_require_relationship=false)` can bypass its latest-event requirement, but still checks Relationship dates; no inspected persisted public slice calls it with false. Do not generalize that optional private helper into the public boundary.

## H. Responsibility Consequences

Source-derived reproducible sequence: assign a cycle under valid paths; append ENDED using the existing helper (or let its sole supporting Relationship expire). The helper/time creates no `winwin_responsibility_cycle_ends` row. Current accept/start/complete commands deny missing current authority. Authorized other readers can receive NEEDS_REASSIGNMENT from `winwin_list_actions`; historical cycle/work remains intact. However `winwin_reassign_ended_action` requires an explicit end fact (`018:139`), so this derived gap alone cannot use that recovery workflow. The cycle's stored ASSIGNED/ended_at=NULL is immutable by design, not a refreshed effective status.

An alternative valid path for the SAME Membership may preserve work; loss of one historical Relationship alone is insufficient to require closure. Completed cycles must stay completed; existing ends and successor history must not be changed. Another Membership of the same Identity must not preserve or close the wrong cycle.

## I. Consistency Finding: PARTIAL

Unauthorized operations are blocked and derived gap display exists, but durable Relationship-loss closure/reassignment is missing. Thus an unfinished unended cycle can coexist with no valid supporting authority. This is not an authorization bypass; it is a lifecycle/recovery gap. Evidence: helper writes only Relationship event/receipt; resolver excludes ended/expired paths; cycle schema has no dependency-triggered closure; reassignment insists on an end fact. Existing tests cover denial, not Relationship closure. No claim is made that such rows currently exist in a live database.

Two additional source-level issues must be resolved before any cascade design:

1. `resolve_action_path` orders by Grant UUID and LIMIT 1 BEFORE callers filter returned membership_id. A valid path from another Membership can mask a valid path for the cycle Membership. Using this unchanged for 'no alternate support' could falsely close a cycle. A precise same-Membership existential check is necessary; this audit did not execute a new reproducer.
2. List eligibility and 017 closure predicates differ: the list accepts START or COMPLETE for an in-progress cycle and can retain accepted work via ACCEPT or START, while Grant closure chooses ACCEPT/START/COMPLETE strictly by version 1/2/3 plus VIEW. A future Relationship-loss rule must explicitly settle 'supported current responsibility' versus 'can perform the next command', rather than silently pick one. These existing differences are not changed here.

## J. Migration 020 Reuse

Reuse the ONE existing `winwin_responsibility_cycle_ends`, version 1-3 semantics, no-completion/no-existing-end selection, transition/activity/audit tables, ordered Case counters, end-before-replay command guards, history/successor chain and immutable/RLS/ACL patterns. Reuse Case-first stable authority locks, post-lock server time, transaction rollback, payload-bound receipt and authority-before-replay patterns.

Not plug-and-play: 020 end-source CHECK accepts exactly one Grant revocation or Membership revocation, with typed FKs. Its Membership guard requires an actual exact Membership revocation. A Relationship ending/expiry must not fake either cause or revoke the Membership to fit these constraints. There is no generic closure function to call: closure insertion is inline in 017/020. A future approved additive migration must represent the genuine cause in this SAME system and add appropriate source guards. Expiry cannot fake a human actor/account or current ACCESS_REVOKE proof; system attribution, logical cutoff versus recording time, and expiry idempotency require explicit design.

## K. Legacy Data

Canonical Relationship always has exact Member/Identity/Case linkage and valid_from; nullable valid_until is intentional. Structural ambiguous linkage is prevented by FKs, but multiple Relationships/Grants per Membership are allowed. Relationship has no origin/source-reference/original-issuer columns: neither Membership issuer nor a nullable activation actor proves its issuer or who may terminate it. Missing lifecycle evidence fails effective authority closed. Historical proof Grants explain past operations, not today's sole authority source. Older v2 relationship_kind cannot be inferred into new Relationship provenance. No backfill or runtime population claim is proposed; unknown historical origin stays unknown.

## L. Security / Authority

Existing ACCESS_REVOKE + CASE can express a current capability/scope gate; Account/Actor/Identity ownership and exact path proofs can express the caller. It does NOT define which Relationship that caller may terminate. Unlike Membership issuance, Relationship has no trusted issuance fact to support original-issuer-only authority. Grant issuer or Case creator is not a substitute. Consequently current primitives are partially sufficient, but target-specific termination policy/provenance is an architecture decision gap. Trusted service_role helper permission is not a product role or public authorization rule. Natural-expiry reconciliation is a distinct trusted executor boundary, not permission for clients to expire targets.

## M. Recommended Next Slice (Not Implemented)

First approve a narrow decision closure: target-specific explicit termination authority; stage-specific support predicate using exact Membership EXISTS; genuine termination/expiry cause and attribution; expiry cutoff versus reconciliation timestamp; lock/idempotency/reconciliation execution contract. Without these decisions, a public termination implementation is premature.

Then the smallest executable candidate is explicit, trusted Relationship-ending plus exact unsupported-cycle reconciliation in the existing lifecycle system; do not simultaneously add a worker or public caller policy by inference.

- Objective: atomically persist an approved Relationship end and end ONLY its exact Membership's unfinished cycles that lose required current support after that end; preserve cycles with valid alternatives.
- Invariants: exact tuples; no capability/scope stitching; all same-Membership alternative paths considered; completed/pre-ended/history/other Members untouched; genuine typed cause; one end/one effective leaf; no resurrection; post-lock proof/time; atomic event/activity/audit/receipt; fail closed for unknown target authority.
- Likely files: a separately approved additive 021 (001-020 untouched), manifest, Relationship SQL/security/race/upgrade tests, existing local verifier, contract/report. Update TS history adapter only if approved cause vocabulary changes require it. No files are changed by this recommendation.
- Required tests: sole-source versus alternate Relationship/Grant; same Identity different Members including UUID ordering mask; each work stage and agreed support predicate; completed/pre-ended/unrelated/history; cross-Case/forged/untrusted issuer; replay/conflict; injected rollback; concurrent end/complete/authority loss; 020-to-021 row preservation; existing Grant/Member revoke, reassignment, unit/TS/build/browser regressions.
- Separate later expiry slice: bounded trusted reconciliation with logical cutoff and recorded time, durable cause, repeated/concurrent runs, downtime catch-up, expiry boundary, alternate support and no automatic reopening. Query-time denial must not depend on worker availability.
- Non-goals: blanket Case/Identity cascade, Membership revocation by proxy, automatic replacement, role/admin invention, inferred provenance/backfill, UI/redesign, notifications, AI, Question resolution, remote/production migration/deployment.

## N. Git State

Only this permitted audit document is added, unstaged/uncommitted. Production implementation, schema, frontend, RPCs, lifecycle events, RLS/ACL, tests, migration manifest and project status are untouched. HEAD/branch remain approved baseline. No reset/stash/clean/checkout, push, merge, tag, release, deployment or database mutation was performed. Audit completion is not implementation approval or Production readiness.
