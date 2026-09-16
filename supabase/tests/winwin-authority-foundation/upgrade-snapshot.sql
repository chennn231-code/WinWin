\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

SELECT 'v2_data|' || md5(COALESCE(string_agg(payload,'|' ORDER BY source_name,payload),'')) FROM (
  SELECT 'actors' source_name,to_jsonb(row_value)::text payload FROM public.v2_actor_references row_value
  UNION ALL SELECT 'cases',to_jsonb(row_value)::text FROM public.v2_cases row_value
  UNION ALL SELECT 'authorizations',to_jsonb(row_value)::text FROM public.v2_authorization_declarations row_value
  UNION ALL SELECT 'invitations',to_jsonb(row_value)::text FROM public.v2_invitations row_value
  UNION ALL SELECT 'memberships',to_jsonb(row_value)::text FROM public.v2_case_memberships row_value
  UNION ALL SELECT 'grants',to_jsonb(row_value)::text FROM public.v2_role_grants row_value
  UNION ALL SELECT 'events',to_jsonb(row_value)::text FROM public.v2_access_events row_value
  UNION ALL SELECT 'identities',to_jsonb(row_value)::text FROM public.v2_identities row_value
  UNION ALL SELECT 'verification_events',to_jsonb(row_value)::text FROM public.v2_identity_verification_events row_value
  UNION ALL SELECT 'templates',to_jsonb(row_value)::text FROM public.v2_grant_templates row_value
  UNION ALL SELECT 'template_capabilities',to_jsonb(row_value)::text FROM public.v2_grant_template_capabilities row_value
) rows_to_hash;

SELECT 'v2_functions|' || md5(COALESCE(string_agg(pg_get_functiondef(p.oid),'' ORDER BY n.nspname,p.proname,p.oid::regprocedure::text),''))
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname IN ('public','v2_private') AND (p.proname LIKE '%v2%' OR n.nspname='v2_private');

SELECT 'v2_policies|' || md5(COALESCE(string_agg(to_jsonb(policy_row)::text,'' ORDER BY policy_row.schemaname,policy_row.tablename,policy_row.policyname),''))
FROM pg_policies policy_row WHERE schemaname='public' AND tablename LIKE 'v2\_%' ESCAPE '\';

SELECT 'v2_table_acl|' || md5(COALESCE(string_agg(to_jsonb(grant_row)::text,'' ORDER BY grant_row.table_name,grant_row.grantee,grant_row.privilege_type),''))
FROM information_schema.role_table_grants grant_row
WHERE table_schema='public' AND table_name LIKE 'v2\_%' ESCAPE '\';

SELECT 'v2_rls|' || md5(COALESCE(string_agg(c.relname||':'||c.relrowsecurity||':'||c.relforcerowsecurity,'' ORDER BY c.relname),''))
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'v2\_%' ESCAPE '\';
