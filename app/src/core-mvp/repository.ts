import type { Slice1BRpcClient } from '../slice1b/sliceRpc';
import { CoreError, type CoreRepository, type OwnIdentity, type WorkspaceEntry } from './contracts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const invalid = (): never => { throw new CoreError('INVALID_RESPONSE'); };
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid();
function id(value: unknown): string { return typeof value === 'string' && uuid.test(value) ? value.toLowerCase() : invalid(); }
function keys(value: Record<string, unknown>, expected: string[]) {
  if (Object.keys(value).sort().join(',') !== [...expected].sort().join(',')) invalid();
}
export function decodeOwnIdentity(data: unknown): OwnIdentity {
  const row = object(data);
  if (row.status === 'READY') { keys(row, ['status', 'identity_id']); return { status: 'READY', identityId: id(row.identity_id) }; }
  if (row.status === 'ENROLLMENT_REQUIRED' || row.status === 'RECOVERY_REQUIRED') {
    keys(row, ['status']); return { status: row.status };
  }
  return invalid();
}
export function decodeEntries(data: unknown, identityId: string): WorkspaceEntry[] {
  if (!Array.isArray(data)) return invalid();
  const seen = new Set<string>();
  return data.map(value => {
    const row = object(value);
    keys(row, ['identity_id','case_id','can_open_case_context','can_read_shared_records','can_invite_members','can_request_membership_revocation']);
    const bool = (key: string) => typeof row[key] === 'boolean' ? row[key] as boolean : invalid();
    const entry = { identityId: id(row.identity_id), caseId: id(row.case_id), canOpenCaseContext: bool('can_open_case_context'),
      canReadSharedRecords: bool('can_read_shared_records'), canInviteMembers: bool('can_invite_members'),
      canRequestMembershipRevocation: bool('can_request_membership_revocation') };
    if (entry.identityId !== identityId || seen.has(entry.caseId) || !(entry.canOpenCaseContext || entry.canReadSharedRecords)) return invalid();
    seen.add(entry.caseId); return entry;
  });
}
export class SupabaseCoreRepository implements CoreRepository {
  constructor(private readonly client: Slice1BRpcClient, private readonly timeoutMs = 10_000) {}
  private async call(name: string, args?: Record<string, unknown>, signal?: AbortSignal) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let rejectStopped!: (error: Error) => void;
    const stopped = new Promise<never>((_, reject) => { rejectStopped = reject; });
    const cancel = () => { controller.abort(); rejectStopped(new CoreError('UNAVAILABLE')); };
    if (signal?.aborted) throw new CoreError('UNAVAILABLE');
    signal?.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => { controller.abort(); rejectStopped(new CoreError('TIMEOUT')); }, this.timeoutMs);
    try {
      const call = this.client.rpc(name, args);
      const response = await Promise.race([Promise.resolve(call.abortSignal?.(controller.signal) ?? call), stopped]);
      if (response.error) {
        const error = object(response.error);
        if (error.message === 'WINWIN_PASSWORD_SIGNIN_REQUIRED' || error.message === 'WINWIN_SESSION_REVOKED' || error.message === 'WINWIN_RECOVERY_SESSION_RESTRICTED' || error.message === 'WINWIN_UNAUTHENTICATED' || error.code === 'PGRST301' || error.code === 'PGRST303') throw new CoreError('AUTH');
        if (error.message === 'WINWIN_ACCOUNT_NOT_ELIGIBLE') throw new CoreError('INELIGIBLE');
        throw new CoreError('UNAVAILABLE');
      }
      return response.data;
    } catch (error) { throw error instanceof CoreError ? error : new CoreError('UNAVAILABLE'); }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  }
  async getOwnIdentity(signal?: AbortSignal) { return decodeOwnIdentity(await this.call('winwin_get_own_identity', undefined, signal)); }
  async enroll(signal?: AbortSignal) { return decodeOwnIdentity(await this.call('winwin_enroll_current_account', undefined, signal)); }
  async listEntries(identityId: string, signal?: AbortSignal) {
    return decodeEntries(await this.call('winwin_list_workspace_entries', { p_selected_identity_id: id(identityId) }, signal), identityId.toLowerCase());
  }
}
