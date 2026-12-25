# Membership Issuance Provenance Contract V1

Date: 2026-10-08. Scope: prospective immutable issuer provenance for trusted Membership provisioning. This is a prerequisite, not the Membership-revocation slice or a public enrollment workflow.

## Trust Boundary

`winwin_private.create_membership_with_issuer(issuer_identity, issuer_membership, case, target_identity, valid_from, valid_until, operation_key)` is executable only by `service_role` in the private schema. The trusted provisioning caller attests issuer selection; this helper does not authenticate a human or prove account ownership from `auth.uid()`. A future public command must separately prove authenticated Account/Actor/selected-Identity ownership. Never forward untrusted issuer parameters to this helper as an enrollment API.

The helper requires an existing current, complete `ACCESS_INVITE + CASE` path on the exact issuer Membership. It uses the existing resolver, without role/Case-creator exceptions or capability/scope stitching. It locks Case first, then same-Case Memberships, Relationships and Grants in stable order, rechecks authority at server time and checks current authority before idempotent replay. Invalid target Identity, cross-Case issuer context, mismatched issuer Membership and incomplete current paths fail closed.

## Atomic Creation

The helper atomically creates a fresh `DIRECT_GRANT` Membership, one `WAITING_START` lifecycle event, and one `winwin_membership_issuances` row. This row also holds the receipt key/hash, immutable authority Grant/Relationship proof, exact issuer Identity/Membership, correlation, initial event and server issuance time. Membership creation, initial event and issuance use the same server timestamp. Client validity bounds are not issuance time.

There is no caller-selected existing Membership ID or separate attach/backfill helper. Source reference remains null rather than pretending to reference an invitation or Grant. This is trusted direct provisioning only, not invitation acceptance/materialization. `INVITATION` and `MIGRATION` Memberships without explicit provenance remain unsupported by future issuer-only revocation until separately specified.

The helper does not activate Membership, create active-membership projections, create Relationships or Grants, or provide read/work access. Pending Membership does not become an Action candidate. Activation remains a distinct existing trusted lifecycle operation and still obeys its current invariants. Distinct operation keys represent distinct provisioning requests; there is no new enrollment-wide deduplication policy.

## Invariants

- One immutable issuance per new Membership; all issuer fields are non-null.
- Typed foreign keys bind exact Membership/Identity/Case/creation time, exact issuer Membership/Identity/Case, exact initial WAITING_START event/actor/correlation/time, and complete authority Grant path.
- Same issuer Identity/Membership/key plus same request returns the original Membership and server issuance time; changed payload conflicts. Epoch-based validity hashing is independent of session TimeZone.
- Case locking serializes concurrent same-key requests. Creation/event/proof/receipt roll back together on failure.
- New table forces RLS, grants no direct PUBLIC/anon/authenticated/service-role table privileges, and rejects UPDATE/DELETE. The helper has SECURITY DEFINER and a fixed empty search path.
- Database-owner maintenance remains a trusted boundary, not an untrusted client API; owner-level tampering is not prevented by application RLS.

## Legacy And Rollout

Migration 019 is additive; migrations 001-018 remain byte-identical. Existing Memberships, Grants, lifecycle events and Action history are not rewritten. There is no issuer inference from `source_reference_id`, activation actors, Grant issuers, Case creators or role labels. Absence of `winwin_membership_issuances` means issuer unknown, not permission to revoke.

No public provenance getter, UI, new feature flag, Membership revoke RPC, responsibility-cycle closure, automatic substitution, access-lifecycle expiry worker, remote migration or Production deployment is added here. The future revoke slice must separately integrate this provenance with current `ACCESS_REVOKE + CASE`, account ownership, exact issuer matching, irreversible end facts and concurrency/retry safeguards; provenance alone confers no revocation authority.
