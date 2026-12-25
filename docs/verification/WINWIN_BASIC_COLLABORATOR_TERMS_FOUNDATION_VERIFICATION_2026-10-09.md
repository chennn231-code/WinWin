# WinWin 021A Foundation Verification

Date: 2026-10-09, local disposable PostgreSQL/Supabase only. No Production evidence.

## A. Preflight

Confirmed branch `codex/winwin-next-development`, baseline HEAD `4aa1666bc82b6adea1b95d8a98b9c44cfd72988d`, empty staging, exact migrations 001-020 and frozen hashes before edits. No conflicting 021 or applicable AGENTS.md. Preserved all five existing untracked review documents without staging, modifying or discarding them. No reset, clean or stash.

## B. Architecture Choice

Two fixed private functions, not a configurable registry or new tables. Canonical vocabulary, JSONB and `winwin_private.request_hash` are reused. Neither function queries or changes domain state. This is the smallest versioned definition/structural-validator boundary; no general-purpose IAM, inheritance or delegation engine.

## C. Files Changed

- Additive `supabase/migrations/20261009100000_winwin_basic_collaborator_terms_foundation.sql`.
- Append its hash to `supabase/tests/migration-manifest.sha256`; earlier entries unchanged.
- New `supabase/tests/winwin-basic-collaborator-foundation/{security,upgrade-snapshot,upgrade-observe}.sql`.
- New `scripts/verification/verify-winwin-basic-collaborator-foundation-local.sh` and narrowly extend the existing Slice 1B harness for a final 020-to-021 upgrade.
- New V1 contract and this report; update project status and verification index only.

## D. Migration Details

Migration 021A uses next timestamp 20261009100000, one transaction, additive functions/comments/explicit ACL only. SHA-256: `9b9ae5d38a63388b2624d13ba774b172f24778f76f043997807a102d22440cde`. Migrations 001-020 unchanged. No production migration was applied.

## E. Profile Contract

`winwin_private.basic_collaborator_profile_v1()` returns BASIC_COLLABORATOR, numeric version 1, fixed sorted tuples and an expansion hash binding the identifier, version and tuples. There is no client-editable source of truth.

## F. Exact Capability Expansion

| Capability | Scope |
| --- | --- |
| ACTION_ACCEPT | RECORD |
| ACTION_COMPLETE | RECORD |
| ACTION_START | RECORD |
| RECORD_VIEW | RECORD |

No CASE, ACCESS_INVITE, ACCESS_REVOKE, creation, assignment, reassignment or administrative tuple. Actual SQL checks verify exact JSON and existing canonical vocabulary.

## G. Immutability

V1 is fixed source, not editable data. Actual SET ROLE tests prove anon, authenticated and service_role cannot replace, drop or rename these functions. Validator rejects modified expansion, unsupported versions and remapping identifiers. Manifest protects reviewed migration bytes. SQL IMMUTABLE alone is not DDL protection: the database owner remains a trusted administrator outside this guarantee. Future versions must be explicit additive definitions and must not replace V1 or change past accepted terms. No accepted invitation terms exist in this slice.

## H. Terms Validation

Exactly 11 raw keys, strict types, exact expansion/hash, UUID selectors equal expected Case/recipient, trimmed bounded purpose, supported collaborative relationship type and explicit-offset finite time bounds. Canonical ordering, UUID values and epoch times yield deterministic `terms_hash`; equivalent offsets/order do not change identity. Unknown fields, missing keys, malformed bounds, duplicates and modified expansions fail closed.

The returned hash material is NOT raw reusable input, consent, accepted terms or authority proof. Expected selectors are trusted caller inputs, not ownership proofs. Case/Identity existence, caller authentication, proposer permission, current Membership, credentials, consent and acceptance-time availability require future stateful validation. No assertion that they are already checked.

## I. Validity Semantics

Preserves `[valid_from, valid_until)` and explicit NULL/unbounded upper limit under existing canonical interval conventions. Finite bounded upper limit must exceed lower; invitation expiry cannot exceed bounded upper. No default expiry, clamping, shortening or extension. Expiry may precede a future relationship start. No current-time eligibility check: expired terms can be structurally well formed and future acceptance must reject expiration independently. There is no authority validity change.

## J. Security / ACL / RLS

