\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE results(label TEXT PRIMARY KEY);
CREATE FUNCTION pg_temp.assert_true(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
 IF NOT coalesce(ok,false) THEN RAISE EXCEPTION 'FAIL: %',label; END IF;
 INSERT INTO results VALUES(label); RAISE NOTICE 'PASS: %',label; END $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
 BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=expected OR SQLERRM=expected THEN RETURN; END IF; RAISE; END;
 RAISE EXCEPTION 'FAIL: unexpectedly succeeded: %',command; END $$;
CREATE FUNCTION pg_temp.digest() RETURNS JSONB LANGUAGE plpgsql AS $$ DECLARE t RECORD; d TEXT; r JSONB:='{}'; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' LOOP
 EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',t.tablename) INTO d;
 r:=r||jsonb_build_object(t.tablename,d); END LOOP; RETURN r; END $$;
SELECT winwin_acceptance_harness.login('c');
CREATE TEMP TABLE original AS SELECT pg_temp.digest() AS digest;
-- Local owner-only failure triggers are rolled back with this test. No production bypass.
CREATE FUNCTION pg_temp.inject_failure() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'TEST_INJECTED_FAILURE'; END $$;
DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['winwin_invitation_acceptances','winwin_case_memberships','winwin_membership_lifecycle_events',
 'winwin_membership_issuances','winwin_invitation_membership_issuances','winwin_case_relationships','winwin_grants',
 'winwin_grant_capabilities','winwin_grant_scopes','winwin_invitation_formations','winwin_active_memberships',
 'winwin_relationship_lifecycle_events','winwin_grant_lifecycle_events'] LOOP
 EXECUTE format('CREATE TRIGGER test_acceptance_failure BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION pg_temp.inject_failure()',t);
 PERFORM pg_temp.denied('SELECT winwin_acceptance_harness.accept(''same'')','TEST_INJECTED_FAILURE');
 EXECUTE format('DROP TRIGGER test_acceptance_failure ON public.%I',t);
 PERFORM pg_temp.assert_true(pg_temp.digest()=(SELECT digest FROM original),'atomic rollback at '||t);
 END LOOP; END $$;
DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['winwin_invitation_acceptances','winwin_case_relationships','winwin_grants',
 'winwin_grant_capabilities','winwin_grant_scopes','winwin_invitation_formations',
 'winwin_relationship_lifecycle_events','winwin_grant_lifecycle_events'] LOOP
 EXECUTE format('CREATE TRIGGER test_reuse_failure BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION pg_temp.inject_failure()',t);
 PERFORM pg_temp.denied('SELECT winwin_acceptance_harness.accept(''reuse'')','TEST_INJECTED_FAILURE');
 EXECUTE format('DROP TRIGGER test_reuse_failure ON public.%I',t);
 PERFORM pg_temp.assert_true(pg_temp.digest()=(SELECT digest FROM original),'reused Member rollback at '||t);
 END LOOP; END $$;
SAVEPOINT revoke;
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='accept-issuer-1';
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''same'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO revoke;
SAVEPOINT end_relation;
SELECT winwin_private.record_relationship_lifecycle_event(relationship_id,'ENDED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='accept-issuer-1';
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''same'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO end_relation;
SAVEPOINT end_member;
SELECT winwin_private.record_membership_lifecycle_event(membership_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='accept-issuer-1';
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''same'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO end_member;
SAVEPOINT unbind;
UPDATE public.winwin_identity_actor_bindings SET ended_at=clock_timestamp(),end_reason='TEST' WHERE identity_id='b2000000-0000-4000-8000-000000000003' AND ended_at IS NULL;
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''same'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO unbind;
SELECT pg_temp.assert_true(pg_temp.digest()=(SELECT digest FROM original),'invalid current issuer / recipient rejects without writes');
CREATE TEMP TABLE accepted AS SELECT winwin_acceptance_harness.accept('same') AS receipt;
SELECT pg_temp.assert_true((SELECT winwin_acceptance_harness.accept('same')=receipt FROM accepted),'original invitation receipt idempotent');
SELECT pg_temp.assert_true((SELECT count(*)=4 AND array_agg(capability_key ORDER BY capability_key)=ARRAY['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_START','RECORD_VIEW']
 FROM public.winwin_grant_capabilities WHERE grant_id=(SELECT (receipt->>'grant_id')::uuid FROM accepted))
 AND (SELECT count(*)=1 AND min(scope_key)='RECORD' FROM public.winwin_grant_scopes WHERE grant_id=(SELECT (receipt->>'grant_id')::uuid FROM accepted)),
 'exact approved expansion on one Grant, no CASE or invitation authority');
SELECT pg_temp.assert_true((SELECT m.source_type='INVITATION' AND m.source_reference_id=a.invitation_id AND m.created_at=a.accepted_at
 AND i.issued_at=a.accepted_at AND x.invitation_id=a.invitation_id FROM public.winwin_invitation_acceptances a
 JOIN public.winwin_invitation_formations f ON f.invitation_id=a.invitation_id
 JOIN public.winwin_case_memberships m ON m.membership_id=f.membership_id
 JOIN public.winwin_membership_issuances i ON i.membership_id=m.membership_id
 JOIN public.winwin_invitation_membership_issuances x ON x.membership_id=m.membership_id),
 'consent server time and invitation-specific 019 issuer provenance');
CREATE TEMP TABLE reused AS SELECT winwin_acceptance_harness.accept('reuse') AS receipt;
SELECT pg_temp.assert_true((SELECT NOT (receipt->>'membership_created')::boolean
 AND to_jsonb(m)=o.member AND to_jsonb(i)=o.issuance
 AND (SELECT jsonb_agg(to_jsonb(e) ORDER BY event_order) FROM public.winwin_membership_lifecycle_events e WHERE e.membership_id=m.membership_id)=o.events
 AND NOT EXISTS(SELECT 1 FROM public.winwin_invitation_membership_issuances x WHERE x.membership_id=m.membership_id)
 FROM reused CROSS JOIN winwin_acceptance_harness.original_members o
 JOIN public.winwin_case_memberships m ON m.membership_id=o.membership_id
 JOIN public.winwin_membership_issuances i ON i.membership_id=m.membership_id
 WHERE o.membership_id=(SELECT (receipt->>'membership_id')::uuid FROM reused)),
 'reuse preserves original issuer, validity, lifecycle, and issuance provenance');
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='accept-issuer-1';
SELECT pg_temp.assert_true((SELECT winwin_acceptance_harness.accept('same')=receipt FROM accepted),'historical own receipt after issuer revoke is not renewed formation');
DO $$ DECLARE t TEXT; r TEXT; BEGIN FOREACH t IN ARRAY ARRAY['winwin_invitation_acceptances','winwin_invitation_membership_issuances','winwin_invitation_formations'] LOOP
 PERFORM pg_temp.denied(format('UPDATE public.%I SET invitation_id=invitation_id',t),'P0001');
 PERFORM pg_temp.denied(format('DELETE FROM public.%I',t),'P0001');
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
 EXECUTE format('SET LOCAL ROLE %I',r);
 PERFORM pg_temp.denied(format('SELECT * FROM public.%I',t),'42501');
 PERFORM pg_temp.denied(format('INSERT INTO public.%I DEFAULT VALUES',t),'42501');
 IF r<>'authenticated' THEN PERFORM pg_temp.denied('SELECT public.winwin_accept_invitation(NULL,NULL,NULL,NULL,NULL)','42501'); END IF;
 EXECUTE 'RESET ROLE'; END LOOP;
 PERFORM pg_temp.assert_true((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=('public.'||t)::regclass)
 AND NOT EXISTS(SELECT 1 FROM pg_policy WHERE polrelid=('public.'||t)::regclass),'immutable private forced RLS '||t);
 END LOOP; END $$;
-- Future starts and unbounded participation are storable proposals, not acceptances.
SELECT winwin_acceptance_harness.login('c');
SELECT pg_temp.denied($sql$SELECT winwin_private.validate_basic_collaborator_terms(
 winwin_acceptance_harness.case_id(12),'b2000000-0000-4000-8000-000000000003',
 winwin_proposal_harness.terms(winwin_acceptance_harness.case_id(12))||jsonb_build_object(
 'valid_from','2097-01-01T00:00:00Z','valid_until','2096-01-01T00:00:00Z','expires_at','2095-01-01T00:00:00Z'))$sql$,
 'WINWIN_INVALID_INVITATION_TERMS');
SELECT pg_sleep(1.1);
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''expired-invitation'')','WINWIN_INVITATION_NOT_ELIGIBLE');
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''future-a'')','WINWIN_INVITATION_NOT_ELIGIBLE');
SELECT pg_temp.denied('SELECT winwin_acceptance_harness.accept(''unbounded'')','WINWIN_INVITATION_NOT_ELIGIBLE');
SELECT pg_temp.assert_true(NOT EXISTS(SELECT 1 FROM public.winwin_invitation_acceptances WHERE invitation_id IN
 (SELECT (args->>'p_invitation_id')::uuid FROM winwin_acceptance_harness.invitations WHERE label IN ('expired-invitation','future-a','unbounded'))),
 'expired, future-start and unbounded proposals create no acceptance or authority');
CREATE TEMP TABLE ended_pending AS SELECT winwin_acceptance_harness.accept('ended-pending') AS receipt;
SELECT pg_temp.assert_true((SELECT (receipt->>'membership_created')::boolean FROM ended_pending),
 'conclusively ended pending generation does not permanently block a new generation');
CREATE TEMP TABLE revoked_replacement AS SELECT winwin_acceptance_harness.accept('revoked-generation') AS receipt;
SELECT pg_temp.assert_true((SELECT (receipt->>'membership_created')::boolean
 AND (receipt->>'membership_id')::uuid<>(SELECT membership_id FROM winwin_acceptance_harness.members WHERE label='revoked-generation')
 FROM revoked_replacement),'revoked Membership is never revived');
SELECT count(*) AS grouped_pass_assertions FROM results;
ROLLBACK;
