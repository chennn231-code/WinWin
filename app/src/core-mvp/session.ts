import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { CoreError, coreErrorMessage, type CoreRepository, type WorkspaceEntry } from './contracts';

export type CoreAuth = Pick<SupabaseClient['auth'], 'getSession' | 'onAuthStateChange' | 'signInWithPassword' | 'signUp' | 'signOut'> & Partial<Pick<SupabaseClient['auth'], 'resetPasswordForEmail' | 'updateUser' | 'resend' | 'verifyOtp'>> & { admin?: Pick<SupabaseClient['auth']['admin'], 'signOut'> };
export interface CoreState {
  phase: 'CALLBACK_LOADING' | 'AUTH_LOADING' | 'SIGNED_OUT' | 'IDENTITY_LOADING' | 'ENROLLMENT_REQUIRED' | 'RECOVERY_REQUIRED' | 'WORKSPACE_LOADING' | 'READY' | 'ERROR' | 'LOCKED' | 'CONFIRMATION' | 'PASSWORD_RECOVERY';
  accountId: string | null;
  email: string | null;
  identityId: string | null;
  entries: WorkspaceEntry[];
  message: string | null;
  busy: boolean;
  canResetPassword?: boolean;
  discardDrafts?: boolean;
}
const sessionMarker = (session: Session) => {
  try { const part=session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'); return { userId:session.user.id, sessionId:JSON.parse(atob(part)).session_id as string }; } catch { return null; }
};
const recoveryFlag = (value?: boolean, session?: Session): boolean => {
  try { if (typeof sessionStorage === 'undefined') return false;
    if(value===true)sessionStorage.setItem('winwin-recovery-pending',JSON.stringify(session?sessionMarker(session):{pending:true}));
    if(value===false)sessionStorage.removeItem('winwin-recovery-pending');
    return sessionStorage.getItem('winwin-recovery-pending')!==null;
  } catch { return false; }
};
const recoveryMatches = (session:Session) => {
  try { if(typeof sessionStorage==='undefined')return false; const saved=JSON.parse(sessionStorage.getItem('winwin-recovery-pending')??'null'),current=sessionMarker(session);return !!saved?.sessionId&&saved.sessionId===current?.sessionId&&saved.userId===current?.userId; } catch { return false; }
};
const empty = (phase: CoreState['phase']): CoreState => ({ phase, accountId: null, email: null, identityId: null, entries: [], message: null, busy: false });

/** SDK mutations change storage BEFORE their promise resolves. This gate belongs
 * to the shared Auth client, not to a render/request generation or component.
 * Never release it via Promise.race: an uncancelled SDK call could still save a
 * late session. A real SDK timeout/rejection settles the operation and releases it.
 */
class AuthMutationGate {
  pending = false;
  logoutRequired = false;
  outcome: 'SIGNED_IN' | 'SIGNED_OUT' | 'CONFIRMATION' | 'FAILED' | null = null;
  private listeners = new Set<() => void>();
  private operation: Promise<void> | null = null;
  private logoutScope: 'local' | 'global' = 'local';
  private revocationToken: string | null = null;
  private attemptedRevocation = false;
  feedback: string | null = null;
  private linkOperations = new Map<string, Promise<void>>();
  constructor(private readonly auth: CoreAuth) {}
  subscribe(listener: () => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private publish() { this.listeners.forEach(listener => listener()); }
  private async run(command: () => Promise<void>) {
    this.pending = true; this.outcome = null; this.publish();
    const operation = (async () => {
      try { await command(); }
      catch { this.outcome = 'FAILED'; }
      // Sign-out is queued behind any login/signup that could still save a session.
      if (this.logoutRequired) {
        try {
          if (!this.revocationToken) {
            const restored=await this.auth.getSession();
            if(restored.error) throw new Error('SESSION_UNAVAILABLE');
            this.revocationToken=restored.data.session?.access_token ?? null;
          }
          let result: {error: unknown};
          if(this.attemptedRevocation && this.revocationToken && this.auth.admin) {
            result=await this.auth.admin.signOut(this.revocationToken,this.logoutScope);
            if(!result.error) result=await this.auth.signOut({scope:'local'});
          } else { this.attemptedRevocation=true; result=await this.auth.signOut({ scope:this.logoutScope }); }
          if (!result.error) {
            if(this.logoutScope==='global'&&!this.feedback)this.feedback='已登出所有裝置。';
            this.revocationToken=null;this.attemptedRevocation=false;this.logoutRequired=false;this.outcome='SIGNED_OUT';
          }
        } catch { /* Keep the screen locked; an explicit retry is available. */ }
      }
    })();
    this.operation = operation;
    try { await operation; }
    finally { this.operation = null; this.pending = false; this.publish(); }
  }
  async authenticate(mode: 'login' | 'signup', email: string, password: string, displayName: string, redirectTo: string) {
    if (this.pending || this.logoutRequired) return;
    this.feedback = null;
    await this.run(async () => {
      const result = mode === 'login'
        ? await this.auth.signInWithPassword({ email: email.trim(), password })
        : await this.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectTo, data: { display_name: displayName.trim() } } });
      this.outcome = result.error ? 'FAILED' : result.data.session ? 'SIGNED_IN' : 'CONFIRMATION';
    });
  }
  async requestEmail(kind: 'reset' | 'confirm', email: string, redirectTo: string) {
    if (this.pending || this.logoutRequired) return;
    this.feedback=null;
    await this.run(async () => {
      if (kind === 'reset') {
        if (!this.auth.resetPasswordForEmail) throw new Error('UNAVAILABLE');
        const result = await this.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (result.error) throw new Error('UNAVAILABLE');
      } else {
        if (!this.auth.resend) throw new Error('UNAVAILABLE');
        // Always neutral: never disclose whether this account exists or is confirmed.
        await this.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirectTo } });
      }
      this.feedback = kind === 'reset' ? '若此信箱可使用，我們已寄送密碼重設連結。請查看收件匣與垃圾郵件。' : '若此帳號仍需驗證，我們會嘗試重新寄送驗證信，請查看收件匣與垃圾郵件；未收到時可稍後重試';
    });
  }
  verifyLink(tokenHash: string, type: 'signup' | 'recovery' | 'email') {
    const key = type + ':' + tokenHash;
    const prior = this.linkOperations.get(key); if (prior) return prior;
    if (this.pending || this.logoutRequired) return Promise.resolve();
    const operation = this.run(async () => {
      if (!this.auth.verifyOtp) throw new Error('UNAVAILABLE');
      const result = await this.auth.verifyOtp({ token_hash: tokenHash, type });
      if (result.error) { this.feedback = '連結已過期、已使用或無法確認，請重新申請驗證或密碼重設信；若先前已完成驗證，可直接用密碼登入'; throw new Error('LINK_INVALID'); }
      this.outcome = 'SIGNED_IN';
      if (type !== 'recovery') { this.feedback = '信箱已驗證，請使用密碼登入。'; this.logoutScope = 'local'; this.logoutRequired = true; }
    });
    this.linkOperations.clear(); this.linkOperations.set(key, operation); return operation;
  }
  async finishConfirmationReturn(accessToken: string | null) {
    if(this.pending || this.logoutRequired)return;
    await this.run(async()=>{
      let verified=false;
      if(accessToken && this.auth.admin){
        try { const result=await this.auth.admin.signOut(accessToken,'local'); verified=!result.error; } catch { /* Never infer success from URL fields alone. */ }
      }
      this.feedback=verified?'信箱已驗證，請使用密碼登入':'請使用密碼登入；若無法登入，請重新申請驗證信';
      this.logoutScope='local';this.logoutRequired=true;
    });
  }
  async updatePassword(password: string) {
    if (this.pending || this.logoutRequired) return;
    await this.run(async () => {
      if (!this.auth.updateUser) throw new Error('UNAVAILABLE');
      const result = await this.auth.updateUser({ password });
      if (result.error) { this.feedback = '無法變更密碼。請使用不同的新密碼，或重新申請恢復連結。'; throw new Error('UNAVAILABLE'); }
      this.feedback = '密碼已更新，已登出所有裝置。請使用新密碼重新登入。';
      this.logoutScope = 'global'; this.logoutRequired = true;
    });
  }
  async signOut(scope: 'local' | 'global' = 'local') {
    if (!this.logoutRequired) this.logoutScope = scope;
    this.logoutRequired = true;
    this.publish(); // Clear protected content immediately, before waiting on Auth.
    if (this.pending) { await this.operation; return; }
    await this.run(async () => {});
  }
}
const mutationGates = new WeakMap<CoreAuth, AuthMutationGate>();
function gateFor(auth: CoreAuth) {
  let gate = mutationGates.get(auth);
  if (!gate) { gate = new AuthMutationGate(auth); mutationGates.set(auth, gate); }
  return gate;
}

