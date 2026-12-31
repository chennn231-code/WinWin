-- BASIC_COLLABORATOR/3 invitation layer only: preview, propose, get, list, accept, withdraw.
-- Purely additive. No V1 or V2 table, constraint, function, hash formula or row is changed.
-- Contract: docs/winwin/WINWIN_INVITATION_V3_REPLY_CONTRACT.md. QUESTION_ANSWER is granted only after explicit recipient consent.
BEGIN;

-- ---------------------------------------------------------------- evidence
CREATE TABLE winwin_private.invitation_v3_previews (
    preview_id UUID PRIMARY KEY,
    case_id UUID NOT NULL REFERENCES public.winwin_cases(case_id),
    account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    proposer_identity_id UUID NOT NULL,
    proposer_membership_id UUID NOT NULL,
    authority_relationship_id UUID NOT NULL,
    authority_grant_id UUID NOT NULL,
    recipient_identity_id UUID NOT NULL REFERENCES public.winwin_identities(identity_id),
    intent TEXT NOT NULL CHECK (intent IN ('NEW_COLLABORATOR','UPGRADE')),
    target_membership_id UUID,
    source_invitation_id UUID,
    source_profile_version INTEGER CHECK(source_profile_version IN (1,2)),
    source_relationship_id UUID,
    source_grant_id UUID,
    previewed_at TIMESTAMPTZ NOT NULL CHECK (isfinite(previewed_at)),
    preview_expires_at TIMESTAMPTZ NOT NULL,
    valid_from TIMESTAMPTZ NOT NULL,
    valid_until TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    terms JSONB NOT NULL,
    terms_hash TEXT NOT NULL CHECK (terms_hash ~ '^[0-9a-f]{64}$'),
    UNIQUE (preview_id,account_actor_link_id,proposer_identity_id),
    UNIQUE (preview_id,case_id,recipient_identity_id),
    FOREIGN KEY (authority_grant_id,proposer_identity_id,proposer_membership_id,authority_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    FOREIGN KEY (source_grant_id,recipient_identity_id,target_membership_id,source_relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    CHECK (proposer_identity_id<>recipient_identity_id),
    CHECK (num_nonnulls(target_membership_id,source_invitation_id,source_relationship_id,source_grant_id,source_profile_version)
        = CASE intent WHEN 'UPGRADE' THEN 5 ELSE 0 END),
    CHECK (preview_expires_at=previewed_at+interval '15 minutes'),
    CHECK (valid_from=previewed_at AND valid_until>valid_from AND expires_at>valid_from AND expires_at<=valid_until),
    CHECK (valid_until<=valid_from+interval '2160 hours' AND expires_at<=valid_from+interval '168 hours'),
    CHECK (terms->>'profile_id'='BASIC_COLLABORATOR' AND terms->'profile_version'='3'::jsonb)
);

CREATE TABLE winwin_private.invitation_v3_proposals (
    invitation_id UUID PRIMARY KEY,
    preview_id UUID NOT NULL UNIQUE,
    account_actor_link_id UUID NOT NULL,
    proposer_identity_id UUID NOT NULL,
    operation_key UUID NOT NULL,
    proposed_at TIMESTAMPTZ NOT NULL CHECK (isfinite(proposed_at)),
    request_hash TEXT NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    proposal_hash TEXT NOT NULL CHECK (proposal_hash ~ '^[0-9a-f]{64}$'),
    UNIQUE (account_actor_link_id,proposer_identity_id,operation_key),
    UNIQUE (invitation_id,preview_id),
    FOREIGN KEY (preview_id,account_actor_link_id,proposer_identity_id)
        REFERENCES winwin_private.invitation_v3_previews(preview_id,account_actor_link_id,proposer_identity_id)
);

-- One terminal outcome per invitation: accept and withdraw exclude each other structurally.
CREATE TABLE winwin_private.invitation_v3_outcomes (
    invitation_id UUID PRIMARY KEY REFERENCES winwin_private.invitation_v3_proposals(invitation_id),
    outcome TEXT NOT NULL CHECK (outcome IN ('ACCEPTED','WITHDRAWN')),
    actor_identity_id UUID NOT NULL REFERENCES public.winwin_identities(identity_id),
    actor_account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    occurred_at TIMESTAMPTZ NOT NULL CHECK (isfinite(occurred_at)),
    UNIQUE (invitation_id,outcome)
);

CREATE TABLE winwin_private.invitation_v3_formations (
    invitation_id UUID PRIMARY KEY,
    preview_id UUID NOT NULL,
    outcome TEXT NOT NULL DEFAULT 'ACCEPTED' CHECK (outcome='ACCEPTED'),
    case_id UUID NOT NULL,
    recipient_identity_id UUID NOT NULL,
    recipient_account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
    recipient_actor_reference_id UUID NOT NULL REFERENCES public.winwin_actor_references(actor_reference_id),
    recipient_identity_actor_binding_id UUID NOT NULL REFERENCES public.winwin_identity_actor_bindings(identity_actor_binding_id),
    membership_id UUID NOT NULL,
    relationship_id UUID NOT NULL UNIQUE,
    grant_id UUID NOT NULL UNIQUE,
    membership_created BOOLEAN NOT NULL,
    issued_membership_id UUID REFERENCES public.winwin_membership_issuances(membership_id),
    accepted_at TIMESTAMPTZ NOT NULL CHECK (isfinite(accepted_at)),
    FOREIGN KEY (invitation_id,outcome) REFERENCES winwin_private.invitation_v3_outcomes(invitation_id,outcome),
    FOREIGN KEY (invitation_id,preview_id) REFERENCES winwin_private.invitation_v3_proposals(invitation_id,preview_id),
    FOREIGN KEY (preview_id,case_id,recipient_identity_id)
        REFERENCES winwin_private.invitation_v3_previews(preview_id,case_id,recipient_identity_id),
    FOREIGN KEY (grant_id,recipient_identity_id,membership_id,relationship_id,case_id)
        REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id),
    CHECK (issued_membership_id IS NOT DISTINCT FROM CASE WHEN membership_created THEN membership_id END)
);
CREATE INDEX invitation_v3_previews_recipient ON winwin_private.invitation_v3_previews(recipient_identity_id);
CREATE INDEX invitation_v3_previews_case ON winwin_private.invitation_v3_previews(case_id,proposer_identity_id);
CREATE INDEX invitation_v3_formations_membership ON winwin_private.invitation_v3_formations(membership_id);

DO $$ DECLARE t TEXT; BEGIN
    FOREACH t IN ARRAY ARRAY['invitation_v3_previews','invitation_v3_proposals','invitation_v3_outcomes','invitation_v3_formations'] LOOP
        EXECUTE format('REVOKE ALL ON winwin_private.%I FROM PUBLIC,anon,authenticated,service_role',t);
        EXECUTE format('ALTER TABLE winwin_private.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE winwin_private.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON winwin_private.%I FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change()','trg_'||t||'_immutable',t);
    END LOOP;
END $$;

-- ------------------------------------------------------- fixed V3 profile
CREATE FUNCTION winwin_private.basic_collaborator_profile_v3()
RETURNS JSONB LANGUAGE SQL IMMUTABLE PARALLEL SAFE SECURITY DEFINER SET search_path='' AS $$
    SELECT definition || jsonb_build_object('expansion_hash',winwin_private.request_hash(definition))
    FROM (SELECT '{"profile_id":"BASIC_COLLABORATOR","profile_version":3,"capability_scope_tuples":[{"capability":"ACTION_ACCEPT","scope":"RECORD"},{"capability":"ACTION_COMPLETE","scope":"RECORD"},{"capability":"ACTION_DECLINE","scope":"RECORD"},{"capability":"ACTION_START","scope":"RECORD"},{"capability":"QUESTION_ANSWER","scope":"RECORD"},{"capability":"RECORD_VIEW","scope":"RECORD"}]}'::jsonb AS definition) fixed
$$;

CREATE FUNCTION winwin_private.invitation_v3_time(p_at TIMESTAMPTZ)
RETURNS TEXT LANGUAGE SQL STABLE SET search_path='' AS $$
    SELECT to_char(p_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
$$;

-- Pure structural validator. Accepts only the exact canonical document: unlike V1
-- nothing is normalized, so a reordered tuple or trimmed microsecond is rejected.
CREATE FUNCTION winwin_private.validate_basic_collaborator_terms_v3(
    p_case_id UUID,p_recipient_identity_id UUID,p_terms JSONB
)
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    keys TEXT[]:=ARRAY['capability_scope_tuples','case_id','expansion_hash','expires_at','intent','profile_id','profile_version','purpose','recipient_identity_id','relationship_type','source_grant_id','source_invitation_id','source_profile_version','source_relationship_id','target_membership_id','valid_from','valid_until'];
    source_keys TEXT[]:=ARRAY['source_grant_id','source_invitation_id','source_relationship_id','target_membership_id'];
    actual TEXT[];
    field TEXT;
    starts TIMESTAMPTZ; ends TIMESTAMPTZ; expiry TIMESTAMPTZ;
BEGIN
    IF p_case_id IS NULL OR p_recipient_identity_id IS NULL OR jsonb_typeof(p_terms) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    SELECT array_agg(k ORDER BY k COLLATE "C") INTO actual FROM jsonb_object_keys(p_terms) k;
    IF actual IS DISTINCT FROM keys
       OR NOT p_terms @> winwin_private.basic_collaborator_profile_v3()
       OR p_terms->'capability_scope_tuples' IS DISTINCT FROM winwin_private.basic_collaborator_profile_v3()->'capability_scope_tuples'
       OR p_terms->'case_id' IS DISTINCT FROM to_jsonb(p_case_id::TEXT)
       OR p_terms->'recipient_identity_id' IS DISTINCT FROM to_jsonb(p_recipient_identity_id::TEXT) THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    FOREACH field IN ARRAY ARRAY['intent','relationship_type','purpose','valid_from','valid_until','expires_at'] LOOP
        IF jsonb_typeof(p_terms->field)<>'string' THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    END LOOP;
    IF p_terms->>'intent' NOT IN ('NEW_COLLABORATOR','UPGRADE')
       OR p_terms->>'relationship_type' NOT IN ('FAMILY','PROFESSIONAL_SERVICE','OTHER')
       OR p_terms->>'purpose'<>btrim(p_terms->>'purpose') OR char_length(p_terms->>'purpose') NOT BETWEEN 1 AND 500 THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    IF (p_terms->>'intent'='NEW_COLLABORATOR' AND p_terms->'source_profile_version'<>'null'::jsonb) OR (p_terms->>'intent'='UPGRADE' AND p_terms->'source_profile_version' NOT IN ('1'::jsonb,'2'::jsonb)) THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    FOREACH field IN ARRAY source_keys LOOP
        IF p_terms->>'intent'='NEW_COLLABORATOR' THEN
            IF p_terms->field<>'null'::jsonb THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
        ELSIF jsonb_typeof(p_terms->field)<>'string'
           OR p_terms->>field !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    END LOOP;
    FOREACH field IN ARRAY ARRAY['valid_from','valid_until','expires_at'] LOOP
        IF p_terms->>field !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{6}Z$' THEN
            RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    END LOOP;
    BEGIN
        starts:=(p_terms->>'valid_from')::timestamptz;
        ends:=(p_terms->>'valid_until')::timestamptz;
        expiry:=(p_terms->>'expires_at')::timestamptz;
    EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END;
    IF winwin_private.invitation_v3_time(starts)<>p_terms->>'valid_from'
       OR winwin_private.invitation_v3_time(ends)<>p_terms->>'valid_until'
       OR winwin_private.invitation_v3_time(expiry)<>p_terms->>'expires_at'
       OR ends<=starts OR expiry<=starts OR expiry>ends
       OR ends>starts+interval '2160 hours' OR expiry>starts+interval '168 hours' THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    RETURN winwin_private.request_hash(jsonb_build_object('domain','WINWIN_INVITATION_V3/TERMS','terms',p_terms));
END $$;

CREATE FUNCTION winwin_private.invitation_v3_source(p_invitation_id UUID)
RETURNS TABLE(invitation_id UUID,case_id UUID,recipient_identity_id UUID,membership_id UUID,relationship_id UUID,grant_id UUID,source_profile_version INTEGER)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH sources AS (
  SELECT f.invitation_id,f.case_id,f.recipient_identity_id,f.membership_id,f.relationship_id,f.grant_id,1 AS source_profile_version
  FROM public.winwin_invitation_formations f JOIN public.winwin_invitation_proposals p USING(invitation_id)
  WHERE f.invitation_id=p_invitation_id AND p.terms->>'profile_id'='BASIC_COLLABORATOR' AND p.terms->'profile_version'='1'::jsonb
  UNION ALL
  SELECT f.invitation_id,f.case_id,f.recipient_identity_id,f.membership_id,f.relationship_id,f.grant_id,2
  FROM winwin_private.invitation_v2_formations f JOIN winwin_private.invitation_v2_previews p USING(preview_id)
  WHERE f.invitation_id=p_invitation_id AND p.terms->>'profile_id'='BASIC_COLLABORATOR' AND p.terms->'profile_version'='2'::jsonb
 ) SELECT * FROM sources WHERE (SELECT count(*) FROM sources)=1
$$;

-- ------------------------------------------------------- private proofs
-- Exact path only; never falls back to another Grant.
CREATE FUNCTION winwin_private.invitation_v3_exact_path(
    p_identity_id UUID,p_case_id UUID,p_membership_id UUID,p_relationship_id UUID,p_grant_id UUID,
    p_capabilities TEXT[],p_scope TEXT,p_at TIMESTAMPTZ
)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT EXISTS(
        SELECT 1 FROM public.winwin_active_memberships am
        JOIN public.winwin_case_memberships m ON (m.membership_id,m.identity_id,m.case_id)=(am.membership_id,am.identity_id,am.case_id)
        JOIN public.winwin_case_relationships r ON (r.membership_id,r.identity_id,r.case_id)=(m.membership_id,m.identity_id,m.case_id)
        JOIN public.winwin_grants g ON (g.relationship_id,g.membership_id,g.grantee_identity_id,g.case_id)=(r.relationship_id,r.membership_id,r.identity_id,r.case_id)
        WHERE m.identity_id=p_identity_id AND m.case_id=p_case_id AND m.membership_id=p_membership_id
          AND r.relationship_id=p_relationship_id AND g.grant_id=p_grant_id
          AND cardinality(p_capabilities)>0
          AND m.valid_from<=p_at AND (m.valid_until IS NULL OR p_at<m.valid_until)
          AND r.valid_from<=p_at AND (r.valid_until IS NULL OR p_at<r.valid_until)
          AND g.valid_from<=p_at AND (g.valid_until IS NULL OR p_at<g.valid_until)
          AND (SELECT e.event_type='ACTIVATED' FROM public.winwin_relationship_lifecycle_events e WHERE e.relationship_id=r.relationship_id ORDER BY e.event_order DESC LIMIT 1)
          AND (SELECT e.event_type='ACTIVATED' FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id=g.grant_id ORDER BY e.event_order DESC LIMIT 1)
          AND EXISTS(SELECT 1 FROM public.winwin_grant_scopes s WHERE s.grant_id=g.grant_id AND s.scope_key=p_scope)
          AND NOT EXISTS(SELECT 1 FROM unnest(p_capabilities) wanted(capability)
              WHERE NOT EXISTS(SELECT 1 FROM public.winwin_grant_capabilities c WHERE c.grant_id=g.grant_id AND c.capability_key=wanted.capability)))
$$;

-- Live, confirmed account for an exact Identity; optionally one exact link generation.
CREATE FUNCTION winwin_private.invitation_v3_identity_ready(p_identity_id UUID,p_link_id UUID,p_at TIMESTAMPTZ)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT EXISTS(SELECT 1 FROM public.winwin_identity_actor_bindings b
        JOIN public.winwin_account_actor_links l ON l.actor_reference_id=b.actor_reference_id AND l.provider_key='SUPABASE'
        JOIN auth.users u ON u.id::TEXT=l.provider_subject_id
        WHERE b.identity_id=p_identity_id AND b.effective_at<=p_at AND b.ended_at IS NULL
          AND (p_link_id IS NULL OR l.account_actor_link_id=p_link_id) AND l.effective_at<=p_at AND l.ended_at IS NULL
          AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=p_at))
$$;

-- Returns the caller's current account-link generation after the Core identity gate.
CREATE FUNCTION winwin_private.invitation_v3_own_link(p_selected_identity_id UUID)
RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE own JSONB; link UUID; BEGIN
    IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
    own:=public.winwin_get_own_identity();
    IF own->>'status'<>'READY' OR (own->>'identity_id')::UUID IS DISTINCT FROM p_selected_identity_id THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT l.account_actor_link_id INTO link FROM public.winwin_account_actor_links l
        WHERE l.provider_key='SUPABASE' AND l.provider_subject_id=(SELECT auth.uid())::TEXT
          AND l.effective_at<=clock_timestamp() AND l.ended_at IS NULL;
    IF link IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    RETURN link;
END $$;

-- Same Case-first order as V1 invitation, revocation and Action commands.
CREATE FUNCTION winwin_private.invitation_v3_lock(p_case_id UUID,p_identities UUID[])
RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$ BEGIN
    PERFORM 1 FROM public.winwin_cases c WHERE c.case_id=p_case_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM 1 FROM public.winwin_account_actor_links l WHERE EXISTS(SELECT 1 FROM public.winwin_identity_actor_bindings b
        WHERE b.identity_id=ANY(p_identities) AND b.actor_reference_id=l.actor_reference_id) ORDER BY l.account_actor_link_id FOR SHARE;
    PERFORM 1 FROM public.winwin_identity_actor_bindings b WHERE b.identity_id=ANY(p_identities) ORDER BY b.identity_actor_binding_id FOR SHARE;
    PERFORM 1 FROM public.winwin_case_memberships m WHERE m.case_id=p_case_id ORDER BY m.membership_id FOR UPDATE;
    PERFORM 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_case_id ORDER BY r.relationship_id FOR SHARE;
    PERFORM 1 FROM public.winwin_grants g WHERE g.case_id=p_case_id ORDER BY g.grant_id FOR SHARE;
END $$;

CREATE FUNCTION winwin_private.invitation_v3_request_hash(
    p_preview winwin_private.invitation_v3_previews,p_terms JSONB
)
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT winwin_private.request_hash(jsonb_build_object('domain','WINWIN_INVITATION_V3/REQUEST','preview_id',(p_preview).preview_id,
        'case_id',(p_preview).case_id,'proposer_identity_id',(p_preview).proposer_identity_id,'recipient_identity_id',(p_preview).recipient_identity_id,
        'intent',(p_preview).intent,'target_membership_id',(p_preview).target_membership_id,'source_invitation_id',(p_preview).source_invitation_id,
        'authority_grant_id',(p_preview).authority_grant_id,'terms',p_terms))
$$;

CREATE FUNCTION winwin_private.invitation_v3_proposal_hash(
    p_preview winwin_private.invitation_v3_previews,p_invitation_id UUID,p_proposed_at TIMESTAMPTZ
)
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT winwin_private.request_hash(jsonb_build_object('domain','WINWIN_INVITATION_V3/PROPOSAL','invitation_id',p_invitation_id,
        'proposed_at',winwin_private.invitation_v3_time(p_proposed_at),'preview_id',(p_preview).preview_id,
        'previewed_at',winwin_private.invitation_v3_time((p_preview).previewed_at),
        'account_actor_link_id',(p_preview).account_actor_link_id,'proposer_identity_id',(p_preview).proposer_identity_id,
        'proposer_membership_id',(p_preview).proposer_membership_id,'authority_relationship_id',(p_preview).authority_relationship_id,
        'authority_grant_id',(p_preview).authority_grant_id,'intent',(p_preview).intent,
        'target_membership_id',(p_preview).target_membership_id,'source_invitation_id',(p_preview).source_invitation_id,
        'source_relationship_id',(p_preview).source_relationship_id,'source_grant_id',(p_preview).source_grant_id,
        'terms',(p_preview).terms,'terms_hash',(p_preview).terms_hash))
$$;

-- Exact proposer: same account-link generation and the one Grant chosen at preview.
CREATE FUNCTION winwin_private.invitation_v3_require_proposer(p_preview winwin_private.invitation_v3_previews,p_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
    IF NOT winwin_private.invitation_v3_identity_ready(p_preview.proposer_identity_id,p_preview.account_actor_link_id,p_at)
       OR NOT winwin_private.invitation_v3_exact_path(p_preview.proposer_identity_id,p_preview.case_id,p_preview.proposer_membership_id,
            p_preview.authority_relationship_id,p_preview.authority_grant_id,ARRAY['ACCESS_INVITE'],'CASE',p_at) THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
END $$;

-- The one V3 eligibility core used by preview, propose and accept. It only accepts
-- or rejects: it never shortens terms, rebinds a Membership or converts the intent.
CREATE FUNCTION winwin_private.invitation_v3_assert_current(p_preview winwin_private.invitation_v3_previews,p_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE floor_time TIMESTAMPTZ; ceiling TIMESTAMPTZ; member public.winwin_case_memberships%ROWTYPE; has_member BOOLEAN; BEGIN
    PERFORM winwin_private.invitation_v3_require_proposer(p_preview,p_at);
    IF NOT winwin_private.invitation_v3_identity_ready(p_preview.recipient_identity_id,NULL,p_at)
       OR EXISTS(SELECT 1 FROM public.winwin_identity_actor_bindings a JOIN public.winwin_identity_actor_bindings b USING(actor_reference_id)
            WHERE a.identity_id=p_preview.proposer_identity_id AND b.identity_id=p_preview.recipient_identity_id
              AND a.ended_at IS NULL AND b.ended_at IS NULL) THEN
        RAISE EXCEPTION 'WINWIN_RECIPIENT_NOT_READY'; END IF;
    IF winwin_private.validate_basic_collaborator_terms_v3(p_preview.case_id,p_preview.recipient_identity_id,p_preview.terms)<>p_preview.terms_hash
       OR p_preview.terms->>'intent'<>p_preview.intent
       OR p_preview.terms->>'target_membership_id' IS DISTINCT FROM p_preview.target_membership_id::TEXT
       OR p_preview.terms->>'source_invitation_id' IS DISTINCT FROM p_preview.source_invitation_id::TEXT
       OR p_preview.terms->>'source_profile_version' IS DISTINCT FROM p_preview.source_profile_version::TEXT
       OR p_preview.terms->>'source_relationship_id' IS DISTINCT FROM p_preview.source_relationship_id::TEXT
       OR p_preview.terms->>'source_grant_id' IS DISTINCT FROM p_preview.source_grant_id::TEXT
       OR p_preview.terms->>'valid_from'<>winwin_private.invitation_v3_time(p_preview.valid_from)
       OR p_preview.terms->>'valid_until'<>winwin_private.invitation_v3_time(p_preview.valid_until)
       OR p_preview.terms->>'expires_at'<>winwin_private.invitation_v3_time(p_preview.expires_at) THEN
        RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    IF p_preview.valid_from>p_at OR p_preview.expires_at<=p_at OR p_preview.valid_until<=p_at THEN
        RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    SELECT greatest(m.valid_from,r.valid_from,g.valid_from),least(m.valid_until,r.valid_until,g.valid_until) INTO STRICT floor_time,ceiling
        FROM public.winwin_grants g JOIN public.winwin_case_memberships m ON m.membership_id=g.membership_id
        JOIN public.winwin_case_relationships r ON r.relationship_id=g.relationship_id WHERE g.grant_id=p_preview.authority_grant_id;
    IF p_preview.valid_from<floor_time OR p_preview.valid_until>ceiling THEN RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;

    SELECT m.* INTO member FROM public.winwin_active_memberships am JOIN public.winwin_case_memberships m ON m.membership_id=am.membership_id
        WHERE am.identity_id=p_preview.recipient_identity_id AND am.case_id=p_preview.case_id
          AND m.valid_from<=p_at AND (m.valid_until IS NULL OR p_at<m.valid_until);
    has_member:=FOUND;
    IF p_preview.intent='NEW_COLLABORATOR' THEN
        IF has_member THEN RAISE EXCEPTION 'WINWIN_MEMBERSHIP_CONFLICT'; END IF;
        IF EXISTS(SELECT 1 FROM public.winwin_case_memberships m WHERE m.identity_id=p_preview.recipient_identity_id AND m.case_id=p_preview.case_id
            AND (m.valid_until IS NULL OR p_at<m.valid_until)
            AND (SELECT e.event_type FROM public.winwin_membership_lifecycle_events e WHERE e.membership_id=m.membership_id ORDER BY e.event_order DESC LIMIT 1)
                IN ('WAITING_START','SUSPENDED')) THEN RAISE EXCEPTION 'WINWIN_PENDING_MEMBERSHIP_CONFLICT'; END IF;
        -- Stopping collaboration also defeats every V3 invitation prepared before the stop.
        IF EXISTS(SELECT 1 FROM public.winwin_membership_lifecycle_events e WHERE e.identity_id=p_preview.recipient_identity_id
            AND e.case_id=p_preview.case_id AND e.event_type<>'WAITING_START' AND e.event_type<>'ACTIVATED' AND e.occurred_at>=p_preview.previewed_at) THEN
            RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    ELSE
        IF NOT has_member OR member.membership_id<>p_preview.target_membership_id THEN RAISE EXCEPTION 'WINWIN_MEMBERSHIP_CONFLICT'; END IF;
        IF p_preview.valid_from<member.valid_from OR p_preview.valid_until>member.valid_until THEN
            RAISE EXCEPTION 'WINWIN_MEMBERSHIP_PERIOD_CONFLICT'; END IF;
        IF NOT EXISTS(SELECT 1 FROM winwin_private.invitation_v3_source(p_preview.source_invitation_id) f
                JOIN public.winwin_case_relationships r ON r.relationship_id=f.relationship_id
                JOIN public.winwin_grants g ON g.grant_id=f.grant_id
                WHERE f.invitation_id=p_preview.source_invitation_id AND f.case_id=p_preview.case_id
                  AND f.recipient_identity_id=p_preview.recipient_identity_id AND f.membership_id=p_preview.target_membership_id
                  AND f.relationship_id=p_preview.source_relationship_id AND f.grant_id=p_preview.source_grant_id
                  AND f.source_profile_version=p_preview.source_profile_version
                  AND r.relationship_type=p_preview.terms->>'relationship_type' AND r.service_purpose=p_preview.terms->>'purpose'
                  AND p_preview.valid_until=least(member.valid_until,r.valid_until,g.valid_until))
           OR NOT winwin_private.invitation_v3_exact_path(p_preview.recipient_identity_id,p_preview.case_id,p_preview.target_membership_id,
                p_preview.source_relationship_id,p_preview.source_grant_id,
                CASE p_preview.source_profile_version WHEN 2 THEN ARRAY['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','RECORD_VIEW'] ELSE ARRAY['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_START','RECORD_VIEW'] END,'RECORD',p_at) THEN
            RAISE EXCEPTION 'WINWIN_UPGRADE_SOURCE_NOT_ELIGIBLE'; END IF;
        -- At most one V3 per exact Membership whatever its purpose. A suspended V3
        -- still counts; a terminated or elapsed V3 does not block fresh consent.
        IF EXISTS(SELECT 1 FROM winwin_private.invitation_v3_formations f JOIN public.winwin_grants g USING(grant_id)
                WHERE f.membership_id=p_preview.target_membership_id AND (g.valid_until IS NULL OR p_at<g.valid_until)
                  AND (SELECT e.event_type FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id=f.grant_id ORDER BY e.event_order DESC LIMIT 1) IN ('ACTIVATED','SUSPENDED')
                  AND (SELECT e.event_type FROM public.winwin_relationship_lifecycle_events e WHERE e.relationship_id=f.relationship_id ORDER BY e.event_order DESC LIMIT 1) IN ('ACTIVATED','SUSPENDED')) THEN
            RAISE EXCEPTION 'WINWIN_FORMATION_CONFLICT'; END IF;
        -- An invitation prepared before a V3 was withdrawn is not fresh consent.
        IF EXISTS(SELECT 1 FROM winwin_private.invitation_v3_formations f WHERE f.membership_id=p_preview.target_membership_id AND (
                EXISTS(SELECT 1 FROM public.winwin_grant_lifecycle_events e WHERE e.grant_id=f.grant_id AND e.event_type<>'ACTIVATED' AND e.occurred_at>=p_preview.previewed_at)
                OR EXISTS(SELECT 1 FROM public.winwin_relationship_lifecycle_events e WHERE e.relationship_id=f.relationship_id AND e.event_type<>'ACTIVATED' AND e.occurred_at>=p_preview.previewed_at))) THEN
            RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    END IF;
    -- Overlapping equivalent context that did not come from an invitation stays closed.
    IF EXISTS(SELECT 1 FROM public.winwin_case_relationships r WHERE r.case_id=p_preview.case_id AND r.identity_id=p_preview.recipient_identity_id
          AND r.relationship_type=p_preview.terms->>'relationship_type' AND r.service_purpose=p_preview.terms->>'purpose'
          AND tstzrange(r.valid_from,r.valid_until,'[)') && tstzrange(p_preview.valid_from,p_preview.valid_until,'[)')
          AND NOT EXISTS(SELECT 1 FROM public.winwin_invitation_formations f WHERE f.relationship_id=r.relationship_id)
          AND NOT EXISTS(SELECT 1 FROM winwin_private.invitation_v2_formations f WHERE f.relationship_id=r.relationship_id)
          AND NOT EXISTS(SELECT 1 FROM winwin_private.invitation_v3_formations f WHERE f.relationship_id=r.relationship_id)) THEN
        RAISE EXCEPTION 'WINWIN_FORMATION_CONFLICT'; END IF;
END $$;

CREATE FUNCTION winwin_private.invitation_v3_status(p_invitation_id UUID,p_expires_at TIMESTAMPTZ,p_at TIMESTAMPTZ)
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT coalesce((SELECT o.outcome FROM winwin_private.invitation_v3_outcomes o WHERE o.invitation_id=p_invitation_id),
        CASE WHEN p_expires_at<=p_at THEN 'EXPIRED' ELSE 'PENDING' END)
$$;

-- Current authority from the live path, never inferred from the formation receipt.
CREATE FUNCTION winwin_private.invitation_v3_is_effective(p_invitation_id UUID,p_at TIMESTAMPTZ)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
    SELECT EXISTS(SELECT 1 FROM winwin_private.invitation_v3_formations f WHERE f.invitation_id=p_invitation_id
        AND winwin_private.invitation_v3_exact_path(f.recipient_identity_id,f.case_id,f.membership_id,f.relationship_id,f.grant_id,
            ARRAY['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','QUESTION_ANSWER','RECORD_VIEW'],'RECORD',p_at))
$$;

-- ------------------------------------------------------------ public RPCs
CREATE FUNCTION public.winwin_preview_invitation_v3(
    p_selected_identity_id UUID,p_case_id UUID,p_intent TEXT,
    p_recipient_email TEXT DEFAULT NULL,p_target_membership_id UUID DEFAULT NULL,p_source_invitation_id UUID DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link UUID; at_time TIMESTAMPTZ; authority RECORD; ceiling TIMESTAMPTZ; member_end TIMESTAMPTZ;
    target UUID; source_recipient UUID; source_relationship UUID; source_grant UUID; source_version INTEGER; kind TEXT:='OTHER'; purpose TEXT:='照顧紀錄與工作協作';
    p winwin_private.invitation_v3_previews%ROWTYPE;
BEGIN
    link:=winwin_private.invitation_v3_own_link(p_selected_identity_id);
    IF p_case_id IS NULL OR p_intent IS NULL OR p_intent NOT IN ('NEW_COLLABORATOR','UPGRADE')
       OR (p_intent='NEW_COLLABORATOR' AND (nullif(btrim(p_recipient_email),'') IS NULL OR num_nonnulls(p_target_membership_id,p_source_invitation_id)<>0))
       OR (p_intent='UPGRADE' AND (p_recipient_email IS NOT NULL OR num_nonnulls(p_target_membership_id,p_source_invitation_id)<>2)) THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    -- Prove authority before any target lookup or Case lock.
    IF NOT EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',clock_timestamp())) THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    IF p_intent='NEW_COLLABORATOR' THEN
        SELECT CASE WHEN count(*)=1 THEN min(b.identity_id::TEXT)::UUID END INTO target FROM auth.users u
            JOIN public.winwin_account_actor_links l ON l.provider_subject_id=u.id::TEXT AND l.provider_key='SUPABASE' AND l.ended_at IS NULL
            JOIN public.winwin_identity_actor_bindings b ON b.actor_reference_id=l.actor_reference_id AND b.ended_at IS NULL
            WHERE lower(u.email)=lower(btrim(p_recipient_email)) AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL;
    ELSE
        SELECT f.recipient_identity_id,f.relationship_id,f.grant_id,f.source_profile_version INTO source_recipient,source_relationship,source_grant,source_version FROM winwin_private.invitation_v3_source(p_source_invitation_id) f WHERE f.invitation_id=p_source_invitation_id
            AND f.case_id=p_case_id AND f.membership_id=p_target_membership_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_UPGRADE_SOURCE_NOT_ELIGIBLE'; END IF;
        target:=source_recipient;
        SELECT r.relationship_type,r.service_purpose INTO STRICT kind,purpose FROM public.winwin_case_relationships r WHERE r.relationship_id=source_relationship;
        SELECT least(m.valid_until,r.valid_until,g.valid_until) INTO STRICT member_end FROM public.winwin_case_memberships m JOIN public.winwin_case_relationships r ON r.relationship_id=source_relationship JOIN public.winwin_grants g ON g.grant_id=source_grant WHERE m.membership_id=p_target_membership_id;
    END IF;
    IF target IS NULL OR target=p_selected_identity_id THEN RAISE EXCEPTION 'WINWIN_RECIPIENT_NOT_READY'; END IF;
    PERFORM winwin_private.invitation_v3_lock(p_case_id,ARRAY[p_selected_identity_id,target]);
    link:=winwin_private.invitation_v3_own_link(p_selected_identity_id);
    at_time:=clock_timestamp();
    SELECT * INTO authority FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',at_time);
    IF authority.grant_id IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT least(m.valid_until,r.valid_until,g.valid_until) INTO STRICT ceiling FROM public.winwin_grants g
        JOIN public.winwin_case_memberships m ON m.membership_id=g.membership_id
        JOIN public.winwin_case_relationships r ON r.relationship_id=g.relationship_id WHERE g.grant_id=authority.grant_id;
    p.preview_id:=gen_random_uuid(); p.case_id:=p_case_id; p.account_actor_link_id:=link;
    p.proposer_identity_id:=p_selected_identity_id; p.proposer_membership_id:=authority.membership_id;
    p.authority_relationship_id:=authority.relationship_id; p.authority_grant_id:=authority.grant_id;
    p.recipient_identity_id:=target; p.intent:=p_intent; p.target_membership_id:=p_target_membership_id;
    p.source_invitation_id:=p_source_invitation_id; p.source_profile_version:=source_version; p.source_relationship_id:=source_relationship; p.source_grant_id:=source_grant;
    p.previewed_at:=at_time; p.preview_expires_at:=at_time+interval '15 minutes'; p.valid_from:=at_time;
    p.valid_until:=CASE p_intent WHEN 'UPGRADE' THEN member_end ELSE least(at_time+interval '2160 hours',ceiling) END;
    p.expires_at:=least(at_time+interval '168 hours',p.valid_until);
    IF p.valid_until<=at_time THEN
        IF p_intent='UPGRADE' THEN RAISE EXCEPTION 'WINWIN_MEMBERSHIP_CONFLICT'; END IF;
        RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    p.terms:=winwin_private.basic_collaborator_profile_v3()||jsonb_build_object('case_id',p_case_id,'recipient_identity_id',target,
        'intent',p_intent,'target_membership_id',p.target_membership_id,'source_invitation_id',p.source_invitation_id,
        'source_profile_version',p.source_profile_version,'source_relationship_id',p.source_relationship_id,'source_grant_id',p.source_grant_id,
        'relationship_type',kind,'purpose',purpose,'valid_from',winwin_private.invitation_v3_time(p.valid_from),
        'valid_until',winwin_private.invitation_v3_time(p.valid_until),'expires_at',winwin_private.invitation_v3_time(p.expires_at));
    p.terms_hash:=winwin_private.validate_basic_collaborator_terms_v3(p_case_id,target,p.terms);
    PERFORM winwin_private.invitation_v3_assert_current(p,at_time);
    INSERT INTO winwin_private.invitation_v3_previews SELECT p.*;
    RETURN jsonb_build_object('preview_id',p.preview_id,'intent',p.intent,'authority_grant_id',p.authority_grant_id,
        'previewed_at',winwin_private.invitation_v3_time(p.previewed_at),'preview_expires_at',winwin_private.invitation_v3_time(p.preview_expires_at),
        'terms',p.terms,'terms_hash',p.terms_hash);
END $$;

CREATE FUNCTION public.winwin_propose_invitation_v3(
    p_selected_identity_id UUID,p_case_id UUID,p_preview_id UUID,p_terms JSONB,p_idempotency_key UUID
)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    link UUID; at_time TIMESTAMPTZ; p winwin_private.invitation_v3_previews%ROWTYPE;
    prior winwin_private.invitation_v3_proposals%ROWTYPE; digest TEXT; new_id UUID:=gen_random_uuid(); evidence TEXT;
BEGIN
    link:=winwin_private.invitation_v3_own_link(p_selected_identity_id);
    IF p_case_id IS NULL OR p_preview_id IS NULL OR p_idempotency_key IS NULL
       OR jsonb_typeof(p_terms) IS DISTINCT FROM 'object' OR octet_length(p_terms::TEXT)>16384 THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    SELECT x.* INTO p FROM winwin_private.invitation_v3_previews x WHERE x.preview_id=p_preview_id AND x.case_id=p_case_id
        AND x.proposer_identity_id=p_selected_identity_id AND x.account_actor_link_id=link;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM winwin_private.invitation_v3_lock(p_case_id,ARRAY[p_selected_identity_id,p.recipient_identity_id]);
    PERFORM pg_advisory_xact_lock(hashtextextended('invitation-v3-proposal:'||link::TEXT||':'||p_selected_identity_id::TEXT||':'||p_idempotency_key::TEXT,0));
    IF winwin_private.invitation_v3_own_link(p_selected_identity_id)<>link THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    at_time:=clock_timestamp();
    PERFORM winwin_private.invitation_v3_require_proposer(p,at_time);
    digest:=winwin_private.invitation_v3_request_hash(p,p_terms);
    -- Receipt before preview expiry: a lost response stays recoverable after 15 minutes.
    SELECT x.* INTO prior FROM winwin_private.invitation_v3_proposals x WHERE x.account_actor_link_id=link
        AND x.proposer_identity_id=p_selected_identity_id AND x.operation_key=p_idempotency_key;
    IF FOUND THEN
        IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
        RETURN jsonb_build_object('invitation_id',prior.invitation_id,'proposed_at',winwin_private.invitation_v3_time(prior.proposed_at),
            'terms_hash',p.terms_hash,'proposal_hash',prior.proposal_hash);
    END IF;
    IF EXISTS(SELECT 1 FROM winwin_private.invitation_v3_proposals x WHERE x.preview_id=p_preview_id) THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    IF at_time>=p.preview_expires_at THEN RAISE EXCEPTION 'WINWIN_PREVIEW_EXPIRED'; END IF;
    IF p_terms IS DISTINCT FROM p.terms THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    PERFORM winwin_private.invitation_v3_assert_current(p,at_time);
    evidence:=winwin_private.invitation_v3_proposal_hash(p,new_id,at_time);
    INSERT INTO winwin_private.invitation_v3_proposals(invitation_id,preview_id,account_actor_link_id,proposer_identity_id,operation_key,proposed_at,request_hash,proposal_hash)
        VALUES(new_id,p_preview_id,link,p_selected_identity_id,p_idempotency_key,at_time,digest,evidence);
    RETURN jsonb_build_object('invitation_id',new_id,'proposed_at',winwin_private.invitation_v3_time(at_time),'terms_hash',p.terms_hash,'proposal_hash',evidence);
END $$;

CREATE FUNCTION public.winwin_get_invitation_v3(p_selected_identity_id UUID,p_invitation_id UUID)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE result JSONB; BEGIN
    PERFORM winwin_private.invitation_v3_own_link(p_selected_identity_id);
    SELECT jsonb_build_object('invitation_id',x.invitation_id,'case_id',p.case_id,'intent',p.intent,
        'proposed_at',winwin_private.invitation_v3_time(x.proposed_at),'terms',p.terms,'terms_hash',p.terms_hash,'proposal_hash',x.proposal_hash,
        'inviter_display_name',winwin_private.action_display_name(p.proposer_identity_id),
        'status',winwin_private.invitation_v3_status(x.invitation_id,p.expires_at,statement_timestamp()),
        'currently_effective',winwin_private.invitation_v3_is_effective(x.invitation_id,statement_timestamp()),
        'read_surface_disclosure','CASE_SHARED','grants_on_acceptance_only',true) INTO result
        FROM winwin_private.invitation_v3_proposals x JOIN winwin_private.invitation_v3_previews p USING(preview_id)
        WHERE x.invitation_id=p_invitation_id AND p.recipient_identity_id=p_selected_identity_id;
    IF result IS NULL THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    RETURN result;
END $$;

CREATE FUNCTION public.winwin_list_received_invitations_v3(p_selected_identity_id UUID)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$ BEGIN
    PERFORM winwin_private.invitation_v3_own_link(p_selected_identity_id);
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('invitation_id',x.invitation_id,'case_id',p.case_id,'intent',p.intent,'profile_version',3,
        'inviter_display_name',winwin_private.action_display_name(p.proposer_identity_id),'terms_hash',p.terms_hash,'proposal_hash',x.proposal_hash,
        'proposed_at',winwin_private.invitation_v3_time(x.proposed_at),'expires_at',winwin_private.invitation_v3_time(p.expires_at),
        'status',winwin_private.invitation_v3_status(x.invitation_id,p.expires_at,statement_timestamp()),
        'currently_effective',winwin_private.invitation_v3_is_effective(x.invitation_id,statement_timestamp())) ORDER BY x.proposed_at DESC,x.invitation_id)
        FROM winwin_private.invitation_v3_proposals x JOIN winwin_private.invitation_v3_previews p USING(preview_id)
        WHERE p.recipient_identity_id=p_selected_identity_id),'[]'::jsonb);
END $$;

CREATE FUNCTION public.winwin_list_sent_invitations_v3(p_selected_identity_id UUID,p_case_id UUID)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$ BEGIN
    PERFORM winwin_private.invitation_v3_own_link(p_selected_identity_id);
    IF NOT EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',clock_timestamp())) THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('invitation_id',x.invitation_id,'case_id',p.case_id,'intent',p.intent,'profile_version',3,
        'recipient_display_name',winwin_private.action_display_name(p.recipient_identity_id),'membership_id',f.membership_id,'grant_id',f.grant_id,
        'proposed_at',winwin_private.invitation_v3_time(x.proposed_at),'expires_at',winwin_private.invitation_v3_time(p.expires_at),
        'valid_until',winwin_private.invitation_v3_time(p.valid_until),
        'status',winwin_private.invitation_v3_status(x.invitation_id,p.expires_at,statement_timestamp()),
        'currently_effective',winwin_private.invitation_v3_is_effective(x.invitation_id,statement_timestamp())) ORDER BY x.proposed_at DESC,x.invitation_id)
        FROM winwin_private.invitation_v3_proposals x JOIN winwin_private.invitation_v3_previews p USING(preview_id)
        LEFT JOIN winwin_private.invitation_v3_formations f USING(invitation_id)
        WHERE p.case_id=p_case_id AND p.proposer_identity_id=p_selected_identity_id),'[]'::jsonb);
