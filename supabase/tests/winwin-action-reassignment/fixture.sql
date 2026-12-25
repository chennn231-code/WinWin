-- A is a replacement; B's new permission cannot resurrect an ended cycle.
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES
    ('b8000000-0000-4000-8000-000000000001','ACTION_REASSIGN'),
    ('b8000000-0000-4000-8000-000000000001','ACTION_ACCEPT'),
    ('b8000000-0000-4000-8000-000000000001','ACTION_START'),
    ('b8000000-0000-4000-8000-000000000001','ACTION_COMPLETE');
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'f8000000-0000-4000-8000-000000000001',grantee_identity_id,membership_id,relationship_id,case_id,'Historical reader verification','DIRECT_GRANT',valid_from
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities VALUES('f8000000-0000-4000-8000-000000000001','RECORD_VIEW'),
    ('f8000000-0000-4000-8000-000000000001','ACTION_ACCEPT'),
    ('f8000000-0000-4000-8000-000000000001','ACTION_START'),
    ('f8000000-0000-4000-8000-000000000001','ACTION_COMPLETE');
INSERT INTO public.winwin_grant_scopes VALUES('f8000000-0000-4000-8000-000000000001','RECORD'),('f8000000-0000-4000-8000-000000000001','CASE');
SELECT winwin_private.record_grant_lifecycle_event('f8000000-0000-4000-8000-000000000001','ACTIVATED',gen_random_uuid(),gen_random_uuid());
