\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

BEGIN;
CREATE SCHEMA winwin_care_update_test;
CREATE TABLE winwin_care_update_test.results(name text PRIMARY KEY,outcome text NOT NULL CHECK(outcome='PASS'));
CREATE FUNCTION winwin_care_update_test.assert_true(p_name text,p_ok boolean)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT COALESCE(p_ok,false) THEN RAISE EXCEPTION 'SLICE_1A_TEST_FAILED: %',p_name; END IF;
 INSERT INTO winwin_care_update_test.results VALUES(p_name,'PASS');
END $$;
CREATE FUNCTION winwin_care_update_test.expect_error(p_name text,p_sql text,p_message text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE actual text;
BEGIN
 BEGIN EXECUTE p_sql; RAISE EXCEPTION 'EXPECTED_ERROR_MISSING';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN GET STACKED DIAGNOSTICS actual=MESSAGE_TEXT; END;
 IF actual IS DISTINCT FROM p_message THEN RAISE EXCEPTION 'UNSAFE_ERROR: expected %, got %',p_message,actual; END IF;
 INSERT INTO winwin_care_update_test.results VALUES(p_name,'PASS');
END $$;

-- A, B, C and negative-control identities. C has no target-Case authority.
INSERT INTO public.winwin_actor_references(actor_reference_id) SELECT gen_random_uuid() FROM generate_series(1,8);
CREATE TEMP TABLE actor_fixture AS SELECT actor_reference_id,row_number() over(order by actor_reference_id) n FROM public.winwin_actor_references ORDER BY actor_reference_id DESC LIMIT 8;
CREATE TEMP TABLE identity_fixture(n integer PRIMARY KEY,identity_id uuid,membership_id uuid,relationship_id uuid,grant_id uuid,subject_id uuid);
INSERT INTO identity_fixture
SELECT n,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid() FROM generate_series(1,8) n;
INSERT INTO public.winwin_identities(identity_id) SELECT identity_id FROM identity_fixture;
INSERT INTO public.winwin_account_actor_links(account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at)
SELECT gen_random_uuid(),'SUPABASE',f.subject_id::text,a.actor_reference_id,statement_timestamp()-interval '1 minute'
FROM identity_fixture f JOIN actor_fixture a USING(n);
INSERT INTO public.winwin_identity_actor_bindings(identity_actor_binding_id,identity_id,actor_reference_id,effective_at)
SELECT gen_random_uuid(),f.identity_id,a.actor_reference_id,statement_timestamp()-interval '1 minute'
FROM identity_fixture f JOIN actor_fixture a USING(n);

CREATE TEMP TABLE case_fixture AS SELECT gen_random_uuid() case_a,gen_random_uuid() case_other;
INSERT INTO public.winwin_cases(case_id,created_by_identity_id)
SELECT case_a,(SELECT identity_id FROM identity_fixture WHERE n=1) FROM case_fixture
UNION ALL SELECT case_other,(SELECT identity_id FROM identity_fixture WHERE n=3) FROM case_fixture;

-- A(1), B(2), revoked(4), expired(5), wrong-scope(6), split-path(7), reader-no-create(8).
INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from,valid_until)
SELECT f.membership_id,f.identity_id,c.case_a,'DIRECT_GRANT',statement_timestamp()-interval '1 minute',
       CASE WHEN f.n=5 THEN statement_timestamp()-interval '1 second' ELSE NULL END
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n IN (1,2,4,5,6,7,8);
INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from)
SELECT f.membership_id,f.identity_id,c.case_other,'DIRECT_GRANT',statement_timestamp()-interval '1 minute'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n=3;
SELECT winwin_private.record_membership_lifecycle_event(f.membership_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM identity_fixture f WHERE f.n IN (1,2,3,4,6,7,8);
INSERT INTO public.winwin_membership_lifecycle_events(
 membership_lifecycle_event_id,membership_id,identity_id,case_id,event_type,correlation_id,occurred_at)
SELECT gen_random_uuid(),f.membership_id,f.identity_id,c.case_a,'ACTIVATED',gen_random_uuid(),statement_timestamp()-interval '30 seconds'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n=5;
INSERT INTO public.winwin_active_memberships(membership_id,identity_id,case_id,activated_at)
SELECT f.membership_id,f.identity_id,c.case_a,statement_timestamp()-interval '30 seconds'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n=5;

INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
SELECT f.relationship_id,f.membership_id,f.identity_id,
       CASE WHEN f.n=3 THEN c.case_other ELSE c.case_a END,'FAMILY','SLICE_1A_TEST',statement_timestamp()-interval '1 minute'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n IN (1,2,3,4,5,6,7,8);
SELECT winwin_private.record_relationship_lifecycle_event(f.relationship_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM identity_fixture f WHERE f.n IN (1,2,3,4,6,7,8);
INSERT INTO public.winwin_relationship_lifecycle_events(
 relationship_lifecycle_event_id,relationship_id,membership_id,identity_id,case_id,event_type,correlation_id,occurred_at)
SELECT gen_random_uuid(),f.relationship_id,f.membership_id,f.identity_id,c.case_a,'ACTIVATED',gen_random_uuid(),statement_timestamp()-interval '30 seconds'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n=5;

INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until)
SELECT f.grant_id,f.identity_id,f.membership_id,f.relationship_id,
       CASE WHEN f.n=3 THEN c.case_other ELSE c.case_a END,'SLICE_1A_TEST','DIRECT_GRANT',statement_timestamp()-interval '1 minute',
       CASE WHEN f.n=5 THEN statement_timestamp()-interval '1 second' ELSE NULL END
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n IN (1,2,3,4,5,6,7,8);
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
SELECT grant_id,'RECORD_VIEW' FROM identity_fixture WHERE n IN (1,2,3,4,5,8);
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
SELECT grant_id,'CARE_UPDATE_CREATE' FROM identity_fixture WHERE n IN (1,3,4,5,6,7);
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key)
SELECT grant_id,'CASE' FROM identity_fixture WHERE n IN (1,2,3,4,5,8);
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key)
SELECT grant_id,'RECORD' FROM identity_fixture WHERE n IN (1,2,3,4,5,6,8);
SELECT winwin_private.record_grant_lifecycle_event(f.grant_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM identity_fixture f WHERE f.n IN (1,2,3,4,6,7,8);
INSERT INTO public.winwin_grant_lifecycle_events(
 grant_lifecycle_event_id,grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id,occurred_at)
SELECT gen_random_uuid(),f.grant_id,f.identity_id,f.membership_id,f.relationship_id,c.case_a,'ACTIVATED',gen_random_uuid(),statement_timestamp()-interval '30 seconds'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n=5;
SELECT winwin_private.record_grant_lifecycle_event((SELECT grant_id FROM identity_fixture WHERE n=4),'REVOKED',gen_random_uuid(),gen_random_uuid(),NULL,NULL,'TEST');

-- Give split-path identity 7 a second grant containing CASE but no create capability.
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT gen_random_uuid(),f.identity_id,f.membership_id,f.relationship_id,c.case_a,'SLICE_1A_TEST','DIRECT_GRANT',statement_timestamp()-interval '1 minute'
FROM identity_fixture f CROSS JOIN case_fixture c WHERE f.n=7 RETURNING grant_id \gset split_
INSERT INTO public.winwin_grant_scopes VALUES(:'split_grant_id','CASE',statement_timestamp());
SELECT winwin_private.record_grant_lifecycle_event(:'split_grant_id', 'ACTIVATED',gen_random_uuid(),gen_random_uuid());

INSERT INTO public.winwin_care_needs(care_need_id,case_id,label)
SELECT gen_random_uuid(),case_a,'每日照顧狀況' FROM case_fixture RETURNING care_need_id \gset need_

-- A reads context and publishes. Client supplies no author, Membership, account link, or publication time.
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=1),true);
SELECT * FROM public.winwin_list_case_care_context((SELECT identity_id FROM identity_fixture WHERE n=1),(SELECT case_a FROM case_fixture)) \gset context_
SELECT winwin_care_update_test.assert_true('A reads Case and CareNeed',:'context_care_need_id'::uuid=:'need_care_need_id'::uuid);
SELECT * FROM public.winwin_publish_care_update(
 (SELECT identity_id FROM identity_fixture WHERE n=1),(SELECT case_a FROM case_fixture),:'need_care_need_id',
 'OBSERVATION','今天精神較好','家屬當面觀察',NULL,'CASE_SHARED','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') \gset first_
