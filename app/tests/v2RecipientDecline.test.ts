import { describe, expect, it } from 'vitest';
import { createInitialPrototypeState, selectDemoActor, transitionAction, demoActionOperationAvailability, deriveCurrentPrototypeResponsibilityCycle } from '../src/v2/state/prototypeState';
import { ownPendingReminders, recipientReminderMessage, saveOwnServiceHours, DEFAULT_SERVICE_HOURS } from '../src/v2/workload/serviceProtection';
import { transitionCompetitionAction } from '../src/v2/scenario/applicationState';
import { analyzeCoverageForCareNeeds } from '../src/v2/scenario/coverageEngine';
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
const stateForNurse = () => selectDemoActor(createInitialPrototypeState(), 'demo-case', nurse, 'NURSE');
const id = 'action-skin-check';
describe('recipient may decline without giving a reason', () => {
  it('ends only the assigned cycle, appends one event and keeps the related question unresolved', () => {
    const state = stateForNurse();const before = deriveCurrentPrototypeResponsibilityCycle(state, id)!;
    const reminders = ownPendingReminders(state, 'demo-case').length;
    const next = transitionAction(state, id, 'DECLINED');
    expect(next).not.toBe(state);
    expect(next.actions.find(action => action.id === id)?.status).toBe('DECLINED');
    expect(next.responsibilityCycles.find(cycle => cycle.id === before.id)).toEqual({ ...before, status: 'ENDED', endedAt: next.actionStatusHistory.at(-1)!.changedAt });
    expect(next.actionStatusHistory).toHaveLength(state.actionStatusHistory.length + 1);
    expect(next.actionStatusHistory.at(-1)?.actor).toEqual(nurse);
    expect(next.questions).toBe(state.questions);
    expect(next.roleGrants).toBe(state.roleGrants);
    expect(ownPendingReminders(next, 'demo-case')).toHaveLength(reminders - 1);
    expect(deriveCurrentPrototypeResponsibilityCycle(next, id)).toBeNull();
    for (const status of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED'] as const) expect(transitionAction(next, id, status)).toBe(next);
  });
  it('denies the creator, another participant, revoked access and unreadable source', () => {
    const creator = createInitialPrototypeState();
    expect(transitionAction(creator, id, 'DECLINED')).toBe(creator);
    const other = selectDemoActor(creator, 'demo-case', { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' }, 'DAY_CARE');
    expect(transitionAction(other, id, 'DECLINED')).toBe(other);
    const state = stateForNurse();
    for (const denied of [
      { ...state, currentAccountId: 'different-account' },
      { ...state, roleGrants: [] },
      { ...state, memberships: state.memberships.map(member => member.id === nurse.membershipId ? { ...member, status: 'REVOKED' as const } : member) },
      { ...state, timeline: state.timeline.map(entry => entry.id === state.questions.find(question => question.id === 'skin-question')!.sourceTimelineEntryId ? { ...entry, sharingScope: 'AUTHOR_ONLY' as const } : entry) }
    ]) expect(demoActionOperationAvailability(denied, id, 'DECLINED').allowed).toBe(false);
  });
  it('cannot decline work that has already been accepted or started', () => {
    const accepted = transitionAction(stateForNurse(), id, 'ACCEPTED');
    expect(transitionAction(accepted, id, 'DECLINED')).toBe(accepted);
    const started = transitionAction(accepted, id, 'IN_PROGRESS');
    expect(transitionAction(started, id, 'DECLINED')).toBe(started);
  });
  it('never counts a declined backup as confirmed coverage', () => {
    const state = stateForNurse();
    const action = state.actions.find(item => item.id === 'backup-timeline-daily-toileting')!;
    expect(action.backupForCareNeedId || action.backupForActionId).toBeTruthy();
    const next = transitionCompetitionAction(state, action.id, 'DECLINED');
    expect(next).not.toBe(state);
    const scenario = { id: 'synthetic-scenario', caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-18T12:00:00+08:00', duration: 'HOURS_72' as const, createdAt: '2026-09-18T12:00:00+08:00' };
    const results = analyzeCoverageForCareNeeds(next, scenario, [action.backupForCareNeedId ?? action.backupForActionId!]);
    expect(results.results).toHaveLength(1);
    expect(next.actions.find(item => item.id === action.id)?.status).toBe('DECLINED');
    expect(results.results.some(result => result.relevantActionId === action.id && result.status === 'COVERED')).toBe(false);
  });
});
it('never tells another member whether someone is on vacation, off duty or unconfigured', () => {
  const state = stateForNurse();const now = new Date('2026-09-18T20:00:00+08:00');
  const messages = [
    recipientReminderMessage(state, 'demo-case', nurse, now),
    recipientReminderMessage(saveOwnServiceHours(state, 'demo-case', nurse, DEFAULT_SERVICE_HOURS), 'demo-case', nurse, now),
    recipientReminderMessage(saveOwnServiceHours(state, 'demo-case', nurse, { ...DEFAULT_SERVICE_HOURS, paused: true }), 'demo-case', nurse, now)
  ];
  expect(new Set(messages).size).toBe(1);
  expect(messages[0]).not.toMatch(/休假|下班|暫停|未設定/);
});