Private SECURITY DEFINER functions with fixed empty search_path. PUBLIC, anon and authenticated execution denied; actual role calls return 42501. Trusted service_role execution succeeds without authentication because this is pure validation, not a user authorization endpoint. Service cannot alter definitions. No new public RPC/table, capability/scope definition, RLS policy or authority path. Upgrade test compares all old WinWin function bodies/owners/ACLs and relation ACL/RLS flags; existing direct-table denial tests pass.

## K. Upgrade Preservation

Rich historical fixture runs actual issuance, all responsibility stages, revoke, successor and Membership closure before snapshot at exact 020. Actual CLI applies 021. Every public WinWin table row digest, old function body/ACL/owner and relation ACL/RLS matches, with no extra domain table. Observation repeats after terms tests. Memberships, Relationships, Grants, responsibility cycles and provenance remain exact; no effective authority inferred or created.

## L. Test Results

Actually executed and PASS:

- 21-file ordered migration SHA-256 manifest and both shell syntax checks.
- New SQL security suite: 15 grouped assertions, including 26 malformed/unsupported terms and seven hostile expansion cases; role execution/DDL denials and trusted execution. Ran on isolated PG 021 and the real Supabase upgrade stack; enhanced direct-call denial assertions reran on isolated PG 021 and are logged separately.
- Actual 020-to-021 rich-row/function/ACL/RLS comparison, twice.
- Existing canonical foundation invariants: 23 checks on isolated PG 021.
- TypeScript typecheck, 443/443 unit tests in 40 files, production build (192 modules).

## M. Regression Results

Actually executed:

- Approved foundation wrapper: 018-to-019 provenance upgrade/security/two-session idempotency, existing Slice 1B-I SQL/security/consistency/races, 27 public-client tests, browser desktop/mobile regression, 019-to-020 historical upgrade, Membership security/five public-client tests/four observed-lock races, then 020-to-021 preservation/new SQL. PASS, disposable stack cleanup exit 0.
- Fresh current-021 manifest: 27 existing public-client plus five Membership tests, assignment/accept/start/complete/revocation/reassignment security, consistency and races including four Membership races. PASS, cleanup exit 0. No browser run in this fresh repeat. Harness legacy output says 'fresh 020'; it uses the complete 21-file manifest and actually boots 021.
- Original foundation 001-to-010 verifier: correct-baseline structural/ACL/RLS, 23 invariant checks, old v2 regression, activation concurrency/rollback and 009-to-010 history preservation. PASS.

Diagnostic transparency: an exploratory attempt to run the original 001-010 structural test in a bare isolated PG 009-021 context failed because CLI migration-history metadata was absent. That test also requires exactly the historical 001-010 schema, so it is not a 021 structural test. It was not weakened or reported PASS in the wrong context; the original supported-baseline verifier was subsequently executed successfully. New 021 structure is covered separately above. Static source inspection is not called runtime security verification.

Evidence: `/private/tmp/winwin-basic-foundation-20261009-upgrade`, `/private/tmp/winwin-basic-foundation-20261009-fresh` and `/private/var/folders/1d/dxz74rzs1hn7zrqwlg74c1l80000gn/T/winwin-foundation-001-009.ehmLr9/evidence`. Browser PASS concerns unchanged existing workflows before the final 021 application; post-021 behavioral evidence is the fresh SQL/client run, not a claimed new invitation browser test. All disposable stacks and the extra isolated PG container were removed after testing.

## N. Documentation

Contract: `docs/winwin/WINWIN_BASIC_COLLABORATOR_TERMS_FOUNDATION_CONTRACT_V1.md`. This report distinguishes actual tests from source facts and future dependencies. Current status and verification index link to this checkpoint; historical checkpoints remain intact.

## O. Git State

Stage only the listed approved 021A files and create one local commit after successful gates. Commit identity is reported in the completion response (not embedded here to avoid a self-referential hash). Five previous review documents remain untracked and unstaged. No push, merge, tag, remote migration or deploy.

## P. Remaining Dependencies

Not implemented/tested as an invitation workflow: proposal persistence, recipient binding/consent, acceptance-time proposer and recipient authority checks, activation, existing Membership reuse/collision handling, Relationship/Grant materialization and formation provenance. Future stateful work must bind exact V1 terms/hash and enforce effective authority independently. Relationship termination, natural expiry reconciliation, credential verification, SELF/bootstrap, new read scopes and frontend integration remain outside this approval. Next slice requires separate approval; 021A completion is not permission to implement it.

## Q. Decision Gate

COMPLETE — 021A FOUNDATION. Required local implementation/immutability/security/upgrade/regression gates pass. This is not Production readiness or invitation implementation approval.
