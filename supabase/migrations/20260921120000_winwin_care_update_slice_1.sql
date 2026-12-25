-- WinWin Production Slice 1A: minimal CareNeed context and immutable Care Update publication.
-- Additive database-authority slice only. No Question, Action, Timeline, or Care Continuity persistence.

BEGIN;

CREATE TABLE public.winwin_care_needs (
    care_need_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL,
    label TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT fk_winwin_care_needs_case
        FOREIGN KEY (case_id) REFERENCES public.winwin_cases(case_id) ON DELETE RESTRICT,
    CONSTRAINT uq_winwin_care_needs_path UNIQUE (care_need_id, case_id),
    CONSTRAINT ck_winwin_care_needs_label
        CHECK (label = btrim(label) AND char_length(label) BETWEEN 1 AND 120)
);

CREATE TABLE public.winwin_care_updates (
    care_update_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL,
    care_need_id UUID,
    category TEXT NOT NULL,
    author_identity_id UUID NOT NULL,
    author_membership_id UUID NOT NULL,
    published_by_account_actor_link_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT fk_winwin_care_updates_case
        FOREIGN KEY (case_id) REFERENCES public.winwin_cases(case_id) ON DELETE RESTRICT,
    CONSTRAINT fk_winwin_care_updates_need_path
        FOREIGN KEY (care_need_id, case_id)
        REFERENCES public.winwin_care_needs(care_need_id, case_id) ON DELETE RESTRICT,
    CONSTRAINT fk_winwin_care_updates_author_path
        FOREIGN KEY (author_membership_id, author_identity_id, case_id)
        REFERENCES public.winwin_case_memberships(membership_id, identity_id, case_id) ON DELETE RESTRICT,
    CONSTRAINT fk_winwin_care_updates_account_actor_link
        FOREIGN KEY (published_by_account_actor_link_id)
        REFERENCES public.winwin_account_actor_links(account_actor_link_id) ON DELETE RESTRICT,
    CONSTRAINT uq_winwin_care_updates_path UNIQUE (care_update_id, case_id),
    CONSTRAINT ck_winwin_care_updates_category
        CHECK (category IN ('OBSERVATION', 'ARRANGEMENT'))
);

CREATE TABLE public.winwin_care_update_versions (
    care_update_version_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    care_update_id UUID NOT NULL,
    version_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    source_description TEXT NOT NULL,
    occurred_at TIMESTAMPTZ,
    visibility_policy TEXT NOT NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT fk_winwin_care_update_versions_update
        FOREIGN KEY (care_update_id) REFERENCES public.winwin_care_updates(care_update_id) ON DELETE RESTRICT,
    CONSTRAINT uq_winwin_care_update_versions_path
        UNIQUE (care_update_version_id, care_update_id),
    CONSTRAINT uq_winwin_care_update_versions_ordinal
        UNIQUE (care_update_id, version_number),
    CONSTRAINT ck_winwin_care_update_versions_slice_1_version
        CHECK (version_number = 1),
    CONSTRAINT ck_winwin_care_update_versions_content
        CHECK (content = btrim(content) AND char_length(content) BETWEEN 1 AND 2000),
    CONSTRAINT ck_winwin_care_update_versions_source
        CHECK (source_description = btrim(source_description) AND char_length(source_description) BETWEEN 1 AND 200),
    CONSTRAINT ck_winwin_care_update_versions_visibility
        CHECK (visibility_policy = 'CASE_SHARED')
);

CREATE TABLE public.winwin_care_update_command_receipts (
    account_actor_link_id UUID NOT NULL,
    operation_key UUID NOT NULL,
    request_hash TEXT NOT NULL,
    care_update_id UUID NOT NULL,
    care_update_version_id UUID NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT pk_winwin_care_update_command_receipts
        PRIMARY KEY (account_actor_link_id, operation_key),
    CONSTRAINT fk_winwin_care_update_receipts_account
        FOREIGN KEY (account_actor_link_id)
        REFERENCES public.winwin_account_actor_links(account_actor_link_id) ON DELETE RESTRICT,
    CONSTRAINT fk_winwin_care_update_receipts_result
        FOREIGN KEY (care_update_version_id, care_update_id)
        REFERENCES public.winwin_care_update_versions(care_update_version_id, care_update_id) ON DELETE RESTRICT,
    CONSTRAINT ck_winwin_care_update_receipts_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$')
);

