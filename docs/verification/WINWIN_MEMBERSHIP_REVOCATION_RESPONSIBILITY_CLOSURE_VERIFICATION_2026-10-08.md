# Membership Revocation And Responsibility Closure Verification

Date: 2026-10-08. Status: COMPLETE for the approved backend slice; all completion gates PASS. Local synthetic evidence only, not Production readiness.

## Baseline And Read-Only Preflight

- Branch: `codex/winwin-next-development`, unchanged throughout the slice.
- Starting HEAD: `1ce226727b248f0c1bab24176a28ad9bcacd8f0a`, exactly the approved `1ce2267` baseline.
- Staging and working tree were empty before any code edits. No reset, stash, clean, checkout, branch change or replacement of existing work.
- Exact ordered migration manifest had 19 files; all 001-019 SHA-256 hashes passed, including 019. Read-only audit inspected provenance schema/helper/ACL/security tests, Membership lifecycle helper and active projection, responsibility-cycle/assignee typed FKs, existing Grant revoke/end primitives, public transition lock ordering and list/history/end guards.
- Provenance is prospective and service-attested; public revocation must separately authenticate the actor. Assignment holds exact assignee Identity/Membership/Case, not an inferred current person. Existing `ACCESS_REVOKE + CASE`, `REVOKED`, `ACCESS_REVOKED`, event/activity/audit and receipt patterns are the appropriate primitives.

## Files Changed

New:

- `supabase/migrations/20261008210000_winwin_membership_revocation_closure.sql`
- `supabase/tests/winwin-membership-revocation/fixture.sql`
- `supabase/tests/winwin-membership-revocation/security.sql`
- `supabase/tests/winwin-membership-revocation/upgrade-snapshot.sql`
- `supabase/tests/winwin-membership-revocation/upgrade-observe.sql`
- `supabase/tests/winwin-membership-revocation/race-prepare.sql`
- `supabase/tests/winwin-membership-revocation/race-holder.sql`
- `supabase/tests/winwin-membership-revocation/race-waiter.sql`
- `supabase/tests/winwin-membership-revocation/race-observe.sql`
- `supabase/tests/winwin-membership-revocation/consistency.sql`
- `scripts/verification/verify-winwin-membership-revocation-local.sh`
- `scripts/verification/verify-winwin-membership-revocation-races.sh`
- `app/integration/membershipRevocation.local.ts`
- `app/vitest.membership-revocation-local.config.ts`
- `docs/winwin/WINWIN_MEMBERSHIP_REVOCATION_CLOSURE_CONTRACT_V1.md`
- This verification report.

Modified:

- `supabase/tests/migration-manifest.sha256` (append 020 hash only)
- `scripts/verification/verify-winwin-slice-1b-local.sh` (upgrade/fresh/compatibility hooks)
- `docs/project-status/WINWIN_CURRENT_STATUS.md`
- `docs/verification/README.md`

## Migration And Domain Correctness

020 is additive. It creates immutable Membership revocation evidence and account-link-scoped receipts, extends the existing responsibility end table with a typed Membership source, and requires exactly one Grant/Membership cause. A trigger validates exact affected participant, last historical stage, non-completion and matching source/event/actor/time/correlation. Existing Grant end rows keep their original Grant source; its public RPC body only receives an explicit end-table column list. Existing function ACLs and authority semantics remain unchanged.

No 001-019 file is edited. The current exact manifest has 20 files, each hash checked. There is no lifecycle enum redesign, new role, second authority model, parallel audit log or UI change.

`winwin_revoke_membership` proves `auth.uid()` Account/Actor/selected-Identity ownership via existing primitives, locks Case and authority rows in stable order, and re-proves current exact `ACCESS_REVOKE + CASE` after waits. Both the selected Identity and the successful authority Membership must match immutable 019 provenance. An original issuance Grant proof is historical evidence, never a substitute for today's authority.

Legacy missing/unavailable issuer evidence returns `WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED`. A legacy Membership with a Grant explicitly issued by A still cannot borrow that Grant issuer as its own issuer. Provenance cannot be forged through clients and typed FK validation rejects mismatches. Database-owner tampering remains outside the untrusted-client boundary.

