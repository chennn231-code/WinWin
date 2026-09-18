import { deriveCurrentPrototypeResponsibilityCycle, sameParticipant } from '../state/prototypeState';
import type { PrototypeAction, PrototypeState } from '../types/prototype';
import type { CareInterruptionScenario, CoverageAnalysis, CoverageReasonCode, CoverageResult, CoverageStatus } from './model';
import { COVERAGE_REASON_EXPLANATIONS } from './presentation';
import { careNeedSourceActions } from './careNeedModel';

const priority: Record<CoverageStatus, number> = { UNCOVERED: 0, UNCONFIRMED: 1, UNKNOWN: 2, COVERED: 3 };

function result(action: PrototypeAction, status: CoverageStatus, reasonCode: CoverageReasonCode, details: Partial<CoverageResult> = {}): CoverageResult {
  return {
    careNeedActionId: action.id,
    title: action.title,
    activityCategory: action.activityCategory,
    careTime: action.careTime,
    status,
    reasonCode,
    explanation: COVERAGE_REASON_EXPLANATIONS[reasonCode],
    ...details
  };
}

export function analyzeCoverageForCareNeeds(state: PrototypeState, scenario: CareInterruptionScenario, careNeedIds: string[]): CoverageAnalysis {
  const unavailableMember = state.members.find((member) => member.id === scenario.unavailableMemberId && member.caseId === scenario.caseId);
  const requested = new Set(careNeedIds);
  const needs = careNeedSourceActions(state, scenario.caseId).filter((action) => requested.has(action.id));
  const results = needs.map((need): CoverageResult => {
    const explicitNeed = state.careNeeds.find((item) => item.id === need.id);
    if (!unavailableMember || need.coverageInformationComplete === false) {
      return result(need, 'UNKNOWN', 'INSUFFICIENT_INFORMATION');
    }
    const backupActions = state.actions.filter((action) => action.caseId === scenario.caseId
      && (action.backupForCareNeedId === need.id || action.backupForActionId === need.id));
    const projected = (explicitNeed ? backupActions : [need, ...backupActions]).flatMap((action) => {
      const cycle = deriveCurrentPrototypeResponsibilityCycle(state, action.id);
      if (!cycle) return [];
      const member = state.members.find((item) => sameParticipant(item.participant, cycle.assignee));
      return [{ action, cycle, member }];
    });
    if (explicitNeed?.currentResponsibleMemberId) {
      const member = state.members.find((item) => item.id === explicitNeed.currentResponsibleMemberId && item.caseId === scenario.caseId);
      if (!member) return result(need, 'UNKNOWN', 'INSUFFICIENT_INFORMATION');
      projected.unshift({
        action: need,
        member,
        cycle: {
          id: `normal-arrangement-${need.id}`, actionId: need.id, caseId: scenario.caseId,
          assignee: member.participant, assignedBy: member.participant, status: 'ACCEPTED' as const, endedAt: null
        }
      });
    }
    if (projected.some(({ member }) => !member)) return result(need, 'UNKNOWN', 'INSUFFICIENT_INFORMATION');
    const available = projected.filter(({ cycle }) => !sameParticipant(cycle.assignee, unavailableMember.participant));
    const suitable = available.filter(({ action }) => action.responsibilityKind === need.responsibilityKind);
    const confirmed = suitable.find(({ cycle }) => cycle.status === 'ACCEPTED' || cycle.status === 'IN_PROGRESS');
    if (confirmed) return result(need, 'COVERED', 'CONFIRMED_BACKUP', {
      relevantMember: confirmed.cycle.assignee, relevantMemberName: confirmed.member?.name,
      responsibilityKind: confirmed.action.responsibilityKind, relevantActionId: confirmed.action.id
    });
    const waiting = suitable.find(({ cycle }) => cycle.status === 'ASSIGNED');
    if (waiting) return result(need, 'UNCONFIRMED', 'WAITING_FOR_ACCEPTANCE', {
      relevantMember: waiting.cycle.assignee, relevantMemberName: waiting.member?.name,
      responsibilityKind: waiting.action.responsibilityKind, relevantActionId: waiting.action.id
    });
    const mismatch = need.responsibilityKind === 'CARE_EXECUTION' && available.find(({ action, cycle }) => action.responsibilityKind === 'COORDINATION'
      && (cycle.status === 'ASSIGNED' || cycle.status === 'ACCEPTED' || cycle.status === 'IN_PROGRESS'));
    if (mismatch) return result(need, 'UNCOVERED', 'RESPONSIBILITY_MISMATCH', {
      relevantMember: mismatch.cycle.assignee, relevantMemberName: mismatch.member?.name,
      responsibilityKind: mismatch.action.responsibilityKind, relevantActionId: mismatch.action.id
    });
    const unavailable = projected.find(({ cycle }) => sameParticipant(cycle.assignee, unavailableMember.participant));
    if (unavailable) return result(need, 'UNCOVERED', 'UNAVAILABLE_MEMBER_ASSIGNED', {
      relevantMember: unavailable.cycle.assignee, relevantMemberName: unavailable.member?.name,
      responsibilityKind: unavailable.action.responsibilityKind, relevantActionId: unavailable.action.id
    });
    return result(need, 'UNCOVERED', 'NO_BACKUP_ASSIGNMENT');
  }).sort((left, right) => priority[left.status] - priority[right.status]);
  const counts: CoverageAnalysis['counts'] = { COVERED: 0, UNCONFIRMED: 0, UNCOVERED: 0, UNKNOWN: 0 };
  for (const item of results) counts[item.status] += 1;
  return { scenarioId: scenario.id, results, counts };
}

export function analyzeScenarioCoverage(state: PrototypeState, scenario: CareInterruptionScenario): CoverageAnalysis {
  const careNeedIds = careNeedSourceActions(state, scenario.caseId).map((need) => need.id);
  return analyzeCoverageForCareNeeds(state, scenario, careNeedIds);
}
