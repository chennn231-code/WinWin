\set ON_ERROR_STOP on
DO $$ DECLARE item RECORD; digest TEXT; BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations) <> 19
       OR NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261008190000')
       OR EXISTS(SELECT 1 FROM public.winwin_membership_issuances) THEN
        RAISE EXCEPTION 'FAIL: upgrade schema history or empty provenance';
    END IF;
    FOR item IN SELECT * FROM winwin_issuance_harness.before_upgrade LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.table_name) INTO digest;
        IF digest <> item.digest THEN RAISE EXCEPTION 'FAIL: upgrade changed historical rows in %',item.table_name; END IF;
    END LOOP;
END $$;
SELECT 'PASS: 018-to-019 upgrade retains every old row without issuer inference';
DROP SCHEMA winwin_issuance_harness CASCADE;