CREATE TRIGGER trg_winwin_care_needs_immutable
BEFORE UPDATE OR DELETE ON public.winwin_care_needs
FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE TRIGGER trg_winwin_care_updates_immutable
BEFORE UPDATE OR DELETE ON public.winwin_care_updates
FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE TRIGGER trg_winwin_care_update_versions_immutable
BEFORE UPDATE OR DELETE ON public.winwin_care_update_versions
FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE TRIGGER trg_winwin_care_update_receipts_immutable
BEFORE UPDATE OR DELETE ON public.winwin_care_update_command_receipts
FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();

CREATE FUNCTION public.winwin_list_case_care_context(
    p_selected_identity_id UUID,
    p_case_id UUID
)
RETURNS TABLE(case_id UUID, care_need_id UUID, care_need_label TEXT)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT target_case.case_id, need.care_need_id, need.label
    FROM public.winwin_cases target_case
    LEFT JOIN public.winwin_care_needs need ON need.case_id = target_case.case_id
    WHERE target_case.case_id = p_case_id
      AND winwin_private.has_authority(
          p_selected_identity_id, target_case.case_id, 'RECORD_VIEW', 'CASE', TRUE)
    ORDER BY need.created_at, need.care_need_id
$$;

CREATE FUNCTION public.winwin_list_care_updates(
    p_selected_identity_id UUID,
    p_case_id UUID
)
RETURNS TABLE(
    care_update_id UUID,
    care_update_version_id UUID,
    case_id UUID,
    care_need_id UUID,
    category TEXT,
    content TEXT,
    source_description TEXT,
    occurred_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT update_row.care_update_id, version_row.care_update_version_id,
           update_row.case_id, update_row.care_need_id, update_row.category,
           version_row.content, version_row.source_description,
           version_row.occurred_at, version_row.published_at
    FROM public.winwin_care_updates update_row
    JOIN public.winwin_care_update_versions version_row
      ON version_row.care_update_id = update_row.care_update_id
     AND version_row.version_number = 1
     AND version_row.visibility_policy = 'CASE_SHARED'
    WHERE update_row.case_id = p_case_id
      AND winwin_private.has_authority(
          p_selected_identity_id, update_row.case_id, 'RECORD_VIEW', 'RECORD', TRUE)
    ORDER BY version_row.published_at, update_row.care_update_id
$$;

CREATE FUNCTION public.winwin_publish_care_update(
    p_selected_identity_id UUID,
    p_case_id UUID,
    p_care_need_id UUID,
    p_category TEXT,
    p_content TEXT,
    p_source_description TEXT,
    p_occurred_at TIMESTAMPTZ,
    p_visibility_policy TEXT,
    p_idempotency_key UUID
)
RETURNS TABLE(care_update_id UUID, care_update_version_id UUID, published_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    account_link public.winwin_account_actor_links%ROWTYPE;
    active_membership public.winwin_active_memberships%ROWTYPE;
    prior_receipt public.winwin_care_update_command_receipts%ROWTYPE;
    normalized_content TEXT := btrim(p_content);
    normalized_source TEXT := btrim(p_source_description);
    request_digest TEXT;
    result_update_id UUID := gen_random_uuid();
    result_version_id UUID := gen_random_uuid();
    result_published_at TIMESTAMPTZ := statement_timestamp();
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_UNAUTHENTICATED';
    END IF;
    IF p_idempotency_key IS NULL OR p_selected_identity_id IS NULL OR p_case_id IS NULL
       OR p_category NOT IN ('OBSERVATION', 'ARRANGEMENT')
       OR p_visibility_policy IS DISTINCT FROM 'CASE_SHARED'
       OR normalized_content IS NULL OR char_length(normalized_content) NOT BETWEEN 1 AND 2000
       OR normalized_source IS NULL OR char_length(normalized_source) NOT BETWEEN 1 AND 200 THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_INVALID_INPUT';
    END IF;

    SELECT link.* INTO account_link
    FROM public.winwin_account_actor_links link
    WHERE link.provider_key = 'SUPABASE'
      AND link.provider_subject_id = (SELECT auth.uid())::TEXT
      AND link.effective_at <= statement_timestamp()
      AND link.ended_at IS NULL;
    IF NOT FOUND OR winwin_private.current_actor_for_identity(p_selected_identity_id) IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;

    SELECT active.* INTO active_membership
    FROM public.winwin_active_memberships active
    WHERE active.identity_id = p_selected_identity_id AND active.case_id = p_case_id;
    IF NOT FOUND OR NOT winwin_private.has_authority(
        p_selected_identity_id, p_case_id, 'CARE_UPDATE_CREATE', 'CASE', TRUE) THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;
    IF p_care_need_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.winwin_care_needs need
        WHERE need.care_need_id = p_care_need_id AND need.case_id = p_case_id
    ) THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED';
    END IF;

    request_digest := winwin_private.request_hash(jsonb_build_object(
        'selected_identity_id', p_selected_identity_id,
        'case_id', p_case_id,
        'care_need_id', p_care_need_id,
        'category', p_category,
        'content', normalized_content,
        'source_description', normalized_source,
        'occurred_at', p_occurred_at,
        'visibility_policy', p_visibility_policy
    ));
    PERFORM pg_advisory_xact_lock(hashtextextended(
        account_link.account_actor_link_id::TEXT || ':' || p_idempotency_key::TEXT, 0));

    SELECT receipt.* INTO prior_receipt
    FROM public.winwin_care_update_command_receipts receipt
    WHERE receipt.account_actor_link_id = account_link.account_actor_link_id
      AND receipt.operation_key = p_idempotency_key;
    IF FOUND THEN
        IF prior_receipt.request_hash <> request_digest THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WINWIN_CONFLICT';
        END IF;
        RETURN QUERY
        SELECT prior_receipt.care_update_id, prior_receipt.care_update_version_id,
               version_row.published_at
        FROM public.winwin_care_update_versions version_row
        WHERE version_row.care_update_version_id = prior_receipt.care_update_version_id;
        RETURN;
    END IF;

    INSERT INTO public.winwin_care_updates(
        care_update_id, case_id, care_need_id, category,
        author_identity_id, author_membership_id, published_by_account_actor_link_id, created_at)
    VALUES (
        result_update_id, p_case_id, p_care_need_id, p_category,
        p_selected_identity_id, active_membership.membership_id,
        account_link.account_actor_link_id, result_published_at);
    INSERT INTO public.winwin_care_update_versions(
        care_update_version_id, care_update_id, version_number, content,
        source_description, occurred_at, visibility_policy, published_at)
    VALUES (
        result_version_id, result_update_id, 1, normalized_content,
        normalized_source, p_occurred_at, p_visibility_policy, result_published_at);
    INSERT INTO public.winwin_care_update_command_receipts(
        account_actor_link_id, operation_key, request_hash,
        care_update_id, care_update_version_id, completed_at)
    VALUES (
        account_link.account_actor_link_id, p_idempotency_key, request_digest,
        result_update_id, result_version_id, result_published_at);

    RETURN QUERY SELECT result_update_id, result_version_id, result_published_at;
END;
$$;

COMMENT ON TABLE public.winwin_care_needs IS
  'Slice 1 minimum immutable CareNeed context: bounded label and Case only.';
COMMENT ON TABLE public.winwin_care_updates IS
  'Immutable Care Update envelope preserving account, logical Identity, and exact Membership provenance.';
COMMENT ON TABLE public.winwin_care_update_versions IS
  'Immutable Slice 1 publication body; version 1 and CASE_SHARED only.';
COMMENT ON TABLE public.winwin_care_update_command_receipts IS
  'Care-Update-specific idempotency receipt owned by one authenticated account-actor link.';

REVOKE ALL ON TABLE public.winwin_care_needs, public.winwin_care_updates,
  public.winwin_care_update_versions, public.winwin_care_update_command_receipts
FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.winwin_list_case_care_context(UUID,UUID)
FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.winwin_list_care_updates(UUID,UUID)
FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.winwin_publish_care_update(UUID,UUID,UUID,TEXT,TEXT,TEXT,TIMESTAMPTZ,TEXT,UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.winwin_list_case_care_context(UUID,UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.winwin_list_care_updates(UUID,UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.winwin_publish_care_update(UUID,UUID,UUID,TEXT,TEXT,TEXT,TIMESTAMPTZ,TEXT,UUID) TO authenticated;

ALTER TABLE public.winwin_care_needs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_needs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_updates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_update_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_update_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_update_command_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winwin_care_update_command_receipts FORCE ROW LEVEL SECURITY;

COMMIT;
