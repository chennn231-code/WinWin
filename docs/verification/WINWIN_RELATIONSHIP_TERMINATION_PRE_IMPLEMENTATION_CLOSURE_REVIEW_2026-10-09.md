# Relationship Termination Pre-Implementation Closure Review

Date: 2026-10-09, Asia/Taipei. Review only; no 021 or production implementation changes. Proposed policies below are recommendations, not approved contracts. Decision: **BLOCKED - DOMAIN SEMANTICS**. Target-specific authority policy also remains unapproved.

## Subsequent Stage Review Correction

`WINWIN_RESPONSIBILITY_STAGE_SUPPORT_SEMANTIC_CONTRACT_REVIEW_2026-10-09.md` supersedes this review's statement in section F that listing continuity has no explanatory contract evidence. The start contract explicitly documents ACCEPT-or-START continuity and preserves prior accepted projections; the completion contract explicitly documents START-or-COMPLETE continuity. Both are present in their introducing commits (`9cff952`, `1abfb55`). They are deliberate listing semantics, not unexplained legacy logic. Next-step support and durable-loss closure are distinct, supported by transition guards and 017's explicit next-mutation closure contract. The follow-up recommends HYBRID - DURABLE NEXT-STEP LOSS and marks the narrow stage-semantic review resolved; Relationship authority, attribution and execution prerequisites remain separate. This historical review is retained, not presented as the latest gate.

## A. Preflight

Branch `codex/winwin-next-development`; approved/current HEAD `4aa1666bc82b6adea1b95d8a98b9c44cfd72988d`. Staging clean. Only expected untracked prior audit was present. All 001-020 manifest hashes passed; 020 hash remains `ec5ce1a6f7c31db51616dd560df99ce1ec3f3a4cdfe286cb3e2f56ca2d58aacc`. Prior audit exists and is explicitly allowed, not foreign pollution.

## B. Resolver Finding: NOT A DEFECT

Exact source: `supabase/migrations/20261007140000_winwin_action_assignment_slice.sql:118-141`, `winwin_private.resolve_action_path(identity,case,capabilities[],scope,at)`. It joins active Membership -> canonical Membership -> exact Grant -> exact Relationship. It filters Identity/Case, all three validity periods, latest Relationship/Grant ACTIVATED, scope on the same Grant and every requested capability on that Grant. THEN it orders by Grant UUID and LIMIT 1. Invalid/insufficient Grants cannot win that LIMIT.

Callers compare its returned Membership with an exact assignee or issuer Membership. Crucial invariant: `20260912090000_winwin_authority_hardening.sql:12-22` enforces UNIQUE(identity_id,case_id) on `winwin_active_memberships`, the resolver's starting table. Two different Memberships cannot both be resolver candidates for one Identity/Case. The activation helper rejects overlapping activation and only replaces a naturally expired projection (233-254). A stale expired projection is filtered by Membership dates; it does not coexist with another projected active Membership.

Executed evidence, not only inspection:

- Started cached Supabase PostgreSQL 17.6.1.159 with `--network none`, tmpfs PGDATA, no host-data mounts or published ports. Existing image supplies real auth.uid(), auth.users and roles. Applied unchanged canonical migrations 009-020; earlier legacy migrations 001-008 were not needed for this narrow canonical test. This is isolated database evidence, not a full Supabase/browser regression.
- Temporary reproduction: `/private/tmp/winwin-closure-review-resolver-20261009.sql`; output `/private/tmp/winwin-closure-review-resolver-20261009.log`. Fixture uses existing private lifecycle helpers and original resolver, and ROLLBACKs all fixture facts.
- M1 ACTIVATED; attempt to activate M2 for same Identity/Case raises 23505 from exact `uq_winwin_active_memberships_identity_case`. No constraint bypass or synthetic second active row.
- M1 has a low-UUID valid ACCESS_REVOKE/CASE Grant. End M1 and activate M2; M1's historical Relationship/Grant remain. M2 has lower-UUID insufficient-capability and wrong-scope Grants plus a higher-UUID sufficient Grant. Resolver returns the sufficient M2 Grant, and the exact M2 caller filter succeeds. M1 filter fails correctly: that generation is inactive, not a hidden valid alternative.
- Four explicit assertions PASS. Existing `supabase/tests/winwin-authority-foundation/invariants.sql` also ran against this schema: 23 assertions PASS, including duplicate-active denial, generation replacement, expiry, lifecycle/replay and authority boundaries. Output: `/private/tmp/winwin-closure-review-invariants-20261009.log`.
- Repeated both evidence runs successfully; removed the disposable container and its volumes. No existing database or remote service was accessed.

