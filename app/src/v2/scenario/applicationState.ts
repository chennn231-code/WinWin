import type { ActionStatus, PrototypeCareContinuityEvent, PrototypeState } from '../types/prototype';
import type { CaseParticipantRef } from '../authorization/domainAuthorizationContract';
import type { NewCareInterruptionScenario, ScenarioBackupInput } from './model';
import type { ScenarioTimelineAnalysis } from './temporalModel';
import { analyzeScenarioTimeline } from './occurrenceEngine';
import { canonicalDemoActivityTimestamp } from '../data/demoClock';
import { authorizedScenarioInput, hasScenarioReadEvidence } from './factAdapter';
import { assignPrototypeAction, prototypeBackupInvitationAllowed, resolvePrototypeBackupSource, currentActorGrantPaths, demoActionCreationAvailability, nextDemoActivitySequence, resolveCurrentDemoActor, sameParticipant, transitionAction } from '../state/prototypeState';

export const BACKUP_ACCEPTANCE_REANALYSIS_MESSAGE = '對方已接受這項安排，系統已依目前資料重新分析照顧安排。';

export function analyzeAuthorizedScenario(state: PrototypeState, scenario: NewCareInterruptionScenario & { id: string; createdAt: string }) {
  return analyzeScenarioTimeline(authorizedScenarioInput(state, scenario.caseId), scenario);
}

export function saveCareInterruptionScenario(state: PrototypeState, input: NewCareInterruptionScenario): PrototypeState {
  const member = state.members.find((item) => item.id === input.unavailableMemberId && item.caseId === input.caseId);
  if (!member || !currentActorGrantPaths(state, input.caseId).length) return state;
  const id = `care-interruption-${state.careInterruptionScenarios.length + 1}`;
  const sequence = nextDemoActivitySequence(state, input.caseId);
  const actor = resolveCurrentDemoActor(state, input.caseId) ?? undefined;
  const scenario = { ...input, id, createdAt: canonicalDemoActivityTimestamp(sequence) };
  const event: PrototypeCareContinuityEvent = {
    id: `care-continuity-event-${state.careContinuityEvents.length + 1}`,
    type: 'SCENARIO_CREATED', caseId: input.caseId, scenarioId: id,
    unavailableMemberId: input.unavailableMemberId, duration: input.duration,
    occurredAt: scenario.createdAt, activitySequence: sequence, actor,
    actorDisplayRole: state.demoActorSelections[input.caseId]?.displayRole
  };
  return {
    ...state,
    careInterruptionScenarios: [...state.careInterruptionScenarios, scenario],
    activeCareInterruptionScenarioId: id,
    careContinuityEvents: [...state.careContinuityEvents, event],
    successMessage: '已建立虛構照顧中斷情境'
  };
}

function analysisCounts(analysis: ScenarioTimelineAnalysis) {
  return { ...analysis.coverage.counts };
}

function appendAnalysisEvents(
  state: PrototypeState,
  scenarioId: string,
  analysis: ScenarioTimelineAnalysis,
  triggerActionId?: string,
  beforeAnalysis?: ScenarioTimelineAnalysis
): PrototypeState {
  const scenario = state.careInterruptionScenarios.find((item) => item.id === scenarioId);
  if (!scenario) return state;
  const previous = [...state.careContinuityEvents].reverse().find((event) =>
    event.scenarioId === scenarioId && (event.type === 'COVERAGE_ANALYZED' || event.type === 'REANALYSIS_PERFORMED'));
  const actor = resolveCurrentDemoActor(state, scenario.caseId) ?? undefined;
  const actorDisplayRole = state.demoActorSelections[scenario.caseId]?.displayRole;
  const counts = analysisCounts(analysis);
  const occurrenceCount = analysis.coverage.results.length;
  const previousCounts = previous?.afterCounts ?? previous?.counts;
  if (previous && !triggerActionId && previous.occurrenceCount === occurrenceCount
    && previousCounts && Object.keys(counts).every((key) => previousCounts[key as keyof typeof counts] === counts[key as keyof typeof counts])) {
    return state;
  }
  const gapCount = counts.UNCONFIRMED + counts.UNCOVERED + counts.UNKNOWN;
  const sequence = nextDemoActivitySequence(state, scenario.caseId);
  const occurredAt = canonicalDemoActivityTimestamp(sequence);
  const event: PrototypeCareContinuityEvent = previous ? {
    id: `care-continuity-event-${state.careContinuityEvents.length + 1}`,
    type: 'REANALYSIS_PERFORMED', caseId: scenario.caseId, scenarioId, occurredAt,
    activitySequence: sequence, actor, actorDisplayRole, occurrenceCount,
    // Prior snapshots may include facts the current actor can no longer read.
    // Only a freshly authorized pre-transition analysis is safe before evidence.
    beforeCounts: beforeAnalysis?.coverage.counts,
    afterCounts: counts, triggerActionId
  } : {
    id: `care-continuity-event-${state.careContinuityEvents.length + 1}`,
    type: 'COVERAGE_ANALYZED', caseId: scenario.caseId, scenarioId, occurredAt,
    activitySequence: sequence, actor, actorDisplayRole, occurrenceCount, counts
  };
  const events = [...state.careContinuityEvents, event];
  if (!previous) events.push({
    id: `care-continuity-event-${state.careContinuityEvents.length + 2}`,
    type: 'BACKUP_PLAN_DERIVED', caseId: scenario.caseId, scenarioId,
    occurredAt: canonicalDemoActivityTimestamp(sequence + 1), activitySequence: sequence + 1,
    actor, actorDisplayRole, gapCount, backupActionsNeeded: gapCount
  });
  return { ...state, careContinuityEvents: events };
}

