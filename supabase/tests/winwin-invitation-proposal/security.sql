\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE proposal_results(label TEXT PRIMARY KEY);
CREATE FUNCTION pg_temp.assert_true(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF NOT coalesce(ok,false) THEN RAISE EXCEPTION 'FAIL: %',label; END IF;
INSERT INTO proposal_results VALUES(label); RAISE NOTICE 'PASS: %',label; END $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE=expected OR SQLERRM=expected THEN RETURN; END IF; RAISE;
    END; RAISE EXCEPTION 'FAIL: command unexpectedly succeeded';
END $$;
CREATE FUNCTION pg_temp.login(label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claim.sub',(SELECT subject::TEXT FROM winwin_proposal_harness.subjects s WHERE s.label=login.label),true); END
$$;
CREATE FUNCTION pg_temp.propose(terms JSONB DEFAULT winwin_proposal_harness.terms(),key UUID DEFAULT 'c0000000-0000-4000-8000-000000000001',
    identity_id UUID DEFAULT 'b2000000-0000-4000-8000-000000000001',case_id UUID DEFAULT 'c5000000-0000-4000-8000-000000000001',
    recipient UUID DEFAULT 'b2000000-0000-4000-8000-000000000003') RETURNS UUID LANGUAGE SQL AS $$
    SELECT invitation_id FROM public.winwin_propose_invitation(identity_id,case_id,recipient,terms,key)
$$;
SELECT pg_temp.login('a');
CREATE TEMP TABLE proposal_first AS SELECT pg_temp.propose() AS invitation_id;
SELECT pg_temp.assert_true((SELECT pg_temp.propose()=invitation_id FROM proposal_first),'authorized same-Case proposer and stable replay');
SELECT pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb)',winwin_proposal_harness.terms()||'{"purpose":"Changed purpose"}'::jsonb),'WINWIN_CONFLICT');
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public.winwin_invitation_proposals),'changed payload rejects without second proposal');
SELECT pg_temp.login('b');
SELECT pg_temp.denied('SELECT pg_temp.propose()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied('SELECT pg_temp.propose(identity_id=>''b2000000-0000-4000-8000-000000000002'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.login('c');
SELECT pg_temp.denied('SELECT pg_temp.propose(identity_id=>''b2000000-0000-4000-8000-000000000003'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert_true(TRUE,'spoofed Identity/missing ACCESS_INVITE/cross-Case and unauthorized replay deny');
SAVEPOINT separate_grants;
DO $$ DECLARE path RECORD; grant_id UUID:=gen_random_uuid(); BEGIN
    SELECT * INTO path FROM winwin_proposal_harness.paths WHERE label='viewer';
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
        VALUES(grant_id,'b2000000-0000-4000-8000-000000000002',path.membership_id,path.relationship_id,
            'c5000000-0000-4000-8000-000000000001','Split authority test','DIRECT_GRANT','2000-01-01Z');
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES(grant_id,'ACCESS_INVITE');
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(grant_id,'RECORD');
    PERFORM winwin_private.record_grant_lifecycle_event(grant_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
END $$;
SELECT pg_temp.login('b');
SELECT pg_temp.denied('SELECT pg_temp.propose(identity_id=>''b2000000-0000-4000-8000-000000000002'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT separate_grants;
SELECT pg_temp.assert_true(TRUE,'ACCESS_INVITE RECORD cannot stitch CASE scope from another Grant');
SELECT pg_temp.login('a');
SELECT pg_temp.assert_true((SELECT pg_temp.propose(jsonb_set(winwin_proposal_harness.terms(),'{capability_scope_tuples}',
    (SELECT jsonb_agg(value ORDER BY value->>'capability' DESC) FROM jsonb_array_elements(winwin_proposal_harness.terms()->'capability_scope_tuples'))))=invitation_id FROM proposal_first),
    'canonical tuple-order replay returns original proposal');
SELECT pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb,case_id=>''c5000000-0000-4000-8000-000000000002'')',
    winwin_proposal_harness.terms('c5000000-0000-4000-8000-000000000002')||jsonb_build_object('valid_from','2000-01-01T00:00:00Z',
        'valid_until',to_char((clock_timestamp()+interval '30 minutes') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'expires_at',to_char((clock_timestamp()+interval '5 minutes') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))),
    'WINWIN_CONFLICT');
SELECT pg_temp.assert_true(TRUE,'same proposer key collision scope spans authorized Cases');
SELECT pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb,key=>gen_random_uuid())',
    winwin_proposal_harness.terms()||'{"valid_from":"1900-01-01T00:00:00Z"}'::jsonb),'WINWIN_INVALID_INVITATION_TERMS');
