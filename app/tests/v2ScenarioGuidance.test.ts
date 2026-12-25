import { describe, expect, it } from 'vitest';
import { CARE_NEED_EDIT_LIMIT, SCENARIO_DATA_LIMIT, SCENARIO_STATUS_COPY, scenarioDisplayRows, validScenarioStart } from '../src/v2/data/scenarioGuidance';
import { createInitialPrototypeState } from '../src/v2/state/prototypeState';
import { saveCareInterruptionScenario } from '../src/v2/scenario/applicationState';
import { analyzeScenarioTimeline } from '../src/v2/scenario/occurrenceEngine';

describe('S3 display-only contract', () => {
  it('sorts occurrences by time without mutating the engine output or its counts', () => {
    const state = saveCareInterruptionScenario(createInitialPrototypeState(), { caseId: 'demo-case', unavailableMemberId: 'member-family', duration: 'HOURS_72', startAt: '2026-09-20T08:00' });
    const analysis = analyzeScenarioTimeline(state, state.careInterruptionScenarios[0]); const before = structuredClone(analysis);
    const rows = scenarioDisplayRows(analysis); const times = rows.map(row => Date.parse(row.occurrence!.startsAt));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(analysis).toEqual(before);
    expect(rows).toHaveLength(13);
    expect(analysis.coverage.counts).toEqual({ COVERED: 3, UNCONFIRMED: 3, UNCOVERED: 4, UNKNOWN: 3 });
    expect(analysis.temporalUncertain).toHaveLength(2);
  });
  it('preserves distinct status keys and honest limits', () => {
    expect(Object.keys(SCENARIO_STATUS_COPY)).toEqual(['COVERED', 'UNCONFIRMED', 'UNCOVERED', 'UNKNOWN']);
    expect(SCENARIO_STATUS_COPY.UNCONFIRMED).toBe('等待對方確認');
    expect(SCENARIO_DATA_LIMIT).toContain('未記錄的需求不代表沒有照顧缺口');
    expect(CARE_NEED_EDIT_LIMIT).toContain('不會修改照顧需求');
  });
  it.each(['', 'not-a-time', '2026-02-30T08:00', '2026-09-20T25:00'])('rejects invalid explicit time %s', value => expect(validScenarioStart(value)).toBe(false));
  it('accepts valid calendar fields without fabricating time', () => {
    expect(validScenarioStart('2026-09-20T08:00')).toBe(true);
    expect(validScenarioStart('2024-02-29T08:00')).toBe(true);
  });
});
