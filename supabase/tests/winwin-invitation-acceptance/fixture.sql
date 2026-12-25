\set ON_ERROR_STOP on
CREATE SCHEMA winwin_acceptance_harness;
REVOKE ALL ON SCHEMA winwin_acceptance_harness FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE winwin_acceptance_harness.invitations(label TEXT PRIMARY KEY,args JSONB NOT NULL);
CREATE TABLE winwin_acceptance_harness.members(label TEXT PRIMARY KEY,membership_id UUID NOT NULL);
CREATE FUNCTION winwin_acceptance_harness.case_id(n INTEGER) RETURNS UUID LANGUAGE SQL AS $$
 SELECT ('d5000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
CREATE FUNCTION winwin_acceptance_harness.login(label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
 PERFORM set_config('request.jwt.claim.sub',(SELECT subject::text FROM winwin_proposal_harness.subjects s WHERE s.label=login.label),false); END $$;
CREATE FUNCTION winwin_acceptance_harness.propose(label TEXT,n INTEGER,purpose TEXT,starts TEXT DEFAULT '2000-01-01T00:00:00Z',ends TEXT DEFAULT '2099-01-01T00:00:00Z',expiry TEXT DEFAULT '2098-01-01T00:00:00Z',proposer UUID DEFAULT 'b2000000-0000-4000-8000-000000000001',proposer_account TEXT DEFAULT 'a')
RETURNS VOID LANGUAGE plpgsql AS $$ DECLARE p RECORD; BEGIN
 PERFORM winwin_acceptance_harness.login(proposer_account);
 SELECT * INTO p FROM public.winwin_propose_invitation(proposer,winwin_acceptance_harness.case_id(n),
 'b2000000-0000-4000-8000-000000000003',winwin_proposal_harness.terms(winwin_acceptance_harness.case_id(n))||
 jsonb_build_object('purpose',purpose,'valid_from',starts,'valid_until',ends,'expires_at',expiry),gen_random_uuid());
 INSERT INTO winwin_acceptance_harness.invitations VALUES(label,jsonb_build_object('p_selected_identity_id','b2000000-0000-4000-8000-000000000003',
 'p_case_id',winwin_acceptance_harness.case_id(n),'p_invitation_id',p.invitation_id,'p_terms_hash',p.terms_hash,'p_proposal_hash',p.proposal_hash));
END $$;
CREATE FUNCTION winwin_acceptance_harness.accept(label TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$ DECLARE a JSONB; r JSONB; BEGIN
 SELECT args INTO STRICT a FROM winwin_acceptance_harness.invitations i WHERE i.label=accept.label;
 SELECT to_jsonb(t) INTO r FROM public.winwin_accept_invitation((a->>'p_selected_identity_id')::uuid,(a->>'p_case_id')::uuid,
 (a->>'p_invitation_id')::uuid,a->>'p_terms_hash',a->>'p_proposal_hash') t; RETURN r;
END $$;
CREATE FUNCTION winwin_acceptance_harness.issue(label TEXT,n INTEGER,state TEXT,ends TIMESTAMPTZ DEFAULT NULL) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE m UUID; BEGIN
 SELECT membership_id INTO m FROM winwin_private.create_membership_with_issuer('b2000000-0000-4000-8000-000000000001',
 (SELECT membership_id FROM winwin_proposal_harness.paths WHERE paths.label='accept-issuer-'||n),winwin_acceptance_harness.case_id(n),
 'b2000000-0000-4000-8000-000000000003','2000-01-01Z',ends,gen_random_uuid());
 IF state NOT IN ('WAITING_START','ENDED_PENDING','REVOKED_PENDING') THEN PERFORM winwin_private.record_membership_lifecycle_event(m,'ACTIVATED',gen_random_uuid(),gen_random_uuid()); END IF;
 IF state IN ('REVOKED','ENDED','ENDED_PENDING','REVOKED_PENDING') THEN
   PERFORM winwin_private.record_membership_lifecycle_event(m,CASE WHEN state LIKE '%_PENDING' THEN split_part(state,'_',1) ELSE state END,gen_random_uuid(),gen_random_uuid());
 END IF;
 INSERT INTO winwin_acceptance_harness.members VALUES(label,m); RETURN m;
END $$;
DO $$ BEGIN FOR n IN 1..20 LOOP
 INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES(winwin_acceptance_harness.case_id(n),'b2000000-0000-4000-8000-000000000001');
 PERFORM winwin_proposal_harness.path('accept-issuer-'||n,'b2000000-0000-4000-8000-000000000001',winwin_acceptance_harness.case_id(n),true);
 END LOOP; END $$;
INSERT INTO public.winwin_grant_capabilities(grant_id,capability_key)
 SELECT grant_id,'ACCESS_REVOKE' FROM winwin_proposal_harness.paths WHERE label LIKE 'accept-issuer-%';
SELECT winwin_acceptance_harness.issue('reuse',2,'ACTIVATED');
SELECT winwin_acceptance_harness.issue('revoked',3,'REVOKED');
SELECT winwin_acceptance_harness.issue('pending',5,'WAITING_START');
SELECT winwin_acceptance_harness.issue('ended-pending',13,'ENDED_PENDING');
SELECT winwin_acceptance_harness.issue('recipient-revoke-race',18,'ACTIVATED');
SELECT winwin_acceptance_harness.issue('pending-race',19,'WAITING_START');
SELECT winwin_acceptance_harness.issue('revoked-generation',20,'REVOKED');
SELECT winwin_proposal_harness.path('legacy', 'b2000000-0000-4000-8000-000000000003',winwin_acceptance_harness.case_id(6),false);
SELECT winwin_acceptance_harness.issue('ending',9,'ACTIVATED');
SELECT winwin_acceptance_harness.issue('bounded',11,'ACTIVATED',clock_timestamp()+interval '1 hour');
SELECT winwin_acceptance_harness.propose('same',1,'Context 1');
SELECT winwin_acceptance_harness.propose('reuse',2,'Context 2');
SELECT winwin_acceptance_harness.propose('different-a',3,'Context 3A');
SELECT winwin_acceptance_harness.propose('different-b',3,'Context 3B');
SELECT winwin_acceptance_harness.propose('collision-a',4,'Context 4');
SELECT winwin_acceptance_harness.propose('collision-b',4,'Context 4','2000-01-01T00:00:00Z','2099-01-01T00:00:00Z','2097-01-01T00:00:00Z');
SELECT winwin_acceptance_harness.propose('pending',5,'Context 5');
SELECT winwin_acceptance_harness.propose('legacy',6,'Synthetic proposal verification');
SELECT winwin_acceptance_harness.propose('revoke-race',8,'Context 8');
SELECT winwin_acceptance_harness.propose('end-race',9,'Context 9');
SELECT winwin_acceptance_harness.propose('create-race',10,'Context 10');
SELECT winwin_acceptance_harness.propose('bounded',11,'Context 11');
SELECT winwin_acceptance_harness.propose('future-a',12,'Context 12A','2097-01-01T00:00:00Z');
SELECT winwin_acceptance_harness.propose('future-b',12,'Context 12B','2097-01-01T00:00:00Z');
SELECT winwin_acceptance_harness.propose('unbounded',12,'Unbounded', '2000-01-01T00:00:00Z',NULL);
SELECT winwin_acceptance_harness.propose('ended-pending',13,'Ended pending');
SELECT winwin_acceptance_harness.propose('race-same',14,'Concurrent same invitation');
SELECT winwin_proposal_harness.path('accept-second-proposer','b2000000-0000-4000-8000-000000000002',winwin_acceptance_harness.case_id(15),TRUE);
SELECT winwin_acceptance_harness.propose('race-collision-a',15,'Concurrent equivalent context');
SELECT winwin_acceptance_harness.propose('race-collision-b',15,'Concurrent equivalent context','2000-01-01T00:00:00Z','2099-01-01T00:00:00Z','2097-01-01T00:00:00Z',
 'b2000000-0000-4000-8000-000000000002','b');
SELECT winwin_acceptance_harness.propose('race-member-a',16,'Concurrent member context A');
SELECT winwin_acceptance_harness.propose('race-member-b',16,'Concurrent member context B');
SELECT winwin_acceptance_harness.propose('race-proposer-revoke',17,'Concurrent proposer revoke');
SELECT winwin_acceptance_harness.propose('race-recipient-revoke',18,'Concurrent recipient revoke');
SELECT winwin_acceptance_harness.propose('race-pending-state',19,'Concurrent pending state change');
SELECT winwin_acceptance_harness.propose('revoked-generation',20,'Revoked generation replacement');
SELECT winwin_acceptance_harness.propose('expired-invitation',12,'Expired invitation',
 '2000-01-01T00:00:00Z','2099-01-01T00:00:00Z',
 to_char((clock_timestamp()+interval '1 second') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
SELECT winwin_acceptance_harness.login('a');
INSERT INTO public.winwin_care_needs(care_need_id,case_id,label) VALUES('d9000000-0000-4000-8000-000000000001',winwin_acceptance_harness.case_id(1),'Acceptance read verification');
SELECT public.winwin_publish_care_update('b2000000-0000-4000-8000-000000000001',winwin_acceptance_harness.case_id(1),
 'd9000000-0000-4000-8000-000000000001','OBSERVATION','Shared fixture','Synthetic content',NULL,'CASE_SHARED',gen_random_uuid());
CREATE TABLE winwin_acceptance_harness.original_members AS
 SELECT m.membership_id,to_jsonb(m) AS member,to_jsonb(i) AS issuance,
 (SELECT jsonb_agg(to_jsonb(e) ORDER BY event_order) FROM public.winwin_membership_lifecycle_events e WHERE e.membership_id=m.membership_id) AS events
 FROM public.winwin_case_memberships m LEFT JOIN public.winwin_membership_issuances i USING(membership_id)
 WHERE m.membership_id IN (SELECT membership_id FROM winwin_acceptance_harness.members WHERE label IN ('reuse','revoked','pending','ended-pending','bounded'));
