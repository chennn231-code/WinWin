import { describe, expect, it } from 'vitest';
import { addPrototypeCareNeed, selectCareStructureFacts, selectVisibleCareNeedFacts } from '../src/v2/core/careFactSelectors';
import { deriveCareStructure, visibleCareNeeds } from '../src/v2/core/prototypeFactSelectors';
import { createInitialPrototypeState, currentActorGrantPaths, selectDemoActor, transitionAction } from '../src/v2/state/prototypeState';
import { createScenarioBackupAction, recordCareContinuityAnalysis, saveCareInterruptionScenario, transitionCompetitionAction } from '../src/v2/scenario/applicationState';
import { careNeedSourceActions } from '../src/v2/scenario/factAdapter';

const dayCare = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };

describe('WinWin fact and Competition boundaries', () => {
  it('preserves every fact field and rejects implicit responsibility or duplicate creation', () => {
    const state = createInitialPrototypeState();
    const snapshot = structuredClone(state);
    const need = { ...state.careNeeds[0], id: 'new-fact', title: '  新增需求  ' };
    const after = addPrototypeCareNeed(state, need);
    expect(after.careNeeds.at(-1)).toEqual({ ...need, title: '新增需求' });
    expect(after.actions).toBe(state.actions);
    expect(after.responsibilityCycles).toBe(state.responsibilityCycles);
    expect(after.actionStatusHistory).toBe(state.actionStatusHistory);
    expect(after.careContinuityEvents).toBe(state.careContinuityEvents);
    expect(addPrototypeCareNeed(after, need)).toBe(after);
    expect(addPrototypeCareNeed(after, { ...need, id: 'empty', title: ' ' })).toBe(after);
    expect(state).toEqual(snapshot);
  });

  it('retains exact participant visibility, case boundaries and revoked-path denial', () => {
    const state = createInitialPrototypeState();
    const actor = selectDemoActor(state, 'demo-case', dayCare, 'DAY_CARE');
    const paths = currentActorGrantPaths(actor, 'demo-case');
    const base = state.careNeeds[0];
    const needs = [
      { ...base, id: 'shared', sharingScope: 'SHARED_CARE' as const },
      { ...base, id: 'family', sharingScope: 'FAMILY_ONLY' as const },
      { ...base, id: 'author', sharingScope: 'AUTHOR_ONLY' as const, participantRefs: [dayCare] },
      { ...base, id: 'direct', sharingScope: 'DIRECT_PARTICIPANTS' as const, participantRefs: [dayCare] },
      { ...base, id: 'wrong-membership', sharingScope: 'AUTHOR_ONLY' as const, participantRefs: [{ ...dayCare, membershipId: 'other-membership' }] },
      { ...base, id: 'wrong-identity', sharingScope: 'DIRECT_PARTICIPANTS' as const, participantRefs: [{ ...dayCare, identityId: 'other-identity' }] },
      { ...base, id: 'other-case', caseId: 'other-case', sharingScope: 'SHARED_CARE' as const }
    ];
    expect(selectVisibleCareNeedFacts(needs, 'demo-case', paths).map((need) => need.id)).toEqual(['shared', 'direct']);
    expect(selectVisibleCareNeedFacts(needs, 'demo-case', [])).toEqual([]);
    const revoked = { ...actor, memberships: actor.memberships.map((membership) => ({ ...membership, status: 'REVOKED' as const })) };
    expect(visibleCareNeeds(revoked, 'demo-case')).toEqual([]);
    expect(deriveCareStructure(revoked, 'demo-case').participants).toEqual([]);
  });

  it('uses explicit primary-caregiver facts and only authorized member relationships', () => {
    const state = createInitialPrototypeState();
    const paths = currentActorGrantPaths(state, 'demo-case');
    const original = selectCareStructureFacts(state, 'demo-case', paths);
    expect(deriveCareStructure({ ...state, actions: [] }, 'demo-case')).toEqual(original);
    expect(original.primaryCaregiver?.id).toBe('member-family');
    const duplicate = { ...state.members.find((member) => member.id === 'member-family')!, id: 'duplicate-primary' };
    expect(() => selectCareStructureFacts({ ...state, members: [...state.members, duplicate] }, 'demo-case', paths)).toThrow('MULTIPLE_PRIMARY_CAREGIVERS');
    const own = deriveCareStructure(selectDemoActor(state, 'demo-case', dayCare, 'DAY_CARE'), 'demo-case');
    expect(own.participants.map((item) => item.member.id)).toEqual(['member-day-care']);
    expect(own.primaryCaregiver).toBeNull();
  });

  it('keeps the compatibility adapter read-only and never inserts its accepted projections', () => {
    const initial = createInitialPrototypeState();
    const state = addPrototypeCareNeed(initial, { ...initial.careNeeds[0], id: 'adapter-only-fact', legacySourceActionId: undefined });
    const snapshot = structuredClone(state);
    const projected = careNeedSourceActions(state, 'demo-case');
    expect(projected.some((action) => action.id === 'adapter-only-fact')).toBe(true);
    expect(state.actions.some((action) => action.id === 'adapter-only-fact')).toBe(false);
    expect(state).toEqual(snapshot);
  });

  it('keeps Core acceptance facts identical while Competition alone appends re-analysis', () => {
    const created = saveCareInterruptionScenario(createInitialPrototypeState(), {
      caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72'
    });
    const analyzed = recordCareContinuityAnalysis(created, created.careInterruptionScenarios[0].id);
    const pending = createScenarioBackupAction(analyzed, {
      scenarioId: created.careInterruptionScenarios[0].id, careNeedActionId: 'timeline-daily-breakfast', assignee: dayCare,
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    const actionId = pending.actions.at(-1)!.id;
    expect(transitionCompetitionAction(pending, actionId, 'ACCEPTED')).toBe(pending);
    const acting = selectDemoActor(pending, 'demo-case', dayCare, 'DAY_CARE');
    const core = transitionAction(acting, actionId, 'ACCEPTED');
    const competition = transitionCompetitionAction(acting, actionId, 'ACCEPTED');
    expect(core.careContinuityEvents).toBe(acting.careContinuityEvents);
    expect(competition).toEqual({ ...core, careContinuityEvents: competition.careContinuityEvents, successMessage: competition.successMessage });
    expect(competition.careContinuityEvents.slice(0, -1)).toEqual(acting.careContinuityEvents);
    expect(competition.careContinuityEvents.at(-1)).toMatchObject({ type: 'REANALYSIS_PERFORMED', triggerActionId: actionId });
    expect(competition.careNeeds).toBe(acting.careNeeds);
    expect(competition.members).toBe(acting.members);
    expect(competition.roleGrants).toBe(acting.roleGrants);
  });
});
