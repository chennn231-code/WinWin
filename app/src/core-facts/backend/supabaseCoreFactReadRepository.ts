import type { Slice1BRpcClient } from '../../slice1b/sliceRpc';
import {
  CoreFactReadError, UNAVAILABLE_CARE_NEED_FACTS,
  type CoreFactReadContext, type CoreFactReadErrorCode, type CoreFactReadOptions,
  type CoreFactReadRepository, type MinimalCareNeedDto, type MinimalCareNeedReadResult
} from './contracts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);
const invalid = (): never => { throw new CoreFactReadError('INVALID_RESPONSE'); };

function decode(data: unknown, caseId: string): readonly MinimalCareNeedDto[] {
  if (!Array.isArray(data)) return invalid();
  if (data.length === 0) throw new CoreFactReadError('NOT_FOUND_OR_NOT_AUTHORIZED');
  const seen = new Set<string>();
  const needs: MinimalCareNeedDto[] = [];
  for (const row of data) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) return invalid();
    const keys = Object.keys(row).sort();
    if (keys.length !== 3 || keys.join(',') !== 'care_need_id,care_need_label,case_id') return invalid();
    if (!isUuid(row.case_id) || row.case_id.toLowerCase() !== caseId) return invalid();
    if (row.care_need_id === null && row.care_need_label === null) {
      if (data.length !== 1) return invalid();
      return Object.freeze([]);
    }
    if (!isUuid(row.care_need_id) || typeof row.care_need_label !== 'string') return invalid();
    const label = row.care_need_label;
    // Match PostgreSQL char_length and btrim(TEXT)'s default ASCII-space trim.
    if ([...label].length < 1 || [...label].length > 120 || /^ | $/.test(label)) return invalid();
    const careNeedId = row.care_need_id.toLowerCase();
    if (seen.has(careNeedId)) return invalid();
    seen.add(careNeedId);
    needs.push(Object.freeze({ careNeedId, caseId, label }));
  }
  return Object.freeze(needs);
}

/**
 * Reads only winwin_list_case_care_context. Backend RECORD_VIEW + CASE remains
 * the sole authority. No cache: every read rechecks current backend authority.
 * Generation suppresses stale delivery only; it cannot recall delivered data
 * or guarantee immediate awareness of revocation after the server checked it.
 */
export class SupabaseCoreFactReadRepository implements CoreFactReadRepository {
  private context: CoreFactReadContext | null = null;
  private generation = 0;
  private cancelPending?: (code: CoreFactReadErrorCode) => void;

  constructor(private readonly client: Slice1BRpcClient) {}

  setContext(context: CoreFactReadContext | null): void {
    // Invalidate first so an invalid next selection cannot leave an old read live.
    this.invalidate();
    this.context = null;
    if (context === null) return;
    if (!isUuid(context.accountId) || !isUuid(context.selectedIdentityId) || !isUuid(context.caseId)) {
      throw new CoreFactReadError('INVALID_CONTEXT');
    }
    this.context = Object.freeze({
      accountId: context.accountId.toLowerCase(),
      selectedIdentityId: context.selectedIdentityId.toLowerCase(),
      caseId: context.caseId.toLowerCase()
    });
  }

  invalidate(): void {
    this.generation += 1;
    this.cancelPending?.('STALE_CONTEXT');
    this.cancelPending = undefined;
  }

  async readCareNeeds(options: CoreFactReadOptions = {}): Promise<MinimalCareNeedReadResult> {
    this.invalidate(); // Latest request wins, including refreshes in one context.
    const generation = this.generation;
    const context = this.context;
    if (!context) throw new CoreFactReadError('CONTEXT_REQUIRED');
    const timeoutMs = options.timeoutMs ?? 10_000;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
      throw new CoreFactReadError('INVALID_REQUEST');
    }
    if (options.signal?.aborted) throw new CoreFactReadError('CANCELLED');
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failure: CoreFactReadError | undefined;
    let rejectStopped!: (error: CoreFactReadError) => void;
    const stopped = new Promise<never>((_resolve, reject) => { rejectStopped = reject; });
    const stop = (code: CoreFactReadErrorCode) => {
      if (failure) return;
      failure = new CoreFactReadError(code);
      rejectStopped(failure);
      controller.abort();
    };
    const onCancel = () => stop('CANCELLED');
    this.cancelPending = stop;
    options.signal?.addEventListener('abort', onCancel, { once: true });
    timer = setTimeout(() => stop('TIMEOUT'), timeoutMs);
    try {
      const call = this.client.rpc('winwin_list_case_care_context', {
        p_selected_identity_id: context.selectedIdentityId,
        p_case_id: context.caseId
      });
      const request = call.abortSignal?.(controller.signal) ?? call;
      const response = await Promise.race([Promise.resolve(request), stopped]);
      if (generation !== this.generation) throw new CoreFactReadError('STALE_CONTEXT');
      if (failure) throw failure;
      if (!response || typeof response !== 'object' || !('data' in response) || !('error' in response)) {
        return invalid();
      }
      if (response.error != null) throw new CoreFactReadError('RPC_ERROR');
      const careNeeds = decode(response.data, context.caseId);
      return Object.freeze({
        caseId: context.caseId, careNeeds, unavailableFacts: UNAVAILABLE_CARE_NEED_FACTS,
        freshness: Object.freeze({
          requestGeneration: generation, receivedAt: new Date().toISOString(),
          serverAsOf: 'UNAVAILABLE', serverRevision: 'UNAVAILABLE'
        })
      });
    } catch (error) {
      if (generation !== this.generation) throw new CoreFactReadError('STALE_CONTEXT');
      if (failure) throw failure;
      throw error instanceof CoreFactReadError ? error : new CoreFactReadError('NETWORK_ERROR');
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCancel);
      if (this.cancelPending === stop) this.cancelPending = undefined;
    }
  }
}
