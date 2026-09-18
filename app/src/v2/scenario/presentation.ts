import type { CareInterruptionDuration, CoverageReasonCode, CoverageStatus } from './model';

export const SCENARIO_DURATION_LABELS: Record<CareInterruptionDuration, string> = {
  HOURS_24: '24 小時', HOURS_72: '72 小時', DAYS_7: '7 天', LONG_TERM: '長期無法照顧'
};

export const COVERAGE_STATUS_LABELS: Record<CoverageStatus, string> = {
  COVERED: '已有確認安排', UNCONFIRMED: '尚待確認', UNCOVERED: '目前沒有替代安排', UNKNOWN: '資料不足'
};

export const COVERAGE_REASON_EXPLANATIONS: Record<CoverageReasonCode, string> = {
  CONFIRMED_BACKUP: '已有其他人確認負責這項安排。',
  WAITING_FOR_ACCEPTANCE: '已有替代安排，但目前仍等待對方確認。',
  NO_BACKUP_ASSIGNMENT: '目前尚未找到其他可承接這項照顧需求的人員。',
  UNAVAILABLE_MEMBER_ASSIGNED: '原本負責這項照顧的人在本次模擬情境中無法提供照顧。',
  RESPONSIBILITY_MISMATCH: '目前有人協助聯絡／協調，但尚未確認由誰負責實際照顧。',
  INSUFFICIENT_INFORMATION: '目前資料不足，尚無法確認這項照顧需求是否已有確認安排。'
};

export const LONG_TERM_BOUNDARY = '長期照顧中斷可能需要重新檢視整體照顧安排。本 Prototype 目前先協助整理既有照顧需求與備援缺口。';
export const COVERAGE_PROTOTYPE_BOUNDARY = '這是依目前虛構資料進行的規則式 Prototype 檢查，不是風險分數、臨床判定或服務保證。';
export const TEMPORAL_UNCERTAINTY_EXPLANATION = '目前缺少足夠的時間資訊，尚無法確認這項照顧需求是否會發生在本次中斷期間。';
