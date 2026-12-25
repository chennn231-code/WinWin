# WinWin Exact Action Start Contract V1

Date: 2026-10-08. Scope: local `ACCEPTED -> IN_PROGRESS` transition. No remote or Production deployment.

## Authority and State

Only the exact assigned Identity + Membership that accepted the effective non-ended cycle may start. The authenticated account must still own that Identity through its current account/Actor link and binding. A different participant with `ACTION_START` cannot start on behalf of the assignee.

Start requires a current complete `ACTION_START + RECORD` Grant, exact active Membership and Relationship, and an independently complete `RECORD_VIEW + RECORD` path for the CASE_SHARED Action. No role shortcut or scope/capability stitching is permitted. The historical acceptance does not grant present authority; conversely, an accepted assignee with a new complete START/read path need not retain the old ACCEPT capability.

`winwin_start_action(selected_identity, case, action, cycle, expected_version, idempotency_key)` receives only selectors and concurrency metadata, never client starter, Membership proof, state or timestamp. It requires effective version 2 and a persisted acceptance for that cycle. ASSIGNED cannot skip acceptance; a wrong cycle, hidden participant, stale version, already-started state or revoked path is rejected safely.

## Persistence and Ordering

Additive migration 015 leaves migrations 001-014 byte-identical. Immutable `winwin_action_starts` is keyed by cycle and references both its acceptance and exact cycle/assignee tuple. It derives effective state/version `IN_PROGRESS/3`; base assignment and acceptance remain untouched. This is not a duplicate mutable Action state/assignee pointer. Future completion must compare the effective version, not base assignment version 1.

Case, account links, Identity bindings, Memberships, Relationships, Grants, Action and cycle are locked in the established stable order. Authority is re-proved at one server time after acquiring locks, before either mutation or receipt replay. A winning concurrent revocation therefore excludes a waiting start.

Start + one STARTED transition + one ordered activity + one audit + START/read Grant proofs + one account-link-scoped receipt commit atomically. Failures roll back the whole chain and activity counter. Tables force fail-closed RLS, deny direct client/service-role access, and reject UPDATE/DELETE. Only authenticated callers may execute the public fixed-search-path RPC.

The operation key binds selected Identity, Case, Action, cycle and expected version. Same-key retries return the original exact starter/time/version; changed payload or a distinct operation after start conflicts. Current permission and non-ended cycle are checked before replay, so receipts cannot resurrect invalid authority.

## Application Projection

Authorized viewers receive stored acceptance and start participant/time, effective version, and server-derived `can_start`. Read authority remains independent of historical participation. After current start/read paths become invalid, projection derives `NEEDS_REASSIGNMENT` while preserving historical acceptance/start facts. Atomic cycle-ending on revocation is still outside this slice.

The supported-stage continuity projection requires ACCEPT/read before acceptance, ACCEPT or START plus read while accepted, and START/read while in progress. The start command and `can_start` specifically require START/read; retaining ACCEPT alone never permits starting. This preserves prior accepted projections without falsely rejecting a valid replacement START path.

Controls require flags 1B/1C/1D/1E; all default false. `can_start` is a UI hint, never authority. Accept/start share the same guarded transition-button behavior: synchronous double-click guard, no optimistic state, backend refetch, sanitized errors and no stale response updates after unmount/account change.

Start retries use a distinct account/Identity/Case/Action/cycle-scoped session key with only opaque operation key and expected version 2. Response loss can be retried after reload even if the server already says IN_PROGRESS. Definitive rejection clears pending metadata and refreshes; logout clears accept/start retry metadata. No care text, profile names, credentials or grant claims are stored.

Start means processing has begun, not completed care or guaranteed service delivery. Completion, reassign, relinquish, full revocation/cycle-end integration and Production deployment remain separate work.