Canonical target `WAITING_START` or `ACTIVATED` transitions to an appended `REVOKED` lifecycle event; only the controlled active-membership projection is deleted. Canonical Membership, issuance, prior events and work facts remain immutable. A waiting/future Membership may revoke with zero closures, consistent with existing lifecycle rules. Suspended/terminal targets or a new key after revocation conflict.

Selection is exact assignee Identity/Membership/Case, unfinished and without any existing end. ASSIGNED/ACCEPTED/IN_PROGRESS gain irreversible `ACCESS_REVOKED` end facts at versions 1/2/3, retaining all past attribution/times. Completion, prior Grant ends, another participant and the same Identity's different Membership are untouched. Alternative Grants on a revoked Membership do not keep it valid. New access through a different Membership cannot revive old ended work.

The existing private Membership helper defaults events to request `statement_timestamp()`, which can predate lock waits. The public boundary therefore writes the same existing lifecycle primitive explicitly under locks, using the common post-lock `clock_timestamp()` for revocation and closures. This prevents a waiting revoke from appearing before a winning completion; no old helper or migration is changed.

## Atomicity And Idempotency

One RPC transaction appends Membership REVOKED, removes its active projection, stores revocation/current proof, appends all precise closure transitions/activity/audit/proofs/counter updates and stores the receipt. Injected failures before lifecycle, during closure audit and at the final receipt roll back every row effect. Tests compare complete canonical/authority/projection/counter row sets, not only success responses. Old immutable rows are additionally verified as exact preserved subsets after successful revocation. Global identity sequences may have normal rollback gaps; Case activity counters remain transactional.

Same authenticated account-link/key/payload returns the original Membership, server time and closure count, with no second event. Current ownership/authority/exact original issuer are checked before receipt replay. Changed payload conflicts; a different key after revocation is explicit `WINWIN_CONFLICT`, not another effect. Public clients retry from a fresh session and concurrent same-key requests return identical facts.

## Security, Lifecycle And Concurrency Evidence

19 grouped fresh SQL assertions PASS. They cover forced RLS/fixed empty search path/closed table ACLs/authenticated-only RPC, a fully authorized nonissuer, account spoofing, target actor and cross-Case actors, null/missing/legacy source, immutable invalid provenance, original issuer losing Membership/Relationship/Grant authority, same Identity on a replacement Membership, split capability/scope, natural expiry despite latest ACTIVATED event, three rollback points, exact three-stage closure, replay and immutable history, cause cardinality and unrelated-closure trigger rejection, and regrant not restoring old cycles.

Five new real public-client tests PASS, using independent A/B/C/D local Auth accounts and only the public client key. Anonymous execution and direct SELECT/UPDATE attempts on authority/provenance/responsibility tables are denied. A valid original issuer revokes three unfinished stages; fresh A/B readers see preserved history, completed/unrelated/pre-ended work is unchanged, revoked D and unrelated C cannot read. A pending Member produces one zero-closure revocation, not activation.

All four race scenarios PASS with two actual independent authenticated PostgreSQL sessions. The harness observes holder `PgSleep` and waiter `Lock` through `pg_stat_activity`, rather than relying on timing alone:

| Scenario | Result |
| --- | --- |
| Same Membership, different keys | One revoke/event/receipt; waiting second conflicts |
| Revoke wins versus completion | Membership revoked and cycle ended at version 3; waiting completion denied |
| Completion wins versus revoke | Completion preserved, no cycle end; Membership revokes with zero closures; completion time precedes revocation |
| Issuer authority loss wins | Waiting revoke denies after locks; target Membership and unfinished cycle remain valid and unchanged |

Final consistency PASS: five Membership revocations and five receipts, four exact Membership-caused ends; no revoked target retains active projection or an unfinished effective cycle. Source, actor, server time, correlation, activity, audit/current proof and historical stage attribution match, and activity ordering is consistent.

## Upgrade And Regression

