\set ON_ERROR_STOP on
BEGIN;
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from)
SELECT 'e8000000-0000-4000-8000-000000000005',grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from
FROM public.winwin_grants WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities SELECT 'e8000000-0000-4000-8000-000000000005',capability_key FROM public.winwin_grant_capabilities WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_scopes VALUES('e8000000-0000-4000-8000-000000000005','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('e8000000-0000-4000-8000-000000000005','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
DO $$ DECLARE created RECORD; BEGIN
    SELECT result.* INTO created FROM public.winwin_actions a
        CROSS JOIN LATERAL public.winwin_create_assigned_action('b2000000-0000-4000-8000-000000000001',a.case_id,a.source_version_id,
            'b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002',
            'Issuer revoke completion race','Synthetic verification',NULL,gen_random_uuid()) result LIMIT 1;
    PERFORM set_config('request.jwt.claim.sub',(SELECT l.provider_subject_id FROM public.winwin_account_actor_links l JOIN public.winwin_identity_actor_bindings b USING(actor_reference_id)
        WHERE b.identity_id='b2000000-0000-4000-8000-000000000002' AND l.provider_key='SUPABASE' AND l.ended_at IS NULL AND b.ended_at IS NULL),true);
    PERFORM public.winwin_accept_action('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001',created.action_id,created.cycle_id,1,gen_random_uuid());
    PERFORM public.winwin_start_action('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001',created.action_id,created.cycle_id,2,gen_random_uuid());
END $$;
COMMIT;
