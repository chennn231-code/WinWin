import { Link, useParams } from 'react-router-dom';
import { usePrototype } from '../state/PrototypeProvider';
import { deriveCareBackupPlan } from '../scenario/backupPlan';
import { SCENARIO_DURATION_LABELS } from '../scenario/presentation';
import { formatPrototypeDateTime } from '../data/careActivityPresentation';
import { RESPONSIBILITY_KIND_LABELS } from '../data/actionPresentation';

export function PrototypeBackupPlanPage() {
  const { state } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const scenario = state.careInterruptionScenarios.find((item) => item.id === state.activeCareInterruptionScenarioId && item.caseId === caseId);
  if (!scenario) return <section className="v2-page v2-empty-state"><h1>尚未建立照顧中斷情境</h1><p>請先選擇誰暫時無法照顧，以及需要檢查的期間。</p><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>建立照顧中斷情境</Link></section>;
  const latestAnalysisEvent = [...state.careContinuityEvents].reverse().find((event) => event.scenarioId === scenario.id && event.type !== 'SCENARIO_CREATED');
  const plan = deriveCareBackupPlan(state, scenario, latestAnalysisEvent?.occurredAt ?? scenario.createdAt);
  const group = (title: string, items: typeof plan.affected, action: (item: typeof plan.affected[number]) => React.ReactNode) => <section className="v2-card"><h2>{title}：{items.length}</h2>{items.map((item) => <article className="v2-linked-question" key={item.occurrence.id}><strong>{item.coverage.title}</strong><p>{formatPrototypeDateTime(item.occurrence.startsAt)}｜{item.coverage.explanation}</p>{item.coverage.relevantMemberName && <p>{item.coverage.relevantMemberName}｜{item.coverage.responsibilityKind ? RESPONSIBILITY_KIND_LABELS[item.coverage.responsibilityKind] : '責任資料待補'}</p>}{action(item)}</article>)}{items.length === 0 && <p>目前沒有此類安排。</p>}</section>;
  return <section className="v2-page">
    <header className="v2-page-heading v2-heading-actions"><div><p className="eyebrow">家庭照顧安排整理</p><h1>本次 {SCENARIO_DURATION_LABELS[scenario.duration]}中斷情境的備援整理</h1><p>{plan.unavailableMemberName}自 {formatPrototypeDateTime(scenario.startAt)} 起暫時無法提供照顧。</p></div><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>重新檢查目前安排</Link></header>
    <section className="v2-card"><h2>{plan.statusSummary}</h2><p>共涉及 {plan.affected.length} 次照顧需求：已有確認安排 {plan.confirmed.length}、尚待確認 {plan.waitingConfirmation.length}、目前沒有替代安排 {plan.uncovered.length}、資料不足 {plan.informationNeeded.length}。</p><p>另有 {plan.temporalUncertainties.length} 項時間資訊需要確認。</p><small>依目前輸入資料整理，不代表實際服務一定可提供。分析時間：{formatPrototypeDateTime(plan.analysedAt)}</small></section>
    {group('已有確認安排', plan.confirmed, () => null)}
    {group('尚待確認', plan.waitingConfirmation, (item) => <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions#action-${item.coverage.relevantActionId}`}>查看／確認目前等待中的安排</Link>)}
    {group('沒有替代安排', plan.uncovered, (item) => <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario?backupNeedId=${item.coverage.careNeedActionId}`}>建立替代安排</Link>)}
    {group('資料不足', plan.informationNeeded, (item) => <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new?careNeedId=${item.coverage.careNeedActionId}`}>補充備援資訊</Link>)}
    <section className="v2-card"><h2>時間資訊需要確認：{plan.temporalUncertainties.length}</h2>{plan.temporalUncertainties.map((item) => <div className="v2-linked-question" key={item.sourceActionId}><strong>{item.title}</strong><p>{item.explanation}</p><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new?careNeedId=${item.sourceActionId}`}>補充時間資訊</Link></div>)}</section>
    <section className="v2-card"><h2>下一步</h2><div className="v2-form-actions"><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>查看照顧安排</Link><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/support-directions`}>查看可考慮的支持方向</Link></div><p>此結果依目前已確認的家庭照顧資料整理，不代表實際服務一定可取得，也不代表所有突發情況都已排除。</p></section>
  </section>;
}
