\set ON_ERROR_STOP on
DO $$ BEGIN
    IF (SELECT count(*) FROM public.winwin_grant_revocations)<>2 OR (SELECT count(*) FROM public.winwin_grant_revocation_receipts)<>2 THEN
        RAISE EXCEPTION 'Unexpected durable revocation cardinality';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e
        LEFT JOIN public.winwin_grant_revocations r ON r.grant_id=e.revoked_grant_id
        LEFT JOIN public.winwin_grant_lifecycle_events l ON l.grant_lifecycle_event_id=r.lifecycle_event_id
        LEFT JOIN public.winwin_action_transition_events t ON t.event_id=e.transition_event_id
        LEFT JOIN public.winwin_case_activity_events activity ON activity.transition_event_id=t.event_id
        LEFT JOIN public.winwin_action_audit_events audit ON audit.transition_event_id=t.event_id
        LEFT JOIN public.winwin_action_audit_proofs proof ON proof.audit_id=audit.audit_id AND proof.proof_kind='ACCESS_REVOKE'
        LEFT JOIN public.winwin_action_completions done ON done.cycle_id=e.cycle_id
        WHERE r.grant_id IS NULL OR l.event_type<>'REVOKED' OR t.event_kind<>'ACCESS_REVOKED' OR activity.activity_id IS NULL OR audit.audit_id IS NULL OR proof.audit_id IS NULL OR done.cycle_id IS NOT NULL
           OR e.ended_at<>r.revoked_at OR l.occurred_at<>r.revoked_at OR t.occurred_at<>e.ended_at OR activity.occurred_at<>e.ended_at OR audit.occurred_at<>e.ended_at
           OR t.actor_identity_id<>r.revoked_by_identity_id OR t.actor_membership_id<>r.revoked_by_membership_id
           OR proof.grant_id<>r.authority_grant_id OR audit.account_actor_link_id<>r.account_actor_link_id
           OR audit.correlation_id<>r.correlation_id OR t.correlation_id<>r.correlation_id) THEN
        RAISE EXCEPTION 'Revocation fact/event/activity/audit/proof mismatch';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_case_activity_counters c WHERE c.last_sequence<>(SELECT count(*) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)
        OR c.last_sequence<>(SELECT max(e.case_sequence) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)) THEN
        RAISE EXCEPTION 'Activity ordering mismatch';
    END IF;
END $$;
SELECT count(*) AS durable_cycle_ends FROM public.winwin_responsibility_cycle_ends;
\echo PASS: revocation/end/lifecycle/event/activity/audit/proof attribution and atomic cardinality
