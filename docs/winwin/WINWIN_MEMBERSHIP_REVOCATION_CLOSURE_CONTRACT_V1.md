# Membership Revocation And Responsibility Closure Contract V1

Date: 2026-10-08. Approved baseline: `1ce226727b248f0c1bab24176a28ad9bcacd8f0a`. Backend-only original-issuer authority slice; no UI or deployment.

## Authority Boundary

`winwin_revoke_membership(selected_identity, case, membership, idempotency_key)` first proves authenticated Account/Actor ownership of the selected Identity via the existing primitive. It locks Case, account links, Identity bindings, same-Case Memberships/Relationships/Grants, then target Membership, in the existing stable order. It re-proves account ownership and a complete current `ACCESS_REVOKE + CASE` path at server time after lock waits. The successful path's Membership must equal the recorded original issuer Membership and selected Identity must equal the recorded issuer Identity.

Issuer evidence is the immutable, typed `winwin_membership_issuances` row established in migration 019. The original issuance's authority proof is historical evidence, not today's permission: current authority must independently succeed. Case creators, admins, role labels, target participants, other valid revokers, and a new Membership of the same issuer Identity cannot substitute for the exact original issuer pair. No second authorization model is introduced.

The RPC accepts no caller-supplied issuer, timestamp, closure list or authority proof. Missing/unavailable provenance, wrong Case, wrong actor or current path failure all return `WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED`, intentionally not a topology oracle. Null inputs return `WINWIN_INVALID_INPUT`; missing authentication returns `WINWIN_UNAUTHENTICATED`. Only authenticated clients execute the public command; direct authority-table ACLs/RLS remain closed, including to service_role.

## Canonical Lifecycle

The legal target states are existing `WAITING_START` and `ACTIVATED`, matching the canonical lifecycle transition rules. Suspended/terminal states and a new key after revocation return `WINWIN_CONFLICT`. Waiting/future Membership can be revoked without activation; zero affected cycles is a valid receipt.

One existing Membership lifecycle `REVOKED` event is appended, with exact issuer, correlation, server time and `ISSUER_REVOKED` reason. Only the target's controlled active-membership projection is removed. Canonical Membership, provenance, prior lifecycle events and all historical work remain immutable; there is no hard delete of Membership or a parallel status column.

The public command writes the existing lifecycle event primitive explicitly under these locks, as the existing Grant command does. It does not call the old private Membership helper because its `statement_timestamp()` event default predates lock waits; a winning transition could otherwise appear later than its closure. The new event, revocation proof and closures share one post-lock `clock_timestamp()`. Existing helper behavior and migrations 001-019 are not rewritten.

## Exact Closure

Selection is by the target Membership's exact assignee Identity/Membership/Case tuple, not assignment issuer, case-wide participation or Identity alone. Completed cycles and cycles with any existing end fact are skipped. `ASSIGNED`, `ACCEPTED`, and `IN_PROGRESS` retain their last stage versions 1/2/3 and acquire the existing irreversible `ACCESS_REVOKED` end fact; no acceptance/start/completion is invented.

Revoking Membership eliminates every authority path using that exact Membership. An alternative Grant cannot preserve those unfinished cycles because it still depends on the revoked Membership. Other Memberships, other participants, completed work, pre-ended cycles and historical assignment/work facts are untouched. Pre-existing gaps on other Memberships are not repaired by this slice.

Migration 020 adds a nullable Membership source to the existing end table. A check requires exactly one source, Grant or Membership; typed FK and trigger bind the Membership source to the exact revocation, participant, stage, transition actor/time/correlation and non-completed cycle. Existing Grant closure rows retain their Grant source. The Grant command only gains an explicit column list for its existing end insertion; its authority and semantics do not change.

Each new closure reuses existing Action transition, ordered Case activity, audit and `ACCESS_REVOKE` proof tables. Source Membership is retained through the end fact's typed revocation reference. Existing list/history/command guards already recognize these same end facts, so no UI/RPC-history redesign or second audit system is needed. New access through a different Membership cannot revive an ended cycle.

## Atomicity And Retry

Lifecycle event, projection removal, immutable revocation proof, all closures/events/activity/audits/proofs/counter updates and account-link-scoped receipt are one PostgreSQL transaction. Any failure rolls back all row effects. Global identity sequences may have gaps after rollback, as usual; transactional Case activity counters cannot.

The key binds selected Identity, Case and Membership on the authenticated account link. Same key and same payload replay the original server time and closure count only after current authority and exact issuer are re-proven. Changed payload conflicts. A different key for already revoked Membership conflicts without a new event/effect. There is no silent second revocation or duplicate closure.

Case-first serialization makes public revocation and responsibility transitions linearizable. If revoke wins, the cycle ends and a waiting work transition fails. If completion wins, Membership can still revoke but completed history has no end appended. If issuer authority loss wins, the waiting revoke fails without affecting target Membership. Server time and authority are evaluated after waits, not from frontend state.

## Upgrade And Limits

020 is additive and preserves every existing row of 001-019. The new end-source column is null on historical Grant closures. There is no issuer inference or backfill, no generalized admin fallback, no public enrollment/invitation UX, new notifications, reassignment UX, automatic substitution, Question resolution or Production rollout.

Atomic closure is guaranteed by this public issuer-based command. Existing trusted private maintenance helpers remain privileged operational boundaries and are not a generalized public issuer revoke route; their wider lifecycle/Relationship/natural-expiry closure integration is outside this approved slice. Database-owner tampering is not an untrusted-client threat model. Provenance alone never confers revocation authority.
