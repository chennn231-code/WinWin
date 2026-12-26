-- Single-cycle endings before acceptance: the assignee declines, or a current
-- manager withdraws. Reasons stay private; public facts carry only the end kind.
-- Decision: docs/winwin/WINWIN_ACTION_DECLINE_WITHDRAW_PROPOSAL_2026-12-25.md.
BEGIN;

-- ------------------------------------------- extend closed vocabularies
ALTER TABLE public.winwin_action_transition_events DROP CONSTRAINT winwin_action_transition_events_event_kind_check;
ALTER TABLE public.winwin_action_transition_events ADD CONSTRAINT winwin_action_transition_events_event_kind_check
    CHECK(event_kind IN ('ACTION_CREATED','ACTION_ASSIGNED','ACTION_ACCEPTED','ACTION_STARTED','ACTION_COMPLETED','ACCESS_REVOKED','ACTION_REASSIGNED','AUTHORITY_ENDED','ACTION_DECLINED','ACTION_WITHDRAWN'));
ALTER TABLE public.winwin_action_transition_events ADD CONSTRAINT uq_winwin_action_transition_exact_actor
    UNIQUE(event_id,action_id,cycle_id,case_id,event_kind,actor_identity_id,actor_membership_id,occurred_at);
ALTER TABLE public.winwin_action_audit_proofs DROP CONSTRAINT winwin_action_audit_proofs_proof_kind_check;
ALTER TABLE public.winwin_action_audit_proofs ADD CONSTRAINT winwin_action_audit_proofs_proof_kind_check
    CHECK(proof_kind IN ('CREATE_ASSIGN','LINKED_SOURCE_READ','TARGET_ACCEPT','TARGET_READ','TARGET_START','TARGET_COMPLETE','ACCESS_REVOKE','ACTION_REASSIGN','ACTION_READ','AUTHORITY_END','TARGET_DECLINE','ACTION_WITHDRAW'));

-- --------------------------------------------- exact ending evidence
CREATE TABLE winwin_private.action_declines (
    cycle_id UUID PRIMARY KEY,
    action_id UUID NOT NULL,
    case_id UUID NOT NULL,
    declined_by_identity_id UUID NOT NULL,
    declined_by_membership_id UUID NOT NULL,
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    transition_event_id UUID NOT NULL UNIQUE,
    event_kind TEXT NOT NULL DEFAULT 'ACTION_DECLINED' CHECK(event_kind='ACTION_DECLINED'),
    ended_at TIMESTAMPTZ NOT NULL CHECK(isfinite(ended_at)),
    UNIQUE(cycle_id,transition_event_id,ended_at),
    -- Only the exact assignee of this cycle can be its decliner.
    FOREIGN KEY(cycle_id,action_id,case_id,declined_by_identity_id,declined_by_membership_id)
        REFERENCES public.winwin_responsibility_cycles(cycle_id,action_id,case_id,assignee_identity_id,assignee_membership_id),
    FOREIGN KEY(authority_grant_id,declined_by_identity_id,declined_by_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    FOREIGN KEY(transition_event_id,action_id,cycle_id,case_id,event_kind,declined_by_identity_id,declined_by_membership_id,ended_at)
        REFERENCES public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id,event_kind,actor_identity_id,actor_membership_id,occurred_at)
);
CREATE TABLE winwin_private.action_withdrawals (
    cycle_id UUID PRIMARY KEY,
    action_id UUID NOT NULL,
    case_id UUID NOT NULL,
    withdrawn_by_identity_id UUID NOT NULL,
    withdrawn_by_membership_id UUID NOT NULL,
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    transition_event_id UUID NOT NULL UNIQUE,
    event_kind TEXT NOT NULL DEFAULT 'ACTION_WITHDRAWN' CHECK(event_kind='ACTION_WITHDRAWN'),
    ended_at TIMESTAMPTZ NOT NULL CHECK(isfinite(ended_at)),
    UNIQUE(cycle_id,transition_event_id,ended_at),
    FOREIGN KEY(cycle_id,action_id,case_id) REFERENCES public.winwin_responsibility_cycles(cycle_id,action_id,case_id),
    FOREIGN KEY(authority_grant_id,withdrawn_by_identity_id,withdrawn_by_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    FOREIGN KEY(transition_event_id,action_id,cycle_id,case_id,event_kind,withdrawn_by_identity_id,withdrawn_by_membership_id,ended_at)
        REFERENCES public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id,event_kind,actor_identity_id,actor_membership_id,occurred_at)
);

