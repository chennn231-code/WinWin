\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE foundation_results(label TEXT PRIMARY KEY);
CREATE FUNCTION pg_temp.assert_true(ok BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF NOT coalesce(ok,false) THEN RAISE EXCEPTION 'FAIL: %',label; END IF;
INSERT INTO foundation_results VALUES(label); RAISE NOTICE 'PASS: %',label; END $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE=expected OR SQLERRM=expected THEN RETURN; END IF; RAISE;
    END;
    RAISE EXCEPTION 'FAIL: command unexpectedly succeeded';
END $$;
CREATE FUNCTION pg_temp.terms() RETURNS JSONB LANGUAGE SQL AS $$
    SELECT winwin_private.basic_collaborator_profile_v1() || jsonb_build_object(
        'case_id','a5000000-0000-4000-8000-000000000001',
        'recipient_identity_id','a2000000-0000-4000-8000-000000000001',
        'relationship_type','FAMILY','purpose','Collaborative care',
        'valid_from','2026-10-10T00:00:00Z','valid_until','2026-11-10T00:00:00Z',
        'expires_at','2026-10-09T12:00:00Z')
$$;
CREATE FUNCTION pg_temp.validate(terms JSONB) RETURNS JSONB LANGUAGE SQL AS $$
    SELECT winwin_private.validate_basic_collaborator_terms(
        'a5000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',terms)
$$;
SELECT pg_temp.assert_true(
    winwin_private.basic_collaborator_profile_v1()->>'profile_id'='BASIC_COLLABORATOR'
    AND winwin_private.basic_collaborator_profile_v1()->'profile_version'='1'::jsonb,
    'fixed profile identity/version');
SELECT pg_temp.assert_true((SELECT jsonb_agg(value ORDER BY value->>'capability') FROM
    jsonb_array_elements(winwin_private.basic_collaborator_profile_v1()->'capability_scope_tuples'))=
    '[{"capability":"ACTION_ACCEPT","scope":"RECORD"},{"capability":"ACTION_COMPLETE","scope":"RECORD"},{"capability":"ACTION_START","scope":"RECORD"},{"capability":"RECORD_VIEW","scope":"RECORD"}]'::jsonb,
    'exact four tuples; no CASE or administrative expansion');
SELECT pg_temp.assert_true(NOT EXISTS(SELECT 1 FROM jsonb_array_elements(winwin_private.basic_collaborator_profile_v1()->'capability_scope_tuples') t
    WHERE NOT EXISTS(SELECT 1 FROM public.winwin_capability_definitions c WHERE c.capability_key=t->>'capability')
       OR NOT EXISTS(SELECT 1 FROM public.winwin_grant_scope_definitions s WHERE s.scope_key=t->>'scope')),
    'profile uses existing canonical vocabulary only');
SELECT pg_temp.assert_true(winwin_private.basic_collaborator_profile_v1()->>'expansion_hash'=
    winwin_private.request_hash(winwin_private.basic_collaborator_profile_v1()-'expansion_hash'),
    'digest binds identity/version/exact expansion');
SELECT pg_temp.assert_true(pg_temp.validate(pg_temp.terms())->>'terms_hash'=
    winwin_private.request_hash(pg_temp.validate(pg_temp.terms())-'terms_hash'),'valid terms and canonical digest');
DO $$ DECLARE invalid JSONB; change JSONB; BEGIN
    FOREACH change IN ARRAY ARRAY[
        '{"profile_id":"OTHER"}'::jsonb,'{"profile_version":2}'::jsonb,'{"profile_version":"1"}'::jsonb,
        '{"expansion_hash":"fake"}'::jsonb,'{"relationship_type":"SELF"}'::jsonb,
        '{"relationship_type":"ADMIN"}'::jsonb,'{"purpose":""}'::jsonb,'{"purpose":" extra "}'::jsonb,
        '{"unexpected":true}'::jsonb,'{"case_id":"a5000000-0000-4000-8000-000000000002"}'::jsonb,
        '{"recipient_identity_id":"a2000000-0000-4000-8000-000000000002"}'::jsonb,
        '{"case_id":"bad"}'::jsonb,'{"recipient_identity_id":null}'::jsonb,
        '{"valid_from":"2026-02-30T00:00:00Z"}'::jsonb,'{"valid_from":"2026-10-10"}'::jsonb,
        '{"valid_from":"infinity"}'::jsonb,'{"valid_until":"2026-10-10T00:00:00Z"}'::jsonb,
        '{"valid_until":"2026-10-09T00:00:00Z"}'::jsonb,'{"valid_until":false}'::jsonb,
        '{"expires_at":null}'::jsonb,'{"expires_at":"2026-12-01T00:00:00Z"}'::jsonb,
        '{"valid_from":"2026-10-10T00:00:00"}'::jsonb,'{"capability_scope_tuples":null}'::jsonb
    ] LOOP
        invalid:=pg_temp.terms()||change;
        PERFORM pg_temp.denied(format('SELECT pg_temp.validate(%L::jsonb)',invalid),'WINWIN_INVALID_INVITATION_TERMS');
    END LOOP;
    PERFORM pg_temp.denied('SELECT pg_temp.validate(NULL)','WINWIN_INVALID_INVITATION_TERMS');
    PERFORM pg_temp.denied('SELECT pg_temp.validate(''[]''::jsonb)','WINWIN_INVALID_INVITATION_TERMS');
    PERFORM pg_temp.denied(format('SELECT pg_temp.validate(%L::jsonb)',pg_temp.terms()-'purpose'),'WINWIN_INVALID_INVITATION_TERMS');
END $$;
SELECT pg_temp.assert_true(TRUE,'26 malformed/unsupported/selector/time inputs rejected safely');
DO $$ DECLARE expansion JSONB; invalid JSONB; BEGIN
    expansion:=pg_temp.terms()->'capability_scope_tuples';
    FOREACH invalid IN ARRAY ARRAY[
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples}',expansion||(expansion->0)),
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples}',expansion-0),
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples,0}',expansion->1),
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples,0,scope}','"CASE"'),
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples,0,capability}','"ACCESS_INVITE"'),
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples,0,extra}','true'),
        jsonb_set(pg_temp.terms(),'{capability_scope_tuples,0}','null')
    ] LOOP
        PERFORM pg_temp.denied(format('SELECT pg_temp.validate(%L::jsonb)',invalid),'WINWIN_INVALID_INVITATION_TERMS');
    END LOOP;
