import { lazy, Suspense, useState, type FormEvent } from 'react';
import { Slice1BProvider, useSlice1B } from './Slice1BProvider';
import type { CareUpdateCategory } from './contracts';
import './slice1b.css';
const ActionAssignmentPanel = lazy(() => import('../slice1c/ActionAssignmentPanel').then((module) => ({ default: module.ActionAssignmentPanel })));

function Login() {
  const { signIn, error } = useSlice1B();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return <main className="slice1b-page"><h1>WinWin 照顧近況（Experimental / Non-Production）</h1>
    <p>請使用已授權的非 Production 測試帳號登入。</p>
    <form onSubmit={(event) => { event.preventDefault(); void signIn(email, password); }}>
      <label>電子郵件<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>密碼<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      <button type="submit">登入</button>
    </form>{error && <p role="alert">{error}</p>}</main>;
}

function Workspace() {
  const state = useSlice1B();
  const [category, setCategory] = useState<CareUpdateCategory>('OBSERVATION');
  const [careNeedId, setCareNeedId] = useState('');
  const [content, setContent] = useState('');
  const [sourceDescription, setSourceDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const selectedContext = state.contexts.find((item) => item.identityId === state.selected?.identityId && item.caseId === state.selected?.caseId);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!state.selected) return;
    void state.publish({ selector: state.selected, careNeedId: careNeedId || null, category,
      content, sourceDescription, occurredAt: occurredAt ? new Date(occurredAt).toISOString() : null });
  };

  return <main className="slice1b-page"><header><div><h1>WinWin 照顧近況（Experimental / Non-Production）</h1><p>{state.session?.user.email}</p></div><button onClick={() => void state.signOut()}>登出</button></header>
    <section><h2>已授權照顧情境</h2>
      {state.contexts.length === 0 && !state.loading && <p>目前沒有可存取的照顧情境。</p>}
      {state.contexts.length > 0 && <label>選擇 Identity / Case<select value={state.selected ? `${state.selected.identityId}|${state.selected.caseId}` : ''}
        onChange={(event) => { const [identityId, caseId] = event.target.value.split('|'); if (identityId && caseId) void state.selectContext({ identityId, caseId }); }}>
        <option value="">請選擇</option>{state.contexts.map((item) => <option key={`${item.identityId}|${item.caseId}`} value={`${item.identityId}|${item.caseId}`}>{item.identityId} / {item.caseId}{item.canPublishCareUpdate ? '' : '（唯讀）'}</option>)}</select></label>}
      {state.loading && <p aria-live="polite">載入中…</p>}{state.error && <p role="alert">{state.error}</p>}{state.success && <p role="status">{state.success}</p>}
    </section>
    {state.selected && <><section><h2>照顧需求脈絡</h2>{state.careNeeds.length === 0 ? <p>目前沒有可顯示的照顧需求。</p> : <ul>{state.careNeeds.map((need) => <li key={need.id}>{need.label}</li>)}</ul>}</section>
    <section><h2>照顧近況</h2><button onClick={() => void state.refresh()} disabled={state.loading}>重新整理</button>
      {state.updates.length === 0 ? <p>目前沒有可顯示的照顧變化。</p> : <ul>{state.updates.map((update) => <li key={update.versionId}><strong>{update.category === 'OBSERVATION' ? '觀察' : '安排'}</strong><p>{update.content}</p><small>{update.sourceDescription} · {new Date(update.publishedAt).toLocaleString()}</small></li>)}</ul>}
    </section>
    <section><h2>發布照顧近況</h2>{selectedContext?.canPublishCareUpdate ? <form onSubmit={submit}>
      <label>類別<select value={category} onChange={(event) => setCategory(event.target.value as CareUpdateCategory)}><option value="OBSERVATION">觀察</option><option value="ARRANGEMENT">安排</option></select></label>
      <label>照顧需求（選填）<select value={careNeedId} onChange={(event) => setCareNeedId(event.target.value)}><option value="">未指定</option>{state.careNeeds.map((need) => <option value={need.id} key={need.id}>{need.label}</option>)}</select></label>
      <label>內容<textarea value={content} onChange={(event) => setContent(event.target.value)} minLength={1} maxLength={2000} required /></label>
      <label>資料來源說明<input value={sourceDescription} onChange={(event) => setSourceDescription(event.target.value)} minLength={1} maxLength={200} required /></label>
      <label>發生時間（選填）<input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></label>
      <button type="submit" disabled={state.publishing}>{state.publishing ? '發布中…' : '發布'}</button>
    </form> : <p>此照顧情境目前為唯讀；伺服器仍會在每次操作重新驗證權限。</p>}</section>
    {import.meta.env.VITE_ENABLE_WINWIN_SLICE_1C === 'true' && <Suspense fallback={<section><p>載入處理事項…</p></section>}>
      <ActionAssignmentPanel key={`${state.selected.identityId}|${state.selected.caseId}`} selector={state.selected} updates={state.updates} accountId={state.session!.user.id} />
    </Suspense>}</>}
  </main>;
}

function Slice1BContent() {
  const state = useSlice1B();
  if (state.authLoading) return <main className="slice1b-page"><h1>WinWin 照顧近況（Experimental / Non-Production）</h1><p>確認登入狀態…</p></main>;
  return state.session ? <Workspace key={state.session.user.id} /> : <Login />;
}

export default function Slice1BPage() {
  return <Slice1BProvider><Slice1BContent /></Slice1BProvider>;
}
