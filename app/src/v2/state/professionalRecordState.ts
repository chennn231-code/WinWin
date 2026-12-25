import { demoAuthorizationNow } from '../data/demoClock';
import type {
  FamilyProfessionalRecordProjection,
  ProfessionalRecordDraft,
  ProfessionalRecordVersion,
  PrototypeState
} from '../types/prototype';
import { currentActorGrantPaths, nextDemoActivitySequence, sameParticipant, type DemoOperationAvailability } from './prototypeState';
import {
  currentActorCanViewFullProfessionalRecord,
  currentActorCanViewProfessionalRecord,
  visibleProfessionalRecordsForCurrentActor
} from './caseCollaborationSelectors';

export const PROFESSIONAL_RECORD_DEMO_LABEL = '護理師展示情境';

export const EMPTY_PROFESSIONAL_RECORD_DRAFT: ProfessionalRecordDraft = {
  caseId: 'demo-case',
  actingRole: 'NURSE',
  purpose: '日照護理服務紀錄與交接',
  sharingScope: 'SHARED_CARE',
  content: {
    serviceDate: '2026-08-25',
    startedAt: '14:00',
    endedAt: '14:30',
    serviceLocation: '安心日照（虛構）',
    subjectReport: '',
    objectiveObservation: '',
    assessmentSummary: '',
    serviceProvided: '',
    followUpPlan: '',
    followUpDueDate: '2026-08-27',
    professionalOnlyNotes: ''
  }
};

export type ProfessionalRecordErrors = Partial<Record<
  | 'serviceDate'
  | 'startedAt'
  | 'endedAt'
  | 'serviceLocation'
  | 'objectiveObservation'
  | 'serviceProvided'
  | 'followUpPlan'
  | 'correctionReason',
  string
>>;

export function canCreateProfessionalRecord(
  state: PrototypeState,
  caseId: string,
  now = demoAuthorizationNow()
) {
  return demoProfessionalRecordOperationAvailability(state, caseId, 'CREATE', undefined, now).allowed;
}

export function demoProfessionalRecordOperationAvailability(
  state: PrototypeState,
  caseId: string,
  operation: 'CREATE' | 'CORRECT',
  author?: ProfessionalRecordVersion['author'],
  now = demoAuthorizationNow()
): DemoOperationAvailability {
  const paths = currentActorGrantPaths(state, caseId, now).filter(({ identity, membership, grant }) =>
    grant.targetScopes.includes(operation === 'CREATE' ? 'CASE' : 'RECORD')
    && grant.capabilities.includes('CREATE_PROFESSIONAL_RECORD')
    && grant.sharingScopes.some((scope) => scope === 'SHARED_CARE' || scope === 'DIRECT_PARTICIPANTS' || scope === 'AUTHOR_ONLY')
    && (operation === 'CREATE' || (author && sameParticipant(author, { identityId: identity.id, membershipId: membership.id }))));
  if (paths.length > 1) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'AMBIGUOUS_DEMO_PATH' };
  return paths.length === 1
    ? { source: 'DEMO_NON_AUTHORITATIVE', allowed: true }
    : { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
}

export function professionalRecordGrantPath(
  state: PrototypeState,
  caseId: string,
  now = demoAuthorizationNow()
) {
  const paths = currentActorGrantPaths(state, caseId, now).filter(({ grant }) =>
    grant.targetScopes.includes('CASE')
    && grant.capabilities.includes('CREATE_PROFESSIONAL_RECORD')
    && grant.sharingScopes.some((scope) => scope === 'SHARED_CARE' || scope === 'DIRECT_PARTICIPANTS' || scope === 'AUTHOR_ONLY'));
  if (paths.length > 1) throw new Error('MULTIPLE_EFFECTIVE_PROFESSIONAL_RECORD_PATHS');
  return paths[0] ?? null;
}

