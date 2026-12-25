\set ON_ERROR_STOP on
CREATE SCHEMA winwin_foundation_upgrade_harness;
CREATE TABLE winwin_foundation_upgrade_harness.rows(table_name TEXT PRIMARY KEY,digest TEXT NOT NULL);
CREATE TABLE winwin_foundation_upgrade_harness.functions(signature TEXT PRIMARY KEY,definition TEXT,acl TEXT,owner_id OID);
CREATE TABLE winwin_foundation_upgrade_harness.relations(name TEXT PRIMARY KEY,acl TEXT,rls BOOLEAN,forced BOOLEAN);
DO $$ DECLARE item RECORD; digest TEXT; BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations)<>20
       OR to_regprocedure('winwin_private.basic_collaborator_profile_v1()') IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: expected exact 020 schema'; END IF;
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.tablename) INTO digest;
        INSERT INTO winwin_foundation_upgrade_harness.rows VALUES(item.tablename,digest);
    END LOOP;
    INSERT INTO winwin_foundation_upgrade_harness.functions
        SELECT p.oid::regprocedure::text,pg_get_functiondef(p.oid),p.proacl::text,p.proowner
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='winwin_private' OR (n.nspname='public' AND p.proname LIKE 'winwin\_%' ESCAPE '\');
    INSERT INTO winwin_foundation_upgrade_harness.relations
        SELECT c.relname,c.relacl::text,c.relrowsecurity,c.relforcerowsecurity
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relname LIKE 'winwin\_%' ESCAPE '\';
END $$;
