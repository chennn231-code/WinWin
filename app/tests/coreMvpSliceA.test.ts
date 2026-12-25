import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { CoreSession, type CoreAuth } from '../src/core-mvp/session';
import { CoreError, type CoreRepository, type WorkspaceEntry } from '../src/core-mvp/contracts';
import { decodeEntries, decodeOwnIdentity, SupabaseCoreRepository } from '../src/core-mvp/repository';
const A = 'a0000000-0000-4000-8000-000000000001', B = 'b0000000-0000-4000-8000-000000000001';
const C = 'c0000000-0000-4000-8000-000000000001';
const session = (account = A) => ({ user: { id: account, email: `${account[0]}@example.invalid` }, expires_at: Math.floor(Date.now()/1000)+3600 }) as Session;
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: unknown) => void; const promise = new Promise<T>((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; }
const flush = async () => { for (let i=0;i<8;i++) await Promise.resolve(); };
const entry = (identityId = A): WorkspaceEntry => ({ identityId, caseId: C, canOpenCaseContext: false, canReadSharedRecords: true, canInviteMembers: false, canRequestMembershipRevocation: false });
const stops: (() => void)[] = [];
function harness(initial: Session | null = null) {
  let listener: (event: AuthChangeEvent, value: Session | null) => void = () => {};
  const auth = { getSession: vi.fn(async () => ({ data: { session: initial }, error: null })),
    onAuthStateChange: vi.fn((fn: typeof listener) => { listener=fn; return { data: { subscription: { unsubscribe: vi.fn() } } }; }),
    signInWithPassword: vi.fn(async () => ({ data: { session: session() }, error: null })),
    signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
    signOut: vi.fn(async () => ({ error: null })) };
  const repository = { getOwnIdentity: vi.fn<CoreRepository['getOwnIdentity']>(async () => ({ status: 'READY', identityId: A })),
    enroll: vi.fn<CoreRepository['enroll']>(async () => ({ status: 'READY', identityId: A })),
    listEntries: vi.fn<CoreRepository['listEntries']>(async () => [entry()]) };
  const core = new CoreSession(auth as unknown as CoreAuth, repository);
  return { core, auth, repository, emit: (event: AuthChangeEvent, value: Session | null) => listener(event,value),
    start: () => { const stop=core.start(); stops.push(stop); return stop; } };
}
afterEach(() => { stops.splice(0).forEach(stop=>stop()); vi.useRealTimers(); });

describe('Slice A session and explicit enrollment boundary', () => {
  it('does not automatically enroll on first login', async () => {
    const h=harness(session()); h.repository.getOwnIdentity.mockResolvedValue({ status: 'ENROLLMENT_REQUIRED' });
    h.start(); await flush(); expect(h.core.getSnapshot().phase).toBe('ENROLLMENT_REQUIRED'); expect(h.repository.enroll).not.toHaveBeenCalled();
    h.repository.getOwnIdentity.mockResolvedValue({ status: 'READY', identityId:A }); await h.core.enroll();
    expect(h.repository.enroll).toHaveBeenCalledOnce(); expect(h.core.getSnapshot().phase).toBe('READY');
  });
  it('blocks duplicate enrollment clicks and re-reads identity after success', async () => {
    const h=harness(session()), pending=deferred<Awaited<ReturnType<CoreRepository['enroll']>>>();
    h.repository.getOwnIdentity.mockResolvedValue({ status: 'ENROLLMENT_REQUIRED' }); h.repository.enroll.mockReturnValue(pending.promise);
    h.start(); await flush(); const first=h.core.enroll(); await h.core.enroll(); expect(h.repository.enroll).toHaveBeenCalledOnce();
    h.repository.getOwnIdentity.mockResolvedValue({ status: 'READY',identityId:A }); pending.resolve({status:'READY',identityId:A}); await first;
    expect(h.repository.getOwnIdentity).toHaveBeenCalledTimes(2);
  });
  it('never enrolls on read error or missing RPC', async () => {
    const h=harness(session()); h.repository.getOwnIdentity.mockRejectedValue(new CoreError('UNAVAILABLE')); h.start(); await flush();
    expect(h.core.getSnapshot()).toMatchObject({phase:'ERROR',entries:[],identityId:null}); expect(h.repository.enroll).not.toHaveBeenCalled();
  });
  it('unknown enrollment outcome is resolved by retrying the read, not silently enrolling again', async () => {
    const h=harness(session()); h.repository.getOwnIdentity.mockResolvedValue({status:'ENROLLMENT_REQUIRED'});
    h.repository.enroll.mockRejectedValue(new CoreError('TIMEOUT')); h.start(); await flush(); await h.core.enroll();
    expect(h.core.getSnapshot()).toMatchObject({phase:'ERROR',entries:[],identityId:null});
    h.repository.getOwnIdentity.mockResolvedValue({status:'READY',identityId:A}); h.core.refresh(); await flush();
    expect(h.core.getSnapshot().phase).toBe('READY'); expect(h.repository.enroll).toHaveBeenCalledOnce();
  });
  it('recovery never selects or recreates an identity', async () => {
    const h=harness(session()); h.repository.getOwnIdentity.mockResolvedValue({status:'RECOVERY_REQUIRED'}); h.start(); await flush(); await h.core.enroll();
    expect(h.core.getSnapshot().phase).toBe('RECOVERY_REQUIRED'); expect(h.repository.enroll).not.toHaveBeenCalled(); expect(h.repository.listEntries).not.toHaveBeenCalled();
  });
  it('old initial getSession cannot overwrite B or signed-out events', async () => {
    const h=harness(), old=deferred<{data:{session:Session|null};error:null}>(); h.auth.getSession.mockReturnValue(old.promise); h.start();
    h.emit('SIGNED_IN',session(B)); h.repository.getOwnIdentity.mockResolvedValue({status:'READY',identityId:B}); h.repository.listEntries.mockResolvedValue([entry(B)]);
    await flush(); old.resolve({data:{session:session(A)},error:null}); await flush(); expect(h.core.getSnapshot().accountId).toBe(B);
    h.emit('SIGNED_OUT',null); await flush(); expect(h.core.getSnapshot()).toMatchObject({phase:'SIGNED_OUT',entries:[],identityId:null});
  });
  it('A delayed response cannot populate B workspace', async () => {
    const h=harness(session()), old=deferred<WorkspaceEntry[]>(); h.repository.listEntries.mockReturnValueOnce(old.promise); h.start(); await flush();
    h.repository.getOwnIdentity.mockResolvedValue({status:'READY',identityId:B}); h.repository.listEntries.mockResolvedValue([]);
    h.emit('SIGNED_OUT',null); h.emit('SIGNED_IN',session(B)); await flush(); old.resolve([entry()]); await flush();
    expect(h.core.getSnapshot()).toMatchObject({accountId:B,identityId:B,phase:'READY',entries:[]});
  });
  it('A logout/re-login A also invalidates previous responses', async () => {
    const h=harness(session()), old=deferred<WorkspaceEntry[]>(); h.repository.listEntries.mockReturnValueOnce(old.promise); h.start(); await flush();
    await h.core.signOut(); h.repository.listEntries.mockResolvedValue([]); h.emit('SIGNED_IN',session(A)); await flush(); old.resolve([entry()]); await flush();
    expect(h.core.getSnapshot()).toMatchObject({accountId:A,entries:[]});
  });
  it('refresh handles identity change without retaining old entries', async () => {
    const h=harness(session()); h.start(); await flush(); h.repository.getOwnIdentity.mockResolvedValue({status:'READY',identityId:B}); h.repository.listEntries.mockResolvedValue([entry(B)]);
    h.core.refresh(); expect(h.core.getSnapshot().entries).toEqual([]); await flush(); expect(h.core.getSnapshot().identityId).toBe(B);
  });
  it('fresh revocation result removes prior entries', async () => {
    const h=harness(session()); h.start(); await flush(); expect(h.core.getSnapshot().entries).toHaveLength(1);
    h.repository.listEntries.mockResolvedValue([]); h.core.refresh(); await flush(); expect(h.core.getSnapshot().entries).toEqual([]);
  });
  it('auth rejection clears all protected data', async () => {
    const h=harness(session()); h.start(); await flush(); h.repository.getOwnIdentity.mockRejectedValue(new CoreError('AUTH')); h.core.refresh(); await flush();
    expect(h.core.getSnapshot()).toMatchObject({phase:'SIGNED_OUT',accountId:null,identityId:null,entries:[]});
  });
  it('session expiration clears data even without SDK event', async () => {
    vi.useFakeTimers(); const h=harness({...session(),expires_at:Math.floor(Date.now()/1000)+2}); h.start(); await vi.runAllTicks(); await flush();
    await vi.advanceTimersByTimeAsync(2100); expect(h.core.getSnapshot()).toMatchObject({phase:'SIGNED_OUT',entries:[]});
  });
  it('unmount ignores late responses and supports StrictMode restart', async () => {
    const h=harness(session()), old=deferred<WorkspaceEntry[]>(); h.repository.listEntries.mockReturnValueOnce(old.promise); const stop=h.start(); await flush(); stop();
    h.repository.listEntries.mockResolvedValue([]); h.start(); await flush(); old.resolve([entry()]); await flush(); expect(h.core.getSnapshot().entries).toEqual([]);
  });
  it('signup supplies trimmed display_name and a dedicated callback', async () => {
    const h=harness(); h.start(); await flush(); await h.core.authenticate('signup',' a@example.invalid ','secret',' Alice ','http://127.0.0.1/winwin/core/callback');
    expect(h.auth.signUp).toHaveBeenCalledWith({email:'a@example.invalid',password:'secret',options:{emailRedirectTo:'http://127.0.0.1/winwin/core/callback',data:{display_name:'Alice'}}});
    expect(h.core.getSnapshot().phase).toBe('CONFIRMATION'); expect(h.repository.enroll).not.toHaveBeenCalled();
  });
  it('sign-out failure clears content and stays locked', async () => {
    const h=harness(session()); h.start(); await flush(); h.auth.signOut.mockResolvedValue({error:new Error('offline')} as never); await h.core.signOut();
    expect(h.core.getSnapshot()).toMatchObject({phase:'LOCKED',entries:[],accountId:null}); h.emit('SIGNED_IN',session(B)); h.core.refresh(); await flush(); expect(h.core.getSnapshot().phase).toBe('LOCKED');
  });
  it('password-recovery session cannot bypass via focus/retry or sign-in event', async () => {
    const h=harness(); h.start(); await flush(); h.emit('PASSWORD_RECOVERY',session()); h.core.refresh(); h.emit('SIGNED_IN',session()); await flush();
    expect(h.core.getSnapshot().phase).toBe('PASSWORD_RECOVERY'); expect(h.repository.getOwnIdentity).not.toHaveBeenCalled();
  });
});
describe('Slice A RPC data minimization and cancellation', () => {
  it('rejects extra private fields and malformed identities', () => {
    expect(()=>decodeOwnIdentity({status:'READY',identity_id:A,email:'private'})).toThrow();
    expect(()=>decodeOwnIdentity({status:'READY',identity_id:'bad'})).toThrow();
  });
  it('rejects wrong-account, duplicate, unauthorized or sensitive entries', () => {
    const row={identity_id:A,case_id:C,can_open_case_context:false,can_read_shared_records:true,can_invite_members:false,can_request_membership_revocation:false};
    expect(decodeEntries([row],A)).toEqual([entry()]);
    for (const rows of [[{...row,identity_id:B}],[row,row],[{...row,can_read_shared_records:false}],[{...row,patient_name:'private'}]]) expect(()=>decodeEntries(rows,A)).toThrow();
  });
  it('enrollment sends no Account or Identity parameters', async () => {
    const rpc=vi.fn(async()=>({data:{status:'READY',identity_id:A},error:null})); const repository=new SupabaseCoreRepository({rpc});
    await repository.enroll(); expect(rpc).toHaveBeenCalledWith('winwin_enroll_current_account',undefined);
  });
  it('cancellation rejects a request that ignores AbortSignal', async () => {
    const pending=deferred<{data:unknown;error:null}>(), abort=new AbortController(); const repository=new SupabaseCoreRepository({rpc:()=>pending.promise});
    const request=repository.getOwnIdentity(abort.signal); abort.abort(); await expect(request).rejects.toMatchObject({code:'UNAVAILABLE'});
    pending.resolve({data:{status:'READY',identity_id:A},error:null});
  });
  it('RPC timeout clears its pending request without returning stale data', async () => {
    vi.useFakeTimers(); const pending=deferred<{data:unknown;error:null}>(); const repository=new SupabaseCoreRepository({rpc:()=>pending.promise},10);
    const request=repository.getOwnIdentity(); const rejected=expect(request).rejects.toMatchObject({code:'TIMEOUT'});
    await vi.advanceTimersByTimeAsync(11); await rejected;
    pending.resolve({data:{status:'READY',identity_id:A},error:null});
  });
});
