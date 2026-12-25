import { describe, expect, it } from 'vitest';
import { addCareUpdate, createInitialPrototypeState, demoActionOperationAvailability, prototypeActorCanViewActionHistory, selectDemoActor, transitionAction } from '../src/v2/state/prototypeState';
import { caseActivityForCurrentActor, currentActorCanViewAction, currentActorCanViewTimelineEntry } from '../src/v2/state/caseCollaborationSelectors';
import type { NewUpdateInput, PrototypeState } from '../src/v2/types/prototype';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const worker = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
const input: NewUpdateInput = {
  caseId: 'demo-case', actor: family, actorDisplayRole: 'FAMILY', purpose: '家庭共同照顧',
  kind: 'OBSERVATION', occurredDate: '2026-09-18', occurredTime: '09:00', content: '合成責任歷史來源', source: '合成來源',
  sharingScope: 'DIRECT_PARTICIPANTS', needsAction: true, assignee: worker, assigneeDisplayRole: 'DAY_CARE',
  responsibilityKind: 'COORDINATION', activityCategory: 'COORDINATION', careTime: { daypart: 'MORNING' },
  responseRequestedBy: '2026-09-19T17:00', dueAt: '2026-09-20T17:00'
};
function completed(kind: NewUpdateInput['kind'] = 'OBSERVATION') {
  let state = addCareUpdate(createInitialPrototypeState(), { ...structuredClone(input), kind });
  const id = state.actions.at(-1)!.id;
  state = selectDemoActor(state, 'demo-case', worker, 'DAY_CARE');
  for (const next of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const) state = transitionAction(state, id, next);
  expect(state.actions.at(-1)?.status).toBe('COMPLETED');
  return state;
}
function history(state: PrototypeState) {
  const id = state.actions.at(-1)?.id ?? state.actionStatusHistory.at(-1)!.actionId;
  return caseActivityForCurrentActor(state, 'demo-case').filter(item => item.sourceType === 'ACTION' && item.sourceId === id);
}
function denied(state: PrototypeState, actionId = state.actionStatusHistory.at(-1)!.actionId) {
  const before = structuredClone(state);
  expect(caseActivityForCurrentActor(state, 'demo-case').filter(item => item.sourceType === 'ACTION' && item.sourceId === actionId)).toEqual([]);
  for (const entry of state.actionStatusHistory.filter(h => h.actionId === actionId)) {
    expect(prototypeActorCanViewActionHistory(state, 'STATUS', entry.id)).toBe(false);
  }
  expect(state).toEqual(before);
}
const grant = (state: PrototypeState) => state.roleGrants.find(g => g.membershipId === worker.membershipId)!;

