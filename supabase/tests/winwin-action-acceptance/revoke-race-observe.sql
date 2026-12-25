\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
DO $$ DECLARE cycle public.winwin_responsibility_cycles%ROWTYPE; before_count BIGINT; BEGIN
    SELECT * INTO cycle FROM public.winwin_responsibility_cycles c WHERE NOT EXISTS(SELECT 1 FROM public.winwin_action_acceptances x WHERE x.cycle_id=c.cycle_id) ORDER BY c.assigned_at LIMIT 1;
    IF cycle.cycle_id IS NULL THEN RAISE EXCEPTION 'Missing unaccepted race target'; END IF;
    SELECT count(*) INTO before_count FROM public.winwin_action_acceptances;
    BEGIN
        PERFORM public.winwin_accept_action('b2000000-0000-4000-8000-000000000002',cycle.case_id,cycle.action_id,cycle.cycle_id,1,gen_random_uuid());
        RAISE EXCEPTION 'Expected racing denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END;
    IF (SELECT count(*) FROM public.winwin_action_acceptances)<>before_count THEN RAISE EXCEPTION 'Race accepted'; END IF;
END $$;
ROLLBACK;
\echo PASS: waiting acceptance re-proves revoked Grant and commits nothing
