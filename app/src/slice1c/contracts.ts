import type { CaseSelectorDto } from '../slice1b/contracts';

export interface ActionAssignee {
  identityId: string;
  membershipId: string;
  displayName: string;
  relationshipLabel: string;
}
export interface AssignedAction {
  id: string;
  sourceVersionId: string;
  title: string;
  reason: string;
  dueAt: string | null;
  cycleId: string;
  assigneeIdentityId: string;
  assigneeMembershipId: string;
  assigneeDisplayName: string;
  state: 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'NEEDS_REASSIGNMENT';
  assignedAt: string;
  rowVersion: number;
  canAccept: boolean;
  acceptedByIdentityId: string | null;
  acceptedByMembershipId: string | null;
  acceptedAt: string | null;
  canStart: boolean;
  startedByIdentityId: string | null;
  startedByMembershipId: string | null;
  startedAt: string | null;
  canComplete: boolean;
  completedByIdentityId: string | null;
  completedByMembershipId: string | null;
  completedAt: string | null;
}
export interface AcceptActionCommand {
  selector: CaseSelectorDto;
  actionId: string;
  cycleId: string;
  expectedVersion: number;
}
export type StartActionCommand = AcceptActionCommand;
export type CompleteActionCommand = AcceptActionCommand;
export interface CreateAssignedActionCommand {
  selector: CaseSelectorDto;
  sourceVersionId: string;
  assigneeIdentityId: string;
  assigneeMembershipId: string;
  title: string;
  reason: string;
  dueAt: string | null;
}
export function canonicalActionPayload(command: CreateAssignedActionCommand) {
  return JSON.stringify({ identity: command.selector.identityId, case: command.selector.caseId,
    source: command.sourceVersionId, assignee: command.assigneeIdentityId, membership: command.assigneeMembershipId,
    title: command.title.trim(), reason: command.reason.trim(), dueAt: command.dueAt });
}
export async function actionRequestDigest(command: CreateAssignedActionCommand) {
  const bytes = new TextEncoder().encode(canonicalActionPayload(command));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
