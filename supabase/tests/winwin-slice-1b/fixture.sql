\set ON_ERROR_STOP on

-- Disposable NON-PRODUCTION Slice 1B fixture. Subject UUIDs are supplied by
-- the local runner after creating three independent local Auth accounts.

INSERT INTO public.winwin_actor_references(actor_reference_id) VALUES
 ('b1000000-0000-4000-8000-000000000001'),
 ('b1000000-0000-4000-8000-000000000002'),
 ('b1000000-0000-4000-8000-000000000003');
INSERT INTO public.winwin_identities(identity_id) VALUES
 ('b2000000-0000-4000-8000-000000000001'),
 ('b2000000-0000-4000-8000-000000000002'),
 ('b2000000-0000-4000-8000-000000000003');
INSERT INTO public.winwin_account_actor_links(
 account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at)
VALUES
 ('b3000000-0000-4000-8000-000000000001','SUPABASE',:'a_subject','b1000000-0000-4000-8000-000000000001',statement_timestamp()-interval '1 minute'),
 ('b3000000-0000-4000-8000-000000000002','SUPABASE',:'b_subject','b1000000-0000-4000-8000-000000000002',statement_timestamp()-interval '1 minute'),
 ('b3000000-0000-4000-8000-000000000003','SUPABASE',:'c_subject','b1000000-0000-4000-8000-000000000003',statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_identity_actor_bindings(
 identity_actor_binding_id,identity_id,actor_reference_id,effective_at)
VALUES
 ('b4000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001',statement_timestamp()-interval '1 minute'),
 ('b4000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002',statement_timestamp()-interval '1 minute'),
 ('b4000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000003','b1000000-0000-4000-8000-000000000003',statement_timestamp()-interval '1 minute');

INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES
 ('b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001'),
 ('b5000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000003');
INSERT INTO public.winwin_case_memberships(
 membership_id,identity_id,case_id,source_type,valid_from)
VALUES
 ('b6000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001','DIRECT_GRANT',statement_timestamp()-interval '1 minute'),
 ('b6000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001','DIRECT_GRANT',statement_timestamp()-interval '1 minute'),
 ('b6000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000003','b5000000-0000-4000-8000-000000000002','DIRECT_GRANT',statement_timestamp()-interval '1 minute');
SELECT winwin_private.record_membership_lifecycle_event(membership_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM public.winwin_case_memberships WHERE membership_id::text LIKE 'b6000000-%';

INSERT INTO public.winwin_case_relationships(
 relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
VALUES
 ('b7000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001','FAMILY','SLICE_1B_TEST',statement_timestamp()-interval '1 minute'),
 ('b7000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001','FAMILY','SLICE_1B_TEST',statement_timestamp()-interval '1 minute'),
 ('b7000000-0000-4000-8000-000000000003','b6000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000003','b5000000-0000-4000-8000-000000000002','FAMILY','SLICE_1B_TEST',statement_timestamp()-interval '1 minute');
SELECT winwin_private.record_relationship_lifecycle_event(relationship_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM public.winwin_case_relationships WHERE relationship_id::text LIKE 'b7000000-%';

INSERT INTO public.winwin_grants(
 grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
VALUES
 ('b8000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001','b7000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001','SLICE_1B_TEST','DIRECT_GRANT',statement_timestamp()-interval '1 minute'),
 ('b8000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002','b7000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001','SLICE_1B_TEST','DIRECT_GRANT',statement_timestamp()-interval '1 minute'),
 ('b8000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000003','b6000000-0000-4000-8000-000000000003','b7000000-0000-4000-8000-000000000003','b5000000-0000-4000-8000-000000000002','SLICE_1B_TEST','DIRECT_GRANT',statement_timestamp()-interval '1 minute');
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES
 ('b8000000-0000-4000-8000-000000000001','RECORD_VIEW'),
 ('b8000000-0000-4000-8000-000000000001','CARE_UPDATE_CREATE'),
 ('b8000000-0000-4000-8000-000000000002','RECORD_VIEW'),
 ('b8000000-0000-4000-8000-000000000003','RECORD_VIEW');
INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES
 ('b8000000-0000-4000-8000-000000000001','CASE'),
 ('b8000000-0000-4000-8000-000000000001','RECORD'),
 ('b8000000-0000-4000-8000-000000000002','CASE'),
 ('b8000000-0000-4000-8000-000000000002','RECORD'),
 ('b8000000-0000-4000-8000-000000000003','CASE'),
 ('b8000000-0000-4000-8000-000000000003','RECORD');
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM public.winwin_grants WHERE grant_id::text LIKE 'b8000000-%';

INSERT INTO public.winwin_care_needs(care_need_id,case_id,label)
VALUES ('b9000000-0000-4000-8000-000000000001','b5000000-0000-4000-8000-000000000001','每日照顧狀況');
