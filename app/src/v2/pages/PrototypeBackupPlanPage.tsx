import { currentActorGrantPaths } from '../state/prototypeState';
import { PrototypeCaseAccessGuard } from '../components/PrototypeCaseAccessGuard';
import { Link, useParams } from 'react-router-dom';
import { usePrototype } from '../state/PrototypeProvider';
import { deriveCareBackupPlan } from '../scenario/backupPlan';
import { SCENARIO_DURATION_LABELS } from '../scenario/presentation';
import { formatPrototypeDateTime } from '../data/careActivityPresentation';
import { RESPONSIBILITY_KIND_LABELS } from '../data/actionPresentation';
import { CARE_NEED_EDIT_LIMIT, SCENARIO_DATA_LIMIT, SCENARIO_STATUS_COPY, SCENARIO_STATUS_ORDER } from '../data/scenarioGuidance';
import { authorizedScenarioInput, hasScenarioReadEvidence } from '../scenario/factAdapter';

export function PrototypeBackupPlanPage() {
  const { state } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  if (!currentActorGrantPaths(state, caseId).some(({ grant }) => grant.capabilities.includes('ACCESS_INVITE')) || !hasScenarioReadEvidence(state, caseId)) {
    return <PrototypeCaseAccessGuard allowContent={false} />;
  }
  const scenario = state.careInterruptionScenarios.find(item => item.id === state.activeCareInterruptionScenarioId && item.caseId === caseId);
  if (!scenario) return <section className="v2-page v2-empty-state"><h1>尚未建立照顧中斷情境</h1><p>先選擇誰暫時無法照顧，以及需要檢查的期間</p><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>設定照顧中斷情境</Link></section>;
  const plan = deriveCareBackupPlan(authorizedScenarioInput(state, caseId), scenario);
  const groups = { COVERED: plan.confirmed, UNCONFIRMED: plan.waitingConfirmation, UNCOVERED: plan.uncovered, UNKNOWN: plan.informationNeeded };
  const recordLink = <details><summary>需要補充照顧情況？</summary><p>{CARE_NEED_EDIT_LIMIT}</p><Link className="text-button" to={`/v2/prototype/cases/${caseId}/updates/new?task=record&returnTo=actions`}>新增照顧情況紀錄</Link></details>;
  return <section className="v2-page v2-scenario-page">
    <header className="v2-page-heading v2-heading-actions"><div><p className="eyebrow">家庭照顧安排整理</p><h1>本次 {SCENARIO_DURATION_LABELS[scenario.duration]}中斷情境的備援整理</h1><p>{plan.unavailableMemberName}自 {formatPrototypeDateTime(scenario.startAt)} 起暫時無法照顧</p></div><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>返回分析與重新檢查</Link></header>
    <section className="v2-card"><h2>{plan.statusSummary}</h2><p>共涉及 {plan.affected.length} 次照顧需求</p><div className="v2-scenario-summary">{SCENARIO_STATUS_ORDER.map(status => <div className={`v2-scenario-status ${status.toLowerCase()}`} key={status}><span>{SCENARIO_STATUS_COPY[status]}</span><strong>{groups[status].length}</strong></div>)}</div><p>{SCENARIO_DATA_LIMIT}</p><small>不代表實際服務一定可提供，也不保證接受後一定到場</small></section>
    {SCENARIO_STATUS_ORDER.map(status => <section className="v2-card" key={status}><h2>{SCENARIO_STATUS_COPY[status]}：{groups[status].length}</h2>{[...groups[status]].sort((a, b) => Date.parse(a.occurrence.startsAt) - Date.parse(b.occurrence.startsAt)).map(item => <article className="v2-linked-question" key={item.occurrence.id}><strong>{item.coverage.title}</strong><p>{formatPrototypeDateTime(item.occurrence.startsAt)}｜{item.coverage.explanation.replace(/。$/, '')}</p>{item.coverage.relevantMemberName && <p>{item.coverage.relevantMemberName}｜{item.coverage.responsibilityKind ? RESPONSIBILITY_KIND_LABELS[item.coverage.responsibilityKind] : '責任資料待補'}</p>}{status === 'UNCONFIRMED' && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>查看等待中的邀請</Link>}{status === 'UNCOVERED' && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario?backupNeedId=${encodeURIComponent(item.coverage.careNeedActionId)}`}>選擇替代安排成員</Link>}{status === 'UNKNOWN' && <><p>請先確認缺少的照顧資料，不會自行推定有人接手</p>{recordLink}</>}</article>)}{!groups[status].length && <p>目前沒有此類安排</p>}</section>)}
    <section className="v2-card"><h2>時間資訊需要確認：{plan.temporalUncertainties.length}</h2><p>這些需求未納入四種狀態統計，不代表已確認安排或沒有缺口</p>{plan.temporalUncertainties.map(item => <div className="v2-linked-question" key={item.sourceActionId}><strong>{item.title}</strong><p>{item.explanation.replace(/。$/, '')}</p>{recordLink}</div>)}</section>
    <section className="v2-card"><h2>下一步</h2><div className="v2-form-actions"><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>查看協助邀請與接手進度</Link><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/support-directions`}>查看可考慮的支持方向</Link></div><p>此結果依目前已記錄的照顧資料整理，不代表實際服務一定可取得，也不代表所有突發情況都已排除</p></section>
  </section>;
}
