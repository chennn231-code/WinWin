import { describe, expect, it } from 'vitest';
import { allowedUpdateAssignees, currentActorCanViewTimelineEntry } from '../src/v2/state/caseCollaborationSelectors';
import { addCareUpdate, createInitialPrototypeState, selectDemoActor, submitPrototypeCareUpdate, transitionAction, type CareUpdateFormContext } from '../src/v2/state/prototypeState';
import type { NewUpdateInput, PrototypeState } from '../src/v2/types/prototype';

const creator = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const recipient = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const context: CareUpdateFormContext = { accountId: 'demo-account', caseId: 'demo-case', actor: creator, purpose: '家庭共同照顧' };
const input: NewUpdateInput = {
  caseId: 'demo-case', actor: creator, actorDisplayRole: 'FAMILY', purpose: context.purpose,
  kind: 'QUESTION', occurredDate: '2026-09-18', occurredTime: '09:00', content: '合成測試：請協助確認照顧事項', source: '合成測試來源',
  sharingScope: 'DIRECT_PARTICIPANTS', needsAction: true, assignee: recipient, assigneeDisplayRole: 'DAY_CARE',
  responsibilityKind: 'COORDINATION', activityCategory: 'COORDINATION', careTime: { daypart: 'MORNING' },
  temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-20' }, responseRequestedBy: '2026-09-19T17:00', dueAt: '2026-09-20T17:00'
};
const targetMembership = (s: PrototypeState) => s.memberships.find(m => m.id === recipient.membershipId)!;
const targetGrant = (s: PrototypeState) => s.roleGrants.find(g => g.membershipId === recipient.membershipId)!;
const creatorGrant = (s: PrototypeState) => s.roleGrants.find(g => g.membershipId === creator.membershipId)!;
const targetIdentity = (s: PrototypeState) => s.identities.find(i => i.id === recipient.identityId)!;
const candidates = (s: PrototypeState) => allowedUpdateAssignees(s, input.caseId, input.sharingScope);
const hasRecipient = (s: PrototypeState) => candidates(s).some(c => c.participant.identityId === recipient.identityId && c.participant.membershipId === recipient.membershipId);
function assertRejected(s: PrototypeState, command = input) {
  const snapshot = structuredClone(s);
  const result = submitPrototypeCareUpdate(s, command, context);
  expect(result.result.ok).toBe(false);
  expect(result.state).toBe(s);
  expect(addCareUpdate(s, command)).toBe(s);
  // No Timeline, Question, Action, cycle, grant, or history is partially written.
  expect(s).toEqual(snapshot);
}
function invited() {
  const before = createInitialPrototypeState();
  const result = submitPrototypeCareUpdate(before, input, context);
  expect(result.result.ok).toBe(true);
  return result.state;
}
function asRecipient(s: PrototypeState) {
  return selectDemoActor({ ...s, currentAccountId: targetIdentity(s).accountId }, input.caseId, recipient, 'DAY_CARE');
}

const invalidTargets: [string, (s: PrototypeState) => void][] = [
  ['revoked Membership', s => { targetMembership(s).status = 'REVOKED'; }],
  ['suspended Membership', s => { targetMembership(s).status = 'SUSPENDED'; }],
  ['expired Membership status', s => { targetMembership(s).status = 'EXPIRED'; }],
  ['expired Membership time', s => { targetMembership(s).validUntil = '2026-09-17'; }],
  ['Membership not yet started', s => { targetMembership(s).status = 'WAITING_START'; }],
  ['removed Grant', s => { s.roleGrants = s.roleGrants.filter(g => g.membershipId !== recipient.membershipId); }],
  ['Grant not yet started', s => { targetGrant(s).startsAt = '2026-09-19'; }],
  ['expired Grant', s => { targetGrant(s).validUntil = '2026-09-17'; }],
  ['missing ACTION_ACCEPT', s => { targetGrant(s).capabilities = targetGrant(s).capabilities.filter(c => c !== 'ACTION_ACCEPT'); }],
  ['missing RECORD_VIEW', s => { targetGrant(s).capabilities = targetGrant(s).capabilities.filter(c => c !== 'RECORD_VIEW'); }],
  ['CASE-only target scope', s => { targetGrant(s).targetScopes = ['CASE']; }],
  ['unverified Identity', s => { targetIdentity(s).verificationStatus = 'DECLARED'; }],
  ['Membership in another case', s => { targetMembership(s).caseId = 'sun-case'; }],
  ['Membership for another Identity', s => { targetMembership(s).identityId = creator.identityId; }],
  ['incompatible sharing scope', s => { targetGrant(s).sharingScopes = ['SHARED_CARE']; }],
  ['stale ACTIVE member card', s => { targetMembership(s).status = 'REVOKED'; s.members.find(m => m.participant.membershipId === recipient.membershipId)!.status = 'ACTIVE'; }]
];

