import { coreCallbackPath,coreCallbackUrl,isCoreCallbackRoute } from './callbackLocation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import { supabase, confirmationReturn, takeConfirmationReturn, recoveryReturn } from '../lib/supabase';
import { CoreSession } from './session';
import { SupabaseCoreRepository } from './repository';
import winwinWordmark from '../v2/assets/winwin-wordmark.png';
import './core-mvp.css';
import { MemoryDrafts } from './memoryDrafts';
import { CollaborationWorkspace } from './CollaborationWorkspace';

function AuthForm({ controller }: { controller: CoreSession }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [mode, setMode] = useState<'login' | 'signup' | 'reset' | 'confirm'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const secret = password; setPassword('');
    if (mode === 'reset' || mode === 'confirm') { void controller.requestEmail(mode, email, coreCallbackUrl(window.location.origin,import.meta.env.BASE_URL)); return; }
    void controller.authenticate(mode, email, secret, name, coreCallbackUrl(window.location.origin,import.meta.env.BASE_URL));
  };
  return <section className="core-card core-auth"><h2>{mode === 'login' ? '登入 WinWin' : mode === 'signup' ? '註冊 WinWin' : mode === 'reset' ? '忘記密碼' : '重新寄送驗證信'}</h2>
    {state.phase === 'CONFIRMATION' && <p role="status">{state.message}</p>}
    {state.message && state.phase !== 'CONFIRMATION' && <p role="alert">{state.message}</p>}
    <form onSubmit={submit}>
      {mode === 'signup' && <><label>顯示名稱<input autoComplete="nickname" maxLength={100} required value={name} onChange={event => setName(event.target.value)} pattern=".*\S.*" /></label><small>請填寫方便其他協作者辨識的稱呼；這不代表已確認親屬或專業資格。</small></>}
      <label>電子郵件<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
      {['login','signup'].includes(mode) && <label>密碼<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'signup' ? 10 : undefined} value={password} onChange={event => setPassword(event.target.value)} /></label>}
      <button disabled={state.busy} type="submit">{state.busy ? '處理中…' : mode === 'login' ? '登入' : mode === 'signup' ? '註冊' : mode === 'reset' ? '寄送密碼重設信' : '寄送驗證信'}</button>
    </form>
    {import.meta.env.VITE_WINWIN_FORMAL_ONLY!=='true'&&<button type="button" disabled={state.busy} onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setPassword(''); }}>{mode === 'login' ? '建立新帳號' : '返回登入'}</button>}
    {import.meta.env.VITE_WINWIN_FORMAL_ONLY==='true'&&<p>目前只供已建立的驗收帳號登入</p>}
    <button type="button" disabled={state.busy} onClick={() => { setMode('reset'); setPassword(''); }}>忘記密碼</button>
    <button type="button" disabled={state.busy} onClick={() => { setMode('confirm'); setPassword(''); }}>重新寄送驗證信</button>
    {mode === 'signup' && <p>請使用至少 10 個字元的密碼；註冊後須透過驗證信確認信箱。</p>}
  </section>;
}

function RecoveryForm({ controller }: { controller: CoreSession }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [error, setError] = useState('');
  const submit = (event: FormEvent) => { event.preventDefault(); if (password !== confirm) { setError('兩次輸入的密碼不同。'); return; } const secret=password; setPassword(''); setConfirm(''); setError(''); void controller.resetPassword(secret); };
  return <section className="core-card"><h2>{state.canResetPassword ? '設定新密碼' : state.busy ? '處理中' : '恢復連結尚未確認'}</h2><p>恢復模式只允許變更密碼，不會開啟照顧資料。完成後將登出所有裝置。</p>
    {state.message && <p role="status">{state.message}</p>}{error && <p role="alert">{error}</p>}
    {state.canResetPassword ? <form onSubmit={submit}><label>新密碼<input type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label>再次輸入新密碼<input type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
      <button type="submit" disabled={state.busy}>{state.busy ? '處理中…' : '更新密碼並登出所有裝置'}</button></form> : <p role="status">{state.busy ? '正在處理，請稍候…' : '尚未確認有效恢復連結。請取消後重新申請密碼重設信。'}</p>}
    <button disabled={state.busy} onClick={()=>void controller.signOut()}>取消恢復並返回登入</button>
  </section>;
}

