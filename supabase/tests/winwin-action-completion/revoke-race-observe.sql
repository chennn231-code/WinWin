\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
DO $$ DECLARE cycle public.winwin_responsibility_cycles%ROWTYPE; before_count BIGINT; BEGIN
    SELECT * INTO cycle FROM public.winwin_responsibility_cycles c WHERE EXISTS(SELECT 1 FROM public.winwin_action_starts a WHERE a.cycle_id=c.cycle_id) AND NOT EXISTS(SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=c.cycle_id) ORDER BY c.assigned_at LIMIT 1;
    IF cycle.cycle_id IS NULL THEN RAISE EXCEPTION 'Missing unstarted race target'; END IF;
    SELECT count(*) INTO before_count FROM public.winwin_action_completions;
    BEGIN
        PERFORM public.winwin_complete_action('b2000000-0000-4000-8000-000000000002',cycle.case_id,cycle.action_id,cycle.cycle_id,3,gen_random_uuid());
        RAISE EXCEPTION 'Expected racing denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END;
    IF (SELECT count(*) FROM public.winwin_action_completions)<>before_count THEN RAISE EXCEPTION 'Race started an Action'; END IF;
END $$;
ROLLBACK;
\echo PASS: waiting completion re-proves revoked Grant and commits nothing
