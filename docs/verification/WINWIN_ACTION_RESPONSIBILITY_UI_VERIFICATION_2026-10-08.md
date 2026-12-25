# Action Responsibility UI Local Verification

Date: 2026-10-08. Scope: default-off reassignment and responsibility history UI on the experimental Care Updates route. Local evidence only; no Production deployment or remote push.

## Results

- TypeScript: PASS.
- Unit tests: 443 / 443, 40 files PASS; nine new retry/storage/isolation boundary tests. Expected offline diagnostic is a passing error-path test.
- Vite build: PASS, 192 modules; responsibility panel is lazy-loaded.
- Real Supabase public-client adapter tests: 27 PASS.
- Existing B/C/D/E/F/G/H browser, security, rollback, revocation races and consistency checks: PASS.
- New browser acceptance: explicit authorized candidate selection; synchronous double-click guard; successful reassignment survives refresh; other authorized reader sees immutable old and new responsibility history.
- Committed response loss: reload onto new leaf retains original predecessor/target/version/key; retry returns the same successor, not a second assignment.
- Offline mutation: no optimistic result. Stale version: safe rejection, pending metadata cleared and candidates refreshed.
- B: read-only history, no reassignment control. C: no Case data. Logout/account switching clears data; late mutation and late history responses do not restore old data.
- History: no RPC before disclosure; offline read clears old history and can retry. Desktop/mobile screenshots and mobile horizontal overflow assertion captured.
- Flag off: no responsibility UI module, candidate RPC or history RPC despite a separately proven authorized candidate. Existing Prototype/default-off route regression checks remain passing.
- Final database consistency: six successors and six receipts; at most one effective cycle per Action, typed edges and event/activity/audit/four-proof/receipt attribution remain consistent.
- Frozen migrations 001-018: SHA-256 manifest PASS; no new migration. Shell/browser syntax and `git diff --check`: PASS.

Initial TypeScript checking found an excess-property test fixture error, corrected before final checks. The complete isolated suite was rerun after expanding late-history isolation and correcting screenshot framing. Tests use actual public clients and Chrome, not service-role UI access.

## Reproduce

From repository root, with Docker, Supabase CLI, Chrome and the Playwright module available:

```sh
SLICE1B_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
SLICE1B_PLAYWRIGHT_MODULE=/Users/chenyuting/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs \
SLICE1B_EVIDENCE_OUTPUT=/private/tmp/winwin-responsibility-ui-20261008-final \
bash scripts/verification/verify-winwin-slice-1i-local.sh
```

Local evidence directory: `/private/tmp/winwin-responsibility-ui-20261008-final/`. Key files: `responsibility-ui-browser.log`, `responsibility-ui-desktop.png`, `responsibility-ui-mobile.png`, and reassignment adapter/security/consistency/race logs. Temporary evidence is not a durable deployment artifact; checked-in harness and this report preserve reproducibility.

## Limits

UI uses existing server authority and requires 1B + 1C + 1H flags; 1H remains false in `.env.example`. Verification wrapper 1I denotes the UI acceptance suite, not a new application flag. Disposable test stacks and servers are cleaned up; existing default-off preview on port 5190 is preserved.

Only explicit ended unfinished cycles are eligible. No active takeover, automatic replacement, grant-revocation interface, complete access-lifecycle integration or Production readiness claim. Next review should approve this default-off UI before choosing broader access-lifecycle work.