The requested M1-invalid/M2-valid example cannot yield an M1 result: invalid candidates are filtered first. Even two sufficient candidates in different active Memberships are prevented by the actual invariant. The previous audit's false-negative suggestion is corrected; no resolver repair is justified by this allegation. This conclusion depends on maintaining the invariant; it does not endorse future multi-active-Membership changes or owner tampering.

## C. Affected Existing Flows

No affected flow from this alleged defect. Traced uses:

- 013: assignee discovery, list eligibility, create/assign target ACCEPT/read proof and exact participant.
- 014-016: list eligibility; accept/start/complete exact assignee Membership checks before mutation/replay.
- 017: revoke caller must match target Grant issuer Membership; alternative VIEW/next-stage checks match target grantee Membership.
- 018: replacement discovery, target ACCEPT/read, existing predecessor validation, current history readers.
- 019: issuance current authority; 020: selected issuer and current ACCESS_REVOKE path Membership must equal immutable original issuer Membership (`020:122-127`). A replacement generation of the same Identity is deliberately insufficient, not a false negative.
- Care-update/discovery use `has_authority`, not this LIMIT resolver. Relationship termination has no public implementation yet.

020 remains intact: target Membership revoke eliminates every path for that exact Membership and closes its unfinished cycles without an alternate-Grant exception. The prior 020 full regression was not rerun or newly claimed here.

## D. Exact Responsibility Support Definition

Define existing-path predicate P(M,K,t): a Grant for the cycle's exact assignee Identity/Membership/Case joins that Membership's active projection and exact Relationship; Member/Relationship/Grant are in period; latest Relationship and Grant events are ACTIVATED; the SAME Grant contains capability K and RECORD scope. Each independently required VIEW/mutation proof can use a different complete Grant path, but capability and scope within either proof cannot be stitched.

For a current unfinished non-ended cycle, evaluate all qualifying remaining paths after R becomes invalid, never only its historical assignment proof. Ended/expired R cannot satisfy P. Other Relationships for the SAME Membership may. Actor ownership is separately required when a person actually invokes a mutation; absence of an assignee login/session is not itself a support-loss cause.

Two existing definitions differ: next-command support uses P(M,VIEW,t) AND the capability for the next legal work stage; listing uses a broader retention predicate (section F). The repository does NOT yet provide one consistent definition for generic Relationship-loss closure. Hence this review does not approve a universal closure predicate.

## E. Exact Membership Boundary

`013:24-40` cycle columns and composite FK bind assignee Membership/Identity/Case. Current work proofs must return that Membership. Same Identity through a replacement Membership does not support an old cycle. Authority candidates may be valid for new assignments, but do not transfer responsibility or revive old end facts.

## F. Stage-Specific Semantics

All paths below require RECORD scope and exact assignee Membership. V=RECORD_VIEW, A=ACTION_ACCEPT, S=ACTION_START, C=ACTION_COMPLETE. Current projection is defined in `016:48-78`, patched by 017 end guard and 018 leaf selection.

| Stage | Listing eligibility (plus V, no explicit end) | Next work transition | 017 Grant closure survival | Reassignment |
| --- | --- | --- | --- | --- |
| ASSIGNED / 1 | A | Accept: A + V | A + V | No active takeover; end fact required |
| ACCEPTED / 2 | S OR A | Start: S + V | S + V | End fact, version 2 required |
| IN_PROGRESS / 3 | S OR C | Complete: C + V | C + V | End fact, version 3 required |
| COMPLETED / 4 | Projects COMPLETED independently of assignee eligibility | No reopening | Skipped | Rejected |
| Explicit end / 1-3 | NEEDS_REASSIGNMENT, controls false | Rejected before replay | Skipped | Allowed only with current caller/target authority and no successor/completion |

Reassignment caller: independent ACTION_REASSIGN/RECORD and VIEW/RECORD. New target: A/RECORD and V/RECORD on its exact active Membership. New cycle starts at ASSIGNED/1, and must independently Accept/Start/Complete.

