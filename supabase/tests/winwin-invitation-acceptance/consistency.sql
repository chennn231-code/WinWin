\set ON_ERROR_STOP on
DO $$
DECLARE
    bad_count BIGINT;
BEGIN
    SELECT count(*) INTO bad_count
    FROM public.winwin_invitation_acceptances a
    LEFT JOIN public.winwin_invitation_formations f USING (invitation_id)
    LEFT JOIN public.winwin_invitation_proposals p USING (invitation_id)
    WHERE f.invitation_id IS NULL OR p.invitation_id IS NULL
       OR (a.case_id,a.recipient_identity_id,a.proposer_identity_id,a.proposer_membership_id,a.terms_hash,a.proposal_hash)
          IS DISTINCT FROM
          (f.case_id,f.recipient_identity_id,f.proposer_identity_id,f.proposer_membership_id,p.terms_hash,p.proposal_hash)
       OR p.valid_from>f.formed_at OR p.valid_until IS NULL OR p.valid_until<=f.formed_at
       OR f.activation_deferred;
    IF bad_count<>0 THEN RAISE EXCEPTION 'FAIL: % acceptance/formation/validity inconsistencies',bad_count; END IF;

    SELECT count(*) INTO bad_count
    FROM public.winwin_invitation_formations f
    JOIN public.winwin_invitation_proposals p USING (invitation_id)
    JOIN public.winwin_grants g USING (grant_id)
    WHERE g.source_type<>'INVITATION' OR g.source_reference_id<>f.invitation_id
       OR g.grantee_identity_id<>f.recipient_identity_id OR g.case_id<>f.case_id
       OR g.membership_id<>f.membership_id OR g.relationship_id<>f.relationship_id
       OR (SELECT count(*) FROM public.winwin_grant_capabilities c WHERE c.grant_id=f.grant_id)<>4
       OR EXISTS(SELECT 1 FROM public.winwin_grant_capabilities c WHERE c.grant_id=f.grant_id
                 AND c.capability_key NOT IN ('RECORD_VIEW','ACTION_ACCEPT','ACTION_START','ACTION_COMPLETE'))
       OR (SELECT count(*) FROM public.winwin_grant_scopes s WHERE s.grant_id=f.grant_id)<>1
       OR NOT EXISTS(SELECT 1 FROM public.winwin_grant_scopes s WHERE s.grant_id=f.grant_id AND s.scope_key='RECORD');
    IF bad_count<>0 THEN RAISE EXCEPTION 'FAIL: % formations have non-canonical invitation Grants',bad_count; END IF;

    SELECT count(*) INTO bad_count
    FROM public.winwin_invitation_formations f
    LEFT JOIN public.winwin_invitation_membership_issuances i
      ON i.membership_id=f.membership_id AND i.invitation_id=f.invitation_id
    JOIN public.winwin_case_memberships m ON m.membership_id=f.membership_id
    WHERE (f.membership_created AND (i.membership_id IS NULL OR m.source_type<>'INVITATION' OR m.source_reference_id<>f.invitation_id))
       OR (NOT f.membership_created AND i.membership_id IS NOT NULL);
    IF bad_count<>0 THEN RAISE EXCEPTION 'FAIL: % invitation Membership provenance inconsistencies',bad_count; END IF;

    SELECT count(*) INTO bad_count
    FROM public.winwin_invitation_formations f
    JOIN public.winwin_invitation_membership_issuances i ON i.invitation_id=f.invitation_id
    WHERE NOT f.membership_created OR i.membership_id<>f.membership_id;
    IF bad_count<>0 THEN RAISE EXCEPTION 'FAIL: % reused Memberships have new invitation issuance evidence',bad_count; END IF;

    SELECT count(*) INTO bad_count
    FROM public.winwin_invitation_formations f1
    JOIN public.winwin_invitation_formations f2 ON f1.invitation_id<f2.invitation_id
      AND f1.case_id=f2.case_id AND f1.recipient_identity_id=f2.recipient_identity_id
      AND f1.relationship_id<>f2.relationship_id
    JOIN public.winwin_invitation_proposals p1 ON p1.invitation_id=f1.invitation_id
    JOIN public.winwin_invitation_proposals p2 ON p2.invitation_id=f2.invitation_id
    WHERE p1.terms->>'relationship_type'=p2.terms->>'relationship_type'
      AND p1.terms->>'purpose'=p2.terms->>'purpose'
      AND p1.terms->'profile_id'=p2.terms->'profile_id'
      AND p1.terms->'profile_version'=p2.terms->'profile_version'
      AND p1.terms->'capability_scope_tuples'=p2.terms->'capability_scope_tuples'
      AND tstzrange(p1.valid_from,p1.valid_until,'[)') && tstzrange(p2.valid_from,p2.valid_until,'[)');
    IF bad_count<>0 THEN RAISE EXCEPTION 'FAIL: % duplicate equivalent overlapping formations',bad_count; END IF;

    SELECT count(*) INTO bad_count
    FROM public.winwin_invitation_formations f
    LEFT JOIN public.winwin_membership_lifecycle_events e ON e.membership_id=f.membership_id
    WHERE NOT EXISTS(SELECT 1 FROM public.winwin_membership_lifecycle_events x
                     WHERE x.membership_id=f.membership_id AND x.event_type='ACTIVATED')
       OR NOT EXISTS(SELECT 1 FROM public.winwin_relationship_lifecycle_events r
                     WHERE r.relationship_id=f.relationship_id AND r.event_type='ACTIVATED')
       OR NOT EXISTS(SELECT 1 FROM public.winwin_grant_lifecycle_events g
                     WHERE g.grant_id=f.grant_id AND g.event_type='ACTIVATED');
    IF bad_count<>0 THEN RAISE EXCEPTION 'FAIL: % immediate formations lack activation lifecycle evidence',bad_count; END IF;

    RAISE NOTICE 'PASS: acceptance, provenance, validity, exact Grants, duplicate contexts, and lifecycle consistency';
END $$;
