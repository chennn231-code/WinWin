import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
const clock = vi.hoisted(() => ({ value: '2026-09-18T12:00:00+08:00' }));
vi.mock('../src/v2/data/demoClock', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/v2/data/demoClock')>(),
  demoAuthorizationNow: () => new Date(clock.value)
}));
import { saveCareInterruptionScenario } from '../src/v2/scenario/applicationState';
import { demoAuthorizationNow } from '../src/v2/data/demoClock';
import { addCareUpdate, createInitialPrototypeState, currentActorGrantPaths, demoActionCreationAvailability, demoCareUpdateOperationAvailability, resolveCurrentDemoActor } from '../src/v2/state/prototypeState';
import { canCurrentActorAccessCase, effectiveInvitationStatus, invitationForPreview, removeWorkspaceCaseAccess, searchVisibleWorkspaceCases, visibleWorkspaceCases, waitingStartWorkspaceCases } from '../src/v2/state/invitationWorkspaceState';
import { visibleCareNeeds } from '../src/v2/core/prototypeFactSelectors';
import { visibleTimelineForCurrentActor, updateGrantPaths } from '../src/v2/state/caseCollaborationSelectors';
import { canCreateProfessionalRecord, createProfessionalRecordDraftForCurrentActor, publishProfessionalRecord } from '../src/v2/state/professionalRecordState';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { PrototypeCaseAccessGuard } from '../src/v2/components/PrototypeCaseAccessGuard';
import { PrototypeBackupPlanPage } from '../src/v2/pages/PrototypeBackupPlanPage';
import { PrototypeWorkspacePage } from '../src/v2/pages/PrototypeWorkspacePage';
import { V2_GUARDED_CASE_ROUTE_SUFFIXES } from '../src/v2/data/prototypeRoutes';
import type { NewUpdateInput, PrototypeState } from '../src/v2/types/prototype';

