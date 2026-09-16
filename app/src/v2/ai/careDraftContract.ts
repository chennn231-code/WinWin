import {
  SUPPORT_MODES,
  TASK_CATEGORIES,
  WEEKDAYS,
  type SupportMode,
  type TaskCategory,
  type Weekday
} from '../../tasks/taskContract';

export const AI_CARE_REQUEST_SCHEMA_VERSION = 'winwin.ai-care-extraction.request.v1' as const;
export const AI_CARE_RESPONSE_SCHEMA_VERSION = 'winwin.ai-care-extraction.response.v1' as const;
export const AI_DRAFT_STATUSES = ['AI_GENERATED_DRAFT', 'USER_EDITED_DRAFT', 'USER_CONFIRMED_DRAFT'] as const;
export const AI_OCCURRENCE_TYPES = ['DAILY', 'WEEKLY', 'ONCE', 'AS_NEEDED', 'UNKNOWN'] as const;

export type AIDraftStatus = (typeof AI_DRAFT_STATUSES)[number];
export type AIOccurrenceType = (typeof AI_OCCURRENCE_TYPES)[number];

export interface AIFieldUncertainty {
  field: string;
  reasonCode: string;
  message: string;
}

export interface AISourceEvidence {
  field: string;
  excerpt: string;
}

export interface AIExtractionProvenance {
  provider: 'DETERMINISTIC_MOCK';
  modelId: 'winwin-fictional-rule-fixture';
  modelRevision: 'phase-1-v1';
  contractVersion: typeof AI_CARE_RESPONSE_SCHEMA_VERSION;
}

export interface AICareTaskDraft {
  id: string;
  careTask: { title: string; category: TaskCategory | null };
  timePeriod: { label: string | null; exactTimes: string[] };
  frequency: {
    occurrenceType: AIOccurrenceType | null;
    count: number | null;
    unit: string | null;
    weekdays: Weekday[];
    freeText: string | null;
  };
  assistanceRequired: { value: boolean | null; proposedSupportModes: SupportMode[] };
  currentDifficulty: string | null;
  backupCandidate: { mentionedLabel: string | null };
  backupAvailability: { weekdays: Weekday[]; exactTimes: string[]; freeText: string | null };
  proposedConfirmationStatus: 'POSSIBLE' | null;
  needsConfirmation: boolean;
  confirmationItems: string[];
  uncertaintyNotes: AIFieldUncertainty[];
  sourceEvidence: AISourceEvidence[];
}

export interface AICareExtractionRequest {
  schemaVersion: typeof AI_CARE_REQUEST_SCHEMA_VERSION;
  requestId: string;
  locale: 'zh-TW';
  narrative: string;
}

export interface AICareExtractionResponse {
  schemaVersion: typeof AI_CARE_RESPONSE_SCHEMA_VERSION;
  requestId: string;
  status: 'AI_GENERATED_DRAFT';
  drafts: AICareTaskDraft[];
  provenance: AIExtractionProvenance;
}

export interface AICareDraftSession {
  narrative: string;
  status: AIDraftStatus;
  response: AICareExtractionResponse;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const MAX_NARRATIVE_LENGTH = 1000;
const MAX_DRAFTS = 5;
const MAX_SHORT_TEXT = 150;
const MAX_NOTE = 500;
const MAX_ARRAY = 12;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[], path: string, errors: string[]) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) errors.push(`${path}.${key} 是不支援的欄位`);
  for (const key of allowed) if (!(key in value)) errors.push(`${path}.${key} 缺少必要欄位`);
}

function validNullableString(value: unknown, max: number) {
  return value === null || (typeof value === 'string' && value.trim().length > 0 && value.length <= max);
}

function validStringArray(value: unknown, maxItems = MAX_ARRAY) {
  return Array.isArray(value) && value.length <= maxItems
    && value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= MAX_NOTE);
}

function validEnumArray(value: unknown, allowed: readonly string[]) {
  return Array.isArray(value) && value.length <= MAX_ARRAY
    && value.every((item) => typeof item === 'string' && allowed.includes(item));
}

export function validateAICareExtractionRequest(value: unknown): ValidationResult<AICareExtractionRequest> {
  const errors: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ['request 必須是物件'] };
  exactKeys(value, ['schemaVersion', 'requestId', 'locale', 'narrative'], 'request', errors);
  if (value.schemaVersion !== AI_CARE_REQUEST_SCHEMA_VERSION) errors.push('不支援的 request schema version');
  if (typeof value.requestId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.requestId)) errors.push('requestId 格式無效');
  if (value.locale !== 'zh-TW') errors.push('locale 只支援 zh-TW');
  if (typeof value.narrative !== 'string' || !value.narrative.trim() || value.narrative.length > MAX_NARRATIVE_LENGTH) errors.push('narrative 必須是 1–1000 字');
  return errors.length ? { ok: false, errors } : { ok: true, value: value as unknown as AICareExtractionRequest };
}

