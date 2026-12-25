import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearReassignmentAttempts } from '../slice1h/reassignmentAttempts';
import {
  choosePublicationAttempt,
  pendingPublicationAttemptForAccount,
  reconcileDiscoveryAuthorization,
  publicationRequestDigest,
  AccountOperationGeneration,
  type AuthorizedContextDto,
  type CareNeedDto,
  type CareUpdateDto,
  type CaseSelectorDto,
  type PendingPublicationAttempt,
  type PublishCareUpdateCommand,
  type StoredPendingPublicationAttempt,
  type AccountOperationToken
} from './contracts';
import { isRetrySafeSlice1BError, safeSlice1BDiagnostic, userMessageForSlice1BError } from './slice1bErrors';
import { SupabaseCareUpdateRepository } from './supabaseCareUpdateRepository';

const repository = new SupabaseCareUpdateRepository(supabase);
const RETRY_STORAGE_KEY = 'winwin.slice1b.pending-publication';

interface Slice1BState {
  session: Session | null;
  authLoading: boolean;
  contexts: AuthorizedContextDto[];
  selected: CaseSelectorDto | null;
  careNeeds: CareNeedDto[];
  updates: CareUpdateDto[];
  loading: boolean;
  publishing: boolean;
  error: string | null;
  success: string | null;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  selectContext(selector: CaseSelectorDto): Promise<void>;
  publish(command: PublishCareUpdateCommand): Promise<void>;
  refresh(): Promise<void>;
  clearMessage(): void;
}

const Context = createContext<Slice1BState | null>(null);

function readPendingAttempt(accountId: string): PendingPublicationAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(RETRY_STORAGE_KEY) ?? 'null') as unknown;
    if (!value || typeof value !== 'object') return null;
    const candidate = value as Record<string, unknown>;
    if (typeof candidate.accountId !== 'string') return null;
    if (typeof candidate.idempotencyKey !== 'string' || typeof candidate.requestDigest !== 'string') return null;
    if (candidate.status !== 'PENDING' && candidate.status !== 'UNKNOWN') return null;
    return pendingPublicationAttemptForAccount(candidate as unknown as StoredPendingPublicationAttempt, accountId);
  } catch {
    return null;
  }
}

function writePendingAttempt(value: PendingPublicationAttempt | null, accountId?: string) {
  if (value && accountId) sessionStorage.setItem(RETRY_STORAGE_KEY, JSON.stringify({ ...value, accountId }));
  else sessionStorage.removeItem(RETRY_STORAGE_KEY);
}