-- Existing causes keep their exact rule; each new cause needs its own evidence row.
ALTER TABLE public.winwin_responsibility_cycle_ends ADD COLUMN declined_cycle_id UUID, ADD COLUMN withdrawn_cycle_id UUID;
ALTER TABLE public.winwin_responsibility_cycle_ends DROP CONSTRAINT winwin_responsibility_cycle_ends_check;
ALTER TABLE public.winwin_responsibility_cycle_ends ADD CONSTRAINT winwin_responsibility_cycle_ends_check CHECK(
    (end_reason='ACCESS_REVOKED' AND num_nonnulls(revoked_grant_id,revoked_membership_id)=1 AND authority_end_cycle_id IS NULL
        AND num_nonnulls(declined_cycle_id,withdrawn_cycle_id)=0)
    OR (end_reason='AUTHORITY_ENDED' AND revoked_grant_id IS NULL AND revoked_membership_id IS NULL AND authority_end_cycle_id IS NOT NULL AND authority_end_cycle_id=cycle_id
        AND num_nonnulls(declined_cycle_id,withdrawn_cycle_id)=0)
    OR (end_reason='DECLINED' AND num_nonnulls(revoked_grant_id,revoked_membership_id,authority_end_cycle_id,withdrawn_cycle_id)=0
        AND declined_cycle_id IS NOT NULL AND declined_cycle_id=cycle_id AND ended_after_version=1)
    OR (end_reason='WITHDRAWN' AND num_nonnulls(revoked_grant_id,revoked_membership_id,authority_end_cycle_id,declined_cycle_id)=0
        AND withdrawn_cycle_id IS NOT NULL AND withdrawn_cycle_id=cycle_id AND ended_after_version=1));
ALTER TABLE public.winwin_responsibility_cycle_ends
    ADD CONSTRAINT fk_winwin_cycle_end_decline FOREIGN KEY(declined_cycle_id,transition_event_id,ended_at)
        REFERENCES winwin_private.action_declines(cycle_id,transition_event_id,ended_at),
    ADD CONSTRAINT fk_winwin_cycle_end_withdrawal FOREIGN KEY(withdrawn_cycle_id,transition_event_id,ended_at)
        REFERENCES winwin_private.action_withdrawals(cycle_id,transition_event_id,ended_at),
    ADD CONSTRAINT uq_winwin_cycle_end_kind UNIQUE(cycle_id,end_reason);