function validateDraft(value: unknown, index: number, errors: string[]) {
  const path = `drafts[${index}]`;
  if (!isRecord(value)) { errors.push(`${path} 必須是物件`); return; }
  exactKeys(value, ['id', 'careTask', 'timePeriod', 'frequency', 'assistanceRequired', 'currentDifficulty', 'backupCandidate', 'backupAvailability', 'proposedConfirmationStatus', 'needsConfirmation', 'confirmationItems', 'uncertaintyNotes', 'sourceEvidence'], path, errors);
  if (typeof value.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.id)) errors.push(`${path}.id 格式無效`);

  if (!isRecord(value.careTask)) errors.push(`${path}.careTask 必須是物件`);
  else {
    exactKeys(value.careTask, ['title', 'category'], `${path}.careTask`, errors);
    if (typeof value.careTask.title !== 'string' || !value.careTask.title.trim() || value.careTask.title.length > MAX_SHORT_TEXT) errors.push(`${path}.careTask.title 無效`);
    if (value.careTask.category !== null && (typeof value.careTask.category !== 'string' || !TASK_CATEGORIES.includes(value.careTask.category as TaskCategory))) errors.push(`${path}.careTask.category 無效`);
  }
  if (!isRecord(value.timePeriod)) errors.push(`${path}.timePeriod 必須是物件`);
  else {
    exactKeys(value.timePeriod, ['label', 'exactTimes'], `${path}.timePeriod`, errors);
    if (!validNullableString(value.timePeriod.label, MAX_SHORT_TEXT)) errors.push(`${path}.timePeriod.label 無效`);
    if (!validStringArray(value.timePeriod.exactTimes, 8) || (Array.isArray(value.timePeriod.exactTimes) && value.timePeriod.exactTimes.some((time: unknown) => typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))) errors.push(`${path}.timePeriod.exactTimes 無效`);
  }
  if (!isRecord(value.frequency)) errors.push(`${path}.frequency 必須是物件`);
  else {
    exactKeys(value.frequency, ['occurrenceType', 'count', 'unit', 'weekdays', 'freeText'], `${path}.frequency`, errors);
    if (value.frequency.occurrenceType !== null && (typeof value.frequency.occurrenceType !== 'string' || !AI_OCCURRENCE_TYPES.includes(value.frequency.occurrenceType as AIOccurrenceType))) errors.push(`${path}.frequency.occurrenceType 無效`);
    if (value.frequency.count !== null && (!Number.isInteger(value.frequency.count) || Number(value.frequency.count) < 1 || Number(value.frequency.count) > 100)) errors.push(`${path}.frequency.count 無效`);
    if (!validNullableString(value.frequency.unit, 40) || !validNullableString(value.frequency.freeText, MAX_NOTE)) errors.push(`${path}.frequency 文字欄位無效`);
    if (!validEnumArray(value.frequency.weekdays, WEEKDAYS)) errors.push(`${path}.frequency.weekdays 無效`);
  }
  if (!isRecord(value.assistanceRequired)) errors.push(`${path}.assistanceRequired 必須是物件`);
  else {
    exactKeys(value.assistanceRequired, ['value', 'proposedSupportModes'], `${path}.assistanceRequired`, errors);
    if (value.assistanceRequired.value !== null && typeof value.assistanceRequired.value !== 'boolean') errors.push(`${path}.assistanceRequired.value 無效`);
    if (!validEnumArray(value.assistanceRequired.proposedSupportModes, SUPPORT_MODES)) errors.push(`${path}.assistanceRequired.proposedSupportModes 無效`);
  }
  if (!validNullableString(value.currentDifficulty, MAX_NOTE)) errors.push(`${path}.currentDifficulty 無效`);
  if (!isRecord(value.backupCandidate)) errors.push(`${path}.backupCandidate 必須是物件`);
  else {
    exactKeys(value.backupCandidate, ['mentionedLabel'], `${path}.backupCandidate`, errors);
    if (!validNullableString(value.backupCandidate.mentionedLabel, MAX_SHORT_TEXT)) errors.push(`${path}.backupCandidate.mentionedLabel 無效`);
  }
  if (!isRecord(value.backupAvailability)) errors.push(`${path}.backupAvailability 必須是物件`);
  else {
    exactKeys(value.backupAvailability, ['weekdays', 'exactTimes', 'freeText'], `${path}.backupAvailability`, errors);
    if (!validEnumArray(value.backupAvailability.weekdays, WEEKDAYS)) errors.push(`${path}.backupAvailability.weekdays 無效`);
    if (!validStringArray(value.backupAvailability.exactTimes, 8) || (Array.isArray(value.backupAvailability.exactTimes) && value.backupAvailability.exactTimes.some((time: unknown) => typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))) errors.push(`${path}.backupAvailability.exactTimes 無效`);
    if (!validNullableString(value.backupAvailability.freeText, MAX_NOTE)) errors.push(`${path}.backupAvailability.freeText 無效`);
  }
  if (value.proposedConfirmationStatus !== null && value.proposedConfirmationStatus !== 'POSSIBLE') errors.push(`${path}.proposedConfirmationStatus 最多只能是 POSSIBLE`);
  if (typeof value.needsConfirmation !== 'boolean') errors.push(`${path}.needsConfirmation 無效`);
  if (!validStringArray(value.confirmationItems)) errors.push(`${path}.confirmationItems 無效`);
  if (!Array.isArray(value.uncertaintyNotes) || value.uncertaintyNotes.length > MAX_ARRAY) errors.push(`${path}.uncertaintyNotes 無效`);
  else value.uncertaintyNotes.forEach((note, noteIndex) => {
    if (!isRecord(note)) { errors.push(`${path}.uncertaintyNotes[${noteIndex}] 無效`); return; }
    exactKeys(note, ['field', 'reasonCode', 'message'], `${path}.uncertaintyNotes[${noteIndex}]`, errors);
    if (![note.field, note.reasonCode, note.message].every((item) => typeof item === 'string' && item.length > 0 && item.length <= MAX_NOTE)) errors.push(`${path}.uncertaintyNotes[${noteIndex}] 文字無效`);
  });
  if (!Array.isArray(value.sourceEvidence) || value.sourceEvidence.length > MAX_ARRAY) errors.push(`${path}.sourceEvidence 無效`);
  else value.sourceEvidence.forEach((evidence, evidenceIndex) => {
    if (!isRecord(evidence)) { errors.push(`${path}.sourceEvidence[${evidenceIndex}] 無效`); return; }
    exactKeys(evidence, ['field', 'excerpt'], `${path}.sourceEvidence[${evidenceIndex}]`, errors);
    if (![evidence.field, evidence.excerpt].every((item) => typeof item === 'string' && item.length > 0 && item.length <= MAX_NOTE)) errors.push(`${path}.sourceEvidence[${evidenceIndex}] 文字無效`);
  });
}