export function CoreApp({ controller }: { controller: CoreSession }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [drafts] = useState(() => new MemoryDrafts());
  drafts.guard(state.accountId,state.phase,state.identityId,JSON.stringify(state.entries),state.discardDrafts);
  const location = useLocation();
  const callbackHandled = useRef(false);
  useEffect(() => controller.start(), [controller]);
  useEffect(() => { const invalid=()=>controller.invalidateServerSession(); window.addEventListener('winwin-session-invalid',invalid); return()=>window.removeEventListener('winwin-session-invalid',invalid); },[controller]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void controller.revalidate(); };
    const focus = () => { void controller.revalidate(); };
    window.addEventListener('focus', focus); document.addEventListener('visibilitychange', refresh);
    // Poll current authorization without destroying unchanged drafts. Failures or permission changes clear the protected view.
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible' && controller.getSnapshot().phase === 'READY') void controller.revalidate(); }, 15_000);
    return () => { window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', refresh); clearInterval(timer); };
  }, [controller]);
  useEffect(() => {
    if (!isCoreCallbackRoute(location.pathname) || callbackHandled.current) return;
    callbackHandled.current = true;
    const arrival=takeConfirmationReturn();
    if(arrival){
      if(arrival.kind==='error')controller.invalidLink();
      else void controller.finishConfirmationReturn(arrival.accessToken);
      return;
    }
    const url = new URL(window.location.href); const tokenHash=url.searchParams.get('token_hash'); const type=url.searchParams.get('type');
    const failed=url.searchParams.has('error') || new URLSearchParams(url.hash.slice(1)).has('error');
    if (tokenHash) {
      window.history.replaceState(null, '', coreCallbackPath(import.meta.env.BASE_URL));
      if (!/^(?:[a-f0-9]{56}|[a-f0-9]{64})$/i.test(tokenHash) || !['signup','recovery','email'].includes(type ?? '')) controller.invalidLink();
      else void controller.verifyLink(tokenHash, type as 'signup' | 'recovery' | 'email');
    } else {
      // Let the existing shared SDK consume implicit/PKCE links before removing credentials from history.
      void supabase.auth.getSession().finally(()=>{ window.history.replaceState(null, '', coreCallbackPath(import.meta.env.BASE_URL)); if(failed)controller.invalidLink(); });
    }
  }, [location.pathname, controller]);
  const caseId = matchPath('/winwin/core/cases/:caseId', location.pathname)?.params.caseId;
  useEffect(() => { if (caseId) controller.refresh(); }, [caseId, controller]);
  const loading = ['CALLBACK_LOADING','AUTH_LOADING','IDENTITY_LOADING','WORKSPACE_LOADING'].includes(state.phase);
  return <main className="winwin-core">
    <a className="core-skip" href="#core-workspace">跳至主要內容</a>
    <header className="core-header">
      <h1 className="core-brand"><img src={winwinWordmark} alt="WinWin" width={1916} height={386} /><span>照顧協作</span></h1>
      {state.accountId && <button className="core-logout" type="button" onClick={() => void controller.signOut()}>登出</button>}
      {state.email && <p className="core-account">目前帳號：{state.email}</p>}
      {state.accountId && <details className="core-security"><summary>帳號安全</summary><p>在遺失裝置或懷疑帳號遭使用時，可登出所有裝置。</p><button className="core-danger" disabled={state.busy} onClick={()=>void controller.signOutEverywhere()}>登出所有裝置</button></details>}
      {!state.accountId && <p className="core-tagline">登入後查看個案與待處理的工作。</p>}
    </header>
    <details className="core-test-notice"><summary>測試環境，請使用虛構資料</summary><p>{import.meta.env.VITE_WINWIN_FORMAL_ONLY==='true'?'此入口會保存資料，請使用虛構個案及已建立的驗收帳號；已有一個測試信箱回報收到密碼重設信；重設連結、首次註冊驗證信及實體手機仍待驗收':'目前僅供隔離測試，尚未開放公開註冊。正式寄信及實體手機驗收尚未完成。'}</p></details>
    <div id="core-workspace" tabIndex={-1}>
    {loading && <section className="core-card" role="status"><h2>載入中</h2><p>正在確認登入、身分與目前授權…</p></section>}
    {['SIGNED_OUT','CONFIRMATION'].includes(state.phase) && <AuthForm controller={controller} />}
    {state.phase === 'ENROLLMENT_REQUIRED' && <section className="core-card"><h2>完成首次帳號設定</h2><p>確認後，將為目前帳號建立 WinWin 協作身分。這不會建立照顧個案，也不會讓你自動加入個案或查看他人資料。</p><button disabled={state.busy} onClick={() => void controller.enroll()}>{state.busy ? '確認中…' : '確認建立我的 WinWin 身分'}</button></section>}
    {state.phase === 'RECOVERY_REQUIRED' && <section className="core-card" role="alert"><h2>帳號設定需要確認</h2><p>目前無法確認這個帳號的協作身分，尚未更動任何身分或個案關係。你可以重新確認，或登出後換一個帳號；信箱或密碼問題可登出後使用密碼重設；協作身分綁定異常仍需管理員依歷史證據處理。</p><button onClick={controller.refresh}>重新確認</button><button onClick={() => void controller.signOut()}>登出並切換帳號</button></section>}
    {state.phase === 'ERROR' && <section className="core-card" role="alert"><h2>目前無法確認資料</h2><p>{state.message}</p><button onClick={controller.refresh}>重試</button></section>}
    {state.phase === 'LOCKED' && <section className="core-card" role="alert"><h2>受保護畫面已清除</h2><p>{state.message ?? '正在登出…'}</p><button disabled={state.busy} onClick={() => void controller.signOut()}>重試登出</button></section>}
    {state.phase === 'PASSWORD_RECOVERY' && <RecoveryForm controller={controller} />}
    {state.phase === 'READY' && state.message && <p role="alert">{state.message}</p>}
    {state.phase === 'READY' && state.identityId && <CollaborationWorkspace draftStore={drafts} key={`${state.accountId}:${state.identityId}:${caseId ?? ''}`} identityId={state.identityId} caseId={caseId} />}
    </div>
    <footer className="core-footer"><p>WinWin · 照顧協作</p>{import.meta.env.VITE_WINWIN_FORMAL_ONLY==='true'?<a href="/WinWin/">返回展示入口</a>:<Link to="/v2/prototype">返回展示入口</Link>}</footer>
  </main>;
}

export default function CoreRoutes() {
  const [controller] = useState(() => new CoreSession(supabase.auth, new SupabaseCoreRepository(supabase),!!confirmationReturn,recoveryReturn));
  return <CoreApp controller={controller} />;
}
