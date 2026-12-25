-- Explicit reconciliation of unavailable authority; never auto-accept or replace a worker.
BEGIN;
CREATE TABLE public.winwin_authority_end_closures (
 cycle_id UUID PRIMARY KEY, action_id UUID NOT NULL, case_id UUID NOT NULL,
 checker_identity_id UUID NOT NULL, checker_membership_id UUID NOT NULL,
 authority_grant_id UUID NOT NULL, authority_relationship_id UUID NOT NULL,
 checked_at TIMESTAMPTZ NOT NULL,
 FOREIGN KEY(cycle_id,action_id,case_id) REFERENCES public.winwin_responsibility_cycles(cycle_id,action_id,case_id),
 FOREIGN KEY(authority_grant_id,checker_identity_id,checker_membership_id,authority_relationship_id,case_id)
 REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id)
);
REVOKE ALL ON public.winwin_authority_end_closures FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.winwin_authority_end_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_authority_end_closures FORCE ROW LEVEL SECURITY;
CREATE TRIGGER winwin_authority_end_closures_immutable BEFORE UPDATE OR DELETE ON public.winwin_authority_end_closures FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();
ALTER TABLE public.winwin_responsibility_cycle_ends ADD COLUMN authority_end_cycle_id UUID REFERENCES public.winwin_authority_end_closures(cycle_id);
ALTER TABLE public.winwin_responsibility_cycle_ends DROP CONSTRAINT winwin_responsibility_cycle_ends_end_reason_check;
ALTER TABLE public.winwin_responsibility_cycle_ends DROP CONSTRAINT ck_winwin_cycle_end_one_source;
ALTER TABLE public.winwin_responsibility_cycle_ends ADD CHECK (
 (end_reason='ACCESS_REVOKED' AND num_nonnulls(revoked_grant_id,revoked_membership_id)=1 AND authority_end_cycle_id IS NULL)
 OR (end_reason='AUTHORITY_ENDED' AND revoked_grant_id IS NULL AND revoked_membership_id IS NULL AND authority_end_cycle_id IS NOT NULL AND authority_end_cycle_id=cycle_id));
ALTER TABLE public.winwin_action_transition_events DROP CONSTRAINT winwin_action_transition_events_event_kind_check;
ALTER TABLE public.winwin_action_transition_events ADD CHECK(event_kind IN ('ACTION_CREATED','ACTION_ASSIGNED','ACTION_ACCEPTED','ACTION_STARTED','ACTION_COMPLETED','ACCESS_REVOKED','ACTION_REASSIGNED','AUTHORITY_ENDED'));
ALTER TABLE public.winwin_action_audit_proofs DROP CONSTRAINT winwin_action_audit_proofs_proof_kind_check;
ALTER TABLE public.winwin_action_audit_proofs ADD CHECK(proof_kind IN ('CREATE_ASSIGN','LINKED_SOURCE_READ','TARGET_ACCEPT','TARGET_READ','TARGET_START','TARGET_COMPLETE','ACCESS_REVOKE','ACTION_REASSIGN','ACTION_READ','AUTHORITY_END'));
CREATE FUNCTION public.winwin_close_unavailable_responsibilities(p_selected_identity_id UUID,p_case_id UUID) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE authority RECORD; cycle RECORD; at_time TIMESTAMPTZ; link UUID; transition_id UUID; audit_id UUID; correlation UUID; sequence BIGINT; total INTEGER:=0; usable BOOLEAN;
BEGIN
 PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=p_case_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR SHARE;
 PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
 PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'ACTION_REASSIGN','RECORD');
 at_time:=clock_timestamp();
 SELECT * INTO authority FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_REASSIGN'],'RECORD',at_time);
 SELECT l.account_actor_link_id INTO link FROM public.winwin_account_actor_links l WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT AND l.ended_at IS NULL AND l.effective_at<=at_time;
 FOR cycle IN SELECT c.*,coalesce(s.row_version,a.row_version,c.row_version) AS effective_version,s.cycle_id IS NOT NULL AS started,a.cycle_id IS NOT NULL AS accepted
 FROM public.winwin_responsibility_cycles c LEFT JOIN public.winwin_action_acceptances a USING(cycle_id) LEFT JOIN public.winwin_action_starts s USING(cycle_id)
 WHERE c.case_id=p_case_id AND NOT EXISTS(SELECT 1 FROM public.winwin_action_completions d WHERE d.cycle_id=c.cycle_id)
 AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=c.cycle_id) ORDER BY c.action_id,c.cycle_id LOOP
  SELECT EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(cycle.assignee_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time) x WHERE x.membership_id=cycle.assignee_membership_id)
   AND (CASE WHEN cycle.started THEN EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(cycle.assignee_identity_id,p_case_id,ARRAY['ACTION_START'],'RECORD',at_time) x WHERE x.membership_id=cycle.assignee_membership_id)
   OR EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(cycle.assignee_identity_id,p_case_id,ARRAY['ACTION_COMPLETE'],'RECORD',at_time) x WHERE x.membership_id=cycle.assignee_membership_id)
   ELSE EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(cycle.assignee_identity_id,p_case_id,ARRAY[CASE WHEN cycle.accepted THEN 'ACTION_START' ELSE 'ACTION_ACCEPT' END],'RECORD',at_time) x WHERE x.membership_id=cycle.assignee_membership_id) END) INTO usable;
  IF usable THEN CONTINUE; END IF;
  PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=cycle.action_id FOR UPDATE;
  transition_id:=gen_random_uuid();audit_id:=gen_random_uuid();correlation:=gen_random_uuid();
  INSERT INTO public.winwin_authority_end_closures VALUES(cycle.cycle_id,cycle.action_id,p_case_id,p_selected_identity_id,authority.membership_id,authority.grant_id,authority.relationship_id,at_time);
  INSERT INTO public.winwin_action_transition_events VALUES(transition_id,cycle.action_id,cycle.cycle_id,p_case_id,'AUTHORITY_ENDED',p_selected_identity_id,authority.membership_id,correlation,at_time);
  INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,transition_event_id,authority_end_cycle_id)
   VALUES(cycle.cycle_id,cycle.action_id,p_case_id,'AUTHORITY_ENDED',at_time,cycle.effective_version,transition_id,cycle.cycle_id);
  INSERT INTO public.winwin_case_activity_counters VALUES(p_case_id,1) ON CONFLICT(case_id) DO UPDATE SET last_sequence=public.winwin_case_activity_counters.last_sequence+1 RETURNING last_sequence INTO sequence;
  INSERT INTO public.winwin_case_activity_events(case_id,case_sequence,action_id,cycle_id,transition_event_id,occurred_at) VALUES(p_case_id,sequence,cycle.action_id,cycle.cycle_id,transition_id,at_time);
  INSERT INTO public.winwin_action_audit_events VALUES(audit_id,transition_id,cycle.action_id,cycle.cycle_id,p_case_id,link,p_selected_identity_id,authority.membership_id,correlation,at_time);
  INSERT INTO public.winwin_action_audit_proofs VALUES(audit_id,'AUTHORITY_END',authority.grant_id,p_selected_identity_id,authority.membership_id,authority.relationship_id,p_case_id);
  total:=total+1;
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.winwin_close_unavailable_responsibilities(UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_close_unavailable_responsibilities(UUID,UUID) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
