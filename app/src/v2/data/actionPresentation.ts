import type { ActionStatus, PrototypeAction, PrototypeResponsibilityKind } from '../types/prototype';

export const RESPONSIBILITY_KIND_LABELS: Record<PrototypeResponsibilityKind, string> = {
  COORDINATION: '聯絡／協調',
  CARE_EXECUTION: '實際照顧'
};

export const ACTION_COMPLETION_EXPLANATION = '這代表此項處理事項已完成，不一定代表實際照顧已完成。';
export const NO_AVAILABILITY_GUARANTEE = 'WinWin 協助整理與確認照顧安排，不代表一定能找到可協助者或取得正式服務。';
export const EMERGENCY_BOUNDARY = '若目前已發生緊急或立即安全問題，請優先聯絡適當的緊急協助或專業服務。';

export type PrototypeRecoveryChoice = 'ASK_AGAIN' | 'ASK_ANOTHER_MEMBER' | 'NOTIFY_COORDINATOR' | 'VIEW_RESOURCES';

export const PROTOTYPE_RECOVERY_CHOICES: Array<{ id: PrototypeRecoveryChoice; label: string }> = [
  { id: 'ASK_AGAIN', label: '再次詢問' },
  { id: 'ASK_ANOTHER_MEMBER', label: '改詢問其他成員' },
  { id: 'NOTIFY_COORDINATOR', label: '通知主要協調者' },
  { id: 'VIEW_RESOURCES', label: '查看可考慮的長照／在地資源' }
];

export function responsibilityStatusMessage(action: PrototypeAction, assigneeName: string | null) {
  const person = assigneeName ?? '具名負責人';
  if (action.status === 'PENDING_ACCEPTANCE') return `正在等待${person}接受這項${RESPONSIBILITY_KIND_LABELS[action.responsibilityKind]}事項。`;
  if (action.status === 'ACCEPTED' && action.responsibilityKind === 'COORDINATION') return `${person}已接受這項聯絡／協調事項；這不代表實際照顧者已確認。`;
  if (action.status === 'ACCEPTED') return `${person}已確認可執行「${action.title}」；尚未表示照顧已完成。`;
  if (action.status === 'IN_PROGRESS') return `${person}正在處理這項${RESPONSIBILITY_KIND_LABELS[action.responsibilityKind]}事項。`;
  if (action.status === 'COMPLETED') return ACTION_COMPLETION_EXPLANATION;
  return '這項安排目前沒有有效的負責狀態，請選擇下一步。';
}

export function recoveryHeading(status: ActionStatus) {
  if (status === 'CANCELLED') return '這項安排已取消，目前尚未找到可協助者';
  return '目前尚未找到可協助者';
}

export function recoveryGuidance(choice: PrototypeRecoveryChoice) {
  if (choice === 'ASK_AGAIN') return '請先確認對方仍適合被詢問，再自行聯絡；Prototype 不會自動送出通知。';
  if (choice === 'ASK_ANOTHER_MEMBER') return '請回到照顧圈確認其他成員的身分與權限，再建立新的具名指派。';
  if (choice === 'NOTIFY_COORDINATOR') return '請用既有聯絡方式通知主要協調者；Prototype 不會自行指定或通知任何人。';
  return `可查詢所在地政府公開資訊或詢問照顧管理窗口。${NO_AVAILABILITY_GUARANTEE}`;
}
