# WinWin Issuer Grant Revocation Local Verification

Date: 2026-10-08 (Asia/Taipei). Scope: exact original issuer with current ACCESS_REVOKE + CASE revokes a Grant and atomically closes affected unfinished cycles. No revoke UI, remote migration, push or Production mutation.

## Result

| Check | Result |
|---|---|
| TypeScript / build | PASS: `npm run typecheck`, `npm run build` |
| Unit regression | PASS: 38 files, 429 tests |
| Migration manifest | PASS: exact 17 files/SHA-256; 001-016 unchanged |
| Real public clients | PASS: 21 tests (3 publication + 3 assignment + 4 acceptance + 4 start + 4 completion + 3 revocation) |
| Adversarial SQL | PASS: exact issuer/current authority, fail-closed null issuer, scope isolation, alternative path, replay authorization, immutable history, audit rollback, regrant guards |
| Chrome browser | PASS: prior slices plus revocation aftermath; desktop 1280x800/mobile 390x844 |
| Public revoke/complete race | PASS: observed revoker lock hold; waiting completion denied; unfinished cycle atomically ended |
| Atomic consistency | PASS: 2 durable revocations/receipts, 7 cycle ends; typed lifecycle/event/activity/audit/proof, exact issuer, shared server time and correlation; activity counter/count/max agree |
| Script/diff checks | PASS: shell syntax, browser syntax, `git diff --check` |

Runtime: Supabase CLI 2.115.0, Chrome 155.0.8059.40, Vite 7.3.6, Vitest 2.1.9. Two disposable runs passed; the second included additional SQL checks, revocation screenshots and the new public-command race. Both stacks stopped without backup. Synthetic A/B/C only; no credentials committed or printed. Existing expected unit offline diagnostic is not a failed test.

## Proven Behavior

- A must own the exact immutable issuer Identity/Membership and retain current complete ACCESS_REVOKE + CASE authority. B/C, B impersonating A, null issuer and even a non-issuer with complete revoke authority fail closed. Revoked authority or insufficient CASE scope denies; replay also re-proves current authorization.
- Same-key concurrent/repeated commands return one revocation and identical database time/count. A different key after revocation conflicts. New direct table reads and anonymous execution are denied; revocation/end/receipt history is immutable.
- A remaining complete next-command/read path preserves unfinished cycles. Without it, ASSIGNED, ACCEPTED and IN_PROGRESS cycles end, with all prior participant/time evidence retained. COMPLETED history is never ended or relabeled.
- Injected audit failure rolls back Grant revocation, all cycle ends and related writes. Regrant cannot resurrect an ended cycle: list remains NEEDS_REASSIGNMENT, and accept/start/complete commands reject even with restored current permission.
- Fresh A session sees durable gaps with original assignee and accepted/started history. Revoked B and unrelated C cannot read. The browser shows persistent gaps after refresh, preserves completion history, adds no revoke UI, clears records at logout and offers no Case to revoked B. Screenshots inspected: wrapping is legible, no overlap/horizontal overflow or page errors.
- Prior publication/assignment/acceptance/start/completion browser tests still cover committed response-loss retries, account switches with late responses, offline failures, flags and frozen Prototype routing. New revocation tests exercise concurrent/repeated RPC delivery; no new revocation button or browser network-retry flow is claimed.

## Reproduce

```sh
cd app
npm run typecheck
npm test
npm run build
cd ..
bash scripts/verification/verify-migration-manifest.sh
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-revocation-verification \
bash scripts/verification/verify-winwin-slice-1g-local.sh
git diff --check
```

Docker must be running; browser/module paths are host-specific. Omitting the Playwright module skips browser evidence. The harness owns its disposable stack on 59820-59829 and temporary Vite servers 5191-5199, cleaned on exit. Existing preview 5190 remains untouched. Final local-only evidence: `/private/tmp/winwin-revocation-20261008-final/`, notably `revocation-security.log`, `revocation-adapter.log`, `revocation-browser.log`, `issuer-revoke-observe.log`, `revocation-consistency.log`, `revocation-desktop.png` and `revocation-mobile.png`.

## Limits and Next Slice

The atomic closure guarantee is for the new public issuer Grant-revocation RPC only. Legacy private maintenance helpers, Membership/Relationship lifecycle commands and natural expiry still produce derived gaps, not these explicit closure facts. No general access-governance UI or full lifecycle integration is claimed. Migration 017 ran on fresh isolated stacks, not a Production upgrade rehearsal. Existing UI flags remain default false.

Closure is a separate immutable fact; public `row_version` remains the last historical assignment/accept/start/completion stage, while command guards prevent any revival. No successor cycle or reassignment pointer is introduced. See [revocation contract](../winwin/WINWIN_GRANT_REVOCATION_SLICE_CONTRACT_V1.md).

Recommended next separately authorized slice: explicitly reassign an ended unfinished Action to a fresh exact Identity/Membership, with one effective successor cycle, concurrency protection and complete retained history. No automatic replacement selection or reopening of completed Actions. Human usability, care outcomes and Production readiness remain unproven.
