-- Slice A: explicit self-enrollment only. No Case, Membership or Grant issuance.
BEGIN;

CREATE TABLE winwin_private.identity_enrollments (
    account_actor_link_id UUID PRIMARY KEY REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    identity_actor_binding_id UUID NOT NULL UNIQUE REFERENCES public.winwin_identity_actor_bindings(identity_actor_binding_id),
    enrolled_at TIMESTAMPTZ NOT NULL CHECK (isfinite(enrolled_at)),
    contract_version INTEGER NOT NULL DEFAULT 1 CHECK (contract_version = 1)
);
REVOKE ALL ON winwin_private.identity_enrollments FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE winwin_private.identity_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE winwin_private.identity_enrollments FORCE ROW LEVEL SECURITY;
CREATE TRIGGER identity_enrollments_immutable BEFORE UPDATE OR DELETE ON winwin_private.identity_enrollments
    FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

-- Only server-owned Auth columns establish eligibility. Confirmation may have
-- been automatic in a test project; this is NOT proof of a public-signup policy.
CREATE FUNCTION winwin_private.core_account_eligible()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM auth.users u WHERE u.id = (SELECT auth.uid())
          AND nullif(btrim(u.email), '') IS NOT NULL AND u.email_confirmed_at IS NOT NULL
          AND (to_jsonb(u)->>'is_anonymous')::BOOLEAN IS FALSE
          AND to_jsonb(u)->>'deleted_at' IS NULL
          AND ((to_jsonb(u)->>'banned_until') IS NULL
               OR (to_jsonb(u)->>'banned_until')::TIMESTAMPTZ <= statement_timestamp())
    )
$$;

-- No repair, identity selection or historical reactivation. Actor cardinality
-- remains unchanged: other runtimes may legitimately have multiple identities.
CREATE FUNCTION winwin_private.own_identity_state(p_at TIMESTAMPTZ)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    binding public.winwin_identity_actor_bindings%ROWTYPE;
    n BIGINT;
BEGIN
    SELECT count(*) INTO n FROM public.winwin_account_actor_links l
        WHERE l.provider_key = 'SUPABASE' AND l.provider_subject_id = (SELECT auth.uid())::TEXT;
    IF n = 0 THEN RETURN jsonb_build_object('status', 'ENROLLMENT_REQUIRED'); END IF;
    IF n <> 1 THEN RETURN jsonb_build_object('status', 'RECOVERY_REQUIRED'); END IF;
    SELECT l.* INTO link FROM public.winwin_account_actor_links l
        WHERE l.provider_key = 'SUPABASE' AND l.provider_subject_id = (SELECT auth.uid())::TEXT;
    IF link.ended_at IS NOT NULL OR link.effective_at > p_at THEN
        RETURN jsonb_build_object('status', 'RECOVERY_REQUIRED'); END IF;
    SELECT count(*) INTO n FROM public.winwin_identity_actor_bindings b WHERE b.actor_reference_id = link.actor_reference_id;
    IF n <> 1 THEN RETURN jsonb_build_object('status', 'RECOVERY_REQUIRED'); END IF;
    SELECT b.* INTO binding FROM public.winwin_identity_actor_bindings b WHERE b.actor_reference_id = link.actor_reference_id;
    IF binding.ended_at IS NOT NULL OR binding.effective_at > p_at THEN
        RETURN jsonb_build_object('status', 'RECOVERY_REQUIRED'); END IF;
    RETURN jsonb_build_object('status', 'READY', 'identity_id', binding.identity_id);
END $$;

CREATE FUNCTION public.winwin_get_own_identity()
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF NOT winwin_private.core_account_eligible() THEN RAISE EXCEPTION 'WINWIN_ACCOUNT_NOT_ELIGIBLE'; END IF;
    RETURN winwin_private.own_identity_state(statement_timestamp());
END $$;

CREATE FUNCTION public.winwin_enroll_current_account()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    result JSONB;
    at_time TIMESTAMPTZ;
    actor_id UUID := gen_random_uuid();
    identity_id UUID := gen_random_uuid();
    link_id UUID := gen_random_uuid();
    binding_id UUID := gen_random_uuid();
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    -- All calls for one subject serialize, including the initially absent row.
    PERFORM pg_advisory_xact_lock(hashtextextended('winwin:enrollment:SUPABASE:' || (SELECT auth.uid())::TEXT, 0));
    PERFORM 1 FROM auth.users u WHERE u.id = (SELECT auth.uid()) FOR SHARE;
    IF NOT FOUND OR NOT winwin_private.core_account_eligible() THEN RAISE EXCEPTION 'WINWIN_ACCOUNT_NOT_ELIGIBLE'; END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l
        WHERE l.provider_key = 'SUPABASE' AND l.provider_subject_id = (SELECT auth.uid())::TEXT
        ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b
        WHERE EXISTS (SELECT 1 FROM public.winwin_account_actor_links l
            WHERE l.actor_reference_id = b.actor_reference_id AND l.provider_key = 'SUPABASE'
              AND l.provider_subject_id = (SELECT auth.uid())::TEXT)
        ORDER BY b.identity_actor_binding_id FOR SHARE;
    at_time := clock_timestamp();
    result := winwin_private.own_identity_state(at_time);
    IF result->>'status' <> 'ENROLLMENT_REQUIRED' THEN RETURN result; END IF;
    INSERT INTO public.winwin_actor_references(actor_reference_id,created_at) VALUES(actor_id,at_time);
    INSERT INTO public.winwin_identities(identity_id,created_at) VALUES(identity_id,at_time);
    INSERT INTO public.winwin_account_actor_links(account_actor_link_id,provider_key,provider_subject_id,actor_reference_id,effective_at,created_at)
        VALUES(link_id,'SUPABASE',(SELECT auth.uid())::TEXT,actor_id,at_time,at_time);
    INSERT INTO public.winwin_identity_actor_bindings(identity_actor_binding_id,identity_id,actor_reference_id,effective_at,created_at)
        VALUES(binding_id,identity_id,actor_id,at_time,at_time);
    INSERT INTO winwin_private.identity_enrollments(account_actor_link_id,identity_actor_binding_id,enrolled_at)
        VALUES(link_id,binding_id,at_time);
    RETURN jsonb_build_object('status','READY','identity_id',identity_id);
END $$;

REVOKE ALL ON FUNCTION winwin_private.core_account_eligible(), winwin_private.own_identity_state(TIMESTAMPTZ),
    public.winwin_get_own_identity(), public.winwin_enroll_current_account() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.winwin_get_own_identity(), public.winwin_enroll_current_account() TO authenticated;
COMMENT ON FUNCTION public.winwin_enroll_current_account() IS
    'Explicit self enrollment; exact Auth subject, account-scoped transaction lock, all-or-nothing creation. Historical/ambiguous bindings require recovery. Never issues Case authority.';
COMMIT;
