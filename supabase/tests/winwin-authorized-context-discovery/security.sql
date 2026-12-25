\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

BEGIN;

CREATE SCHEMA winwin_context_discovery_harness;

CREATE TABLE winwin_context_discovery_harness.paths (
    label TEXT PRIMARY KEY,
    subject_id UUID NOT NULL,
    actor_reference_id UUID NOT NULL,
    identity_id UUID NOT NULL,
    case_id UUID NOT NULL,
    membership_id UUID NOT NULL,
    relationship_id UUID NOT NULL
);

CREATE FUNCTION winwin_context_discovery_harness.assert_true(
    condition BOOLEAN,
    message TEXT
) RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    IF condition IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'ASSERTION_FAILED: %', message;
    END IF;
END;
$$;

CREATE FUNCTION winwin_context_discovery_harness.seed_path(
    p_label TEXT,
    p_subject_id UUID,
    p_case_id UUID,
    p_membership_mode TEXT DEFAULT 'ACTIVE',
    p_relationship_mode TEXT DEFAULT 'ACTIVE',
    p_grant_mode TEXT DEFAULT 'ACTIVE',
    p_has_record_view BOOLEAN DEFAULT TRUE,
    p_has_case_scope BOOLEAN DEFAULT TRUE,
    p_has_publish BOOLEAN DEFAULT FALSE,
    p_binding_active BOOLEAN DEFAULT TRUE,
    p_account_active BOOLEAN DEFAULT TRUE,
    p_reuse_identity_label TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    actor_id UUID;
    identity_value UUID;
    membership_value UUID := gen_random_uuid();
    relationship_value UUID := gen_random_uuid();
    grant_value UUID := gen_random_uuid();
    membership_from TIMESTAMPTZ := statement_timestamp() - INTERVAL '2 days';
    membership_until TIMESTAMPTZ;
    relationship_from TIMESTAMPTZ := statement_timestamp() - INTERVAL '2 days';
    relationship_until TIMESTAMPTZ;
    grant_from TIMESTAMPTZ := statement_timestamp() - INTERVAL '2 days';
    grant_until TIMESTAMPTZ;
BEGIN
    IF p_reuse_identity_label IS NOT NULL THEN
        SELECT actor_reference_id, identity_id
          INTO STRICT actor_id, identity_value
        FROM winwin_context_discovery_harness.paths
        WHERE label = p_reuse_identity_label AND subject_id = p_subject_id;
    ELSE
        SELECT account_link.actor_reference_id INTO actor_id
        FROM public.winwin_account_actor_links account_link
        WHERE account_link.provider_key = 'SUPABASE'
          AND account_link.provider_subject_id = p_subject_id::TEXT
          AND account_link.ended_at IS NULL;

        IF actor_id IS NULL THEN
            actor_id := gen_random_uuid();
            INSERT INTO public.winwin_actor_references(actor_reference_id) VALUES (actor_id);
            INSERT INTO public.winwin_account_actor_links(
                account_actor_link_id, provider_key, provider_subject_id,
                actor_reference_id, effective_at, ended_at, end_reason)
            VALUES (
                gen_random_uuid(), 'SUPABASE', p_subject_id::TEXT, actor_id,
                statement_timestamp() - INTERVAL '2 days',
                CASE WHEN p_account_active THEN NULL ELSE statement_timestamp() - INTERVAL '1 day' END,
                CASE WHEN p_account_active THEN NULL ELSE 'TEST_ENDED' END);
        END IF;

        identity_value := gen_random_uuid();
        INSERT INTO public.winwin_identities(identity_id) VALUES (identity_value);
        INSERT INTO public.winwin_identity_actor_bindings(
            identity_actor_binding_id, identity_id, actor_reference_id,
            effective_at, ended_at, end_reason)
        VALUES (
            gen_random_uuid(), identity_value, actor_id,
            statement_timestamp() - INTERVAL '2 days',
            CASE WHEN p_binding_active THEN NULL ELSE statement_timestamp() - INTERVAL '1 day' END,
            CASE WHEN p_binding_active THEN NULL ELSE 'TEST_ENDED' END);
    END IF;

    INSERT INTO public.winwin_cases(case_id, created_by_identity_id)
    VALUES (p_case_id, identity_value)
    ON CONFLICT (case_id) DO NOTHING;

    IF p_membership_mode = 'EXPIRED' THEN
        membership_until := statement_timestamp() - INTERVAL '1 day';
    ELSIF p_membership_mode = 'FUTURE' THEN
        membership_from := statement_timestamp() + INTERVAL '1 day';
    END IF;

    INSERT INTO public.winwin_case_memberships(
        membership_id, identity_id, case_id, source_type, valid_from, valid_until)
    VALUES (
        membership_value, identity_value, p_case_id, 'MIGRATION',
        membership_from, membership_until);

    IF p_membership_mode <> 'REVOKED' THEN
        INSERT INTO public.winwin_active_memberships(
            membership_id, identity_id, case_id, activated_at)
        VALUES (membership_value, identity_value, p_case_id, statement_timestamp() - INTERVAL '1 day');
    END IF;

    IF p_membership_mode IN ('ACTIVE', 'EXPIRED', 'FUTURE', 'PARTIAL') THEN
        INSERT INTO public.winwin_membership_lifecycle_events(
            membership_lifecycle_event_id, membership_id, identity_id, case_id,
            event_type, correlation_id, occurred_at)
        VALUES (
            gen_random_uuid(), membership_value, identity_value, p_case_id,
            'ACTIVATED', gen_random_uuid(), statement_timestamp() - INTERVAL '1 day');
    ELSIF p_membership_mode = 'REVOKED' THEN
        INSERT INTO public.winwin_membership_lifecycle_events(
            membership_lifecycle_event_id, membership_id, identity_id, case_id,
            event_type, correlation_id, occurred_at)
        VALUES
            (gen_random_uuid(), membership_value, identity_value, p_case_id,
             'ACTIVATED', gen_random_uuid(), statement_timestamp() - INTERVAL '2 hours'),
            (gen_random_uuid(), membership_value, identity_value, p_case_id,
             'REVOKED', gen_random_uuid(), statement_timestamp() - INTERVAL '1 hour');
    END IF;

    IF p_relationship_mode = 'EXPIRED' THEN
        relationship_until := statement_timestamp() - INTERVAL '1 day';
    ELSIF p_relationship_mode = 'FUTURE' THEN
        relationship_from := statement_timestamp() + INTERVAL '1 day';
    END IF;

    INSERT INTO public.winwin_case_relationships(
        relationship_id, membership_id, identity_id, case_id,
        relationship_type, service_purpose, valid_from, valid_until)
    VALUES (
        relationship_value, membership_value, identity_value, p_case_id,
        'FAMILY', 'TEST_DISCOVERY', relationship_from, relationship_until);

    IF p_relationship_mode IN ('ACTIVE', 'EXPIRED', 'FUTURE') THEN
        INSERT INTO public.winwin_relationship_lifecycle_events(
            relationship_lifecycle_event_id, relationship_id, membership_id,
            identity_id, case_id, event_type, correlation_id, occurred_at)
        VALUES (
            gen_random_uuid(), relationship_value, membership_value,
            identity_value, p_case_id, 'ACTIVATED', gen_random_uuid(),
            statement_timestamp() - INTERVAL '1 day');
    ELSIF p_relationship_mode = 'ENDED' THEN
        INSERT INTO public.winwin_relationship_lifecycle_events(
            relationship_lifecycle_event_id, relationship_id, membership_id,
            identity_id, case_id, event_type, correlation_id, occurred_at)
        VALUES
            (gen_random_uuid(), relationship_value, membership_value,
             identity_value, p_case_id, 'ACTIVATED', gen_random_uuid(),
             statement_timestamp() - INTERVAL '2 hours'),
            (gen_random_uuid(), relationship_value, membership_value,
             identity_value, p_case_id, 'ENDED', gen_random_uuid(),
             statement_timestamp() - INTERVAL '1 hour');
    END IF;

    IF p_grant_mode = 'EXPIRED' THEN
        grant_until := statement_timestamp() - INTERVAL '1 day';
    ELSIF p_grant_mode = 'FUTURE' THEN
        grant_from := statement_timestamp() + INTERVAL '1 day';
    END IF;

    INSERT INTO public.winwin_grants(
        grant_id, grantee_identity_id, membership_id, relationship_id, case_id,
        purpose, source_type, valid_from, valid_until)
    VALUES (
        grant_value, identity_value, membership_value, relationship_value, p_case_id,
        'TEST_DISCOVERY', 'MIGRATION', grant_from, grant_until);

    IF p_has_record_view THEN
        INSERT INTO public.winwin_grant_capabilities(grant_id, capability_key)
        VALUES (grant_value, 'RECORD_VIEW');
    END IF;
    IF p_has_publish THEN
        INSERT INTO public.winwin_grant_capabilities(grant_id, capability_key)
        VALUES (grant_value, 'CARE_UPDATE_CREATE');
    END IF;
    IF p_has_case_scope THEN
        INSERT INTO public.winwin_grant_scopes(grant_id, scope_key)
        VALUES (grant_value, 'CASE');
    ELSE
        INSERT INTO public.winwin_grant_scopes(grant_id, scope_key)
        VALUES (grant_value, 'RECORD');
    END IF;

    IF p_grant_mode IN ('ACTIVE', 'EXPIRED', 'FUTURE') THEN
        INSERT INTO public.winwin_grant_lifecycle_events(
            grant_lifecycle_event_id, grant_id, grantee_identity_id, membership_id,
            relationship_id, case_id, event_type, correlation_id, occurred_at)
        VALUES (
            gen_random_uuid(), grant_value, identity_value, membership_value,
            relationship_value, p_case_id, 'ACTIVATED', gen_random_uuid(),
            statement_timestamp() - INTERVAL '1 day');
    ELSIF p_grant_mode = 'REVOKED' THEN
        INSERT INTO public.winwin_grant_lifecycle_events(
            grant_lifecycle_event_id, grant_id, grantee_identity_id, membership_id,
            relationship_id, case_id, event_type, correlation_id, occurred_at)
        VALUES
            (gen_random_uuid(), grant_value, identity_value, membership_value,
             relationship_value, p_case_id, 'ACTIVATED', gen_random_uuid(),
             statement_timestamp() - INTERVAL '2 hours'),
            (gen_random_uuid(), grant_value, identity_value, membership_value,
             relationship_value, p_case_id, 'REVOKED', gen_random_uuid(),
             statement_timestamp() - INTERVAL '1 hour');
    END IF;

    INSERT INTO winwin_context_discovery_harness.paths(
        label, subject_id, actor_reference_id, identity_id, case_id,
        membership_id, relationship_id)
    VALUES (
        p_label, p_subject_id, actor_id, identity_value, p_case_id,
        membership_value, relationship_value);
END;
$$;

CREATE FUNCTION winwin_context_discovery_harness.add_grant(
    p_path_label TEXT,
    p_has_record_view BOOLEAN,
    p_has_case_scope BOOLEAN,
    p_has_publish BOOLEAN DEFAULT FALSE
) RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    path_row winwin_context_discovery_harness.paths%ROWTYPE;
    grant_value UUID := gen_random_uuid();
BEGIN
    SELECT * INTO STRICT path_row
    FROM winwin_context_discovery_harness.paths WHERE label = p_path_label;
    INSERT INTO public.winwin_grants(
        grant_id, grantee_identity_id, membership_id, relationship_id, case_id,
        purpose, source_type, valid_from)
    VALUES (
        grant_value, path_row.identity_id, path_row.membership_id,
        path_row.relationship_id, path_row.case_id,
        'TEST_ADDITIONAL_GRANT', 'MIGRATION', statement_timestamp() - INTERVAL '1 day');
    IF p_has_record_view THEN
        INSERT INTO public.winwin_grant_capabilities VALUES (grant_value, 'RECORD_VIEW', statement_timestamp());
    END IF;
    IF p_has_publish THEN
        INSERT INTO public.winwin_grant_capabilities VALUES (grant_value, 'CARE_UPDATE_CREATE', statement_timestamp());
    END IF;
    INSERT INTO public.winwin_grant_scopes VALUES (
        grant_value, CASE WHEN p_has_case_scope THEN 'CASE' ELSE 'RECORD' END,
        statement_timestamp());
    INSERT INTO public.winwin_grant_lifecycle_events(
        grant_lifecycle_event_id, grant_id, grantee_identity_id, membership_id,
        relationship_id, case_id, event_type, correlation_id)
    VALUES (
        gen_random_uuid(), grant_value, path_row.identity_id, path_row.membership_id,
        path_row.relationship_id, path_row.case_id, 'ACTIVATED', gen_random_uuid());
END;
$$;

CREATE FUNCTION winwin_context_discovery_harness.observe(p_subject_id UUID)
RETURNS TABLE(identity_id UUID, case_id UUID, can_publish_care_update BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_subject_id::TEXT, TRUE);
    RETURN QUERY SELECT * FROM public.winwin_list_authorized_case_contexts();
END;
$$;

-- A, B and C use one shared target Case. C has a same-role path only to another Case.
SELECT winwin_context_discovery_harness.seed_path(
  'A', 'a9000000-0000-0000-0000-000000000101', 'a2000000-0000-0000-0000-000000000101',
  p_has_publish => TRUE);
SELECT winwin_context_discovery_harness.add_grant('A', TRUE, TRUE, TRUE);
SELECT winwin_context_discovery_harness.seed_path(
  'B', 'a9000000-0000-0000-0000-000000000102', 'a2000000-0000-0000-0000-000000000101');
SELECT winwin_context_discovery_harness.seed_path(
  'C_OTHER_CASE', 'a9000000-0000-0000-0000-000000000103', 'a2000000-0000-0000-0000-000000000103');

SELECT winwin_context_discovery_harness.seed_path(
  'REVOKED_MEMBERSHIP', 'a9000000-0000-0000-0000-000000000104', gen_random_uuid(),
  p_membership_mode => 'REVOKED');
SELECT winwin_context_discovery_harness.seed_path(
  'EXPIRED_MEMBERSHIP', 'a9000000-0000-0000-0000-000000000105', gen_random_uuid(),
  p_membership_mode => 'EXPIRED');
SELECT winwin_context_discovery_harness.seed_path(
  'ENDED_RELATIONSHIP', 'a9000000-0000-0000-0000-000000000106', gen_random_uuid(),
  p_relationship_mode => 'ENDED');
SELECT winwin_context_discovery_harness.seed_path(
  'EXPIRED_RELATIONSHIP', 'a9000000-0000-0000-0000-000000000107', gen_random_uuid(),
  p_relationship_mode => 'EXPIRED');
SELECT winwin_context_discovery_harness.seed_path(
  'REVOKED_GRANT', 'a9000000-0000-0000-0000-000000000108', gen_random_uuid(),
  p_grant_mode => 'REVOKED');
SELECT winwin_context_discovery_harness.seed_path(
  'EXPIRED_GRANT', 'a9000000-0000-0000-0000-000000000109', gen_random_uuid(),
  p_grant_mode => 'EXPIRED');
SELECT winwin_context_discovery_harness.seed_path(
  'MISSING_READ', 'a9000000-0000-0000-0000-000000000110', gen_random_uuid(),
  p_has_record_view => FALSE);
SELECT winwin_context_discovery_harness.seed_path(
  'MISSING_CASE_SCOPE', 'a9000000-0000-0000-0000-000000000111', gen_random_uuid(),
  p_has_case_scope => FALSE);
SELECT winwin_context_discovery_harness.seed_path(
  'SPLIT_GRANTS', 'a9000000-0000-0000-0000-000000000112', gen_random_uuid(),
  p_has_case_scope => FALSE);
SELECT winwin_context_discovery_harness.add_grant('SPLIT_GRANTS', FALSE, TRUE);
SELECT winwin_context_discovery_harness.seed_path(
  'UNBOUND_IDENTITY', 'a9000000-0000-0000-0000-000000000113', gen_random_uuid(),
  p_binding_active => FALSE);
SELECT winwin_context_discovery_harness.seed_path(
  'ENDED_ACCOUNT', 'a9000000-0000-0000-0000-000000000114', gen_random_uuid(),
  p_account_active => FALSE);
SELECT winwin_context_discovery_harness.seed_path(
  'FUTURE_MEMBERSHIP', 'a9000000-0000-0000-0000-000000000115', gen_random_uuid(),
  p_membership_mode => 'FUTURE');
SELECT winwin_context_discovery_harness.seed_path(
  'FUTURE_RELATIONSHIP', 'a9000000-0000-0000-0000-000000000116', gen_random_uuid(),
  p_relationship_mode => 'FUTURE');
SELECT winwin_context_discovery_harness.seed_path(
  'FUTURE_GRANT', 'a9000000-0000-0000-0000-000000000117', gen_random_uuid(),
  p_grant_mode => 'FUTURE');
SELECT winwin_context_discovery_harness.seed_path(
  'PARTIAL_RELATIONSHIP', 'a9000000-0000-0000-0000-000000000118', gen_random_uuid(),
  p_relationship_mode => 'PARTIAL');

-- One account with two distinct Identities in one Case.
SELECT winwin_context_discovery_harness.seed_path(
  'MULTI_IDENTITY_ONE', 'a9000000-0000-0000-0000-000000000119', 'a2000000-0000-0000-0000-000000000119');
SELECT winwin_context_discovery_harness.seed_path(
  'MULTI_IDENTITY_TWO', 'a9000000-0000-0000-0000-000000000119', 'a2000000-0000-0000-0000-000000000119');

-- One Identity with valid paths into two Cases.
SELECT winwin_context_discovery_harness.seed_path(
  'MULTI_CASE_ONE', 'a9000000-0000-0000-0000-000000000120', 'a2000000-0000-0000-0000-000000000120');
SELECT winwin_context_discovery_harness.seed_path(
  'MULTI_CASE_TWO', 'a9000000-0000-0000-0000-000000000120', 'a2000000-0000-0000-0000-000000000121',
  p_reuse_identity_label => 'MULTI_CASE_ONE');

-- Authenticated account with no Identity, Membership, Relationship, or Grant context.
INSERT INTO public.winwin_actor_references(actor_reference_id)
VALUES ('a1000000-0000-0000-0000-000000000121');
INSERT INTO public.winwin_account_actor_links(
  account_actor_link_id, provider_key, provider_subject_id, actor_reference_id, effective_at)
VALUES (
  'a1100000-0000-0000-0000-000000000121', 'SUPABASE',
  'a9000000-0000-0000-0000-000000000121',
  'a1000000-0000-0000-0000-000000000121', statement_timestamp() - INTERVAL '1 day');

SELECT winwin_context_discovery_harness.assert_true(
  (SELECT count(*) = 1 AND bool_and(can_publish_care_update)
   FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000101')
   WHERE case_id = 'a2000000-0000-0000-0000-000000000101'),
  'A receives one deduplicated target context with publish hint true');

SELECT winwin_context_discovery_harness.assert_true(
  (SELECT count(*) = 1 AND NOT bool_or(can_publish_care_update)
   FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000102')
   WHERE case_id = 'a2000000-0000-0000-0000-000000000101'),
  'B receives the same target Case with publish hint false');

SELECT winwin_context_discovery_harness.assert_true(
  NOT EXISTS (
    SELECT 1 FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000103')
    WHERE case_id = 'a2000000-0000-0000-0000-000000000101')
  AND (SELECT count(*) = 1 FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000103')),
  'C same-role wrong-person path cannot discover the target or wrong Case');

SELECT winwin_context_discovery_harness.assert_true(
  (SELECT bool_and(context_count = 0)
   FROM (VALUES
     ('a9000000-0000-0000-0000-000000000104'::UUID),
     ('a9000000-0000-0000-0000-000000000105'::UUID),
     ('a9000000-0000-0000-0000-000000000106'::UUID),
     ('a9000000-0000-0000-0000-000000000107'::UUID),
     ('a9000000-0000-0000-0000-000000000108'::UUID),
     ('a9000000-0000-0000-0000-000000000109'::UUID),
     ('a9000000-0000-0000-0000-000000000110'::UUID),
     ('a9000000-0000-0000-0000-000000000111'::UUID),
     ('a9000000-0000-0000-0000-000000000112'::UUID),
     ('a9000000-0000-0000-0000-000000000113'::UUID),
     ('a9000000-0000-0000-0000-000000000114'::UUID),
     ('a9000000-0000-0000-0000-000000000115'::UUID),
     ('a9000000-0000-0000-0000-000000000116'::UUID),
     ('a9000000-0000-0000-0000-000000000117'::UUID),
     ('a9000000-0000-0000-0000-000000000118'::UUID)
   ) subjects(subject_id)
   CROSS JOIN LATERAL (
     SELECT count(*) AS context_count
     FROM winwin_context_discovery_harness.observe(subjects.subject_id)
   ) observed),
  'revoked expired partial insufficient split unbound ended and future paths are excluded');

SELECT winwin_context_discovery_harness.assert_true(
  (SELECT count(*) = 2 AND count(DISTINCT identity_id) = 2 AND count(DISTINCT case_id) = 1
   FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000119')),
  'multiple valid Identities in one Case remain distinct');

SELECT winwin_context_discovery_harness.assert_true(
  (SELECT count(*) = 2 AND count(DISTINCT identity_id) = 1 AND count(DISTINCT case_id) = 2
   FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000120')),
  'one Identity across multiple Cases remains distinct');

SELECT winwin_context_discovery_harness.assert_true(
  (SELECT count(*) = 0
   FROM winwin_context_discovery_harness.observe('a9000000-0000-0000-0000-000000000121')),
  'authenticated zero-context account receives an empty result');

DO $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', TRUE);
    BEGIN
        PERFORM * FROM public.winwin_list_authorized_case_contexts();
        RAISE EXCEPTION 'ASSERTION_FAILED: unauthenticated discovery unexpectedly succeeded';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        IF SQLERRM <> 'WINWIN_UNAUTHENTICATED' THEN
            RAISE EXCEPTION 'ASSERTION_FAILED: unsafe unauthenticated result: %', SQLERRM;
        END IF;
    END;
END;
$$;

SELECT winwin_context_discovery_harness.assert_true(
  NOT has_table_privilege('authenticated', 'public.winwin_account_actor_links', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.winwin_case_memberships', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.winwin_case_relationships', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.winwin_grants', 'SELECT'),
  'direct authority-table access remains denied');

SELECT 'A authorized context and publish hint|PASS'
UNION ALL SELECT 'B read-only context and false publish hint|PASS'
UNION ALL SELECT 'C target nondiscovery and same-role wrong-person isolation|PASS'
UNION ALL SELECT 'revoked expired future partial and insufficient authority exclusion|PASS'
UNION ALL SELECT 'same-Grant capability and CASE scope proof|PASS'
UNION ALL SELECT 'duplicate Grant context deduplication|PASS'
UNION ALL SELECT 'multiple Identity and multiple Case preservation|PASS'
UNION ALL SELECT 'authenticated empty and unauthenticated safe behavior|PASS'
UNION ALL SELECT 'no direct authority-table access or topology output|PASS';

ROLLBACK;
