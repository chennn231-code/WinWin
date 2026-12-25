\set ON_ERROR_STOP on
DO $$ DECLARE item RECORD; digest TEXT; proposal public.winwin_invitation_proposals%ROWTYPE; BEGIN
    FOR item IN SELECT * FROM winwin_proposal_harness.baseline LOOP
        EXECUTE format('SELECT winwin_private.request_hash(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb)) FROM public.%I t',item.table_name) INTO digest;
        IF digest<>item.digest THEN RAISE EXCEPTION 'FAIL: proposal changed domain state %',item.table_name; END IF;
    END LOOP;
    IF (SELECT count(*) FROM public.winwin_invitation_proposals)<>1 THEN RAISE EXCEPTION 'FAIL: expected one proposal after concurrent client submissions'; END IF;
    SELECT * INTO STRICT proposal FROM public.winwin_invitation_proposals;
    IF proposal.recipient_identity_id<>'b2000000-0000-4000-8000-000000000003' OR proposal.case_id<>'c5000000-0000-4000-8000-000000000001'
       OR proposal.proposer_identity_id<>'b2000000-0000-4000-8000-000000000001'
       OR proposal.proposer_membership_id<>(SELECT membership_id FROM winwin_proposal_harness.paths WHERE label='issuer')
       OR proposal.authority_grant_id<>(SELECT grant_id FROM winwin_proposal_harness.paths WHERE label='issuer')
       OR proposal.authority_relationship_id<>(SELECT relationship_id FROM winwin_proposal_harness.paths WHERE label='issuer')
       OR proposal.account_actor_link_id<>(SELECT account_actor_link_id FROM public.winwin_account_actor_links
            WHERE provider_key='SUPABASE' AND provider_subject_id=(SELECT subject::TEXT FROM winwin_proposal_harness.subjects WHERE label='a') AND ended_at IS NULL)
       OR proposal.terms<>winwin_private.validate_basic_collaborator_terms(proposal.case_id,proposal.recipient_identity_id,winwin_proposal_harness.terms()) THEN
        RAISE EXCEPTION 'FAIL: proposal attribution/proof'; END IF;
    IF proposal.proposal_hash<>winwin_private.request_hash(jsonb_build_object('invitation_id',proposal.invitation_id,'terms',proposal.terms,
        'account_actor_link_id',proposal.account_actor_link_id,'proposer_identity_id',proposal.proposer_identity_id,
        'proposer_membership_id',proposal.proposer_membership_id,'authority_relationship_id',proposal.authority_relationship_id,
        'authority_grant_id',proposal.authority_grant_id,'proposed_at',extract(epoch FROM proposal.proposed_at))) THEN
        RAISE EXCEPTION 'FAIL: proposal evidence digest'; END IF;
    IF EXISTS(SELECT 1 FROM public.winwin_case_memberships WHERE identity_id=proposal.recipient_identity_id AND case_id=proposal.case_id) THEN
        RAISE EXCEPTION 'FAIL: recipient participation materialized'; END IF;
END $$;
\echo PASS: one attributed immutable proposal; complete domain state unchanged, no participation/authority/responsibility mutation
