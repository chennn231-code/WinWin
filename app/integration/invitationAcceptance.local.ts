import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
declare const process: { env: Record<string, string | undefined> };
const inputs = JSON.parse(process.env.INVITATION_ACCEPTANCE_INPUTS!);
const identity = (n: number) => `b2000000-0000-4000-8000-00000000000${n}`;
const client = () => createClient(process.env.SLICE1B_SUPABASE_URL!, process.env.SLICE1B_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
async function login(label = 'c') {
  const c = client();
  expect((await c.auth.signInWithPassword({ email: `slice1b-${label}@example.invalid`, password: process.env.SLICE1B_PASSWORD! })).error).toBeNull();
  return c;
}
describe.sequential('real Auth / PostgREST atomic acceptance', () => {
  it('requires exact account/Identity/Case and explicit original fingerprints', async () => {
    expect((await client().rpc('winwin_accept_invitation', inputs.same)).error).not.toBeNull();
    for (const label of ['a', 'b']) {
      const c = await login(label);
      for (const id of [identity(3), identity(label === 'a' ? 1 : 2)])
        expect((await c.rpc('winwin_accept_invitation', { ...inputs.same, p_selected_identity_id: id })).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
      await c.auth.signOut();
    }
    const c = await login();
    for (const patch of [{ p_terms_hash: 'changed' }, { p_proposal_hash: 'changed' }])
      expect((await c.rpc('winwin_accept_invitation', { ...inputs.same, ...patch })).error?.message).toBe('WINWIN_CONFLICT');
    expect((await c.rpc('winwin_accept_invitation', { ...inputs.same, p_case_id: inputs.reuse.p_case_id })).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    expect((await c.rpc('winwin_list_care_updates', { p_selected_identity_id: identity(3), p_case_id: inputs.same.p_case_id })).data).toEqual([]);
    await c.auth.signOut();
  });
  it('same invitation in two sessions forms exactly once and survives fresh login', async () => {
    const c = await login(), second = await login(), before = Date.now();
    const r = await Promise.all([c.rpc('winwin_accept_invitation', inputs.same), second.rpc('winwin_accept_invitation', inputs.same)]);
    for (const v of r) expect(v.error).toBeNull();
    expect(r[0].data).toEqual(r[1].data);
    expect(r[0].data[0]).toMatchObject({ invitation_id: inputs.same.p_invitation_id, membership_created: true, activation_deferred: false });
    expect(Date.parse(r[0].data[0].accepted_at)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(r[0].data[0].accepted_at)).toBeLessThanOrEqual(Date.now() + 1000);
    await c.auth.signOut(); await second.auth.signOut();
    const fresh = await login();
    expect((await fresh.rpc('winwin_accept_invitation', inputs.same)).data).toEqual(r[0].data);
    expect((await fresh.rpc('winwin_list_care_updates', { p_selected_identity_id: identity(3), p_case_id: inputs.same.p_case_id })).data).toHaveLength(1);
    for (const table of ['winwin_invitation_acceptances', 'winwin_invitation_formations', 'winwin_invitation_membership_issuances']) {
      expect((await fresh.from(table).select('*')).error).not.toBeNull();
      expect((await fresh.from(table).insert({})).error).not.toBeNull();
    }
    expect((await fresh.rpc('winwin_propose_invitation', { p_selected_identity_id: identity(3), p_case_id: inputs.same.p_case_id,
      p_recipient_identity_id: identity(2), p_terms: {}, p_idempotency_key: crypto.randomUUID() })).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    await fresh.auth.signOut();
  });
  it('reuses valid active Member without replacing it', async () => {
    const c = await login();
    const r = await c.rpc('winwin_accept_invitation', inputs.reuse);
    expect(r.error).toBeNull(); expect(r.data[0].membership_created).toBe(false);
    await c.auth.signOut();
  });
  it('different contexts racing share one fresh Member generation', async () => {
    const c = await login(), d = await login();
    const r = await Promise.all([c.rpc('winwin_accept_invitation', inputs['different-a']), d.rpc('winwin_accept_invitation', inputs['different-b'])]);
    for (const v of r) expect(v.error).toBeNull();
    expect(r[0].data[0].membership_id).toBe(r[1].data[0].membership_id);
    expect(r[0].data[0].relationship_id).not.toBe(r[1].data[0].relationship_id);
    expect(r.map(v => v.data[0].membership_created).sort()).toEqual([false, true]);
    await c.auth.signOut(); await d.auth.signOut();
  });
  it('overlapping equivalent contexts race: one formation, one conflict despite different expiration', async () => {
    const c = await login(), d = await login();
    const r = await Promise.all([c.rpc('winwin_accept_invitation', inputs['collision-a']), d.rpc('winwin_accept_invitation', inputs['collision-b'])]);
    expect(r.filter(v => v.error === null)).toHaveLength(1);
    expect(r.find(v => v.error)?.error?.message).toBe('WINWIN_FORMATION_CONFLICT');
    await c.auth.signOut(); await d.auth.signOut();
  });
  it('legacy, unresolved pending and incompatible Member periods fail closed', async () => {
    const c = await login();
    for (const [label, message] of [['legacy', 'WINWIN_FORMATION_CONFLICT'], ['pending', 'WINWIN_PENDING_MEMBERSHIP_CONFLICT'], ['bounded', 'WINWIN_MEMBERSHIP_PERIOD_CONFLICT']])
      expect((await c.rpc('winwin_accept_invitation', inputs[label])).error?.message).toBe(message);
    await c.auth.signOut();
  });
  it('rejects future-start and unbounded proposals without materializing authority', async () => {
    const c = await login();
    for (const label of ['expired-invitation', 'future-a', 'future-b', 'unbounded']) {
      expect((await c.rpc('winwin_accept_invitation', inputs[label])).error?.message).toBe('WINWIN_INVITATION_NOT_ELIGIBLE');
    }
    expect((await c.rpc('winwin_list_care_updates', { p_selected_identity_id: identity(3), p_case_id: inputs['future-a'].p_case_id })).data).toEqual([]);
    await c.auth.signOut();
  });
  it('creates a new generation after an earlier pending generation was conclusively ended', async () => {
    const c = await login();
    const result = await c.rpc('winwin_accept_invitation', inputs['ended-pending']);
    expect(result.error).toBeNull();
    expect(result.data[0]).toMatchObject({ membership_created: true, activation_deferred: false });
    await c.auth.signOut();
  });
});
