\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
DO $$
DECLARE before_count BIGINT;
BEGIN
    SELECT count(*) INTO before_count FROM public.winwin_actions;
    BEGIN
        PERFORM * FROM public.winwin_create_assigned_action(
            'b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001',
            (SELECT v.care_update_version_id FROM public.winwin_care_update_versions v ORDER BY v.published_at LIMIT 1),
            'b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002',
            'Denied racing assignment','Synthetic race',NULL,gen_random_uuid());
        RAISE EXCEPTION 'Expected racing denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        IF SQLERRM <> 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF;
    END;
    IF (SELECT count(*) FROM public.winwin_actions) <> before_count THEN RAISE EXCEPTION 'Race created an Action'; END IF;
    IF EXISTS (SELECT 1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001') WHERE state <> 'NEEDS_REASSIGNMENT') THEN
        RAISE EXCEPTION 'Revoked assignee still projected effective';
    END IF;
END $$;
ROLLBACK;
\echo PASS: concurrent revoke wins; waiting assignment revalidates and denies; historical Actions show gap
