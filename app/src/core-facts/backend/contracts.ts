/** WinWin canonical facts only. No Prototype DTO or inferred care facts. */
export interface MinimalCareNeedDto {
  readonly careNeedId: string;
  readonly caseId: string;
  readonly label: string;
}

/** Client context for request isolation; accountId is never an authority claim. */
export interface CoreFactReadContext {
  readonly accountId: string;
  readonly selectedIdentityId: string;
  readonly caseId: string;
}

export const UNAVAILABLE_CARE_NEED_FACTS = Object.freeze({
  activityCategory: 'UNAVAILABLE',
  careTime: 'UNAVAILABLE',
  recurrence: 'UNAVAILABLE',
  primaryCaregiver: 'UNAVAILABLE',
  responsibilityAssignment: 'UNAVAILABLE',
  visibilityScope: 'UNAVAILABLE',
  sourceProvenance: 'UNAVAILABLE'
} as const);

export interface MinimalCareNeedReadResult {
  readonly caseId: string;
  readonly careNeeds: readonly MinimalCareNeedDto[];
  readonly unavailableFacts: typeof UNAVAILABLE_CARE_NEED_FACTS;
  readonly freshness: {
    /** Local request generation and receipt time, not a server revision. */
    readonly requestGeneration: number;
    readonly receivedAt: string;
    readonly serverAsOf: 'UNAVAILABLE';
    readonly serverRevision: 'UNAVAILABLE';
  };
}

export type CoreFactReadErrorCode =
  | 'CONTEXT_REQUIRED' | 'INVALID_CONTEXT' | 'INVALID_REQUEST'
  | 'NOT_FOUND_OR_NOT_AUTHORIZED' | 'INVALID_RESPONSE'
  | 'RPC_ERROR' | 'NETWORK_ERROR' | 'TIMEOUT' | 'CANCELLED' | 'STALE_CONTEXT';

export class CoreFactReadError extends Error {
  constructor(readonly code: CoreFactReadErrorCode) {
    super(code); // Never expose server errors, private metadata or response bodies.
    this.name = 'CoreFactReadError';
  }
}

export interface CoreFactReadOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export interface CoreFactReadRepository {
  /** Caller must update this on Auth account, identity and case transitions. */
  setContext(context: CoreFactReadContext | null): void;
  /** Use on session invalidation, even when the selected context has not changed. */
  invalidate(): void;
  readCareNeeds(options?: CoreFactReadOptions): Promise<MinimalCareNeedReadResult>;
}
