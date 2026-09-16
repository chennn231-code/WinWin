\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

SELECT md5(COALESCE(string_agg(payload,'|' ORDER BY source_name,payload),'')) FROM (
  SELECT 'actors' source_name,to_jsonb(row_value)::text payload FROM public.winwin_actor_references row_value
  UNION ALL SELECT 'accounts',to_jsonb(row_value)::text FROM public.winwin_account_actor_links row_value
  UNION ALL SELECT 'identities',to_jsonb(row_value)::text FROM public.winwin_identities row_value
  UNION ALL SELECT 'identity_bindings',to_jsonb(row_value)::text FROM public.winwin_identity_actor_bindings row_value
  UNION ALL SELECT 'cases',to_jsonb(row_value)::text FROM public.winwin_cases row_value
  UNION ALL SELECT 'persons',to_jsonb(row_value)::text FROM public.winwin_person_references row_value
  UNION ALL SELECT 'recipients',to_jsonb(row_value)::text FROM public.winwin_care_recipient_roles row_value
  UNION ALL SELECT 'memberships',to_jsonb(row_value)::text FROM public.winwin_case_memberships row_value
  UNION ALL SELECT 'membership_events',to_jsonb(row_value)::text FROM public.winwin_membership_lifecycle_events row_value
  UNION ALL SELECT 'relationships',to_jsonb(row_value)::text FROM public.winwin_case_relationships row_value
  UNION ALL SELECT 'relationship_events',to_jsonb(row_value)::text FROM public.winwin_relationship_lifecycle_events row_value
  UNION ALL SELECT 'grants',to_jsonb(row_value)::text FROM public.winwin_grants row_value
  UNION ALL SELECT 'grant_events',to_jsonb(row_value)::text FROM public.winwin_grant_lifecycle_events row_value
  UNION ALL SELECT 'capabilities',to_jsonb(row_value)::text FROM public.winwin_capability_definitions row_value
  UNION ALL SELECT 'scopes',to_jsonb(row_value)::text FROM public.winwin_grant_scope_definitions row_value
  UNION ALL SELECT 'grant_capabilities',to_jsonb(row_value)::text FROM public.winwin_grant_capabilities row_value
  UNION ALL SELECT 'grant_scopes',to_jsonb(row_value)::text FROM public.winwin_grant_scopes row_value
) rows_to_hash;
