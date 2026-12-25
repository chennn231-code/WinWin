\set ON_ERROR_STOP on
BEGIN;
DO $$ DECLARE sig TEXT; t TEXT; BEGIN
    FOREACH sig IN ARRAY ARRAY['public.winwin_get_own_identity()','public.winwin_enroll_current_account()',
        'public.winwin_list_workspace_entries(uuid)'] LOOP
        IF has_function_privilege('anon',sig,'EXECUTE') OR has_function_privilege('service_role',sig,'EXECUTE')
           OR NOT has_function_privilege('authenticated',sig,'EXECUTE') THEN RAISE EXCEPTION 'Slice A RPC ACL'; END IF;
    END LOOP;
    IF has_schema_privilege('authenticated','winwin_private','USAGE')
       OR has_table_privilege('authenticated','winwin_private.identity_enrollments','SELECT,INSERT,UPDATE,DELETE')
       OR has_function_privilege('authenticated','winwin_private.own_identity_state(timestamptz)','EXECUTE')
       OR has_function_privilege('authenticated','winwin_private.core_account_eligible()','EXECUTE') THEN
        RAISE EXCEPTION 'Slice A private boundary'; END IF;
    IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='winwin_private.identity_enrollments'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
        RAISE EXCEPTION 'Slice A RLS'; END IF;
    FOREACH t IN ARRAY ARRAY['winwin_actor_references','winwin_identities','winwin_account_actor_links','winwin_identity_actor_bindings'] LOOP
        IF has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Direct canonical access'; END IF;
    END LOOP;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
    BEGIN PERFORM public.winwin_get_own_identity(); RAISE EXCEPTION 'Anonymous accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS: Slice A ACL, private helpers, RLS and anonymous denial';
