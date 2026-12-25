\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

CREATE SCHEMA winwin_care_update_structural_harness;
CREATE FUNCTION winwin_care_update_structural_harness.assert_true(p_ok boolean,p_message text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NOT COALESCE(p_ok,false) THEN RAISE EXCEPTION 'SLICE_1A_STRUCTURE_FAILED: %',p_message; END IF;
END $$;

SELECT winwin_care_update_structural_harness.assert_true(NOT EXISTS(
  SELECT expected.name FROM (VALUES
    ('winwin_care_needs'),('winwin_care_updates'),('winwin_care_update_versions'),
    ('winwin_care_update_command_receipts')) expected(name)
  WHERE to_regclass('public.'||expected.name) IS NULL),
  'one or more approved Slice 1A tables are missing');

SELECT winwin_care_update_structural_harness.assert_true(
  (SELECT count(*)=4 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relkind='r' AND c.relname IN (
    'winwin_care_needs','winwin_care_updates','winwin_care_update_versions',
    'winwin_care_update_command_receipts')),
  'Slice 1A must create exactly four approved tables');

SELECT winwin_care_update_structural_harness.assert_true(NOT EXISTS(
  SELECT required.table_name||'.'||required.column_name FROM (VALUES
    ('winwin_care_needs','care_need_id'),('winwin_care_needs','case_id'),('winwin_care_needs','label'),('winwin_care_needs','created_at'),
    ('winwin_care_updates','care_update_id'),('winwin_care_updates','case_id'),('winwin_care_updates','care_need_id'),
    ('winwin_care_updates','category'),('winwin_care_updates','author_identity_id'),('winwin_care_updates','author_membership_id'),
    ('winwin_care_updates','published_by_account_actor_link_id'),('winwin_care_updates','created_at'),
    ('winwin_care_update_versions','care_update_version_id'),('winwin_care_update_versions','care_update_id'),
    ('winwin_care_update_versions','version_number'),('winwin_care_update_versions','content'),
    ('winwin_care_update_versions','source_description'),('winwin_care_update_versions','occurred_at'),
    ('winwin_care_update_versions','visibility_policy'),('winwin_care_update_versions','published_at'),
    ('winwin_care_update_command_receipts','account_actor_link_id'),('winwin_care_update_command_receipts','operation_key'),
    ('winwin_care_update_command_receipts','request_hash'),('winwin_care_update_command_receipts','care_update_id'),
    ('winwin_care_update_command_receipts','care_update_version_id'),('winwin_care_update_command_receipts','completed_at')
  ) required(table_name,column_name)
  WHERE NOT EXISTS(SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema='public' AND c.table_name=required.table_name AND c.column_name=required.column_name)),
  'approved column inventory is incomplete');

SELECT winwin_care_update_structural_harness.assert_true(NOT EXISTS(
  SELECT 1 FROM information_schema.columns c
  WHERE c.table_schema='public' AND c.table_name IN ('winwin_care_needs','winwin_care_updates','winwin_care_update_versions','winwin_care_update_command_receipts')
    AND c.column_name IN ('current_version_id','predecessor_version_id','correction_reason','question_id','action_id','timeline_id')),
  'out-of-scope or mutable-current columns were introduced');

SELECT winwin_care_update_structural_harness.assert_true(
  (SELECT count(*)=8 FROM pg_constraint con JOIN pg_namespace n ON n.oid=con.connamespace
   WHERE n.nspname='public' AND con.conname IN (
    'fk_winwin_care_needs_case','fk_winwin_care_updates_case','fk_winwin_care_updates_need_path',
    'fk_winwin_care_updates_author_path','fk_winwin_care_updates_account_actor_link',
    'fk_winwin_care_update_versions_update','fk_winwin_care_update_receipts_account',
    'fk_winwin_care_update_receipts_result')),
  'required Case, provenance, result, or same-Case foreign key is missing');

SELECT winwin_care_update_structural_harness.assert_true(
  (SELECT count(*)=4 AND bool_and(c.relrowsecurity) AND bool_and(c.relforcerowsecurity)
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relname IN (
    'winwin_care_needs','winwin_care_updates','winwin_care_update_versions','winwin_care_update_command_receipts')),
  'all Slice 1A tables must enable and force RLS');

SELECT winwin_care_update_structural_harness.assert_true(NOT EXISTS(
  SELECT 1 FROM information_schema.role_table_grants
  WHERE table_schema='public' AND table_name IN (
    'winwin_care_needs','winwin_care_updates','winwin_care_update_versions','winwin_care_update_command_receipts')
    AND grantee IN ('PUBLIC','anon','authenticated','service_role')),
  'client and service roles must have no direct Slice 1A table privileges');

SELECT winwin_care_update_structural_harness.assert_true(
  has_function_privilege('authenticated','public.winwin_list_case_care_context(uuid,uuid)','EXECUTE')
  AND has_function_privilege('authenticated','public.winwin_list_care_updates(uuid,uuid)','EXECUTE')
  AND has_function_privilege('authenticated','public.winwin_publish_care_update(uuid,uuid,uuid,text,text,text,timestamptz,text,uuid)','EXECUTE')
  AND NOT has_function_privilege('anon','public.winwin_list_care_updates(uuid,uuid)','EXECUTE'),
  'only authenticated receives the reviewed RPC surface');

SELECT winwin_care_update_structural_harness.assert_true(
  (SELECT count(*)=4 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgname IN (
    'trg_winwin_care_needs_immutable','trg_winwin_care_updates_immutable',
    'trg_winwin_care_update_versions_immutable','trg_winwin_care_update_receipts_immutable')),
  'all four Slice 1A authority records require immutability triggers');

SELECT 'PASS|Slice 1A structural, FK, ACL, RLS, RPC, and immutability contract';
DROP SCHEMA winwin_care_update_structural_harness CASCADE;
