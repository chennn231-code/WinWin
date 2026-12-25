import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { RESPONSIBILITY_KIND_LABELS, NO_AVAILABILITY_GUARANTEE, EMERGENCY_BOUNDARY } from '../data/actionPresentation';
import { CARE_ACTIVITY_CATEGORY_LABELS, TIME_FLEXIBILITY_LABELS, careTimeDetail, formatPrototypeDateTime } from '../data/careActivityPresentation';
import { DEMO_ROLE_LABELS } from '../data/mockData';
import { CARE_NEED_EDIT_LIMIT, SCENARIO_DATA_LIMIT, SCENARIO_STATUS_COPY, SCENARIO_STATUS_ORDER, scenarioDisplayRows, validScenarioStart } from '../data/scenarioGuidance';
import { usePrototype } from '../state/PrototypeProvider';
import type { CareInterruptionDuration } from '../scenario/model';
import { COVERAGE_PROTOTYPE_BOUNDARY, LONG_TERM_BOUNDARY, SCENARIO_DURATION_LABELS } from '../scenario/presentation';
import type { ScenarioTimelineAnalysis } from '../scenario/temporalModel';
import type { PrototypeResponsibilityKind, PrototypeState } from '../types/prototype';
import { currentActorGrantPaths, resolveCurrentDemoActor, demoActionCreationAvailability } from '../state/prototypeState';
import { allowedBackupAssignees, visibleActionsForCurrentActor, visibleCareCircleForCurrentActor } from '../state/caseCollaborationSelectors';
import { visibleCareNeeds } from '../core/prototypeFactSelectors';
import { analyzeAuthorizedScenario, saveCareInterruptionScenario } from '../scenario/applicationState';
import { careNeedSourceActions, hasScenarioReadEvidence, scenarioReadContextKey, scenarioRecipientContextKey } from '../scenario/factAdapter';

