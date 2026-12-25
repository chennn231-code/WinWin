import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupabaseCoreFactReadRepository } from '../src/core-facts/backend/supabaseCoreFactReadRepository';
import { UNAVAILABLE_CARE_NEED_FACTS, type CoreFactReadContext } from '../src/core-facts/backend/contracts';

const accountId = 'c1000000-0000-4000-8000-000000000001';
const selectedIdentityId = 'c2000000-0000-4000-8000-000000000001';
const caseId = 'c5000000-0000-4000-8000-000000000001';
const needId = 'c9000000-0000-4000-8000-000000000001';
const context: CoreFactReadContext = { accountId, selectedIdentityId, caseId };
const row = { case_id: caseId, care_need_id: needId, care_need_label: '每日照顧狀況' };
const result = (data: unknown) => ({ data, error: null });
function setup(data: unknown = [row]) {
  const rpc = vi.fn().mockResolvedValue(result(data));
  const repository = new SupabaseCoreFactReadRepository({ rpc });
  repository.setContext(context);
  return { repository, rpc };
}
function deferred() {
  let resolve!: (value: ReturnType<typeof result>) => void;
  const promise = new Promise<ReturnType<typeof result>>(done => { resolve = done; });
  const abortSignal = vi.fn((_signal: AbortSignal) => promise);
  return { resolve, call: Object.assign(promise, { abortSignal }), abortSignal };
}
afterEach(() => vi.useRealTimers());

