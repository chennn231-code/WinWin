import { describe, expect, it } from 'vitest';
import { createInitialPrototypeState, selectDemoActor, transitionAction, assignPrototypeAction } from '../src/v2/state/prototypeState';
import { allowedBackupAssignees, currentActorCanViewAction, caseActivityForCurrentActor } from '../src/v2/state/caseCollaborationSelectors';
import { visibleCareNeeds } from '../src/v2/core/prototypeFactSelectors';
import { analyzeAuthorizedScenario, createScenarioBackupAction, saveCareInterruptionScenario, transitionCompetitionAction } from '../src/v2/scenario/applicationState';
import type { PrototypeState, SharingScope } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const worker = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const sourceId = 'timeline-daily-breakfast';
const creatorGrant = (s: PrototypeState) => s.roleGrants.find(g => g.membershipId === family.membershipId)!;
const targetGrant = (s: PrototypeState) => s.roleGrants.find(g => g.membershipId === worker.membershipId)!;
const need = (s: PrototypeState) => s.careNeeds.find(n => n.id === sourceId)!;
function initial() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72' });
}
const input = (s: PrototypeState) => ({ scenarioId: s.activeCareInterruptionScenarioId!, careNeedActionId: sourceId, assignee: worker, responsibilityKind: 'CARE_EXECUTION' as const, responseRequestedBy: '2026-09-19T17:00' });
const offered = (s: PrototypeState) => allowedBackupAssignees(s, 'demo-case', sourceId).some(m => m.participant.identityId === worker.identityId);
function receiver(s: PrototypeState) {
  return selectDemoActor({ ...s, currentAccountId: s.identities.find(i => i.id === worker.identityId)!.accountId }, 'demo-case', worker, 'DAY_CARE');
}
function rejected(s: PrototypeState) {
  const before = structuredClone(s);
  expect(offered(s)).toBe(false);
  expect(createScenarioBackupAction(s, input(s))).toBe(s);
  expect(s).toEqual(before);
}
const invalid: [string, (s: PrototypeState) => void][] = [
  ['no RECORD_VIEW', s => { targetGrant(s).capabilities = ['ACTION_ACCEPT']; }],
  ['no ACTION_ACCEPT', s => { targetGrant(s).capabilities = ['RECORD_VIEW']; }],
  ['no RECORD scope', s => { targetGrant(s).targetScopes = ['CASE']; }],
  ['no sharing scopes', s => { targetGrant(s).sharingScopes = []; }],
  ['incompatible sharing scope', s => { targetGrant(s).sharingScopes = ['DIRECT_PARTICIPANTS']; }],
  ['removed Grant', s => { s.roleGrants = s.roleGrants.filter(g => g.membershipId !== worker.membershipId); }],
  ['future Grant', s => { targetGrant(s).startsAt = '2026-09-19'; }],
  ['expired Grant', s => { targetGrant(s).validUntil = '2026-09-17'; }],
  ['revoked Membership', s => { s.memberships.find(m => m.id === worker.membershipId)!.status = 'REVOKED'; }],
  ['suspended Membership', s => { s.memberships.find(m => m.id === worker.membershipId)!.status = 'SUSPENDED'; }],
  ['expired Membership', s => { s.memberships.find(m => m.id === worker.membershipId)!.validUntil = '2026-09-17'; }],
  ['wrong case Membership', s => { s.memberships.find(m => m.id === worker.membershipId)!.caseId = 'other-case'; }],
  ['unverified Identity', s => { s.identities.find(i => i.id === worker.identityId)!.verificationStatus = 'DECLARED'; }],
  ['missing Identity', s => { s.identities = s.identities.filter(i => i.id !== worker.identityId); }],
  ['split target Grants', s => { const g = targetGrant(s); s.roleGrants.push({ ...structuredClone(g), id: 'read-only', capabilities: ['RECORD_VIEW'] }); g.capabilities = ['ACTION_ACCEPT']; }],
  ['ambiguous target Grants', s => { s.roleGrants.push({ ...structuredClone(targetGrant(s)), id: 'duplicate-target-path' }); }]
];