export function PrototypeCoverageScenarioPage() {
  const { state, saveInterruptionScenario, createScenarioBackup, analyzeInterruptionScenario } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const [searchParams] = useSearchParams();
  const paths = currentActorGrantPaths(state, caseId);
  const canManageScenario = paths.some(({ grant }) => grant.capabilities.includes('ACCESS_INVITE')) && hasScenarioReadEvidence(state, caseId);
  const actorKey = scenarioReadContextKey(state, caseId);
  const members = visibleCareCircleForCurrentActor(state, caseId);
  const scenario = state.careInterruptionScenarios.find(item => item.id === state.activeCareInterruptionScenarioId && item.caseId === caseId) ?? null;
  const [contextKey, setContextKey] = useState(actorKey);
  const [step, setStep] = useState<1 | 2 | 3 | null>(scenario ? null : 1);
  const [unavailableMemberId, setUnavailableMemberId] = useState(scenario?.unavailableMemberId ?? '');
  const [startAt, setStartAt] = useState(scenario?.startAt ?? '2026-09-20T08:00');
  const [duration, setDuration] = useState<CareInterruptionDuration>(scenario?.duration ?? 'HOURS_72');
  const [analysis, setAnalysis] = useState<ScenarioTimelineAnalysis | null>(null);
  const [analysisBasis, setAnalysisBasis] = useState<Pick<PrototypeState, 'actions' | 'careNeeds' | 'responsibilityCycles'> | null>(null);
  const [pendingAnalysisId, setPendingAnalysisId] = useState<string | null>(null);
  const [backupNeedId, setBackupNeedId] = useState<string | null>(searchParams.get('backupNeedId'));
  const [backupMemberId, setBackupMemberId] = useState('');
  const [backupKind, setBackupKind] = useState<PrototypeResponsibilityKind>('CARE_EXECUTION');
  const [responseRequestedBy, setResponseRequestedBy] = useState('2026-09-19T17:00');
  const [backupConfirm, setBackupConfirm] = useState(false);
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupReceipt, setBackupReceipt] = useState<string | null>(null);
  const recipientKey = scenarioRecipientContextKey(state, caseId);
  const [backupContextKey, setBackupContextKey] = useState(recipientKey);
  const backupContextChanged = backupContextKey !== recipientKey;
  const contextChanged = contextKey !== actorKey;
  useEffect(() => {
    if (!backupContextChanged) return;
    setBackupMemberId(''); setBackupContextKey(recipientKey);
  }, [recipientKey, backupContextChanged]);
  useEffect(() => {
    if (!contextChanged) return;
    // Render guards hide sensitive output immediately, before this cleanup effect.
    setAnalysis(null); setAnalysisBasis(null); setPendingAnalysisId(null);
    setUnavailableMemberId(''); setBackupNeedId(null); setBackupMemberId('');
    setBackupConfirm(false); setBackupError(null); setBackupReceipt(null);
  }, [actorKey, contextChanged]);
  useEffect(() => {
    if (!backupNeedId || contextChanged) return;
    // Run after the existing route scroll reset so the selected form stays in view.
    const frame = requestAnimationFrame(() => document.getElementById('backup-invitation')?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [backupNeedId, backupConfirm, contextChanged]);
  const selectedUnavailable = members.find(m => m.id === unavailableMemberId);
  const unavailableMember = members.find(m => m.id === scenario?.unavailableMemberId);
  const backupMembers = allowedBackupAssignees(state, caseId, backupNeedId ?? '').filter(member => member.id !== scenario?.unavailableMemberId);
  const selectedBackup = backupContextChanged ? undefined : backupMembers.find(m => m.id === backupMemberId);
  const selectedBackupMemberId = selectedBackup?.id ?? '';
  const readableSourceIds = new Set(careNeedSourceActions(state, caseId).map(source => source.id));
  const backupNeed = readableSourceIds.has(backupNeedId ?? '') ? visibleCareNeeds(state, caseId).find(n => n.id === backupNeedId)
    ?? visibleActionsForCurrentActor(state, caseId).find(a => a.id === backupNeedId && !a.backupForActionId && !a.backupForCareNeedId) : undefined;
  const analysisStale = analysisBasis && (analysisBasis.actions !== state.actions || analysisBasis.careNeeds !== state.careNeeds || analysisBasis.responsibilityCycles !== state.responsibilityCycles);
  // Current, readable Action facts can explain the current Engine result without
  // projecting the existence or trigger of an unverifiable historical analysis.
  const acceptedBackupIds = new Set(visibleActionsForCurrentActor(state, caseId)
    .filter(a => (a.backupForCareNeedId || a.backupForActionId)
      && ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'].includes(a.status)).map(a => a.id));
  const displayAnalysis = (current: PrototypeState, currentScenario: NonNullable<typeof scenario>) => {
    setAnalysis(analyzeAuthorizedScenario(current, currentScenario));
    setAnalysisBasis({ actions: current.actions, careNeeds: current.careNeeds, responsibilityCycles: current.responsibilityCycles });
  };
  useEffect(() => {
    if (pendingAnalysisId && scenario?.id === pendingAnalysisId && canManageScenario && !contextChanged) {
      displayAnalysis(state, scenario);
      setPendingAnalysisId(null);
    }
  }, [pendingAnalysisId, state.actions, scenario, canManageScenario, contextChanged]);
  const validateSettings = () => {
    if (contextChanged || !canManageScenario) return '個案或使用身分已改變，請重新確認情境';
    if (!selectedUnavailable) return '請選擇一位暫時無法照顧的人';
    if (!validScenarioStart(startAt)) return '請填寫有效的中斷開始日期與時間，既有情境與分析結果未變更';
    if (!(duration in SCENARIO_DURATION_LABELS)) return '請選擇情境期間';
    return null;
  };
  const advance = () => {
    const error = step === 1 ? (!selectedUnavailable ? '請選擇一位暫時無法照顧的人' : null) : validateSettings();
    setScenarioError(error);
    if (!error) setStep(step === 1 ? 2 : 3);
  };
  const submitScenario = (event: FormEvent) => {
    event.preventDefault();
    const error = validateSettings();
    if (error) { setScenarioError(error); return; }
    if (step !== 3) { advance(); return; }
    const input = { caseId, unavailableMemberId, startAt, duration };
    const next = saveCareInterruptionScenario(state, input);
    const saved = next.careInterruptionScenarios.find(s => s.id === next.activeCareInterruptionScenarioId);
    if (next === state || !saved) { setScenarioError('目前無法建立情境，請確認個案權限'); return; }
    saveInterruptionScenario(input);
    analyzeInterruptionScenario(saved.id);
    displayAnalysis(next, saved);
    setScenarioError(null); setStep(null); setBackupNeedId(null); setBackupReceipt(null);
  };
  const runAnalysis = () => {
    if (!scenario || !canManageScenario || contextChanged) return;
    displayAnalysis(state, scenario);
    analyzeInterruptionScenario(scenario.id);
  };
  const backupInput = () => ({ scenarioId: scenario?.id ?? '', careNeedActionId: backupNeedId ?? '',
    assignee: selectedBackup?.participant ?? { identityId: '', membershipId: '' }, responsibilityKind: backupKind, responseRequestedBy });
  const validateBackup = () => {
    const actor = resolveCurrentDemoActor(state, caseId);
    if (!scenario || !backupNeed || contextChanged || !canManageScenario || !actor || !demoActionCreationAvailability(state, caseId, actor).allowed) return '目前的角色或照顧資料無法建立這項安排，請確認權限與需求後再試';
    if (!selectedBackup) return '請選擇一位目前可承接安排的成員';
    if (!validScenarioStart(responseRequestedBy)) return '請填寫有效的希望回覆時間';
    return null;
  };
  const confirmBackup = (event: FormEvent) => {
    event.preventDefault(); const error = validateBackup(); setBackupError(error);
    if (!error) setBackupConfirm(true);
  };
  const sendBackup = () => {
    const error = validateBackup(); setBackupError(error);
    if (error || !backupConfirm || !scenario) return;
    const actor = resolveCurrentDemoActor(state, caseId);
    if (!actor) { setBackupError('目前無法確認使用身分，請重新選擇'); return; }
    const result = createScenarioBackup(backupInput(), { accountId: state.currentAccountId, caseId, actor,
      scenarioId: scenario.id, sourceId: backupNeedId ?? '' });
    if (!result.ok) { setBackupError(result.message); return; }
    analyzeInterruptionScenario(scenario.id);
    setPendingAnalysisId(scenario.id);
    setBackupReceipt('已送出協助邀請，等待對方接受，尚未有人因此確認接手');
    setBackupNeedId(null); setBackupConfirm(false);
  };
  const beginBackup = (needId: string) => {
    setBackupNeedId(needId); setBackupMemberId(''); setBackupConfirm(false); setBackupError(null); setBackupReceipt(null);
  };
  const reopenSettings = () => { setStep(1); setScenarioError(null); setBackupNeedId(null); };
  const resetContext = () => {
    setContextKey(actorKey); setStep(1); setUnavailableMemberId(''); setStartAt('2026-09-20T08:00'); setDuration('HOURS_72');
    setAnalysis(null); setAnalysisBasis(null); setPendingAnalysisId(null); setBackupNeedId(null); setBackupReceipt(null); setBackupError(null); setBackupConfirm(false);
  };

  if (!canManageScenario) return <section className="v2-page v2-access-denied-page"><h1>目前無法使用照顧中斷情境</h1><p>目前使用身分無法建立或查看這項情境，不會顯示未授權內容</p><Link className="primary-button" to={`/v2/prototype/cases/${caseId}`}>返回個案首頁</Link></section>;
  if (contextChanged) return <section className="v2-page"><h1>請重新確認個案與使用身分</h1><p>原本的選擇尚未送出，不會沿用到新的個案或身分</p><button className="primary-button" onClick={resetContext}>重新設定情境</button></section>;

  return <section className="v2-page v2-scenario-page">
    <header className="v2-page-heading"><p className="eyebrow">進階應用｜競賽情境展示</p><h1>如果明天我不能照顧呢？</h1><p>選擇暫時無法照顧的人與期間，再看看哪些照顧事項需要協助</p><Link className="text-button" to={`/v2/prototype/cases/${caseId}`}>返回個案首頁</Link></header>
    <p className="v2-scope-note">{COVERAGE_PROTOTYPE_BOUNDARY.replace(/。$/, '')}</p>
    {step && <form id="scenario-setup-form" className="v2-card form-stack" onSubmit={submitScenario} noValidate>
      <ol className="v2-scenario-steps" aria-label="情境設定步驟">{['選擇照顧者', '設定期間', '確認情境'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
      <p className="eyebrow">步驟 {step}／3</p>
      {step === 1 && <><h2>選擇暫時無法照顧的人</h2><div className="v2-scenario-options" role="group" aria-label="暫時無法照顧的人">{members.map(member => <button type="button" className="v2-scenario-option" aria-pressed={unavailableMemberId === member.id} onClick={() => { setUnavailableMemberId(member.id); setScenarioError(null); }} key={member.id}><strong>{member.name}</strong><span>{DEMO_ROLE_LABELS[member.role]}</span></button>)}</div>{!members.length && <p>目前沒有可以顯示的成員</p>}<small>這只是在設定情境，不會指定其他人接手</small></>}
      {step === 2 && <><h2>選擇期間與開始時間</h2><div className="v2-scenario-options" role="group" aria-label="情境期間">{(['HOURS_24', 'HOURS_72', 'DAYS_7'] as const).map(value => <button type="button" className="v2-scenario-option" aria-pressed={duration === value} onClick={() => setDuration(value)} key={value}><strong>{SCENARIO_DURATION_LABELS[value]}</strong>{value === 'HOURS_72' && <span>競賽主要展示</span>}</button>)}</div><details><summary>其他既有情境</summary><button type="button" className="secondary-button" aria-pressed={duration === 'LONG_TERM'} onClick={() => setDuration('LONG_TERM')}>長期無法照顧</button><p>{LONG_TERM_BOUNDARY.replaceAll('。', '，').replace(/，$/, '')}</p></details><label>中斷開始時間<input type="datetime-local" value={startAt} aria-invalid={Boolean(scenarioError)} aria-describedby={scenarioError ? 'scenario-time-error' : undefined} onChange={event => setStartAt(event.target.value)} /></label><small>時間以台北時區顯示，不會用任意時間替代空白或錯誤輸入</small></>}
      {step === 3 && <><h2>確認情境</h2><dl className="v2-meta-grid"><div><dt>暫時無法照顧的人</dt><dd>{selectedUnavailable?.name ?? '請返回選擇'}</dd></div><div><dt>開始時間</dt><dd>{validScenarioStart(startAt) ? formatPrototypeDateTime(startAt) : '請返回填寫有效時間'}</dd></div><div><dt>情境期間</dt><dd>{SCENARIO_DURATION_LABELS[duration]}</dd></div><div><dt>分析使用的資料範圍</dt><dd>目前個案依既有權限可使用的照顧需求、責任與協助安排</dd></div></dl><p>{SCENARIO_DATA_LIMIT}</p></>}
      {scenarioError && <p id="scenario-time-error" role="alert" className="form-message error">{scenarioError}</p>}
      <div className="v2-form-actions">{step > 1 && <button type="button" className="secondary-button" onClick={() => { setStep(step === 3 ? 2 : 1); setScenarioError(null); }}>{step === 3 ? '返回修改' : '上一步'}</button>}{step < 3 && <button className="primary-button" type="button" onClick={advance}>下一步</button>}{step === 3 && <button className="primary-button" type="submit">開始分析</button>}{scenario && <button className="text-button" type="button" onClick={() => { setStep(null); setScenarioError(null); }}>取消修改</button>}</div>
    </form>}
    {scenario && <section className="v2-card"><h2>{unavailableMember?.name ?? '所選成員'}暫時無法照顧｜{SCENARIO_DURATION_LABELS[scenario.duration]}</h2><p>開始時間：{formatPrototypeDateTime(scenario.startAt)}</p><div className="v2-form-actions"><button className="primary-button" type="button" onClick={runAnalysis}>重新分析目前安排</button>{!step && <button className="secondary-button" type="button" onClick={reopenSettings}>修改情境設定</button>}<Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>查看協助邀請與接手進度</Link></div><small>原本安排保留不變，分析結果不代表實際服務一定可提供</small></section>}
    {backupReceipt && <p role="status" className="v2-toast">{backupReceipt}</p>}
    {analysis && <>
      <section className="v2-card" aria-labelledby="scenario-results-heading"><h2 id="scenario-results-heading">照顧安排摘要</h2><p>{analysis.mode === 'FINITE_WINDOW' ? `本次中斷期間分析 ${analysis.affected.length} 次照顧需求` : `長期情境以有限模式檢查 ${analysis.coverage.results.length} 項既有照顧需求`}</p><div className="v2-scenario-summary">{SCENARIO_STATUS_ORDER.map(status => <div className={`v2-scenario-status ${status.toLowerCase()}`} key={status}><span>{SCENARIO_STATUS_COPY[status]}</span><strong>{analysis.coverage.counts[status]}</strong></div>)}</div><p>{SCENARIO_DATA_LIMIT}</p>{analysisStale && <p role="status">照顧安排已變更，請按「重新分析目前安排」查看最新結果</p>}{analysis.window && <small>{formatPrototypeDateTime(analysis.window.windowStart)} 起，至 {formatPrototypeDateTime(analysis.window.windowEnd)} 前</small>}<p>已有確認安排表示資料中有相符且已接受的安排，不保證實際到場或服務可取得</p><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/backup-plan`}>查看照顧缺口與替代安排</Link></section>
      {analysis.temporalUncertain.length > 0 && <section className="v2-card"><h2>時間資訊需要確認：{analysis.temporalUncertain.length}</h2>{analysis.temporalUncertain.map(item => <div key={item.sourceActionId}><strong>{item.title}</strong><p>{item.explanation.replace(/。$/, '')}</p></div>)}<p>這些需求尚未納入四種狀態統計，也不會被當成已有確認安排</p><small>{CARE_NEED_EDIT_LIMIT}</small></section>}
      {analysis.coverage.results.length === 0 && <p className="v2-card">目前沒有可列入本次分析的已記錄需求，不能據此判定沒有照顧缺口</p>}
      <div className="v2-action-list" aria-label="依照顧時間排序的事項">{scenarioDisplayRows(analysis).map(({ occurrence, item }) => <article className={`v2-card v2-scenario-result ${item.status.toLowerCase()}`} key={occurrence?.id ?? item.careNeedActionId} id={`coverage-${occurrence?.id ?? item.careNeedActionId}`}><div className="v2-card-heading"><div><span className="v2-fake-label">{item.activityCategory ? CARE_ACTIVITY_CATEGORY_LABELS[item.activityCategory] : '活動資料待補'}</span><h2>{item.title}</h2></div><strong>{SCENARIO_STATUS_COPY[item.status]}</strong></div><p>{occurrence ? formatPrototypeDateTime(occurrence.startsAt) : careTimeDetail(item.careTime) ?? '照顧時間資料不足'}{item.careTime?.flexibility ? `｜${TIME_FLEXIBILITY_LABELS[item.careTime.flexibility]}` : ''}</p><p>{item.explanation.replace(/。$/, '')}</p>{item.relevantActionId && acceptedBackupIds.has(item.relevantActionId) && item.status === 'COVERED' && !analysisStale && <p className="v2-scope-note">這項替代邀請已被接受，目前列為已有確認安排，尚未表示照顧已完成</p>}{item.relevantMemberName && <p>{item.relevantMemberName}｜{item.responsibilityKind ? RESPONSIBILITY_KIND_LABELS[item.responsibilityKind] : '責任資料待補'}</p>}{item.status === 'UNCOVERED' && <button className="secondary-button" type="button" onClick={() => beginBackup(item.careNeedActionId)}>邀請成員協助這項安排</button>}{item.status === 'UNCONFIRMED' && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>查看等待中的邀請</Link>}{item.status === 'UNKNOWN' && <p className="v2-scope-note">請先與照顧成員確認缺少的資料，不會自行推定已有人接手</p>}{item.status !== 'COVERED' && <details><summary>需要補充照顧情況？</summary><p>{CARE_NEED_EDIT_LIMIT}</p><Link className="text-button" to={`/v2/prototype/cases/${caseId}/updates/new?task=record&returnTo=actions`}>新增照顧情況紀錄</Link></details>}</article>)}</div>
    </>}
    {backupNeedId && scenario && <section id="backup-invitation" className="v2-card v2-backup-invitation" aria-labelledby="backup-invitation-heading"><h2 id="backup-invitation-heading">{backupConfirm ? '確認協助邀請' : '選擇替代安排成員'}</h2><p>需要協助的事項：{backupNeed?.title ?? '目前無法確認這項需求'}</p>{!backupConfirm ? <form id="backup-invitation-form" className="form-stack" onSubmit={confirmBackup} noValidate><label>詢問成員<select value={selectedBackupMemberId} aria-invalid={Boolean(backupError)} aria-describedby={backupError ? 'backup-form-error' : undefined} onChange={event => setBackupMemberId(event.target.value)}><option value="">請選擇成員</option>{backupMembers.map(member => <option value={member.id} key={member.id}>{member.name}</option>)}</select></label>{!backupMembers.length && <p>目前沒有符合既有規則的可邀請成員，不會假裝已完成安排</p>}<label>責任類型<select value={backupKind} onChange={event => setBackupKind(event.target.value as PrototypeResponsibilityKind)}>{Object.entries(RESPONSIBILITY_KIND_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>希望回覆時間<input type="datetime-local" value={responseRequestedBy} onChange={event => setResponseRequestedBy(event.target.value)} /></label><small>希望回覆時間不是服務排班或到場承諾</small><div className="v2-form-actions"><button className="primary-button" type="submit">確認邀請</button><button className="secondary-button" type="button" onClick={() => setBackupNeedId(null)}>返回分析結果</button></div></form> : <><dl className="v2-meta-grid"><div><dt>邀請成員</dt><dd>{selectedBackup?.name ?? '目前無法邀請此成員'}</dd></div><div><dt>責任類型</dt><dd>{RESPONSIBILITY_KIND_LABELS[backupKind]}</dd></div><div><dt>希望回覆時間</dt><dd>{validScenarioStart(responseRequestedBy) ? formatPrototypeDateTime(responseRequestedBy) : '請返回修改'}</dd></div></dl><p>照顧時段：{careTimeDetail(backupNeed?.careTime) ?? '資料尚未完整'}</p><p>這項邀請沿用原需求的時段與發生方式，可能影響情境內同一需求的多次安排</p><p>送出後等待對方接受，接受也不代表已完成或保證到場</p><div className="v2-form-actions"><button className="secondary-button" type="button" onClick={() => { setBackupConfirm(false); setBackupError(null); }}>返回修改邀請</button><button className="primary-button" type="button" onClick={sendBackup}>送出協助邀請</button></div></>}{backupError && <p id="backup-form-error" role="alert" className="form-message error">{backupError}</p>}</section>}
    {scenario && <section className="v2-card"><h2>下一步</h2><p>{NO_AVAILABILITY_GUARANTEE.replace(/。$/, '')}</p><p>{EMERGENCY_BOUNDARY.replace(/。$/, '')}</p><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/actions`}>前往接受或處理替代安排</Link></section>}
  </section>;
}