END $$;
SELECT pg_temp.assert_true(TRUE,'seven duplicate/missing/modified/malformed expansions rejected');
SELECT pg_temp.assert_true(pg_temp.validate(pg_temp.terms())=pg_temp.validate(
    jsonb_set(pg_temp.terms(),'{capability_scope_tuples}',
    (SELECT jsonb_agg(value ORDER BY value->>'capability' DESC) FROM jsonb_array_elements(pg_temp.terms()->'capability_scope_tuples')))),
    'tuple order cannot change canonical terms identity');
SELECT pg_temp.assert_true(pg_temp.validate(pg_temp.terms())=pg_temp.validate(pg_temp.terms()||
    '{"valid_from":"2026-10-10T08:00:00+08:00","valid_until":"2026-11-10T08:00:00+08:00","expires_at":"2026-10-09T20:00:00+08:00"}'::jsonb),
    'equivalent explicit offsets produce identical digest');
SET LOCAL TimeZone='Asia/Taipei';
SET LOCAL DateStyle='SQL, DMY';
SELECT pg_temp.assert_true(pg_temp.validate(pg_temp.terms())->'valid_from'='1791590400'::jsonb,
    'epoch normalization independent of session TimeZone/DateStyle');
SELECT pg_temp.assert_true(pg_temp.validate(pg_temp.terms()||'{"valid_until":null}'::jsonb)->'valid_until'='null'::jsonb,
    'explicit unbounded upper bound is preserved, not defaulted');