END $$;

CREATE FUNCTION public.winwin_accept_invitation_v3(
    p_selected_identity_id UUID,p_case_id UUID,p_invitation_id UUID,p_terms_hash TEXT,p_proposal_hash TEXT
)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    x winwin_private.invitation_v3_proposals%ROWTYPE; p winwin_private.invitation_v3_previews%ROWTYPE;
    formed winwin_private.invitation_v3_formations%ROWTYPE; ended TEXT; link UUID; actor UUID; binding UUID;
    at_time TIMESTAMPTZ; activation_time TIMESTAMPTZ; new_member BOOLEAN; member_id UUID;
    relationship UUID:=gen_random_uuid(); new_grant UUID:=gen_random_uuid(); initial_event UUID:=gen_random_uuid(); correlation UUID:=gen_random_uuid();
BEGIN
    link:=winwin_private.invitation_v3_own_link(p_selected_identity_id);
    IF p_case_id IS NULL OR p_invitation_id IS NULL OR p_terms_hash IS NULL OR p_proposal_hash IS NULL THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
    SELECT i.* INTO x FROM winwin_private.invitation_v3_proposals i WHERE i.invitation_id=p_invitation_id;
    SELECT v.* INTO p FROM winwin_private.invitation_v3_previews v WHERE v.preview_id=x.preview_id AND v.case_id=p_case_id AND v.recipient_identity_id=p_selected_identity_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM winwin_private.invitation_v3_lock(p_case_id,ARRAY[p_selected_identity_id,p.proposer_identity_id]);
    link:=winwin_private.invitation_v3_own_link(p_selected_identity_id);
    at_time:=clock_timestamp();
    IF p_terms_hash<>p.terms_hash OR p_proposal_hash<>x.proposal_hash
       OR winwin_private.invitation_v3_proposal_hash(p,x.invitation_id,x.proposed_at)<>x.proposal_hash THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    SELECT o.outcome INTO ended FROM winwin_private.invitation_v3_outcomes o WHERE o.invitation_id=p_invitation_id;
    IF ended='WITHDRAWN' THEN RAISE EXCEPTION 'WINWIN_INVITATION_WITHDRAWN'; END IF;
    IF ended='ACCEPTED' THEN
        -- Own historical receipt only: nothing is renewed and it is not current authority.
        SELECT f.* INTO STRICT formed FROM winwin_private.invitation_v3_formations f WHERE f.invitation_id=p_invitation_id;
        RETURN jsonb_build_object('invitation_id',p_invitation_id,'membership_id',formed.membership_id,'relationship_id',formed.relationship_id,
            'grant_id',formed.grant_id,'accepted_at',winwin_private.invitation_v3_time(formed.accepted_at),'membership_created',formed.membership_created);
    END IF;
    PERFORM winwin_private.invitation_v3_assert_current(p,at_time);
    SELECT b.actor_reference_id,b.identity_actor_binding_id INTO STRICT actor,binding FROM public.winwin_account_actor_links l
        JOIN public.winwin_identity_actor_bindings b ON b.actor_reference_id=l.actor_reference_id
        WHERE l.account_actor_link_id=link AND b.identity_id=p_selected_identity_id AND b.effective_at<=at_time AND b.ended_at IS NULL;
    new_member:=p.intent='NEW_COLLABORATOR';
    member_id:=CASE WHEN new_member THEN gen_random_uuid() ELSE p.target_membership_id END;
    INSERT INTO winwin_private.invitation_v3_outcomes VALUES(p_invitation_id,'ACCEPTED',p_selected_identity_id,link,at_time);
    IF new_member THEN
        INSERT INTO public.winwin_case_memberships(membership_id,identity_id,case_id,source_type,source_reference_id,valid_from,valid_until,created_at)
            VALUES(member_id,p_selected_identity_id,p_case_id,'INVITATION',p_invitation_id,p.valid_from,p.valid_until,at_time);
        INSERT INTO public.winwin_membership_lifecycle_events(membership_lifecycle_event_id,membership_id,identity_id,case_id,event_type,
            actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
            VALUES(initial_event,member_id,p_selected_identity_id,p_case_id,'WAITING_START',p.proposer_identity_id,p.proposer_membership_id,correlation,at_time,'INVITATION_ACCEPTED');
        -- Existing issuer provenance keeps winwin_revoke_membership working unchanged.
        INSERT INTO public.winwin_membership_issuances(membership_id,identity_id,case_id,issued_by_identity_id,issued_by_membership_id,issued_at,
            initial_event_id,initial_event_type,correlation_id,authority_grant_id,authority_relationship_id,operation_key,request_hash)
            VALUES(member_id,p_selected_identity_id,p_case_id,p.proposer_identity_id,p.proposer_membership_id,at_time,initial_event,'WAITING_START',correlation,
                p.authority_grant_id,p.authority_relationship_id,p_invitation_id,
                winwin_private.request_hash(jsonb_build_object('domain','WINWIN_INVITATION_V3/ISSUANCE','invitation_id',p_invitation_id,'proposal_hash',x.proposal_hash)));
    END IF;
    INSERT INTO public.winwin_case_relationships(relationship_id,membership_id,identity_id,case_id,relationship_type,service_purpose,valid_from,valid_until,created_at)
        VALUES(relationship,member_id,p_selected_identity_id,p_case_id,p.terms->>'relationship_type',p.terms->>'purpose',p.valid_from,p.valid_until,at_time);
    INSERT INTO public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,issued_by_identity_id,issued_by_membership_id,
        purpose,source_type,source_reference_id,valid_from,valid_until,created_at)
        VALUES(new_grant,p_selected_identity_id,member_id,relationship,p_case_id,p.proposer_identity_id,p.proposer_membership_id,
            p.terms->>'purpose','INVITATION',p_invitation_id,p.valid_from,p.valid_until,at_time);
    INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
        SELECT new_grant,t->>'capability' FROM jsonb_array_elements(winwin_private.basic_collaborator_profile_v3()->'capability_scope_tuples') t;
    INSERT INTO public.winwin_grant_scopes(grant_id,scope_key) VALUES(new_grant,'RECORD');
    activation_time:=clock_timestamp();
    PERFORM winwin_private.invitation_v3_require_proposer(p,activation_time);
    IF activation_time>=p.expires_at THEN RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    IF new_member THEN
        DELETE FROM public.winwin_active_memberships am USING public.winwin_case_memberships old
            WHERE am.identity_id=p_selected_identity_id AND am.case_id=p_case_id AND old.membership_id=am.membership_id
              AND old.valid_until IS NOT NULL AND old.valid_until<=activation_time;
        INSERT INTO public.winwin_active_memberships(membership_id,identity_id,case_id,activated_at) VALUES(member_id,p_selected_identity_id,p_case_id,activation_time);
        INSERT INTO public.winwin_membership_lifecycle_events(membership_id,identity_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
            VALUES(member_id,p_selected_identity_id,p_case_id,'ACTIVATED',p_selected_identity_id,member_id,gen_random_uuid(),activation_time,'INVITATION_FORMED');
    END IF;
    INSERT INTO public.winwin_relationship_lifecycle_events(relationship_id,membership_id,identity_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
        VALUES(relationship,member_id,p_selected_identity_id,p_case_id,'ACTIVATED',p_selected_identity_id,member_id,gen_random_uuid(),activation_time,'INVITATION_FORMED');
    INSERT INTO public.winwin_grant_lifecycle_events(grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,actor_identity_id,actor_membership_id,correlation_id,occurred_at,reason_code)
        VALUES(new_grant,p_selected_identity_id,member_id,relationship,p_case_id,'ACTIVATED',p_selected_identity_id,member_id,gen_random_uuid(),activation_time,'INVITATION_FORMED');
    INSERT INTO winwin_private.invitation_v3_formations(invitation_id,preview_id,case_id,recipient_identity_id,recipient_account_actor_link_id,
        recipient_actor_reference_id,recipient_identity_actor_binding_id,membership_id,relationship_id,grant_id,membership_created,issued_membership_id,accepted_at)
        VALUES(p_invitation_id,p.preview_id,p_case_id,p_selected_identity_id,link,actor,binding,member_id,relationship,new_grant,new_member,
            CASE WHEN new_member THEN member_id END,at_time);
    -- Final guard: the formed path must itself be complete now, or everything rolls back.
    IF NOT winwin_private.invitation_v3_is_effective(p_invitation_id,clock_timestamp()) THEN RAISE EXCEPTION 'WINWIN_INVITATION_NOT_ELIGIBLE'; END IF;
    RETURN jsonb_build_object('invitation_id',p_invitation_id,'membership_id',member_id,'relationship_id',relationship,'grant_id',new_grant,
        'accepted_at',winwin_private.invitation_v3_time(at_time),'membership_created',new_member);
END $$;

-- Withdraws an unaccepted invitation. Not a Grant, Membership or Action command.
CREATE FUNCTION public.winwin_withdraw_invitation_v3(p_selected_identity_id UUID,p_case_id UUID,p_invitation_id UUID)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE recipient UUID; link UUID; done winwin_private.invitation_v3_outcomes%ROWTYPE; at_time TIMESTAMPTZ; BEGIN
    PERFORM winwin_private.invitation_v3_own_link(p_selected_identity_id);
    SELECT p.recipient_identity_id INTO recipient FROM winwin_private.invitation_v3_proposals x JOIN winwin_private.invitation_v3_previews p USING(preview_id)
        WHERE x.invitation_id=p_invitation_id AND p.case_id=p_case_id AND p.proposer_identity_id=p_selected_identity_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    PERFORM winwin_private.invitation_v3_lock(p_case_id,ARRAY[p_selected_identity_id,recipient]);
    link:=winwin_private.invitation_v3_own_link(p_selected_identity_id);
    at_time:=clock_timestamp();
    -- Reduces access only, so any current complete invite path of the same proposer suffices.
    IF NOT EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['ACCESS_INVITE'],'CASE',at_time)) THEN
        RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
    SELECT o.* INTO done FROM winwin_private.invitation_v3_outcomes o WHERE o.invitation_id=p_invitation_id;
    IF NOT FOUND THEN
        INSERT INTO winwin_private.invitation_v3_outcomes VALUES(p_invitation_id,'WITHDRAWN',p_selected_identity_id,link,at_time) RETURNING * INTO done;
    ELSIF done.outcome<>'WITHDRAWN' THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
    RETURN jsonb_build_object('invitation_id',p_invitation_id,'status','WITHDRAWN','withdrawn_at',winwin_private.invitation_v3_time(done.occurred_at));
