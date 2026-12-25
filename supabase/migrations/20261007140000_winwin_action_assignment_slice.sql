-- Action creation and initial exact-participant assignment. Local verification only.
BEGIN;

CREATE TABLE public.winwin_actions (
    action_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL REFERENCES public.winwin_cases(case_id) ON DELETE RESTRICT,
    source_care_update_id UUID NOT NULL,
    source_version_id UUID NOT NULL,
    creator_identity_id UUID NOT NULL,
    creator_membership_id UUID NOT NULL,
    created_by_account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    title TEXT NOT NULL CHECK (title = btrim(title) AND char_length(title) BETWEEN 1 AND 160),
    reason TEXT NOT NULL CHECK (reason = btrim(reason) AND char_length(reason) BETWEEN 1 AND 1000),
    due_at TIMESTAMPTZ,
    visibility_policy TEXT NOT NULL CHECK (visibility_policy = 'CASE_SHARED'),
    created_at TIMESTAMPTZ NOT NULL,
    UNIQUE (action_id, case_id),
    FOREIGN KEY (source_care_update_id, case_id) REFERENCES public.winwin_care_updates(care_update_id, case_id),
    FOREIGN KEY (source_version_id, source_care_update_id) REFERENCES public.winwin_care_update_versions(care_update_version_id, care_update_id),
    FOREIGN KEY (creator_membership_id, creator_identity_id, case_id) REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id)
);

CREATE TABLE public.winwin_responsibility_cycles (
    cycle_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_id UUID NOT NULL,
    case_id UUID NOT NULL,
    assigner_identity_id UUID NOT NULL,
    assigner_membership_id UUID NOT NULL,
    assignee_identity_id UUID NOT NULL,
    assignee_membership_id UUID NOT NULL,
    assignee_display_name TEXT NOT NULL CHECK (char_length(assignee_display_name) BETWEEN 1 AND 100),
    state TEXT NOT NULL CHECK (state = 'ASSIGNED'),
    assigned_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ CHECK (ended_at IS NULL),
    row_version INTEGER NOT NULL DEFAULT 1 CHECK (row_version = 1),
    UNIQUE (cycle_id, action_id, case_id),
    FOREIGN KEY (action_id, case_id) REFERENCES public.winwin_actions(action_id, case_id),
    FOREIGN KEY (assigner_membership_id, assigner_identity_id, case_id) REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id),
    FOREIGN KEY (assignee_membership_id, assignee_identity_id, case_id) REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id)
);
CREATE UNIQUE INDEX uq_winwin_effective_responsibility_cycle
    ON public.winwin_responsibility_cycles(action_id) WHERE ended_at IS NULL;

CREATE TABLE public.winwin_action_transition_events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_id UUID NOT NULL,
    cycle_id UUID NOT NULL,
    case_id UUID NOT NULL,
    event_kind TEXT NOT NULL CHECK (event_kind IN ('ACTION_CREATED', 'ACTION_ASSIGNED')),
    actor_identity_id UUID NOT NULL,
    actor_membership_id UUID NOT NULL,
    correlation_id UUID NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    UNIQUE (action_id, event_kind),
    UNIQUE (event_id, action_id, cycle_id, case_id),
    FOREIGN KEY (cycle_id, action_id, case_id) REFERENCES public.winwin_responsibility_cycles(cycle_id, action_id, case_id),
    FOREIGN KEY (actor_membership_id, actor_identity_id, case_id) REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id)
);

CREATE TABLE public.winwin_case_activity_counters (
    case_id UUID PRIMARY KEY REFERENCES public.winwin_cases(case_id),
    last_sequence BIGINT NOT NULL CHECK (last_sequence >= 0)
);
CREATE TABLE public.winwin_case_activity_events (
    activity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL,
    case_sequence BIGINT NOT NULL CHECK (case_sequence > 0),
    action_id UUID NOT NULL,
    cycle_id UUID NOT NULL,
    transition_event_id UUID NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    UNIQUE (case_id, case_sequence),
    UNIQUE (transition_event_id),
    FOREIGN KEY (transition_event_id, action_id, cycle_id, case_id) REFERENCES public.winwin_action_transition_events(event_id, action_id, cycle_id, case_id)
);

