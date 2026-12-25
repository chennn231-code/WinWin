export type Slice1BErrorCode =
  | 'UNAUTHENTICATED'
  | 'NOT_FOUND_OR_NOT_AUTHORIZED'
  | 'INVALID_INPUT'
  | 'CONFLICT'
  | 'RETRY_SAFE_FAILURE'
  | 'SERVER_ERROR';

export class Slice1BError extends Error {
  constructor(public readonly safeCode: Slice1BErrorCode, message: string) {
    super(message);
    this.name = 'Slice1BError';
  }
}

const USER_MESSAGES: Record<Slice1BErrorCode, string> = {
  UNAUTHENTICATED: '登入狀態已失效，請重新登入後再試。',
  NOT_FOUND_OR_NOT_AUTHORIZED: '找不到此照顧情境，或目前無法存取。',
  INVALID_INPUT: '請檢查輸入內容後再試。',
  CONFLICT: '此次送出與先前操作不一致，請重新開始。',
  RETRY_SAFE_FAILURE: '尚未確認是否送出，請使用相同內容重試。',
  SERVER_ERROR: '目前無法完成操作，請稍後再試。'
};

export function userMessageForSlice1BError(error: unknown) {
  return error instanceof Slice1BError ? USER_MESSAGES[error.safeCode] : USER_MESSAGES.SERVER_ERROR;
}

export function mapSlice1BBackendError(error: unknown, operation: 'READ' | 'PUBLISH'): Slice1BError {
  const value = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const message = typeof value.message === 'string' ? value.message : '';
  if (message.includes('WINWIN_UNAUTHENTICATED')) {
    return new Slice1BError('UNAUTHENTICATED', USER_MESSAGES.UNAUTHENTICATED);
  }
  if (message.includes('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED')) {
    return new Slice1BError('NOT_FOUND_OR_NOT_AUTHORIZED', USER_MESSAGES.NOT_FOUND_OR_NOT_AUTHORIZED);
  }
  if (message.includes('WINWIN_INVALID_INPUT')) {
    return new Slice1BError('INVALID_INPUT', USER_MESSAGES.INVALID_INPUT);
  }
  if (message.includes('WINWIN_CONFLICT')) {
    return new Slice1BError('CONFLICT', USER_MESSAGES.CONFLICT);
  }
  if (operation === 'PUBLISH') {
    return new Slice1BError('RETRY_SAFE_FAILURE', USER_MESSAGES.RETRY_SAFE_FAILURE);
  }
  return new Slice1BError('SERVER_ERROR', USER_MESSAGES.SERVER_ERROR);
}

export function safeSlice1BDiagnostic(operation: string, error: unknown) {
  const safeCode = error instanceof Slice1BError ? error.safeCode : 'SERVER_ERROR';
  console.warn('WinWin experimental operation failed', { operation, safeCode });
}

export function isRetrySafeSlice1BError(error: unknown) {
  return error instanceof Slice1BError && error.safeCode === 'RETRY_SAFE_FAILURE';
}
