\set ON_ERROR_STOP on
SELECT :'mode'='duplicate' AS duplicate \gset
\if :duplicate
INSERT INTO winwin_membership_revocation_harness.participants(label,identity_id,membership_id)
    SELECT 'race-duplicate','b2000000-0000-4000-8000-000000000002',membership_id FROM winwin_private.create_membership_with_issuer(
        'b2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',
        'a5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002','2100-01-01Z',NULL,gen_random_uuid());
\else
SELECT winwin_membership_revocation_harness.participant('race-'||:'mode','b2000000-0000-4000-8000-000000000004');
SELECT winwin_membership_revocation_harness.action('race-'||:'mode','race-'||:'mode',2);
\endif
