import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it } from 'vitest';
import { SupabaseCoreFactReadRepository } from '../src/core-facts/backend/supabaseCoreFactReadRepository';
import type { Slice1BRpcClient } from '../src/slice1b/sliceRpc';

declare const process: { env: Record<string, string | undefined> };
const env = process.env;
// Deliberately no application env/config fallback and no shared/remote URL support.
if (env.CORE_FACT_READ_ISOLATED !== '1' || env.CORE_FACT_READ_URL !== 'http://127.0.0.1:59921'
  || !env.CORE_FACT_READ_PUBLIC_KEY || !env.CORE_FACT_READ_PASSWORD
  || !['BEFORE', 'AFTER'].includes(env.CORE_FACT_READ_STAGE ?? '')) {
  throw new Error('BLOCKED: requires the disposable core fact read verifier environment');
}
const id = (prefix: number, n: number) => `c${prefix}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const identity = (n = 1) => id(2, n);
const caseId = (n: number) => id(5, n);
const clients: SupabaseClient[] = [];
function client() {
  const c = createClient(env.CORE_FACT_READ_URL!, env.CORE_FACT_READ_PUBLIC_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  clients.push(c);
  return c;
}
async function login(label = 'a', existing = client()) {
  const response = await existing.auth.signInWithPassword({
    email: `core-fact-read-${label}@example.invalid`, password: env.CORE_FACT_READ_PASSWORD!
  });
  expect(response.error).toBeNull();
  expect(response.data.user).not.toBeNull();
  return { client: existing, accountId: response.data.user!.id };
}
function repository(c: Slice1BRpcClient, accountId: string, n = 1, identityId = identity()) {
  const r = new SupabaseCoreFactReadRepository(c);
  r.setContext({ accountId, selectedIdentityId: identityId, caseId: caseId(n) });
  return r;
}
afterEach(async () => {
  for (const c of clients.splice(0)) await c.auth.signOut({ scope: 'local' });
});

describe.sequential(`real canonical RPC / isolated Auth (${env.CORE_FACT_READ_STAGE})`, () => {
  it('reads only the approved populated CareNeed fields', async () => {
    const a = await login();
    const read = await repository(a.client, a.accountId).readCareNeeds();
    expect(read.careNeeds).toHaveLength(2);
    for (const need of read.careNeeds) {
      expect(need.caseId).toBe(caseId(1));
      expect(Object.keys(need).sort()).toEqual(['careNeedId', 'caseId', 'label']);
    }
    expect(read.careNeeds.map(n => n.careNeedId).sort()).toEqual([id(9, 1), id(9, 12)]);
    expect(Object.values(read.unavailableFacts)).toEqual(Array(7).fill('UNAVAILABLE'));
  });
  it('distinguishes an authorized empty case from unauthorized and nonexistent cases', async () => {
    const a = await login();
    const r = repository(a.client, a.accountId, 2);
    expect((await r.readCareNeeds()).careNeeds).toEqual([]);
    for (const n of [3, 99]) {
      r.setContext({ accountId: a.accountId, selectedIdentityId: identity(), caseId: caseId(n) });
      await expect(r.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    }
  });
  it('rejects RECORD-only scope and independently expired Grant, Relationship and Membership', async () => {
    const a = await login();
    for (const n of [4, 5, 6, 7]) {
      await expect(repository(a.client, a.accountId, n).readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    }
  });
  it('enforces real cross-account and cross-case isolation despite forged client account context', async () => {
    const a = await login(), b = await login('b'), c = await login('c');
    expect((await repository(b.client, b.accountId, 3, identity(2)).readCareNeeds()).careNeeds[0].careNeedId).toBe(id(9, 3));
    for (const other of [b, c]) {
      await expect(repository(other.client, a.accountId).readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    }
    await expect(repository(b.client, b.accountId, 1, identity(2)).readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    await expect(repository(a.client, a.accountId, 3).readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
  });
  it('has no anonymous or direct private table read path', async () => {
    const anonymous = client();
    await expect(repository(anonymous, id(1, 1)).readCareNeeds()).rejects.toMatchObject({ code: 'RPC_ERROR' });
    const a = await login();
    for (const table of ['winwin_care_needs', 'winwin_case_memberships', 'winwin_case_relationships', 'winwin_grants']) {
      const read = await a.client.from(table).select('*');
      expect(read.error).not.toBeNull();
      expect(read.data).toBeNull();
    }
  });
  it('suppresses delayed real RPC responses across case and identity switches', async () => {
    const a = await login();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    let first = true;
    const delayed: Slice1BRpcClient = {
      rpc: (name, args) => {
        const real = a.client.rpc(name, args);
        if (!first) return real;
        first = false;
        // Force a response already authorized by the server to arrive late.
        return Promise.resolve(real).then(async response => { started(); await gate; return response; });
      }
    };
    const r = repository(delayed, a.accountId);
    const rejected = expect(r.readCareNeeds()).rejects.toMatchObject({ code: 'STALE_CONTEXT' });
    await ready;
    r.setContext({ accountId: a.accountId, selectedIdentityId: identity(4), caseId: caseId(11) });
    const latest = await r.readCareNeeds();
    release();
    await rejected;
    expect(latest.careNeeds[0].careNeedId).toBe(id(9, 11));
  });
  it('switches the real Auth account without granting authority from the old context', async () => {
    const a = await login();
    const r = repository(a.client, a.accountId);
    expect((await r.readCareNeeds()).careNeeds).toHaveLength(2);
    r.setContext(null); // Consumer must invalidate before the Auth transition.
    await a.client.auth.signOut({ scope: 'local' });
    const b = await login('b', a.client);
    r.setContext({ accountId: b.accountId, selectedIdentityId: identity(), caseId: caseId(1) });
    await expect(r.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
    r.setContext({ accountId: b.accountId, selectedIdentityId: identity(2), caseId: caseId(3) });
    expect((await r.readCareNeeds()).careNeeds[0].careNeedId).toBe(id(9, 3));
  });
  it('fresh reads reflect canonical Membership/Grant revocation and Relationship termination', async () => {
    const a = await login();
    for (const n of [8, 9, 10]) {
      const r = repository(a.client, a.accountId, n);
      if (env.CORE_FACT_READ_STAGE === 'BEFORE') {
        expect((await r.readCareNeeds()).careNeeds[0].careNeedId).toBe(id(9, n));
      } else {
        await expect(r.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
        await expect(r.readCareNeeds()).rejects.toMatchObject({ code: 'NOT_FOUND_OR_NOT_AUTHORIZED' });
      }
    }
  });
});
