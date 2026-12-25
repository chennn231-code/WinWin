\set ON_ERROR_STOP on
-- Synthetic fixture ONLY in the uniquely named disposable verifier database.
BEGIN;
CREATE SCHEMA slice_a_harness;
REVOKE ALL ON SCHEMA slice_a_harness FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE slice_a_harness.subjects(n INTEGER PRIMARY KEY,subject UUID NOT NULL);
INSERT INTO slice_a_harness.subjects VALUES(1,:'x_subject'),(2,:'y_subject'),(3,:'z_subject');
DO $$ DECLARE idx INTEGER; actor UUID; ident UUID; BEGIN
    FOR idx IN 1..3 LOOP
        actor:=('a1000000-0000-4000-8000-'||lpad(idx::TEXT,12,'0'))::UUID;
        ident:=('a2000000-0000-4000-8000-'||lpad(idx::TEXT,12,'0'))::UUID;
        INSERT INTO public.winwin_actor_references(actor_reference_id) VALUES(actor);
        INSERT INTO public.winwin_identities(identity_id) VALUES(ident);
        INSERT INTO public.winwin_account_actor_links(provider_key,provider_subject_id,actor_reference_id,effective_at)
            SELECT 'SUPABASE',subject::TEXT,actor,'2000-01-01Z' FROM slice_a_harness.subjects WHERE subjects.n=idx;
        INSERT INTO public.winwin_identity_actor_bindings(identity_id,actor_reference_id,effective_at) VALUES(ident,actor,'2000-01-01Z');
    END LOOP;
END $$;
CREATE FUNCTION slice_a_harness.path(n INTEGER,who INTEGER,scope TEXT,cap TEXT DEFAULT 'RECORD_VIEW',ends TIMESTAMPTZ DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE ident UUID:=('a2000000-0000-4000-8000-'||lpad(who::TEXT,12,'0'))::UUID;
    c UUID:=('a5000000-0000-4000-8000-'||lpad(n::TEXT,12,'0'))::UUID;
    m UUID:=gen_random_uuid(); r UUID:=gen_random_uuid(); g UUID:=gen_random_uuid();
BEGIN
    INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES(c,ident);
    INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from)
        VALUES(m,ident,c,'MIGRATION','2000-01-01Z');
    PERFORM winwin_private.record_membership_lifecycle_event(m,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
        VALUES(r,m,ident,c,'FAMILY','Synthetic Slice A','2000-01-01Z');
    PERFORM winwin_private.record_relationship_lifecycle_event(r,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
        VALUES(g,ident,m,r,c,'Synthetic Slice A','MIGRATION','2000-01-01Z',ends);
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES(g,cap);
    IF scope IS NOT NULL THEN INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(g,scope); END IF;
    -- Expired historical grants are activated as historical fixture facts.
    INSERT INTO public.winwin_grant_lifecycle_events(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id)
        VALUES(g,ident,m,r,c,'ACTIVATED',gen_random_uuid());
END $$;
SELECT slice_a_harness.path(1,1,'CASE');
SELECT slice_a_harness.path(2,2,'RECORD');
SELECT slice_a_harness.path(3,1,NULL);
SELECT slice_a_harness.path(4,1,'RECORD','RECORD_VIEW','2001-01-01Z');
SELECT slice_a_harness.path(5,1,'RECORD','ACTION_ACCEPT');
-- Same Case, different Grant: RECORD scope cannot be borrowed for RECORD_VIEW.
INSERT INTO public.winwin_grants(grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants
WHERE case_id='a5000000-0000-4000-8000-000000000003';
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key)
SELECT grant_id,'RECORD' FROM public.winwin_grants g WHERE case_id='a5000000-0000-4000-8000-000000000003'
AND NOT EXISTS(SELECT 1 FROM public.winwin_grant_capabilities c WHERE c.grant_id=g.grant_id);
INSERT INTO public.winwin_grant_lifecycle_events(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id)
SELECT grant_id,grantee_identity_id,membership_id,relationship_id,case_id,'ACTIVATED',gen_random_uuid() FROM public.winwin_grants g
WHERE case_id='a5000000-0000-4000-8000-000000000003'
AND NOT EXISTS(SELECT 1 FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id=g.grant_id);
COMMIT;
