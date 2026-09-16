\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

BEGIN;
CREATE SCHEMA winwin_invariant_harness;
REVOKE ALL ON SCHEMA winwin_invariant_harness FROM PUBLIC, anon, authenticated;
CREATE TABLE winwin_invariant_harness.results(test_name text PRIMARY KEY,outcome text NOT NULL CHECK(outcome='PASS'),detail text NOT NULL);
CREATE FUNCTION winwin_invariant_harness.assert_true(p_name text,p_ok boolean,p_detail text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT COALESCE(p_ok,false) THEN RAISE EXCEPTION 'TEST_FAILED: %',p_name; END IF;
 INSERT INTO winwin_invariant_harness.results VALUES(p_name,'PASS',p_detail);
END $$;
CREATE FUNCTION winwin_invariant_harness.expect_rejection(p_name text,p_sql text,p_detail text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE rejected boolean:=false; rejection_state text;
BEGIN
 BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN rejected:=true; rejection_state:=SQLSTATE; END;
 IF NOT rejected THEN RAISE EXCEPTION 'EXPECTED_REJECTION_MISSING: %',p_name; END IF;
 INSERT INTO winwin_invariant_harness.results VALUES(p_name,'PASS',p_detail||' ['||rejection_state||']');
END $$;

SELECT winwin_invariant_harness.assert_true('anon has no table read privilege',
 NOT has_table_privilege('anon','public.winwin_cases','SELECT'),'ACL inventory is fail closed');
SELECT winwin_invariant_harness.assert_true('authenticated has no authority write privilege',
 NOT has_table_privilege('authenticated','public.winwin_actor_references','INSERT,UPDATE,DELETE'),'authority table writes are unavailable to clients');
SELECT winwin_invariant_harness.assert_true('PUBLIC cannot execute internal functions',NOT EXISTS(
 SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace,
 LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) privilege
 WHERE (n.nspname='winwin_private' OR (n.nspname='public' AND p.proname LIKE 'winwin\_%' ESCAPE '\'))
 AND privilege.grantee=0 AND privilege.privilege_type='EXECUTE'),'internal and trigger function EXECUTE is closed');

INSERT INTO public.winwin_actor_references(actor_reference_id) VALUES
 ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
INSERT INTO public.winwin_account_actor_links(account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at) VALUES
 ('11000000-0000-0000-0000-000000000001','SUPABASE','91000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',statement_timestamp()),
 ('11000000-0000-0000-0000-000000000002','SUPABASE','91000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',statement_timestamp());
INSERT INTO public.winwin_identities(identity_id) VALUES
 ('20000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002');
INSERT INTO public.winwin_identity_actor_bindings(identity_actor_binding_id,identity_id,actor_reference_id,effective_at) VALUES
 ('21000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',statement_timestamp()),
 ('21000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',statement_timestamp());
INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES
 ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002');
INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from,valid_until) VALUES
 ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','DIRECT_GRANT',statement_timestamp()-interval '1 minute',NULL),
 ('40000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','DIRECT_GRANT',statement_timestamp()-interval '1 minute',NULL),
 ('40000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','DIRECT_GRANT',statement_timestamp()-interval '2 minutes',statement_timestamp()-interval '1 minute');

SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000001','ACTIVATED','70000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-000000000001');
SELECT winwin_invariant_harness.expect_rejection('duplicate active membership blocked',
 $$SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000002','ACTIVATED','70000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000002')$$,
 'unique active projection rejects a second Identity-plus-Case lifecycle');
SELECT winwin_invariant_harness.expect_rejection('expired membership activation denied',
 $$SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000003','ACTIVATED','70000000-0000-0000-0000-000000000003','80000000-0000-0000-0000-000000000003')$$,
 'database time rejects expired Membership');

-- Simulate a projection that became stale solely because valid_until elapsed.
INSERT INTO public.winwin_active_memberships(membership_id,identity_id,case_id,activated_at)
VALUES('40000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002',statement_timestamp()-interval '90 seconds');
INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from) VALUES
 ('40000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','DIRECT_GRANT',statement_timestamp()-interval '30 seconds');
SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000004','ACTIVATED','70000000-0000-0000-0000-000000000008','80000000-0000-0000-0000-000000000008');
SELECT winwin_invariant_harness.assert_true('naturally expired Membership does not block rejoin',
 NOT EXISTS(SELECT 1 FROM public.winwin_active_memberships WHERE membership_id='40000000-0000-0000-0000-000000000003')
 AND EXISTS(SELECT 1 FROM public.winwin_active_memberships WHERE membership_id='40000000-0000-0000-0000-000000000004'),
 'database-time cleanup replaces only the stale projection and preserves both historical Membership rows');

INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
VALUES('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','FAMILY','test',statement_timestamp()-interval '1 minute');
SELECT winwin_private.record_relationship_lifecycle_event('50000000-0000-0000-0000-000000000001','ACTIVATED','70000000-0000-0000-0000-000000000011','80000000-0000-0000-0000-000000000011');
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from,valid_until) VALUES
 ('60000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','test','DIRECT_GRANT',statement_timestamp()-interval '1 minute',NULL),
 ('60000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','test','DIRECT_GRANT',statement_timestamp()-interval '2 minutes',statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_grant_capabilities VALUES('60000000-0000-0000-0000-000000000001','RECORD_VIEW',statement_timestamp());
INSERT INTO public.winwin_grant_scopes VALUES('60000000-0000-0000-0000-000000000002','CASE',statement_timestamp());
SELECT winwin_private.record_grant_lifecycle_event('60000000-0000-0000-0000-000000000001','ACTIVATED','70000000-0000-0000-0000-000000000021','80000000-0000-0000-0000-000000000021');
SELECT set_config('request.jwt.claim.sub','91000000-0000-0000-0000-000000000001',true);
SELECT winwin_invariant_harness.assert_true('cross-grant capability scope stitching denied',
 NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','RECORD_VIEW','CASE',true),
 'capability and scope must join through one active grant_id');
INSERT INTO public.winwin_grant_scopes VALUES('60000000-0000-0000-0000-000000000001','CASE',statement_timestamp());
SELECT winwin_invariant_harness.assert_true('same Grant proof succeeds',
 winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','RECORD_VIEW','CASE',true),
 'account Identity active paths capability and scope share one grant_id');
SELECT winwin_invariant_harness.assert_true('wrong identity denied',
 NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','RECORD_VIEW','CASE',true),'selected Identity is revalidated');
SELECT winwin_invariant_harness.assert_true('wrong case denied',
 NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002','RECORD_VIEW','CASE',true),'proof paths bind exact Case');

INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from,valid_until)
VALUES('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','FAMILY','expired test',statement_timestamp()-interval '2 minutes',statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_relationship_lifecycle_events(relationship_lifecycle_event_id,relationship_id,membership_id,identity_id,case_id,event_type,correlation_id,occurred_at)
VALUES('52000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','ACTIVATED','80000000-0000-0000-0000-000000000032',statement_timestamp()-interval '90 seconds');
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from) VALUES
 ('60000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','expired relationship test','DIRECT_GRANT',statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_grant_capabilities VALUES('60000000-0000-0000-0000-000000000003','ACTION_START',statement_timestamp());
INSERT INTO public.winwin_grant_scopes VALUES('60000000-0000-0000-0000-000000000003','CASE',statement_timestamp());
INSERT INTO public.winwin_grant_lifecycle_events(grant_lifecycle_event_id,grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id)
VALUES('62000000-0000-0000-0000-000000000003','60000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','ACTIVATED','80000000-0000-0000-0000-000000000033');
SELECT winwin_invariant_harness.assert_true('expired relationship denied',
 NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','ACTION_START','CASE',true),
 'database time rejects a complete Grant proof through an expired Relationship');
INSERT INTO public.winwin_grant_capabilities VALUES('60000000-0000-0000-0000-000000000002','ACTION_ACCEPT',statement_timestamp());
INSERT INTO public.winwin_grant_scopes VALUES('60000000-0000-0000-0000-000000000002','RECORD',statement_timestamp());
INSERT INTO public.winwin_grant_lifecycle_events(
 grant_lifecycle_event_id,grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,correlation_id,occurred_at)
VALUES('62000000-0000-0000-0000-000000000002','60000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',
 '40000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',
 'ACTIVATED','80000000-0000-0000-0000-000000000022',statement_timestamp()-interval '90 seconds');
SELECT winwin_invariant_harness.assert_true('expired grant denied',
 NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','ACTION_ACCEPT','RECORD',true),
 'database time rejects an otherwise complete but expired Grant proof');

SELECT winwin_private.record_grant_lifecycle_event('60000000-0000-0000-0000-000000000001','REVOKED','70000000-0000-0000-0000-000000000023','80000000-0000-0000-0000-000000000023',NULL,NULL,'TEST');
SELECT winwin_invariant_harness.assert_true('Grant lifecycle replay safe',
 winwin_private.record_grant_lifecycle_event('60000000-0000-0000-0000-000000000001','REVOKED','70000000-0000-0000-0000-000000000023','80000000-0000-0000-0000-000000000023',NULL,NULL,'TEST')
 = winwin_private.record_grant_lifecycle_event('60000000-0000-0000-0000-000000000001','REVOKED','70000000-0000-0000-0000-000000000023','80000000-0000-0000-0000-000000000023',NULL,NULL,'TEST'),
 'same Grant command returns its original event');
SELECT winwin_invariant_harness.assert_true('revoked grant denied',NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','RECORD_VIEW','CASE',true),'latest Grant lifecycle state is terminal');
SELECT winwin_invariant_harness.expect_rejection('revoked Grant cannot reactivate',
 $$SELECT winwin_private.record_grant_lifecycle_event('60000000-0000-0000-0000-000000000001','ACTIVATED','70000000-0000-0000-0000-000000000024','80000000-0000-0000-0000-000000000024')$$,'terminal Grant cannot reactivate');
SELECT winwin_private.record_relationship_lifecycle_event('50000000-0000-0000-0000-000000000001','ENDED','70000000-0000-0000-0000-000000000012','80000000-0000-0000-0000-000000000012');
SELECT winwin_invariant_harness.assert_true('Relationship lifecycle replay safe',
 winwin_private.record_relationship_lifecycle_event('50000000-0000-0000-0000-000000000001','ENDED','70000000-0000-0000-0000-000000000012','80000000-0000-0000-0000-000000000012')
 = winwin_private.record_relationship_lifecycle_event('50000000-0000-0000-0000-000000000001','ENDED','70000000-0000-0000-0000-000000000012','80000000-0000-0000-0000-000000000012'),
 'same Relationship command returns its original event');
SELECT winwin_invariant_harness.expect_rejection('ended Relationship cannot reactivate',
 $$SELECT winwin_private.record_relationship_lifecycle_event('50000000-0000-0000-0000-000000000001','ACTIVATED','70000000-0000-0000-0000-000000000013','80000000-0000-0000-0000-000000000013')$$,'terminal Relationship cannot reactivate');

SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000001','REVOKED','70000000-0000-0000-0000-000000000004','80000000-0000-0000-0000-000000000004',NULL,NULL,'TEST');
SELECT winwin_invariant_harness.assert_true('revoked membership denied',NOT winwin_private.has_authority('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','RECORD_VIEW','CASE',true),'active Membership projection is removed');
SELECT winwin_invariant_harness.expect_rejection('revoked Membership cannot reactivate',
 $$SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000001','ACTIVATED','70000000-0000-0000-0000-000000000005','80000000-0000-0000-0000-000000000005')$$,'terminal Membership cannot reactivate');
SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000002','ACTIVATED','70000000-0000-0000-0000-000000000006','80000000-0000-0000-0000-000000000006');
SELECT winwin_invariant_harness.assert_true('rejoin creates distinct lifecycle instance',
 (SELECT count(*)=2 FROM public.winwin_case_memberships WHERE identity_id='20000000-0000-0000-0000-000000000001' AND case_id='30000000-0000-0000-0000-000000000001')
 AND (SELECT membership_id='40000000-0000-0000-0000-000000000002'::uuid FROM public.winwin_active_memberships WHERE identity_id='20000000-0000-0000-0000-000000000001' AND case_id='30000000-0000-0000-0000-000000000001'),
 'historical row remains and a new Membership becomes active');

SELECT winwin_invariant_harness.assert_true('duplicate lifecycle command replay safe',
 winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000002','REVOKED','70000000-0000-0000-0000-000000000007','80000000-0000-0000-0000-000000000007',NULL,NULL,'IDEMPOTENT')
 = winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000002','REVOKED','70000000-0000-0000-0000-000000000007','80000000-0000-0000-0000-000000000007',NULL,NULL,'IDEMPOTENT'),
 'same key and semantic request returns the same event id');
SELECT winwin_invariant_harness.assert_true('replay creates one event and receipt',
 (SELECT count(*)=1 FROM public.winwin_membership_lifecycle_events WHERE correlation_id='80000000-0000-0000-0000-000000000007')
 AND (SELECT count(*)=1 FROM public.winwin_lifecycle_command_receipts WHERE resource_kind='MEMBERSHIP' AND lifecycle_id='40000000-0000-0000-0000-000000000002' AND operation_key='70000000-0000-0000-0000-000000000007'),
 'replay does not duplicate authority events');
SELECT winwin_invariant_harness.expect_rejection('same idempotency key conflicting payload denied',
 $$SELECT winwin_private.record_membership_lifecycle_event('40000000-0000-0000-0000-000000000002','ENDED','70000000-0000-0000-0000-000000000007','80000000-0000-0000-0000-000000000007',NULL,NULL,'DIFFERENT')$$,
 'operation key is bound to a server-computed request hash');

TABLE winwin_invariant_harness.results ORDER BY test_name;
ROLLBACK;
