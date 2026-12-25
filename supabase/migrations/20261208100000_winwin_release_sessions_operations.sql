-- Live Session enforcement and privacy-preserving operational signals.
BEGIN;
CREATE FUNCTION winwin_private.core_session_is_live() RETURNS BOOLEAN
LANGUAGE SQL VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=(SELECT auth.uid())
 AND s.id=CASE WHEN (SELECT auth.jwt()->>'session_id') ~ '^[0-9a-fA-F-]{36}$' THEN (SELECT auth.jwt()->>'session_id')::UUID ELSE NULL END
 AND (s.not_after IS NULL OR s.not_after>clock_timestamp()))
$$;
REVOKE ALL ON FUNCTION winwin_private.core_session_is_live() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.winwin_check_request_session() RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF (SELECT auth.role())='authenticated' AND NOT winwin_private.core_session_is_live() THEN
  RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='WINWIN_SESSION_REVOKED'; END IF;
 IF (SELECT auth.role())='authenticated' AND NOT winwin_private.core_account_eligible() THEN RAISE EXCEPTION 'WINWIN_ACCOUNT_NOT_ELIGIBLE'; END IF;
 IF (SELECT auth.role())='authenticated' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce((SELECT auth.jwt()->'amr'),'[]'::jsonb)) m WHERE m->>'method'='password') THEN
  RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='WINWIN_PASSWORD_SIGNIN_REQUIRED'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.winwin_check_request_session() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_check_request_session() TO anon,authenticated,service_role;
-- Applies to every PostgREST request, including historical RPCs and direct tables.
DO $$ DECLARE prior TEXT; BEGIN SELECT c INTO prior FROM pg_roles r CROSS JOIN LATERAL unnest(r.rolconfig) c WHERE r.rolname='authenticator' AND c LIKE 'pgrst.db_pre_request=%'; IF prior IS NOT NULL AND prior NOT IN ('pgrst.db_pre_request=','pgrst.db_pre_request=public.winwin_check_request_session') THEN RAISE EXCEPTION 'WINWIN_EXISTING_PRE_REQUEST_REQUIRES_INTEGRATION'; END IF; END $$;
ALTER ROLE authenticator SET pgrst.db_pre_request='public.winwin_check_request_session';
NOTIFY pgrst,'reload config';
CREATE OR REPLACE FUNCTION winwin_private.core_account_eligible() RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT winwin_private.core_session_is_live() AND EXISTS (
 SELECT 1 FROM auth.users u WHERE u.id=(SELECT auth.uid()) AND nullif(btrim(u.email),'') IS NOT NULL AND u.email_confirmed_at IS NOT NULL
 AND (to_jsonb(u)->>'is_anonymous')::BOOLEAN IS FALSE AND to_jsonb(u)->>'deleted_at' IS NULL
 AND (to_jsonb(u)->>'banned_until' IS NULL OR (to_jsonb(u)->>'banned_until')::TIMESTAMPTZ<=statement_timestamp()))
$$;
CREATE TABLE winwin_private.client_error_events (
 event_id UUID PRIMARY KEY, occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 area TEXT NOT NULL CHECK(area IN ('workspace','case','mutation','runtime')),
 code TEXT NOT NULL CHECK(code IN ('NETWORK','TIMEOUT','SERVER','INVALID_RESPONSE','RENDER'))
);
REVOKE ALL ON winwin_private.client_error_events FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE winwin_private.client_error_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE winwin_private.client_error_events FORCE ROW LEVEL SECURITY;
CREATE INDEX winwin_client_errors_time ON winwin_private.client_error_events(occurred_at);
CREATE FUNCTION public.winwin_report_client_error(p_event_id UUID,p_area TEXT,p_code TEXT) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF NOT winwin_private.core_session_is_live() THEN RAISE EXCEPTION 'WINWIN_SESSION_REVOKED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('winwin-operational-errors',0));
 IF (SELECT count(*) FROM winwin_private.client_error_events WHERE occurred_at>clock_timestamp()-interval '1 minute')>=20 THEN RETURN FALSE; END IF;
 INSERT INTO winwin_private.client_error_events(event_id,area,code) VALUES(p_event_id,p_area,p_code) ON CONFLICT DO NOTHING;
 RETURN TRUE;
END $$;
CREATE FUNCTION public.winwin_health() RETURNS JSONB LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('status','ok','service','winwin-core','contract','release-20261208')
$$;
REVOKE ALL ON FUNCTION public.winwin_report_client_error(UUID,TEXT,TEXT),public.winwin_health() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_report_client_error(UUID,TEXT,TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.winwin_health() TO anon,authenticated;
COMMIT;
