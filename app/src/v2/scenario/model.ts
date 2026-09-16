import type { CaseParticipantRef } from '../authorization/domainAuthorizationContract';
import type { PrototypeCareActivityCategory, PrototypeCareTime, PrototypeResponsibilityKind } from '../types/prototype';

export type CareInterruptionDuration = 'HOURS_24' | 'HOURS_72' | 'DAYS_7' | 'LONG_TERM';

export interface CareInterruptionScenario {
  id: string;
  caseId: string;
  unavailableMemberId: string;
  startAt: string;
  duration: CareInterruptionDuration;
  createdAt: string;
}

export type CoverageStatus = 'COVERED' | 'UNCONFIRMED' | 'UNCOVERED' | 'UNKNOWN';
export type CoverageReasonCode =
  | 'CONFIRMED_BACKUP'
  | 'WAITING_FOR_ACCEPTANCE'
  | 'NO_BACKUP_ASSIGNMENT'
  | 'UNAVAILABLE_MEMBER_ASSIGNED'
  | 'RESPONSIBILITY_MISMATCH'
  | 'INSUFFICIENT_INFORMATION';

export interface CoverageResult {
  careNeedActionId: string;
  title: string;
  activityCategory?: PrototypeCareActivityCategory;
  careTime?: PrototypeCareTime;
  status: CoverageStatus;
  reasonCode: CoverageReasonCode;
  explanation: string;
  relevantMember?: CaseParticipantRef;
  relevantMemberName?: string;
  responsibilityKind?: PrototypeResponsibilityKind;
  relevantActionId?: string;
}

export interface CoverageAnalysis {
  scenarioId: string;
  results: CoverageResult[];
  counts: Record<CoverageStatus, number>;
}

export interface ScenarioBackupInput {
  scenarioId: string;
  careNeedActionId: string;
  assignee: CaseParticipantRef;
  responsibilityKind: PrototypeResponsibilityKind;
  responseRequestedBy: string;
}

export type NewCareInterruptionScenario = Omit<CareInterruptionScenario, 'id' | 'createdAt'>;
