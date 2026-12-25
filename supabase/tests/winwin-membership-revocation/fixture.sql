\set ON_ERROR_STOP on
-- Rich 019 fixture, built through existing canonical primitives before upgrading.
CREATE SCHEMA winwin_membership_revocation_harness;
REVOKE ALL ON SCHEMA winwin_membership_revocation_harness FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE winwin_membership_revocation_harness.subjects(label TEXT PRIMARY KEY,subject UUID NOT NULL);
INSERT INTO winwin_membership_revocation_harness.subjects VALUES('a',:'a_subject'),('b',:'b_subject'),('d',:'d_subject');
CREATE TABLE winwin_membership_revocation_harness.participants(
    label TEXT PRIMARY KEY,identity_id UUID NOT NULL,membership_id UUID NOT NULL,relationship_id UUID,grant_id UUID);
CREATE TABLE winwin_membership_revocation_harness.actions(label TEXT PRIMARY KEY,action_id UUID NOT NULL,cycle_id UUID NOT NULL);
CREATE TABLE winwin_membership_revocation_harness.source(version_id UUID NOT NULL);
INSERT INTO public.winwin_actor_references(actor_reference_id) VALUES('b1000000-0000-4000-8000-000000000004');
INSERT INTO public.winwin_identities(identity_id) VALUES('b2000000-0000-4000-8000-000000000004');
INSERT INTO public.winwin_account_actor_links(account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at)
    VALUES('b3000000-0000-4000-8000-000000000004','SUPABASE',:'d_subject','b1000000-0000-4000-8000-000000000004',clock_timestamp()-interval '1 minute');
INSERT INTO public.winwin_identity_actor_bindings(identity_actor_binding_id,identity_id,actor_reference_id,effective_at)
    VALUES('b4000000-0000-4000-8000-000000000004','b2000000-0000-4000-8000-000000000004','b1000000-0000-4000-8000-000000000004',clock_timestamp()-interval '1 minute');
INSERT INTO public.winwin_cases(case_id,created_by_identity_id)
    VALUES('a5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001');