SELECT * FROM public.winwin_publish_care_update(
 (SELECT identity_id FROM identity_fixture WHERE n=1),(SELECT case_a FROM case_fixture),:'need_care_need_id',
 'OBSERVATION','今天精神較好','家屬當面觀察',NULL,'CASE_SHARED','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') \gset replay_
SELECT winwin_care_update_test.assert_true('exact retry returns same IDs',
 :'first_care_update_id'=:'replay_care_update_id' AND :'first_care_update_version_id'=:'replay_care_update_version_id');
SELECT winwin_care_update_test.assert_true('one envelope version receipt after retry',
 (SELECT count(*)=1 FROM public.winwin_care_updates) AND
 (SELECT count(*)=1 FROM public.winwin_care_update_versions) AND
 (SELECT count(*)=1 FROM public.winwin_care_update_command_receipts));
SELECT winwin_care_update_test.assert_true('server controls exact provenance',EXISTS(
 SELECT 1 FROM public.winwin_care_updates u JOIN identity_fixture f ON f.n=1
 JOIN public.winwin_account_actor_links l ON l.provider_subject_id=f.subject_id::text
 WHERE u.care_update_id=:'first_care_update_id' AND u.author_identity_id=f.identity_id
   AND u.author_membership_id=f.membership_id AND u.published_by_account_actor_link_id=l.account_actor_link_id));
