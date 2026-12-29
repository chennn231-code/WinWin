import type { PrototypeAction, PrototypeState } from '../types/prototype';
import { visibleActionsForCurrentActor } from './caseCollaborationSelectors';
import { prototypeActionAssigneeProjection, sameParticipant } from './prototypeState';

export const ACTION_GROUPS = [
  { id: 'reply', label: '等你回覆', expanded: true },
  { id: 'active', label: '你正在處理', expanded: true },
  { id: 'arrange', label: '需要你安排', expanded: true },
  { id: 'others', label: '等待其他人', expanded: false },
  { id: 'ended', label: '已結束', expanded: false }
] as const;
export type ActionGroupId = typeof ACTION_GROUPS[number]['id'];

/** Classify visible work only; grouping does not authorize an operation. */
export function actionGroupFor(state: PrototypeState, action: PrototypeAction): ActionGroupId {
  const actor = state.demoActorSelections[action.caseId]?.participant;
  const assignee = prototypeActionAssigneeProjection(state, action.id)?.participant;
  const own = Boolean(actor && assignee && sameParticipant(actor, assignee));
  const creator = Boolean(actor && sameParticipant(actor, action.creator));
  if (action.status === 'PENDING_ACCEPTANCE' && own) return 'reply';
  if (['ACCEPTED', 'IN_PROGRESS'].includes(action.status) && own) return 'active';
  if (creator && (['DECLINED', 'NEEDS_REASSIGNMENT'].includes(action.status) || (action.status === 'PENDING_ACCEPTANCE' && !assignee))) return 'arrange';
  if (['COMPLETED', 'CANCELLED'].includes(action.status) || (action.status === 'DECLINED' && !creator && actor && state.actionStatusHistory.some(h => h.actionId === action.id && h.toStatus === 'DECLINED' && sameParticipant(h.actor, actor)))) return 'ended';
  return 'others';
}
export function visibleActionGroups(state: PrototypeState, caseId: string) {
  const visible = visibleActionsForCurrentActor(state, caseId);
  return ACTION_GROUPS.map(group => ({ ...group, actions: visible.filter(action => actionGroupFor(state, action) === group.id) }));
}
