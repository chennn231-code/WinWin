-- Exact in-progress assignee completes an Action; append-only effective cycle version 4.
BEGIN;
ALTER TABLE public.winwin_action_transition_events DROP CONSTRAINT winwin_action_transition_events_event_kind_check;
ALTER TABLE public.winwin_action_transition_events ADD CHECK (event_kind IN ('ACTION_CREATED','ACTION_ASSIGNED','ACTION_ACCEPTED','ACTION_STARTED','ACTION_COMPLETED'));
ALTER TABLE public.winwin_action_audit_proofs DROP CONSTRAINT winwin_action_audit_proofs_proof_kind_check;
ALTER TABLE public.winwin_action_audit_proofs ADD CHECK (proof_kind IN ('CREATE_ASSIGN','LINKED_SOURCE_READ','TARGET_ACCEPT','TARGET_READ','TARGET_START','TARGET_COMPLETE'));
CREATE TABLE public.winwin_action_completions (
    cycle_id UUID PRIMARY KEY REFERENCES public.winwin_action_starts(cycle_id),
    action_id UUID NOT NULL,
    case_id UUID NOT NULL,
    completed_by_identity_id UUID NOT NULL,
    completed_by_membership_id UUID NOT NULL,
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    completed_at TIMESTAMPTZ NOT NULL,
    row_version INTEGER NOT NULL CHECK (row_version=4),
    transition_event_id UUID NOT NULL UNIQUE,
    FOREIGN KEY (cycle_id,action_id,case_id,completed_by_identity_id,completed_by_membership_id)
        REFERENCES public.winwin_responsibility_cycles(cycle_id,action_id,case_id,assignee_identity_id,assignee_membership_id),
    FOREIGN KEY (transition_event_id,action_id,cycle_id,case_id)
        REFERENCES public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id)
);
CREATE TABLE public.winwin_action_completion_receipts (
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    cycle_id UUID NOT NULL REFERENCES public.winwin_action_completions(cycle_id),
    PRIMARY KEY (account_actor_link_id,operation_key)
);
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['winwin_action_completions','winwin_action_completion_receipts'] LOOP
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;
DROP FUNCTION public.winwin_list_actions(UUID,UUID);
CREATE FUNCTION public.winwin_list_actions(p_selected_identity_id UUID,p_case_id UUID)
RETURNS TABLE(action_id UUID,source_version_id UUID,title TEXT,reason TEXT,due_at TIMESTAMPTZ,
    cycle_id UUID,assignee_identity_id UUID,assignee_membership_id UUID,assignee_display_name TEXT,
    state TEXT,assigned_at TIMESTAMPTZ,row_version INTEGER,can_accept BOOLEAN,
    accepted_by_identity_id UUID,accepted_by_membership_id UUID,accepted_at TIMESTAMPTZ,
    can_start BOOLEAN,started_by_identity_id UUID,started_by_membership_id UUID,started_at TIMESTAMPTZ,
    can_complete BOOLEAN,completed_by_identity_id UUID,completed_by_membership_id UUID,completed_at TIMESTAMPTZ)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT a.action_id,a.source_version_id,a.title,a.reason,a.due_at,
        c.cycle_id,c.assignee_identity_id,c.assignee_membership_id,c.assignee_display_name,
        CASE WHEN completed.cycle_id IS NOT NULL THEN 'COMPLETED' WHEN NOT eligible.valid THEN 'NEEDS_REASSIGNMENT'
             WHEN started.cycle_id IS NOT NULL THEN 'IN_PROGRESS'
             WHEN accepted.cycle_id IS NOT NULL THEN 'ACCEPTED' ELSE 'ASSIGNED' END,
        c.assigned_at,coalesce(completed.row_version,started.row_version,accepted.row_version,c.row_version),
        eligible.valid AND accepted.cycle_id IS NULL AND c.assignee_identity_id=p_selected_identity_id,
        accepted.accepted_by_identity_id,accepted.accepted_by_membership_id,accepted.accepted_at,
        eligible.valid AND start_path.valid AND accepted.cycle_id IS NOT NULL AND started.cycle_id IS NULL AND c.assignee_identity_id=p_selected_identity_id,
        started.started_by_identity_id,started.started_by_membership_id,started.started_at,
        eligible.valid AND complete_path.valid AND started.cycle_id IS NOT NULL AND completed.cycle_id IS NULL AND c.assignee_identity_id=p_selected_identity_id,
        completed.completed_by_identity_id,completed.completed_by_membership_id,completed.completed_at
    FROM public.winwin_actions a
    JOIN public.winwin_responsibility_cycles c ON (c.action_id,c.case_id)=(a.action_id,a.case_id) AND c.ended_at IS NULL
    LEFT JOIN public.winwin_action_acceptances accepted ON accepted.cycle_id=c.cycle_id
    LEFT JOIN public.winwin_action_starts started ON started.cycle_id=c.cycle_id
    LEFT JOIN public.winwin_action_completions completed ON completed.cycle_id=c.cycle_id
    CROSS JOIN LATERAL (SELECT EXISTS (
        SELECT 1 FROM winwin_private.resolve_action_path(c.assignee_identity_id,c.case_id,ARRAY['ACTION_COMPLETE'],'RECORD',statement_timestamp()) p
        WHERE p.membership_id=c.assignee_membership_id) AS valid) complete_path
    CROSS JOIN LATERAL (SELECT EXISTS (
        SELECT 1 FROM winwin_private.resolve_action_path(c.assignee_identity_id,c.case_id,ARRAY['ACTION_START'],'RECORD',statement_timestamp()) p
        WHERE p.membership_id=c.assignee_membership_id) AS valid) start_path
    CROSS JOIN LATERAL (SELECT
        (CASE WHEN started.cycle_id IS NOT NULL THEN start_path.valid OR complete_path.valid ELSE
            (accepted.cycle_id IS NOT NULL AND start_path.valid) OR EXISTS (
            SELECT 1 FROM winwin_private.resolve_action_path(c.assignee_identity_id,c.case_id,ARRAY['ACTION_ACCEPT'],'RECORD',statement_timestamp()) p
            WHERE p.membership_id=c.assignee_membership_id) END)
        AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(c.assignee_identity_id,c.case_id,ARRAY['RECORD_VIEW'],'RECORD',statement_timestamp()) p
            WHERE p.membership_id=c.assignee_membership_id) AS valid) eligible
    WHERE a.case_id=p_case_id AND a.visibility_policy='CASE_SHARED'
      AND winwin_private.current_actor_for_identity(p_selected_identity_id) IS NOT NULL
      AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',statement_timestamp()))
    ORDER BY a.created_at,a.action_id
