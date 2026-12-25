\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub',(SELECT l.provider_subject_id FROM public.winwin_account_actor_links l JOIN public.winwin_identity_actor_bindings b USING(actor_reference_id)
        WHERE b.identity_id='b2000000-0000-4000-8000-000000000001' AND l.provider_key='SUPABASE' AND l.ended_at IS NULL AND b.ended_at IS NULL),true);
    PERFORM public.winwin_create_assigned_action('b2000000-0000-4000-8000-000000000001',a.case_id,a.source_version_id,
        'b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002',
        'Unaccepted revocation race target','Synthetic verification',NULL,gen_random_uuid()) FROM public.winwin_actions a LIMIT 1;
END $$;
COMMIT;
