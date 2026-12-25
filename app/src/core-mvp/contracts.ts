export type OwnIdentity = { status: 'READY'; identityId: string }
  | { status: 'ENROLLMENT_REQUIRED' | 'RECOVERY_REQUIRED' };
export interface WorkspaceEntry {
  identityId: string;
  caseId: string;
  canOpenCaseContext: boolean;
  canReadSharedRecords: boolean;
  canInviteMembers: boolean;
  canRequestMembershipRevocation: boolean;
}
export interface CoreRepository {
  getOwnIdentity(signal?: AbortSignal): Promise<OwnIdentity>;
  enroll(signal?: AbortSignal): Promise<OwnIdentity>;
  listEntries(identityId: string, signal?: AbortSignal): Promise<WorkspaceEntry[]>;
}
export class CoreError extends Error {
  constructor(readonly code: 'AUTH' | 'INELIGIBLE' | 'UNAVAILABLE' | 'INVALID_RESPONSE' | 'TIMEOUT') { super(code); }
}
export function coreErrorMessage(error: unknown): string {
  if (error instanceof CoreError && error.code === 'INELIGIBLE') return '此帳號目前不符合使用條件，請確認電子郵件驗證或切換帳號。';
  if (error instanceof CoreError && error.code === 'AUTH') return '登入已失效，請重新登入。';
  return '目前無法確認資料，請稍後重試。';
}
