import { describe, expect, it } from 'vitest';
import { selectVisibleCareNeedFacts } from '../src/v2/core/careFactSelectors';
import { visibleCareNeeds } from '../src/v2/core/prototypeFactSelectors';
import { authorizedScenarioInput, careNeedSourceActions } from '../src/v2/scenario/factAdapter';
import { analyzeAuthorizedScenario, createScenarioBackupAction, recordCareContinuityAnalysis, saveCareInterruptionScenario, transitionCompetitionAction } from '../src/v2/scenario/applicationState';
import { analyzeScenarioTimeline } from '../src/v2/scenario/occurrenceEngine';
import { deriveCareBackupPlan } from '../src/v2/scenario/backupPlan';
import { createInitialPrototypeState, currentActorGrantPaths, selectDemoActor } from '../src/v2/state/prototypeState';
import type { PrototypeState, SharingScope } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const worker = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const grant = (state: PrototypeState) => state.roleGrants.find(g => g.membershipId === family.membershipId)!;
function withNeed(scope: SharingScope) {
  const state = createInitialPrototypeState();
  state.careNeeds = [{ ...state.careNeeds[1], id: 'synthetic-need', title: 'SYNTHETIC_PRIVATE_NEED', sharingScope: scope, participantRefs: [family], legacySourceActionId: undefined }];
  return state;
}
function scenarioState() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72' });
}
const readableScopes: SharingScope[] = ['SHARED_CARE', 'FAMILY_ONLY', 'DIRECT_PARTICIPANTS'];
const allScopes: SharingScope[] = [...readableScopes, 'AUTHOR_ONLY'];

describe('CareNeed read evidence on a single effective path', () => {
  it.each(readableScopes)('permits authorized %s without mutating facts or authority', scope => {
    const state = withNeed(scope); const before = structuredClone(state);
    expect(visibleCareNeeds(state, 'demo-case')).toEqual(state.careNeeds);
    expect(state).toEqual(before);
  });

  it.each(allScopes)('rejects %s without RECORD_VIEW', scope => {
    const state = withNeed(scope); grant(state).capabilities = ['ACCESS_INVITE'];
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
  });
  it.each(allScopes)('rejects %s without RECORD scope', scope => {
    const state = withNeed(scope); grant(state).targetScopes = ['CASE'];
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
  });
  it.each(allScopes)('rejects %s excluded by the Grant sharing scopes', scope => {
    const state = withNeed(scope); grant(state).sharingScopes = [];
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
  });

  it.each(['REVOKED', 'SUSPENDED', 'EXPIRED', 'WAITING_START'] as const)('rejects a %s Membership', status => {
    const state = withNeed('SHARED_CARE'); state.memberships.find(m => m.id === family.membershipId)!.status = status;
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
  });
  it.each(['2026-09-17', '2026-08-31'])('honors expired Membership time %s', validUntil => {
    const state = withNeed('SHARED_CARE'); state.memberships.find(m => m.id === family.membershipId)!.validUntil = validUntil;
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
  });
  it('honors unverified identity, account isolation, Grant start and expiry', () => {
    const identity = withNeed('SHARED_CARE'); identity.identities.find(i => i.id === family.identityId)!.verificationStatus = 'DECLARED';
    expect(visibleCareNeeds(identity, 'demo-case')).toEqual([]);
    const account = withNeed('SHARED_CARE'); account.currentAccountId = 'another-account';
    expect(visibleCareNeeds(account, 'demo-case')).toEqual([]);
    const future = withNeed('SHARED_CARE'); grant(future).startsAt = '2026-09-19';
    expect(visibleCareNeeds(future, 'demo-case')).toEqual([]);
    const expired = withNeed('SHARED_CARE'); grant(expired).validUntil = '2026-09-17';
    expect(visibleCareNeeds(expired, 'demo-case')).toEqual([]);
  });

  it('does not stitch read, scope or relationship proof across Grants or Memberships', () => {
    const state = withNeed('FAMILY_ONLY'); const original = grant(state);
    state.roleGrants.push({ ...structuredClone(original), id: 'scope-only', capabilities: ['ACCESS_INVITE'] });
    original.sharingScopes = ['SHARED_CARE'];
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
    const professional = selectDemoActor(withNeed('FAMILY_ONLY'), 'demo-case', worker, 'DAY_CARE');
    professional.roleGrants.find(g => g.membershipId === worker.membershipId)!.sharingScopes.push('FAMILY_ONLY');
    expect(visibleCareNeeds(professional, 'demo-case')).toEqual([]);
  });

  it('requires exact direct participants and excludes other cases and ambiguous fact IDs', () => {
    const state = withNeed('DIRECT_PARTICIPANTS'); state.careNeeds[0].participantRefs = [{ ...family, membershipId: 'other-membership' }];
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
    state.careNeeds[0].participantRefs = [family]; state.careNeeds[0].caseId = 'other-case';
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
    const duplicate = withNeed('SHARED_CARE'); duplicate.careNeeds.push(structuredClone(duplicate.careNeeds[0]));
    expect(visibleCareNeeds(duplicate, 'demo-case')).toEqual([]);
  });

  it('never treats participants or a legacy Action creator as AUTHOR_ONLY author evidence', () => {
    const state = withNeed('AUTHOR_ONLY'); grant(state).sharingScopes.push('AUTHOR_ONLY');
    state.careNeeds[0].legacySourceActionId = state.actions.find(a => a.creator.identityId === family.identityId)!.id;
    const before = structuredClone(state);
    expect(visibleCareNeeds(state, 'demo-case')).toEqual([]);
    expect(state).toEqual(before);
  });

  it('fails closed when the narrow Core projection omits sharing-scope evidence', () => {
    const state = withNeed('SHARED_CARE'); const [path] = currentActorGrantPaths(state, 'demo-case');
    expect(selectVisibleCareNeedFacts(state.careNeeds, 'demo-case', [{ ...path, grant: { capabilities: ['RECORD_VIEW'], targetScopes: ['RECORD'] } }])).toEqual([]);
  });
});

