import { describe, expect, it, vi } from 'vitest';
import { SupabaseCareUpdateRepository, type Slice1BRpcClient } from '../src/slice1b/supabaseCareUpdateRepository';
import { Slice1BError } from '../src/slice1b/slice1bErrors';

function clientWith(results: Array<{ data: unknown; error: unknown }>) {
  const rpc = vi.fn(async () => results.shift() ?? { data: null, error: null });
  return { client: { rpc } as Slice1BRpcClient, rpc };
}

describe('Slice 1B Supabase repository boundary', () => {
  it('fails a stalled read closed after the bounded request timeout', async () => {
    vi.useFakeTimers();
    try {
      const never = new Promise<never>(() => {});
      let receivedSignal: AbortSignal | undefined;
      const abortSignal = vi.fn((signal: AbortSignal) => { receivedSignal = signal; return never; });
      const client = { rpc: vi.fn(() => ({ then: never.then.bind(never), abortSignal })) } as Slice1BRpcClient;
      const pending = new SupabaseCareUpdateRepository(client, 25).listAuthorizedContexts();
      const result = expect(pending).rejects.toMatchObject({ safeCode: 'SERVER_ERROR' } satisfies Partial<Slice1BError>);
      await vi.advanceTimersByTimeAsync(25);
      await result;
      expect(abortSignal).toHaveBeenCalledOnce();
      expect(receivedSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('treats a stalled publication as an unknown retry-safe outcome', async () => {
    vi.useFakeTimers();
    try {
      const never = new Promise<never>(() => {});
      const client = { rpc: vi.fn(() => never) } as Slice1BRpcClient;
      const repository = new SupabaseCareUpdateRepository(client, 25);
      const command = { selector: { identityId: 'identity-a', caseId: 'case-a' }, careNeedId: null, category: 'OBSERVATION' as const, content: '狀況穩定', sourceDescription: '本人輸入', occurredAt: null };
      const result = expect(repository.publishCareUpdate(command, 'key-a')).rejects.toMatchObject({ safeCode: 'RETRY_SAFE_FAILURE' } satisfies Partial<Slice1BError>);
      await vi.advanceTimersByTimeAsync(25);
      await result;
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses only authorized discovery and returns minimized selector DTOs', async () => {
    const { client, rpc } = clientWith([{ data: [{ identity_id: 'identity-a', case_id: 'case-a', can_publish_care_update: true, private_note: 'discard' }], error: null }]);
    const result = await new SupabaseCareUpdateRepository(client).listAuthorizedContexts();
    expect(result).toEqual([{ identityId: 'identity-a', caseId: 'case-a', canPublishCareUpdate: true }]);
    expect(rpc).toHaveBeenCalledWith('winwin_list_authorized_case_contexts', undefined);
  });

  it('maps context and update reads without exposing authority internals', async () => {
    const fixture = clientWith([
      { data: [{ case_id: 'case-a', care_need_id: 'need-a', care_need_label: '備餐', grant_id: 'hidden' }], error: null },
      { data: [{ care_update_id: 'update-a', care_update_version_id: 'version-a', case_id: 'case-a', care_need_id: 'need-a', category: 'OBSERVATION', content: '已完成', source_description: '電話確認', occurred_at: null, published_at: '2026-09-26T00:00:00Z', author_membership_id: 'hidden' }], error: null }
    ]);
    const repository = new SupabaseCareUpdateRepository(fixture.client);
    await expect(repository.listCaseCareContext({ identityId: 'identity-a', caseId: 'case-a' })).resolves.toEqual({ caseId: 'case-a', careNeeds: [{ id: 'need-a', label: '備餐' }] });
    await expect(repository.listCareUpdates({ identityId: 'identity-a', caseId: 'case-a' })).resolves.toEqual([{ id: 'update-a', versionId: 'version-a', caseId: 'case-a', careNeedId: 'need-a', category: 'OBSERVATION', content: '已完成', sourceDescription: '電話確認', occurredAt: null, publishedAt: '2026-09-26T00:00:00Z' }]);
  });

  it('publishes through the frozen RPC with fixed visibility and maps safe failures', async () => {
    const ok = clientWith([{ data: [{ care_update_id: 'update-a', care_update_version_id: 'version-a', published_at: '2026-09-26T00:00:00Z' }], error: null }]);
    const repository = new SupabaseCareUpdateRepository(ok.client);
    const command = { selector: { identityId: 'identity-a', caseId: 'case-a' }, careNeedId: null, category: 'ARRANGEMENT' as const, content: '安排完成', sourceDescription: '本人輸入', occurredAt: null };
    await expect(repository.publishCareUpdate(command, 'key-a')).resolves.toEqual({ id: 'update-a', versionId: 'version-a', publishedAt: '2026-09-26T00:00:00Z' });
    expect(ok.rpc).toHaveBeenCalledWith('winwin_publish_care_update', expect.objectContaining({ p_visibility_policy: 'CASE_SHARED', p_idempotency_key: 'key-a' }));

    const failed = clientWith([{ data: null, error: { message: 'database internals and secret details' } }]);
    await expect(new SupabaseCareUpdateRepository(failed.client).publishCareUpdate(command, 'key-a'))
      .rejects.toMatchObject({ safeCode: 'RETRY_SAFE_FAILURE' } satisfies Partial<Slice1BError>);
  });
});
