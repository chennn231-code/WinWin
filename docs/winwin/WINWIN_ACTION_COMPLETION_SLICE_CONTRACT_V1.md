# WinWin Exact Action Completion Contract V1

Date: 2026-10-08. Scope: local `IN_PROGRESS -> COMPLETED`. No remote deployment or Production mutation.

## Authority and Concurrency

Only the exact current assigned Identity + Membership with a persisted acceptance and start for the non-ended cycle may complete. The request account must currently own that selected Identity through its canonical account/Actor link and binding. Completion requires one complete current `ACTION_COMPLETE + RECORD` Grant, valid exact Membership/Relationship, and an independently complete `RECORD_VIEW + RECORD` path for the CASE_SHARED Action. A role or another participant's COMPLETE permission cannot substitute for the exact assignee. Scope/capabilities cannot be stitched across Grants.

`winwin_complete_action(selected_identity, case, action, cycle, expected_version, idempotency_key)` accepts only selectors/concurrency metadata. It receives no client completer, server time, state, actor, Membership proof or grant claim. Effective version must be 3 with a start fact; ASSIGNED and ACCEPTED cannot skip to completion.

Lock Case, account links, Identity bindings, Memberships, Relationships, Grants, Action and exact cycle in the established stable order. Re-prove all authority at database time after locks, including before receipt replay. Same account-link/key binds Identity/Case/Action/cycle/version and returns the original completion exactly; different keys after completion, changed payload and stale version conflict. A winning concurrent revocation causes the waiting completion to deny without writes.

## Persistence and Terminal State

Additive migration 016 preserves 001-015 byte-for-byte. Immutable `winwin_action_completions` has a cycle PK and typed FKs to its start, exact cycle/assignee and transition. It derives effective cycle state/version `COMPLETED/4`; assignment, acceptance and start are unchanged. There is no new mutable Action state or assignee pointer.

Completion, one COMPLETED transition, one ordered Case activity, one audit with COMPLETE/read proof references and one receipt commit atomically. Any failure rolls back the chain and activity counter. Tables force fail-closed RLS, have no direct client/service-role privileges, and reject UPDATE/DELETE. Public commands have fixed empty search paths and authenticated-only execute.

For currently authorized readers, COMPLETED remains terminal even if the historical participant later loses permissions. It must not be relabeled NEEDS_REASSIGNMENT or reopened. Historical participation never grants read access. Unfinished IN_PROGRESS may remain effective with START or COMPLETE plus read; the completion command/control specifically requires COMPLETE/read. A valid replacement COMPLETE/read Grant does not need to retain historical ACCEPT/START capabilities.

## Application Boundary

List projection adds exact completer Identity/Membership, server completed time, version 4 and `can_complete`, without account links or Grant topology. All prior attribution/times remain visible to current authorized readers. `can_complete` is only a hint; the server revalidates.

1B/1C/1D/1E/1F flags must all be enabled for completion controls; all default false. The shared transition button prevents synchronous double submission, uses no optimistic completion, refetches backend state, and ignores late responses after account invalidation/unmount. A separate account/Identity/Case/Action/cycle-scoped retry key stores only opaque operation key and expected version 3. Committed response loss can be retried after reload even if the list already says COMPLETED. Definite denial clears pending metadata/refetches; logout clears transition retry metadata.

Action completion does not resolve a Question, certify care outcomes, or guarantee service delivery. No persistent Question lifecycle is implemented by these Action slices; the existing Prototype's Question state is regression-tested independently. Reassignment, relinquish and atomic cycle-ending on revocation remain separate work. Future revocation commands must never rewrite completed facts.
