\set ON_ERROR_STOP on
CREATE SCHEMA winwin_proposal_harness;
REVOKE ALL ON SCHEMA winwin_proposal_harness FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE winwin_proposal_harness.subjects(label TEXT PRIMARY KEY,subject UUID NOT NULL);
INSERT INTO winwin_proposal_harness.subjects VALUES('a',:'a_subject'),('b',:'b_subject'),('c',:'c_subject');
CREATE TABLE winwin_proposal_harness.paths(label TEXT PRIMARY KEY,membership_id UUID,relationship_id UUID,grant_id UUID);
CREATE TABLE winwin_proposal_harness.baseline(table_name TEXT PRIMARY KEY,digest TEXT NOT NULL);
CREATE TABLE winwin_proposal_harness.source(version_id UUID);
INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES
    ('c5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001'),
    ('c5000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000001');
CREATE FUNCTION winwin_proposal_harness.path(label TEXT,identity_id UUID,case_id UUID,inviter BOOLEAN,upper_bound TIMESTAMPTZ DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE member UUID:=gen_random_uuid(); relationship UUID:=gen_random_uuid(); grant_id UUID:=gen_random_uuid(); BEGIN
    INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from,valid_until)
        VALUES(member,identity_id,case_id,'DIRECT_GRANT','2000-01-01Z',upper_bound);
    PERFORM winwin_private.record_membership_lifecycle_event(member,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from,valid_until)
        VALUES(relationship,member,identity_id,case_id,'FAMILY','Synthetic proposal verification','2000-01-01Z',upper_bound);
    PERFORM winwin_private.record_relationship_lifecycle_event(relationship,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
        VALUES(grant_id,identity_id,member,relationship,case_id,'Synthetic proposal verification','DIRECT_GRANT','2000-01-01Z',upper_bound);
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES(grant_id,'RECORD_VIEW');
    IF inviter THEN INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES(grant_id,'ACCESS_INVITE'),(grant_id,'CARE_UPDATE_CREATE'); END IF;
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(grant_id,'CASE'),(grant_id,'RECORD');
    PERFORM winwin_private.record_grant_lifecycle_event(grant_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO winwin_proposal_harness.paths VALUES(label,member,relationship,grant_id);
END $$;
SELECT winwin_proposal_harness.path('issuer','b2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001',TRUE);
SELECT winwin_proposal_harness.path('viewer','b2000000-0000-4000-8000-000000000002','c5000000-0000-4000-8000-000000000001',FALSE);
SELECT winwin_proposal_harness.path('bounded','b2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000002',TRUE,clock_timestamp()+interval '1 hour');
CREATE FUNCTION winwin_proposal_harness.terms(case_id UUID DEFAULT 'c5000000-0000-4000-8000-000000000001')
RETURNS JSONB LANGUAGE SQL AS $$ SELECT winwin_private.basic_collaborator_profile_v1()||jsonb_build_object(
    'case_id',case_id,'recipient_identity_id','b2000000-0000-4000-8000-000000000003',
    'relationship_type','FAMILY','purpose','Synthetic collaboration',
    'valid_from','2099-01-01T00:00:00Z','valid_until',NULL,'expires_at','2098-01-01T00:00:00Z') $$;
INSERT INTO public.winwin_care_needs(care_need_id,case_id,label) VALUES
    ('c9000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001','Protected synthetic Case context');
SELECT set_config('request.jwt.claim.sub',:'a_subject',false);
INSERT INTO winwin_proposal_harness.source SELECT care_update_version_id FROM public.winwin_publish_care_update('b2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001',
    'c9000000-0000-4000-8000-000000000001','OBSERVATION','Protected synthetic record','Not invitation content',NULL,'CASE_SHARED',gen_random_uuid());
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
    SELECT grant_id,key FROM winwin_proposal_harness.paths CROSS JOIN unnest(ARRAY['ACTION_CREATE','ACTION_ASSIGN']) caps(key) WHERE label='issuer';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
    SELECT grant_id,'ACTION_ACCEPT' FROM winwin_proposal_harness.paths WHERE label='viewer';
SELECT public.winwin_create_assigned_action('b2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001',
    (SELECT version_id FROM winwin_proposal_harness.source),'b2000000-0000-4000-8000-000000000002',
    (SELECT membership_id FROM winwin_proposal_harness.paths WHERE label='viewer'),'Protected synthetic Action','Not invitation content',NULL,gen_random_uuid());
DO $$ DECLARE item RECORD; digest TEXT; BEGIN
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' AND tablename<>'winwin_invitation_proposals' LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.tablename) INTO digest;
        INSERT INTO winwin_proposal_harness.baseline VALUES(item.tablename,digest);
    END LOOP;
END $$;
