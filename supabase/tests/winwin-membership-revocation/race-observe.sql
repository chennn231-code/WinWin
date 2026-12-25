\set ON_ERROR_STOP on
SELECT set_config('winwin.test.mode',:'mode',false);
DO $$ DECLARE mode TEXT:=current_setting('winwin.test.mode'); member UUID; cycle UUID; BEGIN
    SELECT membership_id INTO member FROM winwin_membership_revocation_harness.participants WHERE label='race-'||mode;
    SELECT cycle_id INTO cycle FROM winwin_membership_revocation_harness.actions WHERE label='race-'||mode;
    IF mode='authority' THEN
        IF EXISTS(SELECT 1 FROM public.winwin_membership_revocations WHERE membership_id=member)
           OR NOT EXISTS(SELECT 1 FROM public.winwin_active_memberships WHERE membership_id=member)
           OR EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends WHERE cycle_id=cycle) THEN
            RAISE EXCEPTION 'FAIL: lost issuer authority still revoked target';
        END IF;
    ELSE
        IF (SELECT count(*) FROM public.winwin_membership_revocations WHERE membership_id=member)<>1
           OR (SELECT count(*) FROM public.winwin_membership_revocation_receipts WHERE membership_id=member)<>1
           OR EXISTS(SELECT 1 FROM public.winwin_active_memberships WHERE membership_id=member) THEN
            RAISE EXCEPTION 'FAIL: revocation cardinality/projection mismatch';
        END IF;
        IF mode='revoke' AND (NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends WHERE cycle_id=cycle AND revoked_membership_id=member AND ended_after_version=3)
            OR EXISTS(SELECT 1 FROM public.winwin_action_completions WHERE cycle_id=cycle)) THEN
            RAISE EXCEPTION 'FAIL: revoked member completed';
        END IF;
        IF mode='complete' AND (EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends WHERE cycle_id=cycle)
            OR NOT EXISTS(SELECT 1 FROM public.winwin_action_completions c JOIN public.winwin_membership_revocations r ON r.membership_id=member
                          WHERE c.cycle_id=cycle AND c.completed_at<=r.revoked_at)) THEN
            RAISE EXCEPTION 'FAIL: winning completion changed or server chronology inverted';
        END IF;
    END IF;
END $$;
\echo PASS: observed blocked Membership race resolves according to committed authority and lifecycle state
