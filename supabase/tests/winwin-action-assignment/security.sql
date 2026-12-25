\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);

CREATE FUNCTION pg_temp.assert(ok BOOLEAN, label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %', label; END IF;
    RAISE NOTICE 'PASS: %', label;
END;
$$;
CREATE FUNCTION pg_temp.create_action(
    target_membership UUID DEFAULT 'b6000000-0000-4000-8000-000000000002',
    source_version UUID DEFAULT NULL, operation_key UUID DEFAULT gen_random_uuid()
) RETURNS TABLE(action_id UUID, cycle_id UUID, created_at TIMESTAMPTZ) LANGUAGE SQL AS $$
    SELECT * FROM public.winwin_create_assigned_action(
        'b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001',
        coalesce(source_version, (SELECT v.care_update_version_id FROM public.winwin_care_update_versions v
            JOIN public.winwin_care_updates u ON u.care_update_id = v.care_update_id
            WHERE u.case_id = 'b5000000-0000-4000-8000-000000000001' ORDER BY v.published_at LIMIT 1)),
        'b2000000-0000-4000-8000-000000000002', target_membership,
        'SQL synthetic action', 'SQL synthetic reason', NULL, operation_key)
$$;
CREATE FUNCTION pg_temp.denied(target_membership UUID DEFAULT 'b6000000-0000-4000-8000-000000000002', source_version UUID DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    PERFORM * FROM pg_temp.create_action(target_membership, source_version);
    RAISE EXCEPTION 'Expected denial';
EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE; END IF;
END;
$$;

SELECT pg_temp.assert((SELECT count(*) = 8 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('winwin_actions','winwin_responsibility_cycles','winwin_action_transition_events',
        'winwin_case_activity_counters','winwin_case_activity_events','winwin_action_audit_events','winwin_action_audit_proofs','winwin_action_command_receipts')
      AND c.relrowsecurity AND c.relforcerowsecurity), 'all eight tables force fail-closed RLS');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) roles(name)
    WHERE n.nspname='public' AND c.relname IN ('winwin_actions','winwin_responsibility_cycles','winwin_action_transition_events',
        'winwin_case_activity_counters','winwin_case_activity_events','winwin_action_audit_events','winwin_action_audit_proofs','winwin_action_command_receipts')
      AND has_table_privilege(roles.name, c.oid, 'SELECT,INSERT,UPDATE,DELETE')), 'no direct client/maintenance table privilege');
SELECT pg_temp.assert(NOT has_function_privilege('authenticated','winwin_private.resolve_action_path(uuid,uuid,text[],text,timestamptz)','EXECUTE')
    AND NOT has_function_privilege('anon','public.winwin_create_assigned_action(uuid,uuid,uuid,uuid,uuid,text,text,timestamptz,uuid)','EXECUTE'), 'private proof and anonymous create inaccessible');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_actions), 'adapter persisted exactly one Action');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='winwin_actions'
    AND column_name IN ('state','status','current_assignee_id','current_responsibility_cycle_id')), 'Action stores no duplicate workflow/assignee truth');

SAVEPOINT stale_target;
SELECT pg_temp.denied('b6000000-0000-4000-8000-000000000003');
SELECT pg_temp.denied(source_version := gen_random_uuid());
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_actions), 'mismatched Membership and hidden source leave no Action');
ROLLBACK TO SAVEPOINT stale_target;