describe('source-aware Backup candidate and atomic submission', () => {
  it('creates only a pending Action and ASSIGNED cycle with no authority or source mutation', () => {
    const s = initial(); const before = structuredClone(s);
    expect(offered(s)).toBe(true);
    const next = createScenarioBackupAction(s, input(s));
    expect(next.actions.at(-1)).toMatchObject({ status: 'PENDING_ACCEPTANCE', backupForCareNeedId: sourceId });
    expect(next.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(next.roleGrants).toEqual(before.roleGrants); expect(next.memberships).toEqual(before.memberships);
    expect(next.careNeeds).toEqual(before.careNeeds); expect(next.questions).toEqual(before.questions);
    expect(s).toEqual(before);
  });
  it('supports cross-account, RECORD-only targets without target CASE, ACCESS_INVITE or CARE_UPDATE_CREATE', () => {
    const s = initial(); s.identities.find(i => i.id === worker.identityId)!.accountId = 'synthetic-other-account';
    targetGrant(s).targetScopes = ['RECORD']; targetGrant(s).capabilities = ['ACTION_ACCEPT', 'RECORD_VIEW'];
    expect(offered(s)).toBe(true);
    const saved = createScenarioBackupAction(s, input(s)); const action = saved.actions.at(-1)!;
    expect(saved.currentAccountId).toBe(s.currentAccountId);
    expect(transitionAction(selectDemoActor(saved, 'demo-case', worker, 'DAY_CARE'), action.id, 'ACCEPTED').actions).toEqual(saved.actions);
    expect(transitionAction(receiver(saved), action.id, 'ACCEPTED').actions.at(-1)?.status).toBe('ACCEPTED');
  });
  it.each(invalid)('does not offer or write after %s', (_label, invalidate) => { const s = initial(); invalidate(s); rejected(s); });
  it.each(['ACTION_CREATE', 'ACTION_ASSIGN', 'RECORD_VIEW'])('rejects a creator missing %s', capability => {
    const s = initial(); creatorGrant(s).capabilities = creatorGrant(s).capabilities.filter(c => c !== capability); rejected(s);
  });
  it('does not stitch creator read and creation proof across Grants', () => {
    const s = initial(); const g = creatorGrant(s);
    s.roleGrants.push({ ...structuredClone(g), id: 'creator-read', capabilities: ['RECORD_VIEW'] });
    g.capabilities = ['ACTION_CREATE', 'ACTION_ASSIGN', 'ACCESS_INVITE']; rejected(s);
  });
  it('does not expose candidate names outside the existing circle projection', () => {
    const s = initial(); creatorGrant(s).capabilities = creatorGrant(s).capabilities.filter(c => c !== 'ACCESS_INVITE');
    expect(allowedBackupAssignees(s, 'demo-case', sourceId).some(m => m.id === 'member-day-care')).toBe(false);
    // Operation authority remains independent from the page/name projection.
    expect(createScenarioBackupAction(s, input(s))).not.toBe(s);
  });
  it.each(['FAMILY_ONLY', 'DIRECT_PARTICIPANTS', 'AUTHOR_ONLY'] as SharingScope[])('never exports an unreadable %s source into an Action', scope => {
    const s = initial(); need(s).sharingScope = scope; need(s).participantRefs = [family]; rejected(s);
  });
  it('allows an original direct participant but never appends an invited participant', () => {
    const s = initial(); need(s).sharingScope = 'DIRECT_PARTICIPANTS'; need(s).participantRefs = [family, worker];
    expect(offered(s)).toBe(true); const before = structuredClone(need(s));
    const next = createScenarioBackupAction(s, input(s)); expect(next).not.toBe(s); expect(need(next)).toEqual(before);
  });
  it.each([
    ['missing source', (s: PrototypeState) => { s.careNeeds = s.careNeeds.filter(n => n.id !== sourceId); s.actions = s.actions.filter(a => a.id !== sourceId); }],
    ['cross-case source', (s: PrototypeState) => { need(s).caseId = 'other-case'; }],
    ['duplicate source', (s: PrototypeState) => { s.careNeeds.push(structuredClone(need(s))); }],
    ['duplicate legacy source', (s: PrototypeState) => { s.actions.push(structuredClone(s.actions.find(a => a.id === sourceId)!)); }],
    ['missing explicit legacy link', (s: PrototypeState) => { need(s).legacySourceActionId = 'missing'; }],
    ['cross-case legacy link', (s: PrototypeState) => { s.actions.find(a => a.id === sourceId)!.caseId = 'other-case'; }],
    ['ambiguous Core/legacy alias', (s: PrototypeState) => { s.careNeeds.push({ ...structuredClone(need(s)), id: 'other-need' }); }]
  ])('fails closed on %s without partial writes', (_label, invalidate) => { const s = initial(); invalidate(s); rejected(s); });
  it('rechecks the latest source participants after selection', () => {
    const s = initial(); need(s).sharingScope = 'DIRECT_PARTICIPANTS'; need(s).participantRefs = [family, worker];
    expect(offered(s)).toBe(true); need(s).participantRefs = [family]; rejected(s);
  });
});

describe('existing Backup Action reading and acceptance keep source policy', () => {
  it.each(invalid.filter(([label]) => label !== 'missing Identity'))('rejects acceptance after %s without changing any state', (_label, invalidate) => {
    const saved = createScenarioBackupAction(initial(), input(initial())); invalidate(saved);
    const actor = receiver(saved); const before = structuredClone(actor);
    expect(transitionAction(actor, saved.actions.at(-1)!.id, 'ACCEPTED')).toBe(actor); expect(actor).toEqual(before);
  });
  it.each(['FAMILY_ONLY', 'DIRECT_PARTICIPANTS', 'AUTHOR_ONLY'] as SharingScope[])('hides and refuses an existing %s Backup after a source change', scope => {
    const s = initial(); const saved = createScenarioBackupAction(s, input(s));
    const action = saved.actions.at(-1)!; const actor = receiver(saved);
    need(actor).sharingScope = scope; need(actor).participantRefs = [family]; const before = structuredClone(actor);
    expect(visibleCareNeeds(actor, 'demo-case').some(n => n.id === sourceId)).toBe(false);
    expect(currentActorCanViewAction(actor, action)).toBe(false);
    expect(transitionAction(actor, action.id, 'ACCEPTED')).toBe(actor);
    expect(actor).toEqual(before);
  });
  it('blocks a direct assignment bypass and contradictory links', () => {
    const s = initial(); const saved = createScenarioBackupAction(s, input(s)); const action = saved.actions.at(-1)!;
    const bad = { ...action, id: 'synthetic-bypass', backupForActionId: 'timeline-medical-appointment' };
    expect(assignPrototypeAction(s, bad, worker)).toBe(s);
    const actor = receiver(saved); actor.actions[actor.actions.length - 1] = { ...action, backupForActionId: bad.backupForActionId };
    expect(currentActorCanViewAction(actor, actor.actions.at(-1)!)).toBe(false);
    expect(transitionAction(actor, action.id, 'ACCEPTED')).toBe(actor);
  });
  it('retains history but hides Backup-linked status events after the source becomes private', () => {
    const s = initial(); const saved = createScenarioBackupAction(s, input(s)); const actionId = saved.actions.at(-1)!.id;
    const accepted = transitionAction(receiver(saved), actionId, 'ACCEPTED'); const history = structuredClone(accepted.actionStatusHistory);
    need(accepted).sharingScope = 'FAMILY_ONLY';
    expect(caseActivityForCurrentActor(accepted, 'demo-case').some(item => item.sourceType === 'ACTION' && item.sourceId === actionId)).toBe(false);
    expect(accepted.actionStatusHistory).toEqual(history);
  });
  it('preserves the Engine-derived three-stage demonstration and two temporal uncertainties', () => {
    const s = initial(); const scenario = s.careInterruptionScenarios[0];
    const counts = (state: PrototypeState) => analyzeAuthorizedScenario(state, scenario).coverage.counts;
    expect(counts(s)).toEqual({ COVERED: 3, UNCONFIRMED: 3, UNCOVERED: 4, UNKNOWN: 3 });
    const pending = createScenarioBackupAction(s, input(s));
    expect(counts(pending)).toEqual({ COVERED: 3, UNCONFIRMED: 6, UNCOVERED: 1, UNKNOWN: 3 });
    const accepted = transitionCompetitionAction(receiver(pending), pending.actions.at(-1)!.id, 'ACCEPTED');
    const familyView = selectDemoActor(accepted, 'demo-case', family, 'FAMILY');
    expect(counts(familyView)).toEqual({ COVERED: 6, UNCONFIRMED: 3, UNCOVERED: 1, UNKNOWN: 3 });
    expect(analyzeAuthorizedScenario(familyView, scenario).temporalUncertain).toHaveLength(2);
  });
});
