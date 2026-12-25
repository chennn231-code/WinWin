-- Explicit successor assignment for an ended, unfinished responsibility cycle.
BEGIN;
DROP INDEX public.uq_winwin_effective_responsibility_cycle;
ALTER TABLE public.winwin_responsibility_cycle_ends ADD UNIQUE(cycle_id,action_id,case_id);
ALTER TABLE public.winwin_action_transition_events DROP CONSTRAINT winwin_action_transition_events_action_id_event_kind_key;
ALTER TABLE public.winwin_action_transition_events ADD UNIQUE(cycle_id,event_kind);
CREATE UNIQUE INDEX uq_winwin_action_created_event ON public.winwin_action_transition_events(action_id) WHERE event_kind='ACTION_CREATED';
ALTER TABLE public.winwin_action_transition_events DROP CONSTRAINT winwin_action_transition_events_event_kind_check;
ALTER TABLE public.winwin_action_transition_events ADD CHECK(event_kind IN ('ACTION_CREATED','ACTION_ASSIGNED','ACTION_ACCEPTED','ACTION_STARTED','ACTION_COMPLETED','ACCESS_REVOKED','ACTION_REASSIGNED'));
ALTER TABLE public.winwin_action_audit_proofs DROP CONSTRAINT winwin_action_audit_proofs_proof_kind_check;
ALTER TABLE public.winwin_action_audit_proofs ADD CHECK(proof_kind IN ('CREATE_ASSIGN','LINKED_SOURCE_READ','TARGET_ACCEPT','TARGET_READ','TARGET_START','TARGET_COMPLETE','ACCESS_REVOKE','ACTION_REASSIGN','ACTION_READ'));
CREATE TABLE public.winwin_responsibility_successors (
    predecessor_cycle_id UUID PRIMARY KEY,
    successor_cycle_id UUID NOT NULL UNIQUE,
    action_id UUID NOT NULL,
    case_id UUID NOT NULL,
    CHECK(predecessor_cycle_id<>successor_cycle_id),
    FOREIGN KEY(predecessor_cycle_id,action_id,case_id) REFERENCES public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id),
    FOREIGN KEY(successor_cycle_id,action_id,case_id) REFERENCES public.winwin_responsibility_cycles(cycle_id,action_id,case_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE public.winwin_action_reassignment_receipts (
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
    successor_cycle_id UUID NOT NULL REFERENCES public.winwin_responsibility_successors(successor_cycle_id),
    PRIMARY KEY(account_actor_link_id,operation_key)
);
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['winwin_responsibility_successors','winwin_action_reassignment_receipts'] LOOP
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;
-- The edge is inserted before its new cycle. Deferred FK forbids orphan edges.
CREATE FUNCTION winwin_private.guard_responsibility_successor() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=NEW.case_id FOR UPDATE;
    PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=NEW.action_id AND a.case_id=NEW.case_id FOR UPDATE;
    IF EXISTS(SELECT 1 FROM public.winwin_responsibility_cycles c WHERE c.cycle_id=NEW.successor_cycle_id) THEN
        RAISE EXCEPTION 'WINWIN_CONFLICT';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_winwin_successor_new_cycle BEFORE INSERT ON public.winwin_responsibility_successors
    FOR EACH ROW EXECUTE FUNCTION winwin_private.guard_responsibility_successor();
CREATE FUNCTION winwin_private.guard_effective_responsibility_cycle() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=NEW.case_id FOR UPDATE;
    PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=NEW.action_id AND a.case_id=NEW.case_id FOR UPDATE;
    IF EXISTS(SELECT 1 FROM public.winwin_responsibility_cycles c WHERE c.action_id=NEW.action_id
        AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id))
       OR (EXISTS(SELECT 1 FROM public.winwin_responsibility_cycles c WHERE c.action_id=NEW.action_id)
           AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_successors s WHERE s.successor_cycle_id=NEW.cycle_id AND s.action_id=NEW.action_id AND s.case_id=NEW.case_id)) THEN
        RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='WINWIN_ONE_EFFECTIVE_CYCLE';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_winwin_one_effective_cycle BEFORE INSERT ON public.winwin_responsibility_cycles
    FOR EACH ROW EXECUTE FUNCTION winwin_private.guard_effective_responsibility_cycle();
