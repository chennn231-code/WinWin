import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { PrototypeTimelinePage } from '../src/v2/pages/PrototypeTimelinePage';
import { PrototypeCaseHomePage } from '../src/v2/pages/PrototypeCaseHomePage';
import { PrototypeWorkspacePage } from '../src/v2/pages/PrototypeWorkspacePage';
import { PrototypeBackupPlanPage } from '../src/v2/pages/PrototypeBackupPlanPage';
import { caseActivityForCurrentActor, caseActivityResponseForCurrentActor } from '../src/v2/state/caseCollaborationSelectors';
import { addCareUpdate, createInitialPrototypeState, demoActionOperationAvailability, demoActivityBoundary, selectDemoActor, transitionAction } from '../src/v2/state/prototypeState';
import { analyzeAuthorizedScenario, recordCareContinuityAnalysis, saveCareInterruptionScenario } from '../src/v2/scenario/applicationState';
import { visibleCareNeeds } from '../src/v2/core/prototypeFactSelectors';
import type { NewUpdateInput, PrototypeState } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const worker = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
function recorded(initial = createInitialPrototypeState()) {
  let state = saveCareInterruptionScenario(initial, { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72' });
  state = recordCareContinuityAnalysis(state, state.activeCareInterruptionScenarioId!);
  const counts = state.careContinuityEvents.find(e => e.type === 'COVERAGE_ANALYZED')!.counts!;
  // Synthetic legacy-shaped event: no source manifest, just like the stored model.
  state.careContinuityEvents.push({ ...structuredClone(state.careContinuityEvents[1]), id: 'hidden-reanalysis-marker',
    type: 'REANALYSIS_PERFORMED', beforeCounts: counts, afterCounts: counts, triggerActionId: 'hidden-trigger-marker',
    occurredAt: '2098-07-26T12:34:56+08:00', activitySequence: 9000 });
  return state;
}
function assertHidden(state: PrototypeState, caseId = 'demo-case') {
  const before = structuredClone(state);
  const response = caseActivityResponseForCurrentActor(state, caseId);
  expect(response.items.some(i => i.sourceType === 'CARE_CONTINUITY_EVENT')).toBe(false);
  expect(response).toEqual(caseActivityResponseForCurrentActor({ ...state, careContinuityEvents: [] }, caseId));
  const serialized = JSON.stringify(response);
  for (const e of state.careContinuityEvents) {
    expect(serialized).not.toContain(e.id);
    expect(serialized).not.toContain(e.occurredAt);
    expect(response.items.some(i => i.boundary.value === demoActivityBoundary(e.caseId, e.activitySequence).value)).toBe(false);
  }
  expect(serialized).not.toContain('hidden-trigger-marker');
  expect(state).toEqual(before);
}
function html(state: PrototypeState, page: typeof PrototypeTimelinePage) {
  return renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(PrototypeProvider, { initialState: state }, createElement(page))));
}