CREATE TABLE public.winwin_action_audit_events (
    audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transition_event_id UUID NOT NULL UNIQUE,
    action_id UUID NOT NULL,
    cycle_id UUID NOT NULL,
    case_id UUID NOT NULL,
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    actor_identity_id UUID NOT NULL,
    actor_membership_id UUID NOT NULL,
    correlation_id UUID NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    UNIQUE (audit_id, case_id),
    FOREIGN KEY (transition_event_id, action_id, cycle_id, case_id) REFERENCES public.winwin_action_transition_events(event_id, action_id, cycle_id, case_id),
    FOREIGN KEY (actor_membership_id, actor_identity_id, case_id) REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id)
);
CREATE TABLE public.winwin_action_audit_proofs (
    audit_id UUID NOT NULL,
    proof_kind TEXT NOT NULL CHECK (proof_kind IN ('CREATE_ASSIGN', 'LINKED_SOURCE_READ', 'TARGET_ACCEPT', 'TARGET_READ')),
    grant_id UUID NOT NULL,
    identity_id UUID NOT NULL,
    membership_id UUID NOT NULL,
    relationship_id UUID NOT NULL,
    case_id UUID NOT NULL,
    PRIMARY KEY (audit_id, proof_kind),
    FOREIGN KEY (audit_id, case_id) REFERENCES public.winwin_action_audit_events(audit_id, case_id),
    FOREIGN KEY (grant_id, identity_id, membership_id, relationship_id, case_id) REFERENCES public.winwin_grants(grant_id, grantee_identity_id, membership_id, relationship_id, case_id)
);
CREATE TABLE public.winwin_action_command_receipts (
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    action_id UUID NOT NULL,
    cycle_id UUID NOT NULL,
    case_id UUID NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (account_actor_link_id, operation_key),
    FOREIGN KEY (cycle_id, action_id, case_id) REFERENCES public.winwin_responsibility_cycles(cycle_id, action_id, case_id)
);

-- Private target resolution deliberately does not accept an Actor/account claim.
-- Public callers prove their own selected Identity separately; target proof is server-only.
CREATE FUNCTION winwin_private.resolve_action_path(
    p_identity_id UUID, p_case_id UUID, p_capabilities TEXT[], p_scope TEXT, p_at TIMESTAMPTZ
)
RETURNS TABLE(grant_id UUID, membership_id UUID, relationship_id UUID)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT g.grant_id, m.membership_id, r.relationship_id
    FROM public.winwin_active_memberships am
    JOIN public.winwin_case_memberships m ON (m.membership_id, m.identity_id, m.case_id) = (am.membership_id, am.identity_id, am.case_id)
    JOIN public.winwin_grants g ON (g.membership_id, g.grantee_identity_id, g.case_id) = (m.membership_id, m.identity_id, m.case_id)
    JOIN public.winwin_case_relationships r ON (r.relationship_id, r.membership_id, r.identity_id, r.case_id) = (g.relationship_id, g.membership_id, g.grantee_identity_id, g.case_id)
    WHERE m.identity_id = p_identity_id AND m.case_id = p_case_id
      AND cardinality(p_capabilities) > 0
      AND m.valid_from <= p_at AND (m.valid_until IS NULL OR p_at < m.valid_until)
      AND r.valid_from <= p_at AND (r.valid_until IS NULL OR p_at < r.valid_until)
      AND g.valid_from <= p_at AND (g.valid_until IS NULL OR p_at < g.valid_until)
      AND (SELECT e.event_type = 'ACTIVATED' FROM public.winwin_relationship_lifecycle_events e WHERE e.relationship_id = r.relationship_id ORDER BY e.event_order DESC LIMIT 1)
      AND (SELECT e.event_type = 'ACTIVATED' FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id = g.grant_id ORDER BY e.event_order DESC LIMIT 1)
      AND EXISTS (SELECT 1 FROM public.winwin_grant_scopes s WHERE s.grant_id = g.grant_id AND s.scope_key = p_scope)
      AND NOT EXISTS (
          SELECT 1 FROM unnest(p_capabilities) wanted(capability)
          WHERE NOT EXISTS (SELECT 1 FROM public.winwin_grant_capabilities c WHERE c.grant_id = g.grant_id AND c.capability_key = wanted.capability)
      )
    ORDER BY g.grant_id LIMIT 1
$$;

CREATE FUNCTION winwin_private.action_display_name(p_identity_id UUID)
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT coalesce((
        SELECT left(nullif(btrim(u.raw_user_meta_data->>'display_name'), ''), 100)
        FROM public.winwin_identity_actor_bindings b
        JOIN public.winwin_account_actor_links l ON l.actor_reference_id = b.actor_reference_id
        JOIN auth.users u ON u.id::TEXT = l.provider_subject_id
        WHERE b.identity_id = p_identity_id AND b.ended_at IS NULL AND b.effective_at <= statement_timestamp()
          AND l.provider_key = 'SUPABASE' AND l.ended_at IS NULL AND l.effective_at <= statement_timestamp()
        ORDER BY b.identity_actor_binding_id LIMIT 1
    ), '未提供姓名')
