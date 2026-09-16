import { describe, expect, it } from 'vitest';
import { analyzeScenarioTimeline, generateTemporalResults } from '../src/v2/scenario/occurrenceEngine';
import { deriveInterruptionWindow, isInsideInterruptionWindow, prototypeTimestamp } from '../src/v2/scenario/temporalModel';
import type { CareInterruptionScenario } from '../src/v2/scenario/model';
import type { PrototypeAction, PrototypeState } from '../src/v2/types/prototype';
import { createInitialPrototypeState } from '../src/v2/state/prototypeState';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };

function scenario(duration: CareInterruptionScenario['duration']): CareInterruptionScenario {
  return { id: `scenario-${duration}`, caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration, createdAt: '2026-09-18T12:00:00+08:00' };
}

function action(id: string, overrides: Partial<PrototypeAction> = {}): PrototypeAction {
  return {
    id, caseId: 'demo-case', title: id, detail: '虛構照顧需求', creator: family,
    responsibilityKind: 'CARE_EXECUTION', activityCategory: 'DAILY_CARE',
    careTime: { daypart: 'MORNING', exactTime: '08:30', flexibility: 'FIXED' },
    temporalPattern: { recurrence: 'DAILY' }, dueAt: '2026-09-20T08:30:00+08:00',
    status: 'PENDING_ACCEPTANCE', linkedQuestionId: '', ...overrides
  };
}

function fixture(actions: PrototypeAction[]): PrototypeState {
  return { ...createInitialPrototypeState(), actions, responsibilityCycles: [] };
}

