# WinWin Action Start Local Verification

Date: 2026-10-08 (Asia/Taipei). Scope: exact accepted assignee starts an Action, `ACCEPTED -> IN_PROGRESS`. No remote migration, deployment, push or Production mutation.

## Result

| Check | Result |
|---|---|
| TypeScript | PASS: `npm run typecheck` |
| Unit regression | PASS: 37 files, 426 tests |
| Build | PASS: `npm run build` |
| Migration manifest | PASS: exact 15 files and SHA-256; 001-014 unchanged |
| Real public-client adapters | PASS: 3 Care Update + 3 assignment + 4 acceptance + 4 start tests |
| SQL adversarial checks | PASS: prior slices and start authority/state/atomicity checks |
| Chrome browser | PASS: prior slices plus start; desktop 1280x800/mobile 390x844 |
| Revoke/start race | PASS: observed held Grant lock; waiting start denied after revocation commits |
| Start consistency | PASS: 5 durable starts, each with one transition/activity/audit/receipt and two proof references; exact actor/time match; acceptance precedes start |
| Acceptance regression consistency | PASS: 6 durable accepts retain their complete atomic chains |
| Activity ordering | PASS: sequence counter agrees with committed activity count/max |
| Script syntax / diff whitespace | PASS: `bash -n`, browser `node --check`, `git diff --check` |

Runtime: Supabase CLI 2.115.0, Google Chrome 155.0.8059.40, Vite 7.3.6, Vitest 2.1.9. Only synthetic A/B/C accounts. Credentials were not checked in or printed. Disposable services stopped without backup after each complete run. The existing expected offline diagnostic in unit tests is not a failed test.

## Proven Behavior

- B can start its exact accepted Identity/Membership cycle. A/C, A impersonating B, wrong cycle and stale version fail. A with a valid START Grant still cannot start B's assignment. ASSIGNED cannot skip directly to IN_PROGRESS.
- The server revalidates current account/Identity binding, exact Membership, Relationship, START Grant and read path after locks. Revoked/expired Grants, revoked Membership, ended Relationship, missing read authority and capability/scope stitching are denied. Replay after revocation is also denied.
- A valid replacement Grant with START/read but no ACCEPT permits the already-accepted B to start. Historical acceptance remains intact; current START/read determines this operation. This was checked in the list projection and command, not just the UI.
- Same-key concurrent/repeated commands return identical server starter/time/version 3; changed payload and different keys after start conflict. Two distinct concurrent keys have exactly one winner.
- New A/B sessions see identical IN_PROGRESS, acceptance history and start attribution/time. C sees no target-Case data. Direct table access and anonymous execution remain denied; start facts are immutable.
- Injected audit failure rolls back start, transition, activity, sequence, audit, proofs and receipt while leaving prior acceptance intact. Final consistency checks verify one complete atomic chain per actual start and chronological/exact participant linkage to acceptance.
- Browser double-click emits one request; reload preserves server start; A sees B's start after login. Committed response loss retries the original key after reload even though the list already says IN_PROGRESS.
- Failed transport never optimistically starts the Action. Stale-version rejection clears pending retry and refreshes. A delayed B response after logout/login as C cannot restore B's records or error state; accept/start retry metadata is cleared.
- 1E disabled hides start controls even when the real backend returns `can_start=true`. Flags remain default false; frozen Prototype and all prior experimental route/account/retry/offline checks still pass.
- Desktop/mobile screenshots were inspected; acceptance/start times wrap without overlap or horizontal overflow. No browser page errors.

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
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-start-verification \
bash scripts/verification/verify-winwin-slice-1e-local.sh
git diff --check
```

Docker must be running; Chrome/Playwright paths are host-specific. Omitting the Playwright module skips browser checks, not adapters/SQL/race. The harness owns an isolated Supabase project on ports 59820-59829 and temporary Vite servers 5191-5196; all are cleaned up on exit. Existing preview/user stacks are not stopped.

Final evidence: `/private/tmp/winwin-start-20261008-final/`, including `start-adapter.log`, `start-security.log`, `start-browser.log`, `start-revoke-observe.log`, `start-consistency.log`, `start-desktop.png` and `start-mobile.png`. Earlier complete run: `/private/tmp/winwin-start-20261008/`. Generated evidence is local-only, not repository content.

## Limits and Next Slice

Migration 015 was verified on a fresh disposable stack with existing slice regressions, not a Production upgrade rehearsal. Responsibility remains append-only: assignment version 1, acceptance effective version 2, start effective version 3. Future completion must use effective version 3, never base assignment version 1. See [start contract](../winwin/WINWIN_ACTION_START_SLICE_CONTRACT_V1.md).

Completion, reassignment, relinquish and atomic cycle-ending on revocation remain unimplemented. The current gap is derived and retains historical facts. Start is not completed care or guaranteed delivery. Local synthetic engineering checks do not establish human usability, care outcomes or Production readiness.

Recommended next separately authorized slice: exact current assignee completes an IN_PROGRESS Action with current `ACTION_COMPLETE + RECORD`, expected effective version 3, server time and the same atomic/retry guarantees. Question resolution must remain separate. Full revocation/cycle-end integration remains required before Production readiness.
