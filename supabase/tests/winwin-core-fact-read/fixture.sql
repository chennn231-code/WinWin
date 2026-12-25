\set ON_ERROR_STOP on
-- WinWin disposable database only. Existing authority facts are test fixtures;
-- no new production schema, authority function, RPC, RLS or migration is installed.
BEGIN;
CREATE SCHEMA winwin_core_fact_read_harness;
REVOKE ALL ON SCHEMA winwin_core_fact_read_harness FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE winwin_core_fact_read_harness.subjects(label TEXT PRIMARY KEY, subject UUID NOT NULL);
INSERT INTO winwin_core_fact_read_harness.subjects VALUES ('a', :'a_subject'), ('b', :'b_subject'), ('c', :'c_subject');

DO $$
DECLARE n INTEGER; actor UUID; identity_value UUID;
BEGIN
  FOR n IN 1..3 LOOP
    actor := ('c1000000-0000-4000-8000-' || lpad(n::TEXT,12,'0'))::UUID;
    identity_value := ('c2000000-0000-4000-8000-' || lpad(n::TEXT,12,'0'))::UUID;
    INSERT INTO public.winwin_actor_references(actor_reference_id) VALUES(actor);
    INSERT INTO public.winwin_identities(identity_id) VALUES(identity_value);
    INSERT INTO public.winwin_account_actor_links(account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at)
      SELECT gen_random_uuid(),'SUPABASE',subject::TEXT,actor,statement_timestamp()-INTERVAL '2 days'
      FROM winwin_core_fact_read_harness.subjects WHERE label=chr(96+n);
    INSERT INTO public.winwin_identity_actor_bindings(identity_actor_binding_id,identity_id,actor_reference_id,effective_at)
      VALUES(gen_random_uuid(),identity_value,actor,statement_timestamp()-INTERVAL '2 days');
  END LOOP;
  INSERT INTO public.winwin_identities(identity_id) VALUES('c2000000-0000-4000-8000-000000000004');
  INSERT INTO public.winwin_identity_actor_bindings(identity_actor_binding_id,identity_id,actor_reference_id,effective_at)
    VALUES(gen_random_uuid(),'c2000000-0000-4000-8000-000000000004','c1000000-0000-4000-8000-000000000001',statement_timestamp()-INTERVAL '2 days');
END $$;

DO $$
DECLARE n INTEGER; owner_id UUID; case_value UUID; member UUID; relation UUID; grant_value UUID;
  expired TIMESTAMPTZ := statement_timestamp()-INTERVAL '1 day';
  started TIMESTAMPTZ := statement_timestamp()-INTERVAL '2 days';
BEGIN
  FOR n IN 1..11 LOOP
    owner_id := ('c2000000-0000-4000-8000-' || lpad((CASE WHEN n=3 THEN 2 WHEN n=11 THEN 4 ELSE 1 END)::TEXT,12,'0'))::UUID;
    case_value := ('c5000000-0000-4000-8000-' || lpad(n::TEXT,12,'0'))::UUID;
    member := ('c6000000-0000-4000-8000-' || lpad(n::TEXT,12,'0'))::UUID;
    relation := ('c7000000-0000-4000-8000-' || lpad(n::TEXT,12,'0'))::UUID;
    grant_value := ('c8000000-0000-4000-8000-' || lpad(n::TEXT,12,'0'))::UUID;
    INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES(case_value,owner_id);
    INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from,valid_until)
      VALUES(member,owner_id,case_value,'MIGRATION',started,CASE WHEN n=7 THEN expired END);
    -- Historical ACTIVATED facts with elapsed validity deliberately remain in
    -- the projection: the canonical RPC must also enforce validity periods.
    INSERT INTO public.winwin_active_memberships(membership_id,identity_id,case_id,activated_at)
      VALUES(member,owner_id,case_value,started);
    INSERT INTO public.winwin_membership_lifecycle_events(membership_lifecycle_event_id,membership_id,identity_id,case_id,event_type,correlation_id,occurred_at)
      VALUES(gen_random_uuid(),member,owner_id,case_value,'ACTIVATED',gen_random_uuid(),started);
    INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from,valid_until)
      VALUES(relation,member,owner_id,case_value,'FAMILY','CORE_FACT_READ_TEST',started,CASE WHEN n=6 THEN expired END);
    INSERT INTO public.winwin_relationship_lifecycle_events(relationship_lifecycle_event_id,relationship_id,membership_id,identity_id,case_id,event_type,correlation_id,occurred_at)
      VALUES(gen_random_uuid(),relation,member,owner_id,case_value,'ACTIVATED',gen_random_uuid(),started);
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
      VALUES(grant_value,owner_id,member,relation,case_value,'CORE_FACT_READ_TEST','MIGRATION',started,CASE WHEN n=5 THEN expired END);
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES(grant_value,'RECORD_VIEW');
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(grant_value,CASE WHEN n=4 THEN 'RECORD' ELSE 'CASE' END);
    INSERT INTO public.winwin_grant_lifecycle_events(grant_lifecycle_event_id,grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id,occurred_at)
      VALUES(gen_random_uuid(),grant_value,owner_id,member,relation,case_value,'ACTIVATED',gen_random_uuid(),started);
    IF n<>2 THEN
      INSERT INTO public.winwin_care_needs(care_need_id,case_id,label)
        VALUES(('c9000000-0000-4000-8000-'||lpad(n::TEXT,12,'0'))::UUID,case_value,'Synthetic WinWin fact '||n);
    END IF;
  END LOOP;
  INSERT INTO public.winwin_care_needs(care_need_id,case_id,label)
    VALUES('c9000000-0000-4000-8000-000000000012','c5000000-0000-4000-8000-000000000001','Second synthetic WinWin fact');
END $$;
COMMIT;
