import { supabase } from '../lib/supabase';
export interface Invitation { invitation_id: string; case_id: string; inviter?: string; recipient?: string; membership_id?: string; terms_hash: string; proposal_hash: string; expires_at?: string; status: string }
export interface Update { care_update_id: string; care_update_version_id: string; content: string; source_description: string; author: string; occurred_at: string | null; published_at: string }
export interface Followup { state: string; note: string; outcome_kind?: string; actor_display_name?: string; row_version: number; occurred_at: string }
export interface Question { question_id: string; source_version_id: string; title: string; state: string; row_version: number; created_at: string; followups: Followup[] }
export interface Candidate { identity_id: string; membership_id: string; display_name: string }
export interface History { cycle_id: string; assignee_display_name: string; assigner_display_name?: string; assigned_at: string; accepted_at: string | null; started_at: string | null; completed_at: string | null; ended_at: string | null; end_reason: string | null }
export interface Action { action_id: string; cycle_id: string; title: string; state: string; row_version: number; can_accept: boolean; can_start: boolean; can_complete: boolean; assignee_display_name: string; question_id: string; result_note: string | null; history: History[]; candidates: Candidate[] }
export interface Workspace { cases: { case_id: string; label: string }[]; invitations: Invitation[] }
export interface CaseData { can_reassign?: boolean; care_needs?: {care_need_id:string;care_need_label:string}[]; can_manage_facts?: boolean; members?: {identity_id:string;membership_id:string;display_name:string;relationship:string;valid_until:string|null}[]; label: string; can_publish: boolean; can_ask: boolean; can_resolve: boolean; can_invite: boolean; updates: Update[]; questions: Question[]; actions: Action[]; invitations?: Invitation[] }
export async function coreRpc<T>(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
 const {data,error}=await supabase.rpc(name,args).abortSignal(signal ?? AbortSignal.timeout(15000));
 if(error && ['WINWIN_PASSWORD_SIGNIN_REQUIRED','WINWIN_SESSION_REVOKED','WINWIN_RECOVERY_SESSION_RESTRICTED'].includes(error.message)) window.dispatchEvent(new Event('winwin-session-invalid'));
 if(error && !error.message.startsWith('WINWIN_')) { void supabase.rpc('winwin_report_client_error',{p_event_id:crypto.randomUUID(),p_area:['winwin_core_command','winwin_care_facts_command','winwin_close_unavailable_responsibilities','winwin_propose_invitation_v3','winwin_accept_invitation_v3','winwin_withdraw_invitation_v3','winwin_propose_invitation_v2','winwin_accept_invitation_v2','winwin_withdraw_invitation_v2','winwin_decline_action','winwin_withdraw_assigned_action','winwin_reply_to_question'].includes(name)?'mutation':['winwin_core_case','winwin_core_case_details','winwin_list_action_assignees','winwin_get_action_ending','winwin_list_sent_invitations_v3','winwin_list_sent_invitations_v2','winwin_list_question_replies'].includes(name)?'case':'workspace',p_code:error.message.toLowerCase().includes('timeout')?'TIMEOUT':'SERVER'}).abortSignal(AbortSignal.timeout(3000)).then(()=>{}); }
 if(error) throw new Error(error.message.startsWith('WINWIN_') ? error.message : 'UNAVAILABLE');
 return data as T;
}
export function collaborationError(error: unknown) {
 const code=error instanceof Error ? error.message : '';
 if(code==='WINWIN_INVALID_RESPONSE') return '目前無法確認資料內容，請稍後重新讀取';
 if(code==='WINWIN_PREVIEW_EXPIRED') return '預覽已過期，請重新預覽並確認條款後再送出。';
 if(code==='WINWIN_UPGRADE_SOURCE_NOT_ELIGIBLE') return '原協作關係已改變，請重新確認目前的邀請條件。';
 if(code==='WINWIN_INVALID_INPUT') return '內容格式不符合要求，請檢查並修正後再送出。';
 if(code==='WINWIN_FORMATION_CONFLICT')return '目前已有相同或較新的協作權限，請更新資料後確認';
 if(code.includes('CONFLICT')) return '資料已更新或操作狀態已改變。請重新整理後確認，再操作。';
 if(code.includes('WITHDRAWN')) return '這份邀請已撤回，無法接受。';
 if(code.includes('EXPIRED') || code.includes('INVALID_INVITATION') || code.includes('INVITATION_NOT_ELIGIBLE')) return '邀請已過期或條件已改變，請邀請人重新邀請。';
 if(code.includes('RECIPIENT_NOT_READY')) return '無法邀請此帳號。請確認對方已註冊並完成首次身分設定。';
 if(code.includes('SESSION_REVOKED') || code.includes('RECOVERY_SESSION') || code.includes('AUTHORIZED') || code.includes('ELIGIBLE') || code.includes('UNAUTHENTICATED')) return '目前無權限或登入已失效。請重新確認身分與個案權限。';
 return '暫時無法完成。請檢查連線後重試；重試會使用同一筆操作編號。';
}
// Persist only hashes and operation IDs so an uncertain network result survives reload.
// No care content or credentials are written to this store.
export async function commandKey(identity: string, operation: string, payload: Record<string, unknown>) {
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([identity,operation,commandIdentityPayload(operation,payload)])));
 const storeKey='winwin-command:'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
 let key=sessionStorage.getItem(storeKey); const reused=key!==null; if(!key) {key=crypto.randomUUID();sessionStorage.setItem(storeKey,key);} return {key,storeKey,reused};
}

// Private reason text belongs only in the in-memory retry payload and formal RPC.
export function commandIdentityPayload(operation:string,payload:Record<string,unknown>) {
 if(operation==='question_reply')return{case_id:payload.case_id,question_id:payload.question_id};
 return operation==='action_withdraw'?{case_id:payload.case_id,action_id:payload.action_id,cycle_id:payload.cycle_id,expected_version:payload.expected_version}:payload;
}
