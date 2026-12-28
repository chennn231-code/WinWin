import type { CaseParticipantRef } from '../authorization/domainAuthorizationContract';
import type { PrototypeState } from '../types/prototype';
import { currentActorGrantPaths, prototypeActionAssigneeProjection } from '../state/prototypeState';
import { visibleActionsForCurrentActor } from '../state/caseCollaborationSelectors';

export interface ServiceHours {
  days: number[]; // Sunday=0; Asia/Taipei, never the viewer's device timezone.
  start: string;
  end: string;
  paused: boolean;
}
export const DEFAULT_SERVICE_HOURS: ServiceHours = { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', paused: false };
export const SERVICE_PREVIEW_TIMES = [
  { label: '週五 10:00・服務時段範例', value: '2026-09-18T10:00:00+08:00' },
  { label: '週五 20:00・下班範例', value: '2026-09-18T20:00:00+08:00' },
  { label: '週六 10:00・休息日範例', value: '2026-09-19T10:00:00+08:00' }
];
export function serviceHoursKey(caseId: string, participant: CaseParticipantRef) {
  return JSON.stringify([caseId, participant.identityId, participant.membershipId]);
}
export function validServiceHours(value: ServiceHours): boolean {
  const time = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  return Array.isArray(value.days) && value.days.length > 0 && value.days.length <= 7
    && value.days.every(day => Number.isInteger(day) && day >= 0 && day <= 6)
    && new Set(value.days).size === value.days.length && time(value.start) && time(value.end)
    && value.start < value.end && typeof value.paused === 'boolean';
}
export type ReminderDecision = { status: 'READY' | 'DEFERRED' | 'PAUSED' | 'UNCONFIGURED'; nextAt: string | null };
export function reminderDecision(hours: ServiceHours | undefined, now: Date): ReminderDecision {
  if (!hours || !validServiceHours(hours) || !Number.isFinite(now.getTime())) return { status: 'UNCONFIGURED', nextAt: null };
  if (hours.paused) return { status: 'PAUSED', nextAt: null };
  // Fixed UTC+8 arithmetic makes the result independent of machine locale.
  const local = new Date(now.getTime() + 8 * 3600_000);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const start = Number(hours.start.slice(0, 2)) * 60 + Number(hours.start.slice(3));
  const end = Number(hours.end.slice(0, 2)) * 60 + Number(hours.end.slice(3));
  if (hours.days.includes(local.getUTCDay()) && minute >= start && minute < end) return { status: 'READY', nextAt: null };
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 8 * 3600_000;
  for (let offset = 0; offset <= 7; offset++) {
    const nextAt = midnight + offset * 86400_000 + start * 60_000;
    const day = new Date(nextAt + 8 * 3600_000).getUTCDay();
    if (nextAt > now.getTime() && hours.days.includes(day)) return { status: 'DEFERRED', nextAt: new Date(nextAt).toISOString() };
  }
  return { status: 'UNCONFIGURED', nextAt: null };
}
export function saveOwnServiceHours(state: PrototypeState, caseId: string, participant: CaseParticipantRef, hours: ServiceHours): PrototypeState {
  const paths = currentActorGrantPaths(state, caseId);
  if (!validServiceHours(hours) || paths.length !== 1 || paths[0].identity.id !== participant.identityId || paths[0].membership.id !== participant.membershipId) return state;
  return { ...state, serviceHours: { ...state.serviceHours, [serviceHoursKey(caseId, participant)]: structuredClone(hours) } };
}
export function ownPendingReminders(state: PrototypeState, caseId: string) {
  const paths = currentActorGrantPaths(state, caseId);
  if (paths.length !== 1) return [];
  const actor = { identityId: paths[0].identity.id, membershipId: paths[0].membership.id };
  return visibleActionsForCurrentActor(state, caseId).filter(action => {
    const assignee = prototypeActionAssigneeProjection(state, action.id)?.participant;
    return action.status === 'PENDING_ACCEPTANCE' && assignee?.identityId === actor.identityId && assignee.membershipId === actor.membershipId;
  });
}
export function recipientReminderMessage(state: PrototypeState, caseId: string, participant: CaseParticipantRef, now: Date) {
  const decision = reminderDecision(state.serviceHours?.[serviceHoursKey(caseId, participant)], now);
  if (decision.status === 'READY') return '目前屬於對方設定的服務時段；邀請仍須由對方明確接受。';
  if (decision.status === 'DEFERRED') return '目前不在對方服務時段，站內提醒保留至下次服務開始，不要求下班回覆。';
  if (decision.status === 'PAUSED') return '對方已暫停提醒，邀請只保留在協助進度，尚未有人承接。';
  return '對方尚未確認服務時段，先保留邀請，不主動提醒，也不代表已承接。';
}
