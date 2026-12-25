\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
CREATE FUNCTION pg_temp.assert(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
    IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %',label; END IF; RAISE NOTICE 'PASS: %',label;
END $$;
CREATE FUNCTION pg_temp.reassign(expected INTEGER DEFAULT 3,key UUID DEFAULT gen_random_uuid()) RETURNS VOID LANGUAGE SQL AS $$
    SELECT public.winwin_reassign_ended_action('b2000000-0000-4000-8000-000000000001',a.case_id,a.action_id,c.cycle_id,expected,
        'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',key)
    FROM public.winwin_actions a JOIN public.winwin_responsibility_cycles c USING(action_id)
    JOIN public.winwin_responsibility_cycle_ends e ON e.cycle_id=c.cycle_id WHERE a.title='Revocation stage 2'
$$;
CREATE FUNCTION pg_temp.denied() RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
    PERFORM pg_temp.reassign(); RAISE EXCEPTION 'Expected authority denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END $$;
SELECT pg_temp.assert((SELECT count(*)=2 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('winwin_responsibility_successors','winwin_action_reassignment_receipts') AND c.relrowsecurity AND c.relforcerowsecurity),'successor tables force RLS');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES('anon'),('authenticated'),('service_role')) roles(name)
    WHERE n.nspname='public' AND c.relname IN ('winwin_responsibility_successors','winwin_action_reassignment_receipts') AND has_table_privilege(roles.name,c.oid,'SELECT,INSERT,UPDATE,DELETE')),'direct access denied');
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.winwin_reassign_ended_action(uuid,uuid,uuid,uuid,integer,uuid,uuid,uuid)','EXECUTE'),'anonymous cannot reassign');
SAVEPOINT missing_authority;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO missing_authority;
SAVEPOINT scope_stitching;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants
CROSS JOIN (VALUES('f8000000-0000-4000-8000-000000000002'::UUID),('f8000000-0000-4000-8000-000000000003'::UUID)) ids(id) WHERE grant_id='b8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities VALUES('f8000000-0000-4000-8000-000000000002','ACTION_REASSIGN'),('f8000000-0000-4000-8000-000000000003','RECORD_VIEW'),('f8000000-0000-4000-8000-000000000003','ACTION_ACCEPT');
INSERT INTO public.winwin_grant_scopes VALUES('f8000000-0000-4000-8000-000000000002','CASE'),('f8000000-0000-4000-8000-000000000003','RECORD');
SELECT winwin_private.record_grant_lifecycle_event(id,'ACTIVATED',gen_random_uuid(),gen_random_uuid()) FROM (VALUES('f8000000-0000-4000-8000-000000000002'::UUID),('f8000000-0000-4000-8000-000000000003'::UUID)) ids(id);
SELECT pg_temp.denied();
ROLLBACK TO scope_stitching;
SELECT pg_temp.assert(TRUE,'original assigner still needs current same-Grant REASSIGN RECORD authority');
SAVEPOINT membership_ended;
SELECT winwin_private.record_membership_lifecycle_event('b6000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO membership_ended;
SAVEPOINT relationship_ended;
SELECT winwin_private.record_relationship_lifecycle_event('b7000000-0000-4000-8000-000000000001','ENDED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO relationship_ended;
SAVEPOINT audit_failure;
CREATE FUNCTION pg_temp.reject_audit() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'WINWIN_TEST_AUDIT_FAILURE'; END $$;
CREATE TRIGGER reassignment_test_audit BEFORE INSERT ON public.winwin_action_audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_audit();
DO $$ BEGIN BEGIN PERFORM pg_temp.reassign(); RAISE EXCEPTION 'Expected audit rollback';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_TEST_AUDIT_FAILURE' THEN RAISE; END IF; END; END $$;
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_successors) AND NOT EXISTS(SELECT 1 FROM public.winwin_action_reassignment_receipts),'audit failure rolls back edge, cycle and receipt');
ROLLBACK TO audit_failure;
SAVEPOINT different_authorized_participant;
INSERT INTO public.winwin_grant_capabilities VALUES('f8000000-0000-4000-8000-000000000001','ACTION_REASSIGN');
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
SELECT public.winwin_reassign_ended_action('b2000000-0000-4000-8000-000000000002',a.case_id,a.action_id,c.cycle_id,3,
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',gen_random_uuid())
FROM public.winwin_actions a JOIN public.winwin_responsibility_cycles c USING(action_id) WHERE a.title='Revocation stage 2';
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_responsibility_successors),'another Identity with independent REASSIGN/read authority may reassign');
ROLLBACK TO different_authorized_participant;
SAVEPOINT success;
SELECT pg_temp.reassign(key=>'f9000000-0000-4000-8000-000000000001');
SELECT pg_temp.reassign(key=>'f9000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_responsibility_successors) AND (SELECT count(*)=1 FROM public.winwin_action_reassignment_receipts),'same key creates one successor');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001') WHERE title='Revocation stage 2' AND state='ASSIGNED' AND row_version=1 AND can_accept),'list selects only the fresh leaf cycle');
DO $$ DECLARE s RECORD; t TEXT; BEGIN
    SELECT * INTO s FROM public.winwin_responsibility_successors LIMIT 1;
    BEGIN
        INSERT INTO public.winwin_responsibility_cycles(cycle_id,action_id,case_id,assigner_identity_id,assigner_membership_id,assignee_identity_id,assignee_membership_id,assignee_display_name,state,assigned_at)
        SELECT gen_random_uuid(),action_id,case_id,assigner_identity_id,assigner_membership_id,assignee_identity_id,assignee_membership_id,assignee_display_name,state,assigned_at FROM public.winwin_responsibility_cycles WHERE cycle_id=s.successor_cycle_id;
        RAISE EXCEPTION 'Expected one effective cycle';
    EXCEPTION WHEN unique_violation THEN NULL; END;
    FOREACH t IN ARRAY ARRAY['winwin_responsibility_successors','winwin_action_reassignment_receipts'] LOOP
        BEGIN EXECUTE format('DELETE FROM public.%I',t); RAISE EXCEPTION 'Expected immutable row';
        EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_IMMUTABLE_ROW' THEN RAISE; END IF; END;
    END LOOP;
