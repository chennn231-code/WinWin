\set ON_ERROR_STOP on
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM public.winwin_action_acceptances x
        JOIN public.winwin_action_transition_events e ON e.event_id=x.transition_event_id
        WHERE e.event_kind<>'ACTION_ACCEPTED' OR e.actor_identity_id<>x.accepted_by_identity_id
          OR e.actor_membership_id<>x.accepted_by_membership_id OR e.occurred_at<>x.accepted_at) THEN
        RAISE EXCEPTION 'Acceptance attribution/time mismatch';
    END IF;
    IF (SELECT count(*) FROM public.winwin_action_acceptances)<>(SELECT count(*) FROM public.winwin_action_transition_events WHERE event_kind='ACTION_ACCEPTED')
       OR EXISTS (SELECT 1 FROM public.winwin_action_acceptances x WHERE
          (SELECT count(*) FROM public.winwin_action_acceptance_receipts r WHERE r.cycle_id=x.cycle_id)<>1
          OR (SELECT count(*) FROM public.winwin_case_activity_events a WHERE a.transition_event_id=x.transition_event_id)<>1
          OR (SELECT count(*) FROM public.winwin_action_audit_events a WHERE a.transition_event_id=x.transition_event_id)<>1
          OR (SELECT count(*) FROM public.winwin_action_audit_proofs p JOIN public.winwin_action_audit_events a USING(audit_id) WHERE a.transition_event_id=x.transition_event_id)<>2) THEN
        RAISE EXCEPTION 'Acceptance atomic cardinality mismatch';
    END IF;
    IF EXISTS (SELECT 1 FROM public.winwin_case_activity_counters c WHERE c.last_sequence<>(SELECT count(*) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)
        OR c.last_sequence<>(SELECT max(e.case_sequence) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)) THEN
        RAISE EXCEPTION 'Activity ordering/counter mismatch';
    END IF;
END $$;
SELECT count(*) AS durable_acceptances FROM public.winwin_action_acceptances;
\echo PASS: acceptance/event/activity/audit/two proofs/receipt attribution and cardinality; activity ordering
