# WinWin Issuer Grant Revocation Contract V1

Date: 2026-10-08. Approved scope: original issuer revokes one Grant; atomically end affected unfinished responsibility cycles when no alternative complete current path remains. Backend-only; no revoke UI, reassignment, remote migration or Production change.

## Authority

`winwin_revoke_grant(selected_identity, case, grant, idempotency_key)` proves the authenticated account's current Actor/Identity ownership and a complete current `ACCESS_REVOKE + CASE` path. The target's immutable `issued_by_identity_id` and `issued_by_membership_id` must exactly match that Identity and the authority path's Membership. Null issuer fields fail closed; Case creator, role, target participant, or another valid revoker cannot substitute. The RPC does not expose a Grant inventory or accept a caller-supplied issuer, timestamp, affected cycle list or authority proof.

Lock Case first, then caller account links, Identity bindings, same-Case Memberships, Relationships and Grants in stable order, then target Grant and affected Action/cycle rows. Re-prove current authority at server time after authority locks and before replay. Receipt key is account-link scoped and binds selected Identity, Case and target Grant. Same-key replay returns the original server time and closure count; changed payload or a new key after revocation conflicts. Revoking one's sole revoker path means subsequent retries fail current authority, not that revocation is undone.

## Atomic Persistence

Migration 017 leaves 001-016 byte-identical. One immutable revocation fact references the typed Grant lifecycle REVOKED event, exact issuer, account link, server time, correlation and complete pre-revocation authority proof. Every affected unfinished cycle gets one immutable `winwin_responsibility_cycle_ends` fact (`ACCESS_REVOKED`), transition, ordered Case activity and audit/proof. A receipt is stored even when zero cycles end. The entire transaction, including counters, rolls back on any failure.

Only the target Grant's exact grantee Identity/Membership cycles are evaluated. After removing that Grant, a cycle survives only with independently complete current `RECORD_VIEW + RECORD` and the next mutation capability plus RECORD: ASSIGNED requires ACCEPT, ACCEPTED requires START, IN_PROGRESS requires COMPLETE. Each path must use the exact Membership; capability and scope cannot be stitched. Completed and previously ended cycles are skipped. No responsibility is transferred automatically.

End facts retain `ended_after_version` 1/2/3; assignment/acceptance/start stage versions and historical attribution remain unchanged. The list continues exposing the last historical stage version, not an invented acceptance/start/completion version. A separate immutable end fact is an irreversible command guard checked before receipt replay. Ended records project `NEEDS_REASSIGNMENT` with all controls false even after regrant; completed history remains `COMPLETED/4`. This is not a new mutable current-cycle pointer. A future reassignment slice must implement successor-cycle uniqueness and its concurrency contract separately.

All new tables force RLS, revoke direct PUBLIC/anon/authenticated/service-role privileges, and reject UPDATE/DELETE. Only authenticated callers execute the fixed-empty-search-path public command. Historical participation never confers read access; existing list authorization still applies. UI flags remain default false and no revoke UI or new route is introduced.

## Scope Limits

This atomic guarantee applies to the new public issuer Grant-revocation command. Existing private service-role lifecycle helpers remain trusted maintenance tools and do not create these end facts. Membership revocation, Relationship ending, suspension, natural expiry and legacy maintenance revocation still cause derived authorization gaps, not this atomic closure workflow. Do not claim a complete access-governance rollout. No automatic Question resolution, reassignment, reopening of completed records, human usability evidence or Production readiness is established.