export function Slice1BProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [contexts, setContexts] = useState<AuthorizedContextDto[]>([]);
  const [selected, setSelected] = useState<CaseSelectorDto | null>(null);
  const [careNeeds, setCareNeeds] = useState<CareNeedDto[]>([]);
  const [updates, setUpdates] = useState<CareUpdateDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const accountRef = useRef<string | null>(null);
  const selectedRef = useRef<CaseSelectorDto | null>(null);
  const operationGenerationRef = useRef(new AccountOperationGeneration());

  const setCurrentSelection = useCallback((value: CaseSelectorDto | null) => {
    selectedRef.current = value;
    setSelected(value);
  }, []);

  const clearSelectionState = useCallback(() => {
    setCurrentSelection(null);
    setCareNeeds([]);
    setUpdates([]);
    setError(null);
    setSuccess(null);
    setPublishing(false);
  }, [setCurrentSelection]);

  const clearAccountState = useCallback(() => {
    setContexts([]);
    clearSelectionState();
    setLoading(false);
  }, [clearSelectionState]);

  const currentOperation = useCallback(() => operationGenerationRef.current.capture(), []);
  const operationIsCurrent = useCallback((operation: AccountOperationToken) =>
    operationGenerationRef.current.isCurrent(operation), []);

  const loadSelection = useCallback(async (
    selector: CaseSelectorDto,
    operation: AccountOperationToken = currentOperation()
  ) => {
    if (!operationIsCurrent(operation)) return;
    setLoading(true);
    setError(null);
    try {
      const [caseContext, careUpdates] = await Promise.all([
        repository.listCaseCareContext(selector),
        repository.listCareUpdates(selector)
      ]);
      if (!operationIsCurrent(operation)) return;
      setCurrentSelection(selector);
      setCareNeeds(caseContext.careNeeds);
      setUpdates(careUpdates);
    } catch (caught) {
      if (!operationIsCurrent(operation)) return;
      safeSlice1BDiagnostic('load-case-context', caught);
      setError(userMessageForSlice1BError(caught));
      setCurrentSelection(null);
      setCareNeeds([]);
      setUpdates([]);
    } finally {
      if (operationIsCurrent(operation)) setLoading(false);
    }
  }, [currentOperation, operationIsCurrent, setCurrentSelection]);

  const discover = useCallback(async () => {
    let operation = operationGenerationRef.current.invalidate();
    if (!operationIsCurrent(operation)) return;
    setLoading(true);
    setError(null);
    try {
      const discovered = await repository.listAuthorizedContexts();
      if (!operationIsCurrent(operation)) return;
      operation = operationGenerationRef.current.invalidate();
      const reconciliation = reconcileDiscoveryAuthorization(discovered, selectedRef.current);
      setContexts(reconciliation.contexts);
      const { selectionRemainsAuthorized } = reconciliation;
      if (!selectionRemainsAuthorized) clearSelectionState();
      if (discovered.length === 1) {
        await loadSelection({ identityId: discovered[0].identityId, caseId: discovered[0].caseId }, operation);
      }
    } catch (caught) {
      if (!operationIsCurrent(operation)) return;
      operation = operationGenerationRef.current.invalidate();
      const reconciliation = reconcileDiscoveryAuthorization(null, selectedRef.current);
      setContexts(reconciliation.contexts);
      clearSelectionState();
      safeSlice1BDiagnostic('discover-contexts', caught);
      setError(userMessageForSlice1BError(caught));
    } finally {
      if (operationIsCurrent(operation)) setLoading(false);
    }
  }, [clearSelectionState, currentOperation, loadSelection, operationIsCurrent]);

  useEffect(() => {
    let active = true;
    const applySession = (next: Session | null) => {
      if (!active) return;
      const nextAccount = next?.user.id ?? null;
      const accountChanged = accountRef.current !== nextAccount;
      operationGenerationRef.current.transition(nextAccount);
      if (accountChanged) {
        clearAccountState();
        if (!nextAccount || (accountRef.current && accountRef.current !== nextAccount)) { writePendingAttempt(null); clearReassignmentAttempts(); }
        else if (nextAccount) readPendingAttempt(nextAccount);
      }
      accountRef.current = nextAccount;
      setSession(next);
      setAuthLoading(false);
      if (next) void discover();
    };
    void supabase.auth.getSession().then(({ data }) => applySession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => applySession(next));
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [clearAccountState, discover]);

  const selectContext = useCallback(async (selector: CaseSelectorDto) => {
    const allowed = contexts.some((item) => item.identityId === selector.identityId && item.caseId === selector.caseId);
    if (!allowed) {
      setError('只能選擇目前帳號已授權的照顧情境。');
      return;
    }
    setSuccess(null);
    await loadSelection(selector, currentOperation());
  }, [contexts, loadSelection]);

  const refresh = useCallback(async () => {
    const operation = currentOperation();
    if (selected) await loadSelection(selected, operation);
    else if (session) await discover();
  }, [currentOperation, discover, loadSelection, selected, session]);

  const publish = useCallback(async (command: PublishCareUpdateCommand) => {
    if (publishing) return;
    const allowed = contexts.some((item) => item.identityId === command.selector.identityId
      && item.caseId === command.selector.caseId && item.canPublishCareUpdate);
    if (!allowed) {
      setError('目前帳號沒有在此照顧情境發布近況的權限。');
      return;
    }
    const operation = currentOperation();
    const accountId = session?.user.id;
    if (!accountId) {
      setError('請先登入後再發布照顧近況。');
      return;
    }
    setPublishing(true);
    setError(null);
    setSuccess(null);
    const digest = await publicationRequestDigest(command);
    if (!operationIsCurrent(operation)) return;
    const attempt = choosePublicationAttempt(readPendingAttempt(accountId), digest);
    writePendingAttempt(attempt, accountId);
    try {
      await repository.publishCareUpdate(command, attempt.idempotencyKey);
      if (!operationIsCurrent(operation)) return;
      writePendingAttempt(null);
      setSuccess('照顧近況已發布。');
      await loadSelection(command.selector, operation);
    } catch (caught) {
      if (!operationIsCurrent(operation)) return;
      safeSlice1BDiagnostic('publish-care-update', caught);
      writePendingAttempt(isRetrySafeSlice1BError(caught) ? { ...attempt, status: 'UNKNOWN' } : null, accountId);
      setError(userMessageForSlice1BError(caught));
    } finally {
      if (operationIsCurrent(operation)) setPublishing(false);
    }
  }, [contexts, currentOperation, loadSelection, operationIsCurrent, publishing, session]);

  const value = useMemo<Slice1BState>(() => ({
    session, authLoading, contexts, selected, careNeeds, updates, loading, publishing, error, success,
    signIn: async (email, password) => {
      const operation = currentOperation();
      setError(null);
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError && operationIsCurrent(operation)) setError('登入失敗，請檢查帳號資訊。');
    },
    signOut: async () => { await supabase.auth.signOut(); },
    selectContext, publish, refresh,
    clearMessage: () => { setError(null); setSuccess(null); }
  }), [authLoading, careNeeds, contexts, currentOperation, error, loading, operationIsCurrent, publish, publishing, refresh, selected, selectContext, session, success, updates]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSlice1B() {
  const value = useContext(Context);
  if (!value) throw new Error('Slice1BProvider is required');
  return value;
}
