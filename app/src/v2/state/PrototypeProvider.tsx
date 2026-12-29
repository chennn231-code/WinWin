import { answerQuestion } from './questionReplies';
import { saveOwnServiceHours, SERVICE_PREVIEW_TIMES, type ServiceHours } from '../workload/serviceProtection';
import { createContext, useContext, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { submitPrototypeCareUpdate, type CareUpdateFormContext, type CareUpdateSubmitResult, advanceDemoReadCursor, beginIdentityRegistration, completeIdentityRegistration, createInitialPrototypeState, resolveQuestion, selectDemoActor, selectIdentityType, selectProfessionalType } from './prototypeState';
import { submitScenarioBackup, type ScenarioBackupContext, type ScenarioBackupResult, recordCareContinuityAnalysis, saveCareInterruptionScenario, transitionCompetitionAction } from '../scenario/applicationState';
import { acceptPrototypeInvitation, createPrototypeInvitation, declinePrototypeInvitation, removeWorkspaceCaseAccess, resendPrototypeInvitation, revokePrototypeInvitation, setProfessionalVerification, simulateInvitationLogin, togglePrivateTag } from './invitationWorkspaceState';
import { publishProfessionalRecord } from './professionalRecordState';
import type { CaseParticipantRef } from '../authorization/domainAuthorizationContract';
import type { ActionStatus, ActivityBoundary, DemoRole, IdentityRegistrationMode, NewUpdateInput, PrimaryIdentityType, ProfessionalRecordDraft, ProfessionalType, PrototypeInvitationInput, PrototypeState } from '../types/prototype';
import type { NewCareInterruptionScenario, ScenarioBackupInput } from '../scenario/model';

type OperationResult = { ok: true } | { ok: false; message: string };

interface PrototypeContextValue {
  /** Presentation/demo adapter marker. This provider is not security enforcement. */
  adapterKind: 'DEMO_NON_AUTHORITATIVE';
  state: PrototypeState;
  selectActor: (caseId: string, participant: CaseParticipantRef, displayRole: DemoRole) => void;
  beginRegistration: (mode: IdentityRegistrationMode) => void;
  chooseIdentityType: (identityType: PrimaryIdentityType) => void;
  chooseProfessionalType: (professionalType: ProfessionalType) => void;
  completeRegistration: () => void;
  addUpdate: (input: NewUpdateInput, context: CareUpdateFormContext) => CareUpdateSubmitResult;
  moveAction: (actionId: string, status: ActionStatus, completionNote?: string) => OperationResult;
  answerQuestion: (questionId: string, text: string, context: string) => OperationResult;
  markQuestionResolved: (questionId: string) => OperationResult;
  createInvitation: (input: PrototypeInvitationInput) => void;
  acceptInvitation: (invitationId: string) => void;
  declineInvitation: (invitationId: string) => void;
  revokeInvitation: (invitationId: string) => void;
  resendInvitation: (invitationId: string) => void;
  simulateInvitationLogin: (invitationId: string) => void;
  setInvitationVerification: (invitationId: string, status: 'VERIFIED' | 'REJECTED') => void;
  toggleCaseTag: (caseId: string, tagId: string) => void;
  removeCaseAccess: (caseId: string, reason: 'EXPIRED' | 'REVOKED') => void;
  advanceReadCursor: (caseId: string, requestedBoundary: ActivityBoundary) => void;
  publishRecord: (draft: ProfessionalRecordDraft) => string | null;
  saveInterruptionScenario: (input: NewCareInterruptionScenario) => void;
  createScenarioBackup: (input: ScenarioBackupInput, context: ScenarioBackupContext) => ScenarioBackupResult;
  analyzeInterruptionScenario: (scenarioId: string) => void;
  clearSuccess: () => void;
  saveServiceHours: (caseId: string, participant: CaseParticipantRef, hours: ServiceHours) => boolean;
  setServicePreviewTime: (value: string) => void;
}

const PrototypeContext = createContext<PrototypeContextValue | null>(null);

export function PrototypeProvider({ children, initialState }: PropsWithChildren<{ initialState?: PrototypeState }>) {
  const [state, setState] = useState(() => initialState ? structuredClone(initialState) : createInitialPrototypeState());
  // Keep synchronous event handlers on the latest snapshot, including batched context changes.
  const stateRef = useRef(state);
  const updateState = (update: (current: PrototypeState) => PrototypeState) => {
    const next = update(stateRef.current);
    stateRef.current = next;
    setState(next);
  };
  const value = useMemo<PrototypeContextValue>(() => ({
    adapterKind: 'DEMO_NON_AUTHORITATIVE',
    state,
    saveServiceHours: (caseId, participant, hours) => {
      const next = saveOwnServiceHours(stateRef.current, caseId, participant, hours);
      if (next === stateRef.current) return false;
      updateState(() => next); return true;
    },
    setServicePreviewTime: (value) => {
      if (SERVICE_PREVIEW_TIMES.some(time => time.value === value)) updateState(current => ({ ...current, servicePreviewTime: value }));
    },
    selectActor: (caseId, participant, displayRole) => updateState((current) => selectDemoActor(current, caseId, participant, displayRole)),
    beginRegistration: (mode) => updateState((current) => beginIdentityRegistration(current, mode)),
    chooseIdentityType: (identityType) => updateState((current) => selectIdentityType(current, identityType)),
    chooseProfessionalType: (professionalType) => updateState((current) => selectProfessionalType(current, professionalType)),
    completeRegistration: () => updateState((current) => completeIdentityRegistration(current)),
    addUpdate: (input, context) => {
      const submission = submitPrototypeCareUpdate(stateRef.current, input, context);
      if (submission.result.ok) updateState(current => ({ ...submission.state, successSequence: (current.successSequence ?? 0) + 1 }));
      return submission.result;
    },
    moveAction: (actionId, status, completionNote) => {
      const current = stateRef.current;
      const next = transitionCompetitionAction(current, actionId, status, completionNote);
      if (next === current) return { ok: false, message: '目前無法執行這一步，請確認使用身分、權限與事項狀態' };
      updateState(() => ({ ...next, successActionId: status === 'DECLINED' ? undefined : actionId, successSequence: (current.successSequence ?? 0) + 1 }));
      return { ok: true };
    },
    answerQuestion: (questionId, text, context) => {
      const current = stateRef.current;
      const next = answerQuestion(current, questionId, text, context);
      if (next === current) return { ok:false, message:'尚未送出，請確認內容、使用身分與問題目前是否仍可回覆' };
      updateState(() => ({ ...next, successSequence:(current.successSequence ?? 0)+1 }));
      return { ok:true };
    },
    markQuestionResolved: (questionId) => {
      const current = stateRef.current;
      const next = resolveQuestion(current, questionId);
      if (next === current) return { ok: false, message: '目前無法標示問題已解決，請確認使用身分與權限' };
      updateState(() => ({ ...next, successActionId: undefined, successSequence: (current.successSequence ?? 0) + 1 }));
      return { ok: true };
    },
    createInvitation: (input) => updateState((current) => createPrototypeInvitation(current, input)),
    acceptInvitation: (invitationId) => updateState((current) => acceptPrototypeInvitation(current, invitationId)),
    declineInvitation: (invitationId) => updateState((current) => declinePrototypeInvitation(current, invitationId)),
    revokeInvitation: (invitationId) => updateState((current) => revokePrototypeInvitation(current, invitationId)),
    resendInvitation: (invitationId) => updateState((current) => resendPrototypeInvitation(current, invitationId)),
    simulateInvitationLogin: (invitationId) => updateState((current) => simulateInvitationLogin(current, invitationId)),
    setInvitationVerification: (invitationId, status) => updateState((current) => setProfessionalVerification(current, invitationId, status)),
    toggleCaseTag: (caseId, tagId) => updateState((current) => togglePrivateTag(current, caseId, tagId)),
    removeCaseAccess: (caseId, reason) => updateState((current) => removeWorkspaceCaseAccess(current, caseId, reason)),
    advanceReadCursor: (caseId, requestedBoundary) => updateState((current) => advanceDemoReadCursor(current, caseId, requestedBoundary)),
    publishRecord: (draft) => {
      const current = stateRef.current;
      const publishedId = draft.recordId ?? `professional-record-demo-${current.professionalRecordVersions.length + 1}`;
      const next = publishProfessionalRecord(current, draft);
      if (next === current) return null;
      updateState(() => next);
      return publishedId;
    },
    saveInterruptionScenario: (input) => updateState((current) => saveCareInterruptionScenario(current, input)),
    createScenarioBackup: (input, context) => {
      const submission = submitScenarioBackup(stateRef.current, input, context);
      if (submission.result.ok) updateState(() => submission.state);
      return submission.result;
    },
    analyzeInterruptionScenario: (scenarioId) => updateState((current) => recordCareContinuityAnalysis(current, scenarioId)),
    clearSuccess: () => updateState((current) => ({ ...current, successMessage: null, successActionId: undefined }))
  }), [state]);
  return <PrototypeContext.Provider value={value}>{children}</PrototypeContext.Provider>;
}

export function usePrototype() {
  const value = useContext(PrototypeContext);
  if (!value) throw new Error('usePrototype must be used inside PrototypeProvider');
  return value;
}