export function createProfessionalRecordDraftForCurrentActor(state: PrototypeState, caseId: string): ProfessionalRecordDraft | null {
  const path = professionalRecordGrantPath(state, caseId);
  if (!path) return null;
  const sharingScope = path.grant.sharingScopes.find((scope) => scope === 'SHARED_CARE' || scope === 'DIRECT_PARTICIPANTS' || scope === 'AUTHOR_ONLY');
  if (!sharingScope) return null;
  return {
    ...structuredClone(EMPTY_PROFESSIONAL_RECORD_DRAFT),
    caseId,
    purpose: path.grant.purpose,
    sharingScope
  };
}

export function validateProfessionalRecordDraft(draft: ProfessionalRecordDraft): ProfessionalRecordErrors {
  const errors: ProfessionalRecordErrors = {};
  if (!draft.content.serviceDate) errors.serviceDate = '請選擇服務日期';
  if (!draft.content.startedAt) errors.startedAt = '請填寫開始時間';
  if (!draft.content.endedAt) errors.endedAt = '請填寫結束時間';
  if (draft.content.startedAt && draft.content.endedAt && draft.content.endedAt <= draft.content.startedAt) errors.endedAt = '結束時間必須晚於開始時間';
  if (!draft.content.serviceLocation.trim()) errors.serviceLocation = '請填寫虛構服務地點';
  if (!draft.content.objectiveObservation.trim()) errors.objectiveObservation = '請填寫客觀觀察';
  if (!draft.content.serviceProvided.trim()) errors.serviceProvided = '請填寫處置或服務內容';
  if (!draft.content.followUpPlan.trim()) errors.followUpPlan = '請填寫後續追蹤方式';
  if (draft.correctionOfVersionId && !draft.correctionReason?.trim()) errors.correctionReason = '請說明本次更正原因';
  return errors;
}

export function hasProfessionalRecordErrors(errors: ProfessionalRecordErrors) {
  return Object.keys(errors).length > 0;
}

export function latestProfessionalRecordVersions(state: PrototypeState, caseId: string) {
  const latestByRecord = new Map<string, ProfessionalRecordVersion>();
  for (const version of state.professionalRecordVersions.filter((item) => item.caseId === caseId)) {
    const current = latestByRecord.get(version.recordId);
    if (current?.versionNumber === version.versionNumber) throw new Error('MULTIPLE_CURRENT_PROFESSIONAL_RECORD_VERSIONS');
    if (!current || version.versionNumber > current.versionNumber) latestByRecord.set(version.recordId, version);
  }
  return [...latestByRecord.values()].sort((a, b) => b.activitySequence - a.activitySequence);
}

export function visibleProfessionalRecordVersions(state: PrototypeState, caseId: string) {
  return visibleProfessionalRecordsForCurrentActor(state, caseId);
}

