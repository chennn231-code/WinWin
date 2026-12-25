\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
CREATE FUNCTION pg_temp.assert(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %',label; END IF; RAISE NOTICE 'PASS: %',label; END $$;
CREATE FUNCTION pg_temp.complete_action(version INTEGER DEFAULT 3, operation_key UUID DEFAULT gen_random_uuid())
RETURNS VOID LANGUAGE SQL AS $$
    SELECT public.winwin_complete_action('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001',
        c.action_id,c.cycle_id,version,operation_key) FROM public.winwin_responsibility_cycles c ORDER BY c.assigned_at LIMIT 1
$$;
CREATE FUNCTION pg_temp.denied() RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_temp.complete_action(); RAISE EXCEPTION 'Expected denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF;
END $$;
SELECT pg_temp.assert((SELECT count(*)=2 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('winwin_action_completions','winwin_action_completion_receipts') AND c.relrowsecurity AND c.relforcerowsecurity),'start tables force RLS');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) roles(name)
    WHERE n.nspname='public' AND c.relname IN ('winwin_action_completions','winwin_action_completion_receipts')
      AND has_table_privilege(roles.name,c.oid,'SELECT,INSERT,UPDATE,DELETE')),'start tables deny all direct client access');
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.winwin_complete_action(uuid,uuid,uuid,uuid,integer,uuid)','EXECUTE'),'anonymous start denied');
SAVEPOINT non_assignee;
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES('b8000000-0000-4000-8000-000000000001','ACTION_COMPLETE');
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
DO $$ BEGIN
    BEGIN
        PERFORM public.winwin_complete_action('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001',c.action_id,c.cycle_id,1,gen_random_uuid())
            FROM public.winwin_responsibility_cycles c LIMIT 1;
        RAISE EXCEPTION 'Expected exact assignee denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END;
