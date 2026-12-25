-- Fixed invitation-safe profile and deterministic terms validation only.
BEGIN;

CREATE FUNCTION winwin_private.basic_collaborator_profile_v1()
RETURNS JSONB LANGUAGE SQL IMMUTABLE PARALLEL SAFE SECURITY DEFINER SET search_path='' AS $$
    SELECT definition || jsonb_build_object('expansion_hash',winwin_private.request_hash(definition))
    FROM (SELECT '{"profile_id":"BASIC_COLLABORATOR","profile_version":1,"capability_scope_tuples":[{"capability":"ACTION_ACCEPT","scope":"RECORD"},{"capability":"ACTION_COMPLETE","scope":"RECORD"},{"capability":"ACTION_START","scope":"RECORD"},{"capability":"RECORD_VIEW","scope":"RECORD"}]}'::jsonb AS definition) fixed
$$;

CREATE FUNCTION winwin_private.validate_basic_collaborator_terms(
    p_case_id UUID,p_recipient_identity_id UUID,p_terms JSONB
)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SECURITY DEFINER SET search_path='' AS $$
DECLARE
    profile JSONB := winwin_private.basic_collaborator_profile_v1();
    keys TEXT[] := ARRAY['capability_scope_tuples','case_id','expansion_hash','expires_at','profile_id','profile_version','purpose','recipient_identity_id','relationship_type','valid_from','valid_until'];
    actual_keys TEXT[];
    entry JSONB;
    expansion JSONB;
    starts TIMESTAMPTZ;
    ends TIMESTAMPTZ;
    expiry TIMESTAMPTZ;
    field TEXT;
    parsed_case UUID;
    parsed_recipient UUID;
    canonical JSONB;
BEGIN
    IF p_case_id IS NULL OR p_recipient_identity_id IS NULL OR p_terms IS NULL
       OR jsonb_typeof(p_terms) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END IF;
    SELECT array_agg(key ORDER BY key) INTO actual_keys FROM jsonb_object_keys(p_terms) key;
    IF actual_keys IS DISTINCT FROM keys THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    IF p_terms->'profile_id' IS DISTINCT FROM profile->'profile_id'
       OR p_terms->'profile_version' IS DISTINCT FROM profile->'profile_version'
       OR p_terms->'expansion_hash' IS DISTINCT FROM profile->'expansion_hash'
       OR jsonb_typeof(p_terms->'capability_scope_tuples') IS DISTINCT FROM 'array'
    THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    IF jsonb_array_length(p_terms->'capability_scope_tuples')<>4 THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END IF;
    FOR entry IN SELECT value FROM jsonb_array_elements(p_terms->'capability_scope_tuples') LOOP
        IF jsonb_typeof(entry) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
        SELECT array_agg(key ORDER BY key) INTO actual_keys FROM jsonb_object_keys(entry) key;
        IF actual_keys IS DISTINCT FROM ARRAY['capability','scope']
           OR jsonb_typeof(entry->'capability') IS DISTINCT FROM 'string'
           OR entry->'scope' IS DISTINCT FROM '"RECORD"'::jsonb
        THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    END LOOP;
    SELECT jsonb_agg(value ORDER BY value->>'capability') INTO expansion
    FROM jsonb_array_elements(p_terms->'capability_scope_tuples');
    IF expansion IS DISTINCT FROM profile->'capability_scope_tuples' THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END IF;
    FOREACH field IN ARRAY ARRAY['case_id','recipient_identity_id','relationship_type','purpose','valid_from','expires_at'] LOOP
        IF jsonb_typeof(p_terms->field) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS'; END IF;
    END LOOP;
    IF p_terms->>'relationship_type' NOT IN ('FAMILY','PROFESSIONAL_SERVICE','OTHER')
       OR p_terms->>'purpose' <> btrim(p_terms->>'purpose')
       OR char_length(p_terms->>'purpose') NOT BETWEEN 1 AND 500
       OR jsonb_typeof(p_terms->'valid_until') NOT IN ('string','null') THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END IF;
    -- Explicit offsets avoid session TimeZone / DateStyle-dependent parsing.
    FOREACH field IN ARRAY ARRAY['valid_from','valid_until','expires_at'] LOOP
        IF p_terms->field <> 'null'::jsonb AND (p_terms->>field) !~
            '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
            RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
        END IF;
    END LOOP;
    BEGIN
        parsed_case := (p_terms->>'case_id')::uuid;
        parsed_recipient := (p_terms->>'recipient_identity_id')::uuid;
        starts := (p_terms->>'valid_from')::timestamptz;
        ends := (p_terms->>'valid_until')::timestamptz;
        expiry := (p_terms->>'expires_at')::timestamptz;
    EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END;
    IF parsed_case IS DISTINCT FROM p_case_id OR parsed_recipient IS DISTINCT FROM p_recipient_identity_id
       OR NOT isfinite(starts) OR NOT isfinite(expiry)
       OR (ends IS NOT NULL AND (NOT isfinite(ends) OR ends<=starts OR expiry>ends)) THEN
        RAISE EXCEPTION 'WINWIN_INVALID_INVITATION_TERMS';
    END IF;
    canonical := jsonb_build_object(
        'profile_id',profile->'profile_id','profile_version',profile->'profile_version',
        'expansion_hash',profile->'expansion_hash','capability_scope_tuples',expansion,
        'case_id',parsed_case,'recipient_identity_id',parsed_recipient,
        'relationship_type',p_terms->>'relationship_type','purpose',p_terms->>'purpose',
        'valid_from',extract(epoch FROM starts),'valid_until',extract(epoch FROM ends),
        'expires_at',extract(epoch FROM expiry));
    RETURN canonical || jsonb_build_object('terms_hash',winwin_private.request_hash(canonical));
END $$;

COMMENT ON FUNCTION winwin_private.basic_collaborator_profile_v1() IS
    'Fixed BASIC_COLLABORATOR/1 exact expansion. Definition only; no authority. Future versions require explicit additive review, never replacement.';
COMMENT ON FUNCTION winwin_private.validate_basic_collaborator_terms(UUID,UUID,JSONB) IS
    'Pure structural validator; expected selectors are trusted-caller inputs, not ownership proofs. No state, current-time, permission, consent, activation or materialization validation. Returned epoch terms are digest material, not accepted invitation facts.';
REVOKE ALL ON FUNCTION winwin_private.basic_collaborator_profile_v1(),
    winwin_private.validate_basic_collaborator_terms(UUID,UUID,JSONB) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION winwin_private.basic_collaborator_profile_v1(),
    winwin_private.validate_basic_collaborator_terms(UUID,UUID,JSONB) TO service_role;
COMMIT;
