\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
SELECT * FROM public.winwin_revoke_grant('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001','e8000000-0000-4000-8000-000000000005',gen_random_uuid());
SELECT pg_sleep(2);
COMMIT;
