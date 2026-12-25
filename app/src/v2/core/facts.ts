import type { CaseParticipantRef } from '../authorization/domainAuthorizationContract';

/** WinWin Core fact contracts. These fields retain Prototype semantics, not Backend persistence. */
export type DemoRole = 'FAMILY' | 'DAY_CARE' | 'NURSE';
export type SharingScope = 'AUTHOR_ONLY' | 'SHARED_CARE' | 'FAMILY_ONLY' | 'DIRECT_PARTICIPANTS';
export type PrototypeResponsibilityKind = 'COORDINATION' | 'CARE_EXECUTION';
export type PrototypeDaypart = 'MORNING' | 'NOON' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
export type PrototypeTimeFlexibility = 'FIXED' | 'FLEXIBLE' | 'AS_NEEDED';
export type PrototypeRecurrence = 'ONE_TIME' | 'DAILY';
export interface PrototypeTemporalPattern {
  recurrence: PrototypeRecurrence;
  /** Required for deterministically placed ONE_TIME occurrences. */
  date?: string;
}
export interface PrototypeCareNeed {
  id: string;
  caseId: string;
  title: string;
  activityCategory: PrototypeCareActivityCategory;
  careTime: PrototypeCareTime;
  temporalPattern: PrototypeTemporalPattern;
  currentResponsibilityKind: PrototypeResponsibilityKind;
  currentResponsibleMemberId: string | null;
  coverageInformationComplete: boolean;
  sourceLabel: string;
  sharingScope: SharingScope;
  participantRefs?: CaseParticipantRef[];
  /** Temporary bridge to the Phase 1/2 Action fixture carrying the normal arrangement. */
  legacySourceActionId?: string;
}
export type PrototypeCareActivityCategory =
  | 'DAILY_CARE' | 'MEALS' | 'MEDICATION_SUPPORT' | 'HOUSEWORK' | 'COMPANIONSHIP'
  | 'OUTING_TRANSPORT' | 'MEDICAL_VISIT' | 'COORDINATION' | 'AD_HOC_SUPPORT';
export interface PrototypeCareTime {
  daypart: PrototypeDaypart;
  flexibility?: PrototypeTimeFlexibility;
  exactTime?: string;
  timeWindow?: { start: string; end: string };
}
export interface CareCircleMember {
  id: string;
  caseId: string;
  name: string;
  role: DemoRole;
  participant: CaseParticipantRef;
  relationship: string;
  purpose: string;
  scopeSummary: string;
  validFrom: string;
  validUntil: string | null;
  status: 'ACTIVE' | 'EXPIRING';
  careStructureRole?: 'PRIMARY_CAREGIVER' | 'FAMILY_PARTICIPANT' | 'PROFESSIONAL_PARTICIPANT';
  formalServiceLabel?: string;
}

/** Read-only authorized context supplied by the existing Prototype authority adapter. */
export interface CareFactGrantPath {
  identity: { id: string };
  membership: { id: string; relationship: 'SELF' | 'FAMILY_MEMBER' | 'PROFESSIONAL_SERVICE' };
  grant: { targetScopes: Array<'CASE' | 'RECORD'>; capabilities: string[] };
}

/** A projection of recorded facts; never inferred from Action counts or Coverage. */
export interface CareStructureFacts {
  caseId: string;
  primaryCaregiver: CareCircleMember | null;
  participants: Array<{ member: CareCircleMember; careNeeds: PrototypeCareNeed[]; formalServiceInvolvement: string | null }>;
  totalCareNeeds: number;
  unassignedCareNeeds: PrototypeCareNeed[];
}
