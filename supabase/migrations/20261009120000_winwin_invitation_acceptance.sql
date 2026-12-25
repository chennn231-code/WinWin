-- Exact consent and atomic invitation formation; no general issuance endpoint.
BEGIN;
ALTER TABLE public.winwin_invitation_proposals ADD CONSTRAINT uq_winwin_invitation_terms
    UNIQUE(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,terms_hash,proposal_hash);
CREATE TABLE public.winwin_invitation_acceptances (
    invitation_id UUID PRIMARY KEY,
    case_id UUID NOT NULL,
    recipient_identity_id UUID NOT NULL,
    recipient_account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    recipient_actor_reference_id UUID NOT NULL REFERENCES public.winwin_actor_references(actor_reference_id),
    recipient_identity_actor_binding_id UUID NOT NULL REFERENCES public.winwin_identity_actor_bindings(identity_actor_binding_id),
    proposer_identity_id UUID NOT NULL,
    proposer_membership_id UUID NOT NULL,
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    terms_hash TEXT NOT NULL,
    proposal_hash TEXT NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL CHECK(isfinite(accepted_at)),
    UNIQUE(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,accepted_at),
    FOREIGN KEY(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,terms_hash,proposal_hash)
        REFERENCES public.winwin_invitation_proposals(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,terms_hash,proposal_hash),
    FOREIGN KEY(authority_grant_id,proposer_identity_id,proposer_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id)
);
CREATE TABLE public.winwin_invitation_membership_issuances (
    membership_id UUID PRIMARY KEY,
    invitation_id UUID NOT NULL UNIQUE,
    identity_id UUID NOT NULL,
    case_id UUID NOT NULL,
    issued_by_identity_id UUID NOT NULL,
    issued_by_membership_id UUID NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL,
    FOREIGN KEY(membership_id,identity_id,case_id,issued_by_identity_id,issued_by_membership_id)
        REFERENCES public.winwin_membership_issuances(membership_id,identity_id,case_id,issued_by_identity_id,issued_by_membership_id),
    FOREIGN KEY(invitation_id,case_id,identity_id,issued_by_identity_id,issued_by_membership_id,issued_at)
        REFERENCES public.winwin_invitation_acceptances(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,accepted_at)
);
CREATE TABLE public.winwin_invitation_formations (
    invitation_id UUID PRIMARY KEY,
    case_id UUID NOT NULL,
    recipient_identity_id UUID NOT NULL,
    proposer_identity_id UUID NOT NULL,
    proposer_membership_id UUID NOT NULL,
    membership_id UUID NOT NULL,
    relationship_id UUID NOT NULL UNIQUE,
    grant_id UUID NOT NULL UNIQUE,
    formed_at TIMESTAMPTZ NOT NULL,
    membership_created BOOLEAN NOT NULL,
    issued_membership_id UUID REFERENCES public.winwin_invitation_membership_issuances(membership_id),
    activation_deferred BOOLEAN NOT NULL,
    FOREIGN KEY(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,formed_at)
        REFERENCES public.winwin_invitation_acceptances(invitation_id,case_id,recipient_identity_id,proposer_identity_id,proposer_membership_id,accepted_at),
    FOREIGN KEY(grant_id,recipient_identity_id,membership_id,relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    CHECK((membership_created AND issued_membership_id=membership_id) OR (NOT membership_created AND issued_membership_id IS NULL)),
    CHECK(NOT membership_created OR issued_membership_id IS NOT NULL)
);
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['winwin_invitation_acceptances','winwin_invitation_membership_issuances','winwin_invitation_formations'] LOOP
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;

CREATE FUNCTION public.winwin_accept_invitation(
    p_selected_identity_id UUID,p_case_id UUID,p_invitation_id UUID,p_terms_hash TEXT,p_proposal_hash TEXT
)
RETURNS TABLE(invitation_id UUID,membership_id UUID,relationship_id UUID,grant_id UUID,accepted_at TIMESTAMPTZ,membership_created BOOLEAN,activation_deferred BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
    proposal public.winwin_invitation_proposals%ROWTYPE;
    prior public.winwin_invitation_formations%ROWTYPE;
    member public.winwin_case_memberships%ROWTYPE;
    recipient_link public.winwin_account_actor_links%ROWTYPE;
    recipient_binding public.winwin_identity_actor_bindings%ROWTYPE;
    authority RECORD;
    at_time TIMESTAMPTZ;
    activation_time TIMESTAMPTZ;
    starts TIMESTAMPTZ;
    ends TIMESTAMPTZ;
    expiry TIMESTAMPTZ;
    ceiling TIMESTAMPTZ;
    floor_time TIMESTAMPTZ;
    raw_terms JSONB;
    canonical JSONB;
    evidence_digest TEXT;
    new_member BOOLEAN;
    result_member UUID;
    result_relationship UUID:=gen_random_uuid();
    result_grant UUID:=gen_random_uuid();
    initial_event UUID:=gen_random_uuid();
    correlation UUID:=gen_random_uuid();
    event_id UUID;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_invitation_id IS NULL OR p_terms_hash IS NULL OR p_proposal_hash IS NULL THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT p.* INTO proposal FROM public.winwin_invitation_proposals p WHERE p.invitation_id=p_invitation_id
        AND p.case_id=p_case_id AND p.recipient_identity_id=p_selected_identity_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=p_case_id FOR UPDATE;
    PERFORM 1 FROM public.winwin_account_actor_links l WHERE l.account_actor_link_id=proposal.account_actor_link_id
        OR (l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT) ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b WHERE b.identity_id IN (p_selected_identity_id,proposal.proposer_identity_id)
        ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR UPDATE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
    PERFORM pg_advisory_xact_lock(hashtextextended(p_selected_identity_id::TEXT||':'||p_case_id::TEXT,0));
    at_time:=clock_timestamp();
    SELECT l.* INTO recipient_link FROM public.winwin_account_actor_links l JOIN auth.users u ON u.id::TEXT=l.provider_subject_id
        WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT AND l.effective_at<=at_time AND l.ended_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT b.* INTO recipient_binding FROM public.winwin_identity_actor_bindings b WHERE b.identity_id=p_selected_identity_id
        AND b.actor_reference_id=recipient_link.actor_reference_id AND b.effective_at<=at_time AND b.ended_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    IF p_terms_hash<>proposal.terms_hash OR p_proposal_hash<>proposal.proposal_hash THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    -- Reconstruct the immutable raw 021A shape from its normalized digest material.
    starts:=proposal.valid_from; ends:=proposal.valid_until; expiry:=proposal.expires_at;
    raw_terms:=(proposal.terms-'terms_hash')||jsonb_build_object(
        'valid_from',to_char(starts AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'valid_until',CASE WHEN ends IS NULL THEN NULL ELSE to_char(ends AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END,
        'expires_at',to_char(expiry AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    canonical:=winwin_private.validate_basic_collaborator_terms(p_case_id,p_selected_identity_id,raw_terms);
    evidence_digest:=winwin_private.request_hash(jsonb_build_object('invitation_id',proposal.invitation_id,'terms',canonical,
        'account_actor_link_id',proposal.account_actor_link_id,'proposer_identity_id',proposal.proposer_identity_id,
        'proposer_membership_id',proposal.proposer_membership_id,'authority_relationship_id',proposal.authority_relationship_id,
        'authority_grant_id',proposal.authority_grant_id,'proposed_at',extract(epoch FROM proposal.proposed_at)));
    IF canonical IS DISTINCT FROM proposal.terms OR evidence_digest<>proposal.proposal_hash THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    -- Invitation is the idempotency key. Authorized historical receipt replay
    -- never renews authority or depends on the proposer's subsequent revocation.
    SELECT f.* INTO prior FROM public.winwin_invitation_formations f WHERE f.invitation_id=p_invitation_id;
    IF FOUND THEN
        RETURN QUERY SELECT prior.invitation_id,prior.membership_id,prior.relationship_id,prior.grant_id,prior.formed_at,prior.membership_created,prior.activation_deferred;
        RETURN;
    END IF;
    IF expiry<=at_time OR starts>at_time OR ends IS NULL OR ends<=at_time THEN
        RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM public.winwin_account_actor_links l JOIN auth.users u ON u.id::TEXT=l.provider_subject_id
        JOIN public.winwin_identity_actor_bindings b ON b.actor_reference_id=l.actor_reference_id AND b.identity_id=proposal.proposer_identity_id
        WHERE l.account_actor_link_id=proposal.account_actor_link_id AND l.provider_key='SUPABASE' AND l.effective_at<=at_time AND l.ended_at IS NULL
          AND b.effective_at<=at_time AND b.ended_at IS NULL) THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT * INTO authority FROM winwin_private.resolve_action_path(proposal.proposer_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',at_time);
    IF authority.grant_id IS NULL OR authority.membership_id IS DISTINCT FROM proposal.proposer_membership_id THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT greatest(m.valid_from,r.valid_from,g.valid_from),least(m.valid_until,r.valid_until,g.valid_until)
        INTO floor_time,ceiling FROM public.winwin_grants g JOIN public.winwin_case_memberships m ON m.membership_id=g.membership_id
        JOIN public.winwin_case_relationships r ON r.relationship_id=g.relationship_id WHERE g.grant_id=authority.grant_id;
    IF starts<floor_time OR (ceiling IS NOT NULL AND (ends IS NULL OR ends>ceiling OR expiry>ceiling)) THEN
        RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    -- Equivalent overlapping contexts conflict regardless of proposer or invitation expiry.
    IF EXISTS(SELECT 1 FROM public.winwin_case_relationships r
        LEFT JOIN public.winwin_invitation_formations f ON f.relationship_id=r.relationship_id
        LEFT JOIN public.winwin_invitation_proposals p ON p.invitation_id=f.invitation_id
        WHERE r.case_id=p_case_id AND r.identity_id=p_selected_identity_id
          AND r.relationship_type=canonical->>'relationship_type' AND r.service_purpose=canonical->>'purpose'
          AND tstzrange(r.valid_from,r.valid_until,'[)') && tstzrange(starts,ends,'[)')
          AND (f.invitation_id IS NULL OR (p.terms->'profile_id'=canonical->'profile_id' AND p.terms->'profile_version'=canonical->'profile_version'
            AND p.terms->'capability_scope_tuples'=canonical->'capability_scope_tuples'))) THEN
        RAISE EXCEPTION 'WINWIN_FORMATION_CONFLICT'; END IF;
    SELECT m.* INTO member FROM public.winwin_active_memberships am JOIN public.winwin_case_memberships m ON m.membership_id=am.membership_id
        WHERE am.identity_id=p_selected_identity_id AND am.case_id=p_case_id AND m.valid_from<=at_time AND (m.valid_until IS NULL OR at_time<m.valid_until);
    new_member:=NOT FOUND;
    IF NOT new_member THEN
        IF starts<member.valid_from OR (member.valid_until IS NOT NULL AND (ends IS NULL OR ends>member.valid_until)) THEN
            RAISE EXCEPTION 'WINWIN_MEMBERSHIP_PERIOD_CONFLICT'; END IF;
        result_member:=member.membership_id;
    ELSE
        IF EXISTS(SELECT 1 FROM public.winwin_case_memberships m WHERE m.identity_id=p_selected_identity_id AND m.case_id=p_case_id
            AND (SELECT e.event_type FROM public.winwin_membership_lifecycle_events e WHERE e.membership_id=m.membership_id ORDER BY e.event_order DESC LIMIT 1)='WAITING_START') THEN
            RAISE EXCEPTION 'WINWIN_PENDING_MEMBERSHIP_CONFLICT'; END IF;
        result_member:=gen_random_uuid();
    END IF;
    INSERT INTO public.winwin_invitation_acceptances VALUES(p_invitation_id,p_case_id,p_selected_identity_id,
        recipient_link.account_actor_link_id,recipient_link.actor_reference_id,recipient_binding.identity_actor_binding_id,
        proposal.proposer_identity_id,authority.membership_id,authority.grant_id,authority.relationship_id,
        proposal.terms_hash,proposal.proposal_hash,at_time);
    IF new_member THEN
        INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,source_reference_id,valid_from,valid_until,created_at)
            VALUES(result_member,p_selected_identity_id,p_case_id,'INVITATION',p_invitation_id,starts,ends,at_time);
        INSERT INTO public.winwin_membership_lifecycle_events(membership_lifecycle_event_id,membership_id,identity_id,case_id,event_type,
            actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
            VALUES(initial_event,result_member,p_selected_identity_id,p_case_id,'WAITING_START',proposal.proposer_identity_id,authority.membership_id,correlation,at_time,'INVITATION_ACCEPTED');
        INSERT INTO public.winwin_membership_issuances VALUES(result_member,p_selected_identity_id,p_case_id,proposal.proposer_identity_id,
            authority.membership_id,at_time,initial_event,'WAITING_START',correlation,authority.grant_id,authority.relationship_id,p_invitation_id,
            winwin_private.request_hash(jsonb_build_object('invitation_id',p_invitation_id,'terms_hash',proposal.terms_hash,'source','INVITATION')));
        INSERT INTO public.winwin_invitation_membership_issuances VALUES(result_member,p_invitation_id,p_selected_identity_id,p_case_id,
            proposal.proposer_identity_id,authority.membership_id,at_time);
    END IF;
    INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from,valid_until,created_at)
        VALUES(result_relationship,result_member,p_selected_identity_id,p_case_id,canonical->>'relationship_type',canonical->>'purpose',starts,ends,at_time);
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,
        purpose,source_type,source_reference_id,valid_from,valid_until,created_at)
        VALUES(result_grant,p_selected_identity_id,result_member,result_relationship,p_case_id,proposal.proposer_identity_id,authority.membership_id,
            canonical->>'purpose','INVITATION',p_invitation_id,starts,ends,at_time);
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
        SELECT result_grant,value->>'capability' FROM jsonb_array_elements(canonical->'capability_scope_tuples');
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(result_grant,'RECORD');
    INSERT INTO public.winwin_invitation_formations VALUES(p_invitation_id,p_case_id,p_selected_identity_id,proposal.proposer_identity_id,
        authority.membership_id,result_member,result_relationship,result_grant,at_time,new_member,CASE WHEN new_member THEN result_member ELSE NULL END,false);
    -- Same canonical initial transitions/projection constraints, using post-lock
    -- clock time like 019/020. Do not backdate activation to statement start.
    activation_time:=clock_timestamp();
        IF starts>activation_time OR (ends IS NOT NULL AND activation_time>=ends)
           OR NOT EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(proposal.proposer_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',activation_time)) THEN
            RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
        IF new_member THEN
            DELETE FROM public.winwin_active_memberships am USING public.winwin_case_memberships old
                WHERE am.identity_id=p_selected_identity_id AND am.case_id=p_case_id AND old.membership_id=am.membership_id
                  AND old.valid_until IS NOT NULL AND old.valid_until<=activation_time;
            INSERT INTO public.winwin_active_memberships VALUES(result_member,p_selected_identity_id,p_case_id,activation_time);
            INSERT INTO public.winwin_membership_lifecycle_events(membership_id,identity_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
                VALUES(result_member,p_selected_identity_id,p_case_id,'ACTIVATED',p_selected_identity_id,result_member,gen_random_uuid(),activation_time,'INVITATION_FORMED');
        ELSIF NOT EXISTS(SELECT 1 FROM public.winwin_active_memberships am JOIN public.winwin_case_memberships m ON m.membership_id=am.membership_id
            WHERE am.membership_id=result_member AND m.valid_from<=activation_time AND (m.valid_until IS NULL OR activation_time<m.valid_until)) THEN
            RAISE EXCEPTION 'WINWIN_MEMBERSHIP_PERIOD_CONFLICT'; END IF;
        INSERT INTO public.winwin_relationship_lifecycle_events(relationship_id,membership_id,identity_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
            VALUES(result_relationship,result_member,p_selected_identity_id,p_case_id,'ACTIVATED',p_selected_identity_id,result_member,gen_random_uuid(),activation_time,'INVITATION_FORMED');
        INSERT INTO public.winwin_grant_lifecycle_events(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
            VALUES(result_grant,p_selected_identity_id,result_member,result_relationship,p_case_id,'ACTIVATED',p_selected_identity_id,result_member,gen_random_uuid(),activation_time,'INVITATION_FORMED');
    RETURN QUERY SELECT p_invitation_id,result_member,result_relationship,result_grant,at_time,new_member,false;
END $$;
REVOKE ALL ON FUNCTION public.winwin_accept_invitation(UUID,UUID,UUID,TEXT,TEXT) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_accept_invitation(UUID,UUID,UUID,TEXT,TEXT) TO authenticated;
COMMENT ON TABLE public.winwin_invitation_acceptances IS 'Exact recipient consent and acceptance-time proposer proof. Viewing or activation is not consent.';
COMMENT ON TABLE public.winwin_invitation_membership_issuances IS 'Invitation-specific Member issuance linked to 019 issuer evidence; never populated for reused Members.';
COMMENT ON TABLE public.winwin_invitation_formations IS 'Immutable formation receipt, not current authority. activation_deferred is always false for this immediate-effective MVP.';
COMMENT ON FUNCTION public.winwin_accept_invitation(UUID,UUID,UUID,TEXT,TEXT) IS
    'Atomic exact-recipient fingerprint-bound consent. New acceptance requires immediate start and explicit future end. Invitation is idempotency scope. Current proposer revalidation for fresh formation; own historical receipt replay grants nothing.';
COMMIT;