END $$;
ROLLBACK TO non_assignee;
SELECT pg_temp.assert(TRUE,'even a valid ACTION_COMPLETE Grant cannot start someone else assignment');
SAVEPOINT revoked;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO revoked;
SAVEPOINT membership;
SELECT winwin_private.record_membership_lifecycle_event('b6000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO membership;
SAVEPOINT relationship;
SELECT winwin_private.record_relationship_lifecycle_event('b7000000-0000-4000-8000-000000000002','ENDED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO relationship;
SELECT pg_temp.assert(TRUE,'revoked Grant, Membership and ended Relationship cannot start');
SAVEPOINT expired;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
SELECT 'd8000000-0000-4000-8000-000000000001',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,
    statement_timestamp()-interval '2 days',statement_timestamp()-interval '1 day'
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES
    ('d8000000-0000-4000-8000-000000000001','ACTION_COMPLETE'),('d8000000-0000-4000-8000-000000000001','RECORD_VIEW');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES('d8000000-0000-4000-8000-000000000001','RECORD');
INSERT INTO public.winwin_grant_lifecycle_events(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id)
SELECT grant_id,grantee_identity_id,membership_id,relationship_id,case_id,'ACTIVATED',gen_random_uuid() FROM public.winwin_grants WHERE grant_id='d8000000-0000-4000-8000-000000000001';
SELECT pg_temp.denied();
ROLLBACK TO expired;
SELECT pg_temp.assert(TRUE,'expired ACTIVE Grant cannot start');
SAVEPOINT split_grant;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants
CROSS JOIN (VALUES ('d8000000-0000-4000-8000-000000000002'::UUID),('d8000000-0000-4000-8000-000000000003'::UUID)) ids(id)
WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES
    ('d8000000-0000-4000-8000-000000000002','ACTION_COMPLETE'),('d8000000-0000-4000-8000-000000000003','RECORD_VIEW');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES('d8000000-0000-4000-8000-000000000002','CASE'),('d8000000-0000-4000-8000-000000000003','RECORD');
SELECT winwin_private.record_grant_lifecycle_event(id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM (VALUES ('d8000000-0000-4000-8000-000000000002'::UUID),('d8000000-0000-4000-8000-000000000003'::UUID)) ids(id);
SELECT pg_temp.denied();
ROLLBACK TO split_grant;
SELECT pg_temp.assert(TRUE,'ACTION_COMPLETE cannot borrow RECORD scope from another Grant');
SAVEPOINT replacement_path;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'd8000000-0000-4000-8000-000000000004',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES
    ('d8000000-0000-4000-8000-000000000004','ACTION_COMPLETE'),('d8000000-0000-4000-8000-000000000004','RECORD_VIEW');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES('d8000000-0000-4000-8000-000000000004','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('d8000000-0000-4000-8000-000000000004','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001') WHERE state='IN_PROGRESS' AND can_complete),'replacement START/read Grant allows start without retaining ACCEPT capability');
SELECT pg_temp.complete_action();
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001') WHERE state='COMPLETED' AND completed_at IS NOT NULL AND accepted_at IS NOT NULL),'replacement path start preserves acceptance history');
ROLLBACK TO replacement_path;
SAVEPOINT missing_read;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'd8000000-0000-4000-8000-000000000005',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES('d8000000-0000-4000-8000-000000000005','ACTION_COMPLETE');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES('d8000000-0000-4000-8000-000000000005','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('d8000000-0000-4000-8000-000000000005','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO missing_read;
SELECT pg_temp.assert(TRUE,'complete START mutation without a current read path is denied');
CREATE FUNCTION pg_temp.reject_audit() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'WINWIN_TEST_AUDIT_FAILURE'; END $$;
SAVEPOINT atomic;
CREATE TEMP TABLE before_counts AS SELECT (SELECT count(*) FROM public.winwin_action_transition_events) events,
    (SELECT count(*) FROM public.winwin_case_activity_events) activities,(SELECT count(*) FROM public.winwin_action_audit_events) audits,
    (SELECT count(*) FROM public.winwin_action_audit_proofs) proofs,(SELECT last_sequence FROM public.winwin_case_activity_counters LIMIT 1) sequence;
CREATE TRIGGER test_accept_audit_failure BEFORE INSERT ON public.winwin_action_audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_audit();
DO $$ BEGIN
    BEGIN PERFORM pg_temp.complete_action(); RAISE EXCEPTION 'Expected audit failure';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_TEST_AUDIT_FAILURE' THEN RAISE; END IF; END;
END $$;
SELECT pg_temp.assert((SELECT count(*)=0 FROM public.winwin_action_completions) AND (SELECT count(*)=0 FROM public.winwin_action_completion_receipts)
    AND (SELECT events=(SELECT count(*) FROM public.winwin_action_transition_events) AND activities=(SELECT count(*) FROM public.winwin_case_activity_events)
    AND audits=(SELECT count(*) FROM public.winwin_action_audit_events) AND proofs=(SELECT count(*) FROM public.winwin_action_audit_proofs)
    AND sequence=(SELECT last_sequence FROM public.winwin_case_activity_counters LIMIT 1) FROM before_counts),'audit failure rolls back start, event, activity, counter, audit, proof and receipt');
ROLLBACK TO atomic;
SAVEPOINT replay;
SELECT pg_temp.complete_action(operation_key:='d9000000-0000-4000-8000-000000000001');
SELECT pg_temp.complete_action(operation_key:='d9000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_action_completions) AND (SELECT count(*)=1 FROM public.winwin_action_completion_receipts),'replay creates one start and one receipt');
DO $$ BEGIN
    BEGIN PERFORM pg_temp.complete_action(); RAISE EXCEPTION 'Expected stale state';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_CONFLICT' THEN RAISE; END IF; END;
    BEGIN UPDATE public.winwin_action_completions SET completed_at=clock_timestamp(); RAISE EXCEPTION 'Expected immutable start';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM NOT LIKE '%IMMUTABLE%' THEN RAISE; END IF; END;
END $$;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
DO $$ BEGIN
    BEGIN PERFORM pg_temp.complete_action(operation_key:='d9000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Expected revoked replay denial';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001')
    WHERE state='COMPLETED' AND completed_at IS NOT NULL AND NOT can_complete),'revocation retains historical start but never current authority');
ROLLBACK TO replay;
ROLLBACK;
\echo PASS: start adversarial checks rolled back; assignment data preserved