$$;
CREATE FUNCTION public.winwin_complete_action(p_selected_identity_id UUID, p_case_id UUID,
    p_action_id UUID, p_cycle_id UUID, p_expected_version INTEGER, p_idempotency_key UUID)
RETURNS TABLE(action_id UUID, cycle_id UUID, completed_by_identity_id UUID, completed_by_membership_id UUID, completed_at TIMESTAMPTZ, row_version INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    cycle public.winwin_responsibility_cycles%ROWTYPE;
    prior public.winwin_action_completion_receipts%ROWTYPE;
    complete_path RECORD;
    read_path RECORD;
    at_time TIMESTAMPTZ;
    digest TEXT;
    event_id UUID := gen_random_uuid();
    audit_id UUID := gen_random_uuid();
    correlation UUID := gen_random_uuid();
    sequence BIGINT;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_UNAUTHENTICATED';
    END IF;
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_action_id IS NULL OR p_cycle_id IS NULL
       OR p_expected_version IS NULL OR p_expected_version < 1 OR p_idempotency_key IS NULL THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_INVALID_INPUT';
    END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    -- Match creation/lifecycle lock ordering, then re-prove authority at database time.
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id = p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b WHERE b.identity_id=p_selected_identity_id ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
    PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=p_action_id AND a.case_id=p_case_id FOR UPDATE;
    SELECT c.* INTO cycle FROM public.winwin_responsibility_cycles c WHERE c.cycle_id=p_cycle_id AND c.action_id=p_action_id AND c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND OR cycle.assignee_identity_id <> p_selected_identity_id THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    at_time := clock_timestamp();
    SELECT l.* INTO link FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE'
        AND l.provider_subject_id=(SELECT auth.uid())::TEXT AND l.effective_at<=at_time AND l.ended_at IS NULL;
    IF NOT FOUND OR winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    SELECT * INTO complete_path FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_COMPLETE'],'RECORD',at_time);
    SELECT * INTO read_path FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time);
    IF complete_path.grant_id IS NULL OR read_path.grant_id IS NULL
       OR complete_path.membership_id<>cycle.assignee_membership_id OR read_path.membership_id<>cycle.assignee_membership_id
       OR NOT EXISTS (SELECT 1 FROM public.winwin_actions a WHERE a.action_id=p_action_id AND a.case_id=p_case_id AND a.visibility_policy='CASE_SHARED') THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    IF cycle.ended_at IS NOT NULL THEN RAISE EXCEPTION USING MESSAGE = 'WINWIN_CONFLICT'; END IF;
    digest := winwin_private.request_hash(jsonb_build_object('identity',p_selected_identity_id,'case',p_case_id,'action',p_action_id,'cycle',p_cycle_id,'version',p_expected_version));
    PERFORM pg_advisory_xact_lock(hashtextextended('complete:'||link.account_actor_link_id::TEXT||':'||p_idempotency_key::TEXT,0));
    SELECT r.* INTO prior FROM public.winwin_action_completion_receipts r WHERE r.account_actor_link_id=link.account_actor_link_id AND r.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION USING MESSAGE = 'WINWIN_CONFLICT'; END IF;
        RETURN QUERY SELECT x.action_id,x.cycle_id,x.completed_by_identity_id,x.completed_by_membership_id,x.completed_at,x.row_version
            FROM public.winwin_action_completions x WHERE x.cycle_id=prior.cycle_id;
        RETURN;
    END IF;
    IF cycle.state<>'ASSIGNED' OR p_expected_version<>3
       OR NOT EXISTS (SELECT 1 FROM public.winwin_action_starts x WHERE x.cycle_id=p_cycle_id AND x.row_version=p_expected_version)
       OR EXISTS (SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=p_cycle_id) THEN
        RAISE EXCEPTION USING MESSAGE = 'WINWIN_CONFLICT';
    END IF;
    INSERT INTO public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id,event_kind,actor_identity_id,actor_membership_id,correlation_id,occurred_at)
        VALUES(event_id,p_action_id,p_cycle_id,p_case_id,'ACTION_COMPLETED',p_selected_identity_id,cycle.assignee_membership_id,correlation,at_time);
    INSERT INTO public.winwin_action_completions VALUES(p_cycle_id,p_action_id,p_case_id,p_selected_identity_id,cycle.assignee_membership_id,link.account_actor_link_id,at_time,4,event_id);
    INSERT INTO public.winwin_case_activity_counters(case_id,last_sequence) VALUES(p_case_id,1)
        ON CONFLICT(case_id) DO UPDATE SET last_sequence=public.winwin_case_activity_counters.last_sequence+1 RETURNING last_sequence INTO sequence;
    INSERT INTO public.winwin_case_activity_events(case_id,case_sequence,action_id,cycle_id,transition_event_id,occurred_at)
        VALUES(p_case_id,sequence,p_action_id,p_cycle_id,event_id,at_time);
    INSERT INTO public.winwin_action_audit_events(audit_id,transition_event_id,action_id,cycle_id,case_id,account_actor_link_id,actor_identity_id,actor_membership_id,correlation_id,occurred_at)
        VALUES(audit_id,event_id,p_action_id,p_cycle_id,p_case_id,link.account_actor_link_id,p_selected_identity_id,cycle.assignee_membership_id,correlation,at_time);
    INSERT INTO public.winwin_action_audit_proofs(audit_id,proof_kind,grant_id,identity_id,membership_id,relationship_id,case_id) VALUES
        (audit_id,'TARGET_COMPLETE',complete_path.grant_id,p_selected_identity_id,complete_path.membership_id,complete_path.relationship_id,p_case_id),
        (audit_id,'TARGET_READ',read_path.grant_id,p_selected_identity_id,read_path.membership_id,read_path.relationship_id,p_case_id);
    INSERT INTO public.winwin_action_completion_receipts VALUES(link.account_actor_link_id,p_idempotency_key,digest,p_cycle_id);
    RETURN QUERY SELECT p_action_id,p_cycle_id,p_selected_identity_id,cycle.assignee_membership_id,at_time,4;
END $$;
REVOKE ALL ON FUNCTION public.winwin_list_actions(UUID,UUID),public.winwin_complete_action(UUID,UUID,UUID,UUID,INTEGER,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_list_actions(UUID,UUID),public.winwin_complete_action(UUID,UUID,UUID,UUID,INTEGER,UUID) TO authenticated;
COMMIT;
