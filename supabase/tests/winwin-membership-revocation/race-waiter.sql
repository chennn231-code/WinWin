\set ON_ERROR_STOP on
SELECT :'mode'='revoke' AS revoke_first, :'mode'='complete' AS complete_first \gset
SELECT membership_id AS target FROM winwin_membership_revocation_harness.participants WHERE label='race-'||:'mode' \gset
\if :revoke_first
SELECT subject AS subject FROM winwin_membership_revocation_harness.subjects WHERE label='d' \gset
SELECT action_id AS action,cycle_id AS cycle FROM winwin_membership_revocation_harness.actions WHERE label='race-'||:'mode' \gset
\else
SELECT subject AS subject FROM winwin_membership_revocation_harness.subjects WHERE label='a' \gset
\endif
SELECT set_config('winwin.test.member',:'target',false);
\if :revoke_first
SELECT set_config('winwin.test.action',:'action',false),set_config('winwin.test.cycle',:'cycle',false);
\endif
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',:'subject',true);
\if :complete_first
SELECT public.winwin_revoke_membership('b2000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',:'target',gen_random_uuid());
\else
SELECT set_config('winwin.test.mode',:'mode',true);
DO $$ BEGIN
    BEGIN
        IF current_setting('winwin.test.mode')='revoke' THEN
            PERFORM public.winwin_complete_action('b2000000-0000-4000-8000-000000000004','a5000000-0000-4000-8000-000000000001',
                current_setting('winwin.test.action')::UUID,current_setting('winwin.test.cycle')::UUID,3,gen_random_uuid());
        ELSE
            PERFORM public.winwin_revoke_membership('b2000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',
                current_setting('winwin.test.member')::UUID,gen_random_uuid());
        END IF;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        IF SQLERRM=(CASE WHEN current_setting('winwin.test.mode')='duplicate' THEN 'WINWIN_CONFLICT' ELSE 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' END) THEN RETURN; END IF;
        RAISE;
    END;
    RAISE EXCEPTION 'Expected waiting request denial';
END $$;
\endif
COMMIT;
