\set ON_ERROR_STOP on
-- Run only in the unique disposable database owned by the local verifier.
-- Revocations below deliberately persist for AFTER-stage fresh HTTP reads.
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE rows JSONB; n INTEGER; case_value UUID;
BEGIN
  SELECT jsonb_agg(to_jsonb(r)) INTO rows FROM public.winwin_list_case_care_context(
    'c2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001') r;
  IF rows IS NULL OR jsonb_array_length(rows)<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(rows) r
    WHERE r->>'case_id'<>'c5000000-0000-4000-8000-000000000001'
      OR (SELECT count(*) FROM jsonb_object_keys(r))<>3
      OR NOT (r ?& ARRAY['case_id','care_need_id','care_need_label'])) THEN
    RAISE EXCEPTION 'ASSERTION_FAILED: populated case shape or isolation';
  END IF;
  SELECT jsonb_agg(to_jsonb(r)) INTO rows FROM public.winwin_list_case_care_context(
    'c2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000002') r;
  IF rows IS DISTINCT FROM '[{"case_id":"c5000000-0000-4000-8000-000000000002","care_need_id":null,"care_need_label":null}]'::JSONB THEN
    RAISE EXCEPTION 'ASSERTION_FAILED: authorized empty sentinel';
  END IF;
  FOREACH n IN ARRAY ARRAY[3,4,5,6,7,99] LOOP
    case_value:=('c5000000-0000-4000-8000-'||lpad(n::TEXT,12,'0'))::UUID;
    IF EXISTS(SELECT 1 FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000001',case_value)) THEN
      RAISE EXCEPTION 'ASSERTION_FAILED: unauthorized, RECORD-only, expired or nonexistent case %',n;
    END IF;
  END LOOP;
  IF has_table_privilege(current_user,'public.winwin_care_needs','SELECT')
    OR has_table_privilege(current_user,'public.winwin_case_memberships','SELECT')
    OR has_table_privilege(current_user,'public.winwin_grants','SELECT')
    OR has_schema_privilege(current_user,'winwin_private','USAGE') THEN
    RAISE EXCEPTION 'ASSERTION_FAILED: private authority access or hidden metadata';
  END IF;
  BEGIN
    PERFORM 1 FROM public.winwin_care_needs;
    RAISE EXCEPTION 'ASSERTION_FAILED: direct CareNeed read bypass';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'b_subject', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001'))
    OR EXISTS(SELECT 1 FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000002','c5000000-0000-4000-8000-000000000001'))
    OR (SELECT count(*) FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000002','c5000000-0000-4000-8000-000000000003'))<>1 THEN
    RAISE EXCEPTION 'ASSERTION_FAILED: cross-account or cross-case isolation';
  END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'c_subject', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001')) THEN
    RAISE EXCEPTION 'ASSERTION_FAILED: unrelated account';
  END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'ASSERTION_FAILED: anonymous RPC execution';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT winwin_private.record_membership_lifecycle_event('c6000000-0000-4000-8000-000000000008','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT winwin_private.record_grant_lifecycle_event('c8000000-0000-4000-8000-000000000009','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT winwin_private.record_relationship_lifecycle_event('c7000000-0000-4000-8000-000000000010','ENDED',gen_random_uuid(),gen_random_uuid());
SELECT set_config('request.jwt.claim.sub', :'a_subject', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE n INTEGER; BEGIN
  FOREACH n IN ARRAY ARRAY[8,9,10] LOOP
    IF EXISTS(SELECT 1 FROM public.winwin_list_case_care_context('c2000000-0000-4000-8000-000000000001',
      ('c5000000-0000-4000-8000-'||lpad(n::TEXT,12,'0'))::UUID)) THEN
      RAISE EXCEPTION 'ASSERTION_FAILED: fresh read after canonical revocation/termination %',n;
    END IF;
  END LOOP;
END $$;
RESET ROLE;
COMMIT;
SELECT 'PASS: WinWin core fact SQL authorization, isolation, shape, hidden metadata and fresh revocation reads';
