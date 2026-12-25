# WinWin Invitation Proposal 021B Verification

Date: 2026-10-09. Local disposable Supabase only; not Production evidence.

## A. Preflight

Confirmed `codex/winwin-next-development`, HEAD `d595ad140dea3c2c190a75591b50475c196b42c3`, empty staging, exact 001-021A manifest integrity and no conflicting next migration. Inspected the actual 021A profile/terms functions, canonical Identity/Account/Actor bindings, complete-path resolver, immutable tables, issuer provenance, Case-first locking and public RPC conventions. Preserved five pre-existing untracked review documents; no reset, clean, stash, overwrite or discard.

## B. Architecture

One immutable `public.winwin_invitation_proposals` table plus authenticated proposal and exact-recipient read RPCs. No configurable profile registry, trusted service attestation bypass or new delegation engine. The only production write in proposal creation is its proposal row. Proposal evidence is deliberately separate from acceptance, activation, Membership issuance and Relationship formation.

## C. Files Changed

- Migration `20261009110000_winwin_invitation_proposal.sql` and appended manifest entry.
- Five SQL files in `supabase/tests/winwin-invitation-proposal`: fixture, security, consistency, upgrade snapshot/observation.
- Proposal verification wrapper and narrow existing Slice 1B harness extension for upgrade/fresh runs and public-client tests.
- `app/integration/invitationProposal.local.ts` and its dedicated Vitest config (tests only, no frontend implementation).
- V1 contract, this report, current project status and verification index.

## D. Migration Details

021B is additive manifest entry 22, timestamp 20261009110000. Final SHA-256: `2eecc6b680b7a422c80b6a797894f7d3c289c884df3eaa58c025119cd908069e`. Single transaction; one new table, index/constraints/immutable trigger, two controlled RPCs/comments/ACL. Migrations 001-021A are unchanged. No remote migration or deployment.

## E. Proposal Authorization

Source: migration lines 59-88. Requires auth.uid, current selected Identity ownership, existing Auth user/live Supabase account-link and exact Case. Case-first locks align with existing canonical commands; key lock precedes final server clock and full resolver revalidation. Existing `resolve_action_path` (013, lines 118-148) joins active Membership, exact Relationship/Grant, current half-open periods, activated lifecycle and same-Grant ACCESS_INVITE/CASE. Fixed 021A validator then enforces only BASIC_COLLABORATOR/1. There is no requirement to possess each offered worker capability: the approved narrow invitation-safe rule is not arbitrary delegation.

Real SQL tests deny missing permission, spoofing, wrong Case, revoked Member/Grant, ended Relationship/Account path, database-time expired authority and split ACCESS_INVITE/RECORD versus another Grant's CASE scope. Real Auth/public-client tests deny impersonation and unauthorized replay.

## F. Recipient Binding

Source: lines 91-97, 136-142. Existing exact recipient UUID must have a live canonical Identity/Actor/Account path and existing Auth account. No display-name/email/phone/code inference, directory or Identity bootstrap. Recipient need not already have Membership in the target Case. Exact recipient ownership is independently required for reads; spoofing, wrong recipient, proposer-only and other participants deny.

Runtime tests cover nonexistent/unbound UUIDs, invalid email-as-UUID, unsupported email arguments, ended recipient binding, recipient durable reads and wrong-account selectors. Upstream secure provisioning/discovery of a known UUID is not implemented here; unknown identities fail closed rather than bootstrap.

## G. Immutable Terms

Source: table lines 3-37, validator call line 98 and immutable write lines 122-129. Reuses 021A without a second capability definition. Stores canonical profile/version/exact expansion/hash, Case/recipient/type/normalized purpose/requested periods/explicit expiration and terms fingerprint. Row binds invitation ID and proposer Identity/Membership; proposal fingerprint binds those terms, authenticated account-link, canonical proof IDs and server time. Terms JSON timestamps are canonical epoch values, as defined by 021A; typed timestamp columns remain available for future stateful checks.

Actual owner UPDATE/DELETE trigger tests reject alteration. Direct application/executor table access is denied. Database owner DDL remains outside the application-role boundary. No arbitrary edit or acceptance RPC exists.

## H. Validity