END $$;

-- ------------------------------------------------------------------- ACL
-- Private helpers: no role at all, service_role included. Public RPCs: signed-in users only.
DO $$ DECLARE f RECORD; n INTEGER:=0; BEGIN
    FOR f IN SELECT p.oid::regprocedure AS signature,s.nspname FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace
        WHERE (s.nspname='winwin_private' AND (p.proname LIKE 'invitation\_v3\_%' OR p.proname IN ('basic_collaborator_profile_v3','validate_basic_collaborator_terms_v3')))
           OR (s.nspname='public' AND p.proname IN ('winwin_preview_invitation_v3','winwin_propose_invitation_v3','winwin_get_invitation_v3',
               'winwin_list_received_invitations_v3','winwin_list_sent_invitations_v3','winwin_accept_invitation_v3','winwin_withdraw_invitation_v3')) LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f.signature);
        IF f.nspname='public' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature); END IF;
        n:=n+1;
    END LOOP;
    IF n<>21 THEN RAISE EXCEPTION 'Unexpected V3 invitation function inventory: %',n; END IF;
END $$;

COMMENT ON FUNCTION winwin_private.basic_collaborator_profile_v3() IS
    'Fixed BASIC_COLLABORATOR/3 expansion: V2 five tuples plus QUESTION_ANSWER/RECORD. Definition only; V1 and V2 are untouched.';
