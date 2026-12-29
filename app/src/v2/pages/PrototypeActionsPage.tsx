import { visibleActionGroups } from '../state/actionGroups';
import { focusRouteTarget } from '../navigation/focusRouteTarget';
import { updateGrantPaths } from '../state/caseCollaborationSelectors';
import { demoActionCreationAvailability, resolveCurrentDemoActor } from '../state/prototypeState';
import { ServiceHoursPanel } from '../components/ServiceHoursPanel';
import { PrototypeNote } from '../components/PrototypeNote';
import { UX_ACTION_STATUS_LABELS, operationFeedback } from '../data/uxCopy';
import { BACKUP_ACCEPTANCE_REANALYSIS_MESSAGE } from '../scenario/applicationState';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { DEMO_ROLE_LABELS, QUESTION_STATUS_LABELS } from '../data/mockData';
import {
  ACTION_COMPLETION_EXPLANATION,
  EMERGENCY_BOUNDARY,
  NO_AVAILABILITY_GUARANTEE,
  PROTOTYPE_RECOVERY_CHOICES,
  RESPONSIBILITY_KIND_LABELS,
  recoveryGuidance,
  recoveryHeading,
  responsibilityStatusMessage,
  type PrototypeRecoveryChoice
} from '../data/actionPresentation';
import {
  CARE_ACTIVITY_CATEGORY_LABELS,
  CARE_ACTIVITY_CLASSIFICATION_NOTE,
  TIME_FLEXIBILITY_LABELS,
  careTimeDetail,
  formatPrototypeDateTime
} from '../data/careActivityPresentation';
import { StatusPill } from '../components/PrototypeShell';
import { usePrototype } from '../state/PrototypeProvider';
import type { ActionStatus } from '../types/prototype';
import { Link, useParams, useLocation } from 'react-router-dom';
import { currentActorCanViewQuestion, visibleActionsForCurrentActor, visibleCareCircleForCurrentActor } from '../state/caseCollaborationSelectors';
import { demoActionOperationAvailability, demoQuestionOperationAvailability, prototypeActionAssigneeProjection } from '../state/prototypeState';

const nextStep: Partial<Record<ActionStatus, { status: ActionStatus; label: string }>> = {
  PENDING_ACCEPTANCE: { status: 'ACCEPTED', label: '接受並接手' },
  ACCEPTED: { status: 'IN_PROGRESS', label: '開始處理' },
  IN_PROGRESS: { status: 'COMPLETED', label: '標示處理完成' }
};

function WorkGroup({ label, count, expanded, children }: PropsWithChildren<{ label: string; count: number; expanded: boolean }>) {
  const [open, setOpen] = useState(expanded);
  return <details className="v2-work-group" open={open} onToggle={event => setOpen(event.currentTarget.open)}><summary>{label} · {count} 項</summary>{children}</details>;
}

