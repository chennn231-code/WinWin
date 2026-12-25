# WinWin Action Creation and Initial Assignment Contract V1

Date: 2026-10-07. Scope authorized in the current session: isolated local implementation and verification of Action creation plus initial assignment. No remote/Production deployment.

## Scope

From a published Care Update version in an authorized Case, create one Action and one exact Identity + Membership Responsibility Cycle in `ASSIGNED`. Assignment never implies Acceptance. No standalone assignment, reassign, accept, start, complete, Question, notification, or cursor command is added.

The implementation follows the final vocabulary and same-Grant decisions in `WINWIN_PRODUCT_AUTHORIZATION_WORKFLOW_DECISIONS_V1.md` and the atomic command/lock/audit model in `WINWIN_IA3_BACKEND_PERSISTENCE_IMPLEMENTATION_PLAN_V1.md`.

## Authority and visibility

- Authenticated account must prove its selected Identity through the canonical current account/Actor and Identity binding.
- Creation requires one complete current Grant containing BOTH `ACTION_CREATE` and `ACTION_ASSIGN` plus `CASE` scope. Separate partial Grants cannot be combined.
- Linked-source read requires an independently complete `RECORD_VIEW + RECORD` Grant and the source version's `CASE_SHARED` visibility in the same Case. Mutation/read Grants may differ.
- Candidate must have the exact current same-Case Membership, valid Relationship and Grant with `ACTION_ACCEPT + RECORD`; an independently complete `RECORD_VIEW + RECORD` path must allow the CASE_SHARED work/source to be read. These are distinct decisions; each stays within one Grant.
- Candidate selection is not proof. The create command revalidates every path at database time after locking. Cross-Case, expired, revoked, stale Membership and role-valued selections fail with a non-enumerating denial.
- New Actions use `CASE_SHARED`, matching this source slice. Action list projections require current `RECORD_VIEW + RECORD`, never historical participation alone.
- Current responsibility is derived from the sole non-ended cycle; no mutable Action assignee, state, or cycle pointer exists.
- If that exact assigned Membership no longer has valid accept/read paths, the list derives `NEEDS_REASSIGNMENT` and labels the stored assignee as historical. It does not select a replacement or rewrite assignment. A later controlled lifecycle slice must add atomic cycle-ending/reassignment commands; this slice exposes only a derived gap.

## Display data

Names are display-only, bounded snapshots from the current linked Auth profile's `display_name`, never authorization. Missing names render an explicit unnamed collaborator label plus a short opaque Identity suffix. Candidate responses contain only Identity, exact Membership, bounded name and Relationship label. They contain no account ID, contact, grant topology, other Case, or profile document. The server owns all path and provenance facts.

## Public operations

1. `winwin_list_action_assignees(selected_identity, case, source_version)`: returns minimized current candidates only if caller can read the exact source AND create+assign. Empty results do not disclose hidden existence.
2. `winwin_create_assigned_action(selected_identity, case, source_version, assignee_identity, assignee_membership, title, reason, due_at, idempotency_key)`: server owns creator, exact path/proofs, IDs, state, assigned time, activity ordering and correlation. Returns Action ID, cycle ID and server creation time.
3. `winwin_list_actions(selected_identity, case)`: authorized minimized projection of linked source ID, bounded title/reason/due time, exact current participant/name, cycle ID, server assigned time and derived state.

## Atomicity and ordering

Lock Case, participating account/Identity bindings, then same-Case Membership, Relationship and Grant rows in stable ID order, then source. Revalidate at one database time after locks. Existing lifecycle commands lock their corresponding authority rows, so revoked paths cannot race through this boundary. Each short command takes no browser-held transaction.

Action + first cycle + separate CREATED/ASSIGNED domain events + separate database-ordered Case activity facts + security audit/proof references + command receipt commit together. Audit contains no title, reason, source body, name or credentials. Case-scoped activity allocation is internal; no hidden activity sequence is exposed to clients. A database uniqueness constraint enforces at most one non-ended cycle per Action. All new tables are fail-closed RLS and deny direct client writes; public commands use fixed empty search paths and authenticated-only execute ACLs.

Idempotency is account-link + operation key, bound to normalized selected Identity/Case/source/target/title/reason/due payload. Identical concurrent retries return the original result; changed payload returns `WINWIN_CONFLICT`. Proofs are checked again before replay. Any event/audit/receipt failure rolls back every write. Unknown response retries retain only account/key/digest/status in session retry storage, using a separate key from Care Update publication.

## Acceptance evidence

Verify A creates and assigns B; B reads `ASSIGNED` but has no create authority; C cannot discover/read/create against the target Case. Check split mutation Grants, revoked/expired/stale candidates, mismatched source Case, exact Membership FKs, direct read/write denial, immutable facts, event/audit failure rollback, concurrent identical keys, conflicting keys, and database cardinalities. Browser checks include double-submit prevention, backend refetch, full reload, uncertain committed-response retry, no eligible candidates, and account-state/retry cleanup. Existing Care Update and frozen Prototype regression checks remain required.
