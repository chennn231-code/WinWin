import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PrototypeCoverageScenarioPage } from '../src/v2/pages/PrototypeCoverageScenarioPage';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { createScenarioBackupAction, saveCareInterruptionScenario, transitionCompetitionAction as transitionAction } from '../src/v2/scenario/applicationState';
import { analyzeScenarioCoverage } from '../src/v2/scenario/coverageEngine';
import type { CareInterruptionScenario } from '../src/v2/scenario/model';
import { COVERAGE_REASON_EXPLANATIONS, LONG_TERM_BOUNDARY, SCENARIO_DURATION_LABELS } from '../src/v2/scenario/presentation';
import type { PrototypeAction, PrototypeResponsibilityCycle, PrototypeState } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const dayCare = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
const scenario: CareInterruptionScenario = {
  id: 'scenario-test', caseId: 'demo-case', unavailableMemberId: 'member-family',
  startAt: '2026-09-20T08:00', duration: 'HOURS_72', createdAt: '2026-09-18T14:30:00+08:00'
};

function need(overrides: Partial<PrototypeAction> = {}): PrototypeAction {
  return {
    id: 'need-1', caseId: 'demo-case', title: '如廁協助', detail: '虛構照顧需求', creator: family,
    responsibilityKind: 'CARE_EXECUTION', activityCategory: 'DAILY_CARE', careTime: { daypart: 'MORNING' },
    requestedAt: '2026-09-18T14:30:00+08:00', responseRequestedBy: '2026-09-18T17:00:00+08:00',
    dueAt: '2026-09-20T09:00:00+08:00', status: 'PENDING_ACCEPTANCE', linkedQuestionId: '', ...overrides
  };
}

function cycle(actionId: string, assignee = dayCare, status: PrototypeResponsibilityCycle['status'] = 'ACCEPTED'): PrototypeResponsibilityCycle {
  return { id: `cycle-${actionId}`, actionId, caseId: 'demo-case', assignee, assignedBy: family, status, endedAt: null };
}

function fixture(actions: PrototypeAction[], cycles: PrototypeResponsibilityCycle[]): PrototypeState {
  return { ...createInitialPrototypeState(), actions, responsibilityCycles: cycles };
}

