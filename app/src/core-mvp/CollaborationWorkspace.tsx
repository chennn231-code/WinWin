import {ChoiceTextField} from '../components/ChoiceTextField';
import {CoreQuestionReplies} from './CoreQuestionReplies';
import {QuestionReplyRepository,type QuestionReplyThread} from './questionReplies';
import { cycleParticipantLabel,cycleEndLabel } from './actionEndingPresentation';
import { v2Repository,v3Repository,V2InvitationComposer,V2ReceivedInvitation,CoreActionEnding } from './CoreV2Panels';
import { isV2CollaborationOperation,type V2Invitation } from './v2Collaboration';
import { CaseSummary, newestFirst } from './CaseSummary';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { coreRpc, commandKey, collaborationError, type Workspace, type CaseData, type Invitation, type Candidate, type Action, type Question } from './collaboration';
import { DraftScope, MemoryDrafts, useFormDraft, isDefiniteDraftDenial } from './memoryDrafts';
import { questionFollowupLabel } from './questionFollowupPresentation';
const replyRepository=new QuestionReplyRepository((name,args)=>coreRpc<unknown>(name,args));
const status: Record<string,string>={PENDING:'等待接受',ACCEPTED:'已接受',WITHDRAWN:'已撤回',EXPIRED:'已過期',REVOKED:'已撤銷',ASSIGNED:'已指派，等待接受',IN_PROGRESS:'處理中',COMPLETED:'工作已完成',NEEDS_REASSIGNMENT:'需重新指派',OPEN:'待確認',RESOLVED:'已確認解決'};
const time=(v: string | null | undefined)=>v ? new Date(v).toLocaleString('zh-TW') : '未提供';
const shortTime=(v: string | null | undefined)=>v&&!Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleString('zh-TW',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}) : '未提供';
function SubmitForm({label,draftId=label,run,children,busy,primary=false,compose=false,summary}:{label:string;summary?:string;draftId?:string;run:(data:FormData,draftKey:string)=>Promise<boolean>;children:ReactNode;busy:boolean;primary?:boolean;compose?:boolean}) {
 const draft=useFormDraft(draftId);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const form=e.currentTarget;draft.capture();if(await run(new FormData(form),draft.key)){draft.saved();form.reset();}};
 const form=<form ref={draft.ref} onInput={draft.capture} onChange={draft.capture} onSubmit={e=>void submit(e)}><fieldset disabled={busy}>{children}<button className={primary?'core-primary':undefined} type="submit">{busy?'處理中…':label}</button></fieldset></form>;
 return compose?<details className="core-compose"><summary>{summary??label}</summary>{form}</details>:form;
}
function StatusBadge({state}:{state:string}) { return <span className="core-badge" data-state={state}>{status[state]??state}</span>; }
/** Shortcuts within this page. Rarely used or restricted sections stay behind 更多. */
function SectionNav({detail}:{detail:CaseData}) {
 const [open,setOpen]=useState(false);
 return <nav className="core-tabs" aria-label="個案功能"><a href="#core-actions">工作</a><a href="#core-questions">問題</a><a href="#core-updates">更新</a>
  <button type="button" className="core-more" aria-expanded={open} aria-controls="core-more-links" onClick={()=>setOpen(value=>!value)}>更多</button>
  <div id="core-more-links" hidden={!open} onClick={()=>setOpen(false)}>{detail.can_ask&&<a href="#core-assign">指派工作</a>}{detail.can_manage_facts&&<a href="#core-care-facts">照顧需求</a>}{detail.can_invite&&<a href="#core-members">協作者</a>}<a href="#core-timeline">時間軸</a></div></nav>;
}
function Timeline({events}:{events:{id:string;at:string;text:string}[]}) {
 const ordered=newestFirst(events);
 const list=(rows:typeof ordered)=><ol>{rows.map(e=><li key={e.id}><time>{shortTime(e.at)}</time><p>{e.text}</p></li>)}</ol>;
 if(!ordered.length)return <p>尚無協作紀錄</p>;
 return <><p className="core-hint">最新的在最上面</p>{list(ordered.slice(0,5))}{ordered.length>5&&<details><summary>查看較早的 {ordered.length-5} 筆紀錄</summary>{list(ordered.slice(5))}</details>}</>;
}
export function CollaborationWorkspace({identityId,caseId,draftStore}:{identityId:string;caseId?:string;draftStore?:MemoryDrafts}) {
 const localStore=useRef<MemoryDrafts | null>(null);
 if(!localStore.current)localStore.current=new MemoryDrafts();
 const store=draftStore??localStore.current;
 return <DraftScope store={store} scope={JSON.stringify([identityId,caseId??''])}><CollaborationWorkspaceContent key={JSON.stringify([identityId,caseId])} identityId={identityId} caseId={caseId} drafts={store}/></DraftScope>;
}
function CollaborationWorkspaceContent({identityId,caseId,drafts}:{identityId:string;caseId?:string;drafts:MemoryDrafts}) {
 const [workspace,setWorkspace]=useState<Workspace>();const [detail,setDetail]=useState<CaseData>();
 const [loading,setLoading]=useState(true); const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');
 const [needsRefresh,setNeedsRefresh]=useState(false);
 const [receivedV2,setReceivedV2]=useState<V2Invitation[]>([]);const [sentV2,setSentV2]=useState<V2Invitation[]>([]);
 const [replyThreads,setReplyThreads]=useState<QuestionReplyThread[]>([]);
 const outcome=useRef<HTMLDivElement>(null);const heading=useRef<HTMLHeadingElement>(null);
 const focusHeading=useRef(false);const [reloadTick,setReloadTick]=useState(0);
 useEffect(()=>{if(!busy&&!loading){
  if(message||error)outcome.current?.focus();else if(focusHeading.current)heading.current?.focus();
  focusHeading.current=false;
 }},[busy,loading,message,error,reloadTick]);
 const retry=useRef<{operation:string;payload:Record<string,unknown>;draftKey?:string} | null>(null);
 const generation=useRef(0);const locked=useRef(false);const alive=useRef(true);
 const [selectedQuestion,setSelectedQuestion]=useState(''); const load=useCallback(async()=>{drafts.capture();const gen=++generation.current;setLoading(true);setDetail(undefined);setWorkspace(undefined);setReceivedV2([]);setSentV2([]);setReplyThreads([]);setError('');
  try{if(caseId){const value=await coreRpc<CaseData>('winwin_core_case_details',{p_selected_identity_id:identityId,p_case_id:caseId});const replies=await replyRepository.list(identityId,caseId);const sent=value.can_invite?await Promise.all([v3Repository.sent(identityId,caseId),v2Repository.sent(identityId,caseId)]).then(groups=>groups.flat()):[];if(alive.current&&generation.current===gen){const next=JSON.stringify([value.can_publish,value.can_ask,value.can_resolve,value.can_invite,value.can_manage_facts,value.can_reassign]);drafts.confirmCapabilities(JSON.stringify([identityId,caseId??'']),next);setDetail(value);setSentV2(sent);setReplyThreads(replies);}}
   else{const [value,received]=await Promise.all([coreRpc<Workspace>('winwin_core_workspace',{p_selected_identity_id:identityId}),Promise.all([v3Repository.received(identityId),v2Repository.received(identityId)]).then(groups=>groups.flat())]);if(alive.current&&generation.current===gen){setWorkspace(value);setReceivedV2(received);}}}
  catch(e){if(alive.current&&generation.current===gen){if(isDefiniteDraftDenial(e))drafts.clear();setError(collaborationError(e));}}finally{if(alive.current&&generation.current===gen)setLoading(false);}
 },[identityId,caseId,drafts]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[load]);
 const reload=()=>{retry.current=null;setNeedsRefresh(false);setMessage('');focusHeading.current=true;setReloadTick(n=>n+1);return load();};
 const run=async(operation:string,payload:Record<string,unknown>,explicitRetry=false,draftKey?:string)=>{
  if(locked.current)return false;if(needsRefresh){outcome.current?.focus();return false;}const priorRetry=retry.current;const submittedDraft=draftKey??(explicitRetry?retry.current?.draftKey:undefined);retry.current={operation,payload,draftKey:submittedDraft};locked.current=true;setBusy(true);setMessage('');setError('');
  let saved:Awaited<ReturnType<typeof commandKey>>|undefined;
  try{const body={...(caseId?{case_id:caseId}:{}),...payload};saved=await commandKey(identityId,operation,body);
   if(saved.reused&&!explicitRetry){if(priorRetry?.operation===operation)retry.current=priorRetry;setError(operation==='question_reply'?'上一則回覆的結果還沒確認，請先按「重試剛才操作」': '先前相同內容的操作結果尚未確認。請按「重試剛才操作」確認先前結果；本次不會另建一筆。');return false;}
   if(operation==='question_reply'){await replyRepository.reply(identityId,caseId!,String(payload.question_id),String(payload.body),saved.key);} else if(operation==='close_unavailable') { await coreRpc('winwin_close_unavailable_responsibilities',{p_selected_identity_id:identityId,p_case_id:caseId}); } else if(isV2CollaborationOperation(operation)) { await (operation.startsWith('invite_v3_')?v3Repository:v2Repository).execute(identityId,caseId,operation,body,saved.key); } else await coreRpc(['create_need','publish_linked','followup_extended'].includes(operation)?'winwin_care_facts_command':'winwin_core_command',{p_selected_identity_id:identityId,p_operation:operation,p_payload:body,p_idempotency_key:saved.key});
   sessionStorage.removeItem(saved.storeKey);retry.current=null;if(submittedDraft)drafts.saved(submittedDraft);if(alive.current){setMessage(saved.reused?'已確認先前操作已保存；重試不會重複新增。':'已保存。');await load();}return true;
  }catch(e){
   const code=e instanceof Error?e.message:'';const conflict=code.includes('CONFLICT');const invalidInput=code==='WINWIN_INVALID_INPUT';
   if(code.startsWith('WINWIN_')){
    retry.current=null;
    // A refused retry does not prove that the earlier uncertain write failed.
    if(saved&&(!saved.reused||conflict))sessionStorage.removeItem(saved.storeKey);
   }
   if(alive.current){
    if(conflict){setNeedsRefresh(true);setError(collaborationError(e)+' 草稿會在此頁暫存，請重新讀取後確認最新狀態。');}
    else if(invalidInput||!isDefiniteDraftDenial(e)&&code.startsWith('WINWIN_')){setError(collaborationError(e));}
    else{drafts.capture();if(isDefiniteDraftDenial(e))drafts.clear();setDetail(undefined);setWorkspace(undefined);setError(collaborationError(e));}
   }return false;}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 const question=detail?.questions.find(q=>q.question_id===selectedQuestion);
 const acceptInvitation=(i:Invitation)=>void run('accept_invitation',{case_id:i.case_id,invitation_id:i.invitation_id,terms_hash:i.terms_hash,proposal_hash:i.proposal_hash});
 return <section className="core-card core-workspace"><nav aria-label="協作導覽"><Link to="/winwin/core">我的工作區</Link>{caseId&&<span> / 個案協作</span>}<button disabled={busy||loading} onClick={()=>void reload()}>更新資料</button></nav>
  <p className="core-hint">草稿暫存在此頁，重新載入或登出會清除。</p>
  <h2 ref={heading} tabIndex={-1}>{caseId?(detail?.label??'個案協作'):'我的工作區'}</h2>
  {message&&<div ref={outcome} role="status" tabIndex={-1}>{message}</div>}{error&&<div ref={outcome} role="alert" data-kind={needsRefresh?'conflict':undefined} tabIndex={-1}><p>{error}</p><button disabled={busy} onClick={()=>void reload()}>重新讀取資料</button>{retry.current&&<button disabled={busy} onClick={()=>{if(retry.current)void run(retry.current.operation,retry.current.payload,true);}}>重試剛才操作</button>}</div>}
  {loading&&<p role="status">正在確認權限及讀取正式保存資料…</p>}
  {workspace&&<><h3>照顧個案</h3>{!workspace.cases.length&&<p>目前沒有可顯示的協作個案。可以建立個案，或接受下方邀請。</p>}
   <ul>{workspace.cases.map(c=><li key={c.case_id}><Link to={`/winwin/core/cases/${c.case_id}`}>{c.label}</Link></li>)}</ul>
   <details><summary>建立新個案</summary><p>請使用虛構資料。建立後，你將取得此個案的紀錄及協作管理權限。</p>
    <SubmitForm primary label="建立個案" busy={busy} run={(f,draftKey)=>run('create_case',{label:f.get('label')},false,draftKey)}><label>個案稱呼<input name="label" required maxLength={120}/></label></SubmitForm></details>
   <h3>收到的邀請</h3>{!workspace.invitations.length&&!receivedV2.length&&<p>目前沒有邀請。</p>}{receivedV2.map(item=><V2ReceivedInvitation key={item.invitation_id} identityId={identityId} item={item} busy={busy} run={run}/>)}
   {workspace.invitations.map(i=><article key={i.invitation_id}><h4>{i.inviter} 的協作邀請</h4><p><StatusBadge state={i.status}/> · 有效至 {shortTime(i.expires_at)}</p><p>協作期限為邀請送出起九十天；接受後可閱讀個案分享的照顧紀錄、工作及責任歷史，並接受、開始、完成指派給你的工作。這不包含個案基本資料與成員管理權限。</p>{i.status==='PENDING'&&<button className="core-primary" disabled={busy} onClick={()=>acceptInvitation(i)}>同意範圍並接受邀請</button>}</article>)}</>}
  {detail&&<><CaseSummary questions={detail.questions} actions={detail.actions}/><SectionNav detail={detail}/>
   <div className="core-columns"><div className="core-column">
   <section id="core-actions"><h3>工作與責任</h3>{detail.can_reassign&&detail.actions.some(a=>a.state==='NEEDS_REASSIGNMENT'&&!a.history.some(h=>h.cycle_id===a.cycle_id&&h.ended_at))&&<div><p>有協作者的授權已失效，需先保存舊責任結束紀錄，再明確重新指派。</p><button disabled={busy} onClick={()=>void run('close_unavailable',{})}>確認並整理失效責任</button></div>}{!detail.actions.length&&<p>尚無工作。</p>}{[...detail.actions].sort((a,b)=>actionPriority(a)-actionPriority(b)).map(a=><ActionCard identityId={identityId} caseId={caseId!} key={a.action_id} action={a} questions={detail.questions} canReassign={detail.can_reassign===true} busy={busy} run={run}/>)}</section>
   <section id="core-questions"><h3>待確認問題</h3><p>工作完成後，仍須另行確認問題是否解決。</p>{!detail.questions.length&&<p>尚無問題，可從照顧更新建立。</p>}
    {detail.questions.map(q=><article key={q.question_id}><h4>{q.title}</h4><p><StatusBadge state={q.state}/></p><p>來源：{detail.updates.find(u=>u.care_update_version_id===q.source_version_id)?.content??'來源更新'}</p>
    {replyThreads.find(thread=>thread.question_id===q.question_id)&&<CoreQuestionReplies thread={replyThreads.find(thread=>thread.question_id===q.question_id)!} resolved={q.state==='RESOLVED'} busy={busy} run={run}/>}
    {q.followups.map(f=><p key={f.row_version}>{time(f.occurred_at)} · {f.actor_display_name} · {questionFollowupLabel(f)}：{f.note}</p>)}
    {detail.can_ask&&q.state!=='RESOLVED'&&<a className="core-arrange-link" aria-label={`為這個問題安排工作：${q.title}`} href="#core-assign" onClick={()=>{setSelectedQuestion(q.question_id);requestAnimationFrame(()=>document.querySelector<HTMLElement>('#core-assign h3')?.focus());}}>為這個問題安排工作</a>}{detail.can_resolve&&<SubmitForm compose summary="更新問題進度" draftId={`followup:${q.question_id}`} label="保存問題確認" busy={busy} run={(f,draftKey)=>run('followup_extended',{question_id:q.question_id,expected_version:q.row_version,outcome_kind:f.get('state')==='OPEN'?'MONITOR':f.get('state'),note:f.get('note')},false,draftKey)}><label>確認結果<select aria-label="確認結果" name="state" defaultValue={q.state}><option value="OPEN">仍待確認／重新開啟</option><option value="NEW_ACTION">需要新的工作，持續追蹤</option><option value="REFERRAL">轉介正式服務，持續追蹤</option><option value="RESOLVED">已確認解決</option></select></label><label>確認說明<textarea name="note" required maxLength={1000}/></label></SubmitForm>}</article>)}</section>
   <section id="core-updates"><h3>照顧更新</h3>{detail.can_publish&&<SubmitForm compose label="發布照顧更新" busy={busy} run={(f,draftKey)=>run('publish_linked',{care_need_id:f.get('care_need_id')||null,content:f.get('content'),source:f.get('source'),occurred_at:f.get('occurred')?new Date(String(f.get('occurred'))).toISOString():null},false,draftKey)}>
    <label>相關照顧需求<select aria-label="相關照顧需求" name="care_need_id"><option value="">不連結特定需求</option>{(detail.care_needs??[]).map(n=><option key={n.care_need_id} value={n.care_need_id}>{n.care_need_label}</option>)}</select></label><label>照顧情況<textarea name="content" required maxLength={2000}/></label><ChoiceTextField label="資訊來源" name="source" maxLength={200} choices={["本人觀察","長輩告知","家人告知","照顧人員告知"]}/><label>發生時間（可不填）<input name="occurred" type="datetime-local"/></label><p>此更新將分享給具有紀錄閱讀權限的個案協作者。</p></SubmitForm>}
    {!detail.updates.length&&<p>尚無照顧更新。</p>}{detail.updates.map(u=><article key={u.care_update_id}><p className="core-content">{u.content}</p><p className="core-meta">作者：{u.author} · 來源：{u.source_description}</p><p className="core-meta">發生：{shortTime(u.occurred_at)} · 發布：{shortTime(u.published_at)}</p>{detail.can_ask&&<SubmitForm draftId={`ask:${u.care_update_version_id}`} compose label="從此更新建立問題" busy={busy} run={(f,draftKey)=>run('ask',{source_version_id:u.care_update_version_id,title:f.get('title')},false,draftKey)}><ChoiceTextField label="需要後續確認的問題" name="title" maxLength={300} choices={["用餐由誰準備？","接送時間怎麼安排？","下次誰可以協助？"]}/></SubmitForm>}</article>)}</section>
   {detail.can_ask&&<section id="core-assign"><h3 tabIndex={-1}>建立並指派工作</h3><label>選擇來源問題<select value={selectedQuestion} onChange={e=>setSelectedQuestion(e.target.value)}><option value="">請選擇問題</option>{detail.questions.map(q=><option key={q.question_id} value={q.question_id}>{q.title}</option>)}</select></label>{question && caseId && <AssignmentForm key={JSON.stringify([identityId,caseId,question.question_id,question.source_version_id])}
     identityId={identityId} caseId={caseId} question={question} busy={busy} run={run}/>}</section>}
   </div><div className="core-column core-side">
   {detail.can_manage_facts&&<section id="core-care-facts"><h3>照顧需求與協作結構</h3><p>只記錄協作所需的事實，不表示醫療診斷或服務資格。</p>
    <ul>{(detail.care_needs??[]).map(n=><li key={n.care_need_id}>{n.care_need_label}</li>)}</ul>
    <SubmitForm compose label="新增照顧需求" busy={busy} run={(f,draftKey)=>run('create_need',{label:f.get('need')},false,draftKey)}><label>照顧需求名稱<input name="need" required maxLength={120}/></label></SubmitForm>
    {(detail.members??[]).map(m=><p key={m.membership_id}>{m.display_name} · 有效協作者{m.valid_until?` · 期限 ${shortTime(m.valid_until)}`:''}</p>)}</section>}
   {detail.can_invite&&<section id="core-members"><h3>協作者</h3><p>對方須先註冊並完成 WinWin 身分設定。邀請七天有效、協作權限九十天，接受後僅開放分享紀錄與工作協作。</p>
    <details><summary>邀請新的協作者</summary><V2InvitationComposer version={3} identityId={identityId} caseId={caseId!} busy={busy} run={run}/></details>
    {sentV2.filter(item=>!sentV2.some(newer=>newer.profile_version===3&&newer.currently_effective&&newer.membership_id===item.membership_id&&item.profile_version!==3)).map(item=><article key={item.invitation_id}><p>{item.recipient_display_name} · {item.status==='PENDING'?'等待本人接受':item.status==='ACCEPTED'?(item.currently_effective?'已接受':'曾接受，目前已失效'):item.status==='WITHDRAWN'?'已撤回':item.status==='EXPIRED'?'已過期':item.status}</p><small>邀請有效至{time(item.expires_at)} · 協作結束{time(item.valid_until)}</small>{item.status==='PENDING'&&<button disabled={busy} onClick={()=>void run(`invite_v${item.profile_version??2}_withdraw`,{invitation_id:item.invitation_id})}>撤回這份邀請</button>}{item.status==='ACCEPTED'&&item.currently_effective&&item.membership_id&&item.profile_version!==3&&<details><summary>邀請本人同意自願回覆權限</summary><V2InvitationComposer version={3} identityId={identityId} caseId={caseId!} busy={busy} run={run} upgrade={{membershipId:item.membership_id,sourceInvitationId:item.invitation_id}}/></details>}{item.status==='ACCEPTED'&&item.currently_effective&&item.membership_id&&<details className="core-danger-zone"><summary>變更存取權限</summary><p>撤銷後對方不能再讀寫此個案，未完成責任會結束，既有歷史保留</p><button className="core-danger" disabled={busy} onClick={()=>void run('revoke',{membership_id:item.membership_id})}>確認撤銷協作權限</button></details>}</article>)}
    {(detail.invitations??[]).filter(i=>!sentV2.some(v=>v.currently_effective&&v.membership_id&&v.membership_id===i.membership_id)).map(i=><article key={i.invitation_id}><p>{i.recipient} · <StatusBadge state={i.status}/></p>{i.status==='PENDING'&&<button disabled={busy} className="core-danger-quiet" onClick={()=>void run('withdraw',{invitation_id:i.invitation_id})}>撤回邀請</button>}{i.status==='ACCEPTED'&&i.membership_id&&!sentV2.some(v=>v.membership_id===i.membership_id&&v.currently_effective)&&<details><summary>升級原協作權限，加入婉拒與自願回覆</summary><V2InvitationComposer version={3} identityId={identityId} caseId={caseId!} busy={busy} run={run} upgrade={{membershipId:i.membership_id,sourceInvitationId:i.invitation_id}}/></details>}{i.status==='ACCEPTED'&&<details className="core-danger-zone"><summary>變更存取權限</summary><p>撤銷 {i.recipient} 的協作權限後，對方不能再讀寫此個案；未完成的責任會結束並標示需重新指派，既有歷史保留。</p><button className="core-danger" disabled={busy} onClick={()=>void run('revoke',{membership_id:i.membership_id})}>確認撤銷協作權限</button></details>}</article>)}</section>}
   <section id="core-timeline"><h3>時間軸</h3><Timeline events={[
    ...detail.updates.map(u=>({id:u.care_update_id,at:u.published_at,text:`${u.author} 發布照顧更新：${u.content}`})),
    ...detail.questions.flatMap(q=>[{id:q.question_id,at:q.created_at,text:`建立問題：${q.title}`},...q.followups.map(f=>({id:q.question_id+f.row_version,at:f.occurred_at,text:`問題${questionFollowupLabel(f)}：${f.note}`}))]),
    ...detail.actions.flatMap(a=>a.history.flatMap(h=>[['assigned_at','指派'],['accepted_at','接受'],['started_at','開始'],['completed_at','完成'],['ended_at',cycleEndLabel(h.end_reason)]].flatMap(([key,label])=>{const at=h[key as keyof typeof h];return at?[{id:h.cycle_id+key,at,text:key==='assigned_at'?`${h.assigner_display_name??'協作者'} 指派給 ${h.assignee_display_name}：${a.title}`:`${h.assignee_display_name} · ${label}：${a.title}`}]:[];})))
   ]}/></section>
   </div></div>
  </>}
 </section>;
}
function actionPriority(a:Action) { return a.can_accept||a.can_start||a.can_complete?0:a.state==='NEEDS_REASSIGNMENT'?1:a.state==='COMPLETED'?3:2; }
function ActionCard({identityId,caseId,action:a,questions,canReassign,busy,run}:{identityId:string;caseId:string;action:Action;questions:Question[];canReassign:boolean;busy:boolean;run:(op:string,payload:Record<string,unknown>,explicitRetry?:boolean,draftKey?:string)=>Promise<boolean>}) {
 const payload={action_id:a.action_id,cycle_id:a.cycle_id,expected_version:a.row_version};
 const canChooseAssignee=canReassign&&a.state==='NEEDS_REASSIGNMENT'&&a.history.some(h=>h.cycle_id===a.cycle_id&&Boolean(h.ended_at));
 return <article><h4>{a.title}</h4><p>{cycleParticipantLabel(a.history.find(h=>h.cycle_id===a.cycle_id))}：{a.assignee_display_name} · <StatusBadge state={a.state}/></p><p>對應問題：{questions.find(q=>q.question_id===a.question_id)?.title??'來源照顧更新'}</p>
 {a.can_accept&&<button className="core-primary" disabled={busy} onClick={()=>void run('accept',payload)}>接受並接手</button>}{a.can_start&&<button className="core-primary" disabled={busy} onClick={()=>void run('start',payload)}>開始工作</button>}
 <CoreActionEnding identityId={identityId} caseId={caseId} canReassign={canReassign} action={a} busy={busy} run={run}/>
 {a.can_complete&&<SubmitForm draftId={`complete:${a.cycle_id}`} primary label="完成工作" busy={busy} run={(f,draftKey)=>run('complete',{...payload,result_note:f.get('result')},false,draftKey)}><label>處理結果<textarea name="result" required maxLength={1000}/></label><p>完成工作後，原問題仍需另外確認。</p></SubmitForm>}
 {a.result_note&&<p>處理結果：{a.result_note}</p>}
 {canChooseAssignee&&a.candidates.length===0&&<p role="status">目前沒有符合權限的承接者，請確認協作邀請已接受且授權有效，再按「更新資料」重新查詢。</p>}
 {canChooseAssignee&&a.candidates.length>0&&<SubmitForm draftId={`reassign:${a.cycle_id}`} primary label="重新指派工作" busy={busy} run={(f,draftKey)=>{const c=a.candidates.find(c=>c.membership_id===f.get('assignee'));return c?run('reassign',{...payload,assignee_identity_id:c.identity_id,assignee_membership_id:c.membership_id},false,draftKey):Promise.resolve(false);}}><label>新的承接者<select aria-label="新的承接者" name="assignee" required defaultValue=""><option value="" disabled>請選擇承接者</option>{a.candidates.map(c=><option key={c.membership_id} value={c.membership_id}>{c.display_name}</option>)}</select></label></SubmitForm>}
 <details><summary>責任歷史</summary>{a.history.map(h=><dl key={h.cycle_id}><dt>指派者</dt><dd>{h.assigner_display_name??'依歷史紀錄'}</dd><dt>{cycleParticipantLabel(h)}</dt><dd>{h.assignee_display_name}</dd>{h.end_reason&&<><dt>責任結束原因</dt><dd>{cycleEndLabel(h.end_reason)}</dd></>}{[['指派',h.assigned_at],['接受',h.accepted_at],['開始',h.started_at],['完成',h.completed_at],['責任結束',h.ended_at]].map(([label,at])=><div key={label}><dt>{label}</dt><dd>{time(at)}</dd></div>)}</dl>)}</details></article>;
}

function AssignmentForm({identityId,caseId,question,busy,run}:{
 identityId:string; caseId:string; question:Question; busy:boolean;
 run:(operation:string,payload:Record<string,unknown>,explicitRetry?:boolean,draftKey?:string)=>Promise<boolean>
}) {
 const [candidates,setCandidates]=useState<Candidate[]>();
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  void coreRpc<Candidate[]>('winwin_list_action_assignees',{
   p_selected_identity_id:identityId,p_case_id:caseId,p_source_version_id:question.source_version_id
  },AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]))
   .then(rows=>{if(!controller.signal.aborted)setCandidates(rows);})
   .catch(e=>{if(!controller.signal.aborted)setError(collaborationError(e));});
  return ()=>controller.abort();
 },[identityId,caseId,question.source_version_id,attempt]);
 if(error)return <div role="alert">{error} <button type="button" disabled={busy}
  onClick={()=>{setError('');setAttempt(n=>n+1);}}>重新載入承接者</button></div>;
 if(!candidates)return <p role="status">正在查詢可承接的人員…</p>;
 if(!candidates.length)return <p role="status">目前沒有符合權限的承接者，請向個案管理者確認協作邀請是否已接受</p>;
 return <SubmitForm draftId={`assign:${question.question_id}`} primary label="建立工作並指派" busy={busy} run={(f,draftKey)=>{const c=candidates.find(c=>c.membership_id===f.get('assignee'));return c?run('assign',{question_id:question.question_id,title:f.get('title'),assignee_identity_id:c.identity_id,assignee_membership_id:c.membership_id},false,draftKey):Promise.resolve(false);}}><ChoiceTextField label="工作內容" choiceLabel="沿用問題文字" name="title" maxLength={160} choices={question.title.length<=160?[question.title]:[]}/>{question.title.length>160&&<p className="core-hint">問題文字較長，請簡短改寫</p>}<label>指派給<select aria-label="指派給" name="assignee" required defaultValue=""><option value="" disabled>請選擇承接者</option>{candidates.map(c=><option key={c.membership_id} value={c.membership_id}>{c.display_name}</option>)}</select></label></SubmitForm>;
}
