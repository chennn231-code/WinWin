import { describe, expect, it } from 'vitest';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { createScenarioBackupAction, saveCareInterruptionScenario, transitionCompetitionAction as transitionAction } from '../src/v2/scenario/applicationState';
import { addPrototypeCareNeed, careNeedSourceActions } from '../src/v2/scenario/careNeedModel';
import { deriveCareStructure } from '../src/v2/scenario/careStructure';
import { deriveCareBackupPlan } from '../src/v2/scenario/backupPlan';
import type { PrototypeCareNeed } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const dayCare = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };

function dailyNeed(id = 'new-care-need'): PrototypeCareNeed {
  return {
    id, caseId: 'demo-case', title: '晚間翻身協助', activityCategory: 'DAILY_CARE',
    careTime: { daypart: 'NIGHT', exactTime: '22:00', flexibility: 'FIXED' }, temporalPattern: { recurrence: 'DAILY' },
    currentResponsibilityKind: 'CARE_EXECUTION', currentResponsibleMemberId: 'member-family', coverageInformationComplete: true,
    sourceLabel: '家庭確認', sharingScope: 'SHARED_CARE'
  };
}

function scenarioState() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), {
    caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72'
  });
}

describe('Phase 3 CareNeed and care structure', () => {
  it('keeps CareNeed independent from Action and creates no request implicitly', () => {
    const before = createInitialPrototypeState();
    const after = addPrototypeCareNeed(before, dailyNeed());
    expect(after.careNeeds.at(-1)?.id).toBe('new-care-need');
    expect(after.actions).toEqual(before.actions);
    expect(after.responsibilityCycles).toEqual(before.responsibilityCycles);
  });

  it('represents explicit execution, coordination, daily, one-time and current responsible members', () => {
    const state = createInitialPrototypeState();
    expect(state.careNeeds.some((need) => need.currentResponsibilityKind === 'CARE_EXECUTION' && need.currentResponsibleMemberId)).toBe(true);
    expect(state.careNeeds.some((need) => need.currentResponsibilityKind === 'COORDINATION')).toBe(true);
    expect(state.careNeeds.some((need) => need.temporalPattern.recurrence === 'DAILY')).toBe(true);
    expect(state.careNeeds.some((need) => need.temporalPattern.recurrence === 'ONE_TIME')).toBe(true);
    expect(careNeedSourceActions(state, 'demo-case').map((item) => item.id)).toContain('timeline-daily-breakfast');
  });

  it('uses explicit primary caregiver data rather than Action counts', () => {
    const state = createInitialPrototypeState();
    state.actions = [];
    const structure = deriveCareStructure(state, 'demo-case');
    expect(structure.primaryCaregiver?.id).toBe('member-family');
    expect(structure.participants).toHaveLength(2);
    expect(structure.participants.find((item) => item.member.id === 'member-family')!.careNeeds.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(structure)).not.toMatch(/risk|resilience|score/i);
  });

  it('labels formal service involvement without representing availability', () => {
    const structure = deriveCareStructure(createInitialPrototypeState(), 'demo-case');
    const service = structure.participants.find((item) => item.member.id === 'member-day-care');
    expect(service?.formalServiceInvolvement).toContain('日間照顧');
    expect(service).not.toHaveProperty('available');
  });

  it('does not leak family-only CareNeeds to a professional actor', () => {
    const state = selectDemoActor(createInitialPrototypeState(), 'demo-case', dayCare, 'DAY_CARE');
    const structure = deriveCareStructure(state, 'demo-case');
    expect(structure.participants.flatMap((item) => item.careNeeds).map((item) => item.id)).not.toContain('action-meal-followup');
    expect(structure.participants.map((item) => item.member.id)).toEqual(['member-day-care']);
  });
});

