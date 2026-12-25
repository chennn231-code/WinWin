\set ON_ERROR_STOP on
DO $$ DECLARE item RECORD; digest TEXT; expression TEXT; BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations)<>20
       OR NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261008210000')
       OR EXISTS(SELECT 1 FROM public.winwin_membership_revocations)
       OR EXISTS(SELECT 1 FROM public.winwin_membership_revocation_receipts)
       OR EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends WHERE revoked_membership_id IS NOT NULL) THEN
        RAISE EXCEPTION 'FAIL: upgrade schema or inferred revocations';
    END IF;
    FOR item IN SELECT * FROM winwin_membership_revocation_harness.before_upgrade LOOP
        expression:=CASE WHEN item.table_name='winwin_responsibility_cycle_ends' THEN 'to_jsonb(t)-''revoked_membership_id''' ELSE 'to_jsonb(t)' END;
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(%s ORDER BY (%s)::text),''[]''::jsonb)) FROM public.%I t',expression,expression,item.table_name) INTO digest;
        IF digest<>item.digest THEN RAISE EXCEPTION 'FAIL: altered old rows in %',item.table_name; END IF;
    END LOOP;
END $$;
\echo PASS: 019-to-020 preserves all prior Membership, provenance, lifecycle, authority and responsibility data
