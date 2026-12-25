import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseCareUpdateRepository } from '../src/slice1b/supabaseCareUpdateRepository';
import { userMessageForSlice1BError } from '../src/slice1b/slice1bErrors';

const url = process.env.SLICE1B_SUPABASE_URL!;
const key = process.env.SLICE1B_ANON_KEY!;
const password = process.env.SLICE1B_PASSWORD!;
const target = { identityId: 'b2000000-0000-4000-8000-000000000001', caseId: 'b5000000-0000-4000-8000-000000000001' };
const bTarget = { identityId: 'b2000000-0000-4000-8000-000000000002', caseId: target.caseId };
const cAttack = { identityId: 'b2000000-0000-4000-8000-000000000003', caseId: target.caseId };
const careNeedId = 'b9000000-0000-4000-8000-000000000001';

function client() { return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }); }
async function authenticated(label: 'a' | 'b' | 'c') {
  const value = client();
  const result = await value.auth.signInWithPassword({ email: `slice1b-${label}@example.invalid`, password });
  expect(result.error).toBeNull();
  return value;
}
function repository(value: SupabaseClient) { return new SupabaseCareUpdateRepository(value); }

describe.sequential('real Slice 1B A/B/C adapter verification', () => {
  let publishedId = '';
  let versionId = '';
  const content = `Slice 1B persisted ${Date.now()}`;

  it('A discovers, reads, publishes, retries idempotently, refetches and reloads', async () => {
    const a = await authenticated('a');
    const repo = repository(a);
    await expect(repo.listAuthorizedContexts()).resolves.toEqual([expect.objectContaining({ ...target, canPublishCareUpdate: true })]);
    await expect(repo.listCaseCareContext(target)).resolves.toEqual({ caseId: target.caseId, careNeeds: [{ id: careNeedId, label: '每日照顧狀況' }] });
    await expect(repo.listCareUpdates(target)).resolves.toEqual([]);
    const command = { selector: target, careNeedId, category: 'OBSERVATION' as const, content, sourceDescription: 'Slice 1B disposable verification', occurredAt: null };
    const operationKey = crypto.randomUUID();
    const first = await repo.publishCareUpdate(command, operationKey);
    const retry = await repo.publishCareUpdate(command, operationKey);
    expect(retry).toEqual(first);
    publishedId = first.id; versionId = first.versionId;
    const updates = await repo.listCareUpdates(target);
    expect(updates.filter((item) => item.id === publishedId && item.content === content)).toHaveLength(1);
    await expect(repo.publishCareUpdate({ ...command, content: `${content} conflict` }, operationKey)).rejects.toMatchObject({ safeCode: 'CONFLICT' });
    await a.auth.signOut();
    expect((await a.auth.getSession()).data.session).toBeNull();

    const fresh = await authenticated('a');
    expect(await repository(fresh).listAuthorizedContexts()).toContainEqual(expect.objectContaining(target));
    expect(await repository(fresh).listCareUpdates(target)).toContainEqual(expect.objectContaining({ id: publishedId, versionId, content }));
    await fresh.auth.signOut();
  });

  it('B independently discovers and reads the shared Case but cannot publish', async () => {
    const b = await authenticated('b');
    await expect(repository(b).listAuthorizedContexts()).resolves.toEqual([expect.objectContaining({ ...bTarget, canPublishCareUpdate: false })]);
    expect(await repository(b).listCareUpdates(bTarget)).toContainEqual(expect.objectContaining({ id: publishedId, content }));
    const attempt = repository(b).publishCareUpdate({ selector: bTarget, careNeedId, category: 'ARRANGEMENT', content: 'denied', sourceDescription: 'verification', occurredAt: null }, crypto.randomUUID());
    await expect(attempt).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    try { await attempt; } catch (error) { expect(userMessageForSlice1BError(error)).toBe('找不到此照顧情境，或目前無法存取。'); }
    await b.auth.signOut();
    expect((await b.auth.getSession()).data.session).toBeNull();
  });

  it('C cannot discover or publish to the test-known target', async () => {
    const c = await authenticated('c');
    const contexts = await repository(c).listAuthorizedContexts();
    expect(contexts.some((item) => item.caseId === target.caseId)).toBe(false);
    await expect(repository(c).listCareUpdates(cAttack)).resolves.toEqual([]);
    await expect(repository(c).listCaseCareContext(cAttack)).resolves.toEqual({ caseId: target.caseId, careNeeds: [] });
    const attempt = repository(c).publishCareUpdate({ selector: cAttack, careNeedId: null, category: 'OBSERVATION', content: 'denied', sourceDescription: 'verification', occurredAt: null }, crypto.randomUUID());
    await expect(attempt).rejects.toMatchObject({ safeCode: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    try { await attempt; } catch (error) { expect(userMessageForSlice1BError(error)).not.toMatch(/SQL|grant|membership|database/i); }
    await c.auth.signOut();
  });
});
