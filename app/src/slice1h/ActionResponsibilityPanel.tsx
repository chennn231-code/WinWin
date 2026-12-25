import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { AccountOperationGeneration, type CaseSelectorDto } from '../slice1b/contracts';
import { isRetrySafeSlice1BError, safeSlice1BDiagnostic, Slice1BError, userMessageForSlice1BError } from '../slice1b/slice1bErrors';
import type { ActionAssignee, AssignedAction } from '../slice1c/contracts';
import { SupabaseActionReassignmentRepository, type ResponsibilityHistory } from './supabaseActionReassignmentRepository';
import { clearReassignmentAttempts, newReassignmentAttempt, readReassignmentAttempt, reassignmentStorageKey, removeReassignmentAttempt, storeReassignmentAttempt } from './reassignmentAttempts';

const repository = new SupabaseActionReassignmentRepository(supabase);
const time = (value: string) => new Date(value).toLocaleString();
export function ActionResponsibilityPanel({ action, selector, accountId, onReassigned }: {
  action: AssignedAction; selector: CaseSelectorDto; accountId: string; onReassigned: () => Promise<void>;
}) {
  const formId = useId();
  const storageKey = reassignmentStorageKey(accountId, { selector, actionId: action.id });
  const [pending, setPending] = useState(() => readReassignmentAttempt(sessionStorage, storageKey));
  const [candidates, setCandidates] = useState<ActionAssignee[]>([]);
  const [selected, setSelected] = useState('');
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidateRevision, setCandidateRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<ResponsibilityHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRevision, setHistoryRevision] = useState(0);
  const gate = useRef(new AccountOperationGeneration());
  const active = useRef(false);
  const submitting = useRef(false);
  useEffect(() => {
    active.current = true; gate.current.transition(accountId);
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user.id !== accountId) {
        active.current = false; gate.current.invalidate(); clearReassignmentAttempts();
        setPending(null); setCandidates([]); setSelected(''); setHistory([]); setHistoryOpen(false);
        setError(null); setHistoryError(null); setBusy(false); setHistoryLoading(false); setCandidatesLoading(false);
      }
    });
    return () => { active.current = false; gate.current.invalidate(); data.subscription.unsubscribe(); };
  }, [accountId, selector.identityId, selector.caseId, action.id]);
  useEffect(() => {
    let current = true; const token = gate.current.capture();
    setCandidates([]); setSelected(''); setCandidatesLoading(false);
    if (action.state !== 'NEEDS_REASSIGNMENT' || pending) return;
    setCandidatesLoading(true);
    void repository.listCandidates({ selector, actionId: action.id, cycleId: action.cycleId }).then(rows => {
      if (current && active.current && gate.current.isCurrent(token)) setCandidates(rows);
    }).catch(caught => {
      if (current && active.current && gate.current.isCurrent(token)) {
        setError(userMessageForSlice1BError(caught)); safeSlice1BDiagnostic('reassignment-candidates', caught);
      }
    }).finally(() => { if (current && active.current && gate.current.isCurrent(token)) setCandidatesLoading(false); });
    return () => { current = false; };
  }, [accountId, selector.identityId, selector.caseId, action.id, action.cycleId, action.state, pending, candidateRevision]);
  useEffect(() => {
    let current = true; const token = gate.current.capture();
    setHistory([]); setHistoryError(null); setHistoryLoading(false);
    if (!historyOpen) return;
    setHistoryLoading(true);
    void repository.listHistory(selector, action.id).then(rows => {
      if (current && active.current && gate.current.isCurrent(token)) setHistory(rows);
    }).catch(caught => {
      if (current && active.current && gate.current.isCurrent(token)) {
        setHistoryError(userMessageForSlice1BError(caught)); safeSlice1BDiagnostic('responsibility-history', caught);
      }
    }).finally(() => { if (current && active.current && gate.current.isCurrent(token)) setHistoryLoading(false); });
    return () => { current = false; };
  }, [accountId, selector.identityId, selector.caseId, action.id, action.cycleId, action.rowVersion, historyOpen, historyRevision]);
  const reassign = async (event?: FormEvent) => {
    event?.preventDefault();
    if (submitting.current || !active.current) return;
    const target = candidates.find(item => `${item.identityId}|${item.membershipId}` === selected);
    if (!pending && (!target || action.state !== 'NEEDS_REASSIGNMENT')) return;
    const attempt = pending ?? newReassignmentAttempt({ selector, actionId: action.id, cycleId: action.cycleId, expectedVersion: action.rowVersion,
      assigneeIdentityId: target!.identityId, assigneeMembershipId: target!.membershipId });
    const token = gate.current.capture(); submitting.current = true; setBusy(true); setError(null);
    try {
      if (!storeReassignmentAttempt(sessionStorage, storageKey, attempt)) throw new Slice1BError('SERVER_ERROR', '目前無法保存重試資料，請稍後再試。');
      setPending(attempt);
      await repository.reassign({ selector, actionId: action.id, cycleId: attempt.cycleId, expectedVersion: attempt.expectedVersion,
        assigneeIdentityId: attempt.assigneeIdentityId, assigneeMembershipId: attempt.assigneeMembershipId }, attempt.key);
      if (!active.current || !gate.current.isCurrent(token)) return;
      removeReassignmentAttempt(sessionStorage, storageKey); setPending(null); setHistoryRevision(value => value + 1);
      await onReassigned();
    } catch (caught) {
      if (!active.current || !gate.current.isCurrent(token)) return;
      if (!isRetrySafeSlice1BError(caught)) { removeReassignmentAttempt(sessionStorage, storageKey); setPending(null); setCandidateRevision(value => value + 1); await onReassigned(); }
      if (!active.current || !gate.current.isCurrent(token)) return;
      setError(userMessageForSlice1BError(caught)); safeSlice1BDiagnostic('reassign-ended-action', caught);
    } finally { submitting.current = false; if (active.current && gate.current.isCurrent(token)) setBusy(false); }
  };
  return <div className="responsibility-panel">
    {candidatesLoading && <p role="status">確認重新指派權限…</p>}
    {!pending && candidates.length > 0 && <form onSubmit={event => void reassign(event)}>
      <label htmlFor={formId}>新協作者<select id={formId} required value={selected} disabled={busy} onChange={event => setSelected(event.target.value)}>
        <option value="">請選擇</option>{candidates.map(candidate => <option key={`${candidate.identityId}|${candidate.membershipId}`} value={`${candidate.identityId}|${candidate.membershipId}`}>
          {candidate.displayName}{candidate.displayName === '未提供姓名' ? ` (${candidate.identityId.slice(-6)})` : ''} · {candidate.relationshipLabel === 'FAMILY' ? '家庭協作者' : candidate.relationshipLabel}
        </option>)}
      </select></label><button type="submit" disabled={busy || !selected}>重新指派</button>
    </form>}
    {pending && <button type="button" disabled={busy} onClick={() => void reassign()}>{busy ? '重新指派中…' : '重試重新指派'}</button>}
    {error && <p role="alert">{error}</p>}
    {error && !pending && action.state === 'NEEDS_REASSIGNMENT' && <button type="button" disabled={candidatesLoading} onClick={() => { setError(null); setCandidateRevision(value => value + 1); }}>更新協作者</button>}
    <details onToggle={event => setHistoryOpen(event.currentTarget.open)}>
      <summary>責任歷史</summary>
      {historyLoading && <p role="status">載入責任歷史…</p>}
      {historyError && <><p role="alert">{historyError}</p><button type="button" onClick={() => setHistoryRevision(value => value + 1)}>重試載入歷史</button></>}
      {historyOpen && !historyLoading && !historyError && history.length === 0 && <p>目前沒有可顯示的責任歷史。</p>}
      <ol className="responsibility-history">{history.map(entry => <li key={entry.cycleId}>
        <h4>{entry.assigneeDisplayName} · {entry.endedAt ? '已結束' : entry.completedAt ? '已完成' : entry.startedAt ? '處理中' : entry.acceptedAt ? '已接受' : '已指派，待接受'}</h4>
        <small title={entry.assigneeMembershipId}>Membership · {entry.assigneeMembershipId.slice(-6)}</small>
        <dl><dt>指派者</dt><dd title={`${entry.assignerIdentityId} / ${entry.assignerMembershipId}`}>Identity · {entry.assignerIdentityId.slice(-6)} / Membership · {entry.assignerMembershipId.slice(-6)}</dd>
          <dt>指派時間</dt><dd>{time(entry.assignedAt)}</dd>
          {entry.acceptedAt && <><dt>接受時間</dt><dd>{time(entry.acceptedAt)}</dd></>}
          {entry.startedAt && <><dt>開始時間</dt><dd>{time(entry.startedAt)}</dd></>}
          {entry.completedAt && <><dt>完成時間</dt><dd>{time(entry.completedAt)}</dd></>}
          {entry.endedAt && <><dt>結束時間</dt><dd>{time(entry.endedAt)} · 權限已撤銷</dd></>}
        </dl>
      </li>)}</ol>
    </details>
  </div>;
}
