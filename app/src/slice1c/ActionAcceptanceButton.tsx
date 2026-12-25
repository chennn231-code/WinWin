import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { CaseSelectorDto } from '../slice1b/contracts';
import { isRetrySafeSlice1BError, safeSlice1BDiagnostic, userMessageForSlice1BError } from '../slice1b/slice1bErrors';
import type { AssignedAction } from './contracts';
import { SupabaseActionRepository } from './supabaseActionRepository';

const PREFIXES = { accept: 'winwin.slice1d.accept:', start: 'winwin.slice1e.start:', complete: 'winwin.slice1f.complete:' };
const repository = new SupabaseActionRepository(supabase);
interface Attempt { key: string; expectedVersion: number }
export function clearAcceptanceAttempts() {
  for (const key of Object.keys(sessionStorage)) if (Object.values(PREFIXES).some(prefix => key.startsWith(prefix))) sessionStorage.removeItem(key);
}
function readAttempt(key: string, expectedVersion: number): Attempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    return value && typeof value.key === 'string' && /^[0-9a-f-]{36}$/i.test(value.key) && value.expectedVersion === expectedVersion ? value : null;
  } catch { return null; }
}

interface TransitionProps {
  action: AssignedAction; selector: CaseSelectorDto; accountId: string; onAccepted: () => Promise<void>;
}
export function ActionAcceptanceButton(props: TransitionProps) { return <ActionTransitionButton {...props} mode="accept" />; }
export function ActionStartButton(props: TransitionProps) { return <ActionTransitionButton {...props} mode="start" />; }
export function ActionCompleteButton(props: TransitionProps) { return <ActionTransitionButton {...props} mode="complete" />; }
function ActionTransitionButton({ action, selector, accountId, onAccepted, mode }: TransitionProps & { mode: 'accept' | 'start' | 'complete' }) {
  // Opaque command selectors only; never persist names, reasons, credentials or authority proofs.
  const storageKey = `${PREFIXES[mode]}${accountId}:${selector.identityId}:${selector.caseId}:${action.id}:${action.cycleId}`;
  const [pending, setPending] = useState(() => readAttempt(storageKey, mode === 'accept' ? 1 : mode === 'start' ? 2 : 3));
  const eligible = mode === 'accept' ? action.canAccept : mode === 'start' ? action.canStart : action.canComplete;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(false);
  const submitting = useRef(false);
  useEffect(() => {
    current.current = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user.id !== accountId) { current.current = false; clearAcceptanceAttempts(); setPending(null); setError(null); }
    });
    return () => { current.current = false; data.subscription.unsubscribe(); };
  }, [accountId]);
  const accept = async () => {
    if (submitting.current || !current.current || (!pending && !eligible)) return;
    submitting.current = true; setBusy(true); setError(null);
    const attempt = pending ?? { key: crypto.randomUUID(), expectedVersion: action.rowVersion };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(attempt));
      setPending(attempt);
      const command = { selector, actionId: action.id, cycleId: action.cycleId, expectedVersion: attempt.expectedVersion };
      if (mode === 'accept') await repository.acceptAction(command, attempt.key);
      else if (mode === 'start') await repository.startAction(command, attempt.key);
      else await repository.completeAction(command, attempt.key);
      if (!current.current) return;
      sessionStorage.removeItem(storageKey); setPending(null);
      await onAccepted();
    } catch (caught) {
      if (!current.current) return;
      if (!isRetrySafeSlice1BError(caught)) { sessionStorage.removeItem(storageKey); setPending(null); await onAccepted(); }
      setError(userMessageForSlice1BError(caught)); safeSlice1BDiagnostic(`${mode}-action`, caught);
    } finally { submitting.current = false; if (current.current) setBusy(false); }
  };
  return <>
    {(eligible || pending) && <button type="button" disabled={busy} onClick={() => void accept()}>
      {mode === 'accept' ? (busy ? '接受中…' : pending ? '重試接受' : '接受指派') : mode === 'start' ? (busy ? '開始中…' : pending ? '重試開始' : '開始處理') : (busy ? '完成中…' : pending ? '重試完成' : '完成處理')}
    </button>}
    {error && <p role="alert">{error}</p>}
  </>;
}
