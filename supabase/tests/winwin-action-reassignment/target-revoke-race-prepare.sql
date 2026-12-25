\set ON_ERROR_STOP on
INSERT INTO public.winwin_grant_capabilities VALUES('f8000000-0000-4000-8000-000000000001','ACTION_REASSIGN');
SELECT set_config('request.jwt.claim.sub', :'b_subject', false);
DO $$ BEGIN
    IF NOT EXISTS(SELECT 1 FROM public.winwin_actions a JOIN public.winwin_responsibility_cycles c USING(action_id)
        CROSS JOIN LATERAL public.winwin_list_action_reassignment_candidates('b2000000-0000-4000-8000-000000000002',a.case_id,a.action_id,c.cycle_id) target
        WHERE a.title='Revocation stage 0' AND target.identity_id='b2000000-0000-4000-8000-000000000001') THEN
        RAISE EXCEPTION 'Missing initially eligible successor';
    END IF;
END $$;