/** Local request isolation only; all server operations re-prove authority. */
export class CoreSession {
  private state: CoreState = empty('AUTH_LOADING');
  private listeners = new Set<() => void>();
  private generation = 0;
  private lifecycle = 0;
  private running = false;
  private eventRevision = 0;
  private recoveryLocked = recoveryFlag();
  private recoveryAccountId: string | null = null;
  private recoveryReady = false;
  private callbackPending = false;
  private linkNotice: string | null = null;
  private readonly authGate: AuthMutationGate;
  private abort?: AbortController;
  private expiry?: ReturnType<typeof setTimeout>;
  constructor(private readonly auth: CoreAuth, private readonly repository: CoreRepository, callbackPending=false, recoveryPending=false) { this.authGate = gateFor(auth); this.callbackPending=callbackPending; this.recoveryLocked=this.recoveryLocked||recoveryPending; }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(state: CoreState) { this.state = state; this.listeners.forEach(listener => listener()); }
  private invalidate() { ++this.generation; this.abort?.abort(); this.abort = new AbortController(); clearTimeout(this.expiry); return this.generation; }
  private current(token: number) { return this.running && token === this.generation; }
  start() {
    this.running = true;
    const lifecycle = ++this.lifecycle;
    const revision = this.eventRevision;
    this.invalidate(); this.set(empty('AUTH_LOADING'));
    const unsubscribeGate = this.authGate.subscribe(() => {
      if (!this.running || lifecycle !== this.lifecycle) return;
      ++this.eventRevision;
      if (this.authGate.logoutRequired) this.showAuthBoundary();
      else if (this.authGate.pending && this.callbackPending && !this.recoveryLocked) { this.invalidate(); this.set({ ...empty('CALLBACK_LOADING'), busy:true }); }
      else if (this.authGate.pending && this.recoveryLocked) { this.invalidate(); this.set({ ...empty('PASSWORD_RECOVERY'), busy: true }); }
      else if (this.authGate.pending) this.showAuthBoundary();
      else { if (this.authGate.outcome === 'SIGNED_OUT') { this.recoveryLocked = false; recoveryFlag(false); }
        if (this.recoveryLocked) { this.set({ ...this.state, phase: 'PASSWORD_RECOVERY', busy: false, entries: [], message: this.authGate.feedback }); } else this.refresh(); }
    });
    const subscription = this.auth.onAuthStateChange((event, session) => {
      if (!this.running || lifecycle !== this.lifecycle) return;
      ++this.eventRevision;
      if (event === 'PASSWORD_RECOVERY') { this.recoveryLocked = true; this.recoveryReady = !!session; this.recoveryAccountId = session?.user.id ?? null; recoveryFlag(true,session ?? undefined); this.invalidate(); this.set({ ...empty('PASSWORD_RECOVERY'), canResetPassword:this.recoveryReady }); return; }
      this.applySession(session);
    });
    void this.auth.getSession().then(({ data, error }) => {
      if (!this.running || lifecycle !== this.lifecycle || revision !== this.eventRevision) return;
      if (error) { this.invalidate(); this.set({ ...empty('ERROR'), message: '無法確認登入狀態，請重試。' }); }
      else this.applySession(data.session);
    }).catch(() => {
      if (this.running && lifecycle === this.lifecycle && revision === this.eventRevision) {
        this.invalidate(); this.set({ ...empty('ERROR'), message: '無法確認登入狀態，請重試。' });
      }
    });
    return () => {
      if (lifecycle !== this.lifecycle) return;
      this.running = false; ++this.lifecycle; this.invalidate(); subscription.data.subscription.unsubscribe(); unsubscribeGate();
      this.set(empty('AUTH_LOADING'));
    };
  }
  private showAuthBoundary() {
    this.invalidate();
    this.set({ ...empty(this.authGate.logoutRequired ? 'LOCKED' : 'SIGNED_OUT'), busy: this.authGate.pending,
      message: this.authGate.logoutRequired && !this.authGate.pending ? '畫面已清除，但登出尚未確認，請重試。' : null });
  }
  private applySession(session: Session | null) {
    if (this.callbackPending && !this.recoveryLocked) { this.invalidate(); this.set({ ...empty('CALLBACK_LOADING'),busy:true }); return; }
    if (this.authGate.pending || this.authGate.logoutRequired) { this.showAuthBoundary(); return; }
    if (this.recoveryLocked && session) { this.recoveryReady=recoveryMatches(session)||(typeof sessionStorage==='undefined'&&this.recoveryReady&&this.recoveryAccountId===session.user.id); this.invalidate(); this.set({ ...empty('PASSWORD_RECOVERY'), accountId: session.user.id, email: session.user.email ?? null, message: this.authGate.feedback, canResetPassword:this.recoveryReady }); return; }
    const token = this.invalidate();
    if (!session) {
      this.recoveryLocked = false; recoveryFlag(false);
      this.set({ ...empty(this.authGate.outcome === 'CONFIRMATION' ? 'CONFIRMATION' : 'SIGNED_OUT'),
        message: this.authGate.feedback ?? (this.authGate.outcome === 'CONFIRMATION' ? '若註冊可完成，請查看電子郵件確認信，確認後再登入。'
          : this.authGate.outcome === 'FAILED' ? '無法完成登入或註冊，請檢查輸入或連線後重試。' : null) }); return;
    }
    if (!session.expires_at || session.expires_at * 1000 <= Date.now()) { this.set({ ...empty('SIGNED_OUT'), message: '登入已失效，請重新登入。' }); return; }
    this.set({ ...empty('IDENTITY_LOADING'), accountId: session.user.id, email: session.user.email ?? null });
    this.expiry = setTimeout(() => {
      if (this.current(token)) { this.invalidate(); this.set({ ...empty('SIGNED_OUT'), message: '登入已失效，請重新登入。' }); }
    }, Math.min(session.expires_at * 1000 - Date.now(), 2_147_483_647));
    // Run RPCs outside the SDK's Auth event callback/lock.
    queueMicrotask(() => { if (this.current(token)) void this.loadIdentity(token); });
  }
  private fail(error: unknown, token: number) {
    if (!this.current(token)) return;
    const accountId = this.state.accountId, email = this.state.email;
    this.invalidate();
    this.set({ ...empty(error instanceof CoreError && error.code === 'AUTH' ? 'SIGNED_OUT' : 'ERROR'),
      accountId: error instanceof CoreError && error.code === 'AUTH' ? null : accountId,
      email: error instanceof CoreError && error.code === 'AUTH' ? null : email, discardDrafts: error instanceof CoreError && ['AUTH','INELIGIBLE'].includes(error.code), message: coreErrorMessage(error) });
  }
  private async loadIdentity(token: number) {
    try {
      const own = await this.repository.getOwnIdentity(this.abort?.signal);
      if (!this.current(token)) return;
      if (own.status !== 'READY') { this.set({ ...this.state, phase: own.status, identityId: null, entries: [], busy: false }); return; }
      this.set({ ...this.state, phase: 'WORKSPACE_LOADING', identityId: own.identityId, entries: [], message: null, busy: false });
      const entries = await this.repository.listEntries(own.identityId, this.abort?.signal);
      if (this.current(token)) this.set({ ...this.state, phase: 'READY', entries, message:this.linkNotice });
    } catch (error) { this.fail(error, token); }
  }
  revalidate = async () => {
    if (this.state.phase !== 'READY' || !this.state.identityId || this.authGate.pending || this.authGate.logoutRequired) return;
    const token=this.generation;
    try { const entries=await this.repository.listEntries(this.state.identityId,this.abort?.signal);
      if (this.current(token) && JSON.stringify(entries)!==JSON.stringify(this.state.entries)) this.refresh();
    } catch(error) { if(this.current(token)) this.fail(error,token); }
  };
  refresh = () => {
    if (this.authGate.pending || this.authGate.logoutRequired) { this.showAuthBoundary(); return; }
    if (this.recoveryLocked) { this.set({ ...this.state, phase: 'PASSWORD_RECOVERY', message: this.authGate.feedback }); return; }
    const token = this.invalidate();
    this.set({ ...this.state, phase: 'IDENTITY_LOADING', identityId: null, entries: [], message: null, busy: false });
    // getSession restoration is also raced against subsequent Auth events.
    const revision = this.eventRevision;
    void this.auth.getSession().then(({ data, error }) => {
      if (!this.current(token) || revision !== this.eventRevision) return;
      if (error) this.fail(error, token); else this.applySession(data.session);
    }).catch(error => this.fail(error, token));
  };
  enroll = async () => {
    if (this.state.phase !== 'ENROLLMENT_REQUIRED' || this.state.busy) return;
    const token = this.generation;
    this.set({ ...this.state, busy: true, message: null });
    try {
      await this.repository.enroll(this.abort?.signal);
      if (this.current(token)) await this.loadIdentity(token);
    } catch (error) {
      // Unknown command outcome is resolved by a fresh own-identity read, never by auto-enrollment.
      if (this.current(token)) this.fail(error, token);
    }
  };
  authenticate = async (mode: 'login' | 'signup', email: string, password: string, displayName: string, redirectTo: string) => {
    if (!this.running || this.state.busy || !['SIGNED_OUT','CONFIRMATION'].includes(this.state.phase)) return;
    this.linkNotice=null;
    await this.authGate.authenticate(mode, email, password, displayName, redirectTo);
  };
  requestEmail = async (kind: 'reset' | 'confirm', email: string, redirectTo: string) => {
    if (!this.running || this.state.busy || !['SIGNED_OUT','CONFIRMATION'].includes(this.state.phase)) return;
    await this.authGate.requestEmail(kind, email, redirectTo);
  };
  verifyLink = async (tokenHash: string, type: 'signup' | 'recovery' | 'email') => {
    this.callbackPending=true;
    if(type!=='recovery'){this.invalidate();this.set({ ...empty('CALLBACK_LOADING'),busy:true });}
    if (type === 'recovery') { this.recoveryLocked = true; this.recoveryReady=false; this.recoveryAccountId=null; recoveryFlag(true); this.invalidate(); this.set({ ...empty('PASSWORD_RECOVERY'), busy: true, canResetPassword:false }); }
    await this.authGate.verifyLink(tokenHash, type);
    if(type!=='recovery' && this.authGate.outcome==='FAILED')this.linkNotice=this.authGate.feedback;
    this.callbackPending=false;
    if (this.recoveryLocked) this.set({ ...this.state, phase: 'PASSWORD_RECOVERY', busy: false, canResetPassword:this.recoveryReady, message: this.authGate.feedback });
    else this.refresh();
  };
  finishConfirmationReturn = async (accessToken: string | null) => {
    this.callbackPending=true; this.invalidate(); this.set({...empty('CALLBACK_LOADING'),busy:true});
    await this.authGate.finishConfirmationReturn(accessToken);
    this.callbackPending=false; this.refresh();
  };
  invalidLink = () => { ++this.eventRevision; this.callbackPending=false; this.linkNotice=this.authGate.feedback='連結已過期、已使用或無法確認，請重新申請驗證或密碼重設信；若先前已完成驗證，可直接用密碼登入'; this.invalidate(); this.set({ ...empty('SIGNED_OUT'), message: '連結已過期、已使用或無法確認，請重新申請驗證或密碼重設信；若先前已完成驗證，可直接用密碼登入' }); };
  resetPassword = async (password: string) => {
    if (!this.running || this.state.phase !== 'PASSWORD_RECOVERY' || !this.recoveryReady || this.state.busy || password.length < 10) return;
    await this.authGate.updatePassword(password);
  };
  invalidateServerSession = () => { this.authGate.feedback = '此裝置的登入已過期或已被撤銷，請重新登入。'; void this.authGate.signOut(); };
  signOutEverywhere = async () => { if (this.running) await this.authGate.signOut('global'); };
  signOut = async () => {
    if (!this.running) return;
    await this.authGate.signOut();
  };
}
