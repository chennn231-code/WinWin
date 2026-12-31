/** Versioned database RPC boundary. No demo state or client-invented authority. */
export type DatabaseRpc = (name:string,args:Record<string,unknown>)=>Promise<unknown>;
export interface V2Invitation {
 invitation_id:string;case_id:string;intent:string;status:string;terms_hash?:string;proposal_hash?:string;
 inviter_display_name?:string;recipient_display_name?:string;expires_at?:string;valid_until?:string;
 membership_id?:string|null;currently_effective:boolean;terms?:Record<string,unknown>;
}
export interface V2Preview { preview_id:string;preview_expires_at:string;terms:Record<string,unknown>;terms_hash:string; }
export interface ActionEnding {
 action_id:string;cycle_id:string;ended:boolean;can_decline:boolean;can_withdraw:boolean;can_view_reason:boolean;
 end_reason?:string;ended_at?:string;ended_by_display_name?:string|null;reason_category?:string|null;reason_detail?:string|null;
}
const fail=():never=>{throw new Error('WINWIN_INVALID_RESPONSE');};
const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail();
const text=(v:unknown):string=>typeof v==='string'?v:fail();
const id=(v:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text(v))?text(v):fail();
const hash=(v:unknown)=>/^[0-9a-f]{64}$/.test(text(v))?text(v):fail();
const bool=(v:unknown)=>typeof v==='boolean'?v:fail();
const date=(v:unknown)=>Number.isFinite(Date.parse(text(v)))?text(v):fail();
function validateTerms(terms:Record<string,unknown>) {
 id(terms.case_id);id(terms.recipient_identity_id);date(terms.valid_from);date(terms.valid_until);date(terms.expires_at);
 if(terms.profile_id!=='BASIC_COLLABORATOR'||terms.profile_version!==2||!Array.isArray(terms.capability_scope_tuples))fail();
 const tuples=terms.capability_scope_tuples;
 if(!Array.isArray(tuples))return fail();
 const expected=['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','RECORD_VIEW'];
 if(tuples.length!==expected.length)fail();
 tuples.forEach((tuple,index)=>{const row=object(tuple);if(row.capability!==expected[index]||row.scope!=='RECORD'||Object.keys(row).sort().join(',')!=='capability,scope')fail();});
}
export function decodeV2Preview(value:unknown):V2Preview {
 const r=object(value),terms=object(r.terms);
 validateTerms(terms);
 return{preview_id:id(r.preview_id),preview_expires_at:date(r.preview_expires_at),terms:structuredClone(terms),terms_hash:hash(r.terms_hash)};
}
export function decodeV2Invitation(value:unknown):V2Invitation {
 const r=object(value);const result:V2Invitation={invitation_id:id(r.invitation_id),case_id:id(r.case_id),intent:text(r.intent),status:text(r.status),currently_effective:bool(r.currently_effective)};
 for(const k of ['inviter_display_name','recipient_display_name'] as const)if(r[k]!==undefined)result[k]=text(r[k]);
 for(const k of ['expires_at','valid_until'] as const)if(r[k]!==undefined)result[k]=date(r[k]);
 if(r.membership_id!==undefined)result.membership_id=r.membership_id===null?null:id(r.membership_id);
 if(r.terms_hash!==undefined)result.terms_hash=hash(r.terms_hash);
 if(r.proposal_hash!==undefined)result.proposal_hash=hash(r.proposal_hash);
 if(r.terms!==undefined){result.terms=structuredClone(object(r.terms));validateTerms(result.terms);if(result.terms.case_id!==result.case_id)fail();}
 return result;
}
export function decodeActionEnding(value:unknown):ActionEnding {
 const r=object(value);const out:ActionEnding={action_id:id(r.action_id),cycle_id:id(r.cycle_id),ended:bool(r.ended),can_decline:bool(r.can_decline),can_withdraw:bool(r.can_withdraw),can_view_reason:bool(r.can_view_reason)};
 if(out.ended){out.end_reason=text(r.end_reason);out.ended_at=date(r.ended_at);out.ended_by_display_name=r.ended_by_display_name===null?null:text(r.ended_by_display_name);}
 for(const k of ['reason_category','reason_detail'] as const)if(Object.hasOwn(r,k)){if(!out.can_view_reason)fail();out[k]=r[k]===null?null:text(r[k]);}
 return out;
}
export function isV2CollaborationOperation(operation:string) { return ['invite_v2_propose','invite_v2_accept','invite_v2_withdraw','action_decline','action_withdraw'].includes(operation); }