Evidence of difference: 017 contract explicitly says NEXT mutation capability by stage; 016 SQL listing explicitly retains an ACCEPTED cycle with only A+V and IN_PROGRESS with only S+V. In these cases listing can retain its stage while next command denies, and public Grant revocation can end it if the next-step capability is absent. Controls remain secure. No inspected contract explicitly explains this discrepancy as intended long-lived responsibility support. Treat as **unresolved semantic drift**, not a proven authorization defect; do not silently unify or repair it. A product/domain decision is needed: retention support versus actionable-next-step support, and whether revocation/termination should share the latter. 020 is different by design because its exact Membership is removed entirely.

## G. Alternative Support Cases

- A: R1 ends, R2 on SAME Membership supplies every independently required complete path under the approved stage rule -> preserve unfinished cycle. Mere presence of a valid R2 is insufficient without required capabilities/scope.
- B: only another Membership of the same Identity has paths -> NOT support for this cycle. The current invariant makes it a replacement generation; old responsibility cannot silently migrate.
- C: no remaining qualifying path for exact participant -> closure candidate, after the stage rule is approved and locked current state revalidated. Do not repair unrelated pre-existing gaps merely because some Relationship ends.
- D: completed -> preserve all completion/history; never append a loss-of-support end.
- E: existing terminal end -> preserve; never second closure or overwrite cause/time; successor cycles must be evaluated on their own participant.

## H. Relationship Termination Authority Gap

Relationship has no creator/issuer/source_type/source_reference_id columns or immutable issuance provenance. Its event actor pair is optional; FK validity proves same-Case membership existence, not that activation was authorized by the recorded actor. `record_relationship_lifecycle_event` is a trusted service-role helper without current account ownership/capability proof. Type/purpose are context strings, not ownership policy.

Grant immutable issuer fields authorize revocation of that Grant only. 019 Membership issuance provenance authorizes 020 exact original Membership issuer only. Neither implies termination authority for a Relationship. No inspected domain contract establishes that implication. Case creator, service label and professional/family display also do not establish it.

## I. Policy Options (Recommendations Only)

| Option | Authority/security | Legacy and existing Relationships | Complexity / prospective evidence / backfill |
| --- | --- | --- | --- |
| 1. Trusted operator only | Explicitly bounded trusted maintenance executor; no authenticated public termination | May operate only under approved operational authorization/evidence; not a client fallback | Low-medium; requires durable executor/cause attribution; no inferred issuer and no backfill |
| 2. Prospectively recorded original Relationship issuer | Current account ownership + ACCESS_REVOKE/CASE + exact immutable issuer Identity/Member | Missing trustworthy issuance -> public termination denied; existing rows/history unchanged | Medium; add immutable typed provenance when Relationship creation is approved; no inferred historical backfill |
| 3. Explicit target authorization evidence | Current account/path plus immutable authorization for exact Relationship/terminator | Existing rows remain denied unless a NEW explicit, audited authorization is established | Higher; add prospective target authority evidence and governance; no inference/backfill |

Recommend **option 2 for a future public command**, consistent with existing issuer-only boundaries but not assumed to already exist. It necessarily requires trustworthy prospective creation/provenance; it is not a shortcut to terminating current unknown-origin rows. If operational termination of existing Relationships is essential, separately approve option 1's executor boundary, not an admin/issuer guess. No option is implemented or deemed approved by this review.

## J. Explicit Termination Attribution

Proposed: actual human selected Identity, exact authorized Membership, account/Actor evidence, complete current authority proof and trusted target-specific provenance. Within valid period, append existing Relationship ENDED event at post-lock server time, with explicit source/reason/correlation. Payload-bound receipt returns original result after current caller authority is re-proved; all affected cycle ends/activity/audit share transaction/time/correlation. Relationship row/validity and old history remain immutable. Out-of-period requests must not be mislabeled manual termination or silently absorb expiry; policy needs an explicit outcome.

## K. Natural Expiry Attribution

Existing source is immutable valid_until <= database time, not a human revoke. Proposed durable closure evidence references exact Relationship/Member/Case and expiry cutoff, PLUS recording/reconciliation server time and truthful trusted executor attribution. No fabricated human Identity/account or ACCESS_REVOKE proof. Keep logical expiry as validity fact; recommend NOT synthesizing a human ENDED event. If a future domain chooses an expiry event, it must explicitly be system expiry, not manual ENDED. Define idempotency by stable exact expiry source/cycle, independent of invocation retries. Query-time denial remains immediate even if physical reconciliation is delayed. Race/replacement-path evaluation occurs under locks at reconciliation; cutoff versus recording-time rules remain design decisions, not backdated invented actions.

