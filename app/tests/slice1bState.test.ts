import { describe, expect, it } from 'vitest';
import {
  AccountOperationGeneration,
  canonicalPublicationPayload,
  choosePublicationAttempt,
  discoveredContextsContain,
  pendingPublicationAttemptForAccount,
  reconcileDiscoveryAuthorization,
  type AccountOperationToken
} from '../src/slice1b/contracts';
import { isRetrySafeSlice1BError, mapSlice1BBackendError, userMessageForSlice1BError } from '../src/slice1b/slice1bErrors';

describe('Slice 1B idempotency and safe-state rules', () => {
  function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
    return { promise, resolve, reject };
  }

  async function applyWhenCurrent<T>(
    gate: AccountOperationGeneration,
    operation: AccountOperationToken,
    pending: Promise<T>,
    apply: (value: T) => void,
    fail: (error: unknown) => void
  ) {
    try {
      const value = await pending;
      if (gate.isCurrent(operation)) apply(value);
    } catch (error) {
      if (gate.isCurrent(operation)) fail(error);
    }
  }

  it('reuses an unknown-result key only for the identical semantic payload', () => {
    const prior = { idempotencyKey: 'same-key', requestDigest: 'digest-a', status: 'UNKNOWN' as const };
    expect(choosePublicationAttempt(prior, 'digest-a', () => 'new-key')).toEqual({ ...prior, status: 'PENDING' });
    expect(choosePublicationAttempt(prior, 'digest-b', () => 'new-key')).toEqual({ idempotencyKey: 'new-key', requestDigest: 'digest-b', status: 'PENDING' });
  });

  it('reuses a reload-surviving pending key for the identical semantic payload', () => {
    const prior = { idempotencyKey: 'pending-key', requestDigest: 'digest-a', status: 'PENDING' as const };
    expect(choosePublicationAttempt(prior, 'digest-a', () => 'new-key')).toEqual(prior);
  });

  it('restores retry metadata only for the same authenticated account', () => {
    const stored = { accountId: 'account-a', idempotencyKey: 'pending-key', requestDigest: 'digest-a', status: 'UNKNOWN' as const };
    expect(pendingPublicationAttemptForAccount(stored, 'account-a')).toEqual({
      idempotencyKey: 'pending-key', requestDigest: 'digest-a', status: 'UNKNOWN'
    });
    expect(pendingPublicationAttemptForAccount(stored, 'account-b')).toBeNull();
  });

  it('rejects a delayed A discovery result after transition to B', async () => {
    const gate = new AccountOperationGeneration();
    const a = gate.transition('account-a');
    const pending = deferred<string[]>();
    let contexts = ['b-context'];
    const completion = applyWhenCurrent(gate, a, pending.promise, (value) => { contexts = value; }, () => {});
    gate.transition('account-b');
    pending.resolve(['a-context']);
    await completion;
    expect(contexts).toEqual(['b-context']);
  });

  it('rejects delayed A CareNeed and Care Update results after transition to B', async () => {
    const gate = new AccountOperationGeneration();
    const a = gate.transition('account-a');
    const pending = deferred<{ needs: string[]; updates: string[] }>();
    let workspace = { needs: ['b-need'], updates: ['b-update'] };
    const completion = applyWhenCurrent(gate, a, pending.promise, (value) => { workspace = value; }, () => {});
    gate.transition('account-b');
    pending.resolve({ needs: ['a-need'], updates: ['a-update'] });
    await completion;
    expect(workspace).toEqual({ needs: ['b-need'], updates: ['b-update'] });
  });

  it('rejects a delayed A error after transition to B', async () => {
    const gate = new AccountOperationGeneration();
    const a = gate.transition('account-a');
    const pending = deferred<string>();
    let error = 'b-error';
    const completion = applyWhenCurrent(gate, a, pending.promise, () => {}, () => { error = 'a-error'; });
    gate.transition('account-b');
    pending.reject(new Error('A failed'));
    await completion;
    expect(error).toBe('b-error');
  });

  it('invalidates a selected-Case read when authorization discovery is refreshed', async () => {
    const gate = new AccountOperationGeneration();
    gate.transition('account-a');
    const oldRead = gate.capture();
    const pending = deferred<string[]>();
    let updates: string[] = [];
    const completion = applyWhenCurrent(gate, oldRead, pending.promise, (value) => { updates = value; }, () => {});
    gate.invalidate();
    pending.resolve(['stale-update']);
    await completion;
    expect(updates).toEqual([]);
  });

  it('requires stale selected content to clear when discovery removes its Case', () => {
    const selected = { identityId: 'identity-a', caseId: 'case-a' };
    const contexts = [{ identityId: 'identity-a', caseId: 'case-b', canPublishCareUpdate: true }];
    expect(discoveredContextsContain(contexts, selected)).toBe(false);
  });

  it('requires stale selected content to clear when discovery returns zero contexts', () => {
    expect(discoveredContextsContain([], { identityId: 'identity-a', caseId: 'case-a' })).toBe(false);
  });

  it('fails a selected workspace closed when discovery cannot reconfirm authorization', () => {
    const result = reconcileDiscoveryAuthorization(null, { identityId: 'identity-a', caseId: 'case-a' });
    expect(result).toEqual({ contexts: [], selectionRemainsAuthorized: false });
  });

  it('normalizes trimmed text while retaining all authority-relevant request fields', () => {
    const payload = canonicalPublicationPayload({ selector: { identityId: 'i', caseId: 'c' }, careNeedId: null, category: 'OBSERVATION', content: ' note ', sourceDescription: ' self ', occurredAt: null });
    expect(JSON.parse(payload)).toEqual({ identityId: 'i', caseId: 'c', careNeedId: null, category: 'OBSERVATION', content: 'note', sourceDescription: 'self', occurredAt: null });
  });

  it('preserves retry identity for unknown publish outcomes but not known conflicts', () => {
    expect(isRetrySafeSlice1BError(mapSlice1BBackendError({ message: 'network unavailable' }, 'PUBLISH'))).toBe(true);
    expect(isRetrySafeSlice1BError(mapSlice1BBackendError({ message: 'WINWIN_CONFLICT internal detail' }, 'PUBLISH'))).toBe(false);
  });

  it.each([
    ['WINWIN_UNAUTHENTICATED details', 'UNAUTHENTICATED'],
    ['WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED hidden target', 'NOT_FOUND_OR_NOT_AUTHORIZED'],
    ['WINWIN_INVALID_INPUT database detail', 'INVALID_INPUT'],
    ['WINWIN_CONFLICT receipt detail', 'CONFLICT']
  ])('maps %s to the safe category %s without exposing backend text', (backend, safeCode) => {
    const mapped = mapSlice1BBackendError({ message: backend }, 'PUBLISH');
    expect(mapped.safeCode).toBe(safeCode);
    expect(userMessageForSlice1BError(mapped)).not.toContain(backend);
    expect(userMessageForSlice1BError(mapped)).not.toContain('database');
  });
});
