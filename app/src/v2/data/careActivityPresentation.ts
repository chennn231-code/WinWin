import type {
  PrototypeCareActivityCategory,
  PrototypeCareTime,
  PrototypeDaypart,
  PrototypeTimeFlexibility
} from '../types/prototype';

export const DAYPART_LABELS: Record<PrototypeDaypart, string> = {
  MORNING: '早晨', NOON: '中午', AFTERNOON: '下午', EVENING: '晚上', NIGHT: '夜間'
};

export const TIME_FLEXIBILITY_LABELS: Record<PrototypeTimeFlexibility, string> = {
  FIXED: '固定時間', FLEXIBLE: '彈性時間', AS_NEEDED: '臨時需要'
};

export const CARE_ACTIVITY_CATEGORY_LABELS: Record<PrototypeCareActivityCategory, string> = {
  DAILY_CARE: '日常生活照顧',
  MEALS: '飲食',
  MEDICATION_SUPPORT: '用藥相關協助／提醒',
  HOUSEWORK: '家務',
  COMPANIONSHIP: '陪伴',
  OUTING_TRANSPORT: '外出／交通',
  MEDICAL_VISIT: '就醫',
  COORDINATION: '聯繫／協調',
  AD_HOC_SUPPORT: '臨時協助'
};

export const CARE_ACTIVITY_CLASSIFICATION_NOTE = '這是方便家人理解的 Prototype 分類，不是長照資格、ADL／IADL 分數或臨床判定。';

export function careTimeDetail(time?: PrototypeCareTime) {
  if (!time) return null;
  if (time.exactTime && time.timeWindow) return null;
  if (time.exactTime) return `${DAYPART_LABELS[time.daypart]} ${time.exactTime}`;
  if (time.timeWindow) return `${DAYPART_LABELS[time.daypart]} ${time.timeWindow.start}–${time.timeWindow.end}`;
  return DAYPART_LABELS[time.daypart];
}

export function formatPrototypeDateTime(value: string) {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date(value));
}
