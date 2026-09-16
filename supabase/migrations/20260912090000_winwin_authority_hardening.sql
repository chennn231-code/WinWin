-- WinWin canonical authority hardening.
-- Fail-closed ACL/RLS, lifecycle command integrity, and same-Grant proof only.
-- This migration intentionally creates no product-domain records or public client RPCs.

BEGIN;

CREATE SCHEMA winwin_private;
REVOKE ALL ON SCHEMA winwin_private FROM PUBLIC, anon, authenticated, service_role;

-- Mutable projection of the one currently active Membership lifecycle instance.
-- Historical Membership rows remain immutable; termination removes only this projection.
CREATE TABLE public.winwin_active_memberships (
    membership_id UUID PRIMARY KEY,
    identity_id UUID NOT NULL,
    case_id UUID NOT NULL,
    activated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_winwin_active_memberships_path
        FOREIGN KEY (membership_id, identity_id, case_id)
        REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_winwin_active_memberships_identity_case
        UNIQUE (identity_id, case_id)
);

-- Preserve any already-established 009 lifecycle state. Ambiguous concurrent
-- active paths violate the UNIQUE invariant and abort this migration atomically.
INSERT INTO public.winwin_active_memberships(membership_id, identity_id, case_id, activated_at)
SELECT membership.membership_id, membership.identity_id, membership.case_id, latest.occurred_at
FROM public.winwin_case_memberships membership
JOIN LATERAL (
    SELECT event_type, occurred_at
    FROM public.winwin_membership_lifecycle_events lifecycle_event
    WHERE lifecycle_event.membership_id = membership.membership_id
    ORDER BY lifecycle_event.event_order DESC
    LIMIT 1
) latest ON latest.event_type = 'ACTIVATED'
WHERE membership.valid_from <= statement_timestamp()
  AND (membership.valid_until IS NULL OR statement_timestamp() < membership.valid_until);

-- One receipt per lifecycle instance and operation key. request_hash binds the
-- key to one semantic request; result_event_id makes exact replay deterministic.
CREATE TABLE public.winwin_lifecycle_command_receipts (
    resource_kind TEXT NOT NULL,
    lifecycle_id UUID NOT NULL,
    operation_key UUID NOT NULL,
    correlation_id UUID NOT NULL,
    request_hash TEXT NOT NULL,
    result_event_id UUID NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT pk_winwin_lifecycle_command_receipts
        PRIMARY KEY (resource_kind, lifecycle_id, operation_key),
    CONSTRAINT ck_winwin_lifecycle_command_receipts_kind
        CHECK (resource_kind IN ('MEMBERSHIP', 'RELATIONSHIP', 'GRANT')),
    CONSTRAINT ck_winwin_lifecycle_command_receipts_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$')
);

CREATE TRIGGER trg_winwin_lifecycle_command_receipts_immutable
BEFORE UPDATE OR DELETE ON public.winwin_lifecycle_command_receipts
FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE FUNCTION winwin_private.request_hash(p_payload JSONB)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
    SELECT encode(extensions.digest(convert_to(p_payload::TEXT, 'UTF8'), 'sha256'), 'hex')
$$;

-- The Logical Identity input is a selector, never a trusted authority fact.
-- The complete account -> Actor -> selected Identity chain is re-proven from auth.uid().
CREATE FUNCTION winwin_private.current_actor_for_identity(p_identity_id UUID)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT account_link.actor_reference_id
    FROM public.winwin_account_actor_links account_link
    JOIN public.winwin_identity_actor_bindings identity_binding
      ON identity_binding.actor_reference_id = account_link.actor_reference_id
     AND identity_binding.identity_id = p_identity_id
     AND identity_binding.effective_at <= statement_timestamp()
     AND identity_binding.ended_at IS NULL
    WHERE account_link.provider_key = 'SUPABASE'
      AND account_link.provider_subject_id = (SELECT auth.uid())::TEXT
      AND account_link.effective_at <= statement_timestamp()
      AND account_link.ended_at IS NULL
    LIMIT 1
$$;