export function PrototypeActionsPage() {
  const { state, moveAction, markQuestionResolved, clearSuccess } = usePrototype();
  const [operationError, setOperationError] = useState<string | null>(null);
  const [recoverySelections, setRecoverySelections] = useState<Record<string, PrototypeRecoveryChoice | undefined>>({});
  const [completionNotes, setCompletionNotes] = useState<Record<string, string>>({});
  const { caseId = 'demo-case' } = useParams();
  const location=useLocation();
  const groups = visibleActionGroups(state, caseId);
  const caseActions = groups.flatMap(group => group.actions);
  const actor = resolveCurrentDemoActor(state, caseId);
  const canInviteHelp = updateGrantPaths(state, caseId).length === 1 && Boolean(actor && demoActionCreationAvailability(state, caseId, actor).allowed);
  const contextKey = `${caseId}:${state.currentAccountId}:${actor?.identityId}:${actor?.membershipId}`;
  const previousFeedback = useRef({ message: state.successMessage, actionId: state.successActionId, sequence: state.successSequence });
  useEffect(() => {
    const changed = previousFeedback.current.sequence !== state.successSequence || previousFeedback.current.message !== state.successMessage || previousFeedback.current.actionId !== state.successActionId;
    previousFeedback.current = { message: state.successMessage, actionId: state.successActionId, sequence: state.successSequence };
    if (!changed || !state.successMessage) return;
    if (state.successActionId && !caseActions.some(action => action.id === state.successActionId)) return;
    const result = document.getElementById(state.successActionId ? `action-feedback-${state.successActionId}` : 'action-feedback-global');
    if (result) focusRouteTarget(`#${result.id}`);
  }, [state.successActionId, state.successMessage, state.successSequence]);
  return (
    <section className="v2-page v2-actions-page">
      <header className="v2-page-heading"><p className="eyebrow">責任與進度</p><h1>協助進度</h1><p>確認誰已接手、做到哪裡，接著處理需要你的工作</p></header>
      {operationError && <p role="alert" className="form-message error">{operationError}</p>}
      <p className="v2-scope-note">{CARE_ACTIVITY_CLASSIFICATION_NOTE}</p>
      {state.successMessage && !state.successActionId && <div className="v2-toast" id="action-feedback-global" role="status" tabIndex={-1}><span>{operationFeedback(state.successMessage)}</span><button type="button" onClick={clearSuccess}>關閉提示</button></div>}
      {state.successMessage === BACKUP_ACCEPTANCE_REANALYSIS_MESSAGE && <div className="v2-form-actions"><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>重新分析照顧安排</Link><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/timeline`}>查看照顧動態</Link></div>}
      <PrototypeNote label="接手與完成有什麼不同？"><ul><li>邀請不等於接受</li><li>接受不等於開始處理</li><li>事項完成不會自動解決問題</li></ul></PrototypeNote>
      {canInviteHelp && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new?task=help&returnTo=actions`}>請人幫忙</Link>}
      {!groups[0].actions.length && <p className="v2-scope-note">目前沒有等你回覆的事</p>}
      <div className="v2-action-list">{groups.filter(group => group.actions.length > 0).map(group => <WorkGroup key={`${contextKey}:${group.id}`} label={group.label} count={group.actions.length} expanded={group.expanded}>{group.actions.map((action) => {
        const step = nextStep[action.status];
        const pending = action.status === 'PENDING_ACCEPTANCE';
        const selected = state.demoActorSelections[caseId]?.participant;
        const projected = prototypeActionAssigneeProjection(state, action.id);
        const isOwn = Boolean(selected && projected && selected.identityId === projected.participant.identityId && selected.membershipId === projected.participant.membershipId);
        const canAct = step && demoActionOperationAvailability(state, action.id, step.status).allowed;
        const isRecipient = isOwn;
        const isCreator = Boolean(selected && selected.identityId === action.creator.identityId && selected.membershipId === action.creator.membershipId);
        const refusal = action.status === 'DECLINED' ? state.actionStatusHistory.filter(history => history.actionId === action.id && history.toStatus === 'DECLINED').at(-1) : undefined;
        const declinedMember = refusal && isCreator ? state.members.find(member => member.participant.identityId === refusal.actor.identityId && member.participant.membershipId === refusal.actor.membershipId) : undefined;
        const declinedName = declinedMember ? visibleCareCircleForCurrentActor(state, caseId).find(member => member.id === declinedMember.id)?.name : undefined;
        const assignee = projected;
        const question = state.questions.find((item) => item.id === action.linkedQuestionId && currentActorCanViewQuestion(state, item));
        const needsRecovery = action.status === 'DECLINED' || action.status === 'CANCELLED' || action.status === 'NEEDS_REASSIGNMENT';
        const selectedRecovery = recoverySelections[action.id];
        return <article className="v2-card v2-action-card" id={`action-${action.id}`} key={action.id}>
          <div className="v2-card-heading"><div><StatusPill tone={action.status === 'COMPLETED' ? 'complete' : action.status === 'PENDING_ACCEPTANCE' ? 'pending' : 'active'}>{pending ? !assignee ? '還沒邀請' : isRecipient ? '等你回覆' : '等待回覆' : action.status === 'DECLINED' && isCreator ? '需要另找人幫忙' : UX_ACTION_STATUS_LABELS[action.status]}</StatusPill><h2>{action.title}</h2></div>{assignee?.displayRole && <strong>{DEMO_ROLE_LABELS[assignee.displayRole]}</strong>}</div>
          {state.successActionId === action.id && state.successMessage && <p className="v2-toast" id={`action-feedback-${action.id}`} role="status" tabIndex={-1}>{pending ? `邀請已建立，等${assignee?.displayName ?? '對方'}回覆` : action.status === 'ACCEPTED' && isOwn ? '你已接手，準備好再按開始處理' : operationFeedback(state.successMessage)}</p>}
          <p className="v2-action-at-a-glance">{pending ? assignee ? isRecipient ? '有人想請你幫忙，還沒有人接手' : `已邀請${assignee.displayName}，還沒有人接手` : '還沒有邀請任何人' : action.status === 'DECLINED' || action.status === 'CANCELLED' || action.status === 'NEEDS_REASSIGNMENT' ? action.status === 'DECLINED' && isCreator ? `${declinedName ?? '對方'}這次沒辦法，目前沒有人接手` : '目前沒有人接手' : `${action.status === 'COMPLETED' ? '完成者' : '接手者'}：${assignee?.displayName ?? '尚未有人接手'}`} · {pending ? '希望完成時間（待對方確認）' : needsRecovery || action.status === 'CANCELLED' ? '原本希望完成時間' : '期限'}：{formatPrototypeDateTime(action.dueAt)}</p>
          {pending && action.responseRequestedBy && <p>希望回覆時間：{formatPrototypeDateTime(action.responseRequestedBy)}，不要求立即回覆</p>}
          {action.status === 'COMPLETED' && <p className="v2-scope-note">{operationFeedback(ACTION_COMPLETION_EXPLANATION)}</p>}
          {step?.status === 'COMPLETED' && canAct && <label>完成補充（選填）<textarea rows={3} maxLength={300} value={completionNotes[action.id] ?? ''} onChange={(event) => setCompletionNotes((current) => ({ ...current, [action.id]: event.target.value }))} placeholder="例如：已和妹妹確認週六可協助" /></label>}
          {pending && isRecipient && <p>接手後，這件事由你負責</p>}
          {pending && (canAct || demoActionOperationAvailability(state, action.id, 'DECLINED').allowed) && <div className="v2-action-decisions">
            {step && canAct && <button className="primary-button" type="button" onClick={() => { const result = moveAction(action.id, step.status); setOperationError(result.ok ? null : result.message); }}>{step.label}</button>}
            {demoActionOperationAvailability(state, action.id, 'DECLINED').allowed && <button type="button" className="secondary-button" onClick={() => { const result = moveAction(action.id, 'DECLINED'); setOperationError(result.ok ? null : result.message); }}>這次沒辦法</button>}
          </div>}
          {!pending && step && canAct && <button className="primary-button" type="button" onClick={() => { const result = moveAction(action.id, step.status, step.status === 'COMPLETED' ? completionNotes[action.id] : undefined); setOperationError(result.ok ? null : result.message); }}>{step.label}</button>}
          <details className="v2-action-details" open={location.hash===`#action-${action.id}` || Boolean(question && location.hash===`#question-${question.id}`)}><summary>查看工作詳情{question ? '與相關問題' : ''}</summary>
          {pending && <p>尚未接受，不列為受邀者的逾期工作；希望回覆與完成時間需由對方確認。請勿視為已安排完成。</p>}<p>{action.detail}</p><dl className="v2-meta-grid"><div><dt>照顧活動</dt><dd>{action.activityCategory ? CARE_ACTIVITY_CATEGORY_LABELS[action.activityCategory] : '既有紀錄未分類'}</dd></div><div><dt>責任類型</dt><dd>{RESPONSIBILITY_KIND_LABELS[action.responsibilityKind]}</dd></div><div><dt>目前邀請或接手成員</dt><dd>{assignee?.displayName ?? '尚未有人確認接手'}</dd></div><div><dt>照顧時間</dt><dd>{careTimeDetail(action.careTime) ?? '尚未設定時段'}{action.careTime?.flexibility ? `｜${TIME_FLEXIBILITY_LABELS[action.careTime.flexibility]}` : ''}</dd></div><div><dt>{pending ? '希望完成時間（待對方確認）' : needsRecovery || action.status === 'CANCELLED' ? '原本希望完成時間' : '處理事項期限'}</dt><dd>{formatPrototypeDateTime(action.dueAt)}</dd></div></dl>
          {action.status === 'PENDING_ACCEPTANCE' && <section className="v2-linked-question"><h3>{assignee ? `等待回覆：${assignee.displayName}` : '還沒邀請成員'}</h3><dl className="v2-meta-grid"><div><dt>詢問時間</dt><dd>{action.requestedAt ? formatPrototypeDateTime(action.requestedAt) : '既有紀錄未保存'}</dd></div><div><dt>希望回覆時間</dt><dd>{action.responseRequestedBy ? `${formatPrototypeDateTime(action.responseRequestedBy)} 前` : '尚未設定'}</dd></div></dl><small>希望回覆與照顧時間不同，兩者都需要對方確認；等待回覆不代表已接手</small></section>}
          <p className="v2-scope-note">{operationFeedback(responsibilityStatusMessage(action, assignee?.displayName ?? null))}</p>
          {action.completionNote && <section className="v2-linked-question"><h3>完成補充</h3><p>{action.completionNote}</p><small>此補充只說明處理結果，不代表實際照顧一定已發生，也不是臨床紀錄</small></section>}
          {question && <section className="v2-linked-question" id={`question-${question.id}`}><h3>相關問題</h3><p>{question.text}</p><p>問題狀態：<strong>{QUESTION_STATUS_LABELS[question.status]}</strong></p>{question.status !== 'RESOLVED' && demoQuestionOperationAvailability(state, question.id).allowed && <button className="secondary-button" type="button" onClick={() => { const result = markQuestionResolved(question.id); setOperationError(result.ok ? null : result.message); }}>標示問題已解決</button>}</section>}
          </details>
          {group.id === 'arrange' && isCreator && canInviteHelp && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new?task=help&returnTo=actions`}>{action.status === 'DECLINED' ? '請其他人幫忙' : '請人幫忙'}</Link>}
          {needsRecovery && isCreator && <section className="v2-linked-question"><details className="v2-action-details"><summary>找不到人協助怎麼辦？</summary><h3>{recoveryHeading(action.status)}</h3><p>{NO_AVAILABILITY_GUARANTEE}</p><p>以下提供操作指引，不會自動通知、重新邀請接手或安排服務</p><div className="v2-form-actions">{PROTOTYPE_RECOVERY_CHOICES.map((choice) => <button className="secondary-button" type="button" key={choice.id} onClick={() => setRecoverySelections((current) => ({ ...current, [action.id]: choice.id }))}>查看「{choice.label}」指引</button>)}</div>{selectedRecovery && <p role="status">{recoveryGuidance(selectedRecovery)}</p>}</details></section>}
        </article>;
      })}</WorkGroup>)}</div>
      <details className="v2-quick-details"><summary>我方便收到提醒的時段</summary><ServiceHoursPanel caseId={caseId} /></details>
      <small>{EMERGENCY_BOUNDARY}</small>
      {caseActions.length === 0 && <section className="v2-empty-state"><h2>目前沒有可見的處理事項</h2><p>此頁不顯示未授權事項或其數量</p></section>}
    </section>
  );
}
