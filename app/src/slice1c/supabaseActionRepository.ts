import type { CaseSelectorDto } from '../slice1b/contracts';
import { callSliceRpc, type Slice1BRpcClient } from '../slice1b/sliceRpc';
import { Slice1BError } from '../slice1b/slice1bErrors';
import type { AcceptActionCommand, StartActionCommand, CompleteActionCommand, ActionAssignee, AssignedAction, CreateAssignedActionCommand } from './contracts';

function invalid(): never { throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。'); }
function text(value: unknown): string { return typeof value === 'string' && value.length > 0 ? value : invalid(); }
function nullableText(value: unknown): string | null { return value === null ? null : text(value); }
function version(value: unknown): number { return value === 1 || value === 2 || value === 3 || value === 4 ? value : invalid(); }
function rows(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) return invalid();
  return data.map((row) => row && typeof row === 'object' && !Array.isArray(row) ? row as Record<string, unknown> : invalid());
}
function selectorArgs(selector: CaseSelectorDto) {
  return { p_selected_identity_id: selector.identityId, p_case_id: selector.caseId };
}

export class SupabaseActionRepository {
  constructor(private readonly client: Slice1BRpcClient, private readonly timeoutMs = 10_000) {}

  async listAssignees(selector: CaseSelectorDto, sourceVersionId: string): Promise<ActionAssignee[]> {
    const data = await callSliceRpc(this.client, 'winwin_list_action_assignees', { ...selectorArgs(selector), p_source_version_id: sourceVersionId }, 'READ', this.timeoutMs);
    return rows(data).map((row) => ({ identityId: text(row.identity_id), membershipId: text(row.membership_id),
      displayName: text(row.display_name), relationshipLabel: text(row.relationship_label) }));
  }
  async listActions(selector: CaseSelectorDto): Promise<AssignedAction[]> {
    const data = await callSliceRpc(this.client, 'winwin_list_actions', selectorArgs(selector), 'READ', this.timeoutMs);
    return rows(data).map((row) => {
      const action: AssignedAction = { id: text(row.action_id), sourceVersionId: text(row.source_version_id),
      title: text(row.title), reason: text(row.reason), dueAt: row.due_at === null ? null : text(row.due_at),
      cycleId: text(row.cycle_id), assigneeIdentityId: text(row.assignee_identity_id), assigneeMembershipId: text(row.assignee_membership_id),
      assigneeDisplayName: text(row.assignee_display_name), state: row.state === 'ASSIGNED' || row.state === 'ACCEPTED' || row.state === 'IN_PROGRESS' || row.state === 'COMPLETED' || row.state === 'NEEDS_REASSIGNMENT' ? row.state : invalid(), assignedAt: text(row.assigned_at),
      rowVersion: version(row.row_version), canAccept: typeof row.can_accept === 'boolean' ? row.can_accept : invalid(),
      acceptedByIdentityId: nullableText(row.accepted_by_identity_id), acceptedByMembershipId: nullableText(row.accepted_by_membership_id), acceptedAt: nullableText(row.accepted_at),
      canStart: typeof row.can_start === 'boolean' ? row.can_start : invalid(), startedByIdentityId: nullableText(row.started_by_identity_id),
      startedByMembershipId: nullableText(row.started_by_membership_id), startedAt: nullableText(row.started_at),
      canComplete: typeof row.can_complete === 'boolean' ? row.can_complete : invalid(), completedByIdentityId: nullableText(row.completed_by_identity_id),
      completedByMembershipId: nullableText(row.completed_by_membership_id), completedAt: nullableText(row.completed_at) };
      const accepted = action.acceptedAt !== null;
      const started = action.startedAt !== null;
      if (accepted !== (action.rowVersion >= 2) || accepted !== (action.acceptedByIdentityId !== null)
        || accepted !== (action.acceptedByMembershipId !== null) || (action.state === 'ACCEPTED' && !accepted)
        || (action.state === 'ASSIGNED' && accepted) || (action.canAccept && (accepted || action.state !== 'ASSIGNED'))
        || (accepted && (action.acceptedByIdentityId !== action.assigneeIdentityId || action.acceptedByMembershipId !== action.assigneeMembershipId))) return invalid();
      if (started !== (action.rowVersion >= 3) || started !== (action.startedByIdentityId !== null) || started !== (action.startedByMembershipId !== null)
        || (started && (!accepted || action.startedByIdentityId !== action.assigneeIdentityId || action.startedByMembershipId !== action.assigneeMembershipId))
        || (action.state === 'IN_PROGRESS' && !started) || (action.state === 'ACCEPTED' && started)
        || (action.canStart && (action.state !== 'ACCEPTED' || !accepted || started))) return invalid();
      const completed = action.completedAt !== null;
      if (completed !== (action.rowVersion === 4) || completed !== (action.completedByIdentityId !== null) || completed !== (action.completedByMembershipId !== null)
        || (completed && (!started || action.state !== 'COMPLETED' || action.completedByIdentityId !== action.assigneeIdentityId || action.completedByMembershipId !== action.assigneeMembershipId))
        || (action.state === 'COMPLETED' && !completed) || (action.canComplete && (action.state !== 'IN_PROGRESS' || !started || completed))) return invalid();
      return action;
    });
  }
  async acceptAction(command: AcceptActionCommand, idempotencyKey: string) {
    const data = await callSliceRpc(this.client, 'winwin_accept_action', { ...selectorArgs(command.selector),
      p_action_id: command.actionId, p_cycle_id: command.cycleId, p_expected_version: command.expectedVersion,
      p_idempotency_key: idempotencyKey }, 'PUBLISH', this.timeoutMs);
    const row = rows(data)[0] ?? invalid();
    if (row.action_id !== command.actionId || row.cycle_id !== command.cycleId || row.accepted_by_identity_id !== command.selector.identityId) return invalid();
    return { id: text(row.action_id), cycleId: text(row.cycle_id), acceptedByIdentityId: text(row.accepted_by_identity_id),
      acceptedByMembershipId: text(row.accepted_by_membership_id), acceptedAt: text(row.accepted_at), rowVersion: row.row_version === 2 ? 2 : invalid() };
  }
  async startAction(command: StartActionCommand, idempotencyKey: string) {
    const data = await callSliceRpc(this.client, 'winwin_start_action', { ...selectorArgs(command.selector),
      p_action_id: command.actionId, p_cycle_id: command.cycleId, p_expected_version: command.expectedVersion,
      p_idempotency_key: idempotencyKey }, 'PUBLISH', this.timeoutMs);
    const row = rows(data)[0] ?? invalid();
    if (row.action_id !== command.actionId || row.cycle_id !== command.cycleId || row.started_by_identity_id !== command.selector.identityId) return invalid();
    return { id: text(row.action_id), cycleId: text(row.cycle_id), startedByIdentityId: text(row.started_by_identity_id),
      startedByMembershipId: text(row.started_by_membership_id), startedAt: text(row.started_at), rowVersion: row.row_version === 3 ? 3 : invalid() };
  }
  async completeAction(command: CompleteActionCommand, idempotencyKey: string) {
    const data = await callSliceRpc(this.client, 'winwin_complete_action', { ...selectorArgs(command.selector),
      p_action_id: command.actionId, p_cycle_id: command.cycleId, p_expected_version: command.expectedVersion,
      p_idempotency_key: idempotencyKey }, 'PUBLISH', this.timeoutMs);
    const row = rows(data)[0] ?? invalid();
    if (row.action_id !== command.actionId || row.cycle_id !== command.cycleId || row.completed_by_identity_id !== command.selector.identityId) return invalid();
    return { id: text(row.action_id), cycleId: text(row.cycle_id), completedByIdentityId: text(row.completed_by_identity_id),
      completedByMembershipId: text(row.completed_by_membership_id), completedAt: text(row.completed_at), rowVersion: row.row_version === 4 ? 4 : invalid() };
  }
  async createAssignedAction(command: CreateAssignedActionCommand, idempotencyKey: string) {
    const data = await callSliceRpc(this.client, 'winwin_create_assigned_action', { ...selectorArgs(command.selector),
      p_source_version_id: command.sourceVersionId, p_assignee_identity_id: command.assigneeIdentityId,
      p_assignee_membership_id: command.assigneeMembershipId, p_title: command.title, p_reason: command.reason,
      p_due_at: command.dueAt, p_idempotency_key: idempotencyKey }, 'PUBLISH', this.timeoutMs);
    const row = rows(data)[0] ?? invalid();
    return { id: text(row.action_id), cycleId: text(row.cycle_id), createdAt: text(row.created_at) };
  }
}
