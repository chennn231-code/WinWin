-- Exact recorded issuer revokes Membership and ends its unfinished cycles atomically.
BEGIN;
ALTER TABLE public.winwin_membership_issuances ADD CONSTRAINT uq_winwin_membership_issuer
    UNIQUE (membership_id, identity_id, case_id, issued_by_identity_id, issued_by_membership_id);
CREATE TABLE public.winwin_membership_revocations (
    membership_id UUID PRIMARY KEY,
    identity_id UUID NOT NULL,
    case_id UUID NOT NULL,
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    revoked_by_identity_id UUID NOT NULL,
    revoked_by_membership_id UUID NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL,
    lifecycle_event_id UUID NOT NULL UNIQUE,
    lifecycle_event_type TEXT NOT NULL CHECK (lifecycle_event_type='REVOKED'),
    correlation_id UUID NOT NULL UNIQUE,
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    UNIQUE (membership_id, case_id),
    FOREIGN KEY (membership_id, identity_id, case_id, revoked_by_identity_id, revoked_by_membership_id)
        REFERENCES public.winwin_membership_issuances(membership_id, identity_id, case_id, issued_by_identity_id, issued_by_membership_id),
    FOREIGN KEY (lifecycle_event_id, membership_id, identity_id, case_id, revoked_by_identity_id,
                 revoked_by_membership_id, lifecycle_event_type, correlation_id, revoked_at)
        REFERENCES public.winwin_membership_lifecycle_events(membership_lifecycle_event_id, membership_id,
            identity_id, case_id, actor_identity_id, actor_membership_id, event_type, correlation_id, occurred_at),
    FOREIGN KEY (authority_grant_id, revoked_by_identity_id, revoked_by_membership_id, authority_relationship_id, case_id)
        REFERENCES public.winwin_grants(grant_id, grantee_identity_id, membership_id, relationship_id, case_id)
);
CREATE TABLE public.winwin_membership_revocation_receipts (
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    membership_id UUID NOT NULL REFERENCES public.winwin_membership_revocations(membership_id),
    PRIMARY KEY (account_actor_link_id, operation_key)
);
ALTER TABLE public.winwin_responsibility_cycle_ends ALTER COLUMN revoked_grant_id DROP NOT NULL;
ALTER TABLE public.winwin_responsibility_cycle_ends ADD COLUMN revoked_membership_id UUID;
ALTER TABLE public.winwin_responsibility_cycle_ends ADD CONSTRAINT ck_winwin_cycle_end_one_source
    CHECK (num_nonnulls(revoked_grant_id, revoked_membership_id)=1);
ALTER TABLE public.winwin_responsibility_cycle_ends ADD CONSTRAINT fk_winwin_cycle_end_membership_revocation
    FOREIGN KEY (revoked_membership_id, case_id) REFERENCES public.winwin_membership_revocations(membership_id, case_id);
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['winwin_membership_revocations','winwin_membership_revocation_receipts'] LOOP
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;

-- Keep the existing Grant command's original cause explicit as the end table grows.
DO $$ DECLARE definition TEXT; needle TEXT := 'INSERT INTO public.winwin_responsibility_cycle_ends VALUES('; BEGIN
    definition := pg_get_functiondef('public.winwin_revoke_grant(uuid,uuid,uuid,uuid)'::regprocedure);
    IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Missing Grant closure insertion'; END IF;
    EXECUTE replace(definition,needle,
        'INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,revoked_grant_id,transition_event_id) VALUES(');
END $$;

