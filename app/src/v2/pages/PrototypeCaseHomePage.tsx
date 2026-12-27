import { Link, useParams } from 'react-router-dom';
import { DEMO_ROLE_LABELS } from '../data/mockData';
import { usePrototype } from '../state/PrototypeProvider';
import { caseActivityResponseForCurrentActor, currentCaseActorContext, visibleActionsForCurrentActor, visibleCareCircleForCurrentActor, visibleQuestionsForCurrentActor } from '../state/caseCollaborationSelectors';
import { StatusPill } from '../components/PrototypeShell';
import { canCreateProfessionalRecord } from '../state/professionalRecordState';
import { demoActionOperationAvailability } from '../state/prototypeState';
import { RESPONSIBILITY_KIND_LABELS } from '../data/actionPresentation';
import { caseTaskEntries } from '../data/taskEntryPresentation';
import { updateGrantPaths } from '../state/caseCollaborationSelectors';
import { demoActionCreationAvailability, resolveCurrentDemoActor } from '../state/prototypeState';
import { CARE_ACTIVITY_CATEGORY_LABELS } from '../data/careActivityPresentation';

export function PrototypeCaseHomePage() {
  const { state } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const workspaceCase = state.workspaceCases.find((item) => item.id === caseId);
  const activityResponse = caseActivityResponseForCurrentActor(state, caseId);
  const activities = activityResponse.items;
  const latest = activities[0];
  const visibleActions = visibleActionsForCurrentActor(state, caseId);
  const waiting = visibleActions.filter((item) => item.status === 'PENDING_ACCEPTANCE' && demoActionOperationAvailability(state, item.id, 'ACCEPTED').allowed);
  const active = visibleActions.filter((item) =>
    (item.status === 'ACCEPTED' && demoActionOperationAvailability(state, item.id, 'IN_PROGRESS').allowed)
    || (item.status === 'IN_PROGRESS' && demoActionOperationAvailability(state, item.id, 'COMPLETED').allowed));
  const unresolved = visibleQuestionsForCurrentActor(state, caseId).filter((item) => item.status !== 'RESOLVED');
  const members = visibleCareCircleForCurrentActor(state, caseId);
  const actorContext = currentCaseActorContext(state, caseId);
  const canRecord = updateGrantPaths(state, caseId).length === 1;
  const actor = resolveCurrentDemoActor(state, caseId);
  const canInviteHelp = canRecord && Boolean(actor && demoActionCreationAvailability(state, caseId, actor).allowed);
  return (
    <section className="v2-page v2-case-home-page">
      <header className="v2-page-heading v2-heading-actions"><div><p className="eyebrow">虛構展示個案</p><h1>{workspaceCase?.displayName}的照顧協作</h1><p>目前個案關係：{actorContext?.relationshipLabel}｜資料用途：{actorContext?.purpose}</p>{state.activeRole !== 'FAMILY' && <small>目前正在使用 Prototype 權限預覽：{DEMO_ROLE_LABELS[state.activeRole]}</small>}</div><div className="v2-form-actions"><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/care-structure`}>查看平常照顧安排</Link>{canCreateProfessionalRecord(state, caseId) && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/records/new`}>新增專業照顧紀錄</Link>}</div></header>
      <section className="v2-task-section" aria-labelledby="task-entry-heading"><h2 id="task-entry-heading">今天想先處理什麼呢？</h2><div className="v2-choice-grid v2-task-grid">{caseTaskEntries(caseId).map((entry) => {
        const available = entry.task === 'progress' || (entry.task === 'help' ? canInviteHelp : canRecord);
        return <article className="v2-card" key={entry.task}><h3>{entry.label}</h3><p>{entry.description}</p>{available ? <Link className={entry.task === 'record' ? 'primary-button' : 'secondary-button'} to={entry.to}>{entry.label}</Link> : <p>目前使用身分沒有這項操作權限</p>}{entry.task === 'question' && <small>目前提供問題記錄，獨立回覆與分流尚未提供</small>}</article>;
      })}</div></section>
      <section className="v2-new-summary" aria-labelledby="new-summary-heading"><div><span>目前可見</span><strong>{activities.length}</strong><span>筆個案活動</span></div><div><h2 id="new-summary-heading">先看發生了什麼</h2><p>本 Prototype 尚未建立查看游標或公開已讀名單</p></div><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/timeline`}>查看個案活動</Link></section>
      <div className="v2-dashboard-grid">
        <section className="v2-card"><div className="v2-section-title"><h2>最近一次可見活動</h2>{latest && <StatusPill tone="active">有活動</StatusPill>}</div>{latest ? <><p className="v2-card-copy">{latest.summary}</p><small>{latest.actorLabel}｜{new Date(latest.displayTimestamp).toLocaleString('zh-TW')}</small></> : <p>目前沒有可見活動；這不代表沒有其他未授權資料。</p>}</section>
        <section className="v2-card"><div className="v2-section-title"><h2>等待我接手</h2><strong>{waiting.length}</strong></div><p>{waiting[0]?.title ?? '目前沒有等待接受的事項'}</p>{waiting[0] && <small>{waiting[0].activityCategory ? `${CARE_ACTIVITY_CATEGORY_LABELS[waiting[0].activityCategory]}｜` : ''}責任類型：{RESPONSIBILITY_KIND_LABELS[waiting[0].responsibilityKind]}</small>}<Link className="text-button" to={`/v2/prototype/cases/${caseId}/actions`}>查看處理事項</Link></section>
        <section className="v2-card"><div className="v2-section-title"><h2>處理中的事項</h2><strong>{active.length}</strong></div><p>{active[0]?.title ?? '目前沒有進行中的事項'}</p>{active[0] && <small>{active[0].activityCategory ? `${CARE_ACTIVITY_CATEGORY_LABELS[active[0].activityCategory]}｜` : ''}責任類型：{RESPONSIBILITY_KIND_LABELS[active[0].responsibilityKind]}</small>}<Link className="text-button" to={`/v2/prototype/cases/${caseId}/actions`}>前往處理</Link></section>
        <section className="v2-card"><div className="v2-section-title"><h2>尚未解決的問題</h2><strong>{unresolved.length}</strong></div><p>{unresolved[0]?.text ?? '目前沒有可見且尚未解決的問題'}</p><small>有人回覆或完成事項，不會自動代表問題已解決</small><Link className="text-button" to={`/v2/prototype/cases/${caseId}/timeline`}>查看原始問題紀錄</Link></section>
        <section className="v2-card v2-circle-summary"><div className="v2-section-title"><h2>照顧圈成員</h2><strong>{members.length}</strong></div><div>{members.map((member) => <span key={member.id}>{member.name}<small>{DEMO_ROLE_LABELS[member.role]}</small></span>)}</div><Link className="text-button" to={`/v2/prototype/cases/${caseId}/circle`}>查看角色與期間</Link></section>
      </div>
      <details className="v2-competition-entry"><summary>競賽情境展示</summary><p>查看 72 小時照顧中斷情境與替代安排，與日常協作分開呈現</p><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>開啟競賽情境展示</Link></details>
    </section>
  );
}