describe('current authority and exact responsibility history participation', () => {
  it('preserves all three completed-assignee history rows while leaving stored facts unchanged', () => {
    const state = completed(); const before = structuredClone(state);
    expect(currentActorCanViewTimelineEntry(state, state.timeline[0])).toBe(true);
    expect(state.actionStatusHistory).toHaveLength(3);
    expect(history(state)).toHaveLength(3);
    expect(history(state).map(item => item.linkedActionStatus)).toEqual(['COMPLETED', 'COMPLETED', 'COMPLETED']);
    expect(state).toEqual(before);
  });
  it.each(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const)('history read never restores %s operation', next => {
    const state = completed(); const id = state.actions.at(-1)!.id;
    expect(history(state)).toHaveLength(3);
    expect(currentActorCanViewAction(state, state.actions.at(-1)!)).toBe(false);
    expect(demoActionOperationAvailability(state, id, next).allowed).toBe(false);
    expect(transitionAction(state, id, next)).toBe(state);
  });
  const revocations: [string, (state: PrototypeState) => void][] = [
    ['source participants removed', s => { s.timeline[0].participantRefs = [family]; }],
    ['source AUTHOR_ONLY', s => { s.timeline[0].sharingScope = 'AUTHOR_ONLY'; grant(s).sharingScopes.push('AUTHOR_ONLY'); }],
    ['source FAMILY_ONLY', s => { s.timeline[0].sharingScope = 'FAMILY_ONLY'; grant(s).sharingScopes.push('FAMILY_ONLY'); }],
    ['RECORD_VIEW removed', s => { grant(s).capabilities = grant(s).capabilities.filter(c => c !== 'RECORD_VIEW'); }],
    ['RECORD scope removed', s => { grant(s).targetScopes = ['CASE']; }],
    ['sharing scope removed', s => { grant(s).sharingScopes = ['SHARED_CARE']; }],
    ['Grant removed', s => { s.roleGrants = s.roleGrants.filter(g => g.membershipId !== worker.membershipId); }],
    ['Grant expired', s => { grant(s).validUntil = '2026-09-17'; }],
    ['Grant not started', s => { grant(s).startsAt = '2026-09-19'; }],
    ['Membership revoked', s => { s.memberships.find(m => m.id === worker.membershipId)!.status = 'REVOKED'; }],
    ['Membership suspended', s => { s.memberships.find(m => m.id === worker.membershipId)!.status = 'SUSPENDED'; }],
    ['Membership expired', s => { s.memberships.find(m => m.id === worker.membershipId)!.validUntil = '2026-09-17'; }],
    ['Identity unverified', s => { s.identities.find(i => i.id === worker.identityId)!.verificationStatus = 'DECLARED'; }],
    ['account switched', s => { s.currentAccountId = 'unrelated-account'; }]
  ];
  it.each(revocations)('hides history after %s without changing any historical data', (_name, change) => {
    const state = completed(); change(state); denied(state);
  });
  it('does not stitch source and history scope proof across Grants', () => {
    const state = completed(); state.timeline[0].sharingScope = 'SHARED_CARE';
    const original = grant(state); const other = { ...structuredClone(original), id: 'history-only', sharingScopes: ['DIRECT_PARTICIPANTS' as const] };
    original.sharingScopes = ['SHARED_CARE']; state.roleGrants.push(other); denied(state);
  });
  it('does not let the same Identity rejoin under a new Membership and inherit old history', () => {
    const state = completed(); const old = state.memberships.find(m => m.id === worker.membershipId)!;
    old.status = 'REVOKED';
    const replacement = { ...structuredClone(old), id: 'replacement-membership', status: 'ACTIVE' as const };
    state.memberships.push(replacement); state.roleGrants.push({ ...structuredClone(grant(state)), id: 'replacement-grant', membershipId: replacement.id });
    const participant = { ...worker, membershipId: replacement.id };
    state.timeline[0].participantRefs!.push(participant);
    const viewing = selectDemoActor(state, 'demo-case', participant, 'DAY_CARE');
    expect(currentActorCanViewTimelineEntry(viewing, viewing.timeline[0])).toBe(true);
    denied(viewing);
  });
  it('does not give an unrelated same-case member history even when they can read the source', () => {
    const state = completed(); state.timeline[0].participantRefs!.push(nurse);
    const viewing = selectDemoActor(state, 'demo-case', nurse, 'NURSE');
    expect(currentActorCanViewTimelineEntry(viewing, viewing.timeline[0])).toBe(true); denied(viewing);
  });
  it('retains creator history and current-assignee operations on their existing legitimate paths', () => {
    const state = completed();
    expect(history(selectDemoActor(state, 'demo-case', family, 'FAMILY'))).toHaveLength(3);
    let pending = addCareUpdate(createInitialPrototypeState(), structuredClone(input)); const id = pending.actions.at(-1)!.id;
    pending = selectDemoActor(pending, 'demo-case', worker, 'DAY_CARE');
    expect(currentActorCanViewAction(pending, pending.actions.at(-1)!)).toBe(true);
    expect(demoActionOperationAvailability(pending, id, 'ACCEPTED').allowed).toBe(true);
    const accepted = transitionAction(pending, id, 'ACCEPTED');
    expect(history(accepted)).toHaveLength(1); expect(demoActionOperationAvailability(accepted, id, 'IN_PROGRESS').allowed).toBe(true);
  });
  it('does not require old write capabilities to read a completed history', () => {
    const state = completed(); grant(state).capabilities = ['RECORD_VIEW']; grant(state).targetScopes = ['RECORD'];
    expect(history(state)).toHaveLength(3);
    expect(demoActionOperationAvailability(state, state.actions.at(-1)!.id, 'ACCEPTED').allowed).toBe(false);
  });
  it('supports a currently authenticated cross-account participant without changing membership proof', () => {
    const state = completed(); state.identities.find(i => i.id === worker.identityId)!.accountId = 'worker-account';
    denied(state); state.currentAccountId = 'worker-account'; expect(history(state)).toHaveLength(3);
  });
  it('reads an exact ended-responsibility record without restoring the ended assignment', () => {
    const state = completed(); const action = state.actions.at(-1)!; const cycle = state.responsibilityCycles.at(-1)!;
    const endedAt = '2026-09-18T13:00:00Z';
    cycle.status = 'ENDED'; cycle.endedAt = endedAt; action.status = 'NEEDS_REASSIGNMENT';
    state.responsibilityHistory.push({ id: 'synthetic-ended-history', actionId: action.id, caseId: action.caseId,
      formerAssignee: structuredClone(worker), formerAssigneeName: '合成成員', formerAssigneeDisplayRole: 'DAY_CARE',
      previousStatus: 'IN_PROGRESS', endedAt, activitySequence: 999, reason: 'MEMBERSHIP_REVOKED', summary: '合成責任結束紀錄' });
    expect(prototypeActorCanViewActionHistory(state, 'RESPONSIBILITY', 'synthetic-ended-history')).toBe(true);
    expect(history(state)).toHaveLength(4);
    expect(demoActionOperationAvailability(state, action.id, 'ACCEPTED').allowed).toBe(false);
    state.responsibilityHistory.at(-1)!.endedAt = 'different-end';
    expect(prototypeActorCanViewActionHistory(state, 'RESPONSIBILITY', 'synthetic-ended-history')).toBe(false);
    state.responsibilityHistory.at(-1)!.endedAt = endedAt;
    state.memberships.find(m => m.id === worker.membershipId)!.status = 'REVOKED';
    expect(prototypeActorCanViewActionHistory(state, 'RESPONSIBILITY', 'synthetic-ended-history')).toBe(false);
  });
});

