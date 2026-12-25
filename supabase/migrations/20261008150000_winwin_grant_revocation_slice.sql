-- Issuer-only Grant revocation and append-only responsibility closure.
BEGIN;
ALTER TABLE public.winwin_action_transition_events DROP CONSTRAINT winwin_action_transition_events_event_kind_check;
ALTER TABLE public.winwin_action_transition_events ADD CHECK (event_kind IN ('ACTION_CREATED','ACTION_ASSIGNED','ACTION_ACCEPTED','ACTION_STARTED','ACTION_COMPLETED','ACCESS_REVOKED'));
ALTER TABLE public.winwin_action_audit_proofs DROP CONSTRAINT winwin_action_audit_proofs_proof_kind_check;
ALTER TABLE public.winwin_action_audit_proofs ADD CHECK (proof_kind IN ('CREATE_ASSIGN','LINKED_SOURCE_READ','TARGET_ACCEPT','TARGET_READ','TARGET_START','TARGET_COMPLETE','ACCESS_REVOKE'));
CREATE TABLE public.winwin_grant_revocations (
    grant_id UUID PRIMARY KEY REFERENCES public.winwin_grants(grant_id),
    case_id UUID NOT NULL REFERENCES public.winwin_cases(case_id),
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    revoked_by_identity_id UUID NOT NULL,
    revoked_by_membership_id UUID NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL,
    lifecycle_event_id UUID NOT NULL UNIQUE REFERENCES public.winwin_grant_lifecycle_events(grant_lifecycle_event_id),
    correlation_id UUID NOT NULL,
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    FOREIGN KEY (authority_grant_id,revoked_by_identity_id,revoked_by_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id)
);
CREATE TABLE public.winwin_responsibility_cycle_ends (
    cycle_id UUID PRIMARY KEY,
    action_id UUID NOT NULL,
    case_id UUID NOT NULL,
    end_reason TEXT NOT NULL CHECK (end_reason='ACCESS_REVOKED'),
    ended_at TIMESTAMPTZ NOT NULL,
    ended_after_version INTEGER NOT NULL CHECK (ended_after_version BETWEEN 1 AND 3),
    revoked_grant_id UUID NOT NULL REFERENCES public.winwin_grant_revocations(grant_id),
    transition_event_id UUID NOT NULL UNIQUE,
    FOREIGN KEY (cycle_id,action_id,case_id) REFERENCES public.winwin_responsibility_cycles(cycle_id,action_id,case_id),
    FOREIGN KEY (transition_event_id,action_id,cycle_id,case_id) REFERENCES public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id)
);
CREATE TABLE public.winwin_grant_revocation_receipts (
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    grant_id UUID NOT NULL REFERENCES public.winwin_grant_revocations(grant_id),
    PRIMARY KEY (account_actor_link_id,operation_key)
);
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['winwin_grant_revocations','winwin_responsibility_cycle_ends','winwin_grant_revocation_receipts'] LOOP
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;

-- Preserve prior command bodies and ACLs; closure must be checked before replay.
DO $$ DECLARE signature TEXT; definition TEXT; needle TEXT := 'IF cycle.ended_at IS NOT NULL THEN'; BEGIN
    FOREACH signature IN ARRAY ARRAY[
        'public.winwin_accept_action(uuid,uuid,uuid,uuid,integer,uuid)',
        'public.winwin_start_action(uuid,uuid,uuid,uuid,integer,uuid)',
        'public.winwin_complete_action(uuid,uuid,uuid,uuid,integer,uuid)'] LOOP
        definition := pg_get_functiondef(signature::regprocedure);
        IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Missing cycle closure guard'; END IF;
        EXECUTE replace(definition,needle,
            'IF cycle.ended_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=p_cycle_id) THEN');
    END LOOP;
    definition := pg_get_functiondef('public.winwin_list_actions(uuid,uuid)'::regprocedure);
    needle := '(CASE WHEN started.cycle_id IS NOT NULL THEN';
    IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Missing Action eligibility projection'; END IF;
    EXECUTE replace(definition,needle,
        'NOT EXISTS (SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id) AND '||needle);
END $$;

