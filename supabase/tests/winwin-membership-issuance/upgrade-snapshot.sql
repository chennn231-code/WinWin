\set ON_ERROR_STOP on
CREATE SCHEMA winwin_issuance_harness;
REVOKE ALL ON SCHEMA winwin_issuance_harness FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE winwin_issuance_harness.before_upgrade(table_name TEXT PRIMARY KEY,digest TEXT NOT NULL);
DO $$ DECLARE item RECORD; digest TEXT; BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations) <> 18
       OR to_regclass('public.winwin_membership_issuances') IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: upgrade must begin at exact 018 schema';
    END IF;
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.tablename) INTO digest;
        INSERT INTO winwin_issuance_harness.before_upgrade VALUES(item.tablename,digest);
    END LOOP;
END $$;