-- The only place a category or free text exists.
CREATE TABLE winwin_private.action_end_reasons (
    cycle_id UUID PRIMARY KEY,
    end_reason TEXT NOT NULL,
    category TEXT,
    detail TEXT,
    FOREIGN KEY(cycle_id,end_reason) REFERENCES public.winwin_responsibility_cycle_ends(cycle_id,end_reason),
    CHECK(detail IS NULL OR (detail ~ '[^\s\u00a0\u200b\u3000\ufeff]' AND char_length(detail)<=1000)),
    CHECK((end_reason='DECLINED' AND category IS NOT NULL AND category IN ('TIME_CONFLICT','BEYOND_ABILITY','HEALTH_OR_PERSONAL','OTHER','PREFER_NOT_TO_SAY'))
        OR (end_reason='WITHDRAWN' AND category IS NULL AND detail IS NOT NULL))
);
-- An ending without its reason, or without its end fact, cannot commit.
ALTER TABLE winwin_private.action_declines ADD FOREIGN KEY(cycle_id) REFERENCES winwin_private.action_end_reasons(cycle_id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE winwin_private.action_withdrawals ADD FOREIGN KEY(cycle_id) REFERENCES winwin_private.action_end_reasons(cycle_id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE winwin_private.action_ending_receipts (
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
    cycle_id UUID NOT NULL REFERENCES public.winwin_responsibility_cycle_ends(cycle_id),
    PRIMARY KEY(account_actor_link_id,operation_key)
);
-- Restricted access log: who was shown a reason, never the reason itself.
CREATE TABLE winwin_private.action_end_reason_reads (
    read_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id UUID NOT NULL REFERENCES winwin_private.action_end_reasons(cycle_id),
    case_id UUID NOT NULL,
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    reader_identity_id UUID NOT NULL,
    reader_membership_id UUID NOT NULL,
    reader_role TEXT NOT NULL CHECK(reader_role IN ('ASSIGNEE','MANAGER')),
    authority_grant_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    read_at TIMESTAMPTZ NOT NULL,
    FOREIGN KEY(authority_grant_id,reader_identity_id,reader_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id)
);
CREATE INDEX action_end_reason_reads_cycle ON winwin_private.action_end_reason_reads(cycle_id,read_at);
DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['action_declines','action_withdrawals','action_end_reasons','action_ending_receipts','action_end_reason_reads'] LOOP
        EXECUTE format('REVOKE ALL ON winwin_private.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE winwin_private.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE winwin_private.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON winwin_private.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;

-- ------------------------------------------------- same-person reassignment
-- Only WITHDRAWN may explicitly choose the same exact assignee again. The list
-- and the direct command change together; every other rule in both stays verbatim.
DO $$ DECLARE definition TEXT; needle TEXT; BEGIN
    definition:=pg_get_functiondef('public.winwin_list_action_reassignment_candidates(uuid,uuid,uuid,uuid)'::regprocedure);
    needle:='AND (am.identity_id,am.membership_id)<>(old.assignee_identity_id,old.assignee_membership_id)';
    IF (length(definition)-length(replace(definition,needle,'')))<>length(needle) THEN RAISE EXCEPTION 'Unexpected reassignment candidate rule'; END IF;
    EXECUTE replace(definition,needle,'AND ((am.identity_id,am.membership_id)<>(old.assignee_identity_id,old.assignee_membership_id)
        OR EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends withdrawn WHERE withdrawn.cycle_id=old.cycle_id AND withdrawn.end_reason=''WITHDRAWN''))');
    definition:=pg_get_functiondef('public.winwin_reassign_ended_action(uuid,uuid,uuid,uuid,integer,uuid,uuid,uuid)'::regprocedure);
    needle:='IF (p_assignee_identity_id,p_assignee_membership_id)=(old.assignee_identity_id,old.assignee_membership_id) THEN';
    IF (length(definition)-length(replace(definition,needle,'')))<>length(needle) THEN RAISE EXCEPTION 'Unexpected reassignment command rule'; END IF;
    EXECUTE replace(definition,needle,'IF (p_assignee_identity_id,p_assignee_membership_id)=(old.assignee_identity_id,old.assignee_membership_id)
        AND NOT EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends withdrawn WHERE withdrawn.cycle_id=old.cycle_id AND withdrawn.end_reason=''WITHDRAWN'') THEN');
END $$;

-- --------------------------------------------------------------- command
CREATE FUNCTION winwin_private.end_unaccepted_action(
    p_kind TEXT,p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID,p_cycle_id UUID,
    p_expected_version INTEGER,p_category TEXT,p_detail TEXT,p_idempotency_key UUID
)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link UUID; cap TEXT; cycle public.winwin_responsibility_cycles%ROWTYPE; prior winwin_private.action_ending_receipts%ROWTYPE;
    mutation RECORD; reader RECORD; at_time TIMESTAMPTZ; digest TEXT; sequence BIGINT; kind_event TEXT;
    event_id UUID:=gen_random_uuid(); audit_id UUID:=gen_random_uuid(); correlation UUID:=gen_random_uuid();
BEGIN
    link:=winwin_private.invitation_v2_own_link(p_selected_identity_id);
    IF p_kind IS NULL OR p_kind NOT IN ('DECLINED','WITHDRAWN') OR p_case_id IS NULL OR p_action_id IS NULL OR p_cycle_id IS NULL
       OR p_expected_version IS NULL OR p_expected_version<1 OR p_idempotency_key IS NULL THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    cap:=CASE p_kind WHEN 'DECLINED' THEN 'ACTION_DECLINE' ELSE 'ACTION_REASSIGN' END;
    -- Deny outsiders before taking a Case lock; authority is proved again below.
    PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
    PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,cap,'RECORD');
    -- Case, account links, bindings, Memberships, Relationships, Grants, Action, cycle.
    PERFORM winwin_private.invitation_v2_lock(p_case_id,ARRAY[p_selected_identity_id]);
    PERFORM 1 FROM public.winwin_actions a WHERE a.action_id=p_action_id AND a.case_id=p_case_id AND a.visibility_policy='CASE_SHARED' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT c.* INTO cycle FROM public.winwin_responsibility_cycles c WHERE c.cycle_id=p_cycle_id AND c.action_id=p_action_id AND c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('action-ending:'||link::TEXT||':'||p_idempotency_key::TEXT,0));
    IF winwin_private.invitation_v2_own_link(p_selected_identity_id)<>link THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    at_time:=clock_timestamp();
    SELECT * INTO mutation FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY[cap],'RECORD',at_time);
    SELECT * INTO reader FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time);
    IF mutation.grant_id IS NULL OR reader.grant_id IS NULL OR mutation.membership_id<>reader.membership_id
       OR (p_kind='DECLINED' AND (cycle.assignee_identity_id,cycle.assignee_membership_id)<>(p_selected_identity_id,mutation.membership_id)) THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    digest:=winwin_private.request_hash(jsonb_build_object('domain','WINWIN_ACTION_ENDING/1','kind',p_kind,'identity',p_selected_identity_id,'case',p_case_id,
        'action',p_action_id,'cycle',p_cycle_id,'version',p_expected_version,'category',p_category,'detail',p_detail));
    -- Receipt after current authority and before mutable state: a lost response is recoverable.
    SELECT r.* INTO prior FROM winwin_private.action_ending_receipts r WHERE r.account_actor_link_id=link AND r.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        RETURN (SELECT jsonb_build_object('action_id',e.action_id,'cycle_id',e.cycle_id,'end_reason',e.end_reason,'ended_at',e.ended_at,'ended_after_version',e.ended_after_version)
            FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=prior.cycle_id);
    END IF;
    IF cycle.state<>'ASSIGNED' OR cycle.ended_at IS NOT NULL OR cycle.row_version<>1 OR p_expected_version<>1
       OR EXISTS(SELECT 1 FROM public.winwin_action_acceptances x WHERE x.cycle_id=p_cycle_id)
       OR EXISTS(SELECT 1 FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=p_cycle_id)
       OR EXISTS(SELECT 1 FROM public.winwin_responsibility_successors s WHERE s.predecessor_cycle_id=p_cycle_id)
       OR EXISTS(SELECT 1 FROM public.winwin_action_completions d WHERE d.action_id=p_action_id) THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    kind_event:='ACTION_'||p_kind;
    INSERT INTO public.winwin_action_transition_events(event_id,action_id,cycle_id,case_id,event_kind,actor_identity_id,actor_membership_id,correlation_id,occurred_at)
        VALUES(event_id,p_action_id,p_cycle_id,p_case_id,kind_event,p_selected_identity_id,mutation.membership_id,correlation,at_time);
    IF p_kind='DECLINED' THEN
        INSERT INTO winwin_private.action_declines(cycle_id,action_id,case_id,declined_by_identity_id,declined_by_membership_id,account_actor_link_id,authority_grant_id,authority_relationship_id,transition_event_id,ended_at)
            VALUES(p_cycle_id,p_action_id,p_case_id,p_selected_identity_id,mutation.membership_id,link,mutation.grant_id,mutation.relationship_id,event_id,at_time);
    ELSE
        INSERT INTO winwin_private.action_withdrawals(cycle_id,action_id,case_id,withdrawn_by_identity_id,withdrawn_by_membership_id,account_actor_link_id,authority_grant_id,authority_relationship_id,transition_event_id,ended_at)
            VALUES(p_cycle_id,p_action_id,p_case_id,p_selected_identity_id,mutation.membership_id,link,mutation.grant_id,mutation.relationship_id,event_id,at_time);
    END IF;
    INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,transition_event_id,declined_cycle_id,withdrawn_cycle_id)
        VALUES(p_cycle_id,p_action_id,p_case_id,p_kind,at_time,1,event_id,CASE WHEN p_kind='DECLINED' THEN p_cycle_id END,CASE WHEN p_kind='WITHDRAWN' THEN p_cycle_id END);
    INSERT INTO winwin_private.action_end_reasons(cycle_id,end_reason,category,detail) VALUES(p_cycle_id,p_kind,p_category,p_detail);
    INSERT INTO public.winwin_case_activity_counters(case_id,last_sequence) VALUES(p_case_id,1)
        ON CONFLICT(case_id) DO UPDATE SET last_sequence=public.winwin_case_activity_counters.last_sequence+1 RETURNING last_sequence INTO sequence;
    INSERT INTO public.winwin_case_activity_events(case_id,case_sequence,action_id,cycle_id,transition_event_id,occurred_at) VALUES(p_case_id,sequence,p_action_id,p_cycle_id,event_id,at_time);
    INSERT INTO public.winwin_action_audit_events(audit_id,transition_event_id,action_id,cycle_id,case_id,account_actor_link_id,actor_identity_id,actor_membership_id,correlation_id,occurred_at)
        VALUES(audit_id,event_id,p_action_id,p_cycle_id,p_case_id,link,p_selected_identity_id,mutation.membership_id,correlation,at_time);
    INSERT INTO public.winwin_action_audit_proofs(audit_id,proof_kind,grant_id,identity_id,membership_id,relationship_id,case_id) VALUES
        (audit_id,CASE p_kind WHEN 'DECLINED' THEN 'TARGET_DECLINE' ELSE 'ACTION_WITHDRAW' END,mutation.grant_id,p_selected_identity_id,mutation.membership_id,mutation.relationship_id,p_case_id),
        (audit_id,CASE p_kind WHEN 'DECLINED' THEN 'TARGET_READ' ELSE 'ACTION_READ' END,reader.grant_id,p_selected_identity_id,reader.membership_id,reader.relationship_id,p_case_id);
    INSERT INTO winwin_private.action_ending_receipts VALUES(link,p_idempotency_key,digest,p_cycle_id);
    RETURN jsonb_build_object('action_id',p_action_id,'cycle_id',p_cycle_id,'end_reason',p_kind,'ended_at',at_time,'ended_after_version',1);
