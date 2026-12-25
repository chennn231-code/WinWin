# WinWin Core MVP 1.0 — Slice A

**P1 correction notice:** the historical verification counts below describe the
initial delivery, which final review rejected for an Auth mutation race. Current
correction design and independent, source-bound re-verification are documented
in `WINWIN_CORE_MVP_SLICE_A_P1_CORRECTION.md`. Do not use the old PASS counts as
evidence for the corrected version.

Review date: 2026-10-31 (Asia/Taipei). Scope: Authentication, explicit own-Identity enrollment, minimal Workspace discovery and local Session isolation. No Case creation, Invitation UI, Question, Action or Scenario implementation.

## Review entry point

`/winwin/core` is an independently lazy-loaded real-backend entry. `/`, `/v2/prototype`, `/auth/confirm`, Historical Runtime and experimental routes retain their previous routing. The shared Supabase singleton and Auth confirmation configuration are unchanged.

Every Core screen identifies this as **isolated-test-only**, not public registration readiness. Registration uses Email/password and `display_name`, compatible with the existing `public.users` signup trigger. With confirmation enabled, signup without a session shows a neutral confirmation message; the dedicated redirect is `/winwin/core/callback`. That exact URL must be configured in the target Auth allowlist before confirmation-flow testing. No production settings have been changed. Password reset and full account recovery remain pre-public-deployment work.

Workspace shows only neutral opaque entries and separate permission hints. The entry detail confirms current entry authorization; it does not expose care records, names, medical data or members and is not a full Case screen. Invite/revoke hints do not imply arbitrary-target command permission. Case management is explicitly unavailable.

## Database contract

Two additive migrations follow the original 23; their hashes are appended to the manifest:

- `20261030090000_winwin_identity_enrollment.sql`
- `20261030100000_winwin_workspace_entry_discovery.sql`

Public authenticated-only RPCs:

- `winwin_get_own_identity()` — read only, returns `READY` with own `identity_id`, `ENROLLMENT_REQUIRED`, or `RECOVERY_REQUIRED`.
- `winwin_enroll_current_account()` — explicit account-scoped, transaction-locked, atomic and idempotent enrollment; accepts no account or Identity claims. Creates only Actor, Identity, Account link, binding and private immutable enrollment evidence.
- `winwin_list_workspace_entries(p_selected_identity_id)` — proves current own Identity and returns opaque selectors plus separate complete-Grant capability hints. Either valid `RECORD_VIEW/CASE` or `RECORD_VIEW/RECORD` permits an entry. No grants are issued or expanded.

Account eligibility is checked against server-owned Auth fields, including non-anonymous, confirmed email, deleted and banned status. A confirmation timestamp in an auto-confirming test project is **not proof of actual human email verification**. No client role or metadata is trusted as authority.

Unique existing effective bindings are reused without writes. Historical, multiple, future or inconsistent bindings return recovery; no picking, resurrection, merge, deletion or repair. All controlled enrollment writers must use the account lock protocol. The existing model still permits multiple Identities per Actor; this slice adds no global uniqueness rule.

The enrollment evidence table has RLS and FORCE RLS and no client table access. Private helpers are not client-executable. SECURITY DEFINER functions have an empty search path. Existing CASE discovery and BASIC_COLLABORATOR/1 remain byte-for-byte unchanged by these migrations.

## Session boundary

The Core session controller subscribes before restoring Session and rejects stale initialization results. Account boundaries, sign-out/re-login of the same account, Identity refresh, errors and unmount invalidate local generations and abort requests. Late responses that ignore cancellation cannot repopulate a different generation. Auth-triggered RPCs run outside the SDK callback. Session expiry clears protected state; sign-out failure stays locked with no prior content. Password recovery events cannot enter Workspace through retry/focus.

There is no persistent care-data cache. SDK session persistence is unchanged. A browser profile has one shared session; simultaneous A/B testing uses isolated browser contexts/profiles. Workspace rechecks on focus, visibility return, explicit refresh and every 60 seconds while visible. Backend reads recheck current grants. This is not instantaneous push revocation or recall of already delivered content, nor a guarantee of immediate invalidation of every historical RPC/JWT after remote logout.

## Verification

Commands from repository root:

```sh
bash scripts/verification/verify-migration-manifest.sh
npm --prefix app run typecheck
npm --prefix app test
npm --prefix app run build
```

Real database/Auth/PostgREST verifier:

```sh
node app/integration/coreMvpSliceA.local.mjs
```

