import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
declare const process: { env: Record<string, string | undefined> };
type Label = 'a' | 'b' | 'c';
const identity = (label: Label) => `b2000000-0000-4000-8000-00000000000${{ a: 1, b: 2, c: 3 }[label]}`;
const caseId = 'c5000000-0000-4000-8000-000000000001';
const terms = JSON.parse(process.env.INVITATION_PROPOSAL_TERMS!);
const key = crypto.randomUUID();
const client = () => createClient(process.env.SLICE1B_SUPABASE_URL!, process.env.SLICE1B_ANON_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function login(label: Label) {
  const value = client();
  expect((await value.auth.signInWithPassword({ email: `slice1b-${label}@example.invalid`, password: process.env.SLICE1B_PASSWORD! })).error).toBeNull();
  return value;
}
const args = () => ({ p_selected_identity_id: identity('a'), p_case_id: caseId, p_recipient_identity_id: identity('c'), p_terms: terms, p_idempotency_key: key });
describe.sequential('real recipient-bound invitation proposal, no participation', () => {
  let proposal: { invitation_id: string; proposed_at: string; terms_hash: string; proposal_hash: string };
  it('unauthenticated, missing permission, cross-Case, impersonation and unverified selectors deny', async () => {
    expect((await client().rpc('winwin_propose_invitation', args())).error).not.toBeNull();
    const a = await login('a'), b = await login('b'), c = await login('c');
    for (const [value, input] of [[b, args()], [b, { ...args(), p_selected_identity_id: identity('b') }],
      [c, { ...args(), p_selected_identity_id: identity('c') }],
      [a, { ...args(), p_case_id: '00000000-0000-4000-8000-000000000001' }]] as const)
      expect((await value.rpc('winwin_propose_invitation', input)).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    expect((await a.rpc('winwin_propose_invitation', { ...args(), p_recipient_identity_id: 'unverified@example.invalid' })).error).not.toBeNull();
    expect((await a.rpc('winwin_propose_invitation', { ...args(), p_email: 'unverified@example.invalid' })).error).not.toBeNull();
    for (const value of [a, b, c]) await value.auth.signOut();
  });
  it('two authenticated sessions submit concurrently and return one identical server proposal', async () => {
    const a = await login('a'), second = await login('a'), before = Date.now();
    const responses = await Promise.all([a.rpc('winwin_propose_invitation', args()), second.rpc('winwin_propose_invitation', args())]);
    for (const response of responses) expect(response.error).toBeNull();
    expect(responses[0].data).toEqual(responses[1].data);
    proposal = responses[0].data[0];
    expect(Date.parse(proposal.proposed_at)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(proposal.proposed_at)).toBeLessThanOrEqual(Date.now() + 1000);
    expect(proposal.terms_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(proposal.proposal_hash).toMatch(/^[0-9a-f]{64}$/);
    await a.auth.signOut(); await second.auth.signOut();
    const fresh = await login('a');
    expect((await fresh.rpc('winwin_propose_invitation', args())).data?.[0]).toEqual(proposal);
    expect((await fresh.rpc('winwin_propose_invitation', { ...args(), p_terms: { ...terms, purpose: 'Changed payload' } })).error?.message).toBe('WINWIN_CONFLICT');
    await fresh.auth.signOut();
    const unauthorized = await login('b');
    expect((await unauthorized.rpc('winwin_propose_invitation', args())).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    expect((await unauthorized.rpc('winwin_propose_invitation', { ...args(), p_selected_identity_id: identity('b') })).error?.message)
      .toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    await unauthorized.auth.signOut();
  });
  it('unsupported profile, modified expansion, malformed validity and missing expiration deny', async () => {
    const a = await login('a');
    for (const patch of [{ profile_version: 2 }, { expansion_hash: 'fake' }, { valid_until: terms.valid_from },
      { expires_at: null }, { relationship_type: 'SELF' }, { purpose: '' }])
      expect((await a.rpc('winwin_propose_invitation', { ...args(), p_terms: { ...terms, ...patch }, p_idempotency_key: crypto.randomUUID() })).error?.message)
        .toBe('WINWIN_INVALID_INVITATION_TERMS');
    await a.auth.signOut();
  });
  it('only exact recipient reads minimal persisted disclosure; spoofing and other accounts deny', async () => {
    const c = await login('c');
    const response = await c.rpc('winwin_get_invitation_proposal', { p_selected_identity_id: identity('c'), p_invitation_id: proposal.invitation_id });
    expect(response.error).toBeNull();
    expect(Object.keys(response.data).sort()).toEqual(['case_id', 'invitation_id', 'inviter_display_name', 'inviter_identity_id', 'proposal_hash', 'proposed_at', 'read_surface_disclosure', 'terms']);
    expect(response.data).toMatchObject({ invitation_id: proposal.invitation_id, case_id: caseId,
      inviter_identity_id: identity('a'), proposal_hash: proposal.proposal_hash });
    expect(response.data).not.toHaveProperty('proposer_membership_id');
    expect(response.data.terms).toMatchObject({ recipient_identity_id: identity('c'), case_id: caseId, terms_hash: proposal.terms_hash, profile_id: 'BASIC_COLLABORATOR', profile_version: 1 });
    expect(response.data.read_surface_disclosure).toContain('Not assigned-only');
    for (const label of ['a', 'b'] as const) {
      const value = await login(label);
      for (const selected of [identity(label), identity('c')])
        expect((await value.rpc('winwin_get_invitation_proposal', { p_selected_identity_id: selected, p_invitation_id: proposal.invitation_id })).error?.message)
          .toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
      await value.auth.signOut();
    }
    await c.auth.signOut();
    const fresh = await login('c');
    expect((await fresh.rpc('winwin_get_invitation_proposal', { p_selected_identity_id: identity('c'), p_invitation_id: proposal.invitation_id })).data).toEqual(response.data);
    await fresh.auth.signOut();
  });
  it('proposal does not unlock shared records, other Actions/history, protected metadata or audit', async () => {
    const a = await login('a'), c = await login('c');
    const selected = { p_selected_identity_id: identity('c'), p_case_id: caseId };
    expect((await a.rpc('winwin_list_care_updates', { ...selected, p_selected_identity_id: identity('a') })).data).toHaveLength(1);
    expect((await c.rpc('winwin_list_care_updates', selected)).data).toEqual([]);
    const actions = await a.rpc('winwin_list_actions', { ...selected, p_selected_identity_id: identity('a') });
    expect(actions.data).toHaveLength(1);
    expect((await c.rpc('winwin_list_actions', selected)).data).toEqual([]);
    expect((await c.rpc('winwin_list_action_responsibility_history', { ...selected, p_action_id: actions.data[0].action_id })).data).toEqual([]);
    const contexts = await c.rpc('winwin_list_authorized_case_contexts');
    expect(contexts.data.some((row: { case_id: string }) => row.case_id === caseId)).toBe(false);
    for (const table of ['winwin_invitation_proposals', 'winwin_cases', 'winwin_grants', 'winwin_action_audit_proofs'])
      expect((await c.from(table).select('*')).error).not.toBeNull();
    expect((await a.from('winwin_invitation_proposals').update({ terms: {} }).eq('invitation_id', proposal.invitation_id)).error).not.toBeNull();
    await a.auth.signOut(); await c.auth.signOut();
  });
});