describe('minimal canonical CareNeed read contract', () => {
  it('uses only the existing RPC and returns exactly three DTO fields', async () => {
    const { repository, rpc } = setup();
    const read = await repository.readCareNeeds();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('winwin_list_case_care_context', {
      p_selected_identity_id: selectedIdentityId, p_case_id: caseId
    });
    expect(read.careNeeds).toEqual([{ careNeedId: needId, caseId, label: row.care_need_label }]);
    expect(Object.keys(read.careNeeds[0]).sort()).toEqual(['careNeedId', 'caseId', 'label']);
    expect(read.unavailableFacts).toEqual(UNAVAILABLE_CARE_NEED_FACTS);
    expect(Object.values(read.unavailableFacts)).toEqual(Array(7).fill('UNAVAILABLE'));
    expect(read.freshness).toMatchObject({ serverAsOf: 'UNAVAILABLE', serverRevision: 'UNAVAILABLE' });
    expect(Number.isNaN(Date.parse(read.freshness.receivedAt))).toBe(false);
  });
  it('accepts a sole authorized null sentinel as an empty case', async () => {
    const { repository } = setup([{ case_id: caseId, care_need_id: null, care_need_label: null }]);
    await expect(repository.readCareNeeds()).resolves.toMatchObject({ caseId, careNeeds: [] });
  });
  it.each(['unauthorized', 'nonexistent', 'cross-account', 'RECORD-only', 'expired', 'revoked membership', 'revoked grant'])(
    'does not collapse zero rows (%s) into success; actual authority is tested against isolated RPC', async () => {
      const { repository } = setup([]);
      await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    });
  it.each([
    null, {}, [null], [[]], [{ ...row, case_id: 'invalid' }], [{ ...row, care_need_id: 'invalid' }],
    [{ ...row, case_id: 'c5000000-0000-4000-8000-000000000002' }],
    [{ ...row, care_need_label: null }], [{ ...row, care_need_id: null }],
    [{ ...row, care_need_label: '' }], [{ ...row, care_need_label: ' leading' }],
    [{ ...row, care_need_label: 'trailing ' }], [{ ...row, care_need_label: 'a'.repeat(121) }],
    [{ ...row, source_provenance: 'hidden metadata' }], [{ case_id: caseId, care_need_id: needId }],
    [row, row], [row, { case_id: caseId, care_need_id: null, care_need_label: null }],
    [{ case_id: caseId, care_need_id: null, care_need_label: null, secret: true }]
  ])('rejects malformed, cross-case, duplicate, mixed sentinel or unexpected metadata response %#', async data => {
    const { repository } = setup(data);
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
  it('validates labels by Unicode code points, matching PostgreSQL', async () => {
    const { repository } = setup([{ ...row, care_need_label: '😀'.repeat(120) }]);
    expect((await repository.readCareNeeds()).careNeeds[0].label).toBe('😀'.repeat(120));
  });
  it('returns safe errors without server metadata', async () => {
    const { repository, rpc } = setup();
    rpc.mockResolvedValue({ data: null, error: { message: 'private schema secret', details: 'hidden' } });
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'RPC_ERROR', message: 'RPC_ERROR' });
  });
  it('maps network rejection to a safe error', async () => {
    const { repository, rpc } = setup();
    rpc.mockRejectedValue(new Error('sensitive network details'));
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'NETWORK_ERROR', message: 'NETWORK_ERROR' });
  });
  it('rejects a malformed outer RPC result', async () => {
    const { repository, rpc } = setup();
    rpc.mockResolvedValue({ data: [row] });
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
  it('never caches authority: a fresh read after revocation rejects', async () => {
    const { repository, rpc } = setup();
    await repository.readCareNeeds();
    rpc.mockResolvedValue(result([]));
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe('client session and request isolation (not backend authority)', () => {
  it.each(['accountId', 'selectedIdentityId', 'caseId'] as const)('suppresses an old response after %s switch', async field => {
    const old = deferred();
    const nextContext = { ...context, [field]: context[field].replace(/1$/, '2') };
    const nextRow = { ...row, case_id: nextContext.caseId };
    const rpc = vi.fn().mockReturnValueOnce(old.call).mockResolvedValue(result([nextRow]));
    const repository = new SupabaseCoreFactReadRepository({ rpc });
    repository.setContext(context);
    const first = repository.readCareNeeds();
    const rejected = expect(first).rejects.toMatchObject({ code: 'STALE_CONTEXT' });
    repository.setContext(nextContext);
    const next = await repository.readCareNeeds();
    old.resolve(result([row]));
    await rejected;
    expect(next.caseId).toBe(nextContext.caseId);
    expect(old.abortSignal.mock.calls[0][0].aborted).toBe(true);
  });
  it('suppresses an older refresh in the same context, even when transport ignores abort', async () => {
    const old = deferred();
    const rpc = vi.fn().mockReturnValueOnce(old.call).mockResolvedValue(result([row]));
    const repository = new SupabaseCoreFactReadRepository({ rpc });
    repository.setContext(context);
    const first = repository.readCareNeeds();
    const rejected = expect(first).rejects.toMatchObject({ code: 'STALE_CONTEXT' });
    const latest = await repository.readCareNeeds();
    old.resolve(result([row]));
    await rejected;
    expect(latest.careNeeds).toHaveLength(1);
  });
  it('invalidates an in-flight read when the selection changes away and back', async () => {
    const old = deferred();
    const repository = new SupabaseCoreFactReadRepository({ rpc: () => old.call });
    repository.setContext(context);
    const read = repository.readCareNeeds();
    const rejected = expect(read).rejects.toMatchObject({ code: 'STALE_CONTEXT' });
    repository.setContext(null);
    repository.setContext(context);
    old.resolve(result([row]));
    await rejected;
  });
  it('supports explicit session invalidation', async () => {
    const old = deferred();
    const repository = new SupabaseCoreFactReadRepository({ rpc: () => old.call });
    repository.setContext(context);
    const rejected = expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'STALE_CONTEXT' });
    repository.invalidate();
    await rejected;
  });
  it('requires a context and clears the context on logout', async () => {
    const { repository, rpc } = setup();
    repository.setContext(null);
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'CONTEXT_REQUIRED' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('invalid selection cannot retain an old valid selection', async () => {
    const { repository } = setup();
    expect(() => repository.setContext({ ...context, selectedIdentityId: 'invalid' })).toThrow('INVALID_CONTEXT');
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'CONTEXT_REQUIRED' });
  });
  it('copies context so later caller mutation cannot change the selected case', async () => {
    const { repository, rpc } = setup();
    const mutable = { ...context };
    repository.setContext(mutable);
    mutable.caseId = 'c5000000-0000-4000-8000-000000000002';
    await repository.readCareNeeds();
    expect(rpc.mock.calls[0][1].p_case_id).toBe(caseId);
  });
  it('times out and suppresses late delivery, including transports without abort support', async () => {
    vi.useFakeTimers();
    const old = deferred();
    const repository = new SupabaseCoreFactReadRepository({ rpc: () => old.call.then(value => value) });
    repository.setContext(context);
    const rejected = expect(repository.readCareNeeds({ timeoutMs: 20 })).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(20);
    await rejected;
    old.resolve(result([row]));
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('cancels and aborts the transport without returning data', async () => {
    const old = deferred();
    const repository = new SupabaseCoreFactReadRepository({ rpc: () => old.call });
    repository.setContext(context);
    const controller = new AbortController();
    const rejected = expect(repository.readCareNeeds({ signal: controller.signal })).rejects.toMatchObject({ code: 'CANCELLED' });
    controller.abort();
    old.resolve(result([row]));
    await rejected;
    expect(old.abortSignal.mock.calls[0][0].aborted).toBe(true);
  });
  it('does not issue a request for an already cancelled signal', async () => {
    const { repository, rpc } = setup();
    const controller = new AbortController();
    controller.abort();
    await expect(repository.readCareNeeds({ signal: controller.signal })).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([0, -1, NaN, Infinity, 1.2, 2_147_483_648])('rejects invalid timeout %s', async timeoutMs => {
    const { repository, rpc } = setup();
    await expect(repository.readCareNeeds({ timeoutMs })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('does not retain a stale client account value as backend authority', async () => {
    const { repository, rpc } = setup();
    repository.setContext({ ...context, accountId: accountId.replace(/1$/, '2') });
    rpc.mockResolvedValue(result([]));
    await expect(repository.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    expect(rpc.mock.calls[0][1]).not.toHaveProperty('accountId');
  });
});