The upgrade run begins with the exact older manifest, verifies existing 018-to-019 provenance behavior, then constructs a rich 019 fixture using the existing helper/public lifecycle primitives. It includes trusted issuance, unknown legacy issuers, active/ended Memberships, prior Grant closure, completed and unfinished responsibility history. Every existing public WinWin table is snapshotted before 020; after `supabase migration up --local`, old row digests are equal. The new nullable source column is excluded from comparison only for old end rows and separately verified null. No revocations, issuers or closures are inferred by migration.

Fresh 020 independently runs the full existing B/C/D/E/F/G/H/I application/browser/security/race suite, then all new Member security/client/race/consistency tests. Existing Care Update publication, assignment, acceptance, start, completion, issuer Grant revocation and reassignment remain passing. Flags default off, Prototype routing, account switching/late responses, offline handling, response-loss retry, desktop/mobile history and prior audit/chain invariants remain intact.

| Required check | Result |
| --- | --- |
| Application TypeScript | PASS |
| New integration/config TypeScript in strict mode | PASS |
| Unit suite | 443/443, 40 files PASS |
| Build | PASS, 192 modules |
| Exact 20-file migration manifest, 001-019 preserved | PASS |
| Structural/security/authority/lifecycle/atomic SQL | PASS, 19 grouped fresh assertions |
| Real public-client tests | 27 existing + 5 new = 32 PASS |
| Rich 019-to-020 historical preservation | PASS |
| Actual two-session concurrency | Four observed-lock scenarios PASS |
| Upgrade and fresh-020 full regression | PASS |
| Prior issuance verifier with current-020 tail | PASS; prior upgrade/security/concurrency plus full current-020 regression |
| Shell syntax/Git whitespace | PASS |

Unit count is unchanged because the new behavior is database-only; focused executable SQL and real public-client tests exercise its domain logic instead of mocked frontend/unit authority.

Initial runs uncovered a SQL test-helper parameter/column collision and a PL/pgSQL conditional syntax error in the race waiter; both were fixed and the complete suites rerun. Supplemental integration typechecking initially used unavailable Node types/non-repository strictness flags; the test now has a scoped environment declaration and passes with repository-equivalent strict options, without installing dependencies or modifying existing application code. Expected unit offline diagnostics are passing error-path tests. Failed disposable runs were stopped; no remote/Production failure is implied.

## Reproduce And Evidence

Upgrade with complete prior application suite and new gates:

```sh
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-membership-revocation-20261008-upgrade \
bash scripts/verification/verify-winwin-membership-revocation-local.sh
```

Fresh current 020 plus the same complete new/old suite:

```sh
MEMBERSHIP_REVOCATION_VERIFY=true MEMBERSHIP_REVOCATION_FRESH_VERIFY=true \
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-membership-revocation-20261008-fresh \
bash scripts/verification/verify-winwin-slice-1i-local.sh
```

Existing issuance wrapper compatibility uses `verify-winwin-membership-issuance-local.sh` with the same browser variables and evidence directory `/private/tmp/winwin-membership-revocation-20261008-issuance-regression`. The wrapper retains the exact 018-to-019 test, then applies current 020 before the existing regression. New environment switches are verification options only, not application feature flags.

Key local evidence: `membership-revocation-upgrade-observe.log`, `membership-revocation-security.log`, `membership-revocation-client.log`, `membership-race-{duplicate,revoke,complete,authority}-{holder,waiter,observe}.log`, `membership-revocation-consistency.log`, and existing adapter/browser/chain logs. Local temporary evidence is not a durable deployment artifact; this report and the checked-in formal harness preserve reproducibility. Disposable successful stacks stop without backup; existing preview is preserved.

## Known Limits And Follow-Up

This is the new public exact-issuer Membership command's atomic guarantee, not generalized administration or complete access governance. Existing trusted private maintenance helpers, Relationship termination and natural-expiry lifecycle closure workers are not integrated here. Unknown legacy Membership issuers stay unknown. No UI, notification, invitation materialization, ownership/role redesign, automatic substitution, Question resolution or remote deployment is added. A future Relationship/expiry closure slice requires separate approval and must preserve these same histories and authority boundaries.

All requested domain, verification and documentation gates pass. This report is included in the local slice commit; its resolved HEAD is reported in the final close-out rather than self-embedded in the commit. No push, merge, tag, release, remote migration or Production deployment is authorized or performed.
