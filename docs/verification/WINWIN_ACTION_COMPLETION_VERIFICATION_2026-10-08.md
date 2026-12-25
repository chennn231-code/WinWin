# WinWin Action Completion Local Verification

Date: 2026-10-08 (Asia/Taipei). Scope: exact current assignee completes an IN_PROGRESS Action. No remote migration, deployment, push or Production mutation.

## Result

| Check | Result |
|---|---|
| TypeScript | PASS: `npm run typecheck` |
| Unit regression | PASS: 38 files, 429 tests |
| Build | PASS: `npm run build` |
| Migration manifest | PASS: exact 16 files/SHA-256; 001-015 unchanged |
| Real public-client adapters | PASS: 3 Care Update + 3 assignment + 4 acceptance + 4 start + 4 completion tests |
| Adversarial SQL | PASS: prior slices plus completion authority/state/atomicity/terminal history |
| Chrome browser | PASS: prior slices plus completion; desktop 1280x800/mobile 390x844 |
| Revoke/complete race | PASS: observed Grant lock; waiting completion denied after winning revocation |
| Atomic consistency | PASS: 5 completions, 6 starts, 7 accepts; each has one transition/activity/audit/receipt and two proof references |
| Attribution/order | PASS: exact Identity/Membership and server event time match; completion follows start; activity counter/count/max agree |
| Question independence | PASS: Prototype completion leaves Question data unchanged; no Question RPC/table mutation added |
| Script/diff checks | PASS: `bash -n`, browser `node --check`, `git diff --check` |

Runtime: Supabase CLI 2.115.0, Google Chrome 155.0.8059.40, Vite 7.3.6, Vitest 2.1.9. Only synthetic A/B/C accounts; credentials were not checked in or printed. An initial full run reached the race fixture and failed on a malformed dollar-quote terminator in test setup; it was corrected and the entire suite rerun successfully. Both disposable stacks stopped without backup. The unit suite's existing expected offline diagnostic is not a failed test.

## Proven Behavior

- Only B's exact current assigned Identity/Membership may complete its started cycle. A/C and A impersonating B fail. A with a valid COMPLETE Grant still cannot act for B. ASSIGNED and ACCEPTED cannot skip directly to COMPLETED; mismatched cycle/stale version reject.
- Current COMPLETE/read paths, Membership, Relationship, account/Identity binding are re-proved after locks and before replay. Revoked/expired Grants, revoked Membership, ended Relationship, missing read path and capability/scope stitching fail closed.
- Replacement COMPLETE/read authority without historical ACCEPT/START capabilities permits completion of a persisted started cycle. Current command authority is distinct from historical evidence.
- Same-key concurrent/repeated commands return the same completer, database time and effective version 4. Different concurrent keys yield one winner; changed payload or a distinct operation after completion conflicts.
- Fresh A/B sessions read durable COMPLETED with acceptance, start and completion attribution/times. C cannot read the target Case. Direct table access and anonymous execution are denied; completion facts are immutable.
- Injected audit failure rolls back completion, transition, activity, counter, audit/proofs and receipt, preserving prior facts. Revocation after completion leaves the terminal historical projection COMPLETED for other current authorized readers; revoked callers cannot replay or gain visibility from participation.
- Browser double-click emits one request. A cannot complete for B; B completes; reload persists; A sees B's completion. Committed response loss retries the original key across reload even when projection is already COMPLETED.
- Failed transport has no optimistic completion; stale rejection clears pending metadata/refetches. After switching to C, a delayed B response cannot restore B's records or error state; retry metadata clears.
- 1F disabled hides controls despite a real backend `can_complete=true`. All flags default false; frozen Prototype and existing experimental/account/offline flows pass.
- Desktop/mobile screenshots were inspected; attribution/times wrap without overlap or horizontal overflow. No browser page errors.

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
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-completion-verification \
bash scripts/verification/verify-winwin-slice-1f-local.sh
git diff --check
```

Docker must be running; browser/module paths are host-specific. Omitting the Playwright module skips browser evidence, not adapters/SQL/race. The harness owns only its disposable Supabase stack on 59820-59829 and temporary Vite servers 5191-5198, cleaned up on exit. Existing preview/user stacks remain untouched.

Final evidence: `/private/tmp/winwin-completion-20261008-final/`, including `completion-adapter.log`, `completion-security.log`, `completion-browser.log`, `completion-revoke-observe.log`, `completion-consistency.log`, `completion-desktop.png` and `completion-mobile.png`. Generated evidence remains local-only. Initial failed test-fixture evidence remains at `/private/var/folders/1d/dxz74rzs1hn7zrqwlg74c1l80000gn/T/winwin-slice-1b.dfLbyT/evidence/`.

## Limits and Next Slice

Migration 016 was verified on a fresh isolated stack, not a Production upgrade rehearsal. Completion derives terminal `COMPLETED/4`; assignment/acceptance/start remain immutable. Completion is not proof of successful care delivery and does not resolve a Question. Persistent Question lifecycle has not been implemented in these Action slices; Question independence evidence includes the separate frozen Prototype regression, not a nonexistent persistent Question E2E.

Reassignment, relinquish and atomic cycle-ending on access revocation remain unimplemented; unfinished gaps are currently derived. No human usability, care outcomes or Production readiness is established. See [completion contract](../winwin/WINWIN_ACTION_COMPLETION_SLICE_CONTRACT_V1.md).

Recommended next separately authorized slice: access revocation atomically ends affected unfinished responsibility cycles while preserving completed facts, then authorized reassignment to a fresh exact participant. No automatic replacement selection or reopening completed Actions.