describe('fail-closed history links and metadata', () => {
  const malformed: [string, (state: PrototypeState) => void][] = [
    ['missing Action', s => { s.actions.pop(); }],
    ['duplicate Action', s => { s.actions.push(structuredClone(s.actions.at(-1)!)); }],
    ['cross-case Action', s => { s.actions.at(-1)!.caseId = 'other-case'; }],
    ['missing source', s => { s.timeline.shift(); }],
    ['duplicate source', s => { s.timeline.push(structuredClone(s.timeline[0])); }],
    ['cross-case source', s => { s.timeline[0].caseId = 'other-case'; }],
    ['missing cycle evidence', s => { s.responsibilityCycles = s.responsibilityCycles.filter(c => c.actionId !== s.actions.at(-1)!.id); }],
    ['duplicate cycle evidence', s => { s.responsibilityCycles.push(structuredClone(s.responsibilityCycles.at(-1)!)); }],
    ['cross-case cycle evidence', s => { s.responsibilityCycles.at(-1)!.caseId = 'other-case'; }],
    ['wrong historical Membership', s => { s.responsibilityCycles.at(-1)!.assignee.membershipId = 'other-membership'; }],
    ['wrong historical Identity', s => { s.responsibilityCycles.at(-1)!.assignee.identityId = 'other-identity'; }]
  ];
  it.each(malformed)('rejects %s instead of projecting historical details', (_name, change) => {
    const state = completed(); const id = state.actions.at(-1)!.id; change(state); denied(state, id);
  });
  it('rejects duplicate history IDs without hiding independent valid entries', () => {
    const state = completed(); const duplicate = structuredClone(state.actionStatusHistory[0]); state.actionStatusHistory.push(duplicate);
    expect(prototypeActorCanViewActionHistory(state, 'STATUS', duplicate.id)).toBe(false);
    expect(history(state)).toHaveLength(2);
  });
  it('rejects cross-case history rows even when the Action and source are readable', () => {
    const state = completed(); state.actionStatusHistory.forEach(h => { h.caseId = 'other-case'; });
    denied(state);
  });
  it('rejects missing or contradictory Question source linkage without metadata leakage', () => {
    const state = completed('QUESTION'); const id = state.actions.at(-1)!.id;
    state.actions.at(-1)!.sourceTimelineEntryId = 'question-skin';
    denied(state, id);
    expect(caseActivityForCurrentActor(state, 'demo-case').some(i => i.linkedActionId === id || i.linkedActionStatus === 'COMPLETED')).toBe(false);
    state.timeline[0].participantRefs = [family];
    const questionId = state.questions.at(-1)!.id;
    expect(caseActivityForCurrentActor(state, 'demo-case').some(i => i.linkedQuestionId === questionId)).toBe(false);
  });
  it('hides linked Question and Action metadata when the source is no longer readable', () => {
    const state = completed('QUESTION'); const id = state.actions.at(-1)!.id; const questionId = state.questions.at(-1)!.id;
    state.timeline[0].participantRefs = [family]; denied(state, id);
    const visible = JSON.stringify(caseActivityForCurrentActor(state, 'demo-case'));
    expect(visible).not.toContain(id); expect(visible).not.toContain(questionId); expect(visible).not.toContain(input.content);
  });
});
