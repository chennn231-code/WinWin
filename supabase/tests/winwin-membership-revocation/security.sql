\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub',(SELECT subject::TEXT FROM winwin_membership_revocation_harness.subjects WHERE label='a'),true);
CREATE FUNCTION pg_temp.assert(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
    IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %',label; END IF; RAISE NOTICE 'PASS: %',label;
END $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
    BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE=expected OR SQLERRM=expected THEN RETURN; END IF; RAISE;
    END; RAISE EXCEPTION 'Expected denial: %',expected;
END $$;
CREATE FUNCTION pg_temp.revoke(label TEXT DEFAULT 'target',key UUID DEFAULT 'a0000000-0000-4000-8000-000000000001')
RETURNS TABLE(membership_id UUID,revoked_at TIMESTAMPTZ,ended_cycle_count BIGINT) LANGUAGE SQL AS $$
    SELECT r.* FROM winwin_membership_revocation_harness.participants p
    CROSS JOIN LATERAL public.winwin_revoke_membership('b2000000-0000-4000-8000-000000000001',
        'a5000000-0000-4000-8000-000000000001',p.membership_id,$2) r WHERE p.label=$1
$$;
CREATE TEMP TABLE original_rows(table_name TEXT PRIMARY KEY,rows JSONB NOT NULL);
DO $$ DECLARE item RECORD; rows JSONB; BEGIN
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' LOOP
        EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) FROM public.%I t',item.tablename) INTO rows;
        INSERT INTO original_rows VALUES(item.tablename,rows);
    END LOOP;
END $$;
CREATE FUNCTION pg_temp.unchanged(all_state BOOLEAN DEFAULT TRUE) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE item RECORD; rows JSONB; BEGIN
    FOR item IN SELECT * FROM original_rows LOOP
        IF NOT all_state AND item.table_name IN ('winwin_active_memberships','winwin_case_activity_counters') THEN CONTINUE; END IF;
        EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) FROM public.%I t',item.table_name) INTO rows;
        IF NOT (item.rows <@ rows) OR (all_state AND NOT rows <@ item.rows) THEN RAISE EXCEPTION 'Changed historical/state rows: %',item.table_name; END IF;
    END LOOP;
END $$;
SELECT pg_temp.assert((SELECT count(*)=2 FROM pg_class WHERE oid IN
    ('public.winwin_membership_revocations'::regclass,'public.winwin_membership_revocation_receipts'::regclass)
    AND relrowsecurity AND relforcerowsecurity),'new revocation tables force RLS');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM (VALUES('anon'),('authenticated'),('service_role')) roles(name)
    CROSS JOIN (VALUES('winwin_membership_revocations'),('winwin_membership_revocation_receipts'),('winwin_membership_issuances'),
    ('winwin_case_memberships'),('winwin_membership_lifecycle_events'),('winwin_active_memberships'),
    ('winwin_responsibility_cycles'),('winwin_responsibility_cycle_ends'),('winwin_action_transition_events'),('winwin_action_audit_events')) tables(name)
    WHERE has_table_privilege(roles.name,'public.'||tables.name,'SELECT,INSERT,UPDATE,DELETE')),'existing and new direct authority table ACLs remain closed');
SELECT pg_temp.assert(has_function_privilege('authenticated','public.winwin_revoke_membership(uuid,uuid,uuid,uuid)','EXECUTE')
    AND NOT has_function_privilege('anon','public.winwin_revoke_membership(uuid,uuid,uuid,uuid)','EXECUTE')
    AND NOT has_function_privilege('service_role','public.winwin_revoke_membership(uuid,uuid,uuid,uuid)','EXECUTE')
    AND NOT has_function_privilege('authenticated','winwin_private.guard_membership_cycle_end()','EXECUTE'),'public command is authenticated-only and trigger private');
SELECT pg_temp.assert((SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_proc
    WHERE oid='public.winwin_revoke_membership(uuid,uuid,uuid,uuid)'::regprocedure),'RPC fixed empty search path');

