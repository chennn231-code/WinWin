# WinWin Ended Action Reassignment Contract V1

Date: 2026-10-08. Scope: explicitly reassign an already ended, unfinished Action to a fresh exact Identity/Membership. Backend commands and typed adapter only; no full reassignment UI, active-cycle takeover, remote migration or Production change.

## Authority and State

The caller must own its selected Identity through the canonical current account/Actor binding and have independent complete `ACTION_REASSIGN + RECORD` and `RECORD_VIEW + RECORD` paths for the CASE_SHARED Action. Original assigner history grants no exception; any other currently authorized Identity may act. The replacement must be one exact active same-Case Identity/Membership with complete current ACCEPT/RECORD and independent VIEW/RECORD paths. Do not infer authority from roles, organization, names, previous participation or combine capability and scope across Grants. The exact old Identity/Membership pair is excluded; a formerly responsible Identity may return in a later distinct cycle when selected and currently eligible.

`winwin_reassign_ended_action(selected_identity, case, action, predecessor_cycle, expected_version, assignee_identity, assignee_membership, idempotency_key)` requires an immutable explicit end fact, expected historical version 1/2/3, no existing successor and no completion anywhere on the Action. Derived gaps without an explicit end are insufficient. Completed Actions cannot reopen; active ASSIGNED/ACCEPTED/IN_PROGRESS cycles cannot be taken over by this command. Existing ACCESS_REVOKED reasons/times are retained, not rewritten as REASSIGNED.

Lock Case, account links, Identity bindings, same-Case Memberships, Relationships, Grants, Action and exact predecessor cycle in stable order, then prove current caller/target paths at server time. Proofs are required before replay. Account-link/key binds Identity/Case/Action/predecessor/version/exact successor participant. Same key returns original successor/version 1/time even after that successor progresses; different keys after success and changed payload conflict. Target discovery is only a hint and is revalidated after locks.

## Immutable Chain and Atomicity

Migration 018 preserves 001-017 byte-identical. Each immutable successor edge has a unique predecessor and unique successor, composite same-Action/Case foreign keys, a typed FK to the predecessor's end and a deferred FK to the new cycle. The edge is inserted before the cycle; its guarded new ID cannot refer to an existing cycle. Case/Action-serialized cycle insertion replaces the original partial unique index, rejecting another unended cycle or an unlinked non-root cycle. These rules preserve one chain and at most one effective leaf without an Action current-assignee/current-cycle pointer.

One fresh ASSIGNED/version-1 cycle, successor edge, ACTION_REASSIGNED event, ordered activity, audit with REASSIGN/read/target-accept/target-read proofs and receipt commit atomically. No extra Care Update or Action is created. Any audit/constraint failure rolls back all new facts and counter changes. Transition uniqueness becomes cycle/event-kind, allowing repeated accepts/starts/completions/revocations/reassignments in distinct cycles; ACTION_CREATED remains unique per Action. Old cycles/events/times remain immutable.

The new exact assignee must Accept, Start and Complete again in order. Old cycle commands remain blocked by their end facts even after permission restoration. The current list selects only the chain leaf; it never combines old acceptance/start facts with a successor. History RPC exposes all cycle participants, assigners, lifecycle times, end reasons and successor links only to current authorized readers. Historical participation grants no read access.

New tables force RLS, deny direct PUBLIC/anon/authenticated/service-role access and reject UPDATE/DELETE. Public RPCs have fixed empty search paths and authenticated-only execution. Private trigger helpers are not directly executable by client roles. The adapter uses existing sanitized errors/timeouts; unknown mutation transport outcomes are retry-safe, with the original key retained by its caller.

## Boundary

Candidate/history/reassignment APIs are not wired to a new UI, route or flag. Existing default-off experimental controls can act on a persisted successor with the same server rules. No optimistic assignment or automatic replacement selection is introduced. Membership/Relationship endings, expiry and legacy private maintenance still require a separately approved explicit-end workflow; active-cycle REASSIGNED endings, relinquish/decline, notifications, history UI and Production upgrade rehearsal remain separate work. Action completion still does not resolve a Question or certify care outcomes.
