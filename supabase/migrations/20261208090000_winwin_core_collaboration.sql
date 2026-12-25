-- Integrated Core application. Existing authority/lifecycle commands remain canonical.
BEGIN;
CREATE TABLE winwin_private.core_case_profiles (
 case_id UUID PRIMARY KEY REFERENCES public.winwin_cases, label TEXT NOT NULL CHECK(char_length(label) BETWEEN 1 AND 120),
 creator_identity_id UUID NOT NULL REFERENCES public.winwin_identities, bootstrap_membership_id UUID NOT NULL REFERENCES public.winwin_case_memberships,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE winwin_private.core_receipts (
 account_id UUID NOT NULL, identity_id UUID NOT NULL, operation_key UUID NOT NULL, request_hash TEXT NOT NULL, result JSONB NOT NULL,
 PRIMARY KEY(account_id,identity_id,operation_key)
);
CREATE TABLE public.winwin_questions (
 question_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), case_id UUID NOT NULL REFERENCES public.winwin_cases,
 source_version_id UUID NOT NULL REFERENCES public.winwin_care_update_versions(care_update_version_id),
 title TEXT NOT NULL CHECK(title=btrim(title) AND char_length(title) BETWEEN 1 AND 300),
 author_identity_id UUID NOT NULL REFERENCES public.winwin_identities, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(question_id,case_id)
);
CREATE TABLE public.winwin_question_followups (
 followup_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), question_id UUID NOT NULL, case_id UUID NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('OPEN','RESOLVED')), note TEXT NOT NULL CHECK(char_length(note) BETWEEN 1 AND 1000),
 actor_identity_id UUID NOT NULL REFERENCES public.winwin_identities, row_version INTEGER NOT NULL CHECK(row_version>1),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), UNIQUE(question_id,row_version),
 FOREIGN KEY(question_id,case_id) REFERENCES public.winwin_questions(question_id,case_id)
);
CREATE TABLE public.winwin_question_actions (
 action_id UUID PRIMARY KEY REFERENCES public.winwin_actions, question_id UUID NOT NULL REFERENCES public.winwin_questions,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.winwin_action_results (
 cycle_id UUID PRIMARY KEY REFERENCES public.winwin_action_completions(cycle_id),
 result_note TEXT NOT NULL CHECK(char_length(result_note) BETWEEN 1 AND 1000)
);
CREATE TABLE public.winwin_invitation_withdrawals (
 invitation_id UUID PRIMARY KEY REFERENCES public.winwin_invitation_proposals,
 actor_identity_id UUID NOT NULL REFERENCES public.winwin_identities, withdrawn_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['winwin_action_results','winwin_questions','winwin_question_followups','winwin_question_actions','winwin_invitation_withdrawals'] LOOP
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['core_case_profiles','core_receipts'] LOOP
  EXECUTE format('REVOKE ALL ON winwin_private.%I FROM PUBLIC,anon,authenticated,service_role',t);
  EXECUTE format('ALTER TABLE winwin_private.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE winwin_private.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON winwin_private.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
 END LOOP;
END $$;
CREATE FUNCTION winwin_private.guard_withdrawn_invitation() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.winwin_invitation_withdrawals w WHERE w.invitation_id=NEW.invitation_id) THEN
 RAISE EXCEPTION 'WINWIN_INVITATION_WITHDRAWN'; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION winwin_private.guard_withdrawn_invitation() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER trg_core_withdrawn_invitation BEFORE INSERT ON public.winwin_invitation_acceptances
 FOR EACH ROW EXECUTE FUNCTION winwin_private.guard_withdrawn_invitation();

CREATE FUNCTION winwin_private.core_require(p_identity UUID,p_case UUID,p_cap TEXT,p_scope TEXT) RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF NOT winwin_private.core_account_eligible() OR winwin_private.current_actor_for_identity(p_identity) IS NULL
 OR NOT EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_identity,p_case,ARRAY[p_cap],p_scope,clock_timestamp())) THEN
 RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
