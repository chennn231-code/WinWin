-- Slice A: minimal derived entry surface. Existing CASE discovery is unchanged.
BEGIN;
CREATE FUNCTION public.winwin_list_workspace_entries(p_selected_identity_id UUID)
RETURNS TABLE(identity_id UUID,case_id UUID,can_open_case_context BOOLEAN,can_read_shared_records BOOLEAN,
    can_invite_members BOOLEAN,can_request_membership_revocation BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE own JSONB; at_time TIMESTAMPTZ := statement_timestamp();
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF NOT winwin_private.core_account_eligible() THEN RAISE EXCEPTION 'WINWIN_ACCOUNT_NOT_ELIGIBLE'; END IF;
    own := winwin_private.own_identity_state(at_time);
    IF own->>'status' <> 'READY' OR p_selected_identity_id IS NULL
       OR (own->>'identity_id')::UUID IS DISTINCT FROM p_selected_identity_id THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    RETURN QUERY
    SELECT p_selected_identity_id,c.case_id,proof.case_read,proof.record_read,
        EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,c.case_id,ARRAY['ACCESS_INVITE'],'CASE',at_time)),
        EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,c.case_id,ARRAY['ACCESS_REVOKE'],'CASE',at_time))
    FROM public.winwin_cases c
    CROSS JOIN LATERAL (SELECT
        EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,c.case_id,ARRAY['RECORD_VIEW'],'CASE',at_time)) AS case_read,
        EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,c.case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time)) AS record_read
    ) proof
    WHERE proof.case_read OR proof.record_read
    ORDER BY c.case_id;
END $$;
REVOKE ALL ON FUNCTION public.winwin_list_workspace_entries(UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_list_workspace_entries(UUID) TO authenticated;
COMMENT ON FUNCTION public.winwin_list_workspace_entries(UUID) IS
    'Opaque authorized entries only. RECORD scope never becomes CASE scope; each hint has its own complete same-Grant proof. Hints do not authorize commands or arbitrary revocation targets.';
COMMIT;