REVOKE ALL ON FUNCTION winwin_private.guard_responsibility_successor(),winwin_private.guard_effective_responsibility_cycle() FROM PUBLIC,anon,authenticated,service_role;
DO $$ DECLARE definition TEXT; needle TEXT := 'AND c.ended_at IS NULL'; BEGIN
    definition := pg_get_functiondef('public.winwin_list_actions(uuid,uuid)'::regprocedure);
    IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Missing current cycle projection'; END IF;
    EXECUTE replace(definition,needle,needle||' AND NOT EXISTS (SELECT 1 FROM public.winwin_responsibility_successors successor WHERE successor.predecessor_cycle_id=c.cycle_id)');
END $$;

CREATE FUNCTION public.winwin_list_action_reassignment_candidates(p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID,p_cycle_id UUID)
RETURNS TABLE(identity_id UUID,membership_id UUID,display_name TEXT,relationship_label TEXT)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT am.identity_id,am.membership_id,winwin_private.action_display_name(am.identity_id),r.relationship_type
    FROM public.winwin_active_memberships am
    CROSS JOIN LATERAL winwin_private.resolve_action_path(am.identity_id,am.case_id,ARRAY['ACTION_ACCEPT'],'RECORD',statement_timestamp()) target
    JOIN public.winwin_case_relationships r ON r.relationship_id=target.relationship_id
    JOIN public.winwin_responsibility_cycles old ON old.cycle_id=p_cycle_id AND old.action_id=p_action_id AND old.case_id=p_case_id
    JOIN public.winwin_actions a ON a.action_id=old.action_id AND a.case_id=old.case_id
    WHERE am.case_id=p_case_id AND am.membership_id=target.membership_id AND a.visibility_policy='CASE_SHARED'
      AND (am.identity_id,am.membership_id)<>(old.assignee_identity_id,old.assignee_membership_id)
      AND EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=old.cycle_id)
      AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_successors s WHERE s.predecessor_cycle_id=old.cycle_id)
      AND NOT EXISTS(SELECT 1 FROM public.winwin_action_completions done WHERE done.action_id=p_action_id)
      AND winwin_private.current_actor_for_identity(p_selected_identity_id) IS NOT NULL
      AND EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_REASSIGN'],'RECORD',statement_timestamp()))
      AND EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',statement_timestamp()))
      AND EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(am.identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',statement_timestamp()) read_path WHERE read_path.membership_id=am.membership_id)
    ORDER BY am.identity_id,am.membership_id
$$;
CREATE FUNCTION public.winwin_reassign_ended_action(p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID,p_cycle_id UUID,p_expected_version INTEGER,
    p_assignee_identity_id UUID,p_assignee_membership_id UUID,p_idempotency_key UUID)
RETURNS TABLE(action_id UUID,predecessor_cycle_id UUID,cycle_id UUID,assigned_at TIMESTAMPTZ,row_version INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    old public.winwin_responsibility_cycles%ROWTYPE;
    prior public.winwin_action_reassignment_receipts%ROWTYPE;
    mutation RECORD; reader RECORD; target RECORD; target_reader RECORD;
    at_time TIMESTAMPTZ; digest TEXT; effective_version INTEGER;
    successor_id UUID := gen_random_uuid(); event_id UUID := gen_random_uuid(); audit_id UUID := gen_random_uuid(); correlation UUID := gen_random_uuid(); sequence BIGINT;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_action_id IS NULL OR p_cycle_id IS NULL OR p_expected_version IS NULL
       OR p_assignee_identity_id IS NULL OR p_assignee_membership_id IS NULL OR p_idempotency_key IS NULL THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b WHERE b.identity_id=p_selected_identity_id ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
    PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=p_action_id AND a.case_id=p_case_id AND a.visibility_policy='CASE_SHARED' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT c.* INTO old FROM public.winwin_responsibility_cycles c WHERE c.cycle_id=p_cycle_id AND c.action_id=p_action_id AND c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    at_time := clock_timestamp();
    SELECT l.* INTO link FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT AND l.effective_at<=at_time AND l.ended_at IS NULL;
    IF NOT FOUND OR winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT * INTO mutation FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_REASSIGN'],'RECORD',at_time);
    SELECT * INTO reader FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time);
    SELECT * INTO target FROM winwin_private.resolve_action_path(p_assignee_identity_id,p_case_id,ARRAY['ACTION_ACCEPT'],'RECORD',at_time);
    SELECT * INTO target_reader FROM winwin_private.resolve_action_path(p_assignee_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time);
    IF mutation.grant_id IS NULL OR reader.grant_id IS NULL OR target.grant_id IS NULL OR target_reader.grant_id IS NULL
       OR target.membership_id<>p_assignee_membership_id OR target_reader.membership_id<>p_assignee_membership_id THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    IF (p_assignee_identity_id,p_assignee_membership_id)=(old.assignee_identity_id,old.assignee_membership_id) THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    digest := winwin_private.request_hash(jsonb_build_object('identity',p_selected_identity_id,'case',p_case_id,'action',p_action_id,'cycle',p_cycle_id,'version',p_expected_version,'assignee',p_assignee_identity_id,'membership',p_assignee_membership_id));
    PERFORM pg_advisory_xact_lock(hashtextextended('reassign:'||link.account_actor_link_id::TEXT||':'||p_idempotency_key::TEXT,0));
    SELECT r.* INTO prior FROM public.winwin_action_reassignment_receipts r WHERE r.account_actor_link_id=link.account_actor_link_id AND r.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        RETURN QUERY SELECT c.action_id,s.predecessor_cycle_id,c.cycle_id,c.assigned_at,c.row_version FROM public.winwin_responsibility_successors s
            JOIN public.winwin_responsibility_cycles c ON c.cycle_id=s.successor_cycle_id WHERE s.successor_cycle_id=prior.successor_cycle_id;
        RETURN;
    END IF;
    SELECT coalesce(started.row_version,accepted.row_version,old.row_version) INTO effective_version
        FROM public.winwin_responsibility_cycles c LEFT JOIN public.winwin_action_acceptances accepted ON accepted.cycle_id=c.cycle_id
        LEFT JOIN public.winwin_action_starts started ON started.cycle_id=c.cycle_id WHERE c.cycle_id=p_cycle_id;
    IF effective_version<>p_expected_version
       OR NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=p_cycle_id AND e.ended_after_version=p_expected_version)
       OR EXISTS(SELECT 1 FROM public.winwin_responsibility_successors s WHERE s.predecessor_cycle_id=p_cycle_id)
       OR EXISTS(SELECT 1 FROM public.winwin_action_completions done WHERE done.action_id=p_action_id) THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    INSERT INTO public.winwin_responsibility_successors VALUES(p_cycle_id,successor_id,p_action_id,p_case_id);
    INSERT INTO public.winwin_responsibility_cycles(cycle_id,action_id,case_id,assigner_identity_id,assigner_membership_id,assignee_identity_id,assignee_membership_id,assignee_display_name,state,assigned_at,row_version)
        VALUES(successor_id,p_action_id,p_case_id,p_selected_identity_id,mutation.membership_id,p_assignee_identity_id,p_assignee_membership_id,winwin_private.action_display_name(p_assignee_identity_id),'ASSIGNED',at_time,1);
    INSERT INTO public.winwin_action_transition_events VALUES(event_id,p_action_id,successor_id,p_case_id,'ACTION_REASSIGNED',p_selected_identity_id,mutation.membership_id,correlation,at_time);
    INSERT INTO public.winwin_case_activity_counters(case_id,last_sequence) VALUES(p_case_id,1)
        ON CONFLICT(case_id) DO UPDATE SET last_sequence=public.winwin_case_activity_counters.last_sequence+1 RETURNING last_sequence INTO sequence;
    INSERT INTO public.winwin_case_activity_events(case_id,case_sequence,action_id,cycle_id,transition_event_id,occurred_at) VALUES(p_case_id,sequence,p_action_id,successor_id,event_id,at_time);
    INSERT INTO public.winwin_action_audit_events VALUES(audit_id,event_id,p_action_id,successor_id,p_case_id,link.account_actor_link_id,p_selected_identity_id,mutation.membership_id,correlation,at_time);
    INSERT INTO public.winwin_action_audit_proofs VALUES
        (audit_id,'ACTION_REASSIGN',mutation.grant_id,p_selected_identity_id,mutation.membership_id,mutation.relationship_id,p_case_id),
        (audit_id,'ACTION_READ',reader.grant_id,p_selected_identity_id,reader.membership_id,reader.relationship_id,p_case_id),
        (audit_id,'TARGET_ACCEPT',target.grant_id,p_assignee_identity_id,target.membership_id,target.relationship_id,p_case_id),
        (audit_id,'TARGET_READ',target_reader.grant_id,p_assignee_identity_id,target_reader.membership_id,target_reader.relationship_id,p_case_id);
    INSERT INTO public.winwin_action_reassignment_receipts VALUES(link.account_actor_link_id,p_idempotency_key,digest,successor_id);
    RETURN QUERY SELECT p_action_id,p_cycle_id,successor_id,at_time,1;
