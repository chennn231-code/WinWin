\set ON_ERROR_STOP on
SELECT :'mode'='complete' AS complete_first, :'mode'='authority' AS authority_first \gset
SELECT membership_id AS target FROM winwin_membership_revocation_harness.participants WHERE label='race-'||:'mode' \gset
\if :complete_first
SELECT subject AS subject FROM winwin_membership_revocation_harness.subjects WHERE label='d' \gset
SELECT action_id AS action,cycle_id AS cycle FROM winwin_membership_revocation_harness.actions WHERE label='race-'||:'mode' \gset
\else
SELECT subject AS subject FROM winwin_membership_revocation_harness.subjects WHERE label='a' \gset
SELECT grant_id AS issuer_grant FROM winwin_membership_revocation_harness.participants WHERE label='issuer' \gset
\endif
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',:'subject',true);
\if :complete_first
SELECT public.winwin_complete_action('b2000000-0000-4000-8000-000000000004','a5000000-0000-4000-8000-000000000001',:'action',:'cycle',3,gen_random_uuid());
\else
\if :authority_first
SELECT public.winwin_revoke_grant('b2000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',:'issuer_grant',gen_random_uuid());
\else
SELECT public.winwin_revoke_membership('b2000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',:'target',gen_random_uuid());
\endif
\endif
SELECT pg_sleep(3);
COMMIT;