describe('complete invitation eligibility and atomic submission', () => {
  it('projects only minimal eligible names and preserves a normal pending invitation', () => {
    const state = createInitialPrototypeState();
    expect(hasRecipient(state)).toBe(true);
    const candidate = candidates(state).find(c => c.participant.membershipId === recipient.membershipId)!;
    expect(Object.keys(candidate).sort()).toEqual(['displayName', 'displayRole', 'participant']);
    const result = submitPrototypeCareUpdate(state, input, context);
    expect(result.result.ok).toBe(true);
    expect(result.state.timeline[0].participantRefs).toEqual([creator, recipient]);
    expect(result.state.questions.at(-1)?.status).toBe('OPEN');
    expect(result.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
    expect(result.state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(result.state.roleGrants).toEqual(state.roleGrants);
    expect(result.state.memberships).toEqual(state.memberships);
  });

  it.each(invalidTargets)('hides and atomically rejects %s', (_name, invalidate) => {
    const state = createInitialPrototypeState(); invalidate(state);
    expect(hasRecipient(state)).toBe(false);
    assertRejected(state);
  });

  it.each(['ACTION_CREATE', 'ACTION_ASSIGN', 'RECORD_VIEW'])('does not expose names or create an invitation when creator lacks %s', capability => {
    const state = createInitialPrototypeState();
    creatorGrant(state).capabilities = creatorGrant(state).capabilities.filter(c => c !== capability);
    expect(candidates(state)).toEqual([]); assertRejected(state);
  });

  it('does not require ACCESS_INVITE or target CASE scope', () => {
    const state = createInitialPrototypeState();
    creatorGrant(state).capabilities = creatorGrant(state).capabilities.filter(c => c !== 'ACCESS_INVITE');
    targetGrant(state).targetScopes = ['RECORD'];
    targetGrant(state).capabilities = ['RECORD_VIEW', 'ACTION_ACCEPT'];
    expect(hasRecipient(state)).toBe(true);
    const saved = submitPrototypeCareUpdate(state, input, context);
    expect(saved.result.ok).toBe(true);
    const accepted = transitionAction(asRecipient(saved.state), saved.state.actions.at(-1)!.id, 'ACCEPTED');
    expect(accepted.actions.at(-1)?.status).toBe('ACCEPTED');
    expect(accepted.roleGrants).toEqual(state.roleGrants);
  });

  it('supports a valid collaborator on a different account without changing the caller account', () => {
    const state = createInitialPrototypeState(); targetIdentity(state).accountId = 'synthetic-other-account';
    expect(hasRecipient(state)).toBe(true);
    const saved = submitPrototypeCareUpdate(state, input, context);
    expect(saved.result.ok).toBe(true); expect(saved.state.currentAccountId).toBe(context.accountId);
    expect(transitionAction(selectDemoActor(saved.state, input.caseId, recipient, 'DAY_CARE'), saved.state.actions.at(-1)!.id, 'ACCEPTED')).toMatchObject({ actions: saved.state.actions });
    expect(transitionAction(asRecipient(saved.state), saved.state.actions.at(-1)!.id, 'ACCEPTED').actions.at(-1)?.status).toBe('ACCEPTED');
  });

  it('does not stitch target read and accept capabilities across Grants', () => {
    const state = createInitialPrototypeState(); const grant = targetGrant(state);
    state.roleGrants.push({ ...structuredClone(grant), id: 'synthetic-read-grant', capabilities: ['RECORD_VIEW'] });
    grant.capabilities = ['ACTION_ACCEPT'];
    expect(hasRecipient(state)).toBe(false); assertRejected(state);
  });

  it('does not stitch creator write/create/assign/read across Grants', () => {
    const state = createInitialPrototypeState(); const grant = creatorGrant(state);
    state.roleGrants.push({ ...structuredClone(grant), id: 'synthetic-create-grant', capabilities: ['ACTION_CREATE', 'ACTION_ASSIGN', 'RECORD_VIEW'] });
    grant.capabilities = ['CARE_UPDATE_CREATE', 'RECORD_VIEW'];
    expect(candidates(state)).toEqual([]); assertRejected(state);
  });

  it('does not borrow proof from another Membership or Identity', () => {
    const state = createInitialPrototypeState(); targetGrant(state).capabilities = ['ACTION_ACCEPT'];
    const identity = { ...structuredClone(targetIdentity(state)), id: 'synthetic-other-identity' };
    state.identities.push(identity);
    state.memberships.push({ ...structuredClone(targetMembership(state)), id: 'synthetic-other-membership', identityId: identity.id });
    state.roleGrants.push({ ...structuredClone(targetGrant(state)), id: 'synthetic-other-read', membershipId: 'synthetic-other-membership', capabilities: ['RECORD_VIEW'] });
    expect(hasRecipient(state)).toBe(false); assertRejected(state);
  });

  it('does not stitch creator proof even if two malformed Grants reuse an ID', () => {
    const state = createInitialPrototypeState(); const grant = creatorGrant(state);
    state.roleGrants.push({ ...structuredClone(grant), capabilities: ['ACTION_CREATE', 'ACTION_ASSIGN', 'RECORD_VIEW'] });
    grant.capabilities = ['CARE_UPDATE_CREATE', 'RECORD_VIEW'];
    expect(candidates(state)).toEqual([]); assertRejected(state);
  });

  it('rejects sharing that excludes the professional recipient instead of broadening it', () => {
    const state = createInitialPrototypeState(); targetGrant(state).sharingScopes.push('FAMILY_ONLY');
    const command = { ...input, sharingScope: 'FAMILY_ONLY' as const };
    expect(allowedUpdateAssignees(state, input.caseId, command.sharingScope).some(c => c.participant.membershipId === recipient.membershipId)).toBe(false);
    assertRejected(state, command); expect(command.sharingScope).toBe('FAMILY_ONLY');
  });

  it.each(['SHARED_CARE', 'DIRECT_PARTICIPANTS'] as const)('preserves a legal %s invitation', sharingScope => {
    const state = createInitialPrototypeState();
    expect(submitPrototypeCareUpdate(state, { ...input, sharingScope }, context).result.ok).toBe(true);
  });

  it('revalidates latest state after selection and rejects the whole Question/invitation', () => {
    const state = createInitialPrototypeState(); const picked = candidates(state).find(c => c.participant.membershipId === recipient.membershipId)!;
    const latest = structuredClone(state); targetMembership(latest).status = 'REVOKED';
    assertRejected(latest, { ...input, assignee: picked.participant });
  });

  it('still saves a non-invitation and ignores canceled recipient fields (S2-C1)', () => {
    const state = createInitialPrototypeState(); targetMembership(state).status = 'REVOKED';
    const result = submitPrototypeCareUpdate(state, { ...input, needsAction: false }, context);
    expect(result.result.ok).toBe(true); expect(result.state.timeline[0].participantRefs).toEqual([creator]);
    expect(result.state.actions).toEqual(state.actions); expect(result.state.responsibilityCycles).toEqual(state.responsibilityCycles);
    expect(result.state.roleGrants).toEqual(state.roleGrants); expect(result.state.questions.at(-1)?.status).toBe('OPEN');
    expect(currentActorCanViewTimelineEntry(asRecipient(result.state), result.state.timeline[0])).toBe(false);
  });
});

describe('acceptance requires current exact read and accept proof', () => {
  it.each(invalidTargets.filter(([name]) => name !== 'stale ACTIVE member card'))('rejects acceptance after %s without changing history', (_name, invalidate) => {
    const state = invited(); invalidate(state); const receiver = asRecipient(state); const snapshot = structuredClone(receiver);
    expect(transitionAction(receiver, receiver.actions.at(-1)!.id, 'ACCEPTED')).toBe(receiver);
    expect(receiver).toEqual(snapshot);
  });

  it('preserves exact assignee, responsibility cycle and transition requirements', () => {
    const state = invited(); const actionId = state.actions.at(-1)!.id;
    expect(transitionAction(state, actionId, 'ACCEPTED')).toBe(state);
    const receiver = asRecipient(state);
    const wrongCase = structuredClone(receiver); wrongCase.responsibilityCycles.at(-1)!.caseId = 'sun-case';
    expect(transitionAction(wrongCase, actionId, 'ACCEPTED')).toBe(wrongCase);
    const wrongMembership = structuredClone(receiver); wrongMembership.responsibilityCycles.at(-1)!.assignee.membershipId = 'other-membership';
    expect(transitionAction(wrongMembership, actionId, 'ACCEPTED')).toBe(wrongMembership);
    expect(transitionAction(receiver, actionId, 'COMPLETED')).toBe(receiver);
    const accepted = transitionAction(receiver, actionId, 'ACCEPTED');
    expect(accepted.actions.at(-1)?.status).toBe('ACCEPTED'); expect(accepted.questions.at(-1)?.status).toBe('OPEN');
    expect(accepted.responsibilityCycles.at(-1)?.status).toBe('ACCEPTED');
    expect(transitionAction(accepted, actionId, 'ACCEPTED')).toBe(accepted);
  });

  it('rejects a source no longer readable even when accept and read capabilities remain', () => {
    const state = invited(); state.timeline[0].sharingScope = 'AUTHOR_ONLY';
    targetGrant(state).sharingScopes.push('AUTHOR_ONLY');
    const receiver = asRecipient(state);
    expect(transitionAction(receiver, receiver.actions.at(-1)!.id, 'ACCEPTED')).toBe(receiver);
  });

  it('does not use another Grant to satisfy missing acceptance read evidence', () => {
    const state = invited(); const grant = targetGrant(state);
    state.roleGrants.push({ ...structuredClone(grant), id: 'synthetic-separate-read', capabilities: ['RECORD_VIEW'] });
    grant.capabilities = ['ACTION_ACCEPT']; const receiver = asRecipient(state);
    expect(transitionAction(receiver, receiver.actions.at(-1)!.id, 'ACCEPTED')).toBe(receiver);
  });
});
