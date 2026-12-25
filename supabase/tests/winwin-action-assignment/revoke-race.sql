\set ON_ERROR_STOP on
BEGIN;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
-- Test-only bounded hold: the competing create must wait on this exact Grant row.
SELECT pg_sleep(2);
COMMIT;