CREATE FUNCTION winwin_membership_revocation_harness.participant(p_label TEXT,p_identity UUID,p_member UUID DEFAULT NULL,p_issued BOOLEAN DEFAULT TRUE)
RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE member UUID:=coalesce(p_member,gen_random_uuid()); relationship UUID:=gen_random_uuid(); grant_id UUID:=gen_random_uuid(); BEGIN
    IF p_issued THEN
        SELECT membership_id INTO member FROM winwin_private.create_membership_with_issuer(
            'b2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',
            'a5000000-0000-4000-8000-000000000001',p_identity,'2000-01-01Z',NULL,gen_random_uuid());
    ELSE
        INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from)
            VALUES(member,p_identity,'a5000000-0000-4000-8000-000000000001','DIRECT_GRANT',clock_timestamp()-interval '1 minute');
    END IF;
    PERFORM winwin_private.record_membership_lifecycle_event(member,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
        VALUES(relationship,member,p_identity,'a5000000-0000-4000-8000-000000000001','FAMILY','MEMBERSHIP_TEST',clock_timestamp()-interval '1 minute');
    PERFORM winwin_private.record_relationship_lifecycle_event(relationship,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from)
        VALUES(grant_id,p_identity,member,relationship,'a5000000-0000-4000-8000-000000000001',
            'b2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','MEMBERSHIP_TEST','DIRECT_GRANT',clock_timestamp()-interval '1 minute');
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
        SELECT grant_id,key FROM unnest(ARRAY['RECORD_VIEW','ACTION_ACCEPT','ACTION_START','ACTION_COMPLETE','ACCESS_REVOKE']) caps(key);
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(grant_id,'CASE'),(grant_id,'RECORD');
    PERFORM winwin_private.record_grant_lifecycle_event(grant_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO winwin_membership_revocation_harness.participants VALUES(p_label,p_identity,member,relationship,grant_id);
    RETURN member;
END $$;
SELECT winwin_membership_revocation_harness.participant('issuer','b2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',FALSE);
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
    SELECT grant_id,key FROM winwin_membership_revocation_harness.participants
    CROSS JOIN unnest(ARRAY['ACCESS_INVITE','ACTION_CREATE','ACTION_ASSIGN','ACTION_REASSIGN','CARE_UPDATE_CREATE']) caps(key) WHERE label='issuer';
SELECT winwin_membership_revocation_harness.participant('other','b2000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000002',FALSE);
INSERT INTO public.winwin_care_needs(care_need_id,case_id,label)
    VALUES('a9000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001','Synthetic membership verification');
SELECT set_config('request.jwt.claim.sub',:'a_subject',false);
INSERT INTO winwin_membership_revocation_harness.source
    SELECT care_update_version_id FROM public.winwin_publish_care_update('b2000000-0000-4000-8000-000000000001',
        'a5000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-000000000001',
        'OBSERVATION','Synthetic verification','Local authority test',NULL,'CASE_SHARED',gen_random_uuid());
CREATE FUNCTION winwin_membership_revocation_harness.action(p_label TEXT,p_target TEXT,p_stage INTEGER DEFAULT 0)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE target RECORD; result RECORD; BEGIN
    SELECT * INTO STRICT target FROM winwin_membership_revocation_harness.participants WHERE label=p_target;
    PERFORM set_config('request.jwt.claim.sub',(SELECT subject::TEXT FROM winwin_membership_revocation_harness.subjects WHERE label='a'),true);
    SELECT * INTO result FROM public.winwin_create_assigned_action('b2000000-0000-4000-8000-000000000001',
        'a5000000-0000-4000-8000-000000000001',(SELECT version_id FROM winwin_membership_revocation_harness.source),
        target.identity_id,target.membership_id,'Membership test '||p_label,'Synthetic verification',NULL,gen_random_uuid());
    INSERT INTO winwin_membership_revocation_harness.actions VALUES(p_label,result.action_id,result.cycle_id);
    PERFORM set_config('request.jwt.claim.sub',(SELECT subject::TEXT FROM winwin_membership_revocation_harness.subjects
        WHERE label=CASE WHEN target.identity_id='b2000000-0000-4000-8000-000000000004' THEN 'd' ELSE 'b' END),true);
    IF p_stage>=1 THEN PERFORM public.winwin_accept_action(target.identity_id,'a5000000-0000-4000-8000-000000000001',result.action_id,result.cycle_id,1,gen_random_uuid()); END IF;
    IF p_stage>=2 THEN PERFORM public.winwin_start_action(target.identity_id,'a5000000-0000-4000-8000-000000000001',result.action_id,result.cycle_id,2,gen_random_uuid()); END IF;
    IF p_stage>=3 THEN PERFORM public.winwin_complete_action(target.identity_id,'a5000000-0000-4000-8000-000000000001',result.action_id,result.cycle_id,3,gen_random_uuid()); END IF;
END $$;
SELECT winwin_membership_revocation_harness.participant('old-same-identity','b2000000-0000-4000-8000-000000000004',NULL,FALSE);
SELECT winwin_membership_revocation_harness.action('old-same-identity','old-same-identity');
SELECT winwin_private.record_membership_lifecycle_event(membership_id,'ENDED',gen_random_uuid(),gen_random_uuid())
    FROM winwin_membership_revocation_harness.participants WHERE label='old-same-identity';
SELECT winwin_membership_revocation_harness.participant('target','b2000000-0000-4000-8000-000000000004');
SELECT winwin_membership_revocation_harness.action('already-ended','target',2);
SELECT set_config('request.jwt.claim.sub',:'a_subject',false);
SELECT public.winwin_revoke_grant('b2000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',grant_id,gen_random_uuid())
    FROM winwin_membership_revocation_harness.participants WHERE label='target';
-- Restore a new complete target Grant, never the old ended responsibility cycle.
DO $$ DECLARE fresh UUID:=gen_random_uuid(); target RECORD; BEGIN
    SELECT * INTO target FROM winwin_membership_revocation_harness.participants WHERE label='target';
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from)
        VALUES(fresh,target.identity_id,target.membership_id,target.relationship_id,'a5000000-0000-4000-8000-000000000001',
            'b2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','MEMBERSHIP_TEST','DIRECT_GRANT',clock_timestamp()-interval '1 minute');
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
        SELECT fresh,capability_key FROM public.winwin_grant_capabilities WHERE grant_id=target.grant_id;
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(fresh,'RECORD');
    PERFORM winwin_private.record_grant_lifecycle_event(fresh,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    UPDATE winwin_membership_revocation_harness.participants SET grant_id=fresh WHERE label='target';
END $$;
SELECT winwin_membership_revocation_harness.action('assigned','target',0);
SELECT winwin_membership_revocation_harness.action('accepted','target',1);
SELECT winwin_membership_revocation_harness.action('started','target',2);
SELECT winwin_membership_revocation_harness.action('completed','target',3);
SELECT winwin_membership_revocation_harness.action('unrelated','other',2);
INSERT INTO winwin_membership_revocation_harness.participants(label,identity_id,membership_id)
    SELECT 'pending','b2000000-0000-4000-8000-000000000002',membership_id FROM winwin_private.create_membership_with_issuer(
        'b2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',
        'a5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002','2100-01-01Z',NULL,gen_random_uuid());