describe('Phase 3 scenario-level Care Backup Plan', () => {
  it('is scenario-scoped, deterministic and groups current finite-window facts', () => {
    const state = scenarioState();
    const scenario = state.careInterruptionScenarios[0];
    const before = structuredClone(state);
    const first = deriveCareBackupPlan(state, scenario);
    const second = deriveCareBackupPlan(state, scenario);
    expect(first).toEqual(second);
    expect(first.scenarioId).toBe(scenario.id);
    expect(first.unavailableMemberName).toBe('林怡君');
    expect(first.affected.length).toBeGreaterThan(0);
    expect(first.outOfWindow.every((item) => !item.occurrence
      || !first.affected.some((affected) => affected.occurrence.id === item.occurrence!.id))).toBe(true);
    expect(first.temporalUncertainties.length).toBeGreaterThan(0);
    expect(first.confirmed.length).toBeGreaterThan(0);
    expect(first.waitingConfirmation.length).toBeGreaterThan(0);
    expect(first.uncovered.length).toBeGreaterThan(0);
    expect(first.informationNeeded.length).toBeGreaterThan(0);
    expect(first.analysedAt).toBeTruthy();
    expect(JSON.stringify(first)).not.toMatch(/riskScore|resilienceScore|completionPercentage/);
    expect(state).toEqual(before);
  });

  it('moves uncovered to waiting and then confirmed only after explicit acceptance and re-analysis', () => {
    const initial = scenarioState();
    const scenario = initial.careInterruptionScenarios[0];
    expect(deriveCareBackupPlan(initial, scenario).uncovered.some((item) => item.coverage.careNeedActionId === 'timeline-daily-breakfast')).toBe(true);
    const pending = createScenarioBackupAction(initial, {
      scenarioId: scenario.id, careNeedActionId: 'timeline-daily-breakfast', assignee: dayCare,
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    expect(pending.careNeeds).toEqual(initial.careNeeds);
    const pendingPlan = deriveCareBackupPlan(pending, scenario);
    expect(pendingPlan.waitingConfirmation.some((item) => item.coverage.careNeedActionId === 'timeline-daily-breakfast')).toBe(true);
    const backup = pending.actions.at(-1)!;
    const acting = selectDemoActor(pending, 'demo-case', dayCare, 'DAY_CARE');
    const accepted = transitionAction(acting, backup.id, 'ACCEPTED');
    const acceptedPlan = deriveCareBackupPlan(accepted, scenario);
    expect(acceptedPlan.confirmed.some((item) => item.coverage.careNeedActionId === 'timeline-daily-breakfast')).toBe(true);
    expect(accepted.careNeeds).toEqual(initial.careNeeds);
  });

  it('shares one accepted backup across repeated occurrences without duplicating the arrangement', () => {
    const initial = scenarioState();
    const scenario = initial.careInterruptionScenarios[0];
    const pending = createScenarioBackupAction(initial, {
      scenarioId: scenario.id, careNeedActionId: 'timeline-daily-breakfast', assignee: dayCare,
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    const backup = pending.actions.at(-1)!;
    const accepted = transitionAction(selectDemoActor(pending, 'demo-case', dayCare, 'DAY_CARE'), backup.id, 'ACCEPTED');
    const matching = deriveCareBackupPlan(accepted, scenario).confirmed.filter((item) => item.coverage.careNeedActionId === 'timeline-daily-breakfast');
    expect(matching.length).toBe(3);
    expect(new Set(matching.map((item) => item.coverage.relevantActionId))).toEqual(new Set([backup.id]));
  });

  it('keeps a completion note optional and never deletes the CareNeed', () => {
    let state = scenarioState();
    const scenario = state.careInterruptionScenarios[0];
    state = createScenarioBackupAction(state, { scenarioId: scenario.id, careNeedActionId: 'timeline-daily-breakfast', assignee: dayCare, responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00' });
    const backup = state.actions.at(-1)!;
    state = selectDemoActor(state, 'demo-case', dayCare, 'DAY_CARE');
    state = transitionAction(state, backup.id, 'ACCEPTED');
    state = transitionAction(state, backup.id, 'IN_PROGRESS');
    state = transitionAction(state, backup.id, 'COMPLETED', '已和家人確認可協助。');
    expect(state.actions.find((item) => item.id === backup.id)?.completionNote).toBe('已和家人確認可協助。');
    expect(state.careNeeds.some((need) => need.id === 'timeline-daily-breakfast')).toBe(true);
  });
});