describe('care timeline and interruption window', () => {
  it('uses inclusive start and exclusive end boundaries', () => {
    const window = deriveInterruptionWindow(scenario('HOURS_24'))!;
    expect(window.boundary).toBe('[start, end)');
    expect(isInsideInterruptionWindow(window.startMs - 1, window)).toBe(false);
    expect(isInsideInterruptionWindow(window.startMs, window)).toBe(true);
    expect(isInsideInterruptionWindow(window.endMs - 1, window)).toBe(true);
    expect(isInsideInterruptionWindow(window.endMs, window)).toBe(false);
  });

  it('classifies one-time exact occurrences inside and outside the window', () => {
    const inside = action('inside', { temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-20' }, careTime: { daypart: 'MORNING', exactTime: '08:00' } });
    const outside = action('outside', { temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-21' }, careTime: { daypart: 'MORNING', exactTime: '08:00' } });
    expect(generateTemporalResults([inside, outside], scenario('HOURS_24')).map((item) => item.inclusion)).toEqual(['IN_WINDOW', 'OUT_OF_WINDOW']);
  });

  it('keeps insufficient one-time timing temporally uncertain', () => {
    const item = generateTemporalResults([action('undated', { temporalPattern: { recurrence: 'ONE_TIME' } })], scenario('HOURS_24'))[0];
    expect(item).toMatchObject({ precision: 'TEMPORALLY_UNSPECIFIED', inclusion: 'TEMPORAL_UNCERTAIN' });
    expect(item.explanation).toContain('尚無法確認');
  });

  it('generates finite daily exact occurrences for 24h, 72h and 7d', () => {
    const daily = action('breakfast');
    const count = (duration: CareInterruptionScenario['duration']) => generateTemporalResults([daily], scenario(duration)).filter((item) => item.inclusion === 'IN_WINDOW').length;
    expect(count('HOURS_24')).toBe(1);
    expect(count('HOURS_72')).toBe(3);
    expect(count('DAYS_7')).toBe(7);
    expect(generateTemporalResults([daily], scenario('DAYS_7')).length).toBeLessThanOrEqual(8);
  });

  it('makes duration operationally change affected sets', () => {
    const daily = action('breakfast');
    const appointment = action('appointment', { temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-22' }, careTime: { daypart: 'MORNING', exactTime: '10:00' } });
    const ids = (duration: CareInterruptionScenario['duration']) => generateTemporalResults([daily, appointment], scenario(duration)).filter((item) => item.inclusion === 'IN_WINDOW').map((item) => item.sourceActionId);
    expect(ids('HOURS_24')).not.toContain('appointment');
    expect(ids('HOURS_72')).toContain('appointment');
    expect(ids('HOURS_24').length).toBeLessThan(ids('HOURS_72').length);
    expect(ids('HOURS_72').length).toBeLessThan(ids('DAYS_7').length);
  });

  it('does temporal filtering before coverage summary', () => {
    const inside = action('inside', { temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-20' }, careTime: { daypart: 'MORNING', exactTime: '09:00' } });
    const outside = action('outside', { temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-22' }, careTime: { daypart: 'MORNING', exactTime: '09:00' } });
    const analysis = analyzeScenarioTimeline(fixture([inside, outside]), scenario('HOURS_24'));
    expect(analysis.affected.map((item) => item.occurrence.sourceActionId)).toEqual(['inside']);
    expect(analysis.outOfWindow.map((item) => item.sourceActionId)).toEqual(['outside']);
    expect(analysis.coverage.results.map((item) => item.careNeedActionId)).toEqual(['inside']);
    expect(analysis.coverage.counts.UNCOVERED).toBe(1);
  });

  it('separates temporal uncertainty from Coverage UNKNOWN', () => {
    const uncertain = action('companionship', { temporalPattern: { recurrence: 'DAILY' }, careTime: { daypart: 'EVENING', flexibility: 'FLEXIBLE' } });
    const analysis = analyzeScenarioTimeline(fixture([uncertain]), scenario('HOURS_24'));
    expect(analysis.temporalUncertain).toHaveLength(1);
    expect(analysis.affected).toHaveLength(0);
    expect(analysis.coverage.counts.UNKNOWN).toBe(0);
    expect(analysis.coverage.counts.UNCOVERED).toBe(0);
  });

  it('reuses one source assignment across repeated derived occurrences without creating actions', () => {
    const daily = action('breakfast');
    const state = fixture([daily]);
    const before = structuredClone(state.actions);
    const analysis = analyzeScenarioTimeline(state, scenario('HOURS_72'));
    expect(analysis.affected).toHaveLength(3);
    expect(new Set(analysis.affected.map((item) => item.coverage.careNeedActionId))).toEqual(new Set(['breakfast']));
    expect(state.actions).toEqual(before);
  });

  it('does not mutate scenario, care needs or assignments', () => {
    const state = fixture([action('breakfast')]);
    const inputScenario = scenario('HOURS_72');
    const snapshot = structuredClone({ state, inputScenario });
    analyzeScenarioTimeline(state, inputScenario);
    expect(state).toEqual(snapshot.state);
    expect(inputScenario).toEqual(snapshot.inputScenario);
  });

  it('does not generate an unbounded timeline for LONG_TERM', () => {
    const analysis = analyzeScenarioTimeline(fixture([action('breakfast')]), scenario('LONG_TERM'));
    expect(deriveInterruptionWindow(scenario('LONG_TERM'))).toBeNull();
    expect(analysis.mode).toBe('LONG_TERM_LIMITED');
    expect(analysis.affected).toEqual([]);
  });

  it('keeps daily dayparts and cross-midnight windows uncertain without fabricated timestamps', () => {
    const daypart = action('daypart', { careTime: { daypart: 'MORNING' }, temporalPattern: { recurrence: 'DAILY' } });
    const crossMidnight = action('night-window', { careTime: { daypart: 'NIGHT', timeWindow: { start: '22:00', end: '02:00' } }, temporalPattern: { recurrence: 'DAILY' } });
    const results = generateTemporalResults([daypart, crossMidnight], scenario('HOURS_24'));
    expect(results.every((item) => item.inclusion === 'TEMPORAL_UNCERTAIN')).toBe(true);
    expect(results.every((item) => item.occurrence === undefined)).toBe(true);
  });

  it('uses deterministic +08:00 parsing for Prototype local timestamps', () => {
    expect(prototypeTimestamp('2026-09-20T08:00')).toBe(prototypeTimestamp('2026-09-20T08:00:00+08:00'));
  });

  it('provides the fictional 72-hour demo with all four Coverage statuses', () => {
    const state = createInitialPrototypeState();
    const analysis = analyzeScenarioTimeline(state, scenario('HOURS_72'));
    expect(analysis.coverage.counts.COVERED).toBeGreaterThan(0);
    expect(analysis.coverage.counts.UNCONFIRMED).toBeGreaterThan(0);
    expect(analysis.coverage.counts.UNCOVERED).toBeGreaterThan(0);
    expect(analysis.coverage.counts.UNKNOWN).toBeGreaterThan(0);
    expect(analysis.temporalUncertain.length).toBeGreaterThan(0);
  });
});
