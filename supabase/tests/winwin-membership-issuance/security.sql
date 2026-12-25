\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
    IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %',label; END IF;
    RAISE NOTICE 'PASS: %',label;
END $$;
CREATE FUNCTION pg_temp.denied(command TEXT, expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
    BEGIN EXECUTE command;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = expected OR SQLERRM = expected THEN RETURN; END IF;
        RAISE;
    END;
    RAISE EXCEPTION 'Expected denial: %',expected;
END $$;
CREATE FUNCTION pg_temp.issue(key UUID DEFAULT 'a9000000-0000-4000-8000-000000000001')
RETURNS TABLE(membership_id UUID,issued_at TIMESTAMPTZ) LANGUAGE SQL AS $$
    SELECT * FROM winwin_private.create_membership_with_issuer(
        'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',
        'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002',
        '2000-01-01Z','2100-01-01Z',key)
$$;
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_membership_issuances),'no legacy issuer backfill');
SELECT pg_temp.assert((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
    WHERE oid='public.winwin_membership_issuances'::regclass),'issuance forces RLS');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM (VALUES('anon'),('authenticated'),('service_role')) roles(name)
    WHERE has_table_privilege(roles.name,'public.winwin_membership_issuances','SELECT,INSERT,UPDATE,DELETE')),'all client/maintenance direct table access denied');
SELECT pg_temp.assert(NOT has_function_privilege('anon',
    'winwin_private.create_membership_with_issuer(uuid,uuid,uuid,uuid,timestamptz,timestamptz,uuid)','EXECUTE')
    AND NOT has_function_privilege('authenticated',
    'winwin_private.create_membership_with_issuer(uuid,uuid,uuid,uuid,timestamptz,timestamptz,uuid)','EXECUTE')
    AND has_function_privilege('service_role',
    'winwin_private.create_membership_with_issuer(uuid,uuid,uuid,uuid,timestamptz,timestamptz,uuid)','EXECUTE'),'helper is trusted service-only, not public enrollment');
SELECT pg_temp.assert((SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_proc
    WHERE oid='winwin_private.create_membership_with_issuer(uuid,uuid,uuid,uuid,timestamptz,timestamptz,uuid)'::regprocedure),'helper uses fixed empty search path');
SELECT pg_temp.denied('SELECT pg_temp.issue()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'Case creator without ACCESS_INVITE cannot issue');
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
    VALUES('b8000000-0000-4000-8000-000000000001','ACCESS_INVITE');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002',
    'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002',
    '2000-01-01Z',NULL,gen_random_uuid())$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000002',
    '2000-01-01Z',NULL,gen_random_uuid())$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000002','b6000000-0000-4000-8000-000000000002',
    'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',
    '2000-01-01Z',NULL,gen_random_uuid())$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'cross Case, mismatched issuer Membership and read-only issuer deny');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002',
    '2100-01-01Z','2000-01-01Z',gen_random_uuid())$q$,'WINWIN_INVALID_INPUT');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    NULL,'b6000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002',
    '2000-01-01Z',NULL,gen_random_uuid())$q$,'WINWIN_INVALID_INPUT');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000001','ffffffff-ffff-4fff-8fff-ffffffffffff',
    '2000-01-01Z',NULL,gen_random_uuid())$q$,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_membership_issuances),'invalid requests leave no provenance');

SAVEPOINT issuance_failure;
CREATE FUNCTION pg_temp.reject_issuance() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN
    RAISE EXCEPTION 'WINWIN_TEST_ISSUANCE_FAILURE';
END $$;
CREATE TRIGGER test_issuance_failure BEFORE INSERT ON public.winwin_membership_issuances
    FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_issuance();
SELECT pg_temp.denied('SELECT pg_temp.issue()','WINWIN_TEST_ISSUANCE_FAILURE');
SELECT pg_temp.assert((SELECT count(*)=3 FROM public.winwin_case_memberships)
    AND (SELECT count(*)=3 FROM public.winwin_membership_lifecycle_events)
    AND NOT EXISTS(SELECT 1 FROM public.winwin_membership_issuances),'failure rolls back membership, event and receipt/proof');
ROLLBACK TO issuance_failure;

SET LOCAL ROLE service_role;
SELECT * FROM winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000002',
    '2000-01-01Z','2100-01-01Z','a9000000-0000-4000-8000-000000000001');
RESET ROLE;
CREATE TEMP TABLE issued_result AS SELECT * FROM pg_temp.issue();
SET LOCAL TIME ZONE 'Asia/Taipei';
SELECT pg_temp.assert((SELECT row(membership_id,issued_at)=(SELECT membership_id,issued_at FROM issued_result)
    FROM pg_temp.issue()),'same-key replay preserves exact member and server time across TimeZone');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_membership_issuances)
    AND (SELECT count(*)=4 FROM public.winwin_case_memberships)
    AND (SELECT count(*)=4 FROM public.winwin_membership_lifecycle_events),'same-key retries create one member/event/proof/receipt');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_active_memberships a JOIN issued_result i USING(membership_id))
    AND NOT EXISTS(SELECT 1 FROM public.winwin_grants g JOIN issued_result i USING(membership_id))
    AND NOT EXISTS(SELECT 1 FROM public.winwin_case_relationships r JOIN issued_result i USING(membership_id)),'issuance does not activate or grant access/Relationship');