Source: lines 98-101, 113-121. 021A rejects malformed/ambiguous bounds and enforces `[valid_from, valid_until)`; no defaults or shortening. New proposal expiry must be future; bounded requested participation cannot already have ended. Future-start terms remain proposals only.

Conservative fresh-creation ceiling is the selected authority path intersection: start cannot predate its latest lower bound; finite Member/Relationship/Grant upper bound caps requested upper and expiry. Unbounded requested upper is denied under a bounded context. No automatic extension of recipient Membership. The existing resolver selects one path; no search for a wider alternative is added. This can conservatively deny some requests. Runtime checks cover bounded ceiling, lower-bound rejection and future-start/no-authority behavior.

## I. Idempotency

Source: unique key line 21; lock/revalidation lines 81-88; receipt branch lines 102-112. Collision scope is exact account-link generation + proposer Identity + key across Cases. Canonical request digest binds proposer, Case, recipient and terms hash. Changed payload conflicts; equivalent tuple order returns the original proposal. Original proposer Membership generation must still match the current proof. Current authorization and recipient binding are rechecked before lookup.

Replay returns immutable historical evidence, not renewed formation. A replacement current Grant within the same Membership can return the old proposal without reinterpreting old lower bounds or replacing original proof. Expired terms can be returned as an authorized historical receipt, never renewed. New expired proposals fail; future acceptance must independently reject expiry. Runtime SQL specifically covers replacement-Grant replay and cross-Case key collision. Two real Auth/public-client sessions submit concurrently and return the same server ID/time/fingerprints; consistency verifies exactly one persisted row.

## J. Recipient Disclosure

Source: recipient RPC lines 132-147. Exactly eight response keys: invitation ID, opaque Case ID, server proposal time, canonical terms, proposal hash, inviter Identity/display name and fixed read-surface disclosure. No proposer Membership, account-link, authorization Grant/Relationship IDs, care metadata, Grant inventory or private proofs. Display name is presentation only, never recipient identification evidence.

Disclosure states that separately authorized acceptance may enable existing CASE_SHARED records, Actions and responsibility history, not assigned-only access. Real recipient reads persist across a fresh session. Protected synthetic Case-shared record and Action are positively visible to A but invisible to the invited C; history and Case discovery remain denied/empty. Direct Case/Grant/audit/proposal reads remain denied. Minimum Case participation context is intentionally only the exact Case UUID, not medical/person metadata.

## K. Proposal Evidence

Immutable row and composite FKs preserve exact Account/Actor link, proposer Identity/Member, recipient Identity, Case and authorization Grant/Relationship. `proposed_at` comes from server clock after waits. `terms_hash` identifies canonical terms; `proposal_hash` binds proposal identity/time/full evidence. Consistency verifies attribution and recomputes the evidence hash. These are content fingerprints and server-generated proposal evidence, not recipient signatures, consent or effective authority proofs for later acceptance.

## L. Security

No public direct-table privileges, forced policy-free RLS, immutable trigger, fixed empty search_path SECURITY DEFINER RPCs, explicit EXECUTE only to authenticated. Actual anon/service_role RPC calls and all anon/authenticated/service_role direct-table attempts deny. The proposal RPC never writes Membership, Relationship, Grant, assignment, activity or lifecycle facts. This is confirmed by actual before/after hashes of every existing public WinWin table after persisted public-client submissions, not merely by static inspection.

## M. Tests

Final migration execution: PASS on both the upgrade path and fresh current-021B schema, each with successful disposable-stack cleanup (exit 0).

- 22-file ordered SHA-256 manifest; shell syntax for changed harness/wrapper: PASS.
- New real SQL security suite: 23 retained grouped assertions, including 17 malformed/unsupported terms, exact binding, ownership, immutable trigger, roles, scope stitching, cross-Case key scope, formation bounds and replacement-Grant replay. A successful inner replay assertion is rolled back with its test savepoint and summarized by the retained group; not counted twice.
- Five real public-client tests: authenticated concurrency/stable replay, unauthorized replay, invalid terms/selectors, exact durable disclosure, protected read isolation/direct access: PASS.
- Real consistency: exactly one durable attributed proposal and all prior WinWin rows unchanged: PASS.
- TypeScript typecheck, 443/443 unit tests (40 files), production build (192 modules): PASS. Expected offline-test stderr is not a suite failure.