export function recordCareContinuityAnalysis(state: PrototypeState, scenarioId: string): PrototypeState {
  const scenario = state.careInterruptionScenarios.find((item) => item.id === scenarioId);
  if (!scenario || !hasScenarioReadEvidence(state, scenario.caseId)) return state;
  return appendAnalysisEvents(state, scenarioId, analyzeAuthorizedScenario(state, scenario));
}

export function createScenarioBackupAction(state: PrototypeState, input: ScenarioBackupInput): PrototypeState {
  const scenarios = state.careInterruptionScenarios.filter(item => item.id === input.scenarioId);
  const scenario = scenarios.length === 1 ? scenarios[0] : null;
  const source = scenario && resolvePrototypeBackupSource(state, scenario.caseId, input.careNeedActionId);
  const legacyNeed = source?.legacyAction;
  const need = source?.careNeed ?? (legacyNeed ? {
    id: legacyNeed.id, caseId: legacyNeed.caseId, title: legacyNeed.title,
    activityCategory: legacyNeed.activityCategory!, careTime: legacyNeed.careTime!, temporalPattern: legacyNeed.temporalPattern!,
    legacySourceActionId: legacyNeed.id
  } : null);
  const actor = scenario && resolveCurrentDemoActor(state, scenario.caseId);
  const member = scenario && state.members.find((item) => item.caseId === scenario.caseId && sameParticipant(item.participant, input.assignee));
  const creationAllowed = scenario && actor ? demoActionCreationAvailability(state, scenario.caseId, actor).allowed : false;
  if (!scenario || !need || need.caseId !== scenario.caseId || !actor || !member || !prototypeBackupInvitationAllowed(state, { caseId: scenario.caseId, sourceId: input.careNeedActionId, actor, assignee: input.assignee }) || !creationAllowed) return state;
  const id = `scenario-backup-${state.actions.length + 1}`;
  const requestedAt = canonicalDemoActivityTimestamp(nextDemoActivitySequence(state, scenario.caseId));
  const assigned = assignPrototypeAction(state, {
      id,
      caseId: scenario.caseId,
      title: `替代安排：${need.title}`,
      detail: '由照顧中斷情境建立的虛構替代安排',
      creator: actor,
      responsibilityKind: input.responsibilityKind,
      activityCategory: need.activityCategory,
      careTime: need.careTime,
      temporalPattern: need.temporalPattern,
      requestedAt,
      responseRequestedBy: input.responseRequestedBy,
      backupForCareNeedId: need.id,
      backupForActionId: need.legacySourceActionId ?? need.id,
      dueAt: need.temporalPattern?.date
        ? `${need.temporalPattern.date}T${need.careTime.exactTime ?? '23:59'}:00+08:00`
        : input.responseRequestedBy,
      status: 'PENDING_ACCEPTANCE',
      linkedQuestionId: ''
  }, input.assignee);
  return assigned === state ? state : { ...assigned, successMessage: '已建立等待對方接受的虛構替代安排' };
}

/** Local form context and result only; no Backend or canonical DTO change. */
export interface ScenarioBackupContext {
  accountId: string; caseId: string; actor: CaseParticipantRef; scenarioId: string; sourceId: string;
}
export type ScenarioBackupResult = { ok: true; actionId: string } | { ok: false; message: string };
export function submitScenarioBackup(state: PrototypeState, input: ScenarioBackupInput, context: ScenarioBackupContext) {
  const reject = (message: string): { state: PrototypeState; result: ScenarioBackupResult } => ({ state, result: { ok: false, message } });
  const scenarios = state.careInterruptionScenarios.filter(item => item.id === input.scenarioId);
  if (!context || context.accountId !== state.currentAccountId || context.scenarioId !== input.scenarioId
    || context.sourceId !== input.careNeedActionId || scenarios.length !== 1
    || context.caseId !== scenarios[0].caseId || state.activeCareInterruptionScenarioId !== input.scenarioId) {
    return reject('個案或使用身分已改變，請重新確認這項邀請');
  }
  const actor = resolveCurrentDemoActor(state, context.caseId);
  if (!actor || !sameParticipant(actor, context.actor)) return reject('個案或使用身分已改變，請重新確認這項邀請');
  const next = createScenarioBackupAction(state, input);
  if (next === state) return reject('目前無法送出邀請，請確認成員資格與照顧資料的閱讀權限');
  return { state: next, result: { ok: true, actionId: next.actions[next.actions.length - 1].id } as ScenarioBackupResult };
}

/** Application orchestration: Core returns the acceptance transition before analysis adds display evidence. */
export function transitionCompetitionAction(state: PrototypeState, actionId: string, nextStatus: ActionStatus, completionNote?: string): PrototypeState {
  const transitioned = transitionAction(state, actionId, nextStatus, completionNote);
  if (transitioned === state) return state;
  const action = transitioned.actions.find((item) => item.id === actionId);
  if (!action || nextStatus !== 'ACCEPTED' || !action.backupForCareNeedId) return transitioned;
  const scenario = [...transitioned.careInterruptionScenarios].reverse().find((item) => item.caseId === action.caseId);
  if (!scenario) return transitioned;
  if (!hasScenarioReadEvidence(transitioned, scenario.caseId)) return transitioned;
  const reanalyzed = appendAnalysisEvents(transitioned, scenario.id, analyzeAuthorizedScenario(transitioned, scenario), action.id,
    analyzeAuthorizedScenario(state, scenario));
  return { ...reanalyzed, successMessage: BACKUP_ACCEPTANCE_REANALYSIS_MESSAGE };
}
