# WinWin Canonical Authority Foundation Alignment — Slice 1B

Date: 2026-09-12  
Branch: `codex/foundation-spike-design-correction`  
Decision: `winwin_*` remains the sole canonical authority schema.  
Result: **Canonical authority hardening: PASS**

## A. Migration and files changed

- Additive Migration 010: `20260912090000_winwin_authority_hardening.sql`.
- Exact ordered migration SHA manifest updated from 9 to 10 files.
- Existing v2 structural history assertion updated to expect 001–010; no v2 schema, function, policy, ACL, or data was changed.
- Slice 1A structural, runtime inventory, upgrade snapshot, and local harness were extended for 010.
- Added adversarial, concurrent Membership, populated-009 upgrade, and data-preservation fixtures.

Migrations 001–009 remain byte-unchanged. Migration 010 contains one transaction and no v2 reference, product-domain table, destructive operation, dual-write, Invitation, Care Update, Handoff, Timeline, frontend, or adapter cutover.

## B. ACL hardening result

**PASS.** All table privileges on the 19 WinWin authority tables are revoked from `PUBLIC`, `anon`, `authenticated`, and `service_role`. WinWin sequence privileges are discovered by exact `winwin_%` namespace and revoked from the same roles. Internal/private and trigger functions explicitly revoke client and PUBLIC execute.

Only the three private lifecycle command functions are granted to `service_role`, through `winwin_private`; this schema is not in the Data API exposed-schema list. There is no public WinWin product RPC in this slice and no blanket grant.

Direct probes verify:

- `anon` direct read: denied;
- `authenticated` direct read: denied;
- `authenticated` authority insert: denied;
- PUBLIC/client internal-function execute: absent.

## C. RLS result

