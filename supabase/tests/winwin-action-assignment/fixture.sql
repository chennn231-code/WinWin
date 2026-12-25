\set ON_ERROR_STOP on
-- Extends the existing disposable A/B/C fixture only.
INSERT INTO public.winwin_grant_capabilities(grant_id, capability_key) VALUES
 ('b8000000-0000-4000-8000-000000000001','ACTION_CREATE'),
 ('b8000000-0000-4000-8000-000000000001','ACTION_ASSIGN'),
 ('b8000000-0000-4000-8000-000000000002','ACTION_ACCEPT');
