# WinWin Slice 1B Application Verification

Date: 2026-10-07 (Asia/Taipei)

Result: **PASS for the listed isolated local application checks**. This report concerns the Care Update application adapter on migrations 001-012, not the historical authority-hardening Slice 1B report on migration 010.

## Environment and evidence

- Baseline: `f642173` on `codex/winwin-next-development`; the application changes are committed with this report.
- Disposable final Supabase project: `ww-slice-1b-94157`; adapter tests started at 21:29:41, followed by browser verification.
- Synthetic A/B/C accounts only; no Production account, care data, or remote database was used.
- Node 24.18.0, npm 11.16.0, Supabase CLI 2.115.0, Vitest 2.1.9, Vite 7.3.6, Playwright 1.62.1, installed Chrome 155.0.8059.27.
- All 12 copied migrations passed SHA-256 verification against `supabase/tests/migration-manifest.sha256`. No migration was changed.
- Local sanitized evidence: `/private/tmp/winwin-slice1b-20261007/` (adapter/browser logs, migration hash results, fixture output, desktop/mobile screenshots). This temporary evidence is machine-local and is not committed.
- Reviewer: Codex automated execution and screenshot inspection. No human usability study or full accessibility audit was performed.

## Results

| Check | Observed result |
| --- | --- |
| TypeScript | `npm run typecheck`: PASS |
| Unit regression | `npm test`: 35 files, 415 tests passed, no skipped tests |
| Build | `npm run build`: PASS; experimental page and styles remain lazy chunks |
| Real adapter | 3 integration tests passed using real Auth and frozen public RPCs |
| A | Discovers target Case and CareNeed; publishes; backend refetch and new authenticated client return the persisted update |
| B | Independently reads A's persisted update; discovery reports read-only; publish RPC returns `NOT_FOUND_OR_NOT_AUTHORIZED` |
| C | Cannot discover the target Case; guessed target reads return no records/CareNeeds; publish RPC returns safe denial |
| Idempotency | Same request/key returns the same result; conflicting content/key is rejected |
| Browser response loss | Server commits the request, browser loses the response; identical retry uses the same key and returns the existing publication |
| Account switching | A/B/C sign-out removes selected data, forms, messages, and retry storage; B sees read-only UI; C sees only its separate authorized empty Case |
| Pending retry cleanup | A's deliberately aborted uncommitted request leaves UNKNOWN metadata; sign-out removes it before B login |
| Offline reads | Aborted RPC reads and discovery show generic safe errors, clear protected content, and never display Demo data |
| Feature boundary | Flag false shows disabled state and loads neither Slice 1B nor Supabase module; flag true shows Experimental / Non-Production; `/v2/prototype` opens independently |
| Submission | Publish button is disabled while the request is deliberately held |
| Privacy | Retry storage contains only account binding/key/digest/status; application diagnostics contain no password, care content, SQL details, or grant/membership topology |
| Responsive presentation | Desktop and 390px mobile screenshots inspected; mobile document width does not exceed viewport width |
| Database cardinality | Exactly 3 Care Updates, 3 versions, 3 receipts after adapter plus browser flows; denied/uncommitted attempts and retries add no extra rows |
| Cleanup | Browser, both temporary Vite servers, and disposable Supabase stack stopped; stack stopped without backup |

The expected `offline` diagnostic in the pre-existing scenario unit test is part of its failure-path test; the test passes.

## Repairs and verification limits

Browser testing found a real mobile overflow in the experimental selector/form. Added scoped `slice1b.css` with bounded controls and wrapping text; TypeScript, unit regression, and build passed again after that repair.

Earlier incomplete runs are not PASS evidence. Playwright's bundled Chromium was absent, so the successful run used installed Chrome. Harness expectations were corrected to reflect existing contracts: unauthorized reads return empty sets; C has access to a separate Case; the filled textarea is located directly rather than by an exact label-text match.

The browser's zero-authorized-context variant, altered-payload retry key, and delayed in-flight account transition are covered by existing unit rules but were not separately exercised end to end in this run. The real C fixture verifies cross-Case exclusion. Offline behavior was tested by aborting browser RPC requests, not by stopping the entire backend mid-session. Supabase's normal auth session storage and authorized RPC payloads are distinct from sanitized application diagnostics/retry metadata. No Production-readiness or complete security-audit claim follows from these results.

## Reproduction

Basic checks, from `app/`:

```sh
npm run typecheck
npm test
npm run build
```

Adapter-only verification, from repository root:

```sh
bash scripts/verification/verify-winwin-slice-1b-local.sh
```

Browser verification on this machine:

```sh
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-slice1b-20261007 \
bash scripts/verification/verify-winwin-slice-1b-local.sh
```

The Playwright module/browser paths are environment-specific; the runner generates credentials in memory and writes no credential file.

## Next slice decision

Next product slice: **create an Action from a persisted Care Update and assign one exact eligible Identity + Membership**. This follows section I and implementation phase 3 of `WINWIN_MVP_VERTICAL_SLICE_IMPLEMENTATION_PLAN_V1.md`.

First prepare the controlled backend contract: source visibility, creator capability, server-derived eligible assignees, same-Case exact Membership binding, and atomic creation of the Action plus exactly one initial ASSIGNED Responsibility Cycle and audit/activity facts. Failure or retry must leave no partial or duplicate assignment. Assignment must not imply Acceptance.

Acceptance, Start, Complete, and their timeline/read-cursor projections follow subsequent slices. This checkpoint selects the next scope; it does not implement new Action migrations or authorize Production deployment.