COMMENT ON FUNCTION winwin_private.validate_basic_collaborator_terms_v3(UUID,UUID,JSONB) IS
    'Exact canonical V3 document only; returns its domain-separated terms_hash. No state, authority or consent check.';
COMMENT ON TABLE winwin_private.invitation_v3_previews IS 'Immutable 15-minute preview evidence. No invitation, consent or authority.';
COMMENT ON TABLE winwin_private.invitation_v3_proposals IS 'At most one immutable proposal per preview. No authority until exact-recipient acceptance.';
COMMENT ON TABLE winwin_private.invitation_v3_outcomes IS 'Single terminal outcome: accepted or withdrawn, never both.';
COMMENT ON TABLE winwin_private.invitation_v3_formations IS 'Immutable acceptance and formation receipt; not proof of current authority.';
COMMENT ON FUNCTION public.winwin_accept_invitation_v3(UUID,UUID,UUID,TEXT,TEXT) IS
    'Exact recipient consent. UPGRADE adds one Relationship/Grant to the previewed Membership; NEW_COLLABORATOR requires no current Membership. Intents never convert.';
COMMENT ON FUNCTION public.winwin_withdraw_invitation_v3(UUID,UUID,UUID) IS
    'Withdraws an unaccepted V3 invitation. Unrelated to withdrawing assigned work.';
NOTIFY pgrst,'reload schema';
COMMIT;
