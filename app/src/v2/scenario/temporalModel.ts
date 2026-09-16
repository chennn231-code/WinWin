import type { PrototypeCareActivityCategory, PrototypeRecurrence, PrototypeResponsibilityKind } from '../types/prototype';
import type { CareInterruptionScenario, CoverageAnalysis, CoverageResult } from './model';

export type TemporalPrecision = 'DATED_EXACT' | 'DAILY_EXACT' | 'DAILY_DAYPART' | 'TEMPORALLY_UNSPECIFIED';
export type TemporalInclusion = 'IN_WINDOW' | 'OUT_OF_WINDOW' | 'TEMPORAL_UNCERTAIN';

export interface InterruptionWindow {
  startMs: number;
  endMs: number;
  windowStart: string;
  windowEnd: string;
  boundary: '[start, end)';
}

export interface CareOccurrence {
  id: string;
  sourceActionId: string;
  caseId: string;
  startsAt: string;
  activityCategory?: PrototypeCareActivityCategory;
  responsibilityRequirement: PrototypeResponsibilityKind;
  sourceRecurrence: PrototypeRecurrence;
  generatedFrom: Extract<TemporalPrecision, 'DATED_EXACT' | 'DAILY_EXACT'>;
}

export interface TemporalNeedResult {
  sourceActionId: string;
  title: string;
  precision: TemporalPrecision;
  inclusion: TemporalInclusion;
  occurrence?: CareOccurrence;
  explanation: string;
}

export interface OccurrenceCoverageResult {
  occurrence: CareOccurrence;
  coverage: CoverageResult;
}

export interface ScenarioTimelineAnalysis {
  scenarioId: string;
  mode: 'FINITE_WINDOW' | 'LONG_TERM_LIMITED';
  window: InterruptionWindow | null;
  affected: OccurrenceCoverageResult[];
  temporalUncertain: TemporalNeedResult[];
  outOfWindow: TemporalNeedResult[];
  coverage: CoverageAnalysis;
}

const durationHours = { HOURS_24: 24, HOURS_72: 72, DAYS_7: 168 } as const;

export function prototypeTimestamp(value: string) {
  const zoned = /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}:00+08:00`;
  return new Date(zoned).getTime();
}

export function deriveInterruptionWindow(scenario: CareInterruptionScenario): InterruptionWindow | null {
  if (scenario.duration === 'LONG_TERM') return null;
  const startMs = prototypeTimestamp(scenario.startAt);
  const endMs = startMs + durationHours[scenario.duration] * 60 * 60 * 1000;
  return {
    startMs,
    endMs,
    windowStart: new Date(startMs).toISOString(),
    windowEnd: new Date(endMs).toISOString(),
    boundary: '[start, end)'
  };
}

export function isInsideInterruptionWindow(timestamp: number, window: InterruptionWindow) {
  return timestamp >= window.startMs && timestamp < window.endMs;
}