SELECT pg_temp.assert_true(TRUE,'fresh requested lower bound cannot predate formation context');
SELECT pg_temp.denied('SELECT pg_temp.propose(case_id=>''00000000-0000-4000-8000-000000000001'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
DO $$ DECLARE patch JSONB; BEGIN
    FOREACH patch IN ARRAY ARRAY[
        '{"profile_id":"ARBITRARY"}'::jsonb,'{"profile_version":2}'::jsonb,'{"expansion_hash":"fake"}'::jsonb,
        '{"purpose":""}'::jsonb,'{"purpose":" ambiguous "}'::jsonb,'{"relationship_type":"SELF"}'::jsonb,
        '{"relationship_type":"ADMIN"}'::jsonb,'{"valid_from":"bad"}'::jsonb,'{"valid_until":"2001-01-01T00:00:00Z"}'::jsonb,
        '{"expires_at":null}'::jsonb,'{"expires_at":"2001-01-01T00:00:00Z"}'::jsonb,
        '{"recipient_identity_id":"b2000000-0000-4000-8000-000000000002"}'::jsonb,
        '{"case_id":"c5000000-0000-4000-8000-000000000002"}'::jsonb,
        '{"email":"unverified@example.invalid"}'::jsonb,'{"accepted":true}'::jsonb
    ] LOOP
        PERFORM pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb,key=>gen_random_uuid())',winwin_proposal_harness.terms()||patch),'WINWIN_INVALID_INVITATION_TERMS');
    END LOOP;
    PERFORM pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb,key=>gen_random_uuid())',winwin_proposal_harness.terms()-'expires_at'),'WINWIN_INVALID_INVITATION_TERMS');
    PERFORM pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb,key=>gen_random_uuid())',jsonb_set(winwin_proposal_harness.terms(),'{capability_scope_tuples,0,scope}','"CASE"')),'WINWIN_INVALID_INVITATION_TERMS');
END $$;
SELECT pg_temp.assert_true(TRUE,'17 unsupported/modified/malformed/expired terms rejected through 021A');
SELECT pg_temp.denied(format('SELECT pg_temp.propose(%L::jsonb,case_id=>''c5000000-0000-4000-8000-000000000002'',key=>gen_random_uuid())',
    winwin_proposal_harness.terms('c5000000-0000-4000-8000-000000000002')),'WINWIN_INVALID_INVITATION_TERMS');
