\set ON_ERROR_STOP on

INSERT INTO public.winwin_actor_references(actor_reference_id)
VALUES ('a1000000-0000-0000-0000-000000000001');
INSERT INTO public.winwin_account_actor_links(
 account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at)
VALUES(
 'a1100000-0000-0000-0000-000000000001','SUPABASE',
 'a9000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001',
 statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_identities(identity_id)
VALUES ('a2000000-0000-0000-0000-000000000001');
INSERT INTO public.winwin_identity_actor_bindings(
 identity_actor_binding_id,identity_id,actor_reference_id,effective_at)
VALUES(
 'a2100000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001',
 'a1000000-0000-0000-0000-000000000001',statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_cases(case_id,created_by_identity_id)
VALUES('a3000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001');
INSERT INTO public.winwin_case_memberships(
 membership_id,identity_id,case_id,source_type,valid_from)
VALUES(
 'a4000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001',
 'a3000000-0000-0000-0000-000000000001','DIRECT_GRANT',statement_timestamp()-interval '1 minute');
SELECT winwin_private.record_membership_lifecycle_event(
 'a4000000-0000-0000-0000-000000000001','ACTIVATED',
 'a7000000-0000-0000-0000-000000000001','a8000000-0000-0000-0000-000000000001');
INSERT INTO public.winwin_case_relationships(
 relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
VALUES(
 'a5000000-0000-0000-0000-000000000001','a4000000-0000-0000-0000-000000000001',
 'a2000000-0000-0000-0000-000000000001','a3000000-0000-0000-0000-000000000001',
 'FAMILY','SLICE_1A_CONCURRENCY',statement_timestamp()-interval '1 minute');
SELECT winwin_private.record_relationship_lifecycle_event(
 'a5000000-0000-0000-0000-000000000001','ACTIVATED',
 'a7000000-0000-0000-0000-000000000002','a8000000-0000-0000-0000-000000000002');
INSERT INTO public.winwin_grants(
 grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
VALUES(
 'a6000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001',
 'a4000000-0000-0000-0000-000000000001','a5000000-0000-0000-0000-000000000001',
 'a3000000-0000-0000-0000-000000000001','SLICE_1A_CONCURRENCY','DIRECT_GRANT',
 statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
VALUES
 ('a6000000-0000-0000-0000-000000000001','CARE_UPDATE_CREATE'),
 ('a6000000-0000-0000-0000-000000000001','RECORD_VIEW');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key)
VALUES
 ('a6000000-0000-0000-0000-000000000001','CASE'),
 ('a6000000-0000-0000-0000-000000000001','RECORD');
SELECT winwin_private.record_grant_lifecycle_event(
 'a6000000-0000-0000-0000-000000000001','ACTIVATED',
 'a7000000-0000-0000-0000-000000000003','a8000000-0000-0000-0000-000000000003');
INSERT INTO public.winwin_care_needs(care_need_id,case_id,label)
VALUES(
 'a9000000-0000-0000-0000-000000000002','a3000000-0000-0000-0000-000000000001',
 '並行發布測試需求');