END $$;
REVOKE ALL ON FUNCTION winwin_private.core_require(UUID,UUID,TEXT,TEXT) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.winwin_core_workspace(p_selected_identity_id UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE own JSONB; result JSONB; BEGIN
 own:=public.winwin_get_own_identity();
 IF own->>'status'<>'READY' OR (own->>'identity_id')::UUID IS DISTINCT FROM p_selected_identity_id THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 SELECT jsonb_build_object('cases',coalesce((SELECT jsonb_agg(to_jsonb(e)||jsonb_build_object('label',
 CASE WHEN e.can_open_case_context THEN coalesce(p.label,'協作個案') ELSE '分享給我的照顧紀錄' END))
 FROM public.winwin_list_workspace_entries(p_selected_identity_id) e LEFT JOIN winwin_private.core_case_profiles p ON p.case_id=e.case_id),'[]'::jsonb),
 'invitations',coalesce((SELECT jsonb_agg(jsonb_build_object('invitation_id',p.invitation_id,'case_id',p.case_id,
 'inviter',winwin_private.action_display_name(p.proposer_identity_id),'terms_hash',p.terms_hash,'proposal_hash',p.proposal_hash,
 'expires_at',p.expires_at,'status',CASE WHEN w.invitation_id IS NOT NULL THEN 'WITHDRAWN' WHEN EXISTS(SELECT 1 FROM public.winwin_membership_revocations r WHERE r.membership_id=f.membership_id) THEN 'REVOKED' WHEN f.invitation_id IS NOT NULL THEN 'ACCEPTED'
 WHEN p.expires_at<=statement_timestamp() THEN 'EXPIRED' ELSE 'PENDING' END))
 FROM public.winwin_invitation_proposals p LEFT JOIN public.winwin_invitation_withdrawals w USING(invitation_id)
 LEFT JOIN public.winwin_invitation_formations f USING(invitation_id) WHERE p.recipient_identity_id=p_selected_identity_id),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.winwin_core_case(p_selected_identity_id UUID,p_case_id UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result JSONB; BEGIN
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
 SELECT jsonb_build_object('label',CASE WHEN EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'CASE',statement_timestamp()))
 THEN coalesce((SELECT label FROM winwin_private.core_case_profiles WHERE case_id=p_case_id),'協作個案') ELSE '分享給我的照顧紀錄' END,
 'can_publish',EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['CARE_UPDATE_CREATE'],'CASE',statement_timestamp())),
 'can_ask',EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['QUESTION_ASK'],'RECORD',statement_timestamp())),
 'can_resolve',EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['QUESTION_RESOLVE'],'RECORD',statement_timestamp())),
 'can_invite',EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',statement_timestamp())),
 'updates',coalesce((SELECT jsonb_agg(to_jsonb(u)||jsonb_build_object('author',winwin_private.action_display_name(c.author_identity_id)))
 FROM public.winwin_list_care_updates(p_selected_identity_id,p_case_id) u JOIN public.winwin_care_updates c USING(care_update_id)),'[]'::jsonb),
 'questions',coalesce((SELECT jsonb_agg(to_jsonb(q)||jsonb_build_object('state',coalesce(f.state,'OPEN'),'row_version',coalesce(f.row_version,1),
 'followups',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.row_version) FROM public.winwin_question_followups h WHERE h.question_id=q.question_id),'[]'::jsonb)))
 FROM public.winwin_questions q LEFT JOIN LATERAL (SELECT * FROM public.winwin_question_followups h WHERE h.question_id=q.question_id ORDER BY h.row_version DESC LIMIT 1) f ON true WHERE q.case_id=p_case_id),'[]'::jsonb)) INTO result;
 -- Set-returning history must be aggregated separately to retain complete cycles.
 result:=result||jsonb_build_object('actions',coalesce((SELECT jsonb_agg(to_jsonb(a)||jsonb_build_object(
 'history',coalesce((SELECT jsonb_agg(to_jsonb(h)) FROM public.winwin_list_action_responsibility_history(p_selected_identity_id,p_case_id,a.action_id) h),'[]'::jsonb),
 'result_note',(SELECT n.result_note FROM public.winwin_action_results n WHERE n.cycle_id=a.cycle_id),
 'question_id',(SELECT l.question_id FROM public.winwin_question_actions l WHERE l.action_id=a.action_id),
 'candidates',CASE WHEN a.state='NEEDS_REASSIGNMENT' THEN coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM public.winwin_list_action_reassignment_candidates(p_selected_identity_id,p_case_id,a.action_id,a.cycle_id) c),'[]'::jsonb) ELSE '[]'::jsonb END)) FROM public.winwin_list_actions(p_selected_identity_id,p_case_id) a),'[]'::jsonb));
 IF EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',statement_timestamp())) THEN
 result:=result||jsonb_build_object('invitations',coalesce((SELECT jsonb_agg(jsonb_build_object('invitation_id',p.invitation_id,
 'recipient',winwin_private.action_display_name(p.recipient_identity_id),'membership_id',f.membership_id,
 'status',CASE WHEN w.invitation_id IS NOT NULL THEN 'WITHDRAWN' WHEN EXISTS(SELECT 1 FROM public.winwin_membership_revocations r WHERE r.membership_id=f.membership_id) THEN 'REVOKED'
 WHEN f.invitation_id IS NOT NULL THEN 'ACCEPTED' WHEN p.expires_at<=statement_timestamp() THEN 'EXPIRED' ELSE 'PENDING' END))
 FROM public.winwin_invitation_proposals p LEFT JOIN public.winwin_invitation_formations f USING(invitation_id)
 LEFT JOIN public.winwin_invitation_withdrawals w USING(invitation_id) WHERE p.case_id=p_case_id AND p.proposer_identity_id=p_selected_identity_id),'[]'::jsonb)); END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.winwin_core_command(p_selected_identity_id UUID,p_operation TEXT,p_payload JSONB,p_idempotency_key UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 own JSONB; c UUID:=(p_payload->>'case_id')::UUID; m UUID:=gen_random_uuid(); r UUID:=gen_random_uuid(); g UUID:=gen_random_uuid();
 t TIMESTAMPTZ:=statement_timestamp(); prior winwin_private.core_receipts%ROWTYPE; digest TEXT;
 result JSONB; target UUID; terms JSONB; q public.winwin_questions%ROWTYPE; version INTEGER; proposal public.winwin_invitation_proposals%ROWTYPE;
 cap TEXT; source UUID; item RECORD;
BEGIN
 own:=public.winwin_get_own_identity();
 IF own->>'status'<>'READY' OR (own->>'identity_id')::UUID IS DISTINCT FROM p_selected_identity_id OR p_idempotency_key IS NULL
 OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 -- Case-first ordering matches all existing lifecycle commands.
 IF p_operation<>'create_case' THEN
  PERFORM 1 FROM public.winwin_cases x WHERE x.case_id=c FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
  IF p_operation='accept_invitation' THEN
   own:=public.winwin_get_own_identity();
   IF own->>'status'<>'READY' OR (own->>'identity_id')::UUID IS DISTINCT FROM p_selected_identity_id THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
   SELECT * INTO proposal FROM public.winwin_invitation_proposals p WHERE p.invitation_id=(p_payload->>'invitation_id')::UUID AND p.case_id=c AND p.recipient_identity_id=p_selected_identity_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
   IF EXISTS(SELECT 1 FROM public.winwin_invitation_withdrawals w WHERE w.invitation_id=proposal.invitation_id) THEN RAISE EXCEPTION 'WINWIN_INVITATION_WITHDRAWN'; END IF;
   SELECT to_jsonb(x) INTO result FROM public.winwin_accept_invitation(p_selected_identity_id,c,proposal.invitation_id,p_payload->>'terms_hash',p_payload->>'proposal_hash') x;
   RETURN result;
  END IF;
  PERFORM winwin_private.core_require(p_selected_identity_id,c,'RECORD_VIEW','RECORD');
  cap:=CASE p_operation WHEN 'publish' THEN 'CARE_UPDATE_CREATE' WHEN 'ask' THEN 'QUESTION_ASK'
   WHEN 'followup' THEN 'QUESTION_RESOLVE' WHEN 'invite' THEN 'ACCESS_INVITE' WHEN 'withdraw' THEN 'ACCESS_INVITE'
   WHEN 'assign' THEN 'ACTION_CREATE' WHEN 'reassign' THEN 'ACTION_REASSIGN' WHEN 'revoke' THEN 'ACCESS_REVOKE'
   WHEN 'accept' THEN 'ACTION_ACCEPT' WHEN 'start' THEN 'ACTION_START' WHEN 'complete' THEN 'ACTION_COMPLETE' ELSE NULL END;
  IF cap IS NULL THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
  PERFORM winwin_private.core_require(p_selected_identity_id,c,cap,CASE WHEN p_operation IN ('publish','invite','withdraw','revoke','assign') THEN 'CASE' ELSE 'RECORD' END);
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('core:'||(SELECT auth.uid())::TEXT||':'||p_idempotency_key::TEXT,0));
 own:=public.winwin_get_own_identity();
 IF own->>'status'<>'READY' OR (own->>'identity_id')::UUID IS DISTINCT FROM p_selected_identity_id THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 IF p_operation<>'create_case' THEN
  PERFORM winwin_private.core_require(p_selected_identity_id,c,'RECORD_VIEW','RECORD');
  PERFORM winwin_private.core_require(p_selected_identity_id,c,cap,CASE WHEN p_operation IN ('publish','invite','withdraw','revoke','assign') THEN 'CASE' ELSE 'RECORD' END);
 END IF;
 digest:=winwin_private.request_hash(jsonb_build_object('operation',p_operation,'payload',p_payload));
 SELECT * INTO prior FROM winwin_private.core_receipts x WHERE x.account_id=(SELECT auth.uid()) AND x.identity_id=p_selected_identity_id AND x.operation_key=p_idempotency_key;
 IF FOUND THEN IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF; RETURN prior.result; END IF;
 CASE p_operation
 WHEN 'create_case' THEN
  IF p_payload->>'label' IS NULL OR char_length(btrim(p_payload->>'label')) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
  c:=gen_random_uuid();
  INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES(c,p_selected_identity_id);
  INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,valid_from) VALUES(m,p_selected_identity_id,c,'DIRECT_GRANT',t);
  PERFORM winwin_private.record_membership_lifecycle_event(m,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
  INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from)
   VALUES(r,m,p_selected_identity_id,c,'OTHER','個案建立者',t);
  PERFORM winwin_private.record_relationship_lifecycle_event(r,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
  INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,purpose,source_type,valid_from)
   VALUES(g,p_selected_identity_id,m,r,c,p_selected_identity_id,m,'個案建立與協作管理','DIRECT_GRANT',t);
  INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key) SELECT g,unnest(ARRAY['RECORD_VIEW','CARE_UPDATE_CREATE','QUESTION_ASK','QUESTION_RESOLVE','ACTION_CREATE','ACTION_ASSIGN','ACTION_ACCEPT','ACTION_START','ACTION_COMPLETE','ACTION_REASSIGN','ACCESS_INVITE','ACCESS_REVOKE']);
  INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(g,'CASE'),(g,'RECORD');
  PERFORM winwin_private.record_grant_lifecycle_event(g,'ACTIVATED',gen_random_uuid(),gen_random_uuid());
  INSERT INTO winwin_private.core_case_profiles(case_id,label,creator_identity_id,bootstrap_membership_id) VALUES(c,btrim(p_payload->>'label'),p_selected_identity_id,m);
  result:=jsonb_build_object('case_id',c);
 WHEN 'publish' THEN
  SELECT to_jsonb(x) INTO result FROM public.winwin_publish_care_update(p_selected_identity_id,c,NULL,'OBSERVATION',btrim(p_payload->>'content'),btrim(p_payload->>'source'),(p_payload->>'occurred_at')::TIMESTAMPTZ,'CASE_SHARED',p_idempotency_key) x;
 WHEN 'ask' THEN
  source:=(p_payload->>'source_version_id')::UUID;
  IF NOT EXISTS(SELECT 1 FROM public.winwin_list_care_updates(p_selected_identity_id,c) u WHERE u.care_update_version_id=source) THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
  INSERT INTO public.winwin_questions(case_id,source_version_id,title,author_identity_id) VALUES(c,source,btrim(p_payload->>'title'),p_selected_identity_id) RETURNING to_jsonb(winwin_questions.*) INTO result;
 WHEN 'followup' THEN
  SELECT * INTO q FROM public.winwin_questions x WHERE x.question_id=(p_payload->>'question_id')::UUID AND x.case_id=c FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
  SELECT coalesce(max(x.row_version),1) INTO version FROM public.winwin_question_followups x WHERE x.question_id=q.question_id;
  IF (p_payload->>'expected_version')::INTEGER IS DISTINCT FROM version THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
  INSERT INTO public.winwin_question_followups(question_id,case_id,state,note,actor_identity_id,row_version)
   VALUES(q.question_id,c,p_payload->>'state',btrim(p_payload->>'note'),p_selected_identity_id,version+1) RETURNING to_jsonb(winwin_question_followups.*) INTO result;
 WHEN 'invite' THEN
  t:=clock_timestamp();
  -- Email resolves only after ACCESS_INVITE proof; no standalone account directory.
  SELECT CASE WHEN count(*)=1 THEN min(b.identity_id::TEXT)::UUID ELSE NULL END INTO target FROM auth.users u JOIN public.winwin_account_actor_links l ON l.provider_subject_id=u.id::TEXT AND l.provider_key='SUPABASE'
  JOIN public.winwin_identity_actor_bindings b ON b.actor_reference_id=l.actor_reference_id
  WHERE lower(u.email)=lower(btrim(p_payload->>'email')) AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
  AND (u.banned_until IS NULL OR u.banned_until<t) AND l.effective_at<=t AND l.ended_at IS NULL AND b.effective_at<=t AND b.ended_at IS NULL;
  IF target IS NULL OR target=p_selected_identity_id THEN RAISE EXCEPTION 'WINWIN_RECIPIENT_NOT_READY'; END IF;
  terms:=winwin_private.basic_collaborator_profile_v1()||jsonb_build_object('case_id',c,'recipient_identity_id',target,'relationship_type','OTHER','purpose','照顧紀錄與工作協作',
   'valid_from',to_char(t AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'valid_until',to_char((t+interval '90 days') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'expires_at',to_char((t+interval '7 days') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
  SELECT to_jsonb(x) INTO result FROM public.winwin_propose_invitation(p_selected_identity_id,c,target,terms,p_idempotency_key) x;
 WHEN 'withdraw' THEN
  SELECT * INTO proposal FROM public.winwin_invitation_proposals x WHERE x.invitation_id=(p_payload->>'invitation_id')::UUID AND x.case_id=c AND x.proposer_identity_id=p_selected_identity_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
  IF EXISTS(SELECT 1 FROM public.winwin_invitation_formations f WHERE f.invitation_id=proposal.invitation_id) THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
  INSERT INTO public.winwin_invitation_withdrawals(invitation_id,actor_identity_id) VALUES(proposal.invitation_id,p_selected_identity_id) ON CONFLICT DO NOTHING;
  result:=jsonb_build_object('withdrawn',true);
 WHEN 'assign' THEN
  SELECT * INTO q FROM public.winwin_questions x WHERE x.question_id=(p_payload->>'question_id')::UUID AND x.case_id=c;
  IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
  SELECT to_jsonb(x) INTO result FROM public.winwin_create_assigned_action(p_selected_identity_id,c,q.source_version_id,(p_payload->>'assignee_identity_id')::UUID,(p_payload->>'assignee_membership_id')::UUID,btrim(p_payload->>'title'),q.title,NULL,p_idempotency_key) x;
  INSERT INTO public.winwin_question_actions(action_id,question_id) VALUES((result->>'action_id')::UUID,q.question_id);
 WHEN 'revoke' THEN
  SELECT to_jsonb(x) INTO result FROM public.winwin_revoke_membership(p_selected_identity_id,c,(p_payload->>'membership_id')::UUID,p_idempotency_key) x;
 WHEN 'reassign' THEN
  SELECT to_jsonb(x) INTO result FROM public.winwin_reassign_ended_action(p_selected_identity_id,c,(p_payload->>'action_id')::UUID,(p_payload->>'cycle_id')::UUID,(p_payload->>'expected_version')::INTEGER,(p_payload->>'assignee_identity_id')::UUID,(p_payload->>'assignee_membership_id')::UUID,p_idempotency_key) x;
 WHEN 'accept' THEN
  SELECT to_jsonb(x) INTO result FROM public.winwin_accept_action(p_selected_identity_id,c,(p_payload->>'action_id')::UUID,(p_payload->>'cycle_id')::UUID,(p_payload->>'expected_version')::INTEGER,p_idempotency_key) x;
 WHEN 'start' THEN
  SELECT to_jsonb(x) INTO result FROM public.winwin_start_action(p_selected_identity_id,c,(p_payload->>'action_id')::UUID,(p_payload->>'cycle_id')::UUID,(p_payload->>'expected_version')::INTEGER,p_idempotency_key) x;
 WHEN 'complete' THEN
  IF p_payload->>'result_note' IS NULL OR char_length(btrim(p_payload->>'result_note')) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
  SELECT to_jsonb(x) INTO result FROM public.winwin_complete_action(p_selected_identity_id,c,(p_payload->>'action_id')::UUID,(p_payload->>'cycle_id')::UUID,(p_payload->>'expected_version')::INTEGER,p_idempotency_key) x;
  INSERT INTO public.winwin_action_results(cycle_id,result_note) VALUES((result->>'cycle_id')::UUID,btrim(p_payload->>'result_note'));
 ELSE RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END CASE;
 INSERT INTO winwin_private.core_receipts VALUES((SELECT auth.uid()),p_selected_identity_id,p_idempotency_key,digest,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.winwin_core_workspace(UUID),public.winwin_core_case(UUID,UUID),public.winwin_core_command(UUID,TEXT,JSONB,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_core_workspace(UUID),public.winwin_core_case(UUID,UUID),public.winwin_core_command(UUID,TEXT,JSONB,UUID) TO authenticated;
COMMIT;
