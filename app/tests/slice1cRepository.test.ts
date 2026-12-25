import { describe, expect, it, vi } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
import { actionRequestDigest, canonicalActionPayload, type CreateAssignedActionCommand } from '../src/slice1c/contracts';

const selector = { identityId: 'actor-a', caseId: 'case-a' };
const command: CreateAssignedActionCommand = { selector, sourceVersionId: 'source-v1', assigneeIdentityId: 'identity-b',
  assigneeMembershipId: 'membership-b1', title: ' Follow-up ', reason: ' Phone check ', dueAt: null };

describe('Action assignment repository and retry contract', () => {
  it('binds retry digest to exact source and Membership while normalizing text', async () => {
    expect(JSON.parse(canonicalActionPayload(command))).toMatchObject({ membership: 'membership-b1', title: 'Follow-up', reason: 'Phone check' });
    const digest = await actionRequestDigest(command);
    expect(await actionRequestDigest({ ...command, title: 'Follow-up' })).toBe(digest);
    expect(await actionRequestDigest({ ...command, assigneeMembershipId: 'membership-b2' })).not.toBe(digest);
    expect(await actionRequestDigest({ ...command, sourceVersionId: 'source-v2' })).not.toBe(digest);
  });
  it('maps only minimized candidate fields and sends the exact source selector', async () => {
    const rpc = vi.fn(async () => ({ data: [{ identity_id: 'b', membership_id: 'm', display_name: 'B', relationship_label: 'FAMILY', grant_id: 'hidden', email: 'hidden' }], error: null }));
    expect(await new SupabaseActionRepository({ rpc }).listAssignees(selector, 'source-v1')).toEqual([{ identityId: 'b', membershipId: 'm', displayName: 'B', relationshipLabel: 'FAMILY' }]);
    expect(rpc).toHaveBeenCalledWith('winwin_list_action_assignees', { p_selected_identity_id: 'actor-a', p_case_id: 'case-a', p_source_version_id: 'source-v1' });
  });
  it('does not send client creator, state, timestamp, role or grant proof', async () => {
    const rpc = vi.fn(async () => ({ data: [{ action_id: 'action', cycle_id: 'cycle', created_at: 'server-time' }], error: null }));
    expect(await new SupabaseActionRepository({ rpc }).createAssignedAction(command, 'key')).toEqual({ id: 'action', cycleId: 'cycle', createdAt: 'server-time' });
    expect(rpc.mock.calls[0]).toEqual(['winwin_create_assigned_action', { p_selected_identity_id: 'actor-a', p_case_id: 'case-a',
      p_source_version_id: 'source-v1', p_assignee_identity_id: 'identity-b', p_assignee_membership_id: 'membership-b1',
      p_title: ' Follow-up ', p_reason: ' Phone check ', p_due_at: null, p_idempotency_key: 'key' }]);
  });
  it('fails malformed candidate and unknown workflow state closed', async () => {
    const badCandidate = new SupabaseActionRepository({ rpc: async () => ({ data: [{ identity_id: 'b', display_name: 'B' }], error: null }) });
    await expect(badCandidate.listAssignees(selector, 's')).rejects.toMatchObject({ safeCode: 'SERVER_ERROR' });
    const badAction = new SupabaseActionRepository({ rpc: async () => ({ data: [{ action_id: 'a', source_version_id: 'v', title: 't', reason: 'r', due_at: null,
      cycle_id: 'c', assignee_identity_id: 'b', assignee_membership_id: 'm', assignee_display_name: 'B', state: 'COMPLETED', assigned_at: 'time' }], error: null }) });
    await expect(badAction.listActions(selector)).rejects.toMatchObject({ safeCode: 'SERVER_ERROR' });
  });
  it('network rejection and timeout both preserve unknown command outcomes', async () => {
    const rejection = new SupabaseActionRepository({ rpc: () => Promise.reject(new Error('raw transport internals')) });
    await expect(rejection.createAssignedAction(command, 'key')).rejects.toMatchObject({ safeCode: 'RETRY_SAFE_FAILURE' });
    vi.useFakeTimers();
    try {
      const stalled = new SupabaseActionRepository({ rpc: () => new Promise(() => {}) }, 25);
      const result = expect(stalled.createAssignedAction(command, 'key')).rejects.toMatchObject({ safeCode: 'RETRY_SAFE_FAILURE' });
      await vi.advanceTimersByTimeAsync(25); await result;
    } finally { vi.useRealTimers(); }
  });
  it('accepts with an exact cycle/version selector, never client accepter or time', async () => {
    const rpc = vi.fn(async () => ({ data: [{ action_id: 'a', cycle_id: 'c', accepted_by_identity_id: 'actor-a', accepted_by_membership_id: 'm', accepted_at: 'server-time', row_version: 2 }], error: null }));
    expect(await new SupabaseActionRepository({ rpc }).acceptAction({ selector, actionId: 'a', cycleId: 'c', expectedVersion: 1 }, 'key'))
      .toEqual({ id: 'a', cycleId: 'c', acceptedByIdentityId: 'actor-a', acceptedByMembershipId: 'm', acceptedAt: 'server-time', rowVersion: 2 });
    expect(rpc.mock.calls[0]).toEqual(['winwin_accept_action', { p_selected_identity_id: 'actor-a', p_case_id: 'case-a', p_action_id: 'a', p_cycle_id: 'c', p_expected_version: 1, p_idempotency_key: 'key' }]);
  });
  it('acceptance transport failures are retry safe and stale state is a safe conflict', async () => {
    const command = { selector, actionId: 'a', cycleId: 'c', expectedVersion: 1 };
    await expect(new SupabaseActionRepository({ rpc: () => Promise.reject(new Error('raw network')) }).acceptAction(command, 'key')).rejects.toMatchObject({ safeCode: 'RETRY_SAFE_FAILURE' });
    await expect(new SupabaseActionRepository({ rpc: async () => ({ data: null, error: { message: 'WINWIN_CONFLICT' } }) }).acceptAction(command, 'key')).rejects.toMatchObject({ safeCode: 'CONFLICT' });
  });
  it('maps durable acceptance while omitting audit/account internals; rejects inconsistent facts', async () => {
    const row = { action_id: 'a', source_version_id: 'v', title: 't', reason: 'r', due_at: null, cycle_id: 'c',
      assignee_identity_id: 'b', assignee_membership_id: 'm', assignee_display_name: 'B', state: 'ACCEPTED', assigned_at: 'time',
      row_version: 2, can_accept: false, accepted_by_identity_id: 'b', accepted_by_membership_id: 'm', accepted_at: 'server-time', account_actor_link_id: 'private',
      can_start: false, started_at: null, started_by_identity_id: null, started_by_membership_id: null,
      can_complete: false, completed_at: null, completed_by_identity_id: null, completed_by_membership_id: null };
    const repository = new SupabaseActionRepository({ rpc: async () => ({ data: [row], error: null }) });
    expect(await repository.listActions(selector)).toContainEqual(expect.objectContaining({ state: 'ACCEPTED', rowVersion: 2, acceptedAt: 'server-time', canAccept: false }));
    expect(JSON.stringify(await repository.listActions(selector))).not.toContain('private');
    for (const patch of [{ row_version: 1 }, { accepted_at: null }, { can_accept: true }, { accepted_by_membership_id: 'other' }]) {
      await expect(new SupabaseActionRepository({ rpc: async () => ({ data: [{ ...row, ...patch }], error: null }) }).listActions(selector)).rejects.toMatchObject({ safeCode: 'SERVER_ERROR' });
    }
  });
});
