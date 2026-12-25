import { describe, expect, it } from 'vitest';
import { deriveCareBackupPlan } from '../src/v2/scenario/backupPlan';
import { analyzeScenarioTimeline } from '../src/v2/scenario/occurrenceEngine';
import { caseActivityForCurrentActor } from '../src/v2/state/caseCollaborationSelectors';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { createScenarioBackupAction, recordCareContinuityAnalysis, saveCareInterruptionScenario, transitionCompetitionAction as transitionAction } from '../src/v2/scenario/applicationState';

function createScenario() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), {
    caseId: 'demo-case', unavailableMemberId: 'member-family',
    startAt: '2026-09-20T08:00', duration: 'HOURS_72'
  });
}

describe('Prototype Care Continuity event traceability', () => {
  it('appends one traceable scenario event for a meaningful creation', () => {
    const state = createScenario();
    expect(state.careContinuityEvents).toHaveLength(1);
    expect(state.careContinuityEvents[0]).toMatchObject({
      type: 'SCENARIO_CREATED', caseId: 'demo-case', scenarioId: 'care-interruption-1',
      unavailableMemberId: 'member-family', duration: 'HOURS_72'
    });
    expect(caseActivityForCurrentActor(state, 'demo-case')).toHaveLength(
      caseActivityForCurrentActor(state, 'demo-case').length
    );
    expect(state.careContinuityEvents).toHaveLength(1);
  });

  it('records actual initial coverage counts and a minimal derived-plan summary', () => {
    const created = createScenario();
    const scenario = created.careInterruptionScenarios[0];
    const actual = analyzeScenarioTimeline(created, scenario);
    const analyzed = recordCareContinuityAnalysis(created, scenario.id);
    expect(analyzed.careContinuityEvents.map((event) => event.type)).toEqual([
      'SCENARIO_CREATED', 'COVERAGE_ANALYZED', 'BACKUP_PLAN_DERIVED'
    ]);
    expect(analyzed.careContinuityEvents[1]).toMatchObject({
      occurrenceCount: actual.coverage.results.length,
      counts: actual.coverage.counts
    });
    expect(analyzed.careContinuityEvents[2].gapCount).toBe(
      actual.coverage.counts.UNCONFIRMED + actual.coverage.counts.UNCOVERED + actual.coverage.counts.UNKNOWN
    );
  });

  it('does not append false re-analysis for a read-only projection or unchanged repeat', () => {
    const analyzed = recordCareContinuityAnalysis(createScenario(), 'care-interruption-1');
    const count = analyzed.careContinuityEvents.length;
    caseActivityForCurrentActor(analyzed, 'demo-case');
    const repeated = recordCareContinuityAnalysis(analyzed, 'care-interruption-1');
    expect(analyzed.careContinuityEvents).toHaveLength(count);
    expect(repeated).toBe(analyzed);
    expect(repeated.careContinuityEvents).toHaveLength(count);
  });

  it('keeps the initial snapshot immutable and records accepted backup re-analysis', () => {
    const created = createScenario();
    const scenario = created.careInterruptionScenarios[0];
    const analyzed = recordCareContinuityAnalysis(created, scenario.id);
    const initialSnapshot = structuredClone(analyzed.careContinuityEvents[1]);
    const withBackup = createScenarioBackupAction(analyzed, {
      scenarioId: scenario.id, careNeedActionId: 'timeline-daily-toileting',
      assignee: { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' },
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    const backup = withBackup.actions.at(-1)!;
    const asAssignee = selectDemoActor(withBackup, 'demo-case', {
      identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care'
    }, 'DAY_CARE');
    const accepted = transitionAction(asAssignee, backup.id, 'ACCEPTED');
    expect(accepted.careContinuityEvents[1]).toEqual(initialSnapshot);
    const reanalysis = accepted.careContinuityEvents.at(-1)!;
    expect(reanalysis).toMatchObject({
      type: 'REANALYSIS_PERFORMED', scenarioId: scenario.id, triggerActionId: backup.id
    });
    expect(reanalysis.afterCounts).toEqual(analyzeScenarioTimeline(accepted, scenario).coverage.counts);
    expect(accepted.actions.find((item) => item.id === backup.id)?.status).toBe('ACCEPTED');
    expect(accepted.actionStatusHistory.at(-1)?.toStatus).toBe('ACCEPTED');
  });

  it('projects authorized Action lifecycle chronologically but retains unverifiable analysis only in state', () => {
    const analyzed = recordCareContinuityAnalysis(createScenario(), 'care-interruption-1');
    const actionId = 'backup-timeline-daily-toileting';
    const asAssignee = selectDemoActor(analyzed, 'demo-case', {
      identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse'
    }, 'NURSE');
    const accepted = transitionAction(asAssignee, actionId, 'ACCEPTED');
    const items = caseActivityForCurrentActor(accepted, 'demo-case');
    expect(items.some((item) => item.sourceType === 'ACTION' && item.sourceId === actionId)).toBe(true);
    for (let index = 1; index < items.length; index += 1) {
      expect(items[index - 1].demoSequence).toBeGreaterThan(items[index].demoSequence);
    }
    expect(items.filter(item => item.sourceType === 'CARE_CONTINUITY_EVENT')).toEqual([]);
    expect(accepted.careContinuityEvents.some(event => event.type === 'COVERAGE_ANALYZED')).toBe(true);
    expect(accepted.careContinuityEvents.some(event => event.type === 'REANALYSIS_PERFORMED')).toBe(true);
  });

  it('does not use event history as the current Care Gap or backup-plan authority', () => {
    const analyzed = recordCareContinuityAnalysis(createScenario(), 'care-interruption-1');
    const tamperedHistory = {
      ...analyzed,
      careContinuityEvents: analyzed.careContinuityEvents.map((event) =>
        event.type === 'COVERAGE_ANALYZED'
          ? { ...event, counts: { COVERED: 999, UNCONFIRMED: 0, UNCOVERED: 0, UNKNOWN: 0 } }
          : event)
    };
    const scenario = tamperedHistory.careInterruptionScenarios[0];
    expect(deriveCareBackupPlan(tamperedHistory, scenario).affected).toEqual(
      analyzeScenarioTimeline(tamperedHistory, scenario).affected
    );
    expect(deriveCareBackupPlan(tamperedHistory, scenario).affected).not.toHaveLength(999);
  });
});
