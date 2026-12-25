import type { CaseSelectorDto } from '../slice1b/contracts';
import { callSliceRpc, type Slice1BRpcClient } from '../slice1b/sliceRpc';
import { Slice1BError } from '../slice1b/slice1bErrors';
import type { ActionAssignee } from '../slice1c/contracts';

export interface EndedActionSelector {
  selector: CaseSelectorDto;
  actionId: string;
  cycleId: string;
}
export interface ReassignEndedActionCommand extends EndedActionSelector {
  expectedVersion: number;
  assigneeIdentityId: string;
  assigneeMembershipId: string;
}
export interface ResponsibilityHistory {
  cycleId: string;
  assigneeIdentityId: string;
  assigneeMembershipId: string;
  assigneeDisplayName: string;
  assignerIdentityId: string;
  assignerMembershipId: string;
  assignedAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  endReason: 'ACCESS_REVOKED' | null;
  successorCycleId: string | null;
}
function invalid(): never { throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。'); }
function text(value: unknown): string { return typeof value === 'string' && value.length > 0 ? value : invalid(); }
function nullableText(value: unknown): string | null { return value === null ? null : text(value); }
function rows(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) return invalid();
  return data.map(row => row && typeof row === 'object' && !Array.isArray(row) ? row as Record<string, unknown> : invalid());
}
function args(selection: EndedActionSelector) {
  return { p_selected_identity_id: selection.selector.identityId, p_case_id: selection.selector.caseId,
    p_action_id: selection.actionId, p_cycle_id: selection.cycleId };
}
export class SupabaseActionReassignmentRepository {
  constructor(private readonly client: Slice1BRpcClient, private readonly timeoutMs = 10_000) {}
  async listCandidates(selection: EndedActionSelector): Promise<ActionAssignee[]> {
    return rows(await callSliceRpc(this.client, 'winwin_list_action_reassignment_candidates', args(selection), 'READ', this.timeoutMs))
      .map(row => ({ identityId: text(row.identity_id), membershipId: text(row.membership_id), displayName: text(row.display_name), relationshipLabel: text(row.relationship_label) }));
  }
  async reassign(command: ReassignEndedActionCommand, idempotencyKey: string) {
    const data = rows(await callSliceRpc(this.client, 'winwin_reassign_ended_action', { ...args(command),
      p_expected_version: command.expectedVersion, p_assignee_identity_id: command.assigneeIdentityId,
      p_assignee_membership_id: command.assigneeMembershipId, p_idempotency_key: idempotencyKey }, 'PUBLISH', this.timeoutMs));
    if (data.length !== 1) return invalid();
    const row = data[0];
    if (row.action_id !== command.actionId || row.predecessor_cycle_id !== command.cycleId || row.cycle_id === command.cycleId || row.row_version !== 1) return invalid();
    return { actionId: text(row.action_id), predecessorCycleId: text(row.predecessor_cycle_id), cycleId: text(row.cycle_id), assignedAt: text(row.assigned_at), rowVersion: 1 as const };
  }
  async listHistory(selector: CaseSelectorDto, actionId: string): Promise<ResponsibilityHistory[]> {
    return rows(await callSliceRpc(this.client, 'winwin_list_action_responsibility_history', {
      p_selected_identity_id: selector.identityId, p_case_id: selector.caseId, p_action_id: actionId }, 'READ', this.timeoutMs)).map(row => {
      const entry: ResponsibilityHistory = { cycleId: text(row.cycle_id), assigneeIdentityId: text(row.assignee_identity_id), assigneeMembershipId: text(row.assignee_membership_id),
        assigneeDisplayName: text(row.assignee_display_name), assignerIdentityId: text(row.assigner_identity_id), assignerMembershipId: text(row.assigner_membership_id),
        assignedAt: text(row.assigned_at), acceptedAt: nullableText(row.accepted_at), startedAt: nullableText(row.started_at), completedAt: nullableText(row.completed_at),
        endedAt: nullableText(row.ended_at), endReason: row.end_reason === null || row.end_reason === 'ACCESS_REVOKED' ? row.end_reason : invalid(), successorCycleId: nullableText(row.successor_cycle_id) };
      if ((entry.startedAt !== null && entry.acceptedAt === null) || (entry.completedAt !== null && (entry.startedAt === null || entry.endedAt !== null))
        || ((entry.endedAt === null) !== (entry.endReason === null)) || (entry.successorCycleId !== null && (entry.endedAt === null || entry.successorCycleId === entry.cycleId))) return invalid();
      return entry;
    });
  }
}
