import { describe, expect, it } from 'vitest';
import { createInitialPrototypeState, selectDemoActor, transitionAction, demoActionOperationAvailability } from '../src/v2/state/prototypeState';
import { DEFAULT_SERVICE_HOURS, reminderDecision, saveOwnServiceHours, serviceHoursKey, ownPendingReminders } from '../src/v2/workload/serviceProtection';

const hours = DEFAULT_SERVICE_HOURS;
const at = (s: string) => new Date(s);
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
function nurseState() { return selectDemoActor(createInitialPrototypeState(), 'demo-case', nurse, 'NURSE'); }

describe('self-managed service boundaries', () => {
  it.each([
    ['2026-09-18T08:59:59+08:00', 'DEFERRED', '2026-09-18T01:00:00.000Z'],
    ['2026-09-18T09:00:00+08:00', 'READY', null],
    ['2026-09-18T16:59:59+08:00', 'READY', null],
    ['2026-09-18T17:00:00+08:00', 'DEFERRED', '2026-09-21T01:00:00.000Z'],
    ['2026-09-19T10:00:00+08:00', 'DEFERRED', '2026-09-21T01:00:00.000Z'],
    ['2026-09-20T23:59:59+08:00', 'DEFERRED', '2026-09-21T01:00:00.000Z']
  ])('gates %s with half-open service intervals', (now, status, nextAt) => {
    expect(reminderDecision(hours, at(now))).toEqual({ status, nextAt });
  });
  it('uses Taipei independent of offset in input', () => {
    expect(reminderDecision(hours, at('2026-09-18T01:00:00Z')).status).toBe('READY');
    expect(reminderDecision(hours, at('2026-09-17T18:00:00-07:00')).status).toBe('READY');
  });
  it('holds unconfirmed schedules and pauses even during service time', () => {
    expect(reminderDecision(undefined, at('2026-09-18T10:00:00+08:00')).status).toBe('UNCONFIGURED');
    expect(reminderDecision({ ...hours, paused: true }, at('2026-09-18T10:00:00+08:00'))).toEqual({ status: 'PAUSED', nextAt: null });
  });
  it.each([
    { ...hours, days: [] }, { ...hours, days: [1, 1] }, { ...hours, days: [7] },
    { ...hours, start: '17:00', end: '09:00' }, { ...hours, start: '09:00', end: '09:00' },
    { ...hours, start: '25:00' }, { ...hours, end: '17:70' }
  ])('rejects invalid or unsupported hours %#', value => {
    const state = nurseState();
    expect(saveOwnServiceHours(state, 'demo-case', nurse, value)).toBe(state);
    expect(reminderDecision(value, new Date()).status).toBe('UNCONFIGURED');
  });
  it('fails closed on an invalid clock', () => expect(reminderDecision(hours, at('bad')).status).toBe('UNCONFIGURED'));
  it('only saves for the exact current participant, without changing work or authority', () => {
    const state = nurseState();
    const next = saveOwnServiceHours(state, 'demo-case', nurse, hours);
    expect(next).not.toBe(state);
    expect(next.serviceHours?.[serviceHoursKey('demo-case', nurse)]).toEqual(hours);
    expect(next.actions).toBe(state.actions);
    expect(next.roleGrants).toBe(state.roleGrants);
    expect(next.responsibilityCycles).toBe(state.responsibilityCycles);
    expect(saveOwnServiceHours(state, 'demo-case', { ...nurse, membershipId: 'another' }, hours)).toBe(state);
    expect(saveOwnServiceHours(state, 'another-case', nurse, hours)).toBe(state);
    expect(saveOwnServiceHours({ ...state, currentAccountId: 'other' }, 'demo-case', nurse, hours).serviceHours).toBeUndefined();
  });
  it('does not retain mutable caller data', () => {
    const input = structuredClone(hours);const state = saveOwnServiceHours(nurseState(), 'demo-case', nurse, input);
    input.days.length = 0;
    expect(state.serviceHours?.[serviceHoursKey('demo-case', nurse)].days).toHaveLength(5);
  });
  it('shows reminders only to the exact authorized recipient, never the manager', () => {
    const state = nurseState();
    expect(ownPendingReminders(state, 'demo-case').some(x => x.id === 'action-skin-check')).toBe(true);
    expect(ownPendingReminders(createInitialPrototypeState(), 'demo-case')).toEqual([]);
    expect(ownPendingReminders({ ...state, roleGrants: [] }, 'demo-case')).toEqual([]);
  });
  it('changing service time cannot accept, start or complete work; only recipient acceptance can', () => {
    const state = saveOwnServiceHours(nurseState(), 'demo-case', nurse, hours);
    reminderDecision(hours, at('2026-09-21T09:00:00+08:00'));
    expect(state.actions.find(x => x.id === 'action-skin-check')?.status).toBe('PENDING_ACCEPTANCE');
    expect(transitionAction(state, 'action-skin-check', 'IN_PROGRESS')).toBe(state);
    expect(transitionAction(state, 'action-skin-check', 'COMPLETED')).toBe(state);
    expect(demoActionOperationAvailability(state, 'action-skin-check', 'ACCEPTED').allowed).toBe(true);
    const accepted = transitionAction(state, 'action-skin-check', 'ACCEPTED');
    expect(accepted.actions.find(x => x.id === 'action-skin-check')?.status).toBe('ACCEPTED');
    expect(ownPendingReminders(accepted, 'demo-case').some(action => action.id === 'action-skin-check')).toBe(false);
    expect(ownPendingReminders(accepted, 'demo-case').length).toBe(ownPendingReminders(state, 'demo-case').length - 1);
  });
});
