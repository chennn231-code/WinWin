\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

CREATE SCHEMA winwin_context_discovery_structural_harness;

CREATE FUNCTION winwin_context_discovery_structural_harness.assert_true(
    condition BOOLEAN,
    message TEXT
) RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    IF condition IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'ASSERTION_FAILED: %', message;
    END IF;
END;
$$;

SELECT winwin_context_discovery_structural_harness.assert_true(
    (SELECT count(*) = 1
     FROM pg_proc procedure_row
     JOIN pg_namespace namespace_row ON namespace_row.oid = procedure_row.pronamespace
     WHERE namespace_row.nspname = 'public'
       AND procedure_row.proname = 'winwin_list_authorized_case_contexts'
       AND procedure_row.pronargs = 0),
    'one zero-argument discovery RPC must exist');

SELECT winwin_context_discovery_structural_harness.assert_true(
    (SELECT procedure_row.prosecdef AND procedure_row.provolatile = 's'
            AND procedure_row.proconfig = ARRAY['search_path=""']::TEXT[]
     FROM pg_proc procedure_row
     JOIN pg_namespace namespace_row ON namespace_row.oid = procedure_row.pronamespace
     WHERE namespace_row.nspname = 'public'
       AND procedure_row.proname = 'winwin_list_authorized_case_contexts'
       AND procedure_row.pronargs = 0),
    'discovery RPC must be STABLE SECURITY DEFINER with an empty search_path');

SELECT winwin_context_discovery_structural_harness.assert_true(
    (SELECT pg_get_function_result(procedure_row.oid) =
       'TABLE(identity_id uuid, case_id uuid, can_publish_care_update boolean)'
     FROM pg_proc procedure_row
     JOIN pg_namespace namespace_row ON namespace_row.oid = procedure_row.pronamespace
     WHERE namespace_row.nspname = 'public'
       AND procedure_row.proname = 'winwin_list_authorized_case_contexts'
       AND procedure_row.pronargs = 0),
    'discovery RPC must expose exactly the approved minimized DTO');

SELECT winwin_context_discovery_structural_harness.assert_true(
    has_function_privilege('authenticated', 'public.winwin_list_authorized_case_contexts()', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.winwin_list_authorized_case_contexts()', 'EXECUTE')
    AND NOT has_function_privilege('service_role', 'public.winwin_list_authorized_case_contexts()', 'EXECUTE')
    AND NOT EXISTS (
      SELECT 1
      FROM pg_proc procedure_row
      JOIN pg_namespace namespace_row ON namespace_row.oid = procedure_row.pronamespace
      CROSS JOIN LATERAL aclexplode(procedure_row.proacl) acl
      WHERE namespace_row.nspname = 'public'
        AND procedure_row.proname = 'winwin_list_authorized_case_contexts'
        AND procedure_row.pronargs = 0
        AND acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'),
    'only authenticated may execute the discovery RPC');

SELECT winwin_context_discovery_structural_harness.assert_true(
    NOT has_schema_privilege('authenticated', 'winwin_private', 'USAGE')
    AND NOT has_function_privilege(
      'authenticated', 'winwin_private.has_authority(uuid,uuid,text,text,boolean)', 'EXECUTE'),
    'authenticated must not access private authority helpers');

SELECT winwin_context_discovery_structural_harness.assert_true(
    NOT has_table_privilege('authenticated', 'public.winwin_account_actor_links', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.winwin_identity_actor_bindings', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.winwin_active_memberships', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.winwin_case_memberships', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.winwin_case_relationships', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.winwin_grants', 'SELECT'),
    'discovery must not add direct authority-table reads');

SELECT winwin_context_discovery_structural_harness.assert_true(
    NOT EXISTS (
      SELECT 1 FROM pg_class relation
      JOIN pg_namespace namespace_row ON namespace_row.oid = relation.relnamespace
      WHERE namespace_row.nspname = 'public'
        AND relation.relkind IN ('r', 'p', 'm')
        AND relation.relname LIKE 'winwin%context%'),
    'discovery must not create persistent or materialized context authority');

SELECT 'PASS|Slice 1A.2 zero-argument DTO, ACL, SECURITY DEFINER, and no-storage contract';

DROP SCHEMA winwin_context_discovery_structural_harness CASCADE;