SELECT pg_temp.assert((SELECT count(*)=1 FROM public.winwin_membership_issuances i
    JOIN public.winwin_case_memberships m USING(membership_id,identity_id,case_id)
    JOIN public.winwin_membership_lifecycle_events e ON e.membership_lifecycle_event_id=i.initial_event_id
    WHERE i.issued_at=m.created_at AND i.issued_at=e.occurred_at AND e.event_type='WAITING_START'
      AND e.actor_identity_id=i.issued_by_identity_id AND e.actor_membership_id=i.issued_by_membership_id
      AND e.correlation_id=i.correlation_id AND m.source_type='DIRECT_GRANT' AND m.source_reference_id IS NULL
      AND i.authority_grant_id='b8000000-0000-4000-8000-000000000001'),'typed creation, initial event, issuer and authority attribution agree');
SELECT pg_temp.denied($q$SELECT winwin_private.create_membership_with_issuer(
    'b2000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001',
    'b5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',
    '2000-01-01Z','2100-01-01Z','a9000000-0000-4000-8000-000000000001')$q$,'WINWIN_CONFLICT');
SELECT pg_temp.denied('UPDATE public.winwin_membership_issuances SET issued_by_identity_id=identity_id','P0001');
SELECT pg_temp.denied('DELETE FROM public.winwin_membership_issuances','P0001');
SELECT pg_temp.assert(TRUE,'changed payload conflicts and provenance is append-only');

SAVEPOINT invalid_edges;
ALTER TABLE public.winwin_membership_issuances DISABLE TRIGGER trg_winwin_membership_issuances_immutable;
SELECT pg_temp.denied($q$UPDATE public.winwin_membership_issuances SET issued_by_membership_id=
    'b6000000-0000-4000-8000-000000000002'$q$,'23503');
SELECT pg_temp.denied($q$UPDATE public.winwin_membership_issuances SET initial_event_id=
    (SELECT membership_lifecycle_event_id FROM public.winwin_membership_lifecycle_events
     WHERE membership_id='b6000000-0000-4000-8000-000000000001' LIMIT 1)$q$,'23503');
SELECT pg_temp.denied($q$UPDATE public.winwin_membership_issuances SET membership_id=
    'b6000000-0000-4000-8000-000000000002'$q$,'23503');
SELECT pg_temp.denied($q$UPDATE public.winwin_membership_issuances SET issued_at=issued_at+interval '1 second'$q$,'23503');
SELECT pg_temp.assert(TRUE,'typed FKs reject mismatched issuer/event, legacy membership and forged creation time');
ROLLBACK TO invalid_edges;

SAVEPOINT issuer_membership_lost;
SELECT winwin_private.record_membership_lifecycle_event('b6000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied('SELECT pg_temp.issue()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO issuer_membership_lost;
SAVEPOINT issuer_relationship_lost;
SELECT winwin_private.record_relationship_lifecycle_event('b7000000-0000-4000-8000-000000000001','ENDED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied('SELECT pg_temp.issue()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO issuer_relationship_lost;
SAVEPOINT issuer_grant_lost;
SELECT winwin_private.record_grant_lifecycle_event('b8000000-0000-4000-8000-000000000001','REVOKED',gen_random_uuid(),gen_random_uuid());
SELECT pg_temp.denied('SELECT pg_temp.issue()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
-- Separate capability and scope across two Grants must not compose authority.
INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
SELECT id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from
FROM public.winwin_grants CROSS JOIN (VALUES('a8000000-0000-4000-8000-000000000001'::UUID),
    ('a8000000-0000-4000-8000-000000000002'::UUID)) ids(id)
WHERE grant_id='b8000000-0000-4000-8000-000000000001';
INSERT INTO public.winwin_grant_capabilities VALUES('a8000000-0000-4000-8000-000000000001','ACCESS_INVITE');
INSERT INTO public.winwin_grant_scopes VALUES('a8000000-0000-4000-8000-000000000001','RECORD'),
    ('a8000000-0000-4000-8000-000000000002','CASE');
SELECT winwin_private.record_grant_lifecycle_event(id,'ACTIVATED',gen_random_uuid(),gen_random_uuid())
FROM (VALUES('a8000000-0000-4000-8000-000000000001'::UUID),('a8000000-0000-4000-8000-000000000002'::UUID)) ids(id);
SELECT pg_temp.denied('SELECT pg_temp.issue()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert(TRUE,'current issuer path re-proven before replay; capability/scope cannot be stitched');
ROLLBACK TO issuer_grant_lost;
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.winwin_membership_issuances
    WHERE membership_id IN ('b6000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000002',
    'b6000000-0000-4000-8000-000000000003')),'legacy memberships retain unknown issuer');
ROLLBACK;