For real browser coverage, also set `CORE_A_PLAYWRIGHT_MODULE` to the installed Playwright `index.mjs` and optionally `CORE_A_BROWSER_EXECUTABLE` to an installed Chromium/Chrome executable. Without that module the verifier intentionally skips browser tests; do not claim browser coverage from that invocation.

The verifier requires local Docker/Supabase CLI and creates unique, unlinked temporary projects at loopback port 59821. It copies the repository config without changing confirmation policy, reads no application `.env` and accepts no remote endpoint. It creates only synthetic accounts, snapshots the original public data, upgrades 23→25, tests real concurrent sessions and rollback injection, then verifies a separate full 25-migration fresh install. Only its own temporary stacks are stopped. Ports must be available. Startup may pull local platform images. Do not run it against production or replace its endpoint guards.

Verified evidence from the complete browser-enabled run:

- Real Auth signup and profile provisioning.
- Upgrade preserves all existing public rows, old CASE discovery definition and BASIC_COLLABORATOR/1.
- RPC ACL, private boundary, FORCE RLS and direct-client-table denial.
- Explicit enrollment, retry reuse and no Case/Membership/Grant issuance.
- Eight concurrent real sessions form one B Identity; A/B Identities remain distinct.
- Existing Identity reuse without canonical writes.
- RECORD-only entry, CASE denial, unauthorized/cross-account isolation, split-Grant denial, expired and accept-only exclusion.
- Fresh Grant and Membership revocation.
- Multiple, future, terminated and missing bindings return recovery without repair.
- Injected final-write failure leaves no orphan Actor/Identity/link/binding; retry succeeds.
- Unconfirmed and banned accounts rejected with stale authenticated clients.
- Browser signup/login/enrollment, reload persistence, minimal authorized entry, delayed cross-account response, revoked entry removal and Prototype route regression.
- Full 25-migration fresh install.

Non-secret real-run evidence:
`/private/var/folders/1d/dxz74rzs1hn7zrqwlg74c1l80000gn/T/winwin-slice-a-TTiuu3/results.json`

Unit cases separately cover initialization races, A→B, A→logout→A, Identity refresh, expiry, unmount/StrictMode, unknown enrollment outcome handling, DTO minimization, cancellation, signup payload and locked failed logout.

## Existing-work protection

The initial 20 modified tracked files and 14 untracked files were hashed before implementation. All 34 hashes and all 23 frozen Migration hashes were checked unchanged after implementation. Only previously clean `app/src/App.tsx` and the manifest are modified existing files; the rest of Slice A is additive. The manifest preserves its original prefix and appends exactly two rows. Shared Auth config, HEAD and staging remain unchanged. No commit, merge, push, deployment or production database operation was performed.

Exact Slice A files (repository-relative; 2 modified, 13 added):

| Change | File |
| --- | --- |
| Modified: three-line lazy route integration | `app/src/App.tsx` |
| Modified: append two hashes only | `supabase/tests/migration-manifest.sha256` |
| Added | `app/src/core-mvp/CoreLoadBoundary.tsx` |
| Added | `app/src/core-mvp/CoreRoutes.tsx` |
| Added | `app/src/core-mvp/contracts.ts` |
| Added | `app/src/core-mvp/core-mvp.css` |
| Added | `app/src/core-mvp/repository.ts` |
| Added | `app/src/core-mvp/session.ts` |
| Added | `app/tests/coreMvpSliceA.test.ts` |
| Added | `app/integration/coreMvpSliceA.local.mjs` |
| Added | `supabase/migrations/20261030090000_winwin_identity_enrollment.sql` |
| Added | `supabase/migrations/20261030100000_winwin_workspace_entry_discovery.sql` |
| Added | `supabase/tests/winwin-slice-a/fixture.sql` |
| Added | `supabase/tests/winwin-slice-a/security.sql` |
| Added | `docs/winwin/WINWIN_CORE_MVP_SLICE_A_IMPLEMENTATION.md` |

Final engineering checks: TypeScript no-emit and Vite build PASS; 60 test files / 904 tests PASS (21 Slice A unit tests; existing 883 tests preserved); 25-file migration manifest PASS; diff whitespace check PASS. The database/browser run is separate from the 904 unit tests and is recorded in the non-secret evidence above.

## Acceptance recommendation

GO for human review and isolated Slice A acceptance. NO-GO for public deployment. Public email-confirmation policy, real confirmation mail/callback allowlist delivery, password reset/account recovery, operational configuration and system-wide account/session revocation guarantees need separate acceptance. No claim is made that the full dual-account Core MVP 1.0 is complete.
