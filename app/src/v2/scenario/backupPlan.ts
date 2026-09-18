import type { PrototypeState } from '../types/prototype';
import type { CareInterruptionScenario } from './model';
import { analyzeScenarioTimeline } from './occurrenceEngine';

export interface PrototypeCareBackupPlan {
  scenarioId: string;
  analysedAt: string;
  unavailableMemberName: string;
  scenario: CareInterruptionScenario;
  affected: ReturnType<typeof analyzeScenarioTimeline>['affected'];
  confirmed: ReturnType<typeof analyzeScenarioTimeline>['affected'];
  waitingConfirmation: ReturnType<typeof analyzeScenarioTimeline>['affected'];
  uncovered: ReturnType<typeof analyzeScenarioTimeline>['affected'];
  informationNeeded: ReturnType<typeof analyzeScenarioTimeline>['affected'];
  temporalUncertainties: ReturnType<typeof analyzeScenarioTimeline>['temporalUncertain'];
  outOfWindow: ReturnType<typeof analyzeScenarioTimeline>['outOfWindow'];
  statusSummary: string;
}

export function deriveCareBackupPlan(
  state: PrototypeState,
  scenario: CareInterruptionScenario,
  analysedAt = scenario.createdAt
): PrototypeCareBackupPlan {
  const analysis = analyzeScenarioTimeline(state, scenario);
  const confirmed = analysis.affected.filter((item) => item.coverage.status === 'COVERED');
  const waitingConfirmation = analysis.affected.filter((item) => item.coverage.status === 'UNCONFIRMED');
  const uncovered = analysis.affected.filter((item) => item.coverage.status === 'UNCOVERED');
  const informationNeeded = analysis.affected.filter((item) => item.coverage.status === 'UNKNOWN');
  const incomplete = waitingConfirmation.length + uncovered.length + informationNeeded.length + analysis.temporalUncertain.length;
  return {
    scenarioId: scenario.id,
    analysedAt,
    unavailableMemberName: state.members.find((member) => member.id === scenario.unavailableMemberId)?.name ?? '目前選擇的照顧成員',
    scenario,
    affected: analysis.affected,
    confirmed,
    waitingConfirmation,
    uncovered,
    informationNeeded,
    temporalUncertainties: analysis.temporalUncertain,
    outOfWindow: analysis.outOfWindow,
    statusSummary: incomplete > 0 ? '仍有未完成的備援安排' : '目前列出的照顧需求皆已有確認安排'
  };
}
