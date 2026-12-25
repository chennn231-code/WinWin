import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { CoreSession } from '../src/core-mvp/session';
import type { WorkspaceEntry } from '../src/core-mvp/contracts';

const A = 'a0000000-0000-4000-8000-000000000001';
const B = 'b0000000-0000-4000-8000-000000000001';
const stops: (() => void)[] = [];
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
function harness() {
  const calls: { email: string; finish: () => void; fail: () => void; explode: () => void }[] = [];
  const logout = vi.fn();
  const transport: typeof fetch = async (input, init) => {
    if (String(input).includes('/logout')) { logout(); return new Response(null, { status: 204 }); }
    if (!String(input).includes('/token?grant_type=password')) throw new Error('Unexpected network request');
    const email = JSON.parse(String(init?.body)).email as string;
    return new Promise<Response>((resolve, reject) => {
      calls.push({ email, finish() {
        const sub = email.startsWith('a') ? A : B;
        const exp = Math.floor(Date.now() / 1000) + 3600;
        const encode = (value: unknown) => btoa(JSON.stringify(value)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
        const jwt = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub, exp, aud: 'authenticated', role: 'authenticated', session_id: sub })}.synthetic`;
        resolve(new Response(JSON.stringify({ access_token: jwt, refresh_token: 'synthetic', token_type: 'bearer', expires_in: 3600,
          user: { id: sub, email } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }, fail() { resolve(new Response(JSON.stringify({ error_code: 'invalid_credentials', msg: 'Synthetic rejection' }), { status: 400, headers: { 'Content-Type': 'application/json' } })); },
      explode() { reject(new Error('Synthetic transport exception')); } });
    });
  };
  const client = createClient('http://127.0.0.1:1', 'synthetic-public-key', { global: { fetch: transport },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `core-test-${Math.random()}` } });
  const repository = {
    async getOwnIdentity() { const { data } = await client.auth.getSession(); return { status: 'READY' as const, identityId: data.session!.user.id }; },
    async enroll() { throw new Error('Enrollment not used'); },
    async listEntries(_identityId: string, _signal?: AbortSignal): Promise<WorkspaceEntry[]> { return []; }
  };
  const core = new CoreSession(client.auth, repository);
  const start = (controller = core) => { const stop = controller.start(); stops.push(stop); return stop; };
  const login = (email: string, controller = core) => controller.authenticate('login', email, 'synthetic-password', '', '');
  const ready = async () => { start(); await client.auth.getSession(); await flush(); };
  const assertAccount = async (id: string | null, controller = core) => {
    await flush();
    const { data } = await client.auth.getSession();
    expect(data.session?.user.id ?? null).toBe(id);
    expect(controller.getSnapshot().accountId).toBe(id);
  };
  return { client, core, repository, calls, logout, ready, login, assertAccount, start };
}
afterEach(() => { stops.splice(0).forEach(stop => stop()); vi.restoreAllMocks(); });

describe('real Supabase SDK Auth mutations remain serialized across workspace refresh', () => {
  for (const trigger of ['focus', 'visibilitychange']) it(`keeps the Auth lock during ${trigger} refresh and rejects the overlapping B request`, async () => {
    const h = harness(); await h.ready();
    const a = h.login('a@example.invalid'); await flush();
    expect(h.calls).toHaveLength(1);
    h.core.refresh(); await h.client.auth.getSession(); await flush();
    const busyAfterRefresh = h.core.getSnapshot().busy;
    const b = h.login('b@example.invalid'); await flush();
    // If overlapping B were admitted it could complete before A and mutate the SDK.
    if (h.calls[1]) {
      h.calls[1].finish(); await b; await h.assertAccount(B);
      h.calls[0].finish(); await a;
      // Red version admits both operations: the late A must not overwrite B.
      await h.assertAccount(B);
    } else { await b; h.calls[0].finish(); await a; }
    expect(busyAfterRefresh).toBe(true);
    expect(h.calls).toHaveLength(1);
    await h.assertAccount(A);
  });
  it('releases the mutation lock after Auth rejection so B can log in', async () => {
    const h = harness(); await h.ready();
    const a = h.login('a@example.invalid'); await flush(); h.calls[0].fail(); await a;
    await h.assertAccount(null); expect(h.core.getSnapshot().busy).toBe(false);
    const b = h.login('b@example.invalid'); await flush(); h.calls[1].finish(); await b; await h.assertAccount(B);
  });
  for (const name of ['timeout', 'exception']) it(`releases only after the SDK ${name} settles and reconciles the actual session`, async () => {
    const h = harness(); await h.ready();
    const rejection = name === 'timeout' ? new DOMException('Synthetic timeout', 'TimeoutError') : new Error('Synthetic exception');
    vi.spyOn(h.client.auth, 'signInWithPassword').mockRejectedValueOnce(rejection);
    await h.login('a@example.invalid'); await h.assertAccount(null); expect(h.core.getSnapshot().busy).toBe(false);
    const b = h.login('b@example.invalid'); await flush(); h.calls[0].finish(); await b; await h.assertAccount(B);
  });
  it('queues logout behind an in-flight login so no late SDK session survives logout', async () => {
    const h = harness(); await h.ready();
    const a = h.login('a@example.invalid'); await flush(); const out = h.core.signOut();
    expect(h.core.getSnapshot()).toMatchObject({ phase: 'LOCKED', busy: true, accountId: null, entries: [] });
    await h.login('b@example.invalid'); expect(h.calls).toHaveLength(1);
    h.calls[0].finish(); await a; await out; await h.assertAccount(null);
    expect(h.logout).toHaveBeenCalledOnce(); expect(h.core.getSnapshot().busy).toBe(false);
    const b = h.login('b@example.invalid'); await flush(); h.calls[1].finish(); await b; await h.assertAccount(B);
  });
  it('keeps the same Auth-client gate across component unmount and a new controller', async () => {
    const h = harness(); await h.ready(); const a = h.login('a@example.invalid'); await flush();
    stops.pop()!();
    const remounted = new CoreSession(h.client.auth, h.repository); h.start(remounted); await flush();
    await h.login('b@example.invalid', remounted); expect(h.calls).toHaveLength(1);
    expect(remounted.getSnapshot().busy).toBe(true);
    h.calls[0].finish(); await a; await h.assertAccount(A, remounted);
    expect(h.core.getSnapshot().accountId).toBeNull();
  });
  it('initial Session restoration cannot overwrite the SDK SIGNED_IN event', async () => {
    const h = harness(); await h.ready(); stops.pop()!();
    let restore!: (value: Awaited<ReturnType<typeof h.client.auth.getSession>>) => void;
    vi.spyOn(h.client.auth, 'getSession').mockImplementationOnce(() => new Promise(resolve => { restore = resolve; }));
    const remounted = new CoreSession(h.client.auth, h.repository); h.start(remounted); await flush();
    const a = h.login('a@example.invalid', remounted); await flush(); h.calls[0].finish(); await a;
    restore({ data: { session: null }, error: null }); await h.assertAccount(A, remounted);
  });
  it('A → B → A switches reconcile the actual SDK and displayed account each time', async () => {
    const h = harness(); await h.ready();
    for (const [index, email, id] of [[0, 'a@example.invalid', A], [1, 'b@example.invalid', B], [2, 'a@example.invalid', A]] as const) {
      const request = h.login(email); await flush(); h.calls[index].finish(); await request; await h.assertAccount(id);
      await h.core.signOut(); await h.assertAccount(null);
    }
  });
  it('late A Workspace response cannot populate B while the real SDK holds B', async () => {
    const h = harness(); await h.ready();
    let release!: (entries: WorkspaceEntry[]) => void;
    vi.spyOn(h.repository, 'listEntries').mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const a = h.login('a@example.invalid'); await flush(); h.calls[0].finish(); await a; await flush();
    await h.core.signOut(); await h.assertAccount(null);
    const b = h.login('b@example.invalid'); await flush(); h.calls[1].finish(); await b;
    release([{ identityId: A, caseId: A, canOpenCaseContext: false, canReadSharedRecords: true, canInviteMembers: false, canRequestMembershipRevocation: false }]);
    await h.assertAccount(B); expect(h.core.getSnapshot().entries).toEqual([]);
  });
  it('failed logout stays safely locked but retry can sign out and then log in again', async () => {
    const h = harness(); await h.ready(); const a = h.login('a@example.invalid'); await flush(); h.calls[0].finish(); await a; await h.assertAccount(A);
    vi.spyOn(h.client.auth, 'signOut').mockResolvedValueOnce({ error: new Error('Synthetic timeout') } as never);
    await h.core.signOut();
    expect((await h.client.auth.getSession()).data.session?.user.id).toBe(A);
    expect(h.core.getSnapshot()).toMatchObject({ phase: 'LOCKED', accountId: null, busy: false, entries: [] });
    await h.login('b@example.invalid'); expect(h.calls).toHaveLength(1);
    await h.core.signOut(); await h.assertAccount(null);
    const b = h.login('b@example.invalid'); await flush(); h.calls[1].finish(); await b; await h.assertAccount(B);
  });
});