describe('legacy fallback and consistent authorized analysis input', () => {
  it('does not resurrect a private Action when a visible legacy link is missing', () => {
    const state = scenarioState(); state.careNeeds[1].legacySourceActionId = 'missing-link';
    const hidden = { ...state.actions[0], id: 'synthetic-hidden-action', title: 'SYNTHETIC_SECRET_TITLE', linkedQuestionId: 'synthetic-question', backupForActionId: undefined, backupForCareNeedId: undefined };
    state.timeline.push({ ...state.timeline[0], id: 'synthetic-record', author: worker, sharingScope: 'AUTHOR_ONLY', participantRefs: [worker] });
    state.questions.push({ ...state.questions[0], id: hidden.linkedQuestionId, caseId: 'demo-case', sourceTimelineEntryId: 'synthetic-record', text: 'SECRET', status: 'OPEN' });
    state.actions.push(hidden);
    const before = structuredClone(state);
    expect(careNeedSourceActions(state, 'demo-case').some(a => a.id === hidden.id)).toBe(false);
    expect(JSON.stringify(analyzeAuthorizedScenario(state, state.careInterruptionScenarios[0]))).not.toContain(hidden.title);
    expect(state).toEqual(before);
  });

  it('does not resurrect a hidden Core fact through its otherwise visible legacy Action', () => {
    const state = scenarioState(); const need = state.careNeeds[1]; need.sharingScope = 'AUTHOR_ONLY'; need.participantRefs = [worker];
    state.careNeeds[0].legacySourceActionId = 'missing';
    expect(careNeedSourceActions(state, 'demo-case').some(a => a.id === need.id || a.id === need.legacySourceActionId)).toBe(false);
    expect(authorizedScenarioInput(state, 'demo-case').actions.some(a => a.id === need.legacySourceActionId)).toBe(false);
  });

  it('rejects cross-case and unreadable linked-source legacy Actions', () => {
    const state = scenarioState(); state.careNeeds[0].legacySourceActionId = 'missing';
    state.actions.push({ ...state.actions[0], id: 'foreign', caseId: 'other-case', linkedQuestionId: '' });
    state.actions.push({ ...state.actions[0], id: 'broken-source', linkedQuestionId: 'nonexistent-question' });
    expect(careNeedSourceActions(state, 'demo-case').map(a => a.id)).not.toContain('foreign');
    expect(careNeedSourceActions(state, 'demo-case').map(a => a.id)).not.toContain('broken-source');
  });

  it('Provider recording, Scenario analysis and Backup Plan use the same authorized facts', () => {
    const state = scenarioState();
    const privateNeed = { ...state.careNeeds[1], id: 'private-extra', title: 'SECRET_EXTRA', sharingScope: 'AUTHOR_ONLY' as const, participantRefs: [family], legacySourceActionId: undefined };
    state.careNeeds.push(privateNeed);
    const scenario = state.careInterruptionScenarios[0]; const before = structuredClone(state);
    const page = analyzeAuthorizedScenario(state, scenario);
    const plan = deriveCareBackupPlan(authorizedScenarioInput(state, 'demo-case'), scenario);
    const recorded = recordCareContinuityAnalysis(state, scenario.id);
    expect(plan.affected).toEqual(page.affected);
    expect(recorded.careContinuityEvents.at(-2)?.counts).toEqual(page.coverage.counts);
    expect(JSON.stringify(page)).not.toContain('SECRET_EXTRA');
    expect(recorded.careNeeds).toEqual(state.careNeeds); expect(state).toEqual(before);
  });

  it('denies recording without read evidence and leaves every historical fact unchanged', () => {
    const state = scenarioState(); grant(state).capabilities = ['ACCESS_INVITE'];
    const before = structuredClone(state);
    expect(recordCareContinuityAnalysis(state, state.activeCareInterruptionScenarioId!)).toBe(state);
    expect(state).toEqual(before);
  });

  it('keeps original, pending and accepted fixed counts entirely Engine-derived', () => {
    const state = scenarioState(); const scenario = state.careInterruptionScenarios[0];
    const original = analyzeAuthorizedScenario(state, scenario);
    expect(original.coverage.counts).toEqual({ COVERED: 3, UNCONFIRMED: 3, UNCOVERED: 4, UNKNOWN: 3 });
    expect(original.temporalUncertain).toHaveLength(2);
    const pending = createScenarioBackupAction(state, { scenarioId: scenario.id, careNeedActionId: 'timeline-daily-breakfast', assignee: worker, responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00' });
    expect(analyzeAuthorizedScenario(pending, scenario).coverage.counts).toEqual({ COVERED: 3, UNCONFIRMED: 6, UNCOVERED: 1, UNKNOWN: 3 });
    const accepted = transitionCompetitionAction(selectDemoActor(pending, 'demo-case', worker, 'DAY_CARE'), pending.actions.at(-1)!.id, 'ACCEPTED');
    const familyView = selectDemoActor(accepted, 'demo-case', family, 'FAMILY');
    const result = analyzeAuthorizedScenario(familyView, scenario);
    expect(result.coverage.counts).toEqual({ COVERED: 6, UNCONFIRMED: 3, UNCOVERED: 1, UNKNOWN: 3 });
    expect(result.temporalUncertain).toHaveLength(2);
    expect(result).toEqual(analyzeScenarioTimeline(authorizedScenarioInput(familyView, 'demo-case'), scenario));
  });
});
