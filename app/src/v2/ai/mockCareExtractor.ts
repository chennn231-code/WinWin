import {
  AI_CARE_RESPONSE_SCHEMA_VERSION,
  validateAICareExtractionRequest,
  validateAICareExtractionResponse,
  type AICareExtractionRequest,
  type AICareExtractionResponse,
  type AICareTaskDraft
} from './careDraftContract';

export const FICTIONAL_AI_CARE_CASES = [
  '媽媽每天晚上大約要起床上廁所兩次，我扶不動她。妹妹只有星期六可以過來。',
  '爸爸每天早上需要提醒吃藥，中午還要有人幫忙準備午餐。',
  '晚上有時候需要幫忙。',
  '奶奶每週二早上十點需要陪同去復健，目前都是我陪她。',
  '哥哥最近有來家裡探望，爺爺洗澡時需要有人在旁邊協助。'
] as const;

function baseDraft(id: string): AICareTaskDraft {
  return {
    id,
    careTask: { title: '需要整理的照顧事項', category: null },
    timePeriod: { label: null, exactTimes: [] },
    frequency: { occurrenceType: null, count: null, unit: null, weekdays: [], freeText: null },
    assistanceRequired: { value: null, proposedSupportModes: [] },
    currentDifficulty: null,
    backupCandidate: { mentionedLabel: null },
    backupAvailability: { weekdays: [], exactTimes: [], freeText: null },
    proposedConfirmationStatus: null,
    needsConfirmation: true,
    confirmationItems: [],
    uncertaintyNotes: [],
    sourceEvidence: []
  };
}

