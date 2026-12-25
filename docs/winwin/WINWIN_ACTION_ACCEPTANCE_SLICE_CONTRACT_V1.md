# WinWin Exact Action Acceptance Contract V1

Date: 2026-10-08. Authorized scope: local acceptance of an existing assigned Action. No remote or Production deployment.

## Authority

The authenticated account must currently own the selected Identity through the canonical account/Actor link and Identity binding. Only the cycle's exact assigned Identity + Membership may accept. A different participant with an otherwise valid `ACTION_ACCEPT` Grant cannot accept for them.

Acceptance requires one current complete `ACTION_ACCEPT + RECORD` Grant, current exact Membership and Relationship, and an independently complete `RECORD_VIEW + RECORD` path for the CASE_SHARED Action. Scope/capabilities cannot be stitched across Grants. Candidate UI and `can_accept` are hints only. Every command, including receipt replay, re-proves current authority after locks at database time.

## Command and concurrency

`winwin_accept_action(selected_identity, case, action, cycle, expected_version, idempotency_key)` accepts no client accepter, actor, Membership claim, timestamp, state, role, or authority proof. It returns the Action/cycle, server-proven accepter Identity/Membership, server acceptance time, and effective version 2.

Lock Case, account/Identity bindings, same-Case Membership/Relationship/Grant rows in stable order, then exact Action and cycle. Current assignment must be non-ended, match the Action/Case, remain `ASSIGNED`, and have expected effective version 1. A distinct operation after acceptance or a mismatched version returns safe `WINWIN_CONFLICT`; wrong/hidden cycle or participant receives non-enumerating denial. Revocation commands lock the same authority rows, so waiting accepts revalidate and fail after a winning revocation.

Same account-link/key is bound to selected Identity, Case, Action, cycle and expected version. Identical concurrent retries return the same original acceptance, including its server timestamp. Changed payload conflicts. Receipt replay is not a bypass for revoked access or an ended cycle.

## Persistence and projection

Migration 014 adds immutable `winwin_action_acceptances` and acceptance receipts, preserving migrations 001-013 byte-for-byte. Assignment rows remain immutable. Acceptance is an append-only fact owned by the exact cycle, not a second assignee truth or mutable Action status. A composite FK enforces that its accepter matches the cycle's assigned Identity/Membership; a cycle PK allows at most one acceptance.

The effective cycle state/version is derived as `ASSIGNED/1` before that fact and `ACCEPTED/2` after it. This is the slice's append-only realization of the planned compare-and-set transition; the base assignment row remains version 1. Future start/complete/reassign commands must compare the effective projection, not the base assignment version alone. They are not implemented here.

Acceptance + one ACCEPTED domain event + one ordered Case activity event + one audit + two exact Grant proof references + one receipt commit atomically. Failure at audit or any other step rolls everything back, including sequence allocation. Tables force fail-closed RLS, have no direct client/service-role ACLs and reject UPDATE/DELETE. Public RPC execute is authenticated-only with fixed empty search paths.

The authorized list includes accepter Identity/Membership, acceptance time, effective version and `can_accept`, but no account link or grant topology. Other current authorized viewers see the same persisted acceptance on refresh. Loss of the assigned participant's current paths derives `NEEDS_REASSIGNMENT`; acceptance attribution remains historical, never authority. Atomic cycle-ending on revocation remains a future slice.

## Application boundary

Acceptance controls require `VITE_ENABLE_WINWIN_SLICE_1B`, `1C`, and `1D`; all default false. Frozen Prototype routes remain separate.

The button uses a synchronous in-flight guard, no optimistic acceptance, and backend refetch. Session retry metadata contains only an opaque operation key and expected version, under a key scoped to account/Identity/Case/Action/cycle. No care text, names, tokens, or permission claims are stored. A response-lost retry survives reload even if the server already projects ACCEPTED. Definitive denial/conflict clears the pending key and refreshes current state. Logout/account change clears acceptance retry metadata; unmounted or account-invalidated responses cannot populate the next account's UI.

This slice does not implement start, completion, reassignment, decline, notifications, or full revocation/cycle-end integration. Local synthetic engineering evidence is not human usability evidence or Production readiness.
