\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

CREATE SCHEMA winwin_foundation_harness;
REVOKE ALL ON SCHEMA winwin_foundation_harness FROM PUBLIC, anon, authenticated;

CREATE FUNCTION winwin_foundation_harness.assert_true(p_ok boolean, p_message text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NOT COALESCE(p_ok, false) THEN
    RAISE EXCEPTION 'WINWIN_FOUNDATION_ASSERTION_FAILED: %', p_message;
  END IF;
END $$;

SELECT winwin_foundation_harness.assert_true(
  (SELECT array_agg(version ORDER BY version) = ARRAY[
    '20260823022521','20260823030000','20260823040000','20260823050000',
    '20260823060000','20260823070000','20260824220000','20260825090000',
    '20260830120000','20260912090000'
  ]::text[] FROM supabase_migrations.schema_migrations),
  'migration history is not the exact ordered 001-009 manifest');

SELECT winwin_foundation_harness.assert_true(
  (SELECT array_agg(c.relname::text ORDER BY c.relname) = ARRAY[
    'winwin_account_actor_links','winwin_active_memberships','winwin_actor_references','winwin_capability_definitions',
    'winwin_care_recipient_roles','winwin_case_memberships','winwin_case_relationships',
    'winwin_cases','winwin_grant_capabilities','winwin_grant_lifecycle_events',
    'winwin_grant_scope_definitions','winwin_grant_scopes','winwin_grants',
    'winwin_identities','winwin_identity_actor_bindings','winwin_lifecycle_command_receipts','winwin_membership_lifecycle_events',
    'winwin_person_references','winwin_relationship_lifecycle_events'
  ]::text[]
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'winwin\_%' ESCAPE '\'),
  'winwin table set differs from Migration 009');

SELECT winwin_foundation_harness.assert_true(
  NOT EXISTS (
    SELECT expected.table_name
    FROM (VALUES
      ('winwin_actor_references','actor_reference_id'),
      ('winwin_account_actor_links','account_actor_link_id'),
      ('winwin_identities','identity_id'),
      ('winwin_identity_actor_bindings','identity_actor_binding_id'),
      ('winwin_cases','case_id'),
      ('winwin_person_references','person_reference_id'),
      ('winwin_care_recipient_roles','care_recipient_role_id'),
      ('winwin_case_memberships','membership_id'),
      ('winwin_membership_lifecycle_events','membership_lifecycle_event_id'),
      ('winwin_active_memberships','membership_id'),
      ('winwin_case_relationships','relationship_id'),
      ('winwin_relationship_lifecycle_events','relationship_lifecycle_event_id'),
      ('winwin_grants','grant_id'),
      ('winwin_grant_lifecycle_events','grant_lifecycle_event_id'),
      ('winwin_capability_definitions','capability_key'),
      ('winwin_grant_scope_definitions','scope_key'),
      ('winwin_lifecycle_command_receipts','resource_kind')
    ) AS expected(table_name,column_name)
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_constraint con
      JOIN pg_class c ON c.oid=con.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      JOIN unnest(con.conkey) AS key(attnum) ON true
      JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=key.attnum
      WHERE n.nspname='public' AND c.relname=expected.table_name
        AND con.contype='p' AND a.attname=expected.column_name)),
  'one or more exact primary keys are missing');

SELECT winwin_foundation_harness.assert_true(
  (SELECT count(*)=9 FROM pg_constraint con
   JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND con.contype='f' AND con.conname IN (
    'fk_winwin_membership_events_membership_path','fk_winwin_membership_events_actor_path',
    'fk_winwin_case_relationships_membership_path','fk_winwin_relationship_events_relationship_path',
    'fk_winwin_relationship_events_actor_path','fk_winwin_grants_relationship_path',
    'fk_winwin_grants_issuer_membership_path','fk_winwin_grant_events_grant_path',
    'fk_winwin_active_memberships_path')),
  'required composite foreign keys are missing');

SELECT winwin_foundation_harness.assert_true(
  (SELECT count(*)=6 FROM pg_indexes WHERE schemaname='public' AND indexname IN (
    'uq_winwin_account_actor_links_active_subject','uq_winwin_account_actor_links_active_actor',
    'uq_winwin_identity_actor_bindings_active_identity','uq_winwin_identity_actor_bindings_active_pair',
    'uq_winwin_person_references_case','uq_winwin_active_memberships_identity_case')),
  'required unique indexes are missing');

SELECT winwin_foundation_harness.assert_true(
  (SELECT array_agg(t.tgname::text ORDER BY t.tgname) = ARRAY[
    'trg_winwin_account_actor_links_lifecycle','trg_winwin_actor_references_immutable',
    'trg_winwin_capability_definitions_immutable','trg_winwin_care_recipient_roles_immutable',
    'trg_winwin_case_memberships_immutable','trg_winwin_case_relationships_immutable',
    'trg_winwin_cases_immutable','trg_winwin_grant_capabilities_immutable',
    'trg_winwin_grant_events_immutable','trg_winwin_grant_scopes_immutable',
    'trg_winwin_grants_immutable','trg_winwin_identities_immutable',
    'trg_winwin_identity_actor_bindings_lifecycle','trg_winwin_lifecycle_command_receipts_immutable',
    'trg_winwin_membership_events_immutable',
    'trg_winwin_person_references_immutable','trg_winwin_relationship_events_immutable',
    'trg_winwin_scope_definitions_immutable'
   ]::text[] AND bool_and(t.tgenabled='O')
   FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
   JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgname LIKE 'trg_winwin_%'),
  'exact lifecycle/immutability trigger inventory is not present');

SELECT winwin_foundation_harness.assert_true(
  (SELECT array_agg(capability_key ORDER BY capability_key) = ARRAY[
    'ACCESS_INVITE','ACCESS_REVOKE','ACTION_ACCEPT','ACTION_ASSIGN','ACTION_COMPLETE',
    'ACTION_CREATE','ACTION_DECLINE','ACTION_REASSIGN','ACTION_RELINQUISH','ACTION_START',
    'CARE_UPDATE_CORRECT','CARE_UPDATE_CREATE','QUESTION_ANSWER','QUESTION_ASK',
    'QUESTION_RESOLVE','RECORD_VIEW'
  ]::text[] FROM public.winwin_capability_definitions),
  'capability lookup differs from the approved vocabulary');

SELECT winwin_foundation_harness.assert_true(
  (SELECT array_agg(scope_key ORDER BY scope_key) = ARRAY['CASE','RECORD']::text[]
   FROM public.winwin_grant_scope_definitions),
  'scope lookup differs from CASE and RECORD');

SELECT winwin_foundation_harness.assert_true(
  NOT EXISTS (SELECT 1 FROM public.winwin_grant_capabilities)
  AND NOT EXISTS (SELECT 1 FROM public.winwin_grant_scopes),
  'fresh foundation unexpectedly contains Grant mappings');

SELECT 'ACL|' || table_name || '|' || grantee || '|' || privilege_type
FROM information_schema.role_table_grants
WHERE table_schema='public' AND table_name LIKE 'winwin\_%' ESCAPE '\'
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name,grantee,privilege_type;

SELECT winwin_foundation_harness.assert_true(NOT EXISTS (
  SELECT 1 FROM information_schema.role_table_grants
  WHERE table_schema='public' AND table_name LIKE 'winwin\_%' ESCAPE '\'
    AND grantee IN ('PUBLIC','anon','authenticated','service_role')
), 'PUBLIC, anon, authenticated, or service_role retains a direct WinWin table privilege');

SELECT winwin_foundation_harness.assert_true(NOT EXISTS (
  SELECT 1 FROM information_schema.role_usage_grants
  WHERE object_schema='public' AND object_name LIKE 'winwin\_%' ESCAPE '\'
    AND object_type='SEQUENCE' AND grantee IN ('PUBLIC','anon','authenticated','service_role')
), 'PUBLIC, anon, authenticated, or service_role retains a WinWin sequence privilege');

SELECT 'FUNCTION_ACL|' || p.oid::regprocedure::text || '|' || privilege.grantee || '|' || privilege.privilege_type
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace,
LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) privilege
WHERE n.nspname='public' AND p.proname LIKE 'winwin\_%' ESCAPE '\'
ORDER BY p.proname,privilege.grantee,privilege.privilege_type;

SELECT winwin_foundation_harness.assert_true(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace,
  LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) privilege
  WHERE (n.nspname='winwin_private' OR (n.nspname='public' AND p.proname LIKE 'winwin\_%' ESCAPE '\'))
    AND privilege.grantee IN (0,(SELECT oid FROM pg_roles WHERE rolname='anon'),
      (SELECT oid FROM pg_roles WHERE rolname='authenticated'))
    AND privilege.privilege_type='EXECUTE'
), 'PUBLIC, anon, or authenticated can execute a WinWin internal function');

SELECT winwin_foundation_harness.assert_true(
  (SELECT count(DISTINCT tableowner)=1 AND min(tableowner)=current_user
   FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\'),
  'winwin table ownership is inconsistent with migration owner');

SELECT winwin_foundation_harness.assert_true(
  (SELECT count(*)=19 AND bool_and(c.relrowsecurity AND c.relforcerowsecurity)
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'winwin\_%' ESCAPE '\'),
  'all 19 WinWin authority tables must have ENABLE and FORCE RLS');

SELECT 'PASS|winwin structural, owner, fail-closed ACL and RLS baseline';
DROP SCHEMA winwin_foundation_harness CASCADE;
