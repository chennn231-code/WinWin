\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
CREATE FUNCTION pg_temp.assert(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %',label; END IF; RAISE NOTICE 'PASS: %',label; END $$;
CREATE FUNCTION pg_temp.revoke(target UUID DEFAULT 'e8000000-0000-4000-8000-000000000001',key UUID DEFAULT gen_random_uuid()) RETURNS VOID LANGUAGE SQL AS $$
SELECT public.winwin_revoke_grant('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001',target,key)
$$;
CREATE FUNCTION pg_temp.denied(target UUID DEFAULT 'e8000000-0000-4000-8000-000000000001') RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_temp.revoke(target); RAISE EXCEPTION 'Expected denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END $$;
SELECT pg_temp.assert((SELECT count(*)=3 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('winwin_grant_revocations','winwin_responsibility_cycle_ends','winwin_grant_revocation_receipts') AND c.relrowsecurity AND c.relforcerowsecurity),'new tables force RLS');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN (VALUES('anon'),('authenticated'),('service_role')) roles(name)
    WHERE n.nspname='public' AND c.relname IN ('winwin_grant_revocations','winwin_responsibility_cycle_ends','winwin_grant_revocation_receipts')
    AND has_table_privilege(roles.name,c.oid,'SELECT,INSERT,UPDATE,DELETE')),'no direct table access');
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.winwin_revoke_grant(uuid,uuid,uuid,uuid)','EXECUTE'),'anonymous denied');
SELECT pg_temp.denied('b8000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert(TRUE,'null issuer cannot infer ownership from Case creator');
SAVEPOINT revoked_authority;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO revoked_authority;
SAVEPOINT missing_scope;
-- The immutable scope rows cannot be deleted; replace the entire authority path.
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'e8000000-0000-4000-8000-000000000002',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities VALUES('e8000000-0000-4000-8000-000000000002','ACCESS_REVOKE');
INSERT INTO public.winwin_grant_scopes VALUES('e8000000-0000-4000-8000-000000000002','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('e8000000-0000-4000-8000-000000000002','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO missing_scope;
SELECT pg_temp.assert(TRUE,'issuer still needs current ACCESS_REVOKE and CASE in one Grant');
SAVEPOINT non_issuer;
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'e8000000-0000-4000-8000-000000000006',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities VALUES('e8000000-0000-4000-8000-000000000006','ACCESS_REVOKE');
INSERT INTO public.winwin_grant_scopes VALUES('e8000000-0000-4000-8000-000000000006','CASE');
SELECT winwin_private.record_grant_lifecycle_event('e8000000-0000-4000-8000-000000000006','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
DO $$ BEGIN BEGIN
    PERFORM public.winwin_revoke_grant('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001','e8000000-0000-4000-8000-000000000001',gen_random_uuid());
    RAISE EXCEPTION 'Expected non issuer denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END; END $$;
ROLLBACK TO non_issuer;
SELECT pg_temp.assert(TRUE,'even a complete ACCESS_REVOKE CASE path cannot replace exact issuer identity');
SAVEPOINT alternative;
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'e8000000-0000-4000-8000-000000000003',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities SELECT 'e8000000-0000-4000-8000-000000000003',capability_key FROM public.winwin_grant_capabilities WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_scopes VALUES('e8000000-0000-4000-8000-000000000003','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('e8000000-0000-4000-8000-000000000003','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.revoke();
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends),'alternative complete valid path preserves unfinished cycles');
ROLLBACK TO alternative;
SAVEPOINT audit_failure;
CREATE FUNCTION pg_temp.reject_audit() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'WINWIN_TEST_AUDIT_FAILURE'; END $$;
CREATE TRIGGER revocation_test_audit BEFORE INSERT ON public.winwin_action_audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_audit();
DO $$ BEGIN BEGIN PERFORM pg_temp.revoke(); RAISE EXCEPTION 'Expected audit failure';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_TEST_AUDIT_FAILURE' THEN RAISE; END IF; END; END $$;
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_grant_revocations) AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends),'audit failure rolls back Grant and closures');
ROLLBACK TO audit_failure;
SAVEPOINT success;
SELECT pg_temp.revoke(key=>'e9000000-0000-4000-8000-000000000001');
SELECT pg_temp.revoke(key=>'e9000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_grant_revocations) AND (SELECT count(*)=1 FROM public.winwin_grant_revocation_receipts),'same-key retry is durable and unique');
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['winwin_grant_revocations','winwin_responsibility_cycle_ends','winwin_grant_revocation_receipts'] LOOP
        BEGIN EXECUTE format('DELETE FROM public.%I',t); RAISE EXCEPTION 'Expected immutable history';
        EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_IMMUTABLE_ROW' THEN RAISE; END IF; END;
    END LOOP;
END $$;
SAVEPOINT replay_authority;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
DO $$ BEGIN BEGIN
    PERFORM pg_temp.revoke(key=>'e9000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Expected replay denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END; END $$;
ROLLBACK TO replay_authority;
SELECT pg_temp.assert(TRUE,'replay re-proves current issuer authority; all appended history is immutable');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e JOIN public.winwin_action_completions x USING(cycle_id)),'completed history never ends');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e JOIN public.winwin_action_transition_events t ON t.event_id=e.transition_event_id JOIN public.winwin_action_audit_events a ON a.transition_event_id=t.event_id JOIN public.winwin_grant_revocations r ON r.grant_id=e.revoked_grant_id WHERE e.ended_at<>r.revoked_at OR t.occurred_at<>e.ended_at OR a.occurred_at<>e.ended_at OR t.actor_identity_id<>r.revoked_by_identity_id),'typed end event, audit and revocation share server time and issuer');
-- Restore a new valid path: an explicit end must not silently resurrect a cycle.
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT 'e8000000-0000-4000-8000-000000000004',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities SELECT 'e8000000-0000-4000-8000-000000000004',capability_key FROM public.winwin_grant_capabilities WHERE grant_id='e8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_scopes VALUES('e8000000-0000-4000-8000-000000000004','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('e8000000-0000-4000-8000-000000000004','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001') x JOIN public.winwin_responsibility_cycle_ends e USING(cycle_id) WHERE x.state<>'NEEDS_REASSIGNMENT' OR x.can_accept OR x.can_start OR x.can_complete),'regrant cannot resurrect ended assignments');
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
DO $$ DECLARE e RECORD; command TEXT; BEGIN
    FOR e IN SELECT * FROM public.winwin_responsibility_cycle_ends LOOP
        FOREACH command IN ARRAY ARRAY['winwin_accept_action','winwin_start_action','winwin_complete_action'] LOOP
            BEGIN
                EXECUTE format('SELECT public.%I($1,$2,$3,$4,$5,$6)',command) USING 'b2000000-0000-4000-8000-000000000002'::UUID,e.case_id,e.action_id,e.cycle_id,e.ended_after_version,gen_random_uuid();
                RAISE EXCEPTION 'Expected ended cycle denial';
            EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_CONFLICT' THEN RAISE; END IF; END;
        END LOOP;
    END LOOP;
END $$;
ROLLBACK TO success;
SELECT pg_temp.assert(TRUE,'all three transition commands reject ended cycles even after regrant');
ROLLBACK;
