import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { RESPONSIBILITY_KIND_LABELS, NO_AVAILABILITY_GUARANTEE, EMERGENCY_BOUNDARY } from '../data/actionPresentation';
import { CARE_ACTIVITY_CATEGORY_LABELS, TIME_FLEXIBILITY_LABELS, careTimeDetail, formatPrototypeDateTime } from '../data/careActivityPresentation';
import { DEMO_ROLE_LABELS } from '../data/mockData';
import { usePrototype } from '../state/PrototypeProvider';
import type { CareInterruptionDuration } from '../scenario/model';
import { COVERAGE_PROTOTYPE_BOUNDARY, COVERAGE_STATUS_LABELS, LONG_TERM_BOUNDARY, SCENARIO_DURATION_LABELS } from '../scenario/presentation';
import { analyzeScenarioTimeline } from '../scenario/occurrenceEngine';
import type { ScenarioTimelineAnalysis } from '../scenario/temporalModel';
import type { PrototypeResponsibilityKind } from '../types/prototype';
import { canMemberReceivePrototypeAction, currentActorGrantPaths } from '../state/prototypeState';
import { visibleActionsForCurrentActor } from '../state/caseCollaborationSelectors';

const statusOrder = ['COVERED', 'UNCONFIRMED', 'UNCOVERED', 'UNKNOWN'] as const;

