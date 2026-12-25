import type { ActionStatus, SharingScope } from '../types/prototype';

// Display labels only. Stored enums, DTOs, capabilities and authority remain unchanged.
export const UX_ACTION_STATUS_LABELS: Record<ActionStatus, string> = {
  PENDING_ACCEPTANCE: '等待對方接手', ACCEPTED: '已接受協助', IN_PROGRESS: '處理中',
  COMPLETED: '協助事項已完成', DECLINED: '已婉拒', NEEDS_REASSIGNMENT: '需要重新邀請接手', CANCELLED: '已取消'
};
export const UX_SHARING_SCOPE_LABELS: Record<SharingScope, string> = {
  AUTHOR_ONLY: '只有記錄者', SHARED_CARE: '有權查看的共同照顧成員',
  FAMILY_ONLY: '有權查看的家庭成員', DIRECT_PARTICIPANTS: '這筆紀錄的指定參與成員'
};
export const PURPOSE_EXPLANATION = '這是目前授權允許的資料用途，與使用身分不同，不能在這裡變更';
export const DIRECT_PARTICIPANTS_EXPLANATION = '列為指定參與成員不會自動授予閱讀權限，仍須符合個案授權與這筆紀錄的查看規則';

export function operationFeedback(message: string): string {
  const labels: Record<string, string> = {
    '已記錄照顧情況': '紀錄已建立',
    '已記錄並送出協助邀請，仍需等待對方接受': '協助邀請已建立，等待對方接受',
    '處理事項狀態已更新': '協助事項進度已更新',
    '處理事項已完成；這不一定代表實際照顧已完成，問題也需另外確認。': '協助事項已完成，實際照顧結果與問題是否解決仍需另外確認'
  };
  return labels[message] ?? message.replace(/。$/, '');
}
