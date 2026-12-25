\set ON_ERROR_STOP on
DO $$ BEGIN
    IF (SELECT count(*) FROM public.winwin_membership_revocations)<>5
       OR (SELECT count(*) FROM public.winwin_membership_revocation_receipts)<>5
       OR (SELECT count(*) FROM public.winwin_responsibility_cycle_ends WHERE revoked_membership_id IS NOT NULL)<>4 THEN
        RAISE EXCEPTION 'FAIL: unexpected Membership revocation/receipt/closure cardinality';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_membership_revocations r JOIN public.winwin_active_memberships a USING(membership_id))
       OR EXISTS(SELECT 1 FROM public.winwin_membership_revocations r JOIN public.winwin_responsibility_cycles c
            ON c.assignee_membership_id=r.membership_id AND c.assignee_identity_id=r.identity_id AND c.case_id=r.case_id
            WHERE NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id)
              AND NOT EXISTS(SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=c.cycle_id)) THEN
        RAISE EXCEPTION 'FAIL: revoked Membership retains active projection/unfinished effective cycle';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e
        JOIN public.winwin_membership_revocations r ON r.membership_id=e.revoked_membership_id
        JOIN public.winwin_responsibility_cycles c ON c.cycle_id=e.cycle_id
        JOIN public.winwin_action_transition_events t ON t.event_id=e.transition_event_id
        LEFT JOIN public.winwin_case_activity_events activity ON activity.transition_event_id=t.event_id
        LEFT JOIN public.winwin_action_audit_events audit ON audit.transition_event_id=t.event_id
        LEFT JOIN public.winwin_action_audit_proofs proof ON proof.audit_id=audit.audit_id AND proof.proof_kind='ACCESS_REVOKE'
        LEFT JOIN public.winwin_action_acceptances a ON a.cycle_id=c.cycle_id
        LEFT JOIN public.winwin_action_starts s ON s.cycle_id=c.cycle_id
        WHERE c.assignee_membership_id<>r.membership_id OR c.assignee_identity_id<>r.identity_id OR e.case_id<>r.case_id
           OR e.revoked_grant_id IS NOT NULL OR e.ended_after_version<>coalesce(s.row_version,a.row_version,c.row_version)
           OR e.ended_at<>r.revoked_at OR t.occurred_at<>r.revoked_at OR t.actor_identity_id<>r.revoked_by_identity_id
           OR t.actor_membership_id<>r.revoked_by_membership_id OR t.correlation_id<>r.correlation_id OR t.event_kind<>'ACCESS_REVOKED'
           OR activity.activity_id IS NULL OR audit.audit_id IS NULL OR proof.audit_id IS NULL
           OR activity.occurred_at<>r.revoked_at OR audit.occurred_at<>r.revoked_at
           OR audit.actor_identity_id<>r.revoked_by_identity_id OR audit.actor_membership_id<>r.revoked_by_membership_id
           OR audit.account_actor_link_id<>r.account_actor_link_id OR audit.correlation_id<>r.correlation_id
           OR proof.grant_id<>r.authority_grant_id OR proof.membership_id<>r.revoked_by_membership_id
           OR proof.identity_id<>r.revoked_by_identity_id OR proof.relationship_id<>r.authority_relationship_id
           OR EXISTS(SELECT 1 FROM public.winwin_action_completions x WHERE x.cycle_id=c.cycle_id)
           OR e.ended_at<coalesce(s.started_at,a.accepted_at,c.assigned_at)) THEN
        RAISE EXCEPTION 'FAIL: closure attribution/time/audit/source mismatch';
    END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_case_activity_counters c WHERE c.last_sequence<>(SELECT count(*) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)
        OR c.last_sequence<>(SELECT max(case_sequence) FROM public.winwin_case_activity_events e WHERE e.case_id=c.case_id)) THEN
        RAISE EXCEPTION 'FAIL: activity sequence/counter mismatch';
    END IF;
END $$;
\echo PASS: five durable Membership revocations/receipts, four exact closures; no invalid active responsibility; attribution/history/order consistent
