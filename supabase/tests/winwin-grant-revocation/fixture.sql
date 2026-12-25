-- Runs after the prior completion/revocation race has revoked the legacy B Grant.
INSERT INTO public.winwin_grant_capabilities VALUES('b8000000-0000-4000-8000-000000000001','ACCESS_REVOKE');
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from)
SELECT 'e8000000-0000-4000-8000-000000000001',grantee_identity_id,membership_id,relationship_id,case_id,
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001','Issuer revocation verification','DIRECT_GRANT',valid_from
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
SELECT 'e8000000-0000-4000-8000-000000000001',capability_key FROM public.winwin_grant_capabilities WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES('e8000000-0000-4000-8000-000000000001','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('e8000000-0000-4000-8000-000000000001','ACTIVATED',gen_random_uuid(),gen_random_uuid());
