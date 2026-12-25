# Basic Collaborator Terms Foundation V1

Status: implemented by additive Migration 021A, foundation only.

## Fixed Definition

`winwin_private.basic_collaborator_profile_v1()` defines BASIC_COLLABORATOR/1 with exactly ACTION_ACCEPT/RECORD, ACTION_COMPLETE/RECORD, ACTION_START/RECORD and RECORD_VIEW/RECORD. Its expansion hash binds the identifier, version and exact tuples using the existing canonical JSONB request-hash helper. There is no configurable registry, inheritance or arbitrary composition.

Application roles cannot replace, drop or rename the definitions. Database owner DDL is outside this application-role security boundary; SQL IMMUTABLE is an optimizer promise, not owner-proof DDL protection. Migration integrity freezes the reviewed source. Future versions require an explicitly reviewed additive definition; never replace V1 or silently remap accepted terms.

## Raw Terms Contract

`winwin_private.validate_basic_collaborator_terms(case_id, recipient_identity_id, terms)` requires exactly these JSON keys:

- `profile_id`, `profile_version`, `expansion_hash`, `capability_scope_tuples`
- `case_id`, `recipient_identity_id`, `relationship_type`, `purpose`
- `valid_from`, `valid_until`, `expires_at`

Profile identity, numeric version and expansion hash must match V1. Four exact two-key capability/scope objects are required; ordering is normalized and duplicates, omissions and additions are rejected. Selectors must parse as UUIDs and equal the explicit expected selectors. Relationship type is FAMILY, PROFESSIONAL_SERVICE or OTHER, never SELF. Purpose is a trimmed, nonempty string of at most 500 characters. Unknown keys and ambiguous JSON types are rejected.

Times require explicit ISO date/time offsets and at most six fractional digits. Bounds are finite; a bounded upper limit must exceed the lower limit and invitation expiry cannot exceed it. Explicit NULL upper bound is retained as the canonical unbounded interval convention. The interval remains `[valid_from, valid_until)`; no defaults, clamping or authority extensions are performed. Invitation expiry may precede a future relationship start. Expired invitation terms are structurally valid: current-time acceptance eligibility is not decided here.

The returned canonical digest material normalizes UUIDs, tuple order and times to epoch numeric values, preserving NULL upper bounds, and adds `terms_hash`. This output is not raw input, a persisted invitation, accepted terms or consent evidence. Hashes identify content; they are not issuer signatures or authority proofs.

## Security and Future Boundary

Both functions are private, fixed-search-path SECURITY DEFINER functions with EXECUTE only for the trusted service role (and owner), not PUBLIC, anon or authenticated. No public RPC, table, RLS policy, capability definition or effective authority is added. A service caller must not expose this validator as proof of permission.

021A checks structural consistency only. It does not establish selector existence, caller ownership, proposer authority, recipient identity authentication, current Membership validity, consent, credentials, relationship formation, expiry eligibility, activation or materialization. Those require separately approved stateful workflows and acceptance-time authority revalidation. Existing canonical read and exact-assignee mutation enforcement remain unchanged. No UI or invitation workflow is implemented.

## Verification

Run `bash scripts/verification/verify-winwin-basic-collaborator-foundation-local.sh` with Docker and Supabase CLI available. The disposable harness runs existing issuer/lifecycle regressions, snapshots rich 020 state, applies 021, compares all canonical rows and old function/ACL/RLS state, executes new hostile terms/role tests, and compares state again. Browser checks require the existing Playwright environment variables. See the dated verification report for actual execution evidence, fresh-schema regression and limitations.