export function validateAICareExtractionResponse(value: unknown): ValidationResult<AICareExtractionResponse> {
  const errors: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ['response 必須是物件'] };
  exactKeys(value, ['schemaVersion', 'requestId', 'status', 'drafts', 'provenance'], 'response', errors);
  if (value.schemaVersion !== AI_CARE_RESPONSE_SCHEMA_VERSION) errors.push('不支援的 response schema version');
  if (typeof value.requestId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.requestId)) errors.push('response.requestId 格式無效');
  if (value.status !== 'AI_GENERATED_DRAFT') errors.push('response.status 必須是 AI_GENERATED_DRAFT');
  if (!Array.isArray(value.drafts) || value.drafts.length < 1 || value.drafts.length > MAX_DRAFTS) errors.push('response.drafts 必須包含 1–5 筆草稿');
  else value.drafts.forEach((draft, index) => validateDraft(draft, index, errors));
  if (!isRecord(value.provenance)) errors.push('response.provenance 必須是物件');
  else {
    exactKeys(value.provenance, ['provider', 'modelId', 'modelRevision', 'contractVersion'], 'response.provenance', errors);
    if (value.provenance.provider !== 'DETERMINISTIC_MOCK' || value.provenance.modelId !== 'winwin-fictional-rule-fixture' || value.provenance.modelRevision !== 'phase-1-v1' || value.provenance.contractVersion !== AI_CARE_RESPONSE_SCHEMA_VERSION) errors.push('response.provenance 無效');
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: value as unknown as AICareExtractionResponse };
}

export function markAIDraftEdited(session: AICareDraftSession): AICareDraftSession {
  return { ...session, status: 'USER_EDITED_DRAFT' };
}

export function confirmAICareDraft(session: AICareDraftSession): AICareDraftSession {
  return { ...session, status: 'USER_CONFIRMED_DRAFT' };
}
