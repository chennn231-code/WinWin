import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
import { SupabaseCareUpdateRepository } from '../src/slice1b/supabaseCareUpdateRepository';

const aSelector = { identityId: 'b2000000-0000-4000-8000-000000000001', caseId: 'b5000000-0000-4000-8000-000000000001' };
const bSelector = { identityId: 'b2000000-0000-4000-8000-000000000002', caseId: aSelector.caseId };
const bMembership = 'b6000000-0000-4000-8000-000000000002';
const cSelector = { identityId: 'b2000000-0000-4000-8000-000000000003', caseId: aSelector.caseId };
async function login(label: string) {
  const client = createClient(process.env.SLICE1B_SUPABASE_URL!, process.env.SLICE1B_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  expect((await client.auth.signInWithPassword({ email: `slice1b-${label}@example.invalid`, password: process.env.SLICE1B_PASSWORD! })).error).toBeNull();
  return client;
}

describe.sequential('real Action creation and assignment', () => {
  let source = '';
  let actionId = '';
  it('A selects exact B; concurrent same-key commands create one ASSIGNED cycle and stable replay', async () => {
    const a = await login('a');
    const repository = new SupabaseActionRepository(a);
    source = (await new SupabaseCareUpdateRepository(a).listCareUpdates(aSelector))[0].versionId;
    expect(await repository.listAssignees(aSelector, source)).toEqual([{ identityId: bSelector.identityId, membershipId: bMembership, displayName: 'Slice 1B b', relationshipLabel: 'FAMILY' }]);
    const command = { selector: aSelector, sourceVersionId: source, assigneeIdentityId: bSelector.identityId,
      assigneeMembershipId: bMembership, title: 'Arrange synthetic follow-up', reason: 'Synthetic Action verification', dueAt: null };
    const key = crypto.randomUUID();
    const [first, concurrent] = await Promise.all([repository.createAssignedAction(command, key), repository.createAssignedAction(command, key)]);
    expect(concurrent).toEqual(first);
    expect(await repository.createAssignedAction(command, key)).toEqual(first);
    await expect(repository.createAssignedAction({ ...command, title: 'Changed title' }, key)).rejects.toMatchObject({ safeCode: 'CONFLICT' });
    await expect(repository.createAssignedAction({ ...command, assigneeMembershipId: 'b6000000-0000-4000-8000-000000000003' }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    await expect(repository.createAssignedAction({ ...command, sourceVersionId: crypto.randomUUID() }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    actionId = first.id;
    expect(await repository.listActions(aSelector)).toEqual([expect.objectContaining({ id: actionId, cycleId: first.cycleId, state: 'ASSIGNED', assigneeMembershipId: bMembership })]);
    await a.auth.signOut();
    const fresh = await login('a');
    expect(await new SupabaseActionRepository(fresh).listActions(aSelector)).toContainEqual(expect.objectContaining({ id: actionId }));
    await fresh.auth.signOut();
  });
  it('B reads the assignment but cannot enumerate candidates or create', async () => {
    const b = await login('b');
    const repository = new SupabaseActionRepository(b);
    expect(await repository.listActions(bSelector)).toContainEqual(expect.objectContaining({ id: actionId, state: 'ASSIGNED', assigneeIdentityId: bSelector.identityId }));
    expect(await repository.listAssignees(bSelector, source)).toEqual([]);
    await expect(repository.createAssignedAction({ selector: bSelector, sourceVersionId: source, assigneeIdentityId: bSelector.identityId,
      assigneeMembershipId: bMembership, title: 'Denied', reason: 'Synthetic test', dueAt: null }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    await b.auth.signOut();
  });
  it('C cannot read/discover/create across the Case boundary; direct tables remain denied', async () => {
    const c = await login('c');
    const repository = new SupabaseActionRepository(c);
    expect(await repository.listActions(cSelector)).toEqual([]);
    expect(await repository.listAssignees(cSelector, source)).toEqual([]);
    await expect(repository.createAssignedAction({ selector: cSelector, sourceVersionId: source, assigneeIdentityId: bSelector.identityId,
      assigneeMembershipId: bMembership, title: 'Denied', reason: 'Synthetic test', dueAt: null }, crypto.randomUUID())).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    expect((await c.from('winwin_actions').select('*')).error).not.toBeNull();
    expect((await c.from('winwin_responsibility_cycles').insert({ action_id: actionId })).error).not.toBeNull();
    await c.auth.signOut();
  });
});
