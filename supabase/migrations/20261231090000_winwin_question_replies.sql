-- Voluntary append-only replies, adapted from the jointly reviewed Claude design.
-- No authority is granted here. A separate explicit-consent version is required.
BEGIN;
CREATE TABLE winwin_private.question_replies (
 reply_id UUID PRIMARY KEY,
 question_id UUID NOT NULL,
 case_id UUID NOT NULL,
 body TEXT NOT NULL CHECK(char_length(body)<=300 AND body ~ '[^\s\u00a0\u200b\u3000\ufeff]'),
 author_identity_id UUID NOT NULL,
 author_membership_id UUID NOT NULL,
 authority_relationship_id UUID NOT NULL,
 authority_grant_id UUID NOT NULL,
 account_actor_link_id UUID NOT NULL REFERENCES public.winwin_account_actor_links(account_actor_link_id),
 operation_key UUID NOT NULL,
 request_hash TEXT NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 replied_at TIMESTAMPTZ NOT NULL CHECK(isfinite(replied_at)),
 UNIQUE(account_actor_link_id,operation_key),
 FOREIGN KEY(question_id,case_id) REFERENCES public.winwin_questions(question_id,case_id),
 FOREIGN KEY(authority_grant_id,author_identity_id,author_membership_id,authority_relationship_id,case_id)
 REFERENCES public.winwin_grants(grant_id,grantee_identity_id,membership_id,relationship_id,case_id)
);
CREATE INDEX question_replies_question ON winwin_private.question_replies(question_id,replied_at,reply_id);
REVOKE ALL ON winwin_private.question_replies FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE winwin_private.question_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE winwin_private.question_replies FORCE ROW LEVEL SECURITY;
CREATE TRIGGER trg_question_replies_immutable BEFORE UPDATE OR DELETE ON winwin_private.question_replies
 FOR EACH ROW EXECUTE FUNCTION public.winwin_reject_immutable_row_change();
CREATE FUNCTION winwin_private.question_source_readable(p_identity_id UUID,p_case_id UUID,p_source_version_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.winwin_list_care_updates(p_identity_id,p_case_id) u WHERE u.care_update_version_id=p_source_version_id)
$$;
CREATE FUNCTION public.winwin_reply_to_question(p_selected_identity_id UUID,p_case_id UUID,p_question_id UUID,p_body TEXT,p_idempotency_key UUID)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 content TEXT:=nullif(regexp_replace(p_body,'^[\s\u00a0\u200b\u3000\ufeff]+|[\s\u00a0\u200b\u3000\ufeff]+$','','g'),'');
 link UUID; path RECORD; q public.winwin_questions%ROWTYPE; prior winwin_private.question_replies%ROWTYPE;
 at_time TIMESTAMPTZ; digest TEXT; new_id UUID:=gen_random_uuid();