SAVEPOINT anon;
SELECT set_config('request.jwt.claim.sub','',true);
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_UNAUTHENTICATED');
ROLLBACK TO anon;
SAVEPOINT nonissuer;
SELECT set_config('request.jwt.claim.sub',(SELECT subject::TEXT FROM winwin_membership_revocation_harness.subjects WHERE label='b'),true);
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied($q$SELECT public.winwin_revoke_membership('b2000000-0000-4000-8000-000000000002',
    'a5000000-0000-4000-8000-000000000001',(SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='target'),gen_random_uuid())$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(EXISTS(SELECT 1 FROM winwin_private.resolve_action_path('b2000000-0000-4000-8000-000000000002',
    'a5000000-0000-4000-8000-000000000001',ARRAY['ACCESS_REVOKE'],'CASE',clock_timestamp())),'nonissuer with complete REVOKE authority still denied; account spoof denied');
ROLLBACK TO nonissuer;
SELECT pg_temp.denied('SELECT pg_temp.revoke(''other'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied('SELECT pg_temp.revoke(''old-same-identity'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'legacy unknown issuer fails closed despite explicitly issued Grant; no inference');
SELECT pg_temp.denied($q$SELECT public.winwin_revoke_membership('b2000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000001',(SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='target'),gen_random_uuid())$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied($q$SELECT public.winwin_revoke_membership(NULL,
    'a5000000-0000-4000-8000-000000000001',(SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='target'),gen_random_uuid())$q$,'WINWIN_INVALID_INPUT');
SELECT pg_temp.denied('UPDATE public.winwin_membership_issuances SET issued_by_identity_id=identity_id','P0001');
SAVEPOINT invalid_provenance;
ALTER TABLE public.winwin_membership_issuances DISABLE TRIGGER trg_winwin_membership_issuances_immutable;
SELECT pg_temp.denied($q$UPDATE public.winwin_membership_issuances SET issued_by_membership_id=
    'a6000000-0000-4000-8000-000000000002' WHERE membership_id=(SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='target')$q$,'23503');
ROLLBACK TO invalid_provenance;
SELECT pg_temp.assert(TRUE,'immutable typed provenance rejects forged issuer; cross-Case/null input denied');

SAVEPOINT issuer_membership;
SELECT winwin_private.record_membership_lifecycle_event('a6000000-0000-4000-8000-000000000001','ENDED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT winwin_membership_revocation_harness.participant('replacement-issuer','b2000000-0000-4000-8000-000000000001',NULL,FALSE);
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'issuer must retain original exact Membership, not just same Identity with new authority');
ROLLBACK TO issuer_membership;
SAVEPOINT issuer_relationship;
SELECT winwin_private.record_relationship_lifecycle_event(relationship_id,'ENDED',gen_random_uuid(),gen_random_uuid())
    FROM winwin_membership_revocation_harness.participants WHERE label='issuer';
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO issuer_relationship;
SAVEPOINT issuer_grant;
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid())
    FROM winwin_membership_revocation_harness.participants WHERE label='issuer';
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from FROM public.winwin_grants
CROSS JOIN (VALUES('aa800000-0000-4000-8000-000000000001'::UUID),('aa800000-0000-4000-8000-000000000002'::UUID)) ids(id)
WHERE grant_id=(SELECT grant_id FROM winwin_membership_revocation_harness.participants WHERE label='issuer');
INSERT INTO public.winwin_grant_capabilities VALUES('aa800000-0000-4000-8000-000000000001','ACCESS_REVOKE');
INSERT INTO public.winwin_grant_scopes VALUES('aa800000-0000-4000-8000-000000000001','RECORD'),('aa800000-0000-4000-8000-000000000002','CASE');
SELECT winwin_private.record_grant_lifecycle_event(id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
    FROM (VALUES('aa800000-0000-4000-8000-000000000001'::UUID),('aa800000-0000-4000-8000-000000000002'::UUID)) ids(id);
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'current issuer Member/Relationship/Grant required; split capability/scope cannot authorize');
ROLLBACK TO issuer_grant;
SAVEPOINT expired_issuer;
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid())
    FROM winwin_membership_revocation_harness.participants WHERE label='issuer';
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
    SELECT 'aa800000-0000-4000-8000-000000000003',grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,
        clock_timestamp()-interval '1 minute',clock_timestamp()+interval '2 seconds' FROM public.winwin_grants
    WHERE grant_id=(SELECT grant_id FROM winwin_membership_revocation_harness.participants WHERE label='issuer');
INSERT INTO public.winwin_grant_capabilities VALUES('aa800000-0000-4000-8000-000000000003','ACCESS_REVOKE');
INSERT INTO public.winwin_grant_scopes VALUES('aa800000-0000-4000-8000-000000000003','CASE');
SELECT winwin_private.record_grant_lifecycle_event('aa800000-0000-4000-8000-000000000003','ACTIVATED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.assert(EXISTS(SELECT 1 FROM winwin_private.resolve_action_path('b2000000-0000-4000-8000-000000000001',
    'a5000000-0000-4000-8000-000000000001',ARRAY['ACCESS_REVOKE'],'CASE',clock_timestamp())),'short-lived replacement authority initially valid');
