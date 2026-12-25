-- Recipient-bound proposal only. No acceptance, activation or materialization.
BEGIN;
CREATE TABLE public.winwin_invitation_proposals (
    invitation_id UUID PRIMARY KEY,
    case_id UUID NOT NULL REFERENCES public.winwin_cases(case_id),
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    proposer_identity_id UUID NOT NULL,
    proposer_membership_id UUID NOT NULL,
    recipient_identity_id UUID NOT NULL REFERENCES public.winwin_identities(identity_id),
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    proposed_at TIMESTAMPTZ NOT NULL,
    valid_from TIMESTAMPTZ NOT NULL,
    valid_until TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    terms JSONB NOT NULL,
    terms_hash TEXT NOT NULL CHECK (terms_hash ~ '^[0-9a-f]{64}$'),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    proposal_hash TEXT NOT NULL CHECK (proposal_hash ~ '^[0-9a-f]{64}$'),
    UNIQUE (account_actor_link_id,proposer_identity_id,operation_key),
    FOREIGN KEY (proposer_membership_id,proposer_identity_id,case_id)
        REFERENCES public.winwin_case_memberships(membership_id,identity_id,case_id),
    FOREIGN KEY (authority_grant_id,proposer_identity_id,proposer_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    CHECK (isfinite(proposed_at) AND isfinite(valid_from) AND isfinite(expires_at)),
    CHECK (valid_until IS NULL OR (isfinite(valid_until) AND valid_until>valid_from AND expires_at<=valid_until)),
    CHECK (proposed_at<expires_at),
    CHECK (terms->>'profile_id'='BASIC_COLLABORATOR' AND terms->'profile_version'='1'::jsonb),
    CHECK (terms_hash=terms->>'terms_hash'),
    CHECK (terms->>'case_id'=case_id::TEXT AND terms->>'recipient_identity_id'=recipient_identity_id::TEXT)
);
REVOKE ALL ON public.winwin_invitation_proposals FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.winwin_invitation_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_invitation_proposals FORCE ROW LEVEL SECURITY;
CREATE TRIGGER trg_winwin_invitation_proposals_immutable BEFORE UPDATE OR DELETE ON public.winwin_invitation_proposals
    FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE FUNCTION public.winwin_propose_invitation(
    p_selected_identity_id UUID,p_case_id UUID,p_recipient_identity_id UUID,p_terms JSONB,p_idempotency_key UUID
)
RETURNS TABLE(invitation_id UUID,proposed_at TIMESTAMPTZ,terms_hash TEXT,proposal_hash TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    prior public.winwin_invitation_proposals%ROWTYPE;
    authority RECORD;
    canonical JSONB;
    at_time TIMESTAMPTZ;
    starts TIMESTAMPTZ;
    ends TIMESTAMPTZ;
    expiry TIMESTAMPTZ;
    ceiling TIMESTAMPTZ;
    floor_time TIMESTAMPTZ;
    digest TEXT;
    evidence_digest TEXT;
    proposal_id UUID := gen_random_uuid();
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_recipient_identity_id IS NULL OR p_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    -- Case-first locks serialize with existing authority/lifecycle commands.
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l
        WHERE l.provider_key='SUPABASE' AND (l.provider_subject_id=(SELECT auth.uid())::TEXT OR
            EXISTS(SELECT 1 FROM public.winwin_identity_actor_bindings b
                WHERE b.identity_id=p_recipient_identity_id AND b.actor_reference_id=l.actor_reference_id))
        ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b
        WHERE b.identity_id IN (p_selected_identity_id,p_recipient_identity_id) ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
    SELECT l.* INTO link FROM public.winwin_account_actor_links l JOIN auth.users u ON u.id::TEXT=l.provider_subject_id
        WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT
          AND l.effective_at<=clock_timestamp() AND l.ended_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    -- The key belongs to this account-link generation and exact proposer Identity,
    -- across all Cases. Lock before final server time and authorization recheck.
    PERFORM pg_advisory_xact_lock(hashtextextended('invitation-proposal:'||link.account_actor_link_id::TEXT||':'||p_selected_identity_id::TEXT||':'||p_idempotency_key::TEXT,0));
    at_time:=clock_timestamp();
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT * INTO authority FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',at_time);
    IF authority.grant_id IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    -- Existing exact Identity and live canonical Account/Actor binding only.
    -- No email/name/code resolution or creation of Identity/Actor is performed.
    PERFORM 1 FROM public.winwin_identities i
        JOIN public.winwin_identity_actor_bindings b ON b.identity_id=i.identity_id
        JOIN public.winwin_account_actor_links l ON l.actor_reference_id=b.actor_reference_id
        JOIN auth.users u ON u.id::TEXT=l.provider_subject_id
        WHERE i.identity_id=p_recipient_identity_id AND b.effective_at<=at_time AND b.ended_at IS NULL
          AND l.provider_key='SUPABASE' AND l.effective_at<=at_time AND l.ended_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    canonical:=winwin_private.validate_basic_collaborator_terms(p_case_id,p_recipient_identity_id,p_terms);
    starts:=(p_terms->>'valid_from')::timestamptz;
    ends:=(p_terms->>'valid_until')::timestamptz;
    expiry:=(p_terms->>'expires_at')::timestamptz;
    digest:=winwin_private.request_hash(jsonb_build_object('proposer_identity_id',p_selected_identity_id,
        'case_id',p_case_id,'recipient_identity_id',p_recipient_identity_id,'terms_hash',canonical->>'terms_hash'));
    SELECT p.* INTO prior FROM public.winwin_invitation_proposals p WHERE p.account_actor_link_id=link.account_actor_link_id
        AND p.proposer_identity_id=p_selected_identity_id AND p.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        IF prior.proposer_membership_id IS DISTINCT FROM authority.membership_id THEN
            RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
        RETURN QUERY SELECT prior.invitation_id,prior.proposed_at,prior.terms_hash,prior.proposal_hash;
        RETURN;
    END IF;
    IF expiry<=at_time OR (ends IS NOT NULL AND ends<=at_time) THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    -- Fresh proposal bounds fit the selected formation context. A replay above
    -- returns old evidence, not renewed terms or a new formation authorization.
    SELECT greatest(m.valid_from,r.valid_from,g.valid_from),least(m.valid_until,r.valid_until,g.valid_until)
        INTO floor_time,ceiling FROM public.winwin_grants g
        JOIN public.winwin_case_memberships m ON m.membership_id=g.membership_id
        JOIN public.winwin_case_relationships r ON r.relationship_id=g.relationship_id WHERE g.grant_id=authority.grant_id;
    IF starts<floor_time OR (ceiling IS NOT NULL AND (ends IS NULL OR ends>ceiling OR expiry>ceiling)) THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    evidence_digest:=winwin_private.request_hash(jsonb_build_object('invitation_id',proposal_id,'terms',canonical,
        'account_actor_link_id',link.account_actor_link_id,'proposer_identity_id',p_selected_identity_id,
        'proposer_membership_id',authority.membership_id,'authority_relationship_id',authority.relationship_id,
        'authority_grant_id',authority.grant_id,'proposed_at',extract(epoch FROM at_time)));
    INSERT INTO public.winwin_invitation_proposals VALUES(proposal_id,p_case_id,link.account_actor_link_id,
        p_selected_identity_id,authority.membership_id,p_recipient_identity_id,authority.grant_id,authority.relationship_id,
        at_time,starts,ends,expiry,canonical,canonical->>'terms_hash',p_idempotency_key,digest,evidence_digest);
    RETURN QUERY SELECT proposal_id,at_time,canonical->>'terms_hash',evidence_digest;
END $$;

CREATE FUNCTION public.winwin_get_invitation_proposal(p_selected_identity_id UUID,p_invitation_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE proposal public.winwin_invitation_proposals%ROWTYPE;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL
       OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=(SELECT auth.uid())) THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT p.* INTO proposal FROM public.winwin_invitation_proposals p
        WHERE p.invitation_id=p_invitation_id AND p.recipient_identity_id=p_selected_identity_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    RETURN jsonb_build_object('invitation_id',proposal.invitation_id,'case_id',proposal.case_id,
        'proposed_at',proposal.proposed_at,'terms',proposal.terms,'proposal_hash',proposal.proposal_hash,
        'inviter_identity_id',proposal.proposer_identity_id,
        'inviter_display_name',winwin_private.action_display_name(proposal.proposer_identity_id),
        'read_surface_disclosure','CASE_SHARED records, Actions and responsibility history may be readable after separately authorized acceptance. Not assigned-only. No access is granted by this proposal.');
END $$;
REVOKE ALL ON FUNCTION public.winwin_propose_invitation(UUID,UUID,UUID,JSONB,UUID),
    public.winwin_get_invitation_proposal(UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_propose_invitation(UUID,UUID,UUID,JSONB,UUID),
    public.winwin_get_invitation_proposal(UUID,UUID) TO authenticated;
COMMENT ON TABLE public.winwin_invitation_proposals IS
    'Immutable recipient-bound proposal evidence only. Exact ACCESS_INVITE CASE proof; no consent, authority activation, issuance or formation facts.';
COMMENT ON FUNCTION public.winwin_propose_invitation(UUID,UUID,UUID,JSONB,UUID) IS
    'Authenticated exact Identity; current complete authority before replay. Fixed 021A profile only. Reject terms exceeding chosen formation path rather than shortening them.';
COMMENT ON FUNCTION public.winwin_get_invitation_proposal(UUID,UUID) IS
    'Exact recipient ownership only; terms and opaque Case ID, inviter presentation and fixed read disclosure. No care payload, participant inventory or private proof.';
COMMIT;