SELECT winwin_care_update_test.expect_error('envelope destructive edit rejected',format(
 $$UPDATE public.winwin_care_updates SET category='ARRANGEMENT' WHERE care_update_id=%L$$,:'first_care_update_id'),
 'WINWIN_IMMUTABLE_ROW');
SELECT winwin_care_update_test.expect_error('published version delete rejected',format(
 $$DELETE FROM public.winwin_care_update_versions WHERE care_update_version_id=%L$$,:'first_care_update_version_id'),
 'WINWIN_IMMUTABLE_ROW');
SELECT winwin_care_update_test.expect_error('receipt destructive edit rejected',
 $$UPDATE public.winwin_care_update_command_receipts SET request_hash=repeat('0',64)$$,
 'WINWIN_IMMUTABLE_ROW');

SELECT winwin_care_update_test.expect_error('conflicting retry is safe',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,%L,'OBSERVATION','different','家屬當面觀察',NULL,'CASE_SHARED','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$,
 (SELECT identity_id FROM identity_fixture WHERE n=1),(SELECT case_a FROM case_fixture),:'need_care_need_id'),'WINWIN_CONFLICT');

-- B reads, cannot publish. C and a wrong-Case actor receive the same empty read evidence.
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=2),true);
SELECT winwin_care_update_test.assert_true('B reads published update',
 (SELECT count(*)=1 FROM public.winwin_list_care_updates((SELECT identity_id FROM identity_fixture WHERE n=2),(SELECT case_a FROM case_fixture))));
SELECT winwin_care_update_test.expect_error('B cannot publish',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'ARRANGEMENT','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=2),(SELECT case_a FROM case_fixture)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');

SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=3),true);
SELECT winwin_care_update_test.assert_true('C and wrong Case receive no evidence',
 (SELECT count(*)=0 FROM public.winwin_list_case_care_context((SELECT identity_id FROM identity_fixture WHERE n=3),(SELECT case_a FROM case_fixture))) AND
 (SELECT count(*)=0 FROM public.winwin_list_care_updates((SELECT identity_id FROM identity_fixture WHERE n=3),(SELECT case_a FROM case_fixture))));
SELECT winwin_care_update_test.assert_true('same relationship label does not authorize wrong person',
 (SELECT count(*)=0 FROM public.winwin_list_care_updates((SELECT identity_id FROM identity_fixture WHERE n=3),(SELECT case_a FROM case_fixture))));
SELECT winwin_care_update_test.assert_true('missing target-Case Membership reveals no evidence',
 (SELECT count(*)=0 FROM public.winwin_list_case_care_context((SELECT identity_id FROM identity_fixture WHERE n=3),(SELECT case_a FROM case_fixture))));
SELECT winwin_care_update_test.expect_error('C publish is non-enumerating',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'OBSERVATION','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=3),(SELECT case_a FROM case_fixture)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');

-- Revoked, wrong-scope, split-path, reader-only, and unbound Identity controls.
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=1),true);
SELECT winwin_care_update_test.expect_error('unbound selected Identity denied',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'OBSERVATION','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=2),(SELECT case_a FROM case_fixture)),
 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=4),true);
SELECT winwin_care_update_test.expect_error('revoked Grant denied',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'OBSERVATION','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=4),(SELECT case_a FROM case_fixture)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=5),true);
SELECT winwin_care_update_test.expect_error('expired authority path denied',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'OBSERVATION','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=5),(SELECT case_a FROM case_fixture)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=6),true);
SELECT winwin_care_update_test.expect_error('wrong scope denied',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'OBSERVATION','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=6),(SELECT case_a FROM case_fixture)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT set_config('request.jwt.claim.sub',(SELECT subject_id::text FROM identity_fixture WHERE n=7),true);
SELECT winwin_care_update_test.expect_error('split Grant path denied',format(
 $$SELECT * FROM public.winwin_publish_care_update(%L,%L,NULL,'OBSERVATION','x','y',NULL,'CASE_SHARED',gen_random_uuid())$$,
 (SELECT identity_id FROM identity_fixture WHERE n=7),(SELECT case_a FROM case_fixture)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');

SELECT winwin_care_update_test.assert_true('failed operations leave no partial authority state',
 (SELECT count(*)=1 FROM public.winwin_care_updates) AND (SELECT count(*)=1 FROM public.winwin_care_update_versions));
SELECT winwin_care_update_test.assert_true('client has no direct authority table privilege',
 NOT has_table_privilege('authenticated','public.winwin_care_updates','INSERT,UPDATE,DELETE')
 AND NOT has_table_privilege('authenticated','public.winwin_care_update_versions','INSERT,UPDATE,DELETE')
 AND NOT has_table_privilege('authenticated','public.winwin_care_update_command_receipts','UPDATE,DELETE'));

TABLE winwin_care_update_test.results ORDER BY name;
ROLLBACK;
