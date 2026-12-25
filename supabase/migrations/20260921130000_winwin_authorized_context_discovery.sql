-- WinWin Production Slice 1A.2: minimized authorized Identity/Case discovery.
-- Derived read surface only. Canonical Membership, Relationship, and Grant data remain authority.

BEGIN;

CREATE FUNCTION public.winwin_list_authorized_case_contexts()
RETURNS TABLE(
    identity_id UUID,
    case_id UUID,
    can_publish_care_update BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_UNAUTHENTICATED';
    END IF;

    RETURN QUERY
    WITH account_contexts AS (
        SELECT DISTINCT identity_binding.identity_id, active_membership.case_id
        FROM public.winwin_account_actor_links account_link
        JOIN public.winwin_identity_actor_bindings identity_binding
          ON identity_binding.actor_reference_id = account_link.actor_reference_id
         AND identity_binding.effective_at <= statement_timestamp()
         AND identity_binding.ended_at IS NULL
        JOIN public.winwin_active_memberships active_membership
          ON active_membership.identity_id = identity_binding.identity_id
        JOIN public.winwin_case_memberships membership
          ON membership.membership_id = active_membership.membership_id
         AND membership.identity_id = active_membership.identity_id
         AND membership.case_id = active_membership.case_id
         AND membership.valid_from <= statement_timestamp()
         AND (membership.valid_until IS NULL OR statement_timestamp() < membership.valid_until)
        WHERE account_link.provider_key = 'SUPABASE'
          AND account_link.provider_subject_id = (SELECT auth.uid())::TEXT
          AND account_link.effective_at <= statement_timestamp()
          AND account_link.ended_at IS NULL
    ), authorized_contexts AS (
        SELECT context.identity_id, context.case_id
        FROM account_contexts context
        WHERE winwin_private.has_authority(
            context.identity_id, context.case_id, 'RECORD_VIEW', 'CASE', TRUE)
    )
    SELECT context.identity_id,
           context.case_id,
           winwin_private.has_authority(
               context.identity_id, context.case_id, 'CARE_UPDATE_CREATE', 'CASE', TRUE)
             AS can_publish_care_update
    FROM authorized_contexts context
    ORDER BY context.identity_id, context.case_id;
END;
$$;

COMMENT ON FUNCTION public.winwin_list_authorized_case_contexts() IS
  'Returns one minimized current Identity/Case selector per authenticated RECORD_VIEW plus CASE authority path; publication boolean is a non-authoritative UI hint.';

REVOKE ALL ON FUNCTION public.winwin_list_authorized_case_contexts()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.winwin_list_authorized_case_contexts()
TO authenticated;

COMMIT;
