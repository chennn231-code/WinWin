# Membership Issuance Provenance Local Verification

Date: 2026-10-08. Scope: prospective, immutable issuer facts for trusted Membership creation. Local synthetic data only; no remote migration, deployment or push.

## Completed

- Migration 019 adds `winwin_membership_issuances`, typed creation/initial-event/issuer/authority foreign keys, forced RLS and immutable-row enforcement.
- Private `create_membership_with_issuer` helper creates one fresh Membership, WAITING_START event and issuance/proof/receipt atomically. Only service_role can execute it; all direct client/maintenance table privileges are denied.
- Existing `ACCESS_INVITE + CASE` authority must be complete, current and on the exact issuer Membership before creation or replay. No Case-creator/role shortcut; no capability/scope stitching.
- No backfill or inferred issuer, no Membership activation, active projection, Relationship, Grant or new access.

## Verification

| Check | Result |
| --- | --- |
| TypeScript | PASS |
| Unit tests | 443/443 across 40 files PASS |
| Vite build | PASS, 192 modules |
| Exact ordered SHA-256 migration manifest | 19 files PASS; 001-018 unchanged |
| Actual 018-to-019 local upgrade | PASS; existing A/B/C fixture and all old WinWin table row digests preserved; provenance initially empty |
| New database security/invariant tests | 17 grouped assertions PASS, including actual service-role execution |
| Two independent service-role sessions, same key | PASS; one pending Membership, one initial event, one issuance/proof/receipt |
| Existing real public-client adapter tests | 27 PASS |
| Existing B/C/D/E/F/G/H/I browser/SQL/race regressions | PASS |
| Reassignment chain consistency | Six successors/receipts, at most one effective cycle per Action PASS |
| Shell syntax and Git whitespace checks | PASS |

Security tests cover creator without invite authority, read-only issuer, cross-Case and mismatched issuer Membership, missing target/issuer and invalid validity bounds, all-or-nothing rollback on issuance failure, unchanged server facts on replay across session TimeZone, changed payload conflict, immutable facts, typed FK mismatches and legacy target substitution, loss of Membership/Relationship/Grant authority before replay, and capability/scope splitting.

The pending Membership from the concurrency test remains isolated and unactivated while the full existing regression runs. No Action candidate or additional access path is introduced by it. Existing browser tests continue verifying A/B/C isolation, account switches/late responses, offline safe errors, committed-response-loss retries, default-off flags and frozen Prototype routing, desktop/mobile history, and acceptance/start/completion/revocation/reassignment behavior. There is no new user-facing UI in this slice.

The first attempt stopped at an invalid SQL row comparison in the test fixture; the second passed SQL/concurrency but stopped at a Bash empty-array cleanup error. Both harness issues were corrected. The final complete run exited successfully and stopped its disposable Supabase stack without backup. TypeScript/unit/build checks also passed. The expected unit-test offline diagnostic is a passing error-path test, not a failure.

## Reproduce

Run from the repository root with Docker, Supabase CLI, Chrome and Playwright available:

```sh
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-membership-issuance-20261008 \
bash scripts/verification/verify-winwin-membership-issuance-local.sh
```

The wrapper starts at migration 018, provisions the prior fixture, snapshots every existing WinWin table, then runs `supabase migration up --local` for 019 and compares historical row digests. New security and concurrency tests run before the full existing application suite. The normal application verifier still starts with the complete current manifest.

Local evidence: `/private/tmp/winwin-membership-issuance-20261008/`, particularly `membership-issuance-upgrade-snapshot.log`, `membership-issuance-upgrade.log`, `membership-issuance-upgrade-observe.log`, `membership-issuance-security.log`, `membership-issuance-race-a.log`, `membership-issuance-race-b.log`, `membership-issuance-race-observe.log`, plus existing adapter/browser/race/consistency logs. Temporary evidence is not a durable deployment artifact; the checked-in tests and report preserve reproducibility.

## Still Pending

This helper is trusted provisioning, not a human-authenticated public enrollment API. Issuer selection is attested by the service caller; a future public API must prove account ownership independently. Unknown legacy issuers remain unknown, and no revoke authority is inferred from this fact alone.

Membership revoke RPC and atomic closure of affected unfinished responsibility cycles are not implemented. Relationship termination, natural-expiry closure, public invitation materialization, provenance UI, automatic replacement, Question resolution and Production readiness remain outside this slice. All existing UI flags remain default off.

Next proposed slice: exact original Membership issuer, with current authenticated account ownership and `ACCESS_REVOKE + CASE`, revokes a proven Membership and atomically ends its unfinished responsibility cycles without rewriting prior work or replacing a collaborator automatically.