SELECT pg_sleep(2.1);
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'natural expiry denies original issuer even with latest ACTIVATED Grant event');
ROLLBACK TO expired_issuer;

CREATE FUNCTION pg_temp.reject_write() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'WINWIN_TEST_ATOMIC_FAILURE'; END $$;
SAVEPOINT fail_lifecycle;
CREATE TRIGGER test_member_event BEFORE INSERT ON public.winwin_membership_lifecycle_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_write();
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_TEST_ATOMIC_FAILURE');
SELECT pg_temp.unchanged();
ROLLBACK TO fail_lifecycle;
SAVEPOINT fail_closure;
CREATE TRIGGER test_member_closure BEFORE INSERT ON public.winwin_action_audit_events FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_write();
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_TEST_ATOMIC_FAILURE');
SELECT pg_temp.unchanged();
ROLLBACK TO fail_closure;
SAVEPOINT fail_receipt;
CREATE TRIGGER test_member_receipt BEFORE INSERT ON public.winwin_membership_revocation_receipts FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_write();
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_TEST_ATOMIC_FAILURE');
SELECT pg_temp.unchanged();
ROLLBACK TO fail_receipt;
SELECT pg_temp.assert(TRUE,'failure before lifecycle, during closure audit or after all closures rolls back every authority/state/history/counter row');

SAVEPOINT success;
CREATE TEMP TABLE result AS SELECT * FROM pg_temp.revoke();
SELECT pg_temp.assert((SELECT ended_cycle_count=3 FROM result),'exactly ASSIGNED, ACCEPTED and IN_PROGRESS cycles end');
SELECT pg_temp.assert((SELECT row(membership_id,revoked_at,ended_cycle_count)=(SELECT membership_id,revoked_at,ended_cycle_count FROM result) FROM pg_temp.revoke()),'same-key replay preserves exact result');
SELECT pg_temp.denied('SELECT pg_temp.revoke(key=>gen_random_uuid())','WINWIN_CONFLICT');
SELECT pg_temp.denied('SELECT pg_temp.revoke(''pending'')','WINWIN_CONFLICT');
SELECT pg_temp.unchanged(FALSE);
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_active_memberships m JOIN result r USING(membership_id))
    AND (SELECT event_type='REVOKED' FROM public.winwin_membership_lifecycle_events e JOIN result r USING(membership_id) ORDER BY event_order DESC LIMIT 1),'Member revoked through canonical lifecycle and removed only from active projection');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e
    JOIN winwin_membership_revocation_harness.actions a USING(cycle_id) WHERE a.label IN ('completed','unrelated','old-same-identity'))
    AND (SELECT revoked_grant_id IS NOT NULL AND revoked_membership_id IS NULL FROM public.winwin_responsibility_cycle_ends e
        JOIN winwin_membership_revocation_harness.actions a USING(cycle_id) WHERE a.label='already-ended'),'completed/unrelated/same-Identity-different-Membership and already-ended histories untouched');