## L. Closure Source Contract (Conditional, Not 021 Design Approval)

Current 020 constraints:

- `revoked_grant_id` nullable after 020, FK to `winwin_grant_revocations(grant_id)`.
- `revoked_membership_id` nullable, composite FK `(revoked_membership_id,case_id)` to `winwin_membership_revocations`.
- CHECK `num_nonnulls(revoked_grant_id,revoked_membership_id)=1`.
- Existing cycle/action/Case and unique transition FK; cycle_id PK; version 1-3; reason only ACCESS_REVOKED.
- Membership-source trigger validates exact assignee, non-completion, stage, event kind, actor/time/correlation against real Membership revocation (`020:58-78`).

Minimal eventual extension: retain the ONE end system, add a nullable typed Relationship-loss source referencing immutable exact termination OR expiry evidence, extend exactly-one-source check to include it, and validate participant/stage/cause/time/transition. A tagged typed source may distinguish explicit ending from expiry; whichever shape is chosen must prohibit an expiry source posing as human termination. Preserve all historical Grant/Member sources and constraints; do not insert fake revoke records. Relationship reasons/events and TS history vocabulary require explicit compatible approval; current ACCESS_REVOKED-only history parser cannot accept arbitrary new reason names. Exact schema/events/receipt shape is deferred until gates clear.

## M. Reassignment Trace

Support loss -> 016 listing may show NEEDS_REASSIGNMENT (depending on retention rule) -> no automatic end insertion -> 018 candidate discovery/reassign requires persistent end -> blocked here. A genuine end would satisfy this prerequisite through existing end-table FK, not through its displayed name.

Then caller must independently pass current ACTION_REASSIGN+VIEW, supply exact old version 1/2/3, and satisfy no successor/no Action completion; target must have current exact A+V paths. Transaction inserts unique predecessor/successor edge, fresh ASSIGNED/1 cycle, event/activity/audit/receipt. Target accepts again; old work facts are not carried forward. Relationship closure can remove the missing-end prerequisite ONLY; it cannot guarantee an authorized caller, eligible target or completion-free Action. No automatic successor selection.

## N. Migration 020 Safety Requirements

Preserve 001-020 byte-identical and all prior rows; retain original issuer+current authority checks, authority-before-replay, receipt namespaces/payload binding and original results. Keep unique end per cycle, event uniqueness per cycle/kind, source exactly-one with typed Case/participant guards, irreversible old-end commands, no completion-plus-end, one effective leaf and explicit successor uniqueness. Preserve exact-Membership revoke closure and stage-specific alternate support for Grant revoke unless separately approved to change.

Use Case-first account/binding/Member/Relationship/Grant/Action/cycle stable locks, post-lock server time and whole-transaction rollback including activity counters. Relationship trusted helpers do NOT currently share the Case-first transaction contract: a new workflow must address this rather than assuming their row lock is sufficient. Required races: termination/expiry versus completion, Member/Grant revoke, successor creation, issuer authority loss and duplicate reconciliation. Winning completed work stays completed; earlier end blocks waiting work; overlapping causes cannot duplicate end/history. Never weaken source/ACL/RLS to fit expiry's actor-less facts. Preserve current active-Membership uniqueness, or re-review resolver correctness before changing it.

## O. Decision Gate: BLOCKED - DOMAIN SEMANTICS

Resolver is not a blocker. Recovery dependency is traced. Generic stage support is not settled: listing retention differs from existing next-command closure. Authority option 2 and attribution proposals are safe candidates but not user-approved policy. Thus READY is unjustified. Authority approval/prospective evidence and expiry time/executor decisions remain additional gates; choosing DOMAIN SEMANTICS does not mark those complete.

## P. Recommended Next Action

Approve a narrow decision record choosing retention versus next-command support (including treatment of existing listing/Grant differences), plus a target-specific authority option. Do not repair resolver or create 021 now. The smallest first decision is the stage support rule; after it, authorize the prospective provenance/attribution contract before implementation.

## Q. Git State

Only documentation changes: correction to the permitted untracked prior audit and this new review. Both remain unstaged/uncommitted. Baseline HEAD/branch, migrations/manifest, production SQL/RPC/RLS/ACL/frontend, tests and project status are unchanged. Temporary SQL/logs are outside the repository. No reset/clean/stash/checkout, remote migration, push/merge/tag/release/deploy. Isolated test database is removed; no test process remains running. No full TypeScript/unit/build/browser regression claimed this round.
