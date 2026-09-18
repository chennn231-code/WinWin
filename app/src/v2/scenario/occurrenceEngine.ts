import type { PrototypeAction, PrototypeState } from '../types/prototype';
import { analyzeCoverageForCareNeeds, analyzeScenarioCoverage } from './coverageEngine';
import type { CareInterruptionScenario } from './model';
import { TEMPORAL_UNCERTAINTY_EXPLANATION } from './presentation';
import {
  deriveInterruptionWindow,
  isInsideInterruptionWindow,
  prototypeTimestamp,
  type CareOccurrence,
  type ScenarioTimelineAnalysis,
  type TemporalNeedResult,
  type TemporalPrecision
} from './temporalModel';
import { careNeedSourceActions } from './careNeedModel';

const taipeiDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });

function dateInTaipei(timestamp: number) {
  return taipeiDate.format(new Date(timestamp));
}

function precision(action: PrototypeAction): TemporalPrecision {
  if (action.careTime?.timeWindow) return 'TEMPORALLY_UNSPECIFIED';
  if (action.temporalPattern?.recurrence === 'ONE_TIME' && action.temporalPattern.date && action.careTime?.exactTime) return 'DATED_EXACT';
  if (action.temporalPattern?.recurrence === 'DAILY' && action.careTime?.exactTime) return 'DAILY_EXACT';
  if (action.temporalPattern?.recurrence === 'DAILY' && action.careTime?.daypart) return 'DAILY_DAYPART';
  return 'TEMPORALLY_UNSPECIFIED';
}

function occurrence(action: PrototypeAction, startsAt: string, generatedFrom: CareOccurrence['generatedFrom']): CareOccurrence {
  return {
    id: `${action.id}@${startsAt}`,
    sourceActionId: action.id,
    caseId: action.caseId,
    startsAt,
    activityCategory: action.activityCategory,
    responsibilityRequirement: action.responsibilityKind,
    sourceRecurrence: action.temporalPattern!.recurrence,
    generatedFrom
  };
}

export function generateTemporalResults(actions: PrototypeAction[], scenario: CareInterruptionScenario): TemporalNeedResult[] {
  const window = deriveInterruptionWindow(scenario);
  if (!window) return [];
  return actions.filter((action) => !action.backupForActionId).flatMap((action): TemporalNeedResult[] => {
    const resolvedPrecision = precision(action);
    if (resolvedPrecision === 'TEMPORALLY_UNSPECIFIED' || resolvedPrecision === 'DAILY_DAYPART') {
      return [{ sourceActionId: action.id, title: action.title, precision: resolvedPrecision, inclusion: 'TEMPORAL_UNCERTAIN', explanation: TEMPORAL_UNCERTAINTY_EXPLANATION }];
    }
    if (resolvedPrecision === 'DATED_EXACT') {
      const startsAt = `${action.temporalPattern!.date}T${action.careTime!.exactTime}:00+08:00`;
      const included = isInsideInterruptionWindow(prototypeTimestamp(startsAt), window);
      return [{ sourceActionId: action.id, title: action.title, precision: resolvedPrecision, inclusion: included ? 'IN_WINDOW' : 'OUT_OF_WINDOW', occurrence: occurrence(action, startsAt, 'DATED_EXACT'), explanation: included ? '這項一次性照顧需求落在本次中斷期間。' : '這項一次性照顧需求不在本次中斷期間。' }];
    }
    const startDateMs = prototypeTimestamp(`${dateInTaipei(window.startMs)}T00:00`);
    const endDateMs = prototypeTimestamp(`${dateInTaipei(window.endMs)}T00:00`);
    const results: TemporalNeedResult[] = [];
    for (let dateMs = startDateMs; dateMs <= endDateMs; dateMs += 24 * 60 * 60 * 1000) {
      const startsAt = `${dateInTaipei(dateMs)}T${action.careTime!.exactTime}:00+08:00`;
      const included = isInsideInterruptionWindow(prototypeTimestamp(startsAt), window);
      results.push({ sourceActionId: action.id, title: action.title, precision: resolvedPrecision, inclusion: included ? 'IN_WINDOW' : 'OUT_OF_WINDOW', occurrence: occurrence(action, startsAt, 'DAILY_EXACT'), explanation: included ? '這項每日照顧需求落在本次中斷期間。' : '這次每日照顧需求不在本次中斷期間。' });
    }
    return results;
  });
}

export function analyzeScenarioTimeline(state: PrototypeState, scenario: CareInterruptionScenario): ScenarioTimelineAnalysis {
  const needs = careNeedSourceActions(state, scenario.caseId);
  if (scenario.duration === 'LONG_TERM') {
    return { scenarioId: scenario.id, mode: 'LONG_TERM_LIMITED', window: null, affected: [], temporalUncertain: [], outOfWindow: [], coverage: analyzeScenarioCoverage(state, scenario) };
  }
  const temporal = generateTemporalResults(needs, scenario);
  const inWindow = temporal.filter((item) => item.inclusion === 'IN_WINDOW' && item.occurrence) as Array<TemporalNeedResult & { occurrence: CareOccurrence }>;
  const careNeedIds = Array.from(new Set(inWindow.map((item) => item.sourceActionId)));
  const needCoverage = analyzeCoverageForCareNeeds(state, scenario, careNeedIds);
  const coverageByNeed = new Map(needCoverage.results.map((item) => [item.careNeedActionId, item]));
  const affected = inWindow.flatMap((item) => {
    const result = coverageByNeed.get(item.sourceActionId);
    return result ? [{ occurrence: item.occurrence, coverage: result }] : [];
  });
  const counts = { COVERED: 0, UNCONFIRMED: 0, UNCOVERED: 0, UNKNOWN: 0 };
  for (const item of affected) counts[item.coverage.status] += 1;
  const coverage = { scenarioId: scenario.id, results: affected.map((item) => item.coverage), counts };
  return {
    scenarioId: scenario.id,
    mode: 'FINITE_WINDOW',
    window: deriveInterruptionWindow(scenario),
    affected,
    temporalUncertain: temporal.filter((item) => item.inclusion === 'TEMPORAL_UNCERTAIN'),
    outOfWindow: temporal.filter((item) => item.inclusion === 'OUT_OF_WINDOW'),
    coverage
  };
}