function render(state: PrototypeState, element: ReturnType<typeof createElement>, caseId = 'demo-case') {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [`/cases/${caseId}`] },
    createElement(PrototypeProvider, { initialState: state }, createElement(Routes, null,
      createElement(Route, { path: '/cases/:caseId', element })))));
}
function boundedState() {
  const state = createInitialPrototypeState();
  state.workspaceCases = state.workspaceCases.map(item => item.id === 'demo-case' ? { ...item, serviceStartsAt: '2026-09-18', serviceEndsAt: '2026-09-18' } : item);
  return state;
}
function updateInput(state: PrototypeState): NewUpdateInput {
  const path = state.roleGrants.find(g => g.id === 'demo-grant-family')!;
  return { caseId: 'demo-case', kind: 'OBSERVATION', occurredDate: '2026-09-18', occurredTime: '09:00', content: '測試紀錄', source: '虛構觀察', actor: { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' }, actorDisplayRole: 'FAMILY', purpose: path.purpose, sharingScope: 'SHARED_CARE', needsAction: false, dueAt: '' };
}
beforeEach(() => { clock.value = '2026-09-18T12:00:00+08:00'; });
describe('single Prototype authorization clock', () => {
  it.each([
    ['not started', '2026-09-17T23:59:59+08:00', false],
    ['starts exactly', '2026-09-18T00:00:00+08:00', true],
    ['valid', '2026-09-18T12:00:00+08:00', true],
    ['just before expiry', '2026-09-18T23:59:58.999+08:00', true],
    ['exact expiry', '2026-09-18T23:59:59+08:00', false],
    ['expired', '2026-09-19T00:00:00+08:00', false]
  ])('%s: list, route, content and writes agree', (_, now, allowed) => {
    clock.value = now;
    const state = boundedState(); const input = updateInput(state);
    expect(canCurrentActorAccessCase(state, 'demo-case')).toBe(allowed);
    expect(visibleWorkspaceCases(state).some(c => c.id === 'demo-case')).toBe(allowed);
    expect(currentActorGrantPaths(state, 'demo-case').length > 0).toBe(allowed);
    expect(visibleCareNeeds(state, 'demo-case').length > 0).toBe(allowed);
    expect(visibleTimelineForCurrentActor(state, 'demo-case').length > 0).toBe(allowed);
    expect(updateGrantPaths(state, 'demo-case').length > 0).toBe(allowed);
    expect(demoCareUpdateOperationAvailability(state, input).allowed).toBe(allowed);
    expect(demoActionCreationAvailability(state, 'demo-case', input.actor).allowed).toBe(allowed);
    expect(addCareUpdate(state, input) !== state).toBe(allowed);
    const before = structuredClone(state); const html = render(state, createElement(PrototypeCaseAccessGuard));
    expect(html.includes('目前無法存取此個案')).toBe(!allowed);
    if (!allowed) expect(render(state, createElement(PrototypeBackupPlanPage))).toContain('目前無法存取此個案');
    expect(state).toEqual(before);
  });
  it.each(['case', 'membership', 'grant'])('denies the exact %s expiry boundary without extending dates', target => {
    const state = createInitialPrototypeState(); clock.value = '2026-09-18T23:59:59+08:00';
    if (target === 'case') state.workspaceCases.find(c => c.id === 'demo-case')!.serviceEndsAt = '2026-09-18';
    if (target === 'membership') state.memberships.find(m => m.id === 'demo-membership-family')!.validUntil = '2026-09-18';
    if (target === 'grant') state.roleGrants.find(g => g.id === 'demo-grant-family')!.validUntil = '2026-09-18';
    expect(currentActorGrantPaths(state, 'demo-case')).toEqual([]);
    expect(canCurrentActorAccessCase(state, 'demo-case')).toBe(false);
  });
  it('hides expired river case metadata and denies every protected route', () => {
    const state = createInitialPrototypeState();
    expect(searchVisibleWorkspaceCases(state, '吳爺爺')).toEqual([]);
    expect(currentActorGrantPaths(state, 'river-case')).toEqual([]);
    const html = render(state, createElement(PrototypeWorkspacePage));
    for (const text of ['吳爺爺', '安心居家護理所', '2026-09-05']) expect(html).not.toContain(text);
    for (const suffix of V2_GUARDED_CASE_ROUTE_SUFFIXES) {
      const route = `/cases/river-case/${suffix.replace(':recordId', 'sensitive')}`;
      const guarded = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [route] }, createElement(PrototypeProvider, { initialState: state }, createElement(Routes, null, createElement(Route, { path: '/cases/:caseId', element: createElement(PrototypeCaseAccessGuard) }, createElement(Route, { path: '*', element: createElement('p', null, 'SENSITIVE_METADATA') }))))));
      expect(guarded).toContain('目前無法存取此個案'); expect(guarded).not.toContain('SENSITIVE_METADATA');
    }
    expect(state.workspaceCases.some(c => c.id === 'river-case')).toBe(true);
  });
  it('hides pending-start metadata even if stored waiting facts exist', () => {
    const state = createInitialPrototypeState();
    expect(waitingStartWorkspaceCases(state)).toEqual([]);
    expect(render(state, createElement(PrototypeWorkspacePage))).not.toContain('許奶奶');
    expect(state.workspaceCases.some(c => c.id === 'future-case')).toBe(true);
  });
  it('revocation removes metadata without deleting history or other actors', () => {
    const initial = createInitialPrototypeState(); const state = removeWorkspaceCaseAccess(initial, 'demo-case', 'REVOKED');
    expect(searchVisibleWorkspaceCases(state, '林奶奶')).toEqual([]);
    expect(visibleTimelineForCurrentActor(state, 'demo-case')).toEqual([]);
    expect(render(state, createElement(PrototypeBackupPlanPage))).toContain('目前無法存取此個案');
    expect(state.timeline).toEqual(initial.timeline);
    expect(state.responsibilityHistory.length).toBeGreaterThan(initial.responsibilityHistory.length);
    expect(state.memberships.find(m => m.id === 'demo-membership-nurse')?.status).toBe('ACTIVE');
  });
  it('missing grant, wrong account and wrong participant do not gain access from a role label', () => {
    const initial = createInitialPrototypeState();
    const variants = [
      { ...initial, roleGrants: [] },
      { ...initial, currentAccountId: 'other-account' },
      { ...initial, demoActorSelections: { ...initial.demoActorSelections, 'demo-case': { participant: { identityId: 'demo-identity-family', membershipId: 'demo-membership-river' }, displayRole: 'NURSE' as const } } }
    ];
    for (const state of variants) {
      expect(canCurrentActorAccessCase(state, 'demo-case')).toBe(false);
      expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
      expect(addCareUpdate(state, updateInput(initial))).toBe(state);
    }
  });
  it('invalid clock fails closed and each clock value is independently mutable', () => {
    const first = demoAuthorizationNow(); first.setFullYear(2100);
    expect(demoAuthorizationNow().getFullYear()).toBe(2026);
    clock.value = 'invalid'; expect(currentActorGrantPaths(createInitialPrototypeState(), 'demo-case')).toEqual([]);
  });
  it('expired historical invitations cannot reveal preview metadata at the current clock', () => {
    const state = createInitialPrototypeState(); state.invitationSessionIds.push('invite-family-ready');
    expect(effectiveInvitationStatus(state.invitations[0])).toBe('EXPIRED');
    expect(invitationForPreview(state, 'invite-family-ready')).toBeNull();
  });
  it('backup page requires the existing scenario capability even for an authorized non-manager', () => {
    const state = createInitialPrototypeState();
    state.demoActorSelections['demo-case'] = { participant: { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, displayRole: 'NURSE' };
    expect(resolveCurrentDemoActor(state, 'demo-case')).not.toBeNull();
    const html = render(state, createElement(PrototypeBackupPlanPage));
    expect(html).toContain('目前無法存取此個案'); expect(html).not.toContain('尚未建立照顧中斷情境');
  });
  it('a stored backup plan cannot reveal names, times or counts after expiry or revocation', () => {
    const initial = saveCareInterruptionScenario(createInitialPrototypeState(), {
      caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72'
    });
    expect(render(initial, createElement(PrototypeBackupPlanPage))).toContain('72 小時');
    const expired = { ...initial, roleGrants: initial.roleGrants.map(g => g.id === 'demo-grant-family' ? { ...g, validUntil: '2026-09-17' } : g) };
    const revoked = removeWorkspaceCaseAccess(initial, 'demo-case', 'REVOKED');
    for (const state of [expired, revoked]) {
      const html = render(state, createElement(PrototypeBackupPlanPage));
      expect(html).toContain('目前無法存取此個案');
      for (const secret of ['林怡君', '72 小時', '2026/9/20', '照顧需求：']) expect(html).not.toContain(secret);
      expect(state.careInterruptionScenarios).toEqual(initial.careInterruptionScenarios);
    }
  });
  it('future grant start blocks list, route, content and submission despite active membership', () => {
    const state = createInitialPrototypeState();
    state.roleGrants.find(g => g.id === 'demo-grant-family')!.startsAt = '2026-09-19';
    expect(state.memberships.find(m => m.id === 'demo-membership-family')?.status).toBe('ACTIVE');
    expect(visibleWorkspaceCases(state).some(c => c.id === 'demo-case')).toBe(false);
    expect(canCurrentActorAccessCase(state, 'demo-case')).toBe(false);
    expect(visibleTimelineForCurrentActor(state, 'demo-case')).toEqual([]);
    expect(addCareUpdate(state, updateInput(state))).toBe(state);
  });
  it('professional creation and publishing cannot use an older authorization time', () => {
    const state = createInitialPrototypeState(); state.demoActorSelections['demo-case'] = { participant: { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, displayRole: 'NURSE' };
    const draft = createProfessionalRecordDraftForCurrentActor(state, 'demo-case')!;
    state.roleGrants.find(g => g.id === 'demo-grant-nurse')!.validUntil = '2026-09-17';
    expect(canCreateProfessionalRecord(state, 'demo-case')).toBe(false);
    expect(publishProfessionalRecord(state, draft)).toBe(state);
  });
});
