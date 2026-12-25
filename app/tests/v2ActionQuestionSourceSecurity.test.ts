import { describe, expect, it } from 'vitest';
import { addCareUpdate, assignPrototypeAction, createInitialPrototypeState, demoActionOperationAvailability, demoQuestionOperationAvailability, prototypeBackupInvitationAllowed, resolveQuestion, selectDemoActor, transitionAction } from '../src/v2/state/prototypeState';
import { caseActivityForCurrentActor, currentActorCanViewAction, currentActorCanViewQuestion } from '../src/v2/state/caseCollaborationSelectors';
import type { NewUpdateInput, PrototypeState, SharingScope } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const worker = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const input: NewUpdateInput = {
  caseId: 'demo-case', actor: family, actorDisplayRole: 'FAMILY', purpose: '家庭共同照顧',
  kind: 'OBSERVATION', occurredDate: '2026-09-18', occurredTime: '09:00', content: '合成來源隱私測試', source: '合成來源',
  sharingScope: 'DIRECT_PARTICIPANTS', needsAction: true, assignee: worker, assigneeDisplayRole: 'DAY_CARE',
  responsibilityKind: 'COORDINATION', activityCategory: 'COORDINATION', careTime: { daypart: 'MORNING' },
  responseRequestedBy: '2026-09-19T17:00', dueAt: '2026-09-20T17:00'
};
function invite(kind: NewUpdateInput['kind'] = 'OBSERVATION') {
  const state = addCareUpdate(createInitialPrototypeState(), { ...input, kind });
  expect(state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
  return state;
}
function asWorker(state: PrototypeState) { return selectDemoActor(state, 'demo-case', worker, 'DAY_CARE'); }
function assertActionDenied(state: PrototypeState, next: 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' = 'ACCEPTED') {
  const action = state.actions.at(-1)!; const before = structuredClone(state);
  expect(currentActorCanViewAction(state, action)).toBe(false);
  expect(demoActionOperationAvailability(state, action.id, next).allowed).toBe(false);
  expect(transitionAction(state, action.id, next)).toBe(state);
  expect(caseActivityForCurrentActor(state, action.caseId).some(item => item.linkedActionId === action.id)).toBe(false);
  expect(state).toEqual(before);
}
describe('ordinary Action recorded source privacy', () => {
  it('records the actual update source and preserves the normal lifecycle without resolving a Question', () => {
    let state = invite(); const action = state.actions.at(-1)!;
    expect(action.sourceTimelineEntryId).toBe(state.timeline[0].id);
    const questions = structuredClone(state.questions);
    state = asWorker(state);
    expect(currentActorCanViewAction(state, action)).toBe(true);
    for (const next of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const) state = transitionAction(state, action.id, next);
    expect(state.actions.at(-1)?.status).toBe('COMPLETED'); expect(state.actionStatusHistory).toHaveLength(3);
    expect(state.questions).toEqual(questions);
  });
  it.each(['SHARED_CARE', 'FAMILY_ONLY', 'AUTHOR_ONLY', 'DIRECT_PARTICIPANTS'] as SharingScope[])('enforces the current %s source policy', scope => {
    let state = asWorker(invite()); const source = state.timeline[0]; source.sharingScope = scope;
    source.participantRefs = [family];
    if (scope === 'SHARED_CARE') expect(currentActorCanViewAction(state, state.actions.at(-1)!)).toBe(true);
    else assertActionDenied(state);
  });
  it.each(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const)('rejects %s after source scope revocation without changing history', next => {
    let state = asWorker(invite()); const id = state.actions.at(-1)!.id;
    if (next !== 'ACCEPTED') state = transitionAction(state, id, 'ACCEPTED');
    if (next === 'COMPLETED') state = transitionAction(state, id, 'IN_PROGRESS');
    state.roleGrants.find(g => g.membershipId === worker.membershipId)!.sharingScopes = ['SHARED_CARE'];
    assertActionDenied(state, next);
  });
  it.each(['missing', 'duplicate', 'cross-case', 'conflicting-question'])('fails closed for %s source linkage', mode => {
    const state = asWorker(invite(mode === 'conflicting-question' ? 'QUESTION' : 'OBSERVATION'));
    const source = state.timeline[0];
    if (mode === 'missing') state.timeline = state.timeline.filter(t => t.id !== source.id);
    if (mode === 'duplicate') state.timeline.push(structuredClone(source));
    if (mode === 'cross-case') source.caseId = 'sun-case';
    if (mode === 'conflicting-question') state.actions.at(-1)!.sourceTimelineEntryId = 'question-skin';
    assertActionDenied(state);
  });
  it('requires an explicit shared read path for legacy unlinked Actions without rewriting them', () => {
    const state = createInitialPrototypeState(); const action = state.actions.find(a => !a.linkedQuestionId && !a.backupForActionId && !a.backupForCareNeedId)!;
    const before = structuredClone(action);
    state.roleGrants.find(g => g.membershipId === family.membershipId)!.sharingScopes = ['DIRECT_PARTICIPANTS'];
    expect(currentActorCanViewAction(state, action)).toBe(false); expect(action).toEqual(before);
  });
  it('does not bypass an ordinary recorded source through a legacy backup reference', () => {
    const state = invite(); const action = state.actions.at(-1)!;
    state.timeline[0].participantRefs = [family];
    expect(prototypeBackupInvitationAllowed(state, { caseId: action.caseId, sourceId: action.id, actor: family, assignee: worker })).toBe(false);
    const before = structuredClone(state);
    expect(assignPrototypeAction(state, { ...action, id: 'derived-private-backup', sourceTimelineEntryId: undefined, backupForActionId: action.id }, worker)).toBe(state);
    expect(state).toEqual(before);
  });
  it('rejects creating an Action with an unreadable recorded source atomically', () => {
    const state = invite(); state.timeline[0].participantRefs = [family];
    const before = structuredClone(state);
    expect(assignPrototypeAction(state, { ...state.actions.at(-1)!, id: 'invalid-new-action' }, worker)).toBe(state);
    expect(state).toEqual(before);
  });
  it('retains legal cross-account RECORD-only access without granting CASE authority', () => {
    const state = invite(); const identity = state.identities.find(i => i.id === worker.identityId)!;
    identity.accountId = 'synthetic-worker-account';
    state.roleGrants.find(g => g.membershipId === worker.membershipId)!.targetScopes = ['RECORD'];
    const viewing = asWorker({ ...state, currentAccountId: identity.accountId });
    expect(currentActorCanViewAction(viewing, viewing.actions.at(-1)!)).toBe(true);
    expect(transitionAction(viewing, viewing.actions.at(-1)!.id, 'ACCEPTED')).not.toBe(viewing);
    assertActionDenied(asWorker({ ...state, currentAccountId: 'incorrect-account' }));
  });
});

describe('Question read and resolve share one complete source authorization path', () => {
  it.each(['SHARED_CARE', 'FAMILY_ONLY', 'AUTHOR_ONLY', 'DIRECT_PARTICIPANTS'] as SharingScope[])('resolves a legitimately readable %s source', scope => {
    const state = invite('QUESTION'); const source = state.timeline[0]; source.sharingScope = scope;
    state.roleGrants.find(g => g.membershipId === family.membershipId)!.sharingScopes.push(scope);
    const question = state.questions.at(-1)!;
    expect(currentActorCanViewQuestion(state, question)).toBe(true);
    expect(demoQuestionOperationAvailability(state, question.id).allowed).toBe(true);
    expect(resolveQuestion(state, question.id).questions.at(-1)?.status).toBe('RESOLVED');
  });
  it.each(['FAMILY_ONLY', 'AUTHOR_ONLY', 'DIRECT_PARTICIPANTS'] as SharingScope[])('does not resolve %s using relationship/participation alone', scope => {
    const state = invite('QUESTION'); state.timeline[0].sharingScope = scope;
    const grant = state.roleGrants.find(g => g.membershipId === family.membershipId)!;
    grant.capabilities = grant.capabilities.filter(c => c !== 'RECORD_VIEW'); grant.sharingScopes.push(scope);
    const question = state.questions.at(-1)!; const before = structuredClone(state);
    expect(currentActorCanViewQuestion(state, question)).toBe(false);
    expect(demoQuestionOperationAvailability(state, question.id).allowed).toBe(false);
    expect(resolveQuestion(state, question.id)).toBe(state); expect(state).toEqual(before);
  });
  it.each(['missing', 'duplicate-source', 'cross-case', 'duplicate-question', 'scope-revoked', 'split-grants', 'membership-revoked', 'grant-expired'])('rejects %s without partial writes or thrown ambiguity', mode => {
    const state = invite('QUESTION'); const question = state.questions.at(-1)!; const source = state.timeline[0];
    const grant = state.roleGrants.find(g => g.membershipId === family.membershipId)!;
    if (mode === 'missing') state.timeline = state.timeline.filter(t => t.id !== source.id);
    if (mode === 'duplicate-source') state.timeline.push(structuredClone(source));
    if (mode === 'cross-case') source.caseId = 'sun-case';
    if (mode === 'duplicate-question') state.questions.push(structuredClone(question));
    if (mode === 'scope-revoked') grant.sharingScopes = ['SHARED_CARE'];
    if (mode === 'split-grants') { state.roleGrants.push({ ...structuredClone(grant), id: 'split', capabilities: ['QUESTION_RESOLVE'] }); grant.capabilities = ['RECORD_VIEW']; }
    if (mode === 'membership-revoked') state.memberships.find(m => m.id === family.membershipId)!.status = 'REVOKED';
    if (mode === 'grant-expired') grant.validUntil = '2026-09-17';
    const before = structuredClone(state);
    expect(demoQuestionOperationAvailability(state, question.id).allowed).toBe(false);
    expect(resolveQuestion(state, question.id)).toBe(state); expect(state).toEqual(before);
  });
});