$$;

CREATE FUNCTION public.winwin_list_action_assignees(p_selected_identity_id UUID, p_case_id UUID, p_source_version_id UUID)
RETURNS TABLE(identity_id UUID, membership_id UUID, display_name TEXT, relationship_label TEXT)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT am.identity_id, am.membership_id, winwin_private.action_display_name(am.identity_id), r.relationship_type
    FROM public.winwin_active_memberships am
    CROSS JOIN LATERAL winwin_private.resolve_action_path(am.identity_id, am.case_id, ARRAY['ACTION_ACCEPT'], 'RECORD', statement_timestamp()) target
    JOIN public.winwin_case_relationships r ON r.relationship_id = target.relationship_id
    WHERE am.case_id = p_case_id AND am.membership_id = target.membership_id
      AND winwin_private.current_actor_for_identity(p_selected_identity_id) IS NOT NULL
      AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id, p_case_id, ARRAY['ACTION_CREATE','ACTION_ASSIGN'], 'CASE', statement_timestamp()))
      AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id, p_case_id, ARRAY['RECORD_VIEW'], 'RECORD', statement_timestamp()))
      AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(am.identity_id, p_case_id, ARRAY['RECORD_VIEW'], 'RECORD', statement_timestamp()))
      AND EXISTS (
          SELECT 1 FROM public.winwin_care_update_versions v
          JOIN public.winwin_care_updates cu ON cu.care_update_id = v.care_update_id
          WHERE v.care_update_version_id = p_source_version_id AND cu.case_id = p_case_id AND v.visibility_policy = 'CASE_SHARED'
      )
    ORDER BY am.identity_id, am.membership_id
$$;

CREATE FUNCTION public.winwin_list_actions(p_selected_identity_id UUID, p_case_id UUID)
RETURNS TABLE(action_id UUID, source_version_id UUID, title TEXT, reason TEXT, due_at TIMESTAMPTZ,
    cycle_id UUID, assignee_identity_id UUID, assignee_membership_id UUID, assignee_display_name TEXT, state TEXT, assigned_at TIMESTAMPTZ)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT a.action_id, a.source_version_id, a.title, a.reason, a.due_at,
           c.cycle_id, c.assignee_identity_id, c.assignee_membership_id, c.assignee_display_name,
           CASE WHEN EXISTS (
               SELECT 1 FROM winwin_private.resolve_action_path(c.assignee_identity_id, c.case_id, ARRAY['ACTION_ACCEPT'], 'RECORD', statement_timestamp()) target
               WHERE target.membership_id = c.assignee_membership_id
           ) AND EXISTS (
               SELECT 1 FROM winwin_private.resolve_action_path(c.assignee_identity_id, c.case_id, ARRAY['RECORD_VIEW'], 'RECORD', statement_timestamp()) target
               WHERE target.membership_id = c.assignee_membership_id
           ) THEN c.state ELSE 'NEEDS_REASSIGNMENT' END,
           c.assigned_at
    FROM public.winwin_actions a
    JOIN public.winwin_responsibility_cycles c ON c.action_id = a.action_id AND c.case_id = a.case_id AND c.ended_at IS NULL
    WHERE a.case_id = p_case_id AND a.visibility_policy = 'CASE_SHARED'
      AND winwin_private.current_actor_for_identity(p_selected_identity_id) IS NOT NULL
      AND EXISTS (SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id, p_case_id, ARRAY['RECORD_VIEW'], 'RECORD', statement_timestamp()))
    ORDER BY a.created_at, a.action_id
$$;

