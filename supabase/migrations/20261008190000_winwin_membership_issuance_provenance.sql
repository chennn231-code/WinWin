-- Trusted provisioning only: no public enrollment or historical issuer inference.
BEGIN;
ALTER TABLE public.winwin_case_memberships ADD CONSTRAINT uq_winwin_membership_creation
    UNIQUE (membership_id, identity_id, case_id, created_at);
ALTER TABLE public.winwin_membership_lifecycle_events ADD CONSTRAINT uq_winwin_membership_issuance_event
    UNIQUE (membership_lifecycle_event_id, membership_id, identity_id, case_id,
            actor_identity_id, actor_membership_id, event_type, correlation_id, occurred_at);

CREATE TABLE public.winwin_membership_issuances (
    membership_id UUID PRIMARY KEY,
    identity_id UUID NOT NULL,
    case_id UUID NOT NULL,
    issued_by_identity_id UUID NOT NULL,
    issued_by_membership_id UUID NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL,
    initial_event_id UUID NOT NULL UNIQUE,
    initial_event_type TEXT NOT NULL CHECK (initial_event_type = 'WAITING_START'),
    correlation_id UUID NOT NULL UNIQUE,
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    CHECK (membership_id <> issued_by_membership_id),
    UNIQUE (issued_by_identity_id, issued_by_membership_id, operation_key),
    FOREIGN KEY (membership_id, identity_id, case_id, issued_at)
        REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id, created_at),
    FOREIGN KEY (issued_by_membership_id, issued_by_identity_id, case_id)
        REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id),
    FOREIGN KEY (initial_event_id, membership_id, identity_id, case_id,
                 issued_by_identity_id, issued_by_membership_id, initial_event_type, correlation_id, issued_at)
        REFERENCES public.winwin_membership_lifecycle_events(membership_lifecycle_event_id,
            membership_id, identity_id, case_id, actor_identity_id, actor_membership_id,
            event_type, correlation_id, occurred_at),
    FOREIGN KEY (authority_grant_id, issued_by_identity_id, issued_by_membership_id, authority_relationship_id, case_id)
        REFERENCES public.winwin_grants(grant_id, grantee_identity_id, membership_id, relationship_id, case_id)
);
REVOKE ALL ON public.winwin_membership_issuances FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.winwin_membership_issuances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_membership_issuances FORCE ROW LEVEL SECURITY;
CREATE TRIGGER trg_winwin_membership_issuances_immutable
    BEFORE UPDATE OR DELETE ON public.winwin_membership_issuances
    FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE FUNCTION winwin_private.create_membership_with_issuer(
    p_issuer_identity_id UUID, p_issuer_membership_id UUID, p_case_id UUID,
    p_identity_id UUID, p_valid_from TIMESTAMPTZ, p_valid_until TIMESTAMPTZ, p_operation_key UUID
)
RETURNS TABLE(membership_id UUID, issued_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    prior public.winwin_membership_issuances%ROWTYPE;
    authority RECORD;
    at_time TIMESTAMPTZ;
    digest TEXT;
    member_id UUID := gen_random_uuid();
    event_id UUID := gen_random_uuid();
    correlation UUID := gen_random_uuid();
BEGIN
    IF p_issuer_identity_id IS NULL OR p_issuer_membership_id IS NULL OR p_case_id IS NULL
       OR p_identity_id IS NULL OR p_valid_from IS NULL OR p_operation_key IS NULL
       OR (p_valid_until IS NOT NULL AND p_valid_until <= p_valid_from) THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INPUT';
    END IF;
    -- Use the same Case-first ordering as public Action/Grant commands.
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id = p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id = p_case_id ORDER BY m.membership_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id = p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id = p_case_id ORDER BY g.grant_id FOR SHARE;
    at_time := clock_timestamp();
    SELECT * INTO authority FROM winwin_private.resolve_action_path(
        p_issuer_identity_id, p_case_id, ARRAY['ACCESS_INVITE'], 'CASE', at_time);
    IF authority.grant_id IS NULL OR authority.membership_id IS DISTINCT FROM p_issuer_membership_id THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    PERFORM 1 FROM public.winwin_identities i WHERE i.identity_id = p_identity_id FOR KEY SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    -- Epoch values keep retry hashes independent of the caller's TimeZone.
    digest := winwin_private.request_hash(jsonb_build_object(
        'issuer_identity', p_issuer_identity_id, 'issuer_membership', p_issuer_membership_id,
        'case', p_case_id, 'identity', p_identity_id,
        'valid_from', extract(epoch FROM p_valid_from), 'valid_until', extract(epoch FROM p_valid_until)));
    SELECT i.* INTO prior FROM public.winwin_membership_issuances i
        WHERE i.issued_by_identity_id = p_issuer_identity_id
          AND i.issued_by_membership_id = p_issuer_membership_id AND i.operation_key = p_operation_key;
    IF FOUND THEN
        IF prior.request_hash <> digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        RETURN QUERY SELECT prior.membership_id, prior.issued_at;
        RETURN;
    END IF;
    INSERT INTO public.winwin_case_memberships(membership_id, identity_id, case_id, source_type, valid_from, valid_until, created_at)
        VALUES(member_id, p_identity_id, p_case_id, 'DIRECT_GRANT', p_valid_from, p_valid_until, at_time);
    INSERT INTO public.winwin_membership_lifecycle_events(membership_lifecycle_event_id,
        membership_id, identity_id, case_id, event_type, actor_identity_id, actor_membership_id,
        correlation_id, occurred_at, reason_code)
        VALUES(event_id, member_id, p_identity_id, p_case_id, 'WAITING_START', p_issuer_identity_id,
            p_issuer_membership_id, correlation, at_time, 'MEMBERSHIP_ISSUED');
    INSERT INTO public.winwin_membership_issuances VALUES(member_id, p_identity_id, p_case_id,
        p_issuer_identity_id, p_issuer_membership_id, at_time, event_id, 'WAITING_START', correlation,
        authority.grant_id, authority.relationship_id, p_operation_key, digest);
    RETURN QUERY SELECT member_id, at_time;
END $$;
REVOKE ALL ON FUNCTION winwin_private.create_membership_with_issuer(UUID,UUID,UUID,UUID,TIMESTAMPTZ,TIMESTAMPTZ,UUID)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION winwin_private.create_membership_with_issuer(UUID,UUID,UUID,UUID,TIMESTAMPTZ,TIMESTAMPTZ,UUID)
    TO service_role;
COMMENT ON TABLE public.winwin_membership_issuances IS
    'Immutable prospective issuer provenance. No legacy backfill, access grant, activation or human-authentication assertion.';
COMMENT ON FUNCTION winwin_private.create_membership_with_issuer(UUID,UUID,UUID,UUID,TIMESTAMPTZ,TIMESTAMPTZ,UUID) IS
    'Trusted provisioning helper; service-role caller attests issuer selection. Requires current exact ACCESS_INVITE CASE path before replay. Not a public enrollment API.';
COMMIT;
