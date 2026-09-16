\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

SELECT 'environment|' || current_database() || '|captured_at|' || statement_timestamp();

SELECT 'v2_cases|rows|' || count(*) || '|active|' || count(*) FILTER (WHERE status='ACTIVE') ||
       '|terminal|' || count(*) FILTER (WHERE status IN ('SUSPENDED','ARCHIVED'))
FROM public.v2_cases;
SELECT 'v2_invitations|rows|' || count(*) || '|active|' || count(*) FILTER (WHERE status='INVITED' AND expires_at>clock_timestamp()) ||
       '|terminal|' || count(*) FILTER (WHERE status IN ('ACCEPTED','DECLINED','REVOKED','EXPIRED'))
FROM public.v2_invitations;
SELECT 'v2_memberships|rows|' || count(*) || '|active|' || count(*) FILTER (WHERE status IN ('ACCEPTED','ACTIVE') AND starts_at<=clock_timestamp() AND (ends_at IS NULL OR clock_timestamp()<ends_at)) ||
       '|terminal|' || count(*) FILTER (WHERE status IN ('SUSPENDED','REVOKED','EXPIRED'))
FROM public.v2_case_memberships;
SELECT 'v2_grants|rows|' || count(*) || '|active|' || count(*) FILTER (WHERE status='ACTIVE' AND starts_at<=clock_timestamp() AND (ends_at IS NULL OR clock_timestamp()<ends_at)) ||
       '|terminal|' || count(*) FILTER (WHERE status IN ('SUSPENDED','REVOKED','EXPIRED','SUPERSEDED'))
FROM public.v2_role_grants;
SELECT 'v2_identities|rows|' || count(*) || '|active|' || count(*) FILTER (WHERE status='ACTIVE') ||
       '|terminal|' || count(*) FILTER (WHERE status='RETIRED')
FROM public.v2_identities;
SELECT 'v2_access_events|rows|' || count(*) || '|active|not_applicable|terminal|not_applicable'
FROM public.v2_access_events;
SELECT 'v2_potential_duplicate_membership_paths|' || count(*) FROM (
  SELECT case_id,actor_id,count(*) FROM public.v2_case_memberships
  WHERE status IN ('ACCEPTED','ACTIVE') AND starts_at<=clock_timestamp()
    AND (ends_at IS NULL OR clock_timestamp()<ends_at)
  GROUP BY case_id,actor_id HAVING count(*)>1) duplicate_paths;
SELECT 'v2_ambiguous_authority_paths|' || count(*) FROM (
  SELECT membership.case_id,membership.actor_id,grant_row.role_type,grant_row.purpose,grant_row.scope_ceiling,count(*)
  FROM public.v2_case_memberships membership
  JOIN public.v2_role_grants grant_row USING (membership_id)
  WHERE membership.status IN ('ACCEPTED','ACTIVE') AND grant_row.status='ACTIVE'
    AND membership.starts_at<=clock_timestamp() AND (membership.ends_at IS NULL OR clock_timestamp()<membership.ends_at)
    AND grant_row.starts_at<=clock_timestamp() AND (grant_row.ends_at IS NULL OR clock_timestamp()<grant_row.ends_at)
  GROUP BY membership.case_id,membership.actor_id,grant_row.role_type,grant_row.purpose,grant_row.scope_ceiling
  HAVING count(*)>1) ambiguous;

SELECT 'winwin_accounts|rows|' || count(*) || '|active|' || count(*) FILTER (WHERE ended_at IS NULL) ||
       '|terminal|' || count(*) FILTER (WHERE ended_at IS NOT NULL)
FROM public.winwin_account_actor_links;
SELECT 'winwin_actors|rows|' || count(*) || '|active|not_applicable|terminal|not_applicable'
FROM public.winwin_actor_references;
SELECT 'winwin_identities|rows|' || count(*) || '|active_bindings|' ||
       (SELECT count(*) FROM public.winwin_identity_actor_bindings WHERE ended_at IS NULL) ||
       '|terminal_bindings|' || (SELECT count(*) FROM public.winwin_identity_actor_bindings WHERE ended_at IS NOT NULL)
FROM public.winwin_identities;
SELECT 'winwin_memberships|rows|' || count(*) || '|within_period|' || count(*) FILTER (
         WHERE valid_from<=clock_timestamp() AND (valid_until IS NULL OR clock_timestamp()<valid_until)) ||
       '|terminal_events|' || (SELECT count(*) FROM public.winwin_membership_lifecycle_events WHERE event_type IN ('SUSPENDED','REVOKED','EXPIRED','ENDED'))
FROM public.winwin_case_memberships;
SELECT 'winwin_relationships|rows|' || count(*) || '|within_period|' || count(*) FILTER (
         WHERE valid_from<=clock_timestamp() AND (valid_until IS NULL OR clock_timestamp()<valid_until)) ||
       '|terminal_events|' || (SELECT count(*) FROM public.winwin_relationship_lifecycle_events WHERE event_type IN ('SUSPENDED','ENDED'))
FROM public.winwin_case_relationships;
SELECT 'winwin_grants|rows|' || count(*) || '|within_period|' || count(*) FILTER (
         WHERE valid_from<=clock_timestamp() AND (valid_until IS NULL OR clock_timestamp()<valid_until)) ||
       '|terminal_events|' || (SELECT count(*) FROM public.winwin_grant_lifecycle_events WHERE event_type IN ('SUSPENDED','REVOKED','EXPIRED','ENDED'))
FROM public.winwin_grants;
SELECT 'winwin_lifecycle_events|membership|' || (SELECT count(*) FROM public.winwin_membership_lifecycle_events) ||
       '|relationship|' || (SELECT count(*) FROM public.winwin_relationship_lifecycle_events) ||
       '|grant|' || (SELECT count(*) FROM public.winwin_grant_lifecycle_events);
SELECT 'winwin_active_memberships|rows|' || count(*) FROM public.winwin_active_memberships;
SELECT 'winwin_lifecycle_command_receipts|rows|' || count(*) FROM public.winwin_lifecycle_command_receipts;
SELECT 'winwin_potential_duplicate_membership_paths|' || count(*) FROM (
  SELECT identity_id,case_id,count(*) FROM public.winwin_case_memberships
  WHERE valid_from<=clock_timestamp() AND (valid_until IS NULL OR clock_timestamp()<valid_until)
  GROUP BY identity_id,case_id HAVING count(*)>1) duplicate_paths;
SELECT 'winwin_ambiguous_authority_paths|' || count(*) FROM (
  SELECT grantee_identity_id,membership_id,relationship_id,case_id,purpose,count(*)
  FROM public.winwin_grants
  WHERE valid_from<=clock_timestamp() AND (valid_until IS NULL OR clock_timestamp()<valid_until)
  GROUP BY grantee_identity_id,membership_id,relationship_id,case_id,purpose HAVING count(*)>1) ambiguous;
