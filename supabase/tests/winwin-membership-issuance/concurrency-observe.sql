\set ON_ERROR_STOP on
DO $$ BEGIN
    IF (SELECT count(*) FROM public.winwin_membership_issuances) <> 1
       OR (SELECT count(*) FROM public.winwin_case_memberships) <> 4
       OR (SELECT count(*) FROM public.winwin_membership_lifecycle_events) <> 4
       OR EXISTS(SELECT 1 FROM public.winwin_active_memberships a
                 JOIN public.winwin_membership_issuances i USING(membership_id)) THEN
        RAISE EXCEPTION 'FAIL: concurrent same-key issuance cardinality';
    END IF;
END $$;
-- Keep subsequent historical Action tests on their unchanged fixture.
-- The new pending member is isolated and cannot become an Action candidate.
SELECT 'PASS: two service-role sessions return one immutable pending membership and issuance';
