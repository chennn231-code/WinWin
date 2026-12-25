\set ON_ERROR_STOP on
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM public.winwin_action_starts x
        JOIN public.winwin_action_transition_events e ON e.event_id=x.transition_event_id
        WHERE e.event_kind<>'ACTION_STARTED' OR e.actor_identity_id<>x.started_by_identity_id
          OR e.actor_membership_id<>x.started_by_membership_id OR e.occurred_at<>x.started_at) THEN
        RAISE EXCEPTION 'Start attribution/time mismatch';
    END IF;
    IF (SELECT count(*) FROM public.winwin_action_starts)<>(SELECT count(*) FROM public.winwin_action_transition_events WHERE event_kind='ACTION_STARTED')
       OR EXISTS (SELECT 1 FROM public.winwin_action_starts x WHERE
          (SELECT count(*) FROM public.winwin_action_start_receipts r WHERE r.cycle_id=x.cycle_id)<>1
          OR (SELECT count(*) FROM public.winwin_case_activity_events a WHERE a.transition_event_id=x.transition_event_id)<>1
          OR (SELECT count(*) FROM public.winwin_action_audit_events a WHERE a.transition_event_id=x.transition_event_id)<>1
          OR (SELECT count(*) FROM public.winwin_action_audit_proofs p JOIN public.winwin_action_audit_events a USING(audit_id) WHERE a.transition_event_id=x.transition_event_id)<>2) THEN
        RAISE EXCEPTION 'Start atomic cardinality mismatch';
    END IF;
    IF EXISTS (SELECT 1 FROM public.winwin_action_starts s JOIN public.winwin_action_acceptances a USING(cycle_id)
        WHERE s.started_at<a.accepted_at OR s.started_by_identity_id<>a.accepted_by_identity_id OR s.started_by_membership_id<>a.accepted_by_membership_id) THEN
        RAISE EXCEPTION 'Start skipped acceptance or lost exact accepter';
    END IF;
    IF EXISTS (SELECT 1 FROM public.winwin_case_activity_counters c WHERE c.last_sequence<>(SELECT count(*) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)
        OR c.last_sequence<>(SELECT max(e.case_sequence) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)) THEN
        RAISE EXCEPTION 'Activity ordering/counter mismatch';
    END IF;
END $$;
SELECT count(*) AS durable_starts FROM public.winwin_action_starts;
\echo PASS: start/event/activity/audit/two proofs/receipt attribution and cardinality; activity ordering
