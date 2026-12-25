\set ON_ERROR_STOP on
\if :{?expected_successors}
\else
\set expected_successors 3
\endif
SELECT set_config('winwin.test.expected_successors', :'expected_successors', false);
DO $$ BEGIN
    IF (SELECT count(*) FROM public.winwin_responsibility_successors)<>current_setting('winwin.test.expected_successors')::INTEGER OR (SELECT count(*) FROM public.winwin_action_reassignment_receipts)<>current_setting('winwin.test.expected_successors')::INTEGER THEN
        RAISE EXCEPTION 'Unexpected durable successor/receipt cardinality';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_responsibility_cycles c WHERE NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id) GROUP BY c.action_id HAVING count(*)>1) THEN
        RAISE EXCEPTION 'More than one effective cycle';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_actions a WHERE
        (SELECT count(*) FROM public.winwin_responsibility_cycles c WHERE c.action_id=a.action_id)-(SELECT count(*) FROM public.winwin_responsibility_successors s WHERE s.action_id=a.action_id)<>1) THEN
        RAISE EXCEPTION 'Responsibility chain has multiple roots or missing edges';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_responsibility_successors s
        JOIN public.winwin_responsibility_cycle_ends ended ON ended.cycle_id=s.predecessor_cycle_id
        JOIN public.winwin_responsibility_cycles c ON c.cycle_id=s.successor_cycle_id
        LEFT JOIN public.winwin_action_transition_events t ON t.cycle_id=c.cycle_id AND t.event_kind='ACTION_REASSIGNED'
        LEFT JOIN public.winwin_case_activity_events activity ON activity.transition_event_id=t.event_id
        LEFT JOIN public.winwin_action_audit_events audit ON audit.transition_event_id=t.event_id
        WHERE c.assigned_at<ended.ended_at OR t.event_id IS NULL OR activity.activity_id IS NULL OR audit.audit_id IS NULL
           OR t.occurred_at<>c.assigned_at OR activity.occurred_at<>c.assigned_at OR audit.occurred_at<>c.assigned_at
           OR t.actor_identity_id<>c.assigner_identity_id OR t.actor_membership_id<>c.assigner_membership_id
           OR audit.correlation_id<>t.correlation_id OR audit.actor_identity_id<>c.assigner_identity_id OR audit.actor_membership_id<>c.assigner_membership_id
           OR (SELECT count(*) FROM public.winwin_action_audit_proofs p WHERE p.audit_id=audit.audit_id AND p.proof_kind IN ('ACTION_REASSIGN','ACTION_READ','TARGET_ACCEPT','TARGET_READ'))<>4
           OR (SELECT count(*) FROM public.winwin_action_reassignment_receipts r WHERE r.successor_cycle_id=c.cycle_id)<>1) THEN
        RAISE EXCEPTION 'Successor/event/activity/audit/proof/receipt mismatch';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_case_activity_counters c WHERE c.last_sequence<>(SELECT count(*) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)
        OR c.last_sequence<>(SELECT max(e.case_sequence) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)) THEN RAISE EXCEPTION 'Activity ordering mismatch'; END IF;
END $$;
SELECT count(*) AS durable_successors FROM public.winwin_responsibility_successors;
\echo PASS: single effective leaf, typed immutable chain, successor/event/activity/audit/four proofs/receipt attribution and ordering