BEGIN
 link:=winwin_private.invitation_v2_own_link(p_selected_identity_id);
 IF p_case_id IS NULL OR p_question_id IS NULL OR p_idempotency_key IS NULL OR content IS NULL OR char_length(content)>300 OR content='目前知道的是：' THEN RAISE EXCEPTION 'WINWIN_INVALID_INPUT'; END IF;
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'QUESTION_ANSWER','RECORD');
 PERFORM winwin_private.invitation_v2_lock(p_case_id,ARRAY[p_selected_identity_id]);
 SELECT x.* INTO q FROM public.winwin_questions x WHERE x.question_id=p_question_id AND x.case_id=p_case_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('question-reply:'||link::TEXT||':'||p_idempotency_key::TEXT,0));
 IF winwin_private.invitation_v2_own_link(p_selected_identity_id)<>link THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
 at_time:=clock_timestamp();
 SELECT * INTO path FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW','QUESTION_ANSWER'],'RECORD',at_time);
 IF path.grant_id IS NULL OR q.author_identity_id=p_selected_identity_id OR NOT winwin_private.question_source_readable(p_selected_identity_id,p_case_id,q.source_version_id) THEN RAISE EXCEPTION 'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'; END IF;
 digest:=winwin_private.request_hash(jsonb_build_object('domain','WINWIN_QUESTION_REPLY/1','identity',p_selected_identity_id,'case',p_case_id,'question',p_question_id,'body',content));
 SELECT r.* INTO prior FROM winwin_private.question_replies r WHERE r.account_actor_link_id=link AND r.operation_key=p_idempotency_key;
 IF FOUND THEN
  IF prior.request_hash<>digest THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
  RETURN jsonb_build_object('reply_id',prior.reply_id,'question_id',prior.question_id,'replied_at',prior.replied_at);
 END IF;
 IF (SELECT f.state FROM public.winwin_question_followups f WHERE f.question_id=p_question_id ORDER BY f.row_version DESC LIMIT 1)='RESOLVED' THEN RAISE EXCEPTION 'WINWIN_CONFLICT'; END IF;
 INSERT INTO winwin_private.question_replies(reply_id,question_id,case_id,body,author_identity_id,author_membership_id,authority_relationship_id,authority_grant_id,account_actor_link_id,operation_key,request_hash,replied_at)
 VALUES(new_id,p_question_id,p_case_id,content,p_selected_identity_id,path.membership_id,path.relationship_id,path.grant_id,link,p_idempotency_key,digest,at_time);
 RETURN jsonb_build_object('reply_id',new_id,'question_id',p_question_id,'replied_at',at_time);
END $$;
CREATE FUNCTION public.winwin_list_question_replies(p_selected_identity_id UUID,p_case_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE may_answer BOOLEAN; BEGIN
 IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'WINWIN_UNAUTHENTICATED'; END IF;
 PERFORM winwin_private.core_require(p_selected_identity_id,p_case_id,'RECORD_VIEW','RECORD');
 may_answer:=EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p_selected_identity_id,p_case_id,ARRAY['RECORD_VIEW','QUESTION_ANSWER'],'RECORD',statement_timestamp()));
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('question_id',q.question_id,'asked_by_display_name',winwin_private.action_display_name(q.author_identity_id),'is_asker',q.author_identity_id=p_selected_identity_id,
 'can_reply',may_answer AND q.author_identity_id<>p_selected_identity_id AND latest.state IS DISTINCT FROM 'RESOLVED',
 'replies',coalesce((SELECT jsonb_agg(jsonb_build_object('reply_id',r.reply_id,'author_display_name',winwin_private.action_display_name(r.author_identity_id),'is_own',r.author_identity_id=p_selected_identity_id,'body',r.body,'replied_at',r.replied_at) ORDER BY r.replied_at,r.reply_id)
 FROM winwin_private.question_replies r WHERE r.question_id=q.question_id AND r.case_id=q.case_id),'[]'::jsonb)) ORDER BY q.created_at,q.question_id)
 FROM public.winwin_list_care_updates(p_selected_identity_id,p_case_id) u JOIN public.winwin_questions q ON q.source_version_id=u.care_update_version_id AND q.case_id=p_case_id
 LEFT JOIN LATERAL(SELECT f.state FROM public.winwin_question_followups f WHERE f.question_id=q.question_id ORDER BY f.row_version DESC LIMIT 1) latest ON true),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION winwin_private.question_source_readable(UUID,UUID,UUID),public.winwin_reply_to_question(UUID,UUID,UUID,TEXT,UUID),public.winwin_list_question_replies(UUID,UUID) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.winwin_reply_to_question(UUID,UUID,UUID,TEXT,UUID),public.winwin_list_question_replies(UUID,UUID) TO authenticated;
COMMENT ON TABLE winwin_private.question_replies IS 'Append-only voluntary replies; not a resolution, assignment or clinical record.';
NOTIFY pgrst,'reload schema';
COMMIT;
