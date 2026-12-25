import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('../src/v2/scenario/occurrenceEngine');
  vi.resetModules();
});

describe('WinWin Core runtime boundary', () => {
  it('runs facts, visibility, updates, questions and responsibility with the analysis engine unavailable', async () => {
    vi.resetModules();
    const engineLoad = vi.fn(() => { throw new Error('COMPETITION_ENGINE_UNAVAILABLE'); });
    vi.doMock('../src/v2/scenario/occurrenceEngine', engineLoad);
    const core = await import('../src/v2/state/prototypeState');
    const facts = await import('../src/v2/core/prototypeFactSelectors');
    const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
    const dayCare = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
    const initial = core.createInitialPrototypeState();
    const added = facts.addPrototypeCareNeed(initial, { ...initial.careNeeds[0], id: 'isolated-fact' });
    expect(added.actions).toBe(initial.actions);
    expect(added.responsibilityCycles).toBe(initial.responsibilityCycles);
    expect(facts.visibleCareNeeds(added, 'demo-case').some((need) => need.id === 'isolated-fact')).toBe(true);
    expect(facts.deriveCareStructure(added, 'demo-case').primaryCaregiver?.id).toBe('member-family');
    const requested = core.addCareUpdate(added, {
      caseId: 'demo-case', kind: 'QUESTION', occurredDate: '2026-08-25', occurredTime: '09:00',
      content: '請確認協助時間', source: '虛構家屬提問', actor: family, actorDisplayRole: 'FAMILY',
      purpose: '家庭共同照顧', sharingScope: 'DIRECT_PARTICIPANTS', needsAction: true,
      responsibilityKind: 'CARE_EXECUTION', activityCategory: 'DAILY_CARE',
      careTime: { daypart: 'MORNING', flexibility: 'FLEXIBLE' }, responseRequestedBy: '2026-08-25T12:00',
      assignee: dayCare, assigneeDisplayRole: 'DAY_CARE', dueAt: '2026-08-26T17:00'
    });
    expect(requested.timeline).toHaveLength(added.timeline.length + 1);
    const action = requested.actions.at(-1)!;
    expect(action.status).toBe('PENDING_ACCEPTANCE');
    expect(core.transitionAction(requested, action.id, 'ACCEPTED')).toBe(requested);
    let working = core.selectDemoActor(requested, 'demo-case', dayCare, 'DAY_CARE');
    working = core.transitionAction(working, action.id, 'ACCEPTED');
    working = core.transitionAction(working, action.id, 'IN_PROGRESS');
    working = core.transitionAction(working, action.id, 'COMPLETED');
    expect(working.actions.at(-1)?.status).toBe('COMPLETED');
    expect(working.actionStatusHistory.slice(-3).map((event) => event.toStatus)).toEqual(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED']);
    expect(working.questions.at(-1)?.status).toBe('OPEN');
    working = core.resolveQuestion(core.selectDemoActor(working, 'demo-case', family, 'FAMILY'), action.linkedQuestionId);
    expect(working.questions.at(-1)?.status).toBe('RESOLVED');
    expect(working.careNeeds).toEqual(added.careNeeds);
    expect(working.careContinuityEvents).toEqual(initial.careContinuityEvents);
    // Even an existing backup can be accepted by Core without analysis or fabricated analysis events.
    const backupState = core.selectDemoActor(initial, 'demo-case', { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, 'NURSE');
    const backupAccepted = core.transitionAction(backupState, 'backup-timeline-daily-toileting', 'ACCEPTED');
    expect(backupAccepted.actions.find((item) => item.id === 'backup-timeline-daily-toileting')?.status).toBe('ACCEPTED');
    expect(backupAccepted.careContinuityEvents).toBe(backupState.careContinuityEvents);
    expect(engineLoad).not.toHaveBeenCalled();
    // Prove the unavailable-engine trap actually guards the Competition entry point.
    await expect(import('../src/v2/scenario/applicationState')).rejects.toMatchObject({
      cause: { message: 'COMPETITION_ENGINE_UNAVAILABLE' }
    });
    expect(engineLoad).toHaveBeenCalledOnce();
  });
});