describe('deterministic care interruption coverage', () => {
  it('marks an accepted available CARE_EXECUTION backup covered', () => {
    const state = fixture([need()], [cycle('need-1')]);
    expect(analyzeScenarioCoverage(state, scenario).results[0]).toMatchObject({ status: 'COVERED', reasonCode: 'CONFIRMED_BACKUP', relevantMember: dayCare });
  });

  it('marks a pending CARE_EXECUTION backup unconfirmed', () => {
    const state = fixture([need()], [cycle('need-1', dayCare, 'ASSIGNED')]);
    expect(analyzeScenarioCoverage(state, scenario).results[0]).toMatchObject({ status: 'UNCONFIRMED', reasonCode: 'WAITING_FOR_ACCEPTANCE' });
  });

  it('marks a need with no assignment uncovered', () => {
    expect(analyzeScenarioCoverage(fixture([need()], []), scenario).results[0]).toMatchObject({ status: 'UNCOVERED', reasonCode: 'NO_BACKUP_ASSIGNMENT' });
  });

  it('keeps coverage information gaps unknown rather than uncovered', () => {
    const state = fixture([need({ coverageInformationComplete: false })], []);
    const result = analyzeScenarioCoverage(state, scenario).results[0];
    expect(result).toMatchObject({ status: 'UNKNOWN', reasonCode: 'INSUFFICIENT_INFORMATION' });
  });

  it('excludes the unavailable member even when their assignment was accepted', () => {
    const result = analyzeScenarioCoverage(fixture([need()], [cycle('need-1', family)]), scenario).results[0];
    expect(result).toMatchObject({ status: 'UNCOVERED', reasonCode: 'UNAVAILABLE_MEMBER_ASSIGNED' });
  });

  it('does not let accepted coordination satisfy an execution need', () => {
    const coordination = need({ id: 'coordination-backup', responsibilityKind: 'COORDINATION', backupForActionId: 'need-1' });
    const result = analyzeScenarioCoverage(fixture([need(), coordination], [cycle('coordination-backup')]), scenario).results[0];
    expect(result).toMatchObject({ status: 'UNCOVERED', reasonCode: 'RESPONSIBILITY_MISMATCH', responsibilityKind: 'COORDINATION' });
  });

  it('re-analysis changes a pending backup from unconfirmed to covered after explicit acceptance', () => {
    const backup = need({ id: 'backup-1', backupForActionId: 'need-1' });
    const pending = fixture([need(), backup], [cycle('backup-1', dayCare, 'ASSIGNED')]);
    expect(analyzeScenarioCoverage(pending, scenario).results[0].status).toBe('UNCONFIRMED');
    const acting = selectDemoActor(pending, 'demo-case', dayCare, 'DAY_CARE');
    const accepted = transitionAction(acting, 'backup-1', 'ACCEPTED');
    expect(analyzeScenarioCoverage(accepted, scenario).results[0].status).toBe('COVERED');
  });

  it('re-analysis changes uncovered to unconfirmed after creating a pending backup', () => {
    let state = fixture([need()], []);
    state = { ...state, careInterruptionScenarios: [scenario], activeCareInterruptionScenarioId: scenario.id };
    expect(analyzeScenarioCoverage(state, scenario).results[0].status).toBe('UNCOVERED');
    const next = createScenarioBackupAction(state, {
      scenarioId: scenario.id, careNeedActionId: 'need-1', assignee: dayCare,
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    expect(next.actions.at(-1)).toMatchObject({ backupForActionId: 'need-1', status: 'PENDING_ACCEPTANCE' });
    expect(analyzeScenarioCoverage(next, scenario).results[0].status).toBe('UNCONFIRMED');
  });

  it('scenario creation is hypothetical and does not mutate arrangements', () => {
    const state = createInitialPrototypeState();
    const actions = structuredClone(state.actions);
    const cycles = structuredClone(state.responsibilityCycles);
    const next = saveCareInterruptionScenario(state, {
      caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: scenario.startAt, duration: 'HOURS_24'
    });
    expect(next.actions).toEqual(actions);
    expect(next.responsibilityCycles).toEqual(cycles);
    expect(next.careInterruptionScenarios).toHaveLength(1);
  });

  it('unavailable-member exclusion exists only in analysis and preserves accepted assignment', () => {
    const state = fixture([need({ status: 'ACCEPTED' })], [cycle('need-1', family)]);
    analyzeScenarioCoverage(state, scenario);
    expect(state.actions[0].status).toBe('ACCEPTED');
    expect(state.responsibilityCycles[0].status).toBe('ACCEPTED');
  });

  it('represents all duration values and gives long term a planning boundary', () => {
    expect(SCENARIO_DURATION_LABELS).toEqual({ HOURS_24: '24 小時', HOURS_72: '72 小時', DAYS_7: '7 天', LONG_TERM: '長期無法照顧' });
    expect(LONG_TERM_BOUNDARY).toContain('目前先協助整理');
    expect(LONG_TERM_BOUNDARY).toContain('整體照顧安排');
  });

  it('returns deterministic reasons and no risk or resilience score', () => {
    const first = analyzeScenarioCoverage(fixture([need()], []), scenario);
    const second = analyzeScenarioCoverage(fixture([need()], []), scenario);
    expect(first).toEqual(second);
    expect(first.results[0].explanation).toBe(COVERAGE_REASON_EXPLANATIONS.NO_BACKUP_ASSIGNMENT);
    expect('riskScore' in first).toBe(false);
    expect('resilienceScore' in first).toBe(false);
  });

  it('keeps requested, response and due times distinct with care-time metadata intact', () => {
    const action = need();
    expect(new Set([action.requestedAt, action.responseRequestedBy, action.dueAt]).size).toBe(3);
    expect(action.careTime).toEqual({ daypart: 'MORNING' });
  });

  it('keeps family-facing activity category independent from coverage', () => {
    const covered = analyzeScenarioCoverage(fixture([need({ activityCategory: 'MEALS' })], [cycle('need-1')]), scenario).results[0];
    const uncovered = analyzeScenarioCoverage(fixture([need({ activityCategory: 'MEALS' })], []), scenario).results[0];
    expect(covered.activityCategory).toBe('MEALS');
    expect(uncovered.activityCategory).toBe('MEALS');
    expect(covered.status).not.toBe(uncovered.status);
  });

  it('renders the fictional scenario entry, durations and Prototype boundaries', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case/coverage-scenario'] },
      createElement(PrototypeProvider, null, createElement(PrototypeCoverageScenarioPage))));
    expect(html).toContain('如果明天我不能照顧呢？');
    expect(html).toContain('步驟 1');
    expect(html).toContain('選擇暫時無法照顧的人');
    expect(html).toContain('不是風險分數、臨床判定或服務保證');
  });

  it('does not count a different available member as unavailable', () => {
    const state = fixture([need()], [cycle('need-1', nurse)]);
    expect(analyzeScenarioCoverage(state, scenario).results[0].status).toBe('COVERED');
  });
});
