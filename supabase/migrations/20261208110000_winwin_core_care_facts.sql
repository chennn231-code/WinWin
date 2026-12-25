-- Persistent care facts and explicit follow-up outcomes under existing grants.
BEGIN;
CREATE TABLE winwin_private.care_need_provenance (
 care_need_id UUID PRIMARY KEY REFERENCES public.winwin_care_needs,
 actor_identity_id UUID NOT NULL REFERENCES public.winwin_identities, case_id UUID NOT NULL,
 membership_id UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(membership_id,actor_identity_id,case_id) REFERENCES public.winwin_case_memberships(membership_id,identity_id,case_id)
);
CREATE TABLE public.winwin_question_outcome_details (
 followup_id UUID PRIMARY KEY REFERENCES public.winwin_question_followups,
 outcome_kind TEXT NOT NULL CHECK(outcome_kind IN ('MONITOR','NEW_ACTION','REFERRAL','RESOLVED'))
);
REVOKE ALL ON winwin_private.care_need_provenance,public.winwin_question_outcome_details FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE winwin_private.care_need_provenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE winwin_private.care_need_provenance FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_question_outcome_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_question_outcome_details FORCE ROW LEVEL SECURITY;
CREATE TRIGGER winwin_care_need_provenance_immutable BEFORE UPDATE OR DELETE ON winwin_private.care_need_provenance FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();
CREATE TRIGGER winwin_question_outcome_details_immutable BEFORE UPDATE OR DELETE ON public.winwin_question_outcome_details FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();
CREATE FUNCTION public.winwin_core_case_details(p_selected_identity_id UUID,p_case_id UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE result JSONB; BEGIN
 result:=public.winwin_core_case(p_selected_identity_id,p_case_id);
 result:=result||jsonb_build_object('can_reassign',EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_REASSIGN'],'RECORD',statement_timestamp())),'can_manage_facts',EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['CARE_UPDATE_CREATE'],'CASE',statement_timestamp())),
 'care_needs',coalesce((SELECT jsonb_agg(to_jsonb(n)) FROM public.winwin_list_case_care_context(p_selected_identity_id,p_case_id) n WHERE n.care_need_id IS NOT NULL),'[]'::jsonb));
 IF EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',statement_timestamp())) THEN
 result:=result||jsonb_build_object('members',coalesce((SELECT jsonb_agg(jsonb_build_object('identity_id',m.identity_id,'membership_id',m.membership_id,
 'display_name',winwin_private.action_display_name(m.identity_id),'valid_until',x.valid_until,'relationship',x.relationship_type)) FROM public.winwin_active_memberships am JOIN public.winwin_case_memberships m USING(membership_id,identity_id,case_id)
 JOIN LATERAL(SELECT r.relationship_type,least(m.valid_until,r.valid_until,g.valid_until) AS valid_until FROM public.winwin_grants g JOIN public.winwin_case_relationships r USING(relationship_id,membership_id,case_id)
 WHERE g.grantee_identity_id=m.identity_id AND g.case_id=p_case_id AND r.identity_id=m.identity_id AND g.valid_from<=statement_timestamp() AND (g.valid_until IS NULL OR g.valid_until>statement_timestamp())
 AND r.valid_from<=statement_timestamp() AND (r.valid_until IS NULL OR r.valid_until>statement_timestamp())
 AND (SELECT e.event_type FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id=g.grant_id ORDER BY e.event_order DESC LIMIT 1)='ACTIVATED'
 AND (SELECT e.event_type FROM public.winwin_relationship_lifecycle_events e WHERE e.relationship_id=r.relationship_id ORDER BY e.event_order DESC LIMIT 1)='ACTIVATED' ORDER BY g.grant_id LIMIT 1) x ON true
 WHERE am.case_id=p_case_id AND m.valid_from<=statement_timestamp() AND (m.valid_until IS NULL OR m.valid_until>statement_timestamp())),'[]'::jsonb)); END IF;
 result:=jsonb_set(result,'{questions}',coalesce((SELECT jsonb_agg(q||jsonb_build_object('followups',coalesce((SELECT jsonb_agg(to_jsonb(f)||jsonb_build_object('outcome_kind',d.outcome_kind,'actor_display_name',winwin_private.action_display_name(f.actor_identity_id)) ORDER BY f.row_version)
 FROM public.winwin_question_followups f LEFT JOIN public.winwin_question_outcome_details d USING(followup_id) WHERE f.question_id=(q->>'question_id')::UUID),'[]'::jsonb))) FROM jsonb_array_elements(result->'questions') q),'[]'::jsonb));
 result:=jsonb_set(result,'{actions}',coalesce((SELECT jsonb_agg(a||jsonb_build_object('history',coalesce((SELECT jsonb_agg(h||jsonb_build_object('assigner_display_name',winwin_private.action_display_name((h->>'assigner_identity_id')::UUID))) FROM jsonb_array_elements(a->'history') h),'[]'::jsonb))) FROM jsonb_array_elements(result->'actions') a),'[]'::jsonb));
 RETURN result;
END $$;
CREATE FUNCTION public.winwin_care_facts_command(p_selected_identity_id UUID,p_operation TEXT,p_payload JSONB,p_idempotency_key UUID) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c UUID:=(p_payload->>'case_id')::UUID; need UUID; result JSONB; prior winwin_private.core_receipts%ROWTYPE; digest TEXT; authority RECORD; kind TEXT;
BEGIN
 IF p_idempotency_key IS NULL OR p_selected_identity_id IS NULL THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
 PERFORM 1 FROM public.winwin_cases x WHERE x.case_id=c FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('core:'||(SELECT auth.uid())::TEXT||':'||p_idempotency_key::TEXT,0));
 PERFORM winwin_private.core_require(p_selected_identity_id,c,'RECORD_VIEW','RECORD');
 PERFORM winwin_private.core_require(p_selected_identity_id,c,CASE WHEN p_operation='followup_extended' THEN 'QUESTION_RESOLVE' ELSE 'CARE_UPDATE_CREATE' END,CASE WHEN p_operation='followup_extended' THEN 'RECORD' ELSE 'CASE' END);
 digest:=winwin_private.request_hash(jsonb_build_object('operation','care-facts:'||p_operation,'payload',p_payload));
 SELECT * INTO prior FROM winwin_private.core_receipts r WHERE r.account_id=(SELECT auth.uid()) AND r.identity_id=p_selected_identity_id AND r.operation_key=p_idempotency_key;
 IF FOUND THEN IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF; RETURN prior.result; END IF;
 CASE p_operation
 WHEN 'create_need' THEN
  INSERT INTO public.winwin_care_needs(case_id,label) VALUES(c,btrim(p_payload->>'label')) RETURNING care_need_id INTO need;
  SELECT * INTO authority FROM winwin_private.resolve_action_path(p_selected_identity_id,c,ARRAY['CARE_UPDATE_CREATE'],'CASE',clock_timestamp());
  INSERT INTO winwin_private.care_need_provenance(care_need_id,actor_identity_id,case_id,membership_id) VALUES(need,p_selected_identity_id,c,authority.membership_id);
  result:=jsonb_build_object('care_need_id',need);
 WHEN 'publish_linked' THEN
  SELECT to_jsonb(x) INTO result FROM public.winwin_publish_care_update(p_selected_identity_id,c,(p_payload->>'care_need_id')::UUID,'OBSERVATION',btrim(p_payload->>'content'),btrim(p_payload->>'source'),(p_payload->>'occurred_at')::TIMESTAMPTZ,'CASE_SHARED',p_idempotency_key) x;
 WHEN 'followup_extended' THEN
  kind:=p_payload->>'outcome_kind'; IF kind NOT IN ('MONITOR','NEW_ACTION','REFERRAL','RESOLVED') OR kind IS NULL THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
  result:=public.winwin_core_command(p_selected_identity_id,'followup',(p_payload-'outcome_kind')||jsonb_build_object('state',CASE WHEN kind='RESOLVED' THEN 'RESOLVED' ELSE 'OPEN' END),md5(p_idempotency_key::TEXT||':followup')::UUID);
  INSERT INTO public.winwin_question_outcome_details VALUES((result->>'followup_id')::UUID,kind); result:=result||jsonb_build_object('outcome_kind',kind);
 ELSE RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END CASE;
 INSERT INTO winwin_private.core_receipts VALUES((SELECT auth.uid()),p_selected_identity_id,p_idempotency_key,digest,result); RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.winwin_core_case_details(UUID,UUID),public.winwin_care_facts_command(UUID,TEXT,JSONB,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_core_case_details(UUID,UUID),public.winwin_care_facts_command(UUID,TEXT,JSONB,UUID) TO authenticated;
COMMIT;