function fixtureDrafts(narrative: string): AICareTaskDraft[] | null {
  if (narrative === FICTIONAL_AI_CARE_CASES[0]) return [{
    ...baseDraft('fictional-case-1-task-1'),
    careTask: { title: '夜間如廁協助', category: 'TOILETING' },
    timePeriod: { label: '夜間', exactTimes: [] },
    frequency: { occurrenceType: 'DAILY', count: 2, unit: '每晚', weekdays: [], freeText: '每天晚上大約兩次' },
    assistanceRequired: { value: true, proposedSupportModes: ['ON_SITE'] },
    currentDifficulty: '主要照顧者無法獨立協助',
    backupCandidate: { mentionedLabel: '妹妹' },
    backupAvailability: { weekdays: ['SAT'], exactTimes: [], freeText: '只有星期六可以過來' },
    proposedConfirmationStatus: 'POSSIBLE',
    confirmationItems: ['妹妹是否已明確同意承接夜間如廁協助', '夜間需求的實際時間是否固定'],
    uncertaintyNotes: [{ field: 'timePeriod.exactTimes', reasonCode: 'APPROXIMATE_TIME', message: '原始描述沒有提供確切時間' }],
    sourceEvidence: [{ field: 'careTask', excerpt: '晚上大約要起床上廁所兩次' }, { field: 'backupAvailability', excerpt: '妹妹只有星期六可以過來' }]
  }];
  if (narrative === FICTIONAL_AI_CARE_CASES[1]) return [{
    ...baseDraft('fictional-case-2-task-1'),
    careTask: { title: '早晨用藥提醒', category: 'MEDICATION' },
    timePeriod: { label: '早上', exactTimes: [] },
    frequency: { occurrenceType: 'DAILY', count: 1, unit: '每天', weekdays: [], freeText: '每天早上' },
    assistanceRequired: { value: true, proposedSupportModes: ['REMOTE_COORDINATION'] },
    confirmationItems: ['用藥提醒的確切時間與執行方式'],
    uncertaintyNotes: [{ field: 'timePeriod.exactTimes', reasonCode: 'NO_EXACT_TIME', message: '早上不是確切時間' }],
    sourceEvidence: [{ field: 'careTask', excerpt: '每天早上需要提醒吃藥' }]
  }, {
    ...baseDraft('fictional-case-2-task-2'),
    careTask: { title: '準備午餐', category: 'MEAL' },
    timePeriod: { label: '中午', exactTimes: [] },
    frequency: { occurrenceType: 'DAILY', count: 1, unit: '每天', weekdays: [], freeText: '中午' },
    assistanceRequired: { value: true, proposedSupportModes: ['ON_SITE'] },
    confirmationItems: ['準備午餐的確切時段與協助內容'],
    uncertaintyNotes: [{ field: 'timePeriod.exactTimes', reasonCode: 'NO_EXACT_TIME', message: '中午不是確切時間' }],
    sourceEvidence: [{ field: 'careTask', excerpt: '中午還要有人幫忙準備午餐' }]
  }];
  if (narrative === FICTIONAL_AI_CARE_CASES[2]) return [{
    ...baseDraft('fictional-case-3-task-1'),
    careTask: { title: '晚間協助', category: null },
    timePeriod: { label: '晚上', exactTimes: [] },
    frequency: { occurrenceType: 'UNKNOWN', count: null, unit: null, weekdays: [], freeText: '有時候' },
    assistanceRequired: { value: true, proposedSupportModes: [] },
    confirmationItems: ['需要協助的照顧事項', '發生頻率與時間', '是否需要有人到現場'],
    uncertaintyNotes: [{ field: 'careTask.category', reasonCode: 'TASK_NOT_SPECIFIED', message: '原始描述沒有說明是哪一項照顧工作' }, { field: 'timePeriod.exactTimes', reasonCode: 'NO_EXACT_TIME', message: '晚上沒有提供確切時間' }],
    sourceEvidence: [{ field: 'timePeriod', excerpt: '晚上' }, { field: 'assistanceRequired', excerpt: '需要幫忙' }]
  }];
  if (narrative === FICTIONAL_AI_CARE_CASES[3]) return [{
    ...baseDraft('fictional-case-4-task-1'),
    careTask: { title: '陪同復健', category: 'MEDICAL' },
    timePeriod: { label: '早上十點', exactTimes: ['10:00'] },
    frequency: { occurrenceType: 'WEEKLY', count: 1, unit: '每週', weekdays: ['TUE'], freeText: '每週二早上十點' },
    assistanceRequired: { value: true, proposedSupportModes: ['ON_SITE'] },
    currentDifficulty: '目前由敘述者陪同',
    confirmationItems: ['是否已有其他可接手人員'],
    uncertaintyNotes: [],
    sourceEvidence: [{ field: 'careTask', excerpt: '陪同去復健' }, { field: 'frequency', excerpt: '每週二早上十點' }]
  }];
  if (narrative === FICTIONAL_AI_CARE_CASES[4]) return [{
    ...baseDraft('fictional-case-5-task-1'),
    careTask: { title: '洗澡協助', category: 'BATHING' },
    assistanceRequired: { value: true, proposedSupportModes: ['ON_SITE'] },
    confirmationItems: ['洗澡協助的時間與頻率', '是否已有可接手人員'],
    uncertaintyNotes: [{ field: 'backupCandidate', reasonCode: 'NO_CARE_COMMITMENT', message: '哥哥來探望不代表能承接照顧' }],
    sourceEvidence: [{ field: 'careTask', excerpt: '爺爺洗澡時需要有人在旁邊協助' }]
  }];
  return null;
}

export type MockExtractionResult = { ok: true; response: AICareExtractionResponse } | { ok: false; message: string };

export function extractMockAICareDraft(rawRequest: unknown): MockExtractionResult {
  const request = validateAICareExtractionRequest(rawRequest);
  if (!request.ok) return { ok: false, message: '無法整理這段描述，請檢查內容或改用手動填寫。' };
  const drafts = fixtureDrafts(request.value.narrative.trim());
  if (!drafts) return { ok: false, message: 'Phase 1 只支援畫面提供的固定虛構案例，請選擇案例或改用手動填寫。' };
  const candidate: AICareExtractionResponse = {
    schemaVersion: AI_CARE_RESPONSE_SCHEMA_VERSION,
    requestId: request.value.requestId,
    status: 'AI_GENERATED_DRAFT',
    drafts,
    provenance: {
      provider: 'DETERMINISTIC_MOCK', modelId: 'winwin-fictional-rule-fixture', modelRevision: 'phase-1-v1', contractVersion: AI_CARE_RESPONSE_SCHEMA_VERSION
    }
  };
  const validated = validateAICareExtractionResponse(candidate);
  return validated.ok ? { ok: true, response: validated.value } : { ok: false, message: '整理結果格式無效，未建立任何紀錄。請改用手動填寫。' };
}

export function createMockRequest(narrative: string, requestId = 'phase-1-request'): AICareExtractionRequest {
  return { schemaVersion: 'winwin.ai-care-extraction.request.v1', requestId, locale: 'zh-TW', narrative };
}
