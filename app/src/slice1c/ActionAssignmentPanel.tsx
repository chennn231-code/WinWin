import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { AccountOperationGeneration, choosePublicationAttempt, pendingPublicationAttemptForAccount,
  type CaseSelectorDto, type CareUpdateDto, type PendingPublicationAttempt, type StoredPendingPublicationAttempt } from '../slice1b/contracts';
import { isRetrySafeSlice1BError, safeSlice1BDiagnostic, userMessageForSlice1BError } from '../slice1b/slice1bErrors';
import { actionRequestDigest, type ActionAssignee, type AssignedAction, type CreateAssignedActionCommand } from './contracts';
import { SupabaseActionRepository } from './supabaseActionRepository';
import { ActionAcceptanceButton, ActionStartButton, ActionCompleteButton, clearAcceptanceAttempts } from './ActionAcceptanceButton';
const ActionResponsibilityPanel = lazy(() => import('../slice1h/ActionResponsibilityPanel').then(module => ({ default: module.ActionResponsibilityPanel })));

const repository = new SupabaseActionRepository(supabase);
const RETRY_KEY = 'winwin.slice1c.pending-action';

function readAttempt(accountId: string): PendingPublicationAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(RETRY_KEY) ?? 'null') as StoredPendingPublicationAttempt | null;
    if (!value || typeof value.accountId !== 'string' || typeof value.idempotencyKey !== 'string'
      || typeof value.requestDigest !== 'string' || !['PENDING', 'UNKNOWN'].includes(value.status)) return null;
    return pendingPublicationAttemptForAccount(value, accountId);
  } catch { return null; }
}
function storeAttempt(attempt: PendingPublicationAttempt | null, accountId: string) {
  if (attempt) sessionStorage.setItem(RETRY_KEY, JSON.stringify({ ...attempt, accountId }));
  else sessionStorage.removeItem(RETRY_KEY);
}