SELECT pg_temp.assert_true(TRUE,'unbounded requested participation cannot exceed bounded formation context');
INSERT INTO public.winwin_identities(identity_id) VALUES('c2000000-0000-4000-8000-000000000009');
SELECT pg_temp.denied('SELECT pg_temp.propose(recipient=>''c2000000-0000-4000-8000-000000000009'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied('SELECT pg_temp.propose(recipient=>''00000000-0000-4000-8000-000000000001'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.denied('SELECT pg_temp.propose(recipient=>''unverified@example.invalid'')','22P02');
SELECT pg_temp.assert_true(TRUE,'recipient must be existing exact UUID with live canonical account binding');
SELECT pg_temp.denied('UPDATE public.winwin_invitation_proposals SET terms=''{}''::jsonb','P0001');
SELECT pg_temp.denied('DELETE FROM public.winwin_invitation_proposals','P0001');
SELECT pg_temp.assert_true(TRUE,'owner UPDATE/DELETE rejected by immutable trigger');
SELECT pg_temp.login('c');
SELECT pg_temp.assert_true((SELECT public.winwin_get_invitation_proposal('b2000000-0000-4000-8000-000000000003',invitation_id)->'terms'=
    winwin_private.validate_basic_collaborator_terms('c5000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000003',winwin_proposal_harness.terms()) FROM proposal_first),
    'exact recipient reads original canonical immutable terms without Membership');
SELECT pg_temp.login('b');
SELECT pg_temp.denied(format('SELECT public.winwin_get_invitation_proposal(''b2000000-0000-4000-8000-000000000002'',%L)',(SELECT invitation_id FROM proposal_first)),
    'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.login('a');
SELECT pg_temp.denied(format('SELECT public.winwin_get_invitation_proposal(''b2000000-0000-4000-8000-000000000001'',%L)',(SELECT invitation_id FROM proposal_first)),
    'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.assert_true(TRUE,'other participant and proposer cannot use recipient read surface');
DO $$ DECLARE role_name TEXT; BEGIN
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
        EXECUTE format('SET LOCAL ROLE %I',role_name);
        PERFORM pg_temp.denied('SELECT * FROM public.winwin_invitation_proposals','42501');
        PERFORM pg_temp.denied('INSERT INTO public.winwin_invitation_proposals DEFAULT VALUES','42501');
        PERFORM pg_temp.denied('UPDATE public.winwin_invitation_proposals SET terms=''{}''::jsonb','42501');
        IF role_name<>'authenticated' THEN
            PERFORM pg_temp.denied('SELECT public.winwin_propose_invitation(NULL,NULL,NULL,NULL,NULL)','42501');
            PERFORM pg_temp.denied('SELECT public.winwin_get_invitation_proposal(NULL,NULL)','42501');
        END IF;
        EXECUTE 'RESET ROLE';
    END LOOP;
END $$;
SELECT pg_temp.assert_true((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='public.winwin_invitation_proposals'::regclass)
    AND NOT EXISTS(SELECT 1 FROM pg_policy WHERE polrelid='public.winwin_invitation_proposals'::regclass),
    'forced policy-free RLS/direct table denial and no service-role RPC bypass');
SELECT pg_temp.assert_true((SELECT count(*)=2 AND bool_and(prosecdef AND proconfig @> ARRAY['search_path=""']) FROM pg_proc
    WHERE oid IN ('public.winwin_propose_invitation(uuid,uuid,uuid,jsonb,uuid)'::regprocedure,
        'public.winwin_get_invitation_proposal(uuid,uuid)'::regprocedure)),
    'both RPCs use SECURITY DEFINER with fixed empty search path');
SELECT pg_temp.login('a');
SAVEPOINT relationship_valid;
SELECT winwin_private.record_relationship_lifecycle_event(relationship_id,'ENDED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='issuer';
SELECT pg_temp.denied('SELECT pg_temp.propose()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT relationship_valid;
SELECT pg_temp.assert_true(TRUE,'ended Relationship rejects fresh command and replay');
SAVEPOINT membership_valid;
SELECT winwin_private.record_membership_lifecycle_event(membership_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='issuer';
SELECT pg_temp.denied('SELECT pg_temp.propose()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT membership_valid;
SELECT pg_temp.assert_true(TRUE,'revoked Membership denies previously authorized replay');
SAVEPOINT grant_valid;
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='issuer';
SELECT pg_temp.denied('SELECT pg_temp.propose()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT grant_valid;
SELECT pg_temp.assert_true(TRUE,'revoked Grant denies previously authorized replay');
SAVEPOINT replacement_grant;
CREATE TEMP TABLE proposal_old_floor AS SELECT pg_temp.propose(winwin_proposal_harness.terms()||'{"valid_from":"2000-01-01T00:00:00Z"}'::jsonb,
    key=>'c0000000-0000-4000-8000-000000000002') AS invitation_id;
SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM winwin_proposal_harness.paths WHERE label='issuer';
DO $$ DECLARE path RECORD; grant_id UUID:=gen_random_uuid(); BEGIN
    SELECT * INTO path FROM winwin_proposal_harness.paths WHERE label='issuer';
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,purpose,source_type,valid_from)
        VALUES(grant_id,'b2000000-0000-4000-8000-000000000001',path.membership_id,path.relationship_id,
            'c5000000-0000-4000-8000-000000000001','Replacement authority test','DIRECT_GRANT',clock_timestamp()-interval '1 second');
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) VALUES(grant_id,'ACCESS_INVITE');
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(grant_id,'CASE');
    PERFORM winwin_private.record_grant_lifecycle_event(grant_id,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
END $$;
SELECT pg_temp.assert_true((SELECT pg_temp.propose(winwin_proposal_harness.terms()||'{"valid_from":"2000-01-01T00:00:00Z"}'::jsonb,
    key=>'c0000000-0000-4000-8000-000000000002')=invitation_id FROM proposal_old_floor),
    'replacement current Grant permits unchanged historical receipt, not term renewal');
ROLLBACK TO SAVEPOINT replacement_grant;
SELECT pg_temp.assert_true(TRUE,'replacement-Grant replay preserves historical terms/proof rather than reinterpreting lower bound');
SAVEPOINT account_valid;
UPDATE public.winwin_account_actor_links SET ended_at=clock_timestamp(),end_reason='TEST' WHERE provider_key='SUPABASE'
    AND provider_subject_id=(SELECT subject::TEXT FROM winwin_proposal_harness.subjects WHERE label='a');
SELECT pg_temp.denied('SELECT pg_temp.propose()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT account_valid;
SELECT pg_temp.assert_true(TRUE,'ended Account/Actor path denies proposal and replay');
SAVEPOINT recipient_valid;
UPDATE public.winwin_identity_actor_bindings SET ended_at=clock_timestamp(),end_reason='TEST' WHERE identity_id='b2000000-0000-4000-8000-000000000003' AND ended_at IS NULL;
SELECT pg_temp.denied('SELECT pg_temp.propose()','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
SELECT pg_temp.login('c');
SELECT pg_temp.denied(format('SELECT public.winwin_get_invitation_proposal(''b2000000-0000-4000-8000-000000000003'',%L)',(SELECT invitation_id FROM proposal_first)),
    'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT recipient_valid;
SELECT pg_temp.assert_true(TRUE,'invalid recipient ownership denies disclosure and replay');
-- Create a genuinely effective short path, then let database time expire it.
SAVEPOINT before_expiry;
INSERT INTO public.winwin_cases(case_id) VALUES('c5000000-0000-4000-8000-000000000004');
SELECT winwin_proposal_harness.path('short','b2000000-0000-4000-8000-000000000001','c5000000-0000-4000-8000-000000000004',TRUE,clock_timestamp()+interval '1 second');
SELECT pg_sleep(1.1);
SELECT pg_temp.login('a');
SELECT pg_temp.denied('SELECT pg_temp.propose(case_id=>''c5000000-0000-4000-8000-000000000004'')','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
ROLLBACK TO SAVEPOINT before_expiry;
SELECT pg_temp.assert_true(TRUE,'database-time expired complete authority denied');
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public.winwin_invitation_proposals)
    AND NOT EXISTS(SELECT 1 FROM public.winwin_case_memberships WHERE case_id='c5000000-0000-4000-8000-000000000001' AND identity_id='b2000000-0000-4000-8000-000000000003'),
    'future-start proposal creates no recipient Membership or effective authority');
SELECT count(*) AS grouped_pass_assertions FROM proposal_results;
ROLLBACK;