SAVEPOINT target_revoke;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
SELECT pg_temp.assert((SELECT state='NEEDS_REASSIGNMENT' FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001') LIMIT 1),
    'target loses all paths: projection shows gap while immutable assignment history remains');
SELECT pg_temp.assert((SELECT count(*)=0 FROM public.winwin_list_action_assignees('b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001',
    (SELECT v.care_update_version_id FROM public.winwin_care_update_versions v LIMIT 1))), 'revoked target is absent from candidates');
ROLLBACK TO SAVEPOINT target_revoke;

SAVEPOINT membership_revoke;
SELECT winwin_private.record_membership_lifecycle_event('b6000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO SAVEPOINT membership_revoke;
SELECT pg_temp.assert(TRUE, 'ended target Membership cannot be assigned');

SAVEPOINT relationship_revoke;
SELECT winwin_private.record_relationship_lifecycle_event('b7000000-0000-4000-8000-000000000002','ENDED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied();
ROLLBACK TO SAVEPOINT relationship_revoke;
SELECT pg_temp.assert(TRUE, 'ended target Relationship cannot be assigned');

SAVEPOINT split_mutation;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from
FROM public.winwin_grants CROSS JOIN (VALUES ('c8000000-0000-4000-8000-000000000004'::UUID),('c8000000-0000-4000-8000-000000000005'::UUID)) ids(id)
WHERE grant_id='b8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities VALUES
 ('c8000000-0000-4000-8000-000000000004','ACTION_CREATE',DEFAULT),
 ('c8000000-0000-4000-8000-000000000004','RECORD_VIEW',DEFAULT),
 ('c8000000-0000-4000-8000-000000000005','ACTION_ASSIGN',DEFAULT);
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES
 ('c8000000-0000-4000-8000-000000000004','CASE'),('c8000000-0000-4000-8000-000000000004','RECORD'),
 ('c8000000-0000-4000-8000-000000000005','CASE');
SELECT winwin_private.record_grant_lifecycle_event(id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM (VALUES ('c8000000-0000-4000-8000-000000000004'::UUID),('c8000000-0000-4000-8000-000000000005'::UUID)) ids(id);
SELECT pg_temp.denied();
ROLLBACK TO SAVEPOINT split_mutation;
SELECT pg_temp.assert(TRUE, 'CREATE and ASSIGN split across Grants cannot be stitched');

SAVEPOINT expired_target;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000002','REVOKED',gen_random_uuid(),gen_random_uuid());
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
SELECT 'c8000000-0000-4000-8000-000000000006',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,
    statement_timestamp()-interval '2 days', statement_timestamp()-interval '1 day'
FROM public.winwin_grants WHERE grant_id='b8000000-0000-4000-8000-000000000002';
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES
 ('c8000000-0000-4000-8000-000000000006','ACTION_ACCEPT'),('c8000000-0000-4000-8000-000000000006','RECORD_VIEW');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES ('c8000000-0000-4000-8000-000000000006','RECORD');
-- Owner-only adversarial fixture: latest state is active despite expired validity.
INSERT INTO public.winwin_grant_lifecycle_events(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id)
SELECT grant_id,grantee_identity_id,membership_id,relationship_id,case_id,'ACTIVATED',gen_random_uuid()
FROM public.winwin_grants WHERE grant_id='c8000000-0000-4000-8000-000000000006';
SELECT pg_temp.denied();
ROLLBACK TO SAVEPOINT expired_target;
SELECT pg_temp.assert(TRUE, 'expired target Grant fails even with ACTIVATED latest state');

SAVEPOINT integrity;
DO $$ BEGIN
    BEGIN
        UPDATE public.winwin_actions SET title=title;
        RAISE EXCEPTION 'Expected immutability';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        IF SQLERRM NOT LIKE '%IMMUTABLE%' THEN RAISE; END IF;
    END;
    BEGIN
        INSERT INTO public.winwin_responsibility_cycles(cycle_id,action_id,case_id,assigner_identity_id,assigner_membership_id,assignee_identity_id,assignee_membership_id,assignee_display_name,state,assigned_at)
        SELECT gen_random_uuid(),action_id,case_id,assigner_identity_id,assigner_membership_id,assignee_identity_id,assignee_membership_id,assignee_display_name,state,assigned_at
        FROM public.winwin_responsibility_cycles LIMIT 1;
        RAISE EXCEPTION 'Expected uniqueness';
    EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
ROLLBACK TO SAVEPOINT integrity;
SELECT pg_temp.assert(TRUE, 'immutable Action and sole effective cycle constraints hold');

CREATE FUNCTION pg_temp.reject_audit() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'WINWIN_TEST_AUDIT_FAILURE'; END;
$$;
SAVEPOINT audit_failure;
CREATE TRIGGER test_reject_action_audit BEFORE INSERT ON public.winwin_action_audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_audit();
DO $$ BEGIN
    BEGIN
        PERFORM * FROM pg_temp.create_action();
        RAISE EXCEPTION 'Expected atomic failure';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        IF SQLERRM <> 'WINWIN_TEST_AUDIT_FAILURE' THEN RAISE; END IF;
    END;
END $$;
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_actions)
    AND (SELECT count(*)=1 FROM public.winwin_responsibility_cycles)
    AND (SELECT count(*)=2 FROM public.winwin_action_transition_events)
    AND (SELECT count(*)=2 FROM public.winwin_case_activity_events)
    AND (SELECT count(*)=2 FROM public.winwin_action_audit_events)
    AND (SELECT count(*)=8 FROM public.winwin_action_audit_proofs)
    AND (SELECT count(*)=1 FROM public.winwin_action_command_receipts)
    AND (SELECT last_sequence=2 FROM public.winwin_case_activity_counters LIMIT 1), 'audit failure rolls back Action/cycle/events/proofs/receipt/activity counter');
ROLLBACK TO SAVEPOINT audit_failure;

SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
    AND table_name IN ('winwin_action_audit_events','winwin_action_audit_proofs','winwin_case_activity_events')
    AND column_name IN ('title','reason','content','password','display_name')), 'audit/activity contain no care or profile payload');
ROLLBACK;
\echo PASS: Action adversarial checks rolled back with original adapter data preserved
