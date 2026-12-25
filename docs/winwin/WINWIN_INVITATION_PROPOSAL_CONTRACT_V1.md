# Invitation Proposal V1 (021B)

Foundation: BASIC_COLLABORATOR/1 from 021A. This contract establishes proposal evidence only, never acceptance, participation, issuance or effective authority.

## Proposal Architecture

`public.winwin_propose_invitation(selected_identity_id, case_id, recipient_identity_id, terms, idempotency_key)` is an authenticated RPC. Its only durable write is one immutable `winwin_invitation_proposals` row. No service-role-only helper can create proposals by attesting an issuer, and service_role cannot execute these RPCs. SECURITY DEFINER provides controlled table access, not an authorization bypass.

The RPC requires a live Supabase Account/Actor link and current ownership of the selected proposer Identity. It uses the canonical complete-path resolver for current ACCESS_INVITE/CASE under exact Membership/Relationship/Grant/Case, valid half-open intervals and activated lifecycle state. Capability and scope must belong to one Grant. The approved rule authorizes only the existing 021A basic profile, not unrestricted delegation or capability inheritance.

Locks follow the existing Case-first order, then Account links, Identity bindings, Memberships, Relationships and Grants. Server time and full authority validation occur after key-lock waits, before idempotency lookup. This serializes with existing canonical Case-first commands. It does not promise serialization with arbitrary database-owner SQL outside those conventions.

## Recipient Identity

Recipient input is an existing UUID, not an email, display name, phone number, code or bootstrap selector. Proposal creation requires a live canonical Identity-to-Actor binding, live Supabase Account-to-Actor link and existing Auth account. Recipient does not require target-Case Membership. There is no global recipient directory or automatic Identity/Actor creation. Upstream trusted provisioning must already have supplied the exact Identity; guessing names or email is not supported. Missing/non-current binding fails with the same non-disclosing authorization error.

`public.winwin_get_invitation_proposal(selected_identity_id, invitation_id)` requires authenticated ownership of the exact recipient Identity and an existing Auth account. Inviter, other Case participants, a spoofed recipient selector and anonymous clients cannot use this recipient-only surface. It returns only immutable invitation/Case identifiers, proposal timestamp/hash, canonical terms, inviter Identity/display name and a fixed read-surface disclosure. Display name is presentation, not identity proof. It does not return proposer Membership, private Grant/Relationship proof, account-link identifiers, medical context, participant inventories, records, Actions or history. Minimum Case context is an opaque Case UUID; no new Case metadata read scope is introduced.

## Immutable Terms and Evidence

Input uses the exact raw 021A terms contract. No independent capability/profile definition exists here. Purpose must already be normalized (trimmed); ambiguous input is rejected rather than silently rewritten. Canonical terms, four exact tuples/version/expansion hash, exact recipient/Case/type/purpose/periods and terms hash are persisted. Typed validity columns preserve timestamp semantics.

The row binds invitation ID, authenticated account-link generation, proposer Identity/Membership, recipient Identity, Case, server time and the exact authorization Grant/Relationship through canonical foreign keys. `proposal_hash` fingerprints invitation ID, canonical terms, proposer/account/proof attribution and epoch proposal time. `terms_hash` identifies canonical requested terms; neither hash is a cryptographic attestation from the recipient. The row is proposal evidence, not recipient consent, Relationship formation or Membership issuance provenance. No care payload is copied into evidence; purpose remains limited to the necessary terms field.

UPDATE/DELETE is rejected by the existing immutable trigger, including ordinary owner DML. Direct table privileges are revoked from all application/executor roles; forced RLS has no read/write policy. Database administrators remain outside the application threat model. No arbitrary editing, acceptance or lifecycle endpoint is provided.

## Validity and Replay

Requested participation stays `[valid_from, valid_until)`; NULL upper is unbounded only if the selected proposer path is unbounded. Explicit invitation expiry is mandatory. New proposals require nonexpired expiry and, when bounded, a future upper limit. Future participation start is allowed and does not activate anything.

Conservative formation ceiling: requested start must not predate the selected canonical proof path's latest lower bound, and requested upper/expiry must not exceed its earliest finite Membership/Relationship/Grant upper bound. Reject rather than clamp or extend. The existing resolver selects one path; this slice does not search for a more permissive alternative if that path is insufficient. This may conservatively deny a request even when another path has wider bounds. No recipient Membership is extended; its eventual compatibility/reuse remains an acceptance concern.

Key ownership/collision scope is `(account_actor_link_id, proposer_identity_id, operation_key)`, across all Cases. Unique row plus transactional key lock prevents concurrent identical inserts. Request hash binds proposer Identity, Case, recipient and canonical terms hash; changed payload conflicts. Canonically equivalent tuple order/explicit time offsets are the same payload. Replays require current canonical authority, live recipient binding and the original proposer Membership generation before returning the original proposal. A changed Membership generation is denied, not treated as old authority.

An expired proposal can be returned as the same historical receipt to a still-authorized proposer and can remain inspectable by its exact recipient; this neither renews expiry nor grants access. A replacement current Grant within the same Membership can authorize receipt replay without reinterpreting the historical formation bounds or replacing its original proof. Fresh proposal creation still enforces the selected current formation ceiling. New submissions after expiry fail. Read disclosure is not a claim of acceptance eligibility. Separately approved acceptance must check expiry/current authority and unchanged terms atomically.

## Read-Surface Disclosure and Remaining Work

The response explicitly discloses that, after separately authorized acceptance, existing CASE_SHARED records, Actions and responsibility history may be readable and this profile is not assigned-only. Reading proposal terms itself provides no canonical Case/record/Action/history access. No special pre-acceptance Grant or scope is added.

Not implemented: acceptance/consent, active Membership collision/reuse, Relationship/Grant materialization, formation provenance, activation, termination, expiry reconciliation, recipient leave, SELF/bootstrap, credential verification, frontend or production deployment. A later approved atomic workflow must revalidate authenticated proposer/recipient paths, approved profile, immutable fingerprints, availability and complete temporal compatibility. 021B completion does not authorize that workflow.

## Verification Entry Point

Upgrade: `bash scripts/verification/verify-winwin-invitation-proposal-local.sh`.

Fresh current schema: `INVITATION_PROPOSAL_FRESH_VERIFY=true bash scripts/verification/verify-winwin-invitation-proposal-local.sh`.

Both use disposable local Supabase only. The upgrade path executes 021A tests before applying 021B, snapshots old rows/functions/ACL/RLS, and tests proposal security plus real public-client concurrency/disclosure. The fresh path reruns existing lifecycle/Membership and 021A tests under 021B. Existing browser regressions are optional via the established Playwright variables; there is no invitation UI to test. See the dated report for actual evidence and outcomes.
