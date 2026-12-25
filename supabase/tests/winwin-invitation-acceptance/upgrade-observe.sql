\set ON_ERROR_STOP on
DO $$ DECLARE item RECORD; digest TEXT; current_function RECORD; current_relation RECORD; BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations)<>23 THEN RAISE EXCEPTION 'FAIL: expected exact 021C schema'; END IF;
    IF (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\')<>
       (SELECT count(*)+3 FROM winwin_acceptance_upgrade_harness.rows) THEN RAISE EXCEPTION 'FAIL: unexpected domain table'; END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_invitation_acceptances) OR EXISTS(SELECT 1 FROM public.winwin_invitation_formations)
       OR EXISTS(SELECT 1 FROM public.winwin_invitation_membership_issuances) THEN RAISE EXCEPTION 'FAIL: inferred acceptance'; END IF;
    FOR item IN SELECT * FROM winwin_acceptance_upgrade_harness.rows LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.table_name) INTO digest;
        IF digest<>item.digest THEN RAISE EXCEPTION 'FAIL: altered domain rows in %',item.table_name; END IF;
    END LOOP;
    FOR item IN SELECT * FROM winwin_acceptance_upgrade_harness.functions LOOP
        SELECT pg_get_functiondef(p.oid) AS definition,p.proacl::text AS acl,p.proowner AS owner_id INTO current_function FROM pg_proc p WHERE p.oid=to_regprocedure(item.signature);
        IF NOT FOUND OR ROW(current_function.definition,current_function.acl,current_function.owner_id) IS DISTINCT FROM ROW(item.definition,item.acl,item.owner_id) THEN
            RAISE EXCEPTION 'FAIL: altered function %',item.signature; END IF;
    END LOOP;
    FOR item IN SELECT * FROM winwin_acceptance_upgrade_harness.relations LOOP
        SELECT c.relacl::text AS acl,c.relrowsecurity AS rls,c.relforcerowsecurity AS forced INTO current_relation
            FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=item.name;
        IF NOT FOUND OR ROW(current_relation.acl,current_relation.rls,current_relation.forced) IS DISTINCT FROM ROW(item.acl,item.rls,item.forced) THEN
            RAISE EXCEPTION 'FAIL: altered ACL/RLS %',item.name; END IF;
    END LOOP;
END $$;
\echo PASS: 021B-to-021C all prior rows/functions/ACL/RLS unchanged; no inferred consent or authority