-- Boolean proof helper. Capability and scope are joined through the exact same Grant.
-- Membership and optional Relationship must be active in database time.
CREATE FUNCTION winwin_private.has_authority(
    p_identity_id UUID,
    p_case_id UUID,
    p_capability_key TEXT,
    p_scope_key TEXT,
    p_require_relationship BOOLEAN DEFAULT TRUE
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT winwin_private.current_actor_for_identity(p_identity_id) IS NOT NULL
       AND EXISTS (
          SELECT 1
          FROM public.winwin_active_memberships active_membership
          JOIN public.winwin_case_memberships membership
            ON membership.membership_id = active_membership.membership_id
           AND membership.identity_id = active_membership.identity_id
           AND membership.case_id = active_membership.case_id
          JOIN public.winwin_grants grant_row
            ON grant_row.membership_id = membership.membership_id
           AND grant_row.grantee_identity_id = membership.identity_id
           AND grant_row.case_id = membership.case_id
          JOIN public.winwin_case_relationships relationship_row
            ON relationship_row.relationship_id = grant_row.relationship_id
           AND relationship_row.membership_id = grant_row.membership_id
           AND relationship_row.identity_id = grant_row.grantee_identity_id
           AND relationship_row.case_id = grant_row.case_id
          JOIN public.winwin_grant_capabilities capability
            ON capability.grant_id = grant_row.grant_id
           AND capability.capability_key = p_capability_key
          JOIN public.winwin_grant_scopes scope_row
            ON scope_row.grant_id = grant_row.grant_id
           AND scope_row.scope_key = p_scope_key
          WHERE membership.identity_id = p_identity_id
            AND membership.case_id = p_case_id
            AND membership.valid_from <= statement_timestamp()
            AND (membership.valid_until IS NULL OR statement_timestamp() < membership.valid_until)
            AND grant_row.valid_from <= statement_timestamp()
            AND (grant_row.valid_until IS NULL OR statement_timestamp() < grant_row.valid_until)
            AND relationship_row.valid_from <= statement_timestamp()
            AND (relationship_row.valid_until IS NULL OR statement_timestamp() < relationship_row.valid_until)
            AND EXISTS (
                SELECT 1
                FROM public.winwin_grant_lifecycle_events grant_event
                WHERE grant_event.grant_id = grant_row.grant_id
                ORDER BY grant_event.event_order DESC
                LIMIT 1
            )
            AND (
                SELECT grant_event.event_type = 'ACTIVATED'
                FROM public.winwin_grant_lifecycle_events grant_event
                WHERE grant_event.grant_id = grant_row.grant_id
                ORDER BY grant_event.event_order DESC
                LIMIT 1
            )
            AND (
              NOT p_require_relationship
              OR (
                EXISTS (
                    SELECT 1
                    FROM public.winwin_relationship_lifecycle_events relationship_event
                    WHERE relationship_event.relationship_id = grant_row.relationship_id
                    ORDER BY relationship_event.event_order DESC
                    LIMIT 1
                )
                AND (
                    SELECT relationship_event.event_type = 'ACTIVATED'
                    FROM public.winwin_relationship_lifecycle_events relationship_event
                    WHERE relationship_event.relationship_id = grant_row.relationship_id
                    ORDER BY relationship_event.event_order DESC
                    LIMIT 1
                )
              )
            )
       )
$$;

CREATE FUNCTION winwin_private.record_membership_lifecycle_event(
    p_membership_id UUID,
    p_event_type TEXT,
    p_operation_key UUID,
    p_correlation_id UUID,
    p_actor_identity_id UUID DEFAULT NULL,
    p_actor_membership_id UUID DEFAULT NULL,
    p_reason_code TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    membership_row public.winwin_case_memberships%ROWTYPE;
    receipt_row public.winwin_lifecycle_command_receipts%ROWTYPE;
    last_type TEXT;
    event_id UUID := gen_random_uuid();
    request_digest TEXT;
BEGIN
    SELECT * INTO STRICT membership_row
    FROM public.winwin_case_memberships
    WHERE membership_id = p_membership_id
    FOR UPDATE;

    request_digest := winwin_private.request_hash(jsonb_build_object(
        'event_type', p_event_type, 'correlation_id', p_correlation_id,
        'actor_identity_id', p_actor_identity_id, 'actor_membership_id', p_actor_membership_id,
        'reason_code', p_reason_code));

    SELECT * INTO receipt_row
    FROM public.winwin_lifecycle_command_receipts
    WHERE resource_kind = 'MEMBERSHIP' AND lifecycle_id = p_membership_id
      AND operation_key = p_operation_key;
    IF FOUND THEN
        IF receipt_row.request_hash <> request_digest THEN
            RAISE EXCEPTION 'WINWIN_IDEMPOTENCY_CONFLICT';
        END IF;
        RETURN receipt_row.result_event_id;
    END IF;

    SELECT event_type INTO last_type
    FROM public.winwin_membership_lifecycle_events
    WHERE membership_id = p_membership_id
    ORDER BY event_order DESC LIMIT 1;

    IF last_type IS NULL THEN
        IF p_event_type NOT IN ('WAITING_START', 'ACTIVATED') THEN
            RAISE EXCEPTION 'WINWIN_ILLEGAL_MEMBERSHIP_TRANSITION';
        END IF;
    ELSIF last_type = 'WAITING_START' THEN
        IF p_event_type NOT IN ('ACTIVATED', 'REVOKED', 'EXPIRED', 'ENDED') THEN
            RAISE EXCEPTION 'WINWIN_ILLEGAL_MEMBERSHIP_TRANSITION';
        END IF;
    ELSE
        IF last_type <> 'ACTIVATED' OR p_event_type NOT IN ('SUSPENDED', 'REVOKED', 'EXPIRED', 'ENDED') THEN
            RAISE EXCEPTION 'WINWIN_ILLEGAL_MEMBERSHIP_TRANSITION';
        END IF;
    END IF;

    IF p_event_type = 'ACTIVATED' THEN
        IF membership_row.valid_from > statement_timestamp()
           OR (membership_row.valid_until IS NOT NULL AND statement_timestamp() >= membership_row.valid_until) THEN
            RAISE EXCEPTION 'WINWIN_MEMBERSHIP_OUTSIDE_VALIDITY';
        END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended(membership_row.identity_id::TEXT || ':' || membership_row.case_id::TEXT, 0));
        DELETE FROM public.winwin_active_memberships active_membership
        USING public.winwin_case_memberships prior_membership
        WHERE active_membership.identity_id = membership_row.identity_id
          AND active_membership.case_id = membership_row.case_id
          AND prior_membership.membership_id = active_membership.membership_id
          AND prior_membership.valid_until IS NOT NULL
          AND prior_membership.valid_until <= statement_timestamp();
        INSERT INTO public.winwin_active_memberships(membership_id, identity_id, case_id, activated_at)
        VALUES (membership_row.membership_id, membership_row.identity_id, membership_row.case_id, statement_timestamp());
    ELSIF p_event_type IN ('SUSPENDED', 'REVOKED', 'EXPIRED', 'ENDED') THEN
        DELETE FROM public.winwin_active_memberships
        WHERE membership_id = membership_row.membership_id;
    END IF;

    INSERT INTO public.winwin_membership_lifecycle_events(
        membership_lifecycle_event_id, membership_id, identity_id, case_id, event_type,
        actor_identity_id, actor_membership_id, correlation_id, reason_code)
    VALUES (event_id, membership_row.membership_id, membership_row.identity_id, membership_row.case_id,
        p_event_type, p_actor_identity_id, p_actor_membership_id, p_correlation_id, p_reason_code);

    INSERT INTO public.winwin_lifecycle_command_receipts
    VALUES ('MEMBERSHIP', p_membership_id, p_operation_key, p_correlation_id, request_digest, event_id, statement_timestamp());
    RETURN event_id;
END;
$$;

CREATE FUNCTION winwin_private.record_relationship_lifecycle_event(
    p_relationship_id UUID,
    p_event_type TEXT,
    p_operation_key UUID,
    p_correlation_id UUID,
    p_actor_identity_id UUID DEFAULT NULL,
    p_actor_membership_id UUID DEFAULT NULL,
    p_reason_code TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    relationship_row public.winwin_case_relationships%ROWTYPE;
    receipt_row public.winwin_lifecycle_command_receipts%ROWTYPE;
    last_type TEXT;
    event_id UUID := gen_random_uuid();
    request_digest TEXT;
BEGIN
    SELECT * INTO STRICT relationship_row FROM public.winwin_case_relationships
    WHERE relationship_id = p_relationship_id FOR UPDATE;
    request_digest := winwin_private.request_hash(jsonb_build_object(
        'event_type', p_event_type, 'correlation_id', p_correlation_id,
        'actor_identity_id', p_actor_identity_id, 'actor_membership_id', p_actor_membership_id,
        'reason_code', p_reason_code));
    SELECT * INTO receipt_row FROM public.winwin_lifecycle_command_receipts
    WHERE resource_kind='RELATIONSHIP' AND lifecycle_id=p_relationship_id AND operation_key=p_operation_key;
    IF FOUND THEN
        IF receipt_row.request_hash <> request_digest THEN RAISE EXCEPTION 'WINWIN_IDEMPOTENCY_CONFLICT'; END IF;
        RETURN receipt_row.result_event_id;
    END IF;
    SELECT event_type INTO last_type FROM public.winwin_relationship_lifecycle_events
    WHERE relationship_id=p_relationship_id ORDER BY event_order DESC LIMIT 1;
    IF (last_type IS NULL AND p_event_type <> 'ACTIVATED')
       OR (last_type IS NOT NULL AND (last_type <> 'ACTIVATED' OR p_event_type NOT IN ('SUSPENDED','ENDED'))) THEN
        RAISE EXCEPTION 'WINWIN_ILLEGAL_RELATIONSHIP_TRANSITION';
    END IF;
    IF p_event_type='ACTIVATED' THEN
        IF relationship_row.valid_from > statement_timestamp()
           OR (relationship_row.valid_until IS NOT NULL AND statement_timestamp() >= relationship_row.valid_until)
           OR NOT EXISTS (SELECT 1 FROM public.winwin_active_memberships
                          WHERE membership_id=relationship_row.membership_id) THEN
            RAISE EXCEPTION 'WINWIN_RELATIONSHIP_PREREQUISITE_INACTIVE';
        END IF;
    END IF;
    INSERT INTO public.winwin_relationship_lifecycle_events(
      relationship_lifecycle_event_id,relationship_id,membership_id,identity_id,case_id,event_type,
      actor_identity_id,actor_membership_id,correlation_id,reason_code)
    VALUES(event_id,relationship_row.relationship_id,relationship_row.membership_id,relationship_row.identity_id,
      relationship_row.case_id,p_event_type,p_actor_identity_id,p_actor_membership_id,p_correlation_id,p_reason_code);
    INSERT INTO public.winwin_lifecycle_command_receipts
    VALUES('RELATIONSHIP',p_relationship_id,p_operation_key,p_correlation_id,request_digest,event_id,statement_timestamp());
    RETURN event_id;
END;
$$;

CREATE FUNCTION winwin_private.record_grant_lifecycle_event(
    p_grant_id UUID,
    p_event_type TEXT,
    p_operation_key UUID,
    p_correlation_id UUID,
    p_actor_identity_id UUID DEFAULT NULL,
    p_actor_membership_id UUID DEFAULT NULL,
    p_reason_code TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    grant_row public.winwin_grants%ROWTYPE;
    receipt_row public.winwin_lifecycle_command_receipts%ROWTYPE;
    last_type TEXT;
    relationship_last_type TEXT;
    event_id UUID := gen_random_uuid();
    request_digest TEXT;
BEGIN
    SELECT * INTO STRICT grant_row FROM public.winwin_grants WHERE grant_id=p_grant_id FOR UPDATE;
    request_digest := winwin_private.request_hash(jsonb_build_object(
        'event_type', p_event_type, 'correlation_id', p_correlation_id,
        'actor_identity_id', p_actor_identity_id, 'actor_membership_id', p_actor_membership_id,
        'reason_code', p_reason_code));
    SELECT * INTO receipt_row FROM public.winwin_lifecycle_command_receipts
    WHERE resource_kind='GRANT' AND lifecycle_id=p_grant_id AND operation_key=p_operation_key;
    IF FOUND THEN
        IF receipt_row.request_hash <> request_digest THEN RAISE EXCEPTION 'WINWIN_IDEMPOTENCY_CONFLICT'; END IF;
        RETURN receipt_row.result_event_id;
    END IF;
    SELECT event_type INTO last_type FROM public.winwin_grant_lifecycle_events
    WHERE grant_id=p_grant_id ORDER BY event_order DESC LIMIT 1;
    IF (last_type IS NULL AND p_event_type <> 'ACTIVATED')
       OR (last_type IS NOT NULL AND (last_type <> 'ACTIVATED' OR p_event_type NOT IN ('SUSPENDED','REVOKED','EXPIRED','ENDED'))) THEN
        RAISE EXCEPTION 'WINWIN_ILLEGAL_GRANT_TRANSITION';
    END IF;
    IF p_event_type='ACTIVATED' THEN
        SELECT event_type INTO relationship_last_type
        FROM public.winwin_relationship_lifecycle_events
        WHERE relationship_id=grant_row.relationship_id ORDER BY event_order DESC LIMIT 1;
        IF grant_row.valid_from > statement_timestamp()
           OR (grant_row.valid_until IS NOT NULL AND statement_timestamp() >= grant_row.valid_until)
           OR NOT EXISTS (SELECT 1 FROM public.winwin_active_memberships WHERE membership_id=grant_row.membership_id)
           OR NOT EXISTS (
                SELECT 1 FROM public.winwin_case_relationships relationship_row
                WHERE relationship_row.relationship_id=grant_row.relationship_id
                  AND relationship_row.valid_from <= statement_timestamp()
                  AND (relationship_row.valid_until IS NULL OR statement_timestamp() < relationship_row.valid_until))
           OR relationship_last_type IS DISTINCT FROM 'ACTIVATED' THEN
            RAISE EXCEPTION 'WINWIN_GRANT_PREREQUISITE_INACTIVE';
        END IF;
    END IF;
    INSERT INTO public.winwin_grant_lifecycle_events(
      grant_lifecycle_event_id,grant_id,grantee_identity_id,membership_id,relationship_id,case_id,event_type,
      actor_identity_id,actor_membership_id,correlation_id,reason_code)
    VALUES(event_id,grant_row.grant_id,grant_row.grantee_identity_id,grant_row.membership_id,
      grant_row.relationship_id,grant_row.case_id,p_event_type,p_actor_identity_id,p_actor_membership_id,
      p_correlation_id,p_reason_code);
    INSERT INTO public.winwin_lifecycle_command_receipts
    VALUES('GRANT',p_grant_id,p_operation_key,p_correlation_id,request_digest,event_id,statement_timestamp());
    RETURN event_id;
END;
$$;

COMMENT ON TABLE public.winwin_active_memberships IS
  'Controlled concurrency-safe projection of one active Membership lifecycle per Logical Identity and Case.';
COMMENT ON TABLE public.winwin_lifecycle_command_receipts IS
  'Immutable lifecycle idempotency receipts; same key and payload replays, conflicting payload fails closed.';
COMMENT ON FUNCTION winwin_private.has_authority(UUID,UUID,TEXT,TEXT,BOOLEAN) IS
  'Internal exact-account and selected-Identity proof requiring active paths and same-Grant capability plus scope.';

-- Fail closed at the exposed public schema. No client table policy is introduced in this Slice.
REVOKE ALL ON TABLE
  public.winwin_actor_references,
  public.winwin_account_actor_links,
  public.winwin_identities,
  public.winwin_identity_actor_bindings,
  public.winwin_cases,
  public.winwin_person_references,
  public.winwin_care_recipient_roles,
  public.winwin_case_memberships,
  public.winwin_membership_lifecycle_events,
  public.winwin_case_relationships,
  public.winwin_relationship_lifecycle_events,
  public.winwin_grants,
  public.winwin_grant_lifecycle_events,
  public.winwin_capability_definitions,
  public.winwin_grant_scope_definitions,
  public.winwin_grant_capabilities,
  public.winwin_grant_scopes,
  public.winwin_active_memberships,
  public.winwin_lifecycle_command_receipts
FROM PUBLIC, anon, authenticated, service_role;

DO $revoke_winwin_sequences$
DECLARE
    sequence_row RECORD;
BEGIN
    FOR sequence_row IN
        SELECT c.relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'S'
          AND c.relname LIKE 'winwin\_%' ESCAPE '\'
    LOOP
        EXECUTE format(
            'REVOKE ALL ON SEQUENCE public.%I FROM PUBLIC, anon, authenticated, service_role',
            sequence_row.relname
        );
    END LOOP;
END
$revoke_winwin_sequences$;

REVOKE ALL ON FUNCTION public.winwin_reject_immutable_row_change() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.winwin_enforce_account_actor_link_lifecycle() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.winwin_enforce_identity_actor_binding_lifecycle() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION winwin_private.request_hash(JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION winwin_private.current_actor_for_identity(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION winwin_private.has_authority(UUID,UUID,TEXT,TEXT,BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION winwin_private.record_membership_lifecycle_event(UUID,TEXT,UUID,UUID,UUID,UUID,TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION winwin_private.record_relationship_lifecycle_event(UUID,TEXT,UUID,UUID,UUID,UUID,TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION winwin_private.record_grant_lifecycle_event(UUID,TEXT,UUID,UUID,UUID,UUID,TEXT) FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE ON SCHEMA winwin_private TO service_role;
GRANT EXECUTE ON FUNCTION winwin_private.record_membership_lifecycle_event(UUID,TEXT,UUID,UUID,UUID,UUID,TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION winwin_private.record_relationship_lifecycle_event(UUID,TEXT,UUID,UUID,UUID,UUID,TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION winwin_private.record_grant_lifecycle_event(UUID,TEXT,UUID,UUID,UUID,UUID,TEXT) TO service_role;

ALTER TABLE public.winwin_actor_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_actor_references FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_account_actor_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_account_actor_links FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_identities FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_identity_actor_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_identity_actor_bindings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_cases FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_person_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_person_references FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_recipient_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_recipient_roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_case_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_case_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_membership_lifecycle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_membership_lifecycle_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_case_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_case_relationships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_relationship_lifecycle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_relationship_lifecycle_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_lifecycle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_lifecycle_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_capability_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_capability_definitions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_scope_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_scope_definitions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_capabilities FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_grant_scopes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_active_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_active_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_lifecycle_command_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_lifecycle_command_receipts FORCE ROW LEVEL SECURITY;

COMMIT;