CREATE FUNCTION winwin_private.guard_membership_cycle_end() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
    IF NEW.revoked_membership_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.winwin_membership_revocations r
        JOIN public.winwin_responsibility_cycles c ON c.cycle_id=NEW.cycle_id AND c.action_id=NEW.action_id AND c.case_id=NEW.case_id
        JOIN public.winwin_action_transition_events t ON t.event_id=NEW.transition_event_id AND t.cycle_id=c.cycle_id
        LEFT JOIN public.winwin_action_acceptances a ON a.cycle_id=c.cycle_id
        LEFT JOIN public.winwin_action_starts s ON s.cycle_id=c.cycle_id
        WHERE r.membership_id=NEW.revoked_membership_id AND r.case_id=NEW.case_id
          AND c.assignee_membership_id=r.membership_id AND c.assignee_identity_id=r.identity_id
          AND NEW.ended_at=r.revoked_at AND NEW.ended_after_version=coalesce(s.row_version,a.row_version,c.row_version)
          AND t.event_kind='ACCESS_REVOKED' AND t.actor_identity_id=r.revoked_by_identity_id
          AND t.actor_membership_id=r.revoked_by_membership_id AND t.occurred_at=r.revoked_at AND t.correlation_id=r.correlation_id
          AND NOT EXISTS(SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=c.cycle_id)
    ) THEN RAISE EXCEPTION 'WINWIN_INVALID_MEMBERSHIP_CLOSURE'; END IF;
    RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION winwin_private.guard_membership_cycle_end() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER trg_winwin_membership_cycle_end BEFORE INSERT ON public.winwin_responsibility_cycle_ends
    FOR EACH ROW EXECUTE FUNCTION winwin_private.guard_membership_cycle_end();