**PASS.** All 19 WinWin authority tables use `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. No client policy is introduced, so the baseline is fail closed. Database owner/internal `SECURITY DEFINER` functions remain the explicit maintenance path; clients have neither direct table ACL nor internal function execute.

## D. Authorization helper design

`winwin_private.has_authority` accepts a Logical Identity only as a selector. It derives the current account from `auth.uid()`, requires an active `SUPABASE` account-to-Actor link, re-proves the exact Actor-to-selected-Identity binding, then requires:

1. exact selected Logical Identity and Case;
2. current active Membership projection;
3. database-time-valid Membership;
4. database-time-valid Relationship when required, with latest state `ACTIVATED`;
5. database-time-valid Grant with latest state `ACTIVATED`;
6. requested capability and scope attached to that same `grant_id`.

No role grants implicit capability. Actor, role, validity, or current time is not accepted from the frontend.

There is not yet an application runtime selection mechanism for Logical Identity. A future public boundary may pass the selection, but it must call this proof and must never treat the selected UUID as authority by itself.

## E. Same-Grant proof result

**PASS.** Adversarial fixture places `RECORD_VIEW` on Grant A and `CASE` scope on Grant B; authorization returns false. Adding the scope to Grant A produces a valid proof. SQL joins capability and scope through the same Grant row and exact Membership/Relationship/Case path.

## F. Membership uniqueness result

**PASS.** `winwin_active_memberships` is a controlled current-state projection with `UNIQUE(identity_id, case_id)`. Activation takes a transaction-scoped advisory lock over the Identity/Case pair before inserting the projection.

- Sequential duplicate active lifecycle: denied.
- Simultaneous activation of two Membership rows: exactly one succeeds and exactly one event remains.
- Terminal command removes only the projection, preserving the immutable Membership row.
- Rejoin uses a distinct Membership lifecycle row.
- A projection made stale by `valid_until` is removed under the same lock, allowing legitimate rejoin without deleting history.
- Existing 009 lifecycle history is projected transactionally; ambiguous duplicate active paths abort Migration 010 rather than choosing silently.

## G. Lifecycle idempotency result

**PASS.** `winwin_lifecycle_command_receipts` uses `(resource_kind, lifecycle_id, operation_key)` as its uniqueness boundary and stores correlation ID, a server-computed SHA-256 semantic request hash, result event ID, and completion time.

- Same key and same payload returns the original event ID.
- Replay creates no second event or receipt.
- Same key and conflicting payload raises `WINWIN_IDEMPOTENCY_CONFLICT`.
- Membership, Relationship, and Grant replay paths are tested.
- Resource-row locking and receipt insertion occur in one transaction.

## H. Lifecycle ordering result

**PASS.** Ordering is based on append-only `event_order`, not client time. Controlled functions implement:

- Membership: initial `WAITING_START`/`ACTIVATED`; waiting may activate or terminate; active may terminate; terminal cannot reactivate.
- Relationship: initial `ACTIVATED`; active may suspend/end; terminal cannot reactivate.
- Grant: initial `ACTIVATED`; active may suspend/revoke/expire/end; terminal cannot reactivate.

Database time also rejects expired Membership, Relationship, and Grant proof paths. Rejoin/re-establishment requires a new lifecycle instance.

## I. Adversarial test results

All requested cases pass:

- anon/authenticated direct reads denied;
- authenticated direct authority writes denied;
- PUBLIC cannot execute internal functions;
- cross-Grant stitching denied;
- revoked Membership and Grant denied;
- expired Membership, Relationship, and Grant denied;
- wrong Identity and Case denied;
- sequential and concurrent duplicate active Membership denied safely;
- lifecycle replay deterministic;
- conflicting idempotency payload denied;
- illegal terminal-to-active transitions denied;
- terminated history preserved;
- rejoin creates a distinct lifecycle instance.

## J. Fresh migration result

**PASS.** A clean local Supabase database applied 001–010. Exact ordered filename and SHA manifest passed. WinWin structural, ACL, owner, RLS, adversarial, concurrency, runtime inventory, and transaction-failure probes passed.

## K. Upgrade-path result

**PASS.** A database at 001–009 was populated with synthetic v2 data and synthetic WinWin Membership history, then upgraded with 010.

- Existing 009 WinWin base-table data snapshot: unchanged.
- One latest-`ACTIVATED` Membership projected active.
- One later-`REVOKED` Membership not projected.
- Historical rows/events preserved.
- No synthetic lifecycle command receipt created for pre-010 events.

## L. v2 regression result

**PASS.** Existing v2 access/security suite reports `PASS|69`; identity/grant alignment reports `PASS|35`. Before/after canonical snapshots of v2 rows, functions, policies, table ACL, and RLS are identical. Synthetic inventory remains cases 3, invitations 5, memberships 3, grants 3, and access events 18, with zero duplicate or ambiguous v2 authority paths.

## M. Known gaps

1. Product read policies intentionally do not exist; all client reads remain denied.
2. No public authority mutation RPC exists; only private service lifecycle primitives are present.
3. Application-level Logical Identity selection is not implemented. The helper contract validates a selection but no adapter uses it.
4. Pre-010 lifecycle events have no command receipt and cannot retroactively provide replay semantics; their history is preserved and new commands use receipts.
5. Natural time expiry fails closed in authorization immediately, but does not append an `EXPIRED` event automatically. A future controlled maintenance/command path must record that lifecycle fact when required.
6. Only isolated local environments were validated; no linked staging or production database was modified or inventoried.

## N. Rollback evidence

**PASS.** Migration 010 is a single transaction. An intentional transaction failure after creating a probe object leaves no partial schema. Ambiguous active-state projection would violate uniqueness and roll back the entire migration. Fixtures use rollback or disposable stacks, which stop with `--no-backup`.

After deployment, rollback direction is forward-fix. Migration 010 should not be routinely rolled back by dropping authority objects because receipts and projections may contain post-deployment security state.

## O. Recommendation for Slice 1C

Keep Slice 1C design-only until separately approved. Recommended subject: define the controlled account/Logical-Identity selection and authority bootstrap boundary required before secure Invitation can materialize Membership, Relationship, Grant, mappings, lifecycle events, receipts, and audit evidence atomically.

Do not add Invitation or product-domain records until that boundary has a reviewed issuer proof, recipient proof, transaction contract, RLS policy plan, and failure/replay model.

**Slice 1C implementation authorized: NO**
