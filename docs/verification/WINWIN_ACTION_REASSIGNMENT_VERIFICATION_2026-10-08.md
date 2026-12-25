# WinWin Ended Action Reassignment Local Verification

Date: 2026-10-08 (Asia/Taipei). Scope: current authorized caller explicitly selects a fresh exact successor for an already ended, unfinished Action. Backend/typed adapter only; no new reassignment UI, remote migration, push or Production mutation.

## Result

| Check | Result |
|---|---|
| TypeScript / build | PASS: `npm run typecheck`, `npm run build` |
| Unit regression | PASS: 39 files, 434 tests, including 5 reassignment adapter tests |
| Migration manifest | PASS: exact 18 files/SHA-256; 001-017 unchanged |
| Real public clients | PASS: 27 tests (21 prior slices + 6 reassignment) |
| Adversarial SQL | PASS: current authority/scope/lifecycle, independent non-original caller, audit rollback, immutable chain, one effective cycle, replay authority, two successive reassignments with subsequent revocation and completion |
| Response loss / concurrency | PASS: committed response loss retries original key; same-key concurrent delivery returns one result; different keys produce one winner |
| Chrome browser | PASS: prior slices plus successor flow; desktop 1280x800/mobile 390x844 |
| Target revoke/reassign race | PASS: observed revoker hold; previously discovered eligible target loses authority; waiting reassignment denies without a successor |
| Atomic consistency | PASS: 3 successors/receipts; one chain root and at most one effective leaf per Action; typed edge/event/activity/audit/four proofs/receipt attribution and ordering |
| Script/diff checks | PASS: shell syntax, browser syntax, `git diff --check` |

Runtime: Supabase CLI 2.115.0, Chrome 155.0.8059.40, Vite 7.3.6, Vitest 2.1.9. Synthetic A/B/C only; no credentials committed or printed. An initial adapter/SQL regression run passed. The expanded browser run found B's new fixture had RECORD read permission but lacked CASE discovery scope; fixture scope was corrected without weakening product authorization, and the entire suite reran successfully. An initial unit-mock TypeScript tuple error was corrected and typecheck/build rerun. Disposable stacks cleaned without backup; existing expected unit offline diagnostic is not a failed test.

## Proven Behavior

- Current REASSIGN/RECORD and independent VIEW/RECORD paths are mandatory, including before replay. Original assigner history is insufficient; a distinct currently authorized Identity may reassign. Revoked authority, ended Membership/Relationship, cross-Grant scope stitching, unrelated C and impersonation fail closed.
- Candidates are concrete current same-Case Identity/Membership pairs with ACCEPT/read paths; old exact pair is excluded. Stale version, wrong Membership, other-Case participant, completed Action and repeated distinct operation are rejected. No automatic replacement or active-cycle takeover occurs.
- Same-key concurrent/repeated commands create one fresh ASSIGNED/version-1 cycle, returning stable cycle/time. Committed transport response loss is retry-safe and retry creates no second successor. Different concurrent keys have one winner. Direct table access and anonymous execution are denied.
- Old accepted/started/ended times and participant remain unchanged. Fresh A/B readers see both old and new histories but one current leaf. New A must Accept, Start and Complete again; B cannot operate A's cycle despite valid work capabilities. Restored B permissions cannot revive the old ended cycle. C cannot read either history.
- Injected audit failure rolls back edge, cycle, event, activity/counter, audit/proofs and receipt. Triggers/FKs prevent an additional effective cycle, unlinked non-root insertion, branching or references to preexisting successor cycles. New chain/receipt rows are immutable.
- SQL exercises a second reassignment on the same Action: revoke first replacement's sole authority through the public issuer command, append its end without rewriting the older end, explicitly select another replacement, then accept/start/complete in its fresh cycle. All three historical cycles remain; repeated event kinds in different cycles do not collide.
- Browser uses existing controls on the persisted successor: exact A accepts/starts/completes, reload retains result, B reads but has no controls, C is isolated, logout clears prior records and offline refresh clears stale Actions. No new reassignment UI is exposed. Desktop/mobile screenshots inspected: legible wrapping, no text overlap/horizontal overflow or page errors.
- Prior flags, frozen Prototype routing, delayed-response account isolation and publication/transition retry regressions pass. History is verified via the authorized RPC/adapter, not a new history UI. Target race uses a trusted private Grant lifecycle helper to invalidate eligibility; it does not claim that legacy helper creates atomic closure facts.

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
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-reassignment-verification \
bash scripts/verification/verify-winwin-slice-1h-local.sh
git diff --check
```

Docker must be running; browser/module paths are host-specific. Omitting the Playwright module skips browser evidence. The harness owns only its disposable stack on 59820-59829 and temporary Vite servers 5191-5200; existing preview 5190 is untouched. Final local-only evidence: `/private/tmp/winwin-reassignment-20261008-final/`, including `reassignment-security.log`, `reassignment-adapter.log`, `reassignment-browser.log`, `reassignment-target-revoke-observe.log`, `reassignment-consistency.log`, `reassignment-desktop.png` and `reassignment-mobile.png`. Failed fixture-run evidence remains at `/private/var/folders/1d/dxz74rzs1hn7zrqwlg74c1l80000gn/T/winwin-slice-1b.d7w3wu/evidence/`.

## Limits and Next Slice

Only explicit end facts are accepted; derived gaps from Membership/Relationship lifecycle, expiry or legacy maintenance still need an approved explicit-end integration. No active takeover, decline/relinquish, notifications, reassignment/history UI or automatic Question resolution. Existing UI flags remain default false. Migration 018 was tested on fresh isolated stacks, not a Production upgrade rehearsal. Human usability, care outcomes and Production readiness are unproven. See [reassignment contract](../winwin/WINWIN_ACTION_REASSIGNMENT_SLICE_CONTRACT_V1.md).

Recommended next separately authorized slice: a narrowly scoped, default-off reassignment interface for ended unfinished Actions, with exact candidate selection, account-scoped stable retry metadata and responsibility-history inspection. Full reassignment UI remains Second Stage and requires explicit authorization.
