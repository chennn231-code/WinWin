import { useEffect,useRef,useState,type FormEvent } from 'react';
import { coreRpc,collaborationError,type Action } from './collaboration';
import { V2CollaborationRepository,V3CollaborationRepository,type V2Invitation,type V2Preview,type ActionEnding } from './v2Collaboration';
export type CoreCommandRun=(operation:string,payload:Record<string,unknown>,explicitRetry?:boolean,draftKey?:string)=>Promise<boolean>;
export const v2Repository=new V2CollaborationRepository((name,args)=>coreRpc<unknown>(name,args));
export const v3Repository=new V3CollaborationRepository((name,args)=>coreRpc<unknown>(name,args));
const time=(value:unknown)=>typeof value==='string'&&!Number.isNaN(Date.parse(value))?new Date(value).toLocaleString('zh-TW'):'未提供';
function Terms({terms}:{terms:Record<string,unknown>}) {
 return <div className="core-invitation-terms"><p>接受後可閱讀這個個案共同分享的照顧紀錄、工作與責任歷史，並接受、開始、完成或婉拒邀請給你的工作</p><p>{terms.profile_version===3?'可自願回覆問題；回覆不代表接手工作，也不會標示問題已解決。不要求必答或下班回覆，原有權限不變':'不包含回覆問題的權限；邀請不等於已接手工作'}</p><p>不包含個案基本資料、成員管理或提問的權限</p><dl><dt>個案代碼</dt><dd>{String(terms.case_id).slice(-8)}</dd><dt>協作開始</dt><dd>{time(terms.valid_from)}</dd><dt>協作結束</dt><dd>{time(terms.valid_until)}</dd><dt>邀請有效至</dt><dd>{time(terms.expires_at)}</dd></dl><p>期限依本次預覽為準，接受不會重新延長</p></div>;
}
export function V2InvitationComposer({identityId,caseId,busy,run,upgrade,version=2}:{identityId:string;caseId:string;busy:boolean;run:CoreCommandRun;upgrade?:{membershipId:string;sourceInvitationId:string};version?:2|3}) {
 const [email,setEmail]=useState(''),[preview,setPreview]=useState<V2Preview>(),[error,setError]=useState(''),[loading,setLoading]=useState(false),[confirmed,setConfirmed]=useState(false);
 const alive=useRef(true),request=useRef(0);useEffect(()=>{alive.current=true;setEmail('');setPreview(undefined);setConfirmed(false);setError('');setLoading(false);return()=>{alive.current=false;request.current++;};},[identityId,caseId,upgrade?.membershipId,upgrade?.sourceInvitationId]);
 const repository=version===3?v3Repository:v2Repository;
 const getPreview=async(event:FormEvent)=>{event.preventDefault();const sequence=++request.current;setPreview(undefined);setConfirmed(false);setError('');setLoading(true);
  try{const next=await repository.preview(identityId,caseId,upgrade??{email});if(alive.current&&sequence===request.current)setPreview(next);}catch(e){if(alive.current&&sequence===request.current)setError(upgrade&&e instanceof Error&&e.message==='WINWIN_INVITATION_NOT_ELIGIBLE'?'無法沿用原協作期限，請確認雙方權限及原邀請仍有效':collaborationError(e));}finally{if(alive.current&&sequence===request.current)setLoading(false);}};
 const submit=async()=>{if(!preview||!confirmed||Date.parse(preview.preview_expires_at)<=Date.now())return;const accepted=await run(`invite_v${version}_propose`,{preview_id:preview.preview_id,terms:preview.terms});if(accepted&&alive.current){setPreview(undefined);setEmail('');setConfirmed(false);}};
 return <section className="core-v2-invitation"><form onSubmit={event=>void getPreview(event)}>
  {!upgrade&&<label>協作者電子郵件<input type="email" required value={email} disabled={busy||loading} onChange={event=>{request.current++;setEmail(event.target.value);setPreview(undefined);setConfirmed(false);}} /></label>}
  <button type="submit" disabled={busy||loading}>{loading?'正在取得預覽…':upgrade?'預覽原協作權限升級':'預覽協作邀請'}</button>
 </form>{error&&<p role="alert">{error}</p>}{preview&&<div><h4>確認邀請範圍與原期限</h4><Terms terms={preview.terms}/><small>這份預覽有效至 {time(preview.preview_expires_at)}</small><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)} />我已確認這次的範圍與期限</label><button className="core-primary" type="button" disabled={busy||!confirmed||Date.parse(preview.preview_expires_at)<=Date.now()} onClick={()=>void submit()}>確認並送出邀請</button></div>}</section>;
}
export function V2ReceivedInvitation({identityId,item,busy,run}:{identityId:string;item:V2Invitation;busy:boolean;run:CoreCommandRun}) {
 const [detail,setDetail]=useState<V2Invitation>(),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(false);const alive=useRef(true),request=useRef(0);
 useEffect(()=>{alive.current=true;setDetail(undefined);setConfirmed(false);setError('');setLoading(false);return()=>{alive.current=false;request.current++;};},[identityId,item.invitation_id]);
 const repository=item.profile_version===3?v3Repository:v2Repository;
 const read=async()=>{const sequence=++request.current;setDetail(undefined);setConfirmed(false);setError('');setLoading(true);try{const result=await repository.invitation(identityId,item.invitation_id);if(alive.current&&sequence===request.current)setDetail(result);}catch(e){if(alive.current&&sequence===request.current)setError(collaborationError(e));}finally{if(alive.current&&sequence===request.current)setLoading(false);}};
 return <article><h4>{item.inviter_display_name} 的協作邀請</h4><p>{item.intent==='UPGRADE'?'原協作權限升級':'新的協作邀請'} · {item.status==='PENDING'?'等待你確認':item.status==='ACCEPTED'?(item.currently_effective?'已接受':'曾接受，目前已失效'):item.status==='WITHDRAWN'?'已撤回':item.status==='EXPIRED'?'已過期':item.status}</p><p>邀請有效至 {time(item.expires_at)}</p>
 {item.status==='PENDING'&&<button disabled={busy||loading} onClick={()=>void read()}>{loading?'正在確認…':'查看本次範圍與期限'}</button>}{error&&<p role="alert">{error}</p>}
 {detail?.terms&&<div><Terms terms={detail.terms}/>{detail.status==='PENDING'&&<><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)}/>我同意本次協作範圍與期限</label><button className="core-primary" disabled={busy||!confirmed||!detail.proposal_hash} onClick={()=>void run(`invite_v${item.profile_version??2}_accept`,{case_id:detail.case_id,invitation_id:detail.invitation_id,terms_hash:detail.terms_hash,proposal_hash:detail.proposal_hash})}>同意並接受邀請</button></>}</div>}</article>;
}
export function CoreActionEnding({identityId,caseId,action,busy,run,canReassign=false}:{identityId:string;caseId:string;action:Action;busy:boolean;run:CoreCommandRun;canReassign?:boolean}) {
 const [value,setValue]=useState<ActionEnding>(),[error,setError]=useState(''),[loading,setLoading]=useState(false),[reason,setReason]=useState('');const alive=useRef(true),request=useRef(0);
 const read=async()=>{const sequence=++request.current;setValue(undefined);setError('');setLoading(true);try{const next=await v2Repository.ending(identityId,caseId,action.action_id,action.cycle_id);if(alive.current&&sequence===request.current)setValue(next);}catch(e){if(alive.current&&sequence===request.current)setError(collaborationError(e));}finally{if(alive.current&&sequence===request.current)setLoading(false);}};
 useEffect(()=>{alive.current=true;if(action.state==='ASSIGNED'&&(action.can_accept||canReassign))void read();return()=>{alive.current=false;request.current++;};},[identityId,caseId,action.action_id,action.cycle_id,action.row_version,action.can_accept,canReassign]);
 const target={action_id:action.action_id,cycle_id:action.cycle_id,expected_version:action.row_version};
 return <div className="core-action-ending">{error&&<p role="alert">{error}</p>}
 {value?.can_decline&&<button disabled={busy||loading} onClick={()=>void run('action_decline',target)}>這次沒辦法</button>}
 {value?.can_withdraw&&<details><summary>收回這次尚未接受的邀請</summary><p>只結束這次邀請，既有紀錄保留；受邀者與目前的管理者看得到原因，其他協作者看不到</p><form onSubmit={event=>{event.preventDefault();if(reason.trim())void run('action_withdraw',{...target,reason});}}><label>收回原因<textarea required maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)} disabled={busy}/></label><button disabled={busy||!reason.trim()}>確認收回邀請</button></form></details>}
 {action.history?.some(h=>h.cycle_id===action.cycle_id&&h.ended_at)&&<button disabled={busy||loading} onClick={()=>void read()}>{loading?'正在確認…':'查看這次邀請的結束紀錄'}</button>}
 {value?.ended&&<div><p>{value.end_reason==='DECLINED'?'這次沒辦法，尚未有人接手':value.end_reason==='WITHDRAWN'?'這次邀請已收回':'這次邀請已結束'}</p><small>{value.ended_by_display_name} · {time(value.ended_at)}</small>{value.can_view_reason&&value.reason_category&&value.reason_category!=='PREFER_NOT_TO_SAY'&&<p>原因分類：{value.reason_category}</p>}{value.can_view_reason&&value.reason_detail&&<p>原因：{value.reason_detail}</p>}</div>}
 </div>;
}
