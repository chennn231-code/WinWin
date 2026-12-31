import { expect,it,vi } from 'vitest';
import { V2CollaborationRepository,decodeActionEnding,decodeV2Preview,decodeV2Invitation } from '../src/core-mvp/v2Collaboration';
const identity='11111111-1111-4111-8111-111111111111',caseId='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const hash='a'.repeat(64),terms={profile_id:'BASIC_COLLABORATOR',profile_version:2,capability_scope_tuples:['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','RECORD_VIEW'].map(capability=>({capability,scope:'RECORD'})),case_id:caseId,recipient_identity_id:other,valid_from:'2026-12-01T00:00:00.000001Z',valid_until:'2027-03-01T00:00:00.000001Z',expires_at:'2026-12-08T00:00:00.000001Z'};
const preview={preview_id:other,preview_expires_at:'2026-12-01T00:15:00Z',terms,terms_hash:hash};
it('retains literal server terms and microsecond text without client normalization',()=>{const decoded=decodeV2Preview(preview);expect(decoded.terms).toEqual(terms);expect(decoded.terms).not.toBe(terms);});
it.each([null,{...preview,terms_hash:'wrong'},{...preview,terms:{...terms,profile_version:1}},{...preview,terms:{...terms,valid_until:'not a date'}}])('rejects malformed versioned preview',value=>expect(()=>decodeV2Preview(value)).toThrow('WINWIN_INVALID_RESPONSE'));
it('does not invent reason fields when the database omits them for the caller',()=>{
 const decoded=decodeActionEnding({action_id:identity,cycle_id:other,ended:true,can_decline:false,can_withdraw:false,can_view_reason:false,end_reason:'DECLINED',ended_at:'2026-12-01T00:00:00Z',ended_by_display_name:'合成成員'});
 expect(Object.hasOwn(decoded,'reason_category')).toBe(false);expect(Object.hasOwn(decoded,'reason_detail')).toBe(false);
 expect(()=>decodeActionEnding({...decoded,reason_detail:'不得顯示'})).toThrow('WINWIN_INVALID_RESPONSE');
});
it('reads received and sent invitations through V2 discovery instead of the V1 workspace',async()=>{
 const rpc=vi.fn().mockResolvedValue([]),repository=new V2CollaborationRepository(rpc);
 await repository.received(identity);await repository.sent(identity,caseId);
 expect(rpc.mock.calls.map(([name])=>name)).toEqual(['winwin_list_received_invitations_v2','winwin_list_sent_invitations_v2']);
});
it('previews new and upgrade invitations with exact target references',async()=>{
 const rpc=vi.fn().mockResolvedValue(preview),repository=new V2CollaborationRepository(rpc);
 await repository.preview(identity,caseId,{email:'synthetic@example.test'});expect(rpc).toHaveBeenLastCalledWith('winwin_preview_invitation_v2',{p_selected_identity_id:identity,p_case_id:caseId,p_intent:'NEW_COLLABORATOR',p_recipient_email:'synthetic@example.test'});
 await repository.preview(identity,caseId,{membershipId:other,sourceInvitationId:identity});expect(rpc).toHaveBeenLastCalledWith('winwin_preview_invitation_v2',{p_selected_identity_id:identity,p_case_id:caseId,p_intent:'UPGRADE',p_target_membership_id:other,p_source_invitation_id:identity});
});
it('proposes using exactly the preview terms and stable operation key',async()=>{
 const rpc=vi.fn().mockResolvedValue({}),repository=new V2CollaborationRepository(rpc);
 await repository.execute(identity,caseId,'invite_v2_propose',{preview_id:other,terms},identity);
 expect(rpc).toHaveBeenCalledWith('winwin_propose_invitation_v2',{p_selected_identity_id:identity,p_case_id:caseId,p_preview_id:other,p_terms:terms,p_idempotency_key:identity});
});
it('accepts using both server evidence hashes and does not regenerate expiry or grant terms',async()=>{
 const rpc=vi.fn().mockResolvedValue({}),repository=new V2CollaborationRepository(rpc);
 await repository.execute(identity,undefined,'invite_v2_accept',{case_id:caseId,invitation_id:other,terms_hash:hash,proposal_hash:hash},identity);
 expect(rpc).toHaveBeenCalledWith('winwin_accept_invitation_v2',{p_selected_identity_id:identity,p_case_id:caseId,p_invitation_id:other,p_terms_hash:hash,p_proposal_hash:hash});
});
it('declines without asking for a reason and retains exact action cycle and version',async()=>{
 const rpc=vi.fn().mockResolvedValue({}),repository=new V2CollaborationRepository(rpc);
 await repository.execute(identity,caseId,'action_decline',{action_id:identity,cycle_id:other,expected_version:1},other);
 expect(rpc).toHaveBeenCalledWith('winwin_decline_action',{p_selected_identity_id:identity,p_case_id:caseId,p_action_id:identity,p_cycle_id:other,p_expected_version:1,p_idempotency_key:other,p_reason_category:'PREFER_NOT_TO_SAY',p_reason_detail:null});
});
it('sends manager withdrawal reason only to its formal operation',async()=>{
 const rpc=vi.fn().mockResolvedValue({}),repository=new V2CollaborationRepository(rpc);
 await repository.execute(identity,caseId,'action_withdraw',{action_id:identity,cycle_id:other,expected_version:1,reason:'合成安排變更'},other);
 expect(rpc.mock.calls[0][0]).toBe('winwin_withdraw_assigned_action');expect(rpc.mock.calls[0][1].p_reason).toBe('合成安排變更');
});
it('does not fall back after a V2 failure, and leaves existing operations to their current handler',async()=>{
 const rpc=vi.fn().mockRejectedValue(new Error('WINWIN_PREVIEW_EXPIRED')),repository=new V2CollaborationRepository(rpc);
 await expect(repository.execute(identity,caseId,'invite_v2_propose',{preview_id:other,terms},identity)).rejects.toThrow('WINWIN_PREVIEW_EXPIRED');
 rpc.mockClear();expect(await repository.execute(identity,caseId,'publish',{},identity)).toBe(false);expect(rpc).not.toHaveBeenCalled();
});
it('requires explicit currently-effective metadata instead of inferring authority from accepted status',()=>{
 expect(()=>decodeV2Invitation({invitation_id:other,case_id:caseId,intent:'UPGRADE',status:'ACCEPTED',terms_hash:hash})).toThrow('WINWIN_INVALID_RESPONSE');
});
it('accepts the actual sent-list projection without inventing unavailable evidence hashes',()=>{
 const item=decodeV2Invitation({invitation_id:other,case_id:caseId,intent:'NEW_COLLABORATOR',status:'PENDING',profile_version:2,recipient_display_name:'合成成員',terms_hash:undefined,currently_effective:false});
 expect(item.terms_hash).toBeUndefined();
});
it('rejects a preview that adds authority outside the fixed versioned profile',()=>{
 expect(()=>decodeV2Preview({...preview,terms:{...terms,capability_scope_tuples:[...terms.capability_scope_tuples,{capability:'QUESTION_ANSWER',scope:'RECORD'}]}})).toThrow('WINWIN_INVALID_RESPONSE');
});