END $$;

CREATE FUNCTION public.winwin_decline_action(
    p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID,p_cycle_id UUID,p_expected_version INTEGER,
    p_reason_category TEXT,p_idempotency_key UUID,p_reason_detail TEXT DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE detail TEXT:=nullif(regexp_replace(p_reason_detail,'^[\s\u00a0\u200b\u3000\ufeff]+|[\s\u00a0\u200b\u3000\ufeff]+$','','g'),''); BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF p_reason_category IS NULL OR p_reason_category NOT IN ('TIME_CONFLICT','BEYOND_ABILITY','HEALTH_OR_PERSONAL','OTHER','PREFER_NOT_TO_SAY')
       OR char_length(detail)>1000 THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    RETURN winwin_private.end_unaccepted_action('DECLINED',p_selected_identity_id,p_case_id,p_action_id,p_cycle_id,p_expected_version,p_reason_category,detail,p_idempotency_key);
END $$;

CREATE FUNCTION public.winwin_withdraw_assigned_action(
    p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID,p_cycle_id UUID,p_expected_version INTEGER,
    p_reason TEXT,p_idempotency_key UUID
)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE detail TEXT:=nullif(regexp_replace(p_reason,'^[\s\u00a0\u200b\u3000\ufeff]+|[\s\u00a0\u200b\u3000\ufeff]+$','','g'),''); BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    IF detail IS NULL OR char_length(detail)>1000 THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    RETURN winwin_private.end_unaccepted_action('WITHDRAWN',p_selected_identity_id,p_case_id,p_action_id,p_cycle_id,p_expected_version,NULL,detail,p_idempotency_key);
END $$;

-- Any current reader sees kind, actor and time. The reason keys are present only
-- for the exact assignee or a current manager; their absence says nothing about
-- whether detail was written. can_* values are hints, never authority.
CREATE FUNCTION public.winwin_get_action_ending(p_selected_identity_id UUID,p_case_id UUID,p_action_id UUID,p_cycle_id UUID)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link UUID; at_time TIMESTAMPTZ; cycle public.winwin_responsibility_cycles%ROWTYPE; ended public.winwin_responsibility_cycle_ends%ROWTYPE;
    reader RECORD; manager RECORD; decliner RECORD; is_ended BOOLEAN; open_cycle BOOLEAN; own_cycle BOOLEAN; may_read BOOLEAN;
    reason winwin_private.action_end_reasons%ROWTYPE; result JSONB;
BEGIN
    link:=winwin_private.invitation_v2_own_link(p_selected_identity_id);
    -- Deny outsiders before taking a Case lock.
    PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
    -- Every revocation takes the Case lock first. Holding it from before the authority
    -- proof until commit means a reason is returned either wholly before a revocation or
    -- not at all, including while the read log is written.
    PERFORM winwin_private.invitation_v2_lock(p_case_id,ARRAY[p_selected_identity_id]);
    IF winwin_private.invitation_v2_own_link(p_selected_identity_id)<>link THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    at_time:=clock_timestamp();
    SELECT * INTO reader FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW'],'RECORD',at_time);
    IF reader.grant_id IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT c.* INTO cycle FROM public.winwin_responsibility_cycles c JOIN public.winwin_actions a ON a.action_id=c.action_id AND a.case_id=c.case_id
        WHERE c.cycle_id=p_cycle_id AND c.action_id=p_action_id AND c.case_id=p_case_id AND a.visibility_policy='CASE_SHARED';
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT * INTO manager FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_REASSIGN'],'RECORD',at_time);
    SELECT * INTO decliner FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACTION_DECLINE'],'RECORD',at_time);
    own_cycle:=(cycle.assignee_identity_id,cycle.assignee_membership_id)=(p_selected_identity_id,reader.membership_id);
    SELECT e.* INTO ended FROM public.winwin_responsibility_cycle_ends e WHERE e.cycle_id=p_cycle_id;
    is_ended:=FOUND;
    may_read:=own_cycle OR manager.grant_id IS NOT NULL;
    open_cycle:=NOT is_ended AND cycle.ended_at IS NULL AND cycle.state='ASSIGNED' AND cycle.row_version=1
        AND NOT EXISTS(SELECT 1 FROM public.winwin_action_acceptances x WHERE x.cycle_id=p_cycle_id);
    result:=jsonb_build_object('action_id',p_action_id,'cycle_id',p_cycle_id,'ended',is_ended,
        'can_decline',open_cycle AND own_cycle AND decliner.grant_id IS NOT NULL,'can_withdraw',open_cycle AND manager.grant_id IS NOT NULL,'can_view_reason',may_read);
    IF NOT is_ended THEN RETURN result; END IF;
    result:=result||jsonb_build_object('end_reason',ended.end_reason,'ended_at',ended.ended_at,'ended_by_display_name',
        (SELECT winwin_private.action_display_name(t.actor_identity_id) FROM public.winwin_action_transition_events t WHERE t.event_id=ended.transition_event_id));
    IF may_read THEN
        SELECT r.* INTO reason FROM winwin_private.action_end_reasons r WHERE r.cycle_id=p_cycle_id;
        IF FOUND THEN
            INSERT INTO winwin_private.action_end_reason_reads(cycle_id,case_id,account_actor_link_id,reader_identity_id,reader_membership_id,reader_role,authority_grant_id,authority_relationship_id,read_at)
                SELECT p_cycle_id,p_case_id,link,p_selected_identity_id,
                    CASE WHEN own_cycle THEN reader.membership_id ELSE manager.membership_id END,CASE WHEN own_cycle THEN 'ASSIGNEE' ELSE 'MANAGER' END,
                    CASE WHEN own_cycle THEN reader.grant_id ELSE manager.grant_id END,CASE WHEN own_cycle THEN reader.relationship_id ELSE manager.relationship_id END,at_time;
        END IF;
        result:=result||jsonb_build_object('reason_category',reason.category,'reason_detail',reason.detail);
    END IF;
    RETURN result;
END $$;

REVOKE ALL ON FUNCTION winwin_private.end_unaccepted_action(TEXT,UUID,UUID,UUID,UUID,INTEGER,TEXT,TEXT,UUID),
    public.winwin_decline_action(UUID,UUID,UUID,UUID,INTEGER,TEXT,UUID,TEXT),
    public.winwin_withdraw_assigned_action(UUID,UUID,UUID,UUID,INTEGER,TEXT,UUID),
    public.winwin_get_action_ending(UUID,UUID,UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_decline_action(UUID,UUID,UUID,UUID,INTEGER,TEXT,UUID,TEXT),
    public.winwin_withdraw_assigned_action(UUID,UUID,UUID,UUID,INTEGER,TEXT,UUID),
    public.winwin_get_action_ending(UUID,UUID,UUID,UUID) TO authenticated;
COMMENT ON TABLE winwin_private.action_end_reasons IS 'Decline category/detail or withdrawal text. Never copied to events, activity, audit, receipts or whole-row projections.';
COMMENT ON FUNCTION public.winwin_decline_action(UUID,UUID,UUID,UUID,INTEGER,TEXT,UUID,TEXT) IS
    'Exact assignee ends one unaccepted cycle. Requires current ACTION_DECLINE/RECORD and RECORD_VIEW/RECORD. Does not touch access, other work or the Question.';
COMMENT ON FUNCTION public.winwin_withdraw_assigned_action(UUID,UUID,UUID,UUID,INTEGER,TEXT,UUID) IS
    'Current ACTION_REASSIGN/RECORD holder ends one unaccepted cycle. Being the original assigner grants nothing. Not an invitation withdrawal.';
COMMENT ON FUNCTION public.winwin_get_action_ending(UUID,UUID,UUID,UUID) IS
    'Current-authority projection; reason keys only for the exact current assignee Membership or a current manager, with a private read log.';
NOTIFY pgrst,'reload schema';
COMMIT;