export function ActionAssignmentPanel({ selector, updates, accountId }: {
  selector: CaseSelectorDto; updates: CareUpdateDto[]; accountId: string;
}) {
  const [actions, setActions] = useState<AssignedAction[]>([]);
  const [sourceVersionId, setSourceVersionId] = useState('');
  const [assignees, setAssignees] = useState<ActionAssignee[]>([]);
  const [assigneeKey, setAssigneeKey] = useState('');
  const [title, setTitle] = useState('');
  const [reason, setReason] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const gate = useRef(new AccountOperationGeneration());
  const active = useRef(false);
  const submitting = useRef(false);
  const listRequest = useRef(0);

  const refresh = async () => {
    const token = gate.current.capture();
    const request = ++listRequest.current;
    setLoading(true);
    try {
      const rows = await repository.listActions(selector);
      if (active.current && gate.current.isCurrent(token) && request === listRequest.current) setActions(rows);
    } catch (caught) {
      if (active.current && gate.current.isCurrent(token) && request === listRequest.current) {
        setActions([]); setError(userMessageForSlice1BError(caught));
        safeSlice1BDiagnostic('list-actions', caught);
      }
    } finally { if (active.current && gate.current.isCurrent(token) && request === listRequest.current) setLoading(false); }
  };

  useEffect(() => {
    active.current = true;
    gate.current.transition(accountId);
    void refresh();
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user.id !== accountId) {
        gate.current.transition(session?.user.id ?? null);
        storeAttempt(null, accountId);
        clearAcceptanceAttempts();
        setActions([]); setAssignees([]); setSourceVersionId(''); setAssigneeKey('');
        setTitle(''); setReason(''); setDueAt(''); setError(null); setSuccess(null);
        setCreating(false); setLoading(false); setCandidatesLoading(false);
      }
    });
    return () => { active.current = false; gate.current.invalidate(); data.subscription.unsubscribe(); };
  }, [accountId, selector.identityId, selector.caseId]);

  useEffect(() => {
    let current = true;
    const token = gate.current.capture();
    setAssignees([]); setAssigneeKey(''); setError(null); setSuccess(null);
    if (!sourceVersionId) { setCandidatesLoading(false); return; }
    setCandidatesLoading(true);
    void repository.listAssignees(selector, sourceVersionId).then((rows) => {
      if (current && active.current && gate.current.isCurrent(token)) setAssignees(rows);
    }).catch((caught) => {
      if (current && active.current && gate.current.isCurrent(token)) {
        setError(userMessageForSlice1BError(caught)); safeSlice1BDiagnostic('list-action-assignees', caught);
      }
    }).finally(() => { if (current && active.current && gate.current.isCurrent(token)) setCandidatesLoading(false); });
    return () => { current = false; };
  }, [sourceVersionId, selector.identityId, selector.caseId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    const candidate = assignees.find((item) => `${item.identityId}|${item.membershipId}` === assigneeKey);
    if (!candidate || !updates.some((item) => item.versionId === sourceVersionId)) return;
    const command: CreateAssignedActionCommand = { selector, sourceVersionId,
      assigneeIdentityId: candidate.identityId, assigneeMembershipId: candidate.membershipId,
      title, reason, dueAt: dueAt ? new Date(dueAt).toISOString() : null };
    const token = gate.current.capture();
    submitting.current = true; setCreating(true); setError(null); setSuccess(null);
    let attempt: PendingPublicationAttempt | null = null;
    try {
      const digest = await actionRequestDigest(command);
      if (!active.current || !gate.current.isCurrent(token)) return;
      attempt = choosePublicationAttempt(readAttempt(accountId), digest);
      storeAttempt(attempt, accountId);
      await repository.createAssignedAction(command, attempt.idempotencyKey);
      if (!active.current || !gate.current.isCurrent(token)) return;
      storeAttempt(null, accountId);
      setSuccess('處理事項已指派，待協作者接受。');
      await refresh();
    } catch (caught) {
      if (!active.current || !gate.current.isCurrent(token)) return;
      storeAttempt(attempt && isRetrySafeSlice1BError(caught) ? { ...attempt, status: 'UNKNOWN' } : null, accountId);
      setError(userMessageForSlice1BError(caught)); safeSlice1BDiagnostic('create-assigned-action', caught);
    } finally {
      submitting.current = false;
      if (active.current && gate.current.isCurrent(token)) setCreating(false);
    }
  };

  return <>
    <section aria-labelledby="assigned-actions-heading">
      <h2 id="assigned-actions-heading">處理事項</h2>
      <button type="button" onClick={() => { setError(null); void refresh(); }} disabled={loading || creating}>更新處理事項</button>
      {loading && <p role="status">載入處理事項…</p>}
      {!loading && actions.length === 0 && <p>目前沒有可顯示的處理事項。</p>}
      <ul>{actions.map((action) => <li key={action.id}>
        <h3>{action.title}</h3><p>{action.reason}</p>
        <p>{action.state === 'ASSIGNED' ? '已指派，待接受' : action.state === 'ACCEPTED' ? '已接受' : action.state === 'IN_PROGRESS' ? '處理中' : action.state === 'COMPLETED' ? '已完成' : '待重新指派 · 原指派'} · {action.assigneeDisplayName}{action.assigneeDisplayName === '未提供姓名' ? ` (${action.assigneeIdentityId.slice(-6)})` : ''}</p>
        {action.acceptedAt && <p>接受者：{action.assigneeDisplayName} · 接受時間：{new Date(action.acceptedAt).toLocaleString()}</p>}
        {action.startedAt && <p>開始者：{action.assigneeDisplayName} · 開始時間：{new Date(action.startedAt).toLocaleString()}</p>}
        {action.completedAt && <p>完成者：{action.assigneeDisplayName} · 完成時間：{new Date(action.completedAt).toLocaleString()}</p>}
        {import.meta.env.VITE_ENABLE_WINWIN_SLICE_1D === 'true' && <ActionAcceptanceButton key={action.cycleId} action={action} selector={selector} accountId={accountId} onAccepted={refresh} />}
        {import.meta.env.VITE_ENABLE_WINWIN_SLICE_1D === 'true' && import.meta.env.VITE_ENABLE_WINWIN_SLICE_1E === 'true' && <ActionStartButton action={action} selector={selector} accountId={accountId} onAccepted={refresh} />}
        {import.meta.env.VITE_ENABLE_WINWIN_SLICE_1D === 'true' && import.meta.env.VITE_ENABLE_WINWIN_SLICE_1E === 'true' && import.meta.env.VITE_ENABLE_WINWIN_SLICE_1F === 'true' && <ActionCompleteButton action={action} selector={selector} accountId={accountId} onAccepted={refresh} />}
        {action.dueAt && <p>期限：{new Date(action.dueAt).toLocaleString()}</p>}
        <small>指派時間：{new Date(action.assignedAt).toLocaleString()}</small>
        {import.meta.env.VITE_ENABLE_WINWIN_SLICE_1H === 'true' && <Suspense fallback={<p role="status">載入責任資訊…</p>}>
          <ActionResponsibilityPanel key={`${accountId}:${selector.identityId}:${selector.caseId}:${action.id}`} action={action} selector={selector} accountId={accountId} onReassigned={refresh} />
        </Suspense>}
      </li>)}</ul>
    </section>
    <section aria-labelledby="create-action-heading">
      <h2 id="create-action-heading">建立處理事項</h2>
      {error && <p role="alert">{error}</p>}{success && <p role="status">{success}</p>}
      {updates.length === 0 ? <p>目前沒有可作為來源的照顧近況。</p> : <label htmlFor="action-source">來源照顧近況
        <select id="action-source" value={sourceVersionId} disabled={creating} onChange={(event) => {
          setSourceVersionId(event.target.value); setTitle(''); setReason(''); setDueAt('');
        }}><option value="">請選擇</option>{updates.map((update) => <option key={update.versionId} value={update.versionId}>{update.content.slice(0, 80)}</option>)}</select>
      </label>}
      {candidatesLoading && <p role="status">確認可指派的協作者…</p>}
      {sourceVersionId && !candidatesLoading && assignees.length === 0 && <p>目前沒有可指派的協作者。</p>}
      {sourceVersionId && assignees.length > 0 && <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="action-title">處理事項名稱<input id="action-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required disabled={creating} /></label>
        <label htmlFor="action-reason">處理原因<textarea id="action-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} required disabled={creating} /></label>
        <label htmlFor="action-assignee">指派協作者<select id="action-assignee" value={assigneeKey} onChange={(event) => setAssigneeKey(event.target.value)} required disabled={creating}>
          <option value="">請選擇</option>{assignees.map((candidate) => <option key={`${candidate.identityId}|${candidate.membershipId}`} value={`${candidate.identityId}|${candidate.membershipId}`}>
            {candidate.displayName}{candidate.displayName === '未提供姓名' ? ` (${candidate.identityId.slice(-6)})` : ''} · {candidate.relationshipLabel === 'FAMILY' ? '家庭協作者' : candidate.relationshipLabel}
          </option>)}
        </select></label>
        <label htmlFor="action-due">處理期限（選填）<input id="action-due" type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} disabled={creating} /></label>
        <button type="submit" disabled={creating || !assigneeKey || !title.trim() || !reason.trim()}>{creating ? '指派中…' : '建立並指派'}</button>
      </form>}
    </section>
  </>;
}
