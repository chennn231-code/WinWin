# WinWin Canonical Authority Foundation Alignment — Slice 1A

Date: 2026-09-12  
Branch: `codex/foundation-spike-design-correction`  
Scope: validation tooling and evidence only; Migrations 001–009 and runtime authority behavior were not changed.

## Result

**Foundation verification: PARTIAL**

The migration chain is reproducible and non-destructive in isolated local Supabase stacks. Fresh 001–009 and upgrade 001–008 → 009 both pass. Migration 009 preserves the populated legacy v2 data, functions, policies, ACL, and RLS snapshot exactly and creates no implicit `winwin_*` authority facts. The result is not a security PASS because Migration 009 leaves all 17 `winwin_*` tables with RLS disabled and the local Supabase database grants broad table privileges to `anon` and `authenticated` through default schema behavior.

## Reproduction

```sh
scripts/verification/verify-migration-manifest.sh
scripts/verification/verify-winwin-foundation-001-009-local.sh
```

The full harness creates two disposable projects with distinct ports, retains evidence on failure, and stops both without backup. Its preflight-failure path can be checked without starting or changing a database:

```sh
scripts/verification/verify-winwin-foundation-001-009-local.sh --self-test-preflight-failure
```

Expected exit code: `77`.

## Migration integrity

- `supabase/tests/migration-manifest.sha256` is the canonical exact ordered filename and SHA-256 manifest for the nine formal migrations.
- Missing, extra, reordered, or byte-modified formal migrations fail before a database is started.
- The database-side structural fixtures independently require the exact ordered 001–009 rows in `supabase_migrations.schema_migrations`.
- No file under `supabase/migrations/` was modified by Slice 1A.

## Fresh database evidence

- Clean local database applied 001 through 009 successfully.
- Existing v2 access/security suite: `PASS|69`.
- Existing v2 identity/grant alignment suite: `PASS|35`.
- Exact WinWin structure passed: 17 tables, declared primary keys, eight named composite foreign keys, five named unique indexes, 17 enabled lifecycle/immutability triggers, 16 capabilities, `CASE`/`RECORD` scopes, empty fresh grant mappings, consistent owner, and the declared RLS-disabled baseline.
- Invariant rejection tests passed for cross-case relationship, cross-identity relationship, duplicate active identity binding, immutable Membership update, immutable Grant delete, and invalid Membership period.
- Fresh runtime inventory contained zero v2 and WinWin authority rows and zero detected duplicate or ambiguous paths.

## Upgrade-path evidence

- An isolated database was built at 001–008 and populated with the existing synthetic v2 collaboration fixture.
- Before and after Migration 009, canonical snapshots were captured for every v2 row, v2 function definition/attributes, v2 policy, v2 table ACL, and v2 RLS state.
- The before/after diff was empty.
- The retained synthetic inventory after 009 was: v2 cases 3 (2 active), invitations 5 (2 active, 2 terminal), memberships 3 (2 active), grants 3 (2 active), identities 0, access events 18, duplicate membership paths 0, ambiguous authority paths 0.
- All WinWin authority-fact tables remained empty; no cross-schema bridge or implicit authority was created.

## ACL, owner, and RLS inventory

- All 17 WinWin tables are owned consistently by the migration-running database role (`postgres` in the local harness).
- All 17 have RLS disabled and not forced, matching Migration 009's structural baseline.
- Local Supabase default schema grants expose table privileges including read and write operations to `anon` and `authenticated` on all WinWin tables.
- The three WinWin trigger functions also inherit executable ACLs, including PUBLIC/default roles. They are trigger functions rather than approved mutation RPCs, but the ACL is still recorded for hardening review.

This is an inventory PASS but an authorization-readiness **KNOWN GAP**. Migration 009 alone is not a deployable client authorization boundary.

## Known gaps

1. **Client ACL and RLS:** broad `anon`/`authenticated` table privileges coexist with disabled RLS.
2. **Cross-grant capability stitching:** schema permits capability and scope facts on separate grants; future authorization helpers must evaluate both on the same `grant_id`.
3. **Cross-grant scope stitching:** predicate aggregation across grants must be rejected by the future authorization boundary.
4. **Duplicate active Membership:** no lifecycle-aware uniqueness prevents concurrent Membership rows for one Identity and Case.
5. **Duplicate lifecycle event:** no correlation/idempotency uniqueness prevents equivalent duplicate events.
6. **Lifecycle ordering:** event timestamps and transition order are not constrained against creation or prior events.
7. **Deployment coverage:** only reproducible local fresh and synthetic-upgrade environments were available; no linked production/staging database was read.

The fixture records these gaps but does not change the schema.

## Rollback and cleanup evidence

- An intentional exception inside a transaction after creating a probe table left no partial object.
- SQL invariant fixtures run inside `BEGIN`/`ROLLBACK`; the structural fixture removes its temporary harness schema.
- Both Supabase projects are disposable and stopped with `--no-backup`, so synthetic data cannot become persistent authority state.
- Manifest/preflight failure occurs before any Supabase stack is started.
- After 009 has committed, normal rollback is forward-fix only. The harness never drops 009 objects in an upgraded database as a rollback mechanism.

## Slice 1B recommendation

Do not begin Invitation or collaboration domain tables. Prepare a separately reviewed, forward-only authority-hardening slice that:

1. explicitly revokes client table/function privileges and establishes the intended service/RPC boundary;
2. enables and forces RLS with fail-closed policy tests;
3. defines same-Grant capability/scope evaluation;
4. resolves duplicate active Membership and lifecycle idempotency/ordering invariants;
5. reruns this exact fresh and upgrade harness, plus a read-only inventory against each explicitly authorized deployed environment.

**Slice 1B implementation authorized: NO**