export function professionalRecordVersions(state: PrototypeState, recordId: string) {
  return state.professionalRecordVersions
    .filter((item) => item.recordId === recordId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

export function professionalRecordVersion(state: PrototypeState, recordId: string) {
  const versions = professionalRecordVersions(state, recordId);
  if (versions.length === 0) return null;
  const current = versions.filter((version) => version.versionNumber === versions[0].versionNumber);
  if (current.length > 1) throw new Error('MULTIPLE_CURRENT_PROFESSIONAL_RECORD_VERSIONS');
  return current[0];
}

export function professionalRecordAccess(state: PrototypeState, recordId: string) {
  const record = professionalRecordVersion(state, recordId);
  if (!record || !currentActorCanViewProfessionalRecord(state, record)) return null;
  return { record, canViewFull: currentActorCanViewFullProfessionalRecord(state, record) };
}

export function createCorrectionDraft(version: ProfessionalRecordVersion): ProfessionalRecordDraft {
  return {
    caseId: version.caseId,
    actingRole: version.actingRole,
    purpose: version.purpose,
    sharingScope: version.sharingScope,
    content: structuredClone(version.content),
    recordId: version.recordId,
    correctionOfVersionId: version.id,
    correctionReason: ''
  };
}

export function publishProfessionalRecord(
  state: PrototypeState,
  draft: ProfessionalRecordDraft,
  now = demoAuthorizationNow()
): PrototypeState {
  const existingVersions = draft.recordId ? professionalRecordVersions(state, draft.recordId) : [];
  const correctingVersion = draft.correctionOfVersionId && draft.recordId ? professionalRecordVersion(state, draft.recordId) : null;
  const availability = demoProfessionalRecordOperationAvailability(
    state,
    draft.caseId,
    correctingVersion ? 'CORRECT' : 'CREATE',
    correctingVersion?.author,
    now
  );
  if (!availability.allowed) return state;
  const authorizedPaths = currentActorGrantPaths(state, draft.caseId, now).filter(({ identity, membership, grant }) =>
    grant.capabilities.includes('CREATE_PROFESSIONAL_RECORD')
    && grant.targetScopes.includes(correctingVersion ? 'RECORD' : 'CASE')
    && grant.purpose === draft.purpose
    && grant.sharingScopes.includes(draft.sharingScope)
    && (!correctingVersion || sameParticipant(correctingVersion.author, { identityId: identity.id, membershipId: membership.id })));
  if (authorizedPaths.length > 1) throw new Error('MULTIPLE_EFFECTIVE_PROFESSIONAL_RECORD_PATHS');
  const authorizedPath = authorizedPaths[0] ?? null;
  if (!authorizedPath || hasProfessionalRecordErrors(validateProfessionalRecordDraft(draft))) return state;
  if (draft.correctionOfVersionId && correctingVersion?.id !== draft.correctionOfVersionId) return state;
  const recordId = draft.recordId ?? `professional-record-demo-${state.professionalRecordVersions.length + 1}`;
  const versionNumber = existingVersions.length + 1;
  const id = `${recordId}-v${versionNumber}`;
  const timestamp = now.toISOString();
  const version: ProfessionalRecordVersion = {
    id,
    recordId,
    caseId: draft.caseId,
    versionNumber,
    authorName: '陳護理師',
    author: { identityId: authorizedPath.identity.id, membershipId: authorizedPath.membership.id },
    actingRole: 'NURSE',
    purpose: draft.purpose,
    sharingScope: draft.sharingScope,
    occurredAt: `${draft.content.serviceDate}T${draft.content.startedAt}:00+08:00`,
    recordedAt: timestamp,
    publishedAt: timestamp,
    activitySequence: nextDemoActivitySequence(state, draft.caseId),
    supersedesVersionId: draft.correctionOfVersionId,
    correctionReason: draft.correctionReason?.trim() || undefined,
    content: structuredClone(draft.content)
  };
  return {
    ...state,
    professionalRecordVersions: [...state.professionalRecordVersions, version],
    successMessage: versionNumber > 1 ? '已追加更正；原始版本仍完整保留' : '已發布虛構專業照顧紀錄'
  };
}

export function familyProfessionalRecordProjection(
  state: PrototypeState,
  recordId: string
): FamilyProfessionalRecordProjection | null {
  const version = professionalRecordVersion(state, recordId);
  if (!version || version.sharingScope !== 'SHARED_CARE') return null;
  return {
    recordId: version.recordId,
    versionNumber: version.versionNumber,
    authorLabel: `${version.authorName}｜日照護理師（虛構）`,
    occurredAt: version.occurredAt,
    purpose: version.purpose,
    objectiveObservation: version.content.objectiveObservation,
    serviceProvided: version.content.serviceProvided,
    followUpPlan: version.content.followUpPlan,
    followUpDueDate: version.content.followUpDueDate,
    wasCorrected: version.versionNumber > 1
  };
}

export function currentActorProfessionalRecordProjection(state: PrototypeState, recordId: string) {
  const access = professionalRecordAccess(state, recordId);
  if (!access || access.canViewFull) return null;
  return familyProfessionalRecordProjection(state, recordId);
}