CREATE FUNCTION public.winwin_revoke_grant(p_selected_identity_id UUID,p_case_id UUID,p_grant_id UUID,p_idempotency_key UUID)
RETURNS TABLE(grant_id UUID,revoked_at TIMESTAMPTZ,ended_cycle_count BIGINT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    target public.winwin_grants%ROWTYPE;
    prior public.winwin_grant_revocation_receipts%ROWTYPE;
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
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_grant_id IS NULL OR p_idempotency_key IS NULL THEN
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
    SELECT g.* INTO target FROM public.winwin_grants g WHERE g.grant_id=p_grant_id AND g.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    at_time := clock_timestamp();
    SELECT l.* INTO link FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE'
        AND l.provider_subject_id=(SELECT auth.uid())::TEXT AND l.effective_at<=at_time AND l.ended_at IS NULL;
    IF NOT FOUND OR winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT * INTO authority FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_REVOKE'],'CASE',at_time);
    IF authority.grant_id IS NULL OR target.issued_by_identity_id IS DISTINCT FROM p_selected_identity_id
       OR target.issued_by_membership_id IS DISTINCT FROM authority.membership_id THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    digest := winwin_private.request_hash(jsonb_build_object('identity',p_selected_identity_id,'case',p_case_id,'grant',p_grant_id));
    PERFORM pg_advisory_xact_lock(hashtextextended('revoke:'||link.account_actor_link_id::TEXT||':'||p_idempotency_key::TEXT,0));
    SELECT r.* INTO prior FROM public.winwin_grant_revocation_receipts r WHERE r.account_actor_link_id=link.account_actor_link_id AND r.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        RETURN QUERY SELECT r.grant_id,r.revoked_at,(SELECT count(*) FROM public.winwin_responsibility_cycle_ends e WHERE e.revoked_grant_id=r.grant_id)
            FROM public.winwin_grant_revocations r WHERE r.grant_id=prior.grant_id;
        RETURN;
    END IF;
    SELECT e.event_type INTO last_type FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id=p_grant_id ORDER BY e.event_order DESC LIMIT 1;
    IF last_type IS DISTINCT FROM 'ACTIVATED' THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    INSERT INTO public.winwin_grant_lifecycle_events(grant_lifecycle_event_id,grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
        VALUES(lifecycle_id,target.grant_id,target.grantee_identity_id,target.membership_id,target.relationship_id,p_case_id,'REVOKED',p_selected_identity_id,authority.membership_id,correlation,at_time,'ISSUER_REVOKED');
    INSERT INTO public.winwin_grant_revocations VALUES(p_grant_id,p_case_id,link.account_actor_link_id,p_selected_identity_id,authority.membership_id,at_time,lifecycle_id,correlation,authority.grant_id,authority.relationship_id);
    -- Only the exact target participant's unfinished cycles can be affected.
    FOR cycle IN
        SELECT c.*,coalesce(s.row_version,accepted.row_version,c.row_version) AS effective_version
        FROM public.winwin_responsibility_cycles c
        LEFT JOIN public.winwin_action_acceptances accepted ON accepted.cycle_id=c.cycle_id
        LEFT JOIN public.winwin_action_starts s ON s.cycle_id=c.cycle_id
        WHERE c.case_id=p_case_id AND c.assignee_identity_id=target.grantee_identity_id AND c.assignee_membership_id=target.membership_id
          AND c.ended_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=c.cycle_id)
          AND NOT EXISTS (SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id)
        ORDER BY c.action_id,c.cycle_id
    LOOP
        PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=cycle.action_id FOR UPDATE;
        PERFORM 1 FROM public.winwin_responsibility_cycles c WHERE c.cycle_id=cycle.cycle_id FOR UPDATE;
        IF EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(target.grantee_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time) p WHERE p.membership_id=target.membership_id)
           AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(target.grantee_identity_id,p_case_id,
               ARRAY[CASE cycle.effective_version WHEN 1 THEN 'ACTION_ACCEPT' WHEN 2 THEN 'ACTION_START' ELSE 'ACTION_COMPLETE' END],'RECORD',at_time) p WHERE p.membership_id=target.membership_id) THEN
            CONTINUE;
        END IF;
        transition_id := gen_random_uuid(); audit_id := gen_random_uuid();
        INSERT INTO public.winwin_action_transition_events VALUES(transition_id,cycle.action_id,cycle.cycle_id,p_case_id,'ACCESS_REVOKED',p_selected_identity_id,authority.membership_id,correlation,at_time);
        INSERT INTO public.winwin_responsibility_cycle_ends VALUES(cycle.cycle_id,cycle.action_id,p_case_id,'ACCESS_REVOKED',at_time,cycle.effective_version,p_grant_id,transition_id);
        INSERT INTO public.winwin_case_activity_counters(case_id,last_sequence) VALUES(p_case_id,1)
            ON CONFLICT(case_id) DO UPDATE SET last_sequence=public.winwin_case_activity_counters.last_sequence+1 RETURNING last_sequence INTO sequence;
        INSERT INTO public.winwin_case_activity_events(case_id,case_sequence,action_id,cycle_id,transition_event_id,occurred_at)
            VALUES(p_case_id,sequence,cycle.action_id,cycle.cycle_id,transition_id,at_time);
        INSERT INTO public.winwin_action_audit_events VALUES(audit_id,transition_id,cycle.action_id,cycle.cycle_id,p_case_id,link.account_actor_link_id,p_selected_identity_id,authority.membership_id,correlation,at_time);
        INSERT INTO public.winwin_action_audit_proofs VALUES(audit_id,'ACCESS_REVOKE',authority.grant_id,p_selected_identity_id,authority.membership_id,authority.relationship_id,p_case_id);
    END LOOP;
    INSERT INTO public.winwin_grant_revocation_receipts VALUES(link.account_actor_link_id,p_idempotency_key,digest,p_grant_id);
    RETURN QUERY SELECT p_grant_id,at_time,count(*) FROM public.winwin_responsibility_cycle_ends e WHERE e.revoked_grant_id=p_grant_id;
END $$;
REVOKE ALL ON FUNCTION public.winwin_revoke_grant(UUID,UUID,UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_revoke_grant(UUID,UUID,UUID,UUID) TO authenticated;
COMMIT;