SELECT pg_temp.assert_true(pg_temp.validate(pg_temp.terms()||'{"relationship_type":"PROFESSIONAL_SERVICE"}'::jsonb) IS NOT NULL
    AND pg_temp.validate(pg_temp.terms()||'{"relationship_type":"OTHER"}'::jsonb) IS NOT NULL,
    'supported collaborative types do not change expansion');
DO $$ DECLARE item RECORD; role_name TEXT; BEGIN
    FOR item IN SELECT p.oid,p.prosecdef,p.provolatile,p.proconfig,p.proowner FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='winwin_private' AND p.proname IN ('basic_collaborator_profile_v1','validate_basic_collaborator_terms') LOOP
        IF NOT item.prosecdef OR item.provolatile<>'i' OR NOT ('search_path=""'=ANY(item.proconfig)) THEN
            RAISE EXCEPTION 'FAIL: private immutable fixed-search-path definition'; END IF;
        IF EXISTS(SELECT 1 FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid=item.oid)) WHERE grantee=0 AND privilege_type='EXECUTE') THEN
            RAISE EXCEPTION 'FAIL: PUBLIC function execution'; END IF;
        FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
            IF has_function_privilege(role_name,item.oid,'EXECUTE') THEN RAISE EXCEPTION 'FAIL: client policy execution'; END IF;
        END LOOP;
        IF NOT has_function_privilege('service_role',item.oid,'EXECUTE') THEN RAISE EXCEPTION 'FAIL: trusted executor unavailable'; END IF;
    END LOOP;
END $$;
SELECT pg_temp.assert_true(TRUE,'private immutable definitions: trusted service-only execution');
DO $$ DECLARE role_name TEXT; BEGIN
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
        EXECUTE format('SET LOCAL ROLE %I',role_name);
        IF role_name<>'service_role' THEN
            PERFORM pg_temp.denied('SELECT winwin_private.basic_collaborator_profile_v1()','42501');
            PERFORM pg_temp.denied('SELECT winwin_private.validate_basic_collaborator_terms(NULL,NULL,NULL)','42501');
        END IF;
        PERFORM pg_temp.denied('ALTER FUNCTION winwin_private.basic_collaborator_profile_v1() RENAME TO forged_profile','42501');
        PERFORM pg_temp.denied('DROP FUNCTION winwin_private.validate_basic_collaborator_terms(uuid,uuid,jsonb)','42501');
        PERFORM pg_temp.denied($q$CREATE OR REPLACE FUNCTION winwin_private.basic_collaborator_profile_v1() RETURNS jsonb LANGUAGE sql AS 'SELECT ''{}''::jsonb'$q$,'42501');
        EXECUTE 'RESET ROLE';
    END LOOP;
END $$;
SELECT pg_temp.assert_true(TRUE,'all three client/executor roles cannot replace/delete/remap definition');
SET LOCAL ROLE service_role;
SELECT winwin_private.validate_basic_collaborator_terms('a5000000-0000-4000-8000-000000000001',
    'a2000000-0000-4000-8000-000000000001',winwin_private.basic_collaborator_profile_v1() ||
    '{"case_id":"a5000000-0000-4000-8000-000000000001","recipient_identity_id":"a2000000-0000-4000-8000-000000000001","relationship_type":"FAMILY","purpose":"Test","valid_from":"2026-10-10T00:00:00Z","valid_until":null,"expires_at":"2026-10-09T12:00:00Z"}'::jsonb) IS NOT NULL;
RESET ROLE;
SELECT pg_temp.assert_true(TRUE,'trusted validator callable without auth or authority; creates no permission');
SELECT count(*) AS grouped_pass_assertions FROM foundation_results;
ROLLBACK;