## N. Regression

Final upgrade wrapper actually executes 018-to-019 Membership provenance preservation/security/two-session issuance; existing 27 Slice 1B-H public-client tests; responsibility SQL/security/consistency/races; 019-to-020 preservation; Membership security/five public-client tests/four observed-lock races; 020-to-021A preservation and 15-group 021A tests; then 021A-to-021B preservation/new tests. All PASS with cleanup exit 0.

An earlier fresh 021B run passed existing 32 clients, 021A tests and initial 17-group proposal checks. An earlier full desktop/mobile Chrome 155 run passed existing browser regression (Prototype/flags, account cleanup, offline failures, retry/reload and all responsibility stages) and upgrade/proposal tests before the final receipt-boundary refinement. Browser steps execute unchanged existing migrations before 021B; no invitation UI was added or browser-tested. Final migration/23-group SQL and added unauthorized replay checks are evidenced by the final upgrade run, not retroactively attributed to the earlier run.

Final fresh repeat applies the complete final 22-file manifest and passes all current 23-group proposal SQL, five proposal clients, 15-group 021A SQL, existing 32 lifecycle/Membership clients, security/consistency and all races. The final consistency test also explicitly verifies the original account-link/Relationship and full persisted canonical terms. Cleanup exit 0. Existing harness output still says 'fresh 020'; the actual boot uses the complete 22-file current-021B manifest, not 020.

Not executed/claimed: invitation acceptance, materialization, invitation frontend or Production security verification. Static architecture conclusions above are source evidence; PASS labels refer to actual database/Auth/client/tool runs within the stated scope.

## O. Upgrade Preservation

Actual exact-021A rich historical snapshot compares every prior public WinWin table, every old WinWin/private function body/owner/ACL and relation ACL/RLS flags after 021B application. All unchanged; exactly one new empty proposal table at upgrade, no inferred proposals or authority. After provisioning isolated test fixtures, a separate all-domain-row snapshot survives real persisted proposal submissions unchanged. This covers existing Memberships, Relationships, Grants, provenance, responsibility cycles/transitions/history/audit and active projections.

Evidence directories:

- Final upgrade: `/private/tmp/winwin-proposal-20261009-final-upgrade` (final migration hash, current SQL/public tests).
- Final fresh: `/private/tmp/winwin-proposal-20261009-final-fresh` (final migration and all current tests PASS).
- Earlier full browser/upgrade run: `/private/tmp/winwin-proposal-20261009-upgrade`.
- Earlier fresh run: `/private/tmp/winwin-proposal-20261009-fresh`.

All testing uses disposable local stacks, not the workspace's Production database. All four disposable runs completed and their stacks stopped without backup.

## P. Documentation

Contract: `docs/winwin/WINWIN_INVITATION_PROPOSAL_CONTRACT_V1.md`. This report records implemented/source-supported, actually tested and future behavior separately, including replay/expiry, conservative path selection and minimal disclosure limitations. Current status and verification index are updated only after final gates pass.

## Q. Git State

Baseline remains d595ad1 until the approved single local 021B commit. Stage only the 15 listed implementation/test/harness/documentation files after all gates pass. The five original review files remain untracked/unstaged. Final commit hash is reported in the completion response to avoid a self-referential report hash. No push, merge, tag, deploy or production migration.

## R. Remaining Dependencies

No acceptance/consent or materialization implemented. A later separately approved atomic workflow must authenticate the exact recipient, revalidate current proposer authority/profile/availability/fingerprints and formation bounds, resolve eligible existing Membership reuse/collisions without extension or provenance rewrite, and persist distinct consent/formation/Grant facts atomically. Historical proposal receipt alone is never sufficient. Termination/expiry worker, leave, credential verification, SELF/bootstrap, new read scopes, frontend and Production deployment remain excluded.

## S. Decision Gate

COMPLETE — 021B PROPOSAL. Final migration integrity, authorized proposal, unauthorized denial, exact recipient binding, immutable terms, actual concurrency/idempotency, no materialization, upgrade preservation and relevant regression gates pass. No acceptance or Production readiness approval is implied.