END $$;
CREATE FUNCTION public.winwin_list_action_responsibility_history(p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID)
RETURNS TABLE(cycle_id UUID,assignee_identity_id UUID,assignee_membership_id UUID,assignee_display_name TEXT,assigner_identity_id UUID,assigner_membership_id UUID,
    assigned_at TIMESTAMPTZ,accepted_at TIMESTAMPTZ,started_at TIMESTAMPTZ,completed_at TIMESTAMPTZ,ended_at TIMESTAMPTZ,end_reason TEXT,successor_cycle_id UUID)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT c.cycle_id,c.assignee_identity_id,c.assignee_membership_id,c.assignee_display_name,c.assigner_identity_id,c.assigner_membership_id,
        c.assigned_at,accepted.accepted_at,started.started_at,completed.completed_at,e.ended_at,e.end_reason,s.successor_cycle_id
    FROM public.winwin_responsibility_cycles c JOIN public.winwin_actions a ON a.action_id=c.action_id AND a.case_id=c.case_id
    LEFT JOIN public.winwin_action_acceptances accepted ON accepted.cycle_id=c.cycle_id
    LEFT JOIN public.winwin_action_starts started ON started.cycle_id=c.cycle_id
    LEFT JOIN public.winwin_action_completions completed ON completed.cycle_id=c.cycle_id
    LEFT JOIN public.winwin_responsibility_cycle_ends e ON e.cycle_id=c.cycle_id
    LEFT JOIN public.winwin_responsibility_successors s ON s.predecessor_cycle_id=c.cycle_id
    WHERE c.case_id=p_case_id AND c.action_id=p_action_id AND a.visibility_policy='CASE_SHARED'
      AND winwin_private.current_actor_for_identity(p_selected_identity_id) IS NOT NULL
      AND EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',statement_timestamp()))
    ORDER BY c.assigned_at,c.cycle_id
$$;
REVOKE ALL ON FUNCTION public.winwin_list_action_reassignment_candidates(UUID,UUID,UUID,UUID),public.winwin_reassign_ended_action(UUID,UUID,UUID,UUID,INTEGER,UUID,UUID,UUID),public.winwin_list_action_responsibility_history(UUID,UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_list_action_reassignment_candidates(UUID,UUID,UUID,UUID),public.winwin_reassign_ended_action(UUID,UUID,UUID,UUID,INTEGER,UUID,UUID,UUID),public.winwin_list_action_responsibility_history(UUID,UUID,UUID) TO authenticated;
COMMIT;
