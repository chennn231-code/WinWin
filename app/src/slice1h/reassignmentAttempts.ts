import type { ReassignEndedActionCommand } from './supabaseActionReassignmentRepository';
export const REASSIGNMENT_PREFIX = 'winwin.slice1h.reassign:';
export interface ReassignmentAttempt {
  key: string;
  cycleId: string;
  expectedVersion: number;
  assigneeIdentityId: string;
  assigneeMembershipId: string;
}
type AttemptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function reassignmentStorageKey(accountId: string, command: Pick<ReassignEndedActionCommand, 'selector' | 'actionId'>) {
  return `${REASSIGNMENT_PREFIX}${accountId}:${command.selector.identityId}:${command.selector.caseId}:${command.actionId}`;
}
export function readReassignmentAttempt(storage: AttemptStorage, key: string): ReassignmentAttempt | null {
  try {
    const value = JSON.parse(storage.getItem(key) ?? 'null');
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).sort().join(',') !== 'assigneeIdentityId,assigneeMembershipId,cycleId,expectedVersion,key'
      || ![1, 2, 3].includes(value.expectedVersion)
      || !['key', 'cycleId', 'assigneeIdentityId', 'assigneeMembershipId'].every(field => typeof value[field] === 'string' && uuid.test(value[field]))) return null;
    return value as ReassignmentAttempt;
  } catch { return null; }
}
export function newReassignmentAttempt(command: ReassignEndedActionCommand): ReassignmentAttempt {
  return { key: crypto.randomUUID(), cycleId: command.cycleId, expectedVersion: command.expectedVersion,
    assigneeIdentityId: command.assigneeIdentityId, assigneeMembershipId: command.assigneeMembershipId };
}
export function storeReassignmentAttempt(storage: AttemptStorage, key: string, attempt: ReassignmentAttempt): boolean {
  try {
    storage.setItem(key, JSON.stringify({ key: attempt.key, cycleId: attempt.cycleId, expectedVersion: attempt.expectedVersion,
      assigneeIdentityId: attempt.assigneeIdentityId, assigneeMembershipId: attempt.assigneeMembershipId }));
    return true;
  } catch { return false; }
}
export function removeReassignmentAttempt(storage: AttemptStorage, key: string) {
  try { storage.removeItem(key); } catch { /* The server receipt remains authoritative. */ }
}
export function clearReassignmentAttempts(storage: AttemptStorage = sessionStorage) {
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) if (key?.startsWith(REASSIGNMENT_PREFIX)) storage.removeItem(key);
  } catch { /* Restricted browser storage must not prevent account cleanup. */ }
}
