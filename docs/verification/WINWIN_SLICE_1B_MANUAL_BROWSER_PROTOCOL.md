# WinWin Slice 1B Manual Browser Verification Protocol

Status: non-Production verification procedure. A result may be recorded as PASS only after every applicable step is performed against a disposable Supabase environment with the approved A/B/C fixture. Do not use Production accounts or care data.

## Setup

1. Start a disposable Supabase stack containing frozen migrations 001–012.
2. Seed three synthetic accounts and authority paths: A can view and publish to the target Case; B can view the same Case but cannot publish; C has no authority path to the target Case.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to that disposable stack. Never use a service-role key in the browser.
4. Set `VITE_ENABLE_WINWIN_SLICE_1B=true`, start the app, and open `/experimental/care-updates` in a clean browser profile.

## Environment and presentation boundary

1. With the feature flag absent or false, confirm the route shows the environment-disabled state and does not initialize the Slice 1B Supabase module.
2. Enable the flag and confirm the page is visibly labelled `Experimental / Non-Production`.
3. Confirm `/v2/prototype` still opens the frozen Prototype independently.

## Account A

1. Sign in as A and confirm the selector contains only contexts returned by discovery.
2. Select the target context and confirm its persisted CareNeed labels and current Care Updates load from the backend.
3. Publish one synthetic Care Update. During submission, confirm the button is disabled and no duplicate request can be initiated.
4. Confirm success is followed by a backend refetch; do not accept a UI-only appended result as evidence.
5. Reload the page (or open a fresh client session), sign in if required, rediscover the context, and confirm the same persisted update is returned.
6. Sign out and confirm A's context, CareNeeds, updates, form values, messages, and retry state are no longer rendered.

## Account B

1. Sign in as B independently and confirm no A-scoped UI state appears before B's discovery completes.
2. Confirm B discovers the shared target Case and reads A's persisted Care Update.
3. Confirm the UI is read-only when discovery reports no publish capability.
4. Using the verification harness (not a normal UI affordance), call the frozen publish RPC as B and confirm the server returns the safe non-enumerating denial and creates no row.
5. Sign out and confirm all B-scoped state clears.

## Account C and attack path

1. Sign in as C independently and confirm target Case identifiers are absent from discovery.
   The checked-in fixture gives C read-only access to a separate Case, so the expected browser view is that separate Case with neutral empty content, rather than zero authorized contexts.
2. Confirm the no-authorized-context state does not claim that no global Case or record exists.
3. Using the verification harness only, attempt publication with the test-known target Identity/Case identifiers.
4. Confirm the backend safely denies the call and creates no Care Update, version, or receipt.

## Failure and privacy checks

1. Stop or isolate the disposable Supabase endpoint and confirm reads/publishes show a safe generic or retry-safe message; no Prototype/Demo data may appear.
2. For an uncertain publication response, retry identical content and confirm the same idempotency key is used; change a semantic field and confirm a new key is generated.
3. Inspect application diagnostics, network-visible application messages, local storage, and session storage. Confirm application diagnostics and retry storage contain no raw SQL/Postgres errors, credentials, authority topology, or Care Update content. Supabase's normal auth session and intentional authorized RPC requests/responses are separate from diagnostic/retry storage. Session retry storage may contain only the account binding, idempotency key, canonical request digest, and attempt status; sign-out must remove it.
4. Confirm neutral empty wording: `目前沒有可顯示的照顧變化`.

## Evidence record

Record the disposable environment identifier, migration hashes, test account labels (not credentials), timestamps, observed RPC outcomes, final row cardinalities, browser/app version, and reviewer. Mark any unperformed step as BLOCKED or NOT RUN; never infer PASS from unit tests.

## Automated browser equivalent

`app/integration/slice1b.browser.mjs` performs the browser flows against the same disposable A/B/C fixture. Set `SLICE1B_PLAYWRIGHT_MODULE` to the absolute Playwright module entry, optionally `SLICE1B_BROWSER_EXECUTABLE` to an installed Chrome executable, and `SLICE1B_EVIDENCE_OUTPUT` to a local evidence directory when invoking `scripts/verification/verify-winwin-slice-1b-local.sh`. No credentials are written to evidence files. The adapter publishes one update; browser publication and committed-response-loss retry add two, so final cardinality must be `3|3|3`. Servers, browser, and disposable stack are stopped on completion.
