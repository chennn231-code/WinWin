\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
DO $$ DECLARE cycle RECORD; BEGIN
    SELECT c.* INTO cycle FROM public.winwin_responsibility_cycles c JOIN public.winwin_actions a USING(action_id)
        WHERE a.title='Issuer revoke completion race';
    IF cycle.cycle_id IS NULL THEN RAISE EXCEPTION 'Missing race target'; END IF;
    BEGIN
        PERFORM public.winwin_complete_action('b2000000-0000-4000-8000-000000000002',cycle.case_id,cycle.action_id,cycle.cycle_id,3,gen_random_uuid());
        RAISE EXCEPTION 'Expected racing denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END;
    IF EXISTS(SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=cycle.cycle_id)
       OR NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=cycle.cycle_id AND e.ended_after_version=3) THEN
        RAISE EXCEPTION 'Race did not atomically end the in-progress cycle';
    END IF;
END $$;
ROLLBACK;
\echo PASS: waiting completion re-proves revoked authority; issuer revocation atomically ends cycle