CREATE FUNCTION public.winwin_revoke_membership(
    p_selected_identity_id UUID,p_case_id UUID,p_membership_id UUID,p_idempotency_key UUID
)
RETURNS TABLE(membership_id UUID,revoked_at TIMESTAMPTZ,ended_cycle_count BIGINT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    target public.winwin_case_memberships%ROWTYPE;
    issuance public.winwin_membership_issuances%ROWTYPE;
    prior public.winwin_membership_revocation_receipts%ROWTYPE;
    authority RECORD;
    cycle RECORD;
    at_time TIMESTAMPTZ;
    digest TEXT;
    last_type TEXT;
    lifecycle_id UUID := gen_random_uuid();
    correlation UUID := gen_random_uuid();
    transition_id UUID;
    audit_id UUID;
    sequence BIGINT;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_membership_id IS NULL OR p_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INPUT';
    END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b WHERE b.identity_id=p_selected_identity_id ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
    SELECT m.* INTO target FROM public.winwin_case_memberships m WHERE m.membership_id=p_membership_id AND m.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT i.* INTO issuance FROM public.winwin_membership_issuances i WHERE i.membership_id=p_membership_id
        AND i.identity_id=target.identity_id AND i.case_id=p_case_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    at_time := clock_timestamp();
    SELECT l.* INTO link FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE'
        AND l.provider_subject_id=(SELECT auth.uid())::TEXT AND l.effective_at<=at_time AND l.ended_at IS NULL;
    IF NOT FOUND OR winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT * INTO authority FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_REVOKE'],'CASE',at_time);
    IF authority.grant_id IS NULL OR issuance.issued_by_identity_id IS DISTINCT FROM p_selected_identity_id
       OR issuance.issued_by_membership_id IS DISTINCT FROM authority.membership_id THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    digest := winwin_private.request_hash(jsonb_build_object('identity',p_selected_identity_id,'case',p_case_id,'membership',p_membership_id));
    PERFORM pg_advisory_xact_lock(hashtextextended('membership-revoke:'||link.account_actor_link_id::TEXT||':'||p_idempotency_key::TEXT,0));
    SELECT r.* INTO prior FROM public.winwin_membership_revocation_receipts r WHERE r.account_actor_link_id=link.account_actor_link_id AND r.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        RETURN QUERY SELECT r.membership_id,r.revoked_at,(SELECT count(*) FROM public.winwin_responsibility_cycle_ends e WHERE e.revoked_membership_id=r.membership_id)
            FROM public.winwin_membership_revocations r WHERE r.membership_id=prior.membership_id;
        RETURN;
    END IF;
    SELECT e.event_type INTO last_type FROM public.winwin_membership_lifecycle_events e WHERE e.membership_id=p_membership_id ORDER BY e.event_order DESC LIMIT 1;
    IF last_type IS NULL OR last_type NOT IN ('WAITING_START','ACTIVATED') THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    -- Reuse the canonical lifecycle, not a second status column. Explicit server
    -- time is taken after lock waits so closure cannot predate a winning transition.
    INSERT INTO public.winwin_membership_lifecycle_events(membership_lifecycle_event_id,membership_id,identity_id,case_id,
        event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
        VALUES(lifecycle_id,p_membership_id,target.identity_id,p_case_id,'REVOKED',p_selected_identity_id,authority.membership_id,correlation,at_time,'ISSUER_REVOKED');
    DELETE FROM public.winwin_active_memberships am WHERE am.membership_id=p_membership_id;
    INSERT INTO public.winwin_membership_revocations VALUES(p_membership_id,target.identity_id,p_case_id,link.account_actor_link_id,
        p_selected_identity_id,authority.membership_id,at_time,lifecycle_id,'REVOKED',correlation,authority.grant_id,authority.relationship_id);
    FOR cycle IN
        SELECT c.*,coalesce(s.row_version,a.row_version,c.row_version) AS effective_version
        FROM public.winwin_responsibility_cycles c
        LEFT JOIN public.winwin_action_acceptances a ON a.cycle_id=c.cycle_id
        LEFT JOIN public.winwin_action_starts s ON s.cycle_id=c.cycle_id
        WHERE c.case_id=p_case_id AND c.assignee_identity_id=target.identity_id AND c.assignee_membership_id=p_membership_id
          AND c.ended_at IS NULL
          AND NOT EXISTS(SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=c.cycle_id)
          AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id)
        ORDER BY c.action_id,c.cycle_id
    LOOP
        PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=cycle.action_id FOR UPDATE;
        PERFORM 1 FROM public.winwin_responsibility_cycles c WHERE c.cycle_id=cycle.cycle_id FOR UPDATE;
        transition_id := gen_random_uuid(); audit_id := gen_random_uuid();
        INSERT INTO public.winwin_action_transition_events VALUES(transition_id,cycle.action_id,cycle.cycle_id,p_case_id,'ACCESS_REVOKED',p_selected_identity_id,authority.membership_id,correlation,at_time);
        INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,revoked_membership_id,transition_event_id)
            VALUES(cycle.cycle_id,cycle.action_id,p_case_id,'ACCESS_REVOKED',at_time,cycle.effective_version,p_membership_id,transition_id);
        INSERT INTO public.winwin_case_activity_counters(case_id,last_sequence) VALUES(p_case_id,1)
            ON CONFLICT(case_id) DO UPDATE SET last_sequence=public.winwin_case_activity_counters.last_sequence+1 RETURNING last_sequence INTO sequence;
        INSERT INTO public.winwin_case_activity_events(case_id,case_sequence,action_id,cycle_id,transition_event_id,occurred_at)
            VALUES(p_case_id,sequence,cycle.action_id,cycle.cycle_id,transition_id,at_time);
        INSERT INTO public.winwin_action_audit_events VALUES(audit_id,transition_id,cycle.action_id,cycle.cycle_id,p_case_id,link.account_actor_link_id,p_selected_identity_id,authority.membership_id,correlation,at_time);
        INSERT INTO public.winwin_action_audit_proofs VALUES(audit_id,'ACCESS_REVOKE',authority.grant_id,p_selected_identity_id,authority.membership_id,authority.relationship_id,p_case_id);
    END LOOP;
    INSERT INTO public.winwin_membership_revocation_receipts VALUES(link.account_actor_link_id,p_idempotency_key,digest,p_membership_id);
    RETURN QUERY SELECT p_membership_id,at_time,count(*) FROM public.winwin_responsibility_cycle_ends e WHERE e.revoked_membership_id=p_membership_id;
END $$;
REVOKE ALL ON FUNCTION public.winwin_revoke_membership(UUID,UUID,UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_revoke_membership(UUID,UUID,UUID,UUID) TO authenticated;
COMMIT;
