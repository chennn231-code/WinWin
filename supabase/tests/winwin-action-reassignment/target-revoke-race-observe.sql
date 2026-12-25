\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
DO $$ DECLARE old RECORD; before_count BIGINT; BEGIN
    SELECT c.* INTO old FROM public.winwin_responsibility_cycles c JOIN public.winwin_actions a USING(action_id) WHERE a.title='Revocation stage 0';
    SELECT count(*) INTO before_count FROM public.winwin_responsibility_successors;
    BEGIN
        PERFORM public.winwin_reassign_ended_action('b2000000-0000-4000-8000-000000000002',old.case_id,old.action_id,old.cycle_id,1,
            'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',gen_random_uuid());
        RAISE EXCEPTION 'Expected revoked target denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END;
    IF (SELECT count(*) FROM public.winwin_responsibility_successors)<>before_count THEN RAISE EXCEPTION 'Race created successor'; END IF;
END $$;
ROLLBACK;
\echo PASS: previously eligible target loses authority; waiting reassign denies without successor