export class V2CollaborationRepository {
 constructor(private readonly rpc:DatabaseRpc){}
 async received(identityId:string){const rows=await this.rpc('winwin_list_received_invitations_v2',{p_selected_identity_id:identityId});if(!Array.isArray(rows))return fail();return rows.map(value=>{const item=decodeV2Invitation(value);if(!item.terms_hash||!item.proposal_hash)fail();return item;});}
 async sent(identityId:string,caseId:string){const rows=await this.rpc('winwin_list_sent_invitations_v2',{p_selected_identity_id:identityId,p_case_id:caseId});if(!Array.isArray(rows))return fail();return rows.map(decodeV2Invitation);}
 async invitation(identityId:string,invitationId:string){const item=decodeV2Invitation(await this.rpc('winwin_get_invitation_v2',{p_selected_identity_id:identityId,p_invitation_id:invitationId}));if(!item.terms||!item.terms_hash||!item.proposal_hash||item.invitation_id!==invitationId||item.terms.recipient_identity_id!==identityId||item.terms.case_id!==item.case_id)fail();return item;}
 async preview(identityId:string,caseId:string,input:{email:string}|{membershipId:string;sourceInvitationId:string}){
  return decodeV2Preview(await this.rpc('winwin_preview_invitation_v2',{p_selected_identity_id:identityId,p_case_id:caseId,p_intent:'email' in input?'NEW_COLLABORATOR':'UPGRADE',...('email' in input?{p_recipient_email:input.email}:{p_target_membership_id:input.membershipId,p_source_invitation_id:input.sourceInvitationId})}));
 }
 async ending(identityId:string,caseId:string,actionId:string,cycleId:string){return decodeActionEnding(await this.rpc('winwin_get_action_ending',{p_selected_identity_id:identityId,p_case_id:caseId,p_action_id:actionId,p_cycle_id:cycleId}));}
 /** Returns false for existing commands; callers retain the established command path. */
 async execute(identityId:string,caseId:string|undefined,operation:string,payload:Record<string,unknown>,key:string):Promise<boolean>{
  const common={p_selected_identity_id:identityId,p_case_id:caseId??payload.case_id};
  if(operation==='invite_v2_propose'){await this.rpc('winwin_propose_invitation_v2',{...common,p_preview_id:payload.preview_id,p_terms:payload.terms,p_idempotency_key:key});return true;}
  if(operation==='invite_v2_accept'){await this.rpc('winwin_accept_invitation_v2',{...common,p_invitation_id:payload.invitation_id,p_terms_hash:payload.terms_hash,p_proposal_hash:payload.proposal_hash});return true;}
  if(operation==='invite_v2_withdraw'){await this.rpc('winwin_withdraw_invitation_v2',{...common,p_invitation_id:payload.invitation_id});return true;}
  if(operation==='action_decline'||operation==='action_withdraw'){
   const target={...common,p_action_id:payload.action_id,p_cycle_id:payload.cycle_id,p_expected_version:payload.expected_version,p_idempotency_key:key};
   await this.rpc(operation==='action_decline'?'winwin_decline_action':'winwin_withdraw_assigned_action',operation==='action_decline'?{...target,p_reason_category:'PREFER_NOT_TO_SAY',p_reason_detail:null}:{...target,p_reason:payload.reason});return true;
  }
  return false;
 }
}
