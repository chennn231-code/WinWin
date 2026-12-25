# WinWin Action Assignment Verification

Date: 2026-10-07 (Asia/Taipei). Result: **PASS for isolated local creation + initial assignment**.

## Delivered behavior

The experimental Care Update workspace now optionally offers Action creation from an authorized persisted source version. A chooses a concrete server-listed Identity + Membership, enters a title/reason and optional deadline, and creates one Action plus its initial ASSIGNED Responsibility Cycle. B reads “已指派，待接受”; no Acceptance is inferred or performed.

The feature requires both `VITE_ENABLE_WINWIN_SLICE_1B=true` and `VITE_ENABLE_WINWIN_SLICE_1C=true`; both default false. The frozen Prototype remains separate. New Action tables/RPCs are additive migration 013; migrations 001-012 remain hash-identical.

## Environment

- Baseline: `e610864`, branch `codex/winwin-next-development`.
- Final disposable project: `ww-slice-1b-97363`; real Care Update tests started 21:53:54 and Action tests 21:54:05; all browser/race checks and cleanup completed before 21:54:30.
- Synthetic A/B/C accounts only; no linked remote migration or Production care data.
- Node 24.18.0, npm 11.16.0, Supabase CLI 2.115.0, Vitest 2.1.9, Vite 7.3.6, Playwright 1.62.1, final Chrome 155.0.8059.40.
- Migration 013 SHA-256: `6af626f69b180f10d2a7b112b722bd4572ced944d58f883905f63c411baf8aba`. The ordered 13-file manifest passed.
- Machine-local evidence: `/private/tmp/winwin-action-20261007-final/`, containing migration/adapter/browser/security/race logs and desktop/mobile screenshots. Credentials were generated in memory, not written to evidence. Test-only authority IDs in SQL logs are synthetic.
- Verification: Codex execution and screenshot inspection; not a human usability study or Production security audit.

## Checks

| Check | Result |
| --- | --- |
| TypeScript/build | PASS; build includes a separate lazy Action panel chunk |
| Unit regression | 36 files / 420 tests PASS; no skipped tests |
| Care Update regression | 3 real adapter tests and complete existing browser flow PASS |
| Action adapter | 3 real A/B/C tests PASS |
| A create/assign | One complete CREATE+ASSIGN+CASE Grant; independent source read; only exact eligible B is listed |
| Concurrent replay | Two simultaneous same-key RPCs return identical Action/cycle IDs; replay remains stable; changed payload conflicts |
| B/C boundaries | B reads the assignment but cannot enumerate candidates/create; C cannot read/enumerate/create across the target Case |
| Candidate invalidation | Wrong Membership, hidden source, revoked Grant, ended Membership/Relationship and expired Grant deny with no Action created |
| Grant separation | CREATE and ASSIGN split across Grants are rejected |
| Database protections | Eight new tables force RLS; anon/authenticated/service_role direct table ACL absent; private helpers and anonymous create inaccessible |
| Integrity | Immutable Action facts and unique non-ended cycle enforced; no mutable Action status/assignee/cycle pointer |
| Atomic failure | Injected audit failure rolls back Action, cycle, transitions, activities, proofs, receipt and sequence counter |
| Responsibility gap | Loss of all target accept/read paths derives NEEDS_REASSIGNMENT while assignment history stays intact |
| Revocation race | Separate PostgreSQL sessions; revoker observed holding the Grant lock during PgSleep; competing create waits, re-proves after revocation commits, denies, and adds no Action |
| Browser | A creates, disabled submission, backend refetch, reload, committed-response-loss retry using same key across reload, pending-state cleanup on sign-out, B no-candidates view, C isolation, offline read clearing PASS |
| Privacy/presentation | Retry metadata is account/key/digest/status only; diagnostics sanitized; desktop and 390px mobile screenshots inspected, no horizontal overflow |
| Feature isolation | Slice 1C false loads no Action module during the existing Slice 1B browser run; flag-disabled main route and frozen Prototype pass regression |
| Cleanup | Browser and temporary servers stopped; disposable database stopped without backup |

Final persisted cardinality before revocation test:

```text
3 Actions | 3 cycles | 6 transition events | 6 activity events
6 audit events | 24 proof references | 3 command receipts
```

The three Actions are one adapter creation and two distinct browser creations. Concurrent/replayed/denied/uncommitted commands add none. The final revocation race changes only synthetic authority state; existing Action rows remain historical and project a responsibility gap.

## Reproduction

From `app/`: `npm run typecheck`, `npm test`, `npm run build`.

From repository root, adapter + adversarial SQL + revocation race:

```sh
bash scripts/verification/verify-winwin-slice-1c-local.sh
```

Full browser run on this machine:

```sh
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-action-20261007-final \
bash scripts/verification/verify-winwin-slice-1c-local.sh
```

Browser paths are environment-specific. The wrapper reuses the disposable A/B/C runner, so its environment variable names retain the existing `SLICE1B_` prefix. The final passing run used a fixed script; one prior run was interrupted by editing the running shell harness and is not claimed as a complete PASS.

## Remaining Scope

Accept/Start/Complete, standalone assign, reassign, automatic cycle-ending during access revocation, notification delivery, Timeline UI and read cursors remain future controlled slices. This implementation provides immutable initial assignment and a read-time gap projection, not the full responsibility lifecycle. Names are bounded display-only Auth-profile snapshots and do not grant authority. No staging/Production deployment or linked migration was performed.

Next slice: **exact assigned collaborator accepts the Action**, using expected cycle ID/version/state, current ACTION_ACCEPT+RECORD proof, atomic event/activity/audit/receipt writes and deterministic concurrent retries. Revocation lifecycle integration remains a prerequisite before Production use.