export function PrototypeCoverageScenarioPage() {
  const { state, saveInterruptionScenario, createScenarioBackup, analyzeInterruptionScenario } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const [searchParams] = useSearchParams();
  const canManageScenario = currentActorGrantPaths(state, caseId).some(({ grant }) => grant.capabilities.includes('ACCESS_INVITE'));
  const members = state.members.filter((member) => member.caseId === caseId);
  const [unavailableMemberId, setUnavailableMemberId] = useState(members[0]?.id ?? '');
  const [startAt, setStartAt] = useState('2026-09-20T08:00');
  const [duration, setDuration] = useState<CareInterruptionDuration>('HOURS_72');
  const [analysis, setAnalysis] = useState<ScenarioTimelineAnalysis | null>(null);
  const [backupNeedId, setBackupNeedId] = useState<string | null>(searchParams.get('backupNeedId'));
  const [backupMemberId, setBackupMemberId] = useState('');
  const [backupKind, setBackupKind] = useState<PrototypeResponsibilityKind>('CARE_EXECUTION');
  const [responseRequestedBy, setResponseRequestedBy] = useState('2026-09-19T17:00');
  const scenario = state.careInterruptionScenarios.find((item) => item.id === state.activeCareInterruptionScenarioId && item.caseId === caseId) ?? null;
  const unavailableMember = scenario ? state.members.find((member) => member.id === scenario.unavailableMemberId) : null;
  const backupMembers = members.filter((member) => member.id !== scenario?.unavailableMemberId && canMemberReceivePrototypeAction(state, caseId, member.id));

  const createScenario = (event: FormEvent) => {
    event.preventDefault();
    saveInterruptionScenario({ caseId, unavailableMemberId, startAt, duration });
    setAnalysis(null);
  };
  const runAnalysis = () => {
    if (scenario) {
      setAnalysis(analyzeScenarioTimeline({ ...state, actions: visibleActionsForCurrentActor(state, caseId) }, scenario));
      analyzeInterruptionScenario(scenario.id);
    }
  };
  const saveBackup = (event: FormEvent) => {
    event.preventDefault();
    const member = backupMembers.find((item) => item.id === backupMemberId);
    if (!scenario || !backupNeedId || !member) return;
    createScenarioBackup({ scenarioId: scenario.id, careNeedActionId: backupNeedId, assignee: member.participant, responsibilityKind: backupKind, responseRequestedBy });
    setBackupNeedId(null);
  };

  if (!canManageScenario) return <section className="v2-page v2-access-denied-page"><h1>目前無法使用照顧中斷情境</h1><p>此 Prototype 只讓具備個案協作管理路徑的成員建立或查看情境，且不會顯示未授權內容。</p><Link className="primary-button" to={`/v2/prototype/cases/${caseId}`}>返回個案首頁</Link></section>;

  return <section className="v2-page">
    <header className="v2-page-heading"><p className="eyebrow">虛構照顧中斷情境</p><h1>如果明天我不能照顧呢？</h1><p>用目前已記錄的照顧需求，逐項檢查中斷期間是否有明確備援。</p></header>
    <p className="v2-scope-note">{COVERAGE_PROTOTYPE_BOUNDARY}</p>
    <form className="v2-card form-stack" onSubmit={createScenario}>
      <h2>建立情境</h2>
      <label>無法提供照顧的成員<select value={unavailableMemberId} onChange={(event) => setUnavailableMemberId(event.target.value)}>{members.map((member) => <option value={member.id} key={member.id}>{member.name}（{DEMO_ROLE_LABELS[member.role]}）</option>)}</select></label>
      <div className="v2-form-row"><label>中斷開始時間<input type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} /></label><label>中斷期間<select value={duration} onChange={(event) => setDuration(event.target.value as CareInterruptionDuration)}>{Object.entries(SCENARIO_DURATION_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>
      <button className="primary-button" type="submit">檢視受影響的照顧需求</button>
    </form>
    {scenario && <section className="v2-card"><h2>{unavailableMember?.name}自 {formatPrototypeDateTime(scenario.startAt)} 起，{SCENARIO_DURATION_LABELS[scenario.duration]}無法提供照顧</h2>{scenario.duration === 'LONG_TERM' && <p>{LONG_TERM_BOUNDARY}</p>}<p>原本安排不會被刪除或改寫；此處只進行情境模擬。</p><small>有限期間包含開始時間、不包含結束時間；不推算跨午夜時間範圍或實際服務可用性。</small><button className="primary-button" type="button" onClick={runAnalysis}>{analysis ? '重新檢查目前安排' : '查看中斷期間照顧安排'}</button></section>}
    {analysis && <>
      {analysis.mode === 'FINITE_WINDOW' && <section className="v2-card"><h2>本次中斷期間需要確認的照顧安排</h2><p>共確認到 {analysis.affected.length} 次照顧需求。</p>{analysis.window && <small>{formatPrototypeDateTime(analysis.window.windowStart)} 起，至 {formatPrototypeDateTime(analysis.window.windowEnd)} 前</small>}</section>}
      {analysis.temporalUncertain.length > 0 && <section className="v2-card"><h2>時間資訊需要確認</h2>{analysis.temporalUncertain.map((item) => <div key={item.sourceActionId}><strong>{item.title}</strong><p>{item.explanation}</p></div>)}<small>這些項目尚未納入備援結果，也不會自動標示為沒有替代安排或資料不足。</small></section>}
      <section className="v2-card"><h2>照顧安排摘要</h2><p>{analysis.mode === 'FINITE_WINDOW' ? `本次中斷期間分析 ${analysis.affected.length} 次照顧需求` : `長期情境以有限模式檢查 ${analysis.coverage.results.length} 項既有照顧需求`}</p><div className="v2-principles">{statusOrder.map((status) => <span key={status}>{COVERAGE_STATUS_LABELS[status]}：{analysis.coverage.counts[status]}</span>)}</div>{analysis.temporalUncertain.length > 0 && <p>另有 {analysis.temporalUncertain.length} 項照顧需求因時間資訊不足，尚未納入備援結果。</p>}<small>「已有確認安排」只表示目前資料中有相符且已接受的安排，不代表實際服務一定可提供；其他狀態保留各自意義。</small><div className="v2-form-actions"><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/backup-plan`}>查看本次中斷情境的備援整理</Link></div></section>
      <div className="v2-action-list">{(analysis.mode === 'FINITE_WINDOW' ? analysis.affected.map((item) => ({ occurrence: item.occurrence, item: item.coverage })) : analysis.coverage.results.map((item) => ({ occurrence: null, item }))).map(({ occurrence, item }) => <article className="v2-card" key={occurrence?.id ?? item.careNeedActionId} id={`coverage-${item.careNeedActionId}`}><div className="v2-card-heading"><div><span className="v2-fake-label">{item.activityCategory ? CARE_ACTIVITY_CATEGORY_LABELS[item.activityCategory] : '活動資料待補'}</span><h2>{item.title}</h2></div><strong>{COVERAGE_STATUS_LABELS[item.status]}</strong></div><p>{occurrence ? formatPrototypeDateTime(occurrence.startsAt) : careTimeDetail(item.careTime) ?? '照顧時間資料不足'}{item.careTime?.flexibility ? `｜${TIME_FLEXIBILITY_LABELS[item.careTime.flexibility]}` : ''}</p><p>{item.explanation}</p>{item.relevantMemberName && <dl className="v2-meta-grid"><div><dt>相關成員</dt><dd>{item.relevantMemberName}</dd></div><div><dt>責任類型</dt><dd>{item.responsibilityKind ? RESPONSIBILITY_KIND_LABELS[item.responsibilityKind] : '未確認'}</dd></div></dl>}{item.status !== 'COVERED' && <div className="v2-form-actions"><button className="secondary-button" type="button" onClick={() => { setBackupNeedId(item.careNeedActionId); setBackupMemberId(backupMembers[0]?.id ?? ''); }}>建立替代安排</button><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new?careNeedId=${item.careNeedActionId}`}>補充照顧資訊</Link><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/support-directions`}>查看可考慮的長照／在地資源</Link></div>}</article>)}</div>
    </>}
    {backupNeedId && scenario && <form className="v2-card form-stack" onSubmit={saveBackup}><h2>建立虛構替代安排</h2><p>{analysis?.coverage.results.find((item) => item.careNeedActionId === backupNeedId)?.title}</p><label>詢問成員<select value={backupMemberId} onChange={(event) => setBackupMemberId(event.target.value)}>{backupMembers.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select></label><label>責任類型<select value={backupKind} onChange={(event) => setBackupKind(event.target.value as PrototypeResponsibilityKind)}>{Object.entries(RESPONSIBILITY_KIND_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>希望回覆時間<input type="datetime-local" value={responseRequestedBy} onChange={(event) => setResponseRequestedBy(event.target.value)} /></label><p>建立後先是「等待接受」，不會自動視為已有確認安排。請重新檢查安排以查看最新結果。</p><button className="primary-button" type="submit">建立等待接受的替代安排</button></form>}
    {scenario && <section className="v2-card"><h2>下一步</h2><p>{NO_AVAILABILITY_GUARANTEE}</p><p>{EMERGENCY_BOUNDARY}</p><div className="v2-form-actions"><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>前往接受或處理替代安排</Link></div></section>}
  </section>;
}