END $$;
SAVEPOINT multiple_successors;
-- Revoke the first replacement's sole path, then explicitly assign a second replacement.
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from)
SELECT 'f8000000-0000-4000-8000-000000000004',grantee_identity_id,membership_id,relationship_id,case_id,'b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002',purpose,source_type,valid_from
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities SELECT 'f8000000-0000-4000-8000-000000000004',capability_key FROM public.winwin_grant_capabilities WHERE grant_id='b8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_scopes VALUES('f8000000-0000-4000-8000-000000000004','CASE'),('f8000000-0000-4000-8000-000000000004','RECORD');
SELECT winwin_private.record_grant_lifecycle_event('f8000000-0000-4000-8000-000000000004','ACTIVATED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grant_capabilities VALUES('f8000000-0000-4000-8000-000000000001','ACTION_REASSIGN'),('f8000000-0000-4000-8000-000000000001','ACCESS_REVOKE');
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
SELECT * FROM public.winwin_revoke_grant('b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001','f8000000-0000-4000-8000-000000000004',gen_random_uuid());
DO $$ DECLARE old RECORD; replacement RECORD; BEGIN
    SELECT c.* INTO old FROM public.winwin_responsibility_successors s JOIN public.winwin_responsibility_cycles c ON c.cycle_id=s.successor_cycle_id LIMIT 1;
    SELECT * INTO replacement FROM public.winwin_reassign_ended_action('b2000000-0000-4000-8000-000000000002',old.case_id,old.action_id,old.cycle_id,1,
        'b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002',gen_random_uuid());
    PERFORM public.winwin_accept_action('b2000000-0000-4000-8000-000000000002',old.case_id,old.action_id,replacement.cycle_id,1,gen_random_uuid());
    PERFORM public.winwin_start_action('b2000000-0000-4000-8000-000000000002',old.case_id,old.action_id,replacement.cycle_id,2,gen_random_uuid());
    PERFORM public.winwin_complete_action('b2000000-0000-4000-8000-000000000002',old.case_id,old.action_id,replacement.cycle_id,3,gen_random_uuid());
    PERFORM pg_temp.assert((SELECT count(*)=3 FROM public.winwin_responsibility_cycles c WHERE c.action_id=old.action_id),'two successive reassignments retain all three cycles');
    PERFORM pg_temp.assert((SELECT count(*)=1 FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000002',old.case_id) x WHERE x.action_id=old.action_id AND x.cycle_id=replacement.cycle_id AND x.state='COMPLETED'),'only final replacement is projected; no per-Action event collision');
END $$;
ROLLBACK TO multiple_successors;
SAVEPOINT replay_revoked;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
DO $$ BEGIN BEGIN PERFORM pg_temp.reassign(key=>'f9000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Expected replay authority denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF; END; END $$;
ROLLBACK TO replay_revoked;
SELECT pg_temp.assert(TRUE,'one effective cycle, immutable chain and current authority before replay');
ROLLBACK TO success;
ROLLBACK;
