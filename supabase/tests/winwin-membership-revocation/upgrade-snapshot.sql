\set ON_ERROR_STOP on
CREATE TABLE winwin_membership_revocation_harness.before_upgrade(table_name TEXT PRIMARY KEY,digest TEXT NOT NULL);
DO $$ DECLARE item RECORD; digest TEXT; BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations)<>19 OR to_regclass('public.winwin_membership_revocations') IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: expected exact 019 starting schema';
    END IF;
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.tablename) INTO digest;
        INSERT INTO winwin_membership_revocation_harness.before_upgrade VALUES(item.tablename,digest);
    END LOOP;
END $$;
