import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
const caseId = 'b5000000-0000-4000-8000-000000000001';
const selector = (n: number) => ({ identityId: `b2000000-0000-4000-8000-00000000000${n}`, caseId });
async function login(n: number) {
  const client = createClient(process.env.SLICE1B_SUPABASE_URL!, process.env.SLICE1B_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  expect((await client.auth.signInWithPassword({ email: `slice1b-${['a','b','c'][n-1]}@example.invalid`, password: process.env.SLICE1B_PASSWORD! })).error).toBeNull();
  return client;
}
describe.sequential('real exact collaborator acceptance', () => {
  let actionId = ''; let cycleId = ''; let acceptedAt = ''; let key = '';
  it('rejects A, C, impersonation and stale version/cycle before B accepts', async () => {
    const a = await login(1); const b = await login(2); const c = await login(3);
    const action = (await new SupabaseActionRepository(a).listActions(selector(1)))[0];
    actionId=action.id; cycleId=action.cycleId;
    const command = { selector: selector(2), actionId, cycleId, expectedVersion: 1 };
    expect(action.canAccept).toBe(false);
    expect((await new SupabaseActionRepository(b).listActions(selector(2)))[0].canAccept).toBe(true);
    for (const [client, selection] of [[a,selector(1)],[c,selector(3)],[a,selector(2)]] as const) {
      await expect(new SupabaseActionRepository(client).acceptAction({ ...command, selector: selection }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    }
    await expect(new SupabaseActionRepository(b).acceptAction({ ...command, expectedVersion: 2 }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'CONFLICT' });
    await expect(new SupabaseActionRepository(b).acceptAction({ ...command, cycleId: crypto.randomUUID() }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    for (const client of [a,b,c]) await client.auth.signOut();
  });
  it('same-key concurrent retry commits once with server identity/time; different keys conflict', async () => {
    const b = await login(2); const repository = new SupabaseActionRepository(b);
    const command = { selector: selector(2), actionId, cycleId, expectedVersion: 1 };
    key=crypto.randomUUID(); const before=Date.now();
    const results=await Promise.all([repository.acceptAction(command,key),repository.acceptAction(command,key)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({ acceptedByIdentityId: selector(2).identityId, acceptedByMembershipId: 'b6000000-0000-4000-8000-000000000002', rowVersion: 2 });
    acceptedAt=results[0].acceptedAt;
    expect(Date.parse(acceptedAt)).toBeGreaterThanOrEqual(before-1000);
    expect(Date.parse(acceptedAt)).toBeLessThanOrEqual(Date.now()+1000);
    expect(await repository.acceptAction(command,key)).toEqual(results[0]);
    await expect(repository.acceptAction(command,crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'CONFLICT' });
    await expect(repository.acceptAction({ ...command, expectedVersion: 2 },key)).rejects.toMatchObject({ safeCode: 'CONFLICT' });
    expect((await b.from('winwin_action_acceptances').select('*')).error).not.toBeNull();
    expect((await b.from('winwin_action_acceptance_receipts').insert({ operation_key: crypto.randomUUID() })).error).not.toBeNull();
    await b.auth.signOut();
  });
  it('new A/B sessions read identical durable acceptance; C sees no target Case', async () => {
    for (const n of [1,2]) {
      const client=await login(n);
      expect(await new SupabaseActionRepository(client).listActions(selector(n))).toContainEqual(expect.objectContaining({ id: actionId, state: 'ACCEPTED', acceptedAt, acceptedByIdentityId: selector(2).identityId, rowVersion: 2, canAccept: false }));
      await client.auth.signOut();
    }
    const c=await login(3); expect(await new SupabaseActionRepository(c).listActions(selector(3))).toEqual([]); await c.auth.signOut();
  });
  it('different concurrent operation keys yield exactly one winner', async () => {
    const a=await login(1); const b=await login(2);
    const original=(await new SupabaseActionRepository(a).listActions(selector(1)))[0];
    const created=await new SupabaseActionRepository(a).createAssignedAction({ selector: selector(1), sourceVersionId: original.sourceVersionId,
      assigneeIdentityId: selector(2).identityId, assigneeMembershipId: original.assigneeMembershipId,
      title: 'Concurrent acceptance keys', reason: 'Synthetic verification', dueAt: null },crypto.randomUUID());
    const command={ selector: selector(2), actionId: created.id, cycleId: created.cycleId, expectedVersion: 1 };
    const results=await Promise.allSettled([new SupabaseActionRepository(b).acceptAction(command,crypto.randomUUID()),new SupabaseActionRepository(b).acceptAction(command,crypto.randomUUID())]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(results.find(r=>r.status==='rejected')).toMatchObject({ reason: { safeCode: 'CONFLICT' } });
    await a.auth.signOut(); await b.auth.signOut();
  });
});