CREATE FUNCTION public.winwin_create_assigned_action(
    p_selected_identity_id UUID, p_case_id UUID, p_source_version_id UUID,
    p_assignee_identity_id UUID, p_assignee_membership_id UUID,
    p_title TEXT, p_reason TEXT, p_due_at TIMESTAMPTZ, p_idempotency_key UUID
)
RETURNS TABLE(action_id UUID, cycle_id UUID, created_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    link public.winwin_account_actor_links%ROWTYPE;
    prior public.winwin_action_command_receipts%ROWTYPE;
    mutation RECORD;
    source_read RECORD;
    target_accept RECORD;
    target_read RECORD;
    source_update UUID;
    action_result UUID := gen_random_uuid();
    cycle_result UUID := gen_random_uuid();
    correlation UUID := gen_random_uuid();
    event_result UUID;
    audit_result UUID;
    event_kind TEXT;
    at_time TIMESTAMPTZ;
    digest TEXT;
    last_activity BIGINT;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_UNAUTHENTICATED';
    END IF;
    IF p_selected_identity_id IS NULL OR p_case_id IS NULL OR p_source_version_id IS NULL
       OR p_assignee_identity_id IS NULL OR p_assignee_membership_id IS NULL OR p_idempotency_key IS NULL
       OR p_title IS NULL OR char_length(btrim(p_title)) NOT BETWEEN 1 AND 160
       OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 1000
       OR (p_due_at IS NOT NULL AND NOT isfinite(p_due_at)) THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_INVALID_INPUT';
    END IF;
    IF winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;

    -- Case serializes creation/activity allocation. Lifecycle row locks exclude concurrent revocation.
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id = p_case_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l
    WHERE l.provider_key = 'SUPABASE' AND l.provider_subject_id = (SELECT auth.uid())::TEXT
    ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b
    WHERE b.identity_id IN (p_selected_identity_id, p_assignee_identity_id)
    ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id = p_case_id ORDER BY m.membership_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id = p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id = p_case_id ORDER BY g.grant_id FOR SHARE;
    at_time := clock_timestamp();
    SELECT l.* INTO link FROM public.winwin_account_actor_links l
    WHERE l.provider_key = 'SUPABASE' AND l.provider_subject_id = (SELECT auth.uid())::TEXT
      AND l.effective_at <= at_time AND l.ended_at IS NULL;
    IF NOT FOUND OR winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    SELECT * INTO mutation FROM winwin_private.resolve_action_path(p_selected_identity_id, p_case_id, ARRAY['ACTION_CREATE','ACTION_ASSIGN'], 'CASE', at_time);
    SELECT * INTO source_read FROM winwin_private.resolve_action_path(p_selected_identity_id, p_case_id, ARRAY['RECORD_VIEW'], 'RECORD', at_time);
    SELECT * INTO target_accept FROM winwin_private.resolve_action_path(p_assignee_identity_id, p_case_id, ARRAY['ACTION_ACCEPT'], 'RECORD', at_time);
    SELECT * INTO target_read FROM winwin_private.resolve_action_path(p_assignee_identity_id, p_case_id, ARRAY['RECORD_VIEW'], 'RECORD', at_time);
    IF mutation.grant_id IS NULL OR source_read.grant_id IS NULL OR target_accept.grant_id IS NULL OR target_read.grant_id IS NULL
       OR target_accept.membership_id <> p_assignee_membership_id OR target_read.membership_id <> p_assignee_membership_id THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    SELECT cu.care_update_id INTO source_update FROM public.winwin_care_updates cu
    JOIN public.winwin_care_update_versions v ON v.care_update_id = cu.care_update_id
    WHERE v.care_update_version_id = p_source_version_id AND cu.case_id = p_case_id AND v.visibility_policy = 'CASE_SHARED';
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    digest := winwin_private.request_hash(jsonb_build_object(
        'identity', p_selected_identity_id, 'case', p_case_id, 'source', p_source_version_id,
        'assignee', p_assignee_identity_id, 'membership', p_assignee_membership_id,
        'title', btrim(p_title), 'reason', btrim(p_reason), 'due_at', p_due_at));
    -- Prefix isolates Action receipt locks from Care Update publication locks.
    PERFORM pg_advisory_xact_lock(hashtextextended('action:' || link.account_actor_link_id::TEXT || ':' || p_idempotency_key::TEXT, 0));
    SELECT r.* INTO prior FROM public.winwin_action_command_receipts r
    WHERE r.account_actor_link_id = link.account_actor_link_id AND r.operation_key = p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash <> digest THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_CONFLICT';
        END IF;
        RETURN QUERY SELECT prior.action_id, prior.cycle_id, prior.completed_at;
        RETURN;
    END IF;

    INSERT INTO public.winwin_actions(action_id, case_id, source_care_update_id, source_version_id,
        creator_identity_id, creator_membership_id, created_by_account_actor_link_id, title, reason, due_at, visibility_policy, created_at)
    VALUES (action_result, p_case_id, source_update, p_source_version_id, p_selected_identity_id,
        mutation.membership_id, link.account_actor_link_id, btrim(p_title), btrim(p_reason), p_due_at, 'CASE_SHARED', at_time);
    INSERT INTO public.winwin_responsibility_cycles(cycle_id, action_id, case_id, assigner_identity_id, assigner_membership_id,
        assignee_identity_id, assignee_membership_id, assignee_display_name, state, assigned_at)
    VALUES (cycle_result, action_result, p_case_id, p_selected_identity_id, mutation.membership_id,
        p_assignee_identity_id, p_assignee_membership_id, winwin_private.action_display_name(p_assignee_identity_id), 'ASSIGNED', at_time);
    INSERT INTO public.winwin_case_activity_counters(case_id, last_sequence) VALUES (p_case_id, 2)
    ON CONFLICT (case_id) DO UPDATE SET last_sequence = public.winwin_case_activity_counters.last_sequence + 2
    RETURNING last_sequence INTO last_activity;
    FOREACH event_kind IN ARRAY ARRAY['ACTION_CREATED','ACTION_ASSIGNED'] LOOP
        event_result := gen_random_uuid();
        audit_result := gen_random_uuid();
        INSERT INTO public.winwin_action_transition_events(event_id, action_id, cycle_id, case_id, event_kind, actor_identity_id, actor_membership_id, correlation_id, occurred_at)
        VALUES (event_result, action_result, cycle_result, p_case_id, event_kind, p_selected_identity_id, mutation.membership_id, correlation, at_time);
        INSERT INTO public.winwin_case_activity_events(case_id, case_sequence, action_id, cycle_id, transition_event_id, occurred_at)
        VALUES (p_case_id, last_activity - CASE WHEN event_kind = 'ACTION_CREATED' THEN 1 ELSE 0 END, action_result, cycle_result, event_result, at_time);
        INSERT INTO public.winwin_action_audit_events(audit_id, transition_event_id, action_id, cycle_id, case_id, account_actor_link_id, actor_identity_id, actor_membership_id, correlation_id, occurred_at)
        VALUES (audit_result, event_result, action_result, cycle_result, p_case_id, link.account_actor_link_id, p_selected_identity_id, mutation.membership_id, correlation, at_time);
        INSERT INTO public.winwin_action_audit_proofs(audit_id, proof_kind, grant_id, identity_id, membership_id, relationship_id, case_id) VALUES
            (audit_result, 'CREATE_ASSIGN', mutation.grant_id, p_selected_identity_id, mutation.membership_id, mutation.relationship_id, p_case_id),
            (audit_result, 'LINKED_SOURCE_READ', source_read.grant_id, p_selected_identity_id, source_read.membership_id, source_read.relationship_id, p_case_id),
            (audit_result, 'TARGET_ACCEPT', target_accept.grant_id, p_assignee_identity_id, target_accept.membership_id, target_accept.relationship_id, p_case_id),
            (audit_result, 'TARGET_READ', target_read.grant_id, p_assignee_identity_id, target_read.membership_id, target_read.relationship_id, p_case_id);
    END LOOP;
    INSERT INTO public.winwin_action_command_receipts(account_actor_link_id, operation_key, request_hash, action_id, cycle_id, case_id, completed_at)
    VALUES (link.account_actor_link_id, p_idempotency_key, digest, action_result, cycle_result, p_case_id, at_time);
    RETURN QUERY SELECT action_result, cycle_result, at_time;
END;
$$;

DO $$
DECLARE table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY['winwin_actions','winwin_responsibility_cycles','winwin_action_transition_events',
        'winwin_case_activity_counters','winwin_case_activity_events','winwin_action_audit_events','winwin_action_audit_proofs','winwin_action_command_receipts'] LOOP
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated, service_role', table_name);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', table_name);
        IF table_name <> 'winwin_case_activity_counters' THEN
            EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()', 'trg_' || table_name || '_immutable', table_name);
        END IF;
    END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION winwin_private.resolve_action_path(UUID,UUID,TEXT[],TEXT,TIMESTAMPTZ), winwin_private.action_display_name(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.winwin_list_action_assignees(UUID,UUID,UUID), public.winwin_list_actions(UUID,UUID),
    public.winwin_create_assigned_action(UUID,UUID,UUID,UUID,UUID,TEXT,TEXT,TIMESTAMPTZ,UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.winwin_list_action_assignees(UUID,UUID,UUID), public.winwin_list_actions(UUID,UUID),
    public.winwin_create_assigned_action(UUID,UUID,UUID,UUID,UUID,TEXT,TEXT,TIMESTAMPTZ,UUID) TO authenticated;

COMMIT;