describe('fail-closed historical analysis projection', () => {
  it('hides unverifiable events even when every current source is readable', () => {
    const state = recorded(); const result = analyzeAuthorizedScenario(state, state.careInterruptionScenarios[0]);
    expect(result.coverage.results).toHaveLength(13);
    expect(state.careContinuityEvents.map(e => e.type)).toEqual(['SCENARIO_CREATED', 'COVERAGE_ANALYZED', 'BACKUP_PLAN_DERIVED', 'REANALYSIS_PERFORMED']);
    assertHidden(state);
  });
  it('retains the original 13 while current authorized analysis becomes 10, without substituting a historical summary', () => {
    const state = recorded(); const snapshots = structuredClone(state.careContinuityEvents);
    state.careNeeds.find(n => n.id === 'timeline-daily-breakfast')!.sharingScope = 'AUTHOR_ONLY';
    expect(visibleCareNeeds(state, 'demo-case').some(n => n.id === 'timeline-daily-breakfast')).toBe(false);
    expect(analyzeAuthorizedScenario(state, state.careInterruptionScenarios[0]).coverage.results).toHaveLength(10);
    expect(state.careContinuityEvents.find(e => e.type === 'COVERAGE_ANALYZED')!.occurrenceCount).toBe(13);
    assertHidden(state); expect(state.careContinuityEvents).toEqual(snapshots);
  });
  it('hides history after multiple source losses', () => {
    const state = recorded(); state.careNeeds.slice(0, 3).forEach(n => { n.sharingScope = 'AUTHOR_ONLY'; }); assertHidden(state);
  });
  it.each(['missing', 'duplicate', 'cross-case'] as const)('cannot infer historical sources when a current source is %s', mode => {
    const state = recorded(); const source = state.careNeeds[0];
    if (mode === 'missing') state.careNeeds.shift();
    if (mode === 'duplicate') state.careNeeds.push(structuredClone(source));
    if (mode === 'cross-case') source.caseId = 'other-case';
    assertHidden(state);
  });
  it.each([family, worker, nurse])('does not infer history read authority from Identity $identityId', participant => {
    const state = recorded(); const member = state.members.find(m => m.participant.membershipId === participant.membershipId)!;
    assertHidden(selectDemoActor(state, 'demo-case', participant, member.role));
  });
  it.each(['membership-revoked', 'membership-expired', 'grant-removed', 'grant-expired', 'no-read', 'account-switch'])('does not expose event metadata after %s', mode => {
    const state = recorded(); const membership = state.memberships.find(m => m.id === family.membershipId)!;
    const grant = state.roleGrants.find(g => g.membershipId === family.membershipId)!;
    if (mode === 'membership-revoked') membership.status = 'REVOKED';
    if (mode === 'membership-expired') membership.validUntil = '2026-09-17';
    if (mode === 'grant-removed') state.roleGrants = state.roleGrants.filter(g => g.id !== grant.id);
    if (mode === 'grant-expired') grant.validUntil = '2026-09-17';
    if (mode === 'no-read') grant.capabilities = grant.capabilities.filter(c => c !== 'RECORD_VIEW');
    if (mode === 'account-switch') state.currentAccountId = 'other-account';
    assertHidden(state);
  });
  it('does not grant a rejoined Identity historical access under a new Membership', () => {
    const state = recorded(); const old = state.memberships.find(m => m.id === family.membershipId)!; old.status = 'REVOKED';
    const replacement = { ...structuredClone(old), id: 'new-family-membership', status: 'ACTIVE' as const };
    state.memberships.push(replacement);
    state.roleGrants.push({ ...structuredClone(state.roleGrants.find(g => g.membershipId === family.membershipId)!), id: 'new-family-grant', membershipId: replacement.id });
    assertHidden(selectDemoActor(state, 'demo-case', { ...family, membershipId: replacement.id }, 'FAMILY'));
  });
  it('does not project historical events into another case', () => { assertHidden(recorded(), 'sun-case'); });
  it('does not expose a hidden event through stored or latest boundary, and leaves cursor storage intact', () => {
    const state = recorded(); const hidden = state.careContinuityEvents.at(-1)!;
    state.readCursors.push({ caseId: 'demo-case', owner: family, boundary: demoActivityBoundary('demo-case', hidden.activitySequence) });
    const before = structuredClone(state.readCursors);
    expect(caseActivityResponseForCurrentActor(state, 'demo-case').storedCursorBoundary).toBeNull();
    assertHidden(state); expect(state.readCursors).toEqual(before);
  });
  it('retains a read cursor that still belongs to independently authorized visible activity', () => {
    const state = recorded(); const boundary = caseActivityResponseForCurrentActor(state, 'demo-case').latestBoundary!;
    state.readCursors.push({ caseId: 'demo-case', owner: family, boundary });
    expect(caseActivityResponseForCurrentActor(state, 'demo-case').storedCursorBoundary).toEqual(boundary);
  });
  it.each([PrototypeTimelinePage, PrototypeCaseHomePage, PrototypeWorkspacePage, PrototypeBackupPlanPage])('does not bypass projection in rendered page $name', page => {
    const state = recorded(); const before = structuredClone(state);
    const rendered = html(state, page);
    expect(rendered).toBe(html({ ...state, careContinuityEvents: [] }, page));
    expect(rendered).not.toContain('hidden-reanalysis-marker'); expect(rendered).not.toContain('2098');
    expect(rendered).not.toContain('已完成照顧覆蓋分析'); expect(rendered).not.toContain('已依目前分析產生中斷情境備援整理');
    expect(state).toEqual(before);
  });
  it('preserves other authorized Timeline data and three completed responsibility rows without restoring operations', () => {
    const input: NewUpdateInput = { caseId: 'demo-case', actor: structuredClone(family), actorDisplayRole: 'FAMILY', purpose: '家庭共同照顧', kind: 'OBSERVATION',
      occurredDate: '2026-09-18', occurredTime: '09:00', content: '合法合成責任歷史', source: '合成來源', sharingScope: 'DIRECT_PARTICIPANTS', needsAction: true,
      assignee: structuredClone(worker), assigneeDisplayRole: 'DAY_CARE', responsibilityKind: 'COORDINATION', activityCategory: 'COORDINATION',
      careTime: { daypart: 'MORNING' }, responseRequestedBy: '2026-09-19T17:00', dueAt: '2026-09-20T17:00' };
    let state = addCareUpdate(createInitialPrototypeState(), input); const actionId = state.actions.at(-1)!.id;
    state = selectDemoActor(state, 'demo-case', worker, 'DAY_CARE');
    for (const status of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const) state = transitionAction(state, actionId, status);
    const plain = caseActivityForCurrentActor(state, 'demo-case');
    const events = recorded(selectDemoActor(state, 'demo-case', family, 'FAMILY')).careContinuityEvents;
    state = { ...state, careContinuityEvents: events };
    const before = structuredClone(state);
    expect(caseActivityForCurrentActor(state, 'demo-case')).toEqual(plain);
    expect(plain.filter(i => i.sourceType === 'ACTION' && i.sourceId === actionId)).toHaveLength(3);
    expect(plain.some(i => i.sourceType === 'TIMELINE_ENTRY')).toBe(true);
    expect(plain.some(i => i.sourceType === 'PROFESSIONAL_RECORD')).toBe(true);
    for (const status of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const) {
      expect(demoActionOperationAvailability(state, actionId, status).allowed).toBe(false);
      expect(transitionAction(state, actionId, status)).toBe(state);
    }
    expect(state).toEqual(before);
  });
});