SELECT pg_temp.denied('UPDATE public.winwin_membership_revocations SET revoked_at=clock_timestamp()','P0001');
SELECT pg_temp.denied('DELETE FROM public.winwin_membership_revocation_receipts','P0001');
SAVEPOINT invalid_closure_source;
ALTER TABLE public.winwin_responsibility_cycle_ends DISABLE TRIGGER trg_winwin_responsibility_cycle_ends_immutable;
SELECT pg_temp.denied($q$UPDATE public.winwin_responsibility_cycle_ends SET revoked_membership_id=
    (SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='target')
    WHERE cycle_id=(SELECT cycle_id FROM winwin_membership_revocation_harness.actions WHERE label='already-ended')$q$,'23514');
SELECT pg_temp.denied('UPDATE public.winwin_responsibility_cycle_ends SET revoked_membership_id=NULL WHERE revoked_membership_id IS NOT NULL','23514');
INSERT INTO public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id,event_kind,actor_identity_id,actor_membership_id,correlation_id,occurred_at)
    SELECT gen_random_uuid(),a.action_id,a.cycle_id,r.case_id,'ACCESS_REVOKED',r.revoked_by_identity_id,r.revoked_by_membership_id,r.correlation_id,r.revoked_at
    FROM winwin_membership_revocation_harness.actions a CROSS JOIN public.winwin_membership_revocations r WHERE a.label='unrelated';
SELECT pg_temp.denied($q$INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,revoked_membership_id,transition_event_id)
    SELECT a.cycle_id,a.action_id,r.case_id,'ACCESS_REVOKED',r.revoked_at,3,r.membership_id,t.event_id
    FROM winwin_membership_revocation_harness.actions a JOIN public.winwin_action_transition_events t USING(cycle_id,action_id)
    CROSS JOIN public.winwin_membership_revocations r WHERE a.label='unrelated' AND t.event_kind='ACCESS_REVOKED'$q$,'WINWIN_INVALID_MEMBERSHIP_CLOSURE');
SELECT pg_temp.assert(TRUE,'structural source check rejects absent/double causes; closure trigger rejects unrelated participant even with valid actor/event/source');
ROLLBACK TO invalid_closure_source;
SAVEPOINT lost_replay_authority;
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid())
    FROM winwin_membership_revocation_harness.participants WHERE label='issuer';
SELECT pg_temp.denied('SELECT pg_temp.revoke()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO lost_replay_authority;
SELECT pg_temp.assert(TRUE,'receipt replay still requires current authority; revocation evidence immutable');
SELECT winwin_membership_revocation_harness.participant('regrant','b2000000-0000-4000-8000-000000000004');
SELECT set_config('request.jwt.claim.sub',(SELECT subject::TEXT FROM winwin_membership_revocation_harness.subjects WHERE label='d'),true);
SELECT pg_temp.denied($q$SELECT public.winwin_accept_action('b2000000-0000-4000-8000-000000000004',
    'a5000000-0000-4000-8000-000000000001',action_id,cycle_id,1,gen_random_uuid())
    FROM winwin_membership_revocation_harness.actions WHERE label='assigned'$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert((SELECT state='NEEDS_REASSIGNMENT' AND NOT can_accept AND NOT can_start AND NOT can_complete
    FROM public.winwin_list_actions('b2000000-0000-4000-8000-000000000004','a5000000-0000-4000-8000-000000000001')
    WHERE action_id=(SELECT action_id FROM winwin_membership_revocation_harness.actions WHERE label='assigned')),'new Membership access cannot revive old explicitly ended cycle');
ROLLBACK TO success;
SELECT pg_temp.unchanged();
ROLLBACK;
