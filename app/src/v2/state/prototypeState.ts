import { selectVisibleCareNeedFacts } from '../core/careFactSelectors';
import { INITIAL_PROTOTYPE_STATE } from '../data/mockData';
import type {
  ActivityBoundary,
  ActionStatus,
  DemoRole,
  IdentityRegistrationMode,
  MockRoleGrant,
  NewUpdateInput,
  PrimaryIdentityType,
  ProfessionalType,
  PrototypeAction,
  PrototypeGrantPath,
  PrototypeIdentity,
  PrototypeQuestion,
  PrototypeResponsibilityCycle,
  PrototypeState,
  SharingScope,
  TimelineEntry
} from '../types/prototype';
import type { CaseParticipantRef } from '../authorization/domainAuthorizationContract';
import { demoAuthorizationNow, canonicalDemoActivityTimestamp } from '../data/demoClock';

const ACTION_TRANSITIONS: Partial<Record<ActionStatus, ActionStatus[]>> = {
  PENDING_ACCEPTANCE: ['ACCEPTED', 'DECLINED'],
  ACCEPTED: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
  NEEDS_REASSIGNMENT: ['PENDING_ACCEPTANCE']
};

export function createInitialPrototypeState(): PrototypeState {
  return structuredClone(INITIAL_PROTOTYPE_STATE);
}

function exactlyOneOrNull<T>(items: T[], invariant: string): T | null {
  if (items.length > 1) throw new Error(invariant);
  return items[0] ?? null;
}

export function beginIdentityRegistration(state: PrototypeState, mode: IdentityRegistrationMode): PrototypeState {
  return { ...state, identityDraft: { mode, identityType: null, professionalType: null }, successMessage: null };
}

export function selectIdentityType(state: PrototypeState, identityType: PrimaryIdentityType): PrototypeState {
  return { ...state, identityDraft: { ...state.identityDraft, identityType, professionalType: null }, successMessage: null };
}

export function selectProfessionalType(state: PrototypeState, professionalType: ProfessionalType): PrototypeState {
  if (state.identityDraft.identityType !== 'PROFESSIONAL') return state;
  return { ...state, identityDraft: { ...state.identityDraft, professionalType }, successMessage: null };
}

export function completeIdentityRegistration(state: PrototypeState): PrototypeState {
  const { mode, identityType, professionalType } = state.identityDraft;
  if (!identityType || (identityType === 'PROFESSIONAL' && !professionalType)) return state;
  const identity: PrototypeIdentity = {
    id: `prototype-identity-${state.identities.length + 1}`,
    accountId: state.currentAccountId,
    identityType,
    professionalType,
    verificationStatus: 'DECLARED',
    isPrimary: mode === 'PRIMARY'
  };
  const identities = mode === 'PRIMARY'
    ? [identity]
    : [...state.identities, { ...identity, isPrimary: false }];
  return {
    ...state,
    identities,
    memberships: mode === 'PRIMARY' ? [] : state.memberships,
    roleGrants: mode === 'PRIMARY' ? [] : state.roleGrants,
    identityDraft: { mode, identityType, professionalType },
    successMessage: mode === 'PRIMARY' ? '已記錄主要身分的虛構登錄狀態' : '已新增第二身分，尚待完成驗證'
  };
}

export function identityHasCaseAccess(state: PrototypeState, identityId: string, caseId: string) {
  const identity = exactlyOneOrNull(state.identities.filter((item) => item.id === identityId), 'MULTIPLE_EXACT_IDENTITIES');
  if (!identity || identity.verificationStatus !== 'VERIFIED') return false;
  return validGrantPaths(state, caseId).some(({ identity: pathIdentity }) => pathIdentity.id === identityId);
}

export function validGrantPaths(state: PrototypeState, caseId: string): PrototypeGrantPath[] {
  return state.roleGrants.flatMap((grant) => {
    const membership = exactlyOneOrNull(state.memberships.filter((item) => item.id === grant.membershipId && item.caseId === caseId && item.status === 'ACTIVE'), 'MULTIPLE_EXACT_GRANT_MEMBERSHIPS');
    const identity = membership && exactlyOneOrNull(state.identities.filter((item) => item.id === membership.identityId && item.verificationStatus === 'VERIFIED'), 'MULTIPLE_EXACT_GRANT_IDENTITIES');
    if (!membership || !identity) return [];
    return [{ identity, membership, grant }];
  });
}

function dateOnlyStartsAt(value: string) {
  return new Date(`${value}T00:00:00+08:00`).getTime();
}

function dateOnlyEndsAt(value: string) {
  return new Date(`${value}T23:59:59+08:00`).getTime();
}

export function currentActorGrantPaths(
  state: PrototypeState,
  caseId: string,
  now = demoAuthorizationNow()
): PrototypeGrantPath[] {
  if (!Number.isFinite(now.getTime())) return [];
  const workspaceCase = exactlyOneOrNull(state.workspaceCases.filter((item) => item.id === caseId), 'MULTIPLE_EXACT_WORKSPACE_CASES');
  if (!workspaceCase || !['ACTIVE', 'EXPIRING'].includes(workspaceCase.accessStatus)) return [];
  if (now.getTime() < dateOnlyStartsAt(workspaceCase.serviceStartsAt)) return [];
  if (workspaceCase.serviceEndsAt && now.getTime() >= dateOnlyEndsAt(workspaceCase.serviceEndsAt)) return [];

  const selection = state.demoActorSelections[caseId]?.participant;
  if (!selection) return [];
  return state.roleGrants.flatMap((grant) => {
    if (grant.membershipId !== selection.membershipId || !grant.purpose.trim() || grant.capabilities.length === 0 || grant.targetScopes.length === 0) return [];
    const membership = exactlyOneOrNull(state.memberships.filter((item) => item.id === grant.membershipId && item.caseId === caseId), 'MULTIPLE_EXACT_GRANT_MEMBERSHIPS');
    if (!membership || membership.status !== 'ACTIVE') return [];
    if (!sameParticipant(selection, { identityId: membership.identityId, membershipId: membership.id })) return [];
    if (membership.validUntil && now.getTime() >= dateOnlyEndsAt(membership.validUntil)) return [];
    const identity = exactlyOneOrNull(state.identities.filter((item) => item.id === membership.identityId), 'MULTIPLE_EXACT_GRANT_IDENTITIES');
    if (!identity || identity.accountId !== state.currentAccountId || identity.verificationStatus !== 'VERIFIED') return [];
    if (grant.startsAt && now.getTime() < dateOnlyStartsAt(grant.startsAt)) return [];
    if (grant.validUntil && now.getTime() >= dateOnlyEndsAt(grant.validUntil)) return [];
    return [{ identity, membership, grant }];
  });
}

export function demoActorPreviewMembers(state: PrototypeState, caseId: string) {
  return state.members.filter((member) => {
    if (member.caseId !== caseId || !['ACTIVE', 'EXPIRING'].includes(member.status)) return false;
    const previewState = {
      ...state,
      demoActorSelections: { ...state.demoActorSelections, [caseId]: { participant: member.participant, displayRole: member.role } }
    };
    return currentActorGrantPaths(previewState, caseId).length === 1;
  });
}

export function canMemberReceivePrototypeAction(state: PrototypeState, caseId: string, memberId: string) {
  const member = state.members.find((item) => item.id === memberId && item.caseId === caseId);
  if (!member || !['ACTIVE', 'EXPIRING'].includes(member.status)) return false;
  const previewState = {
    ...state,
    demoActorSelections: { ...state.demoActorSelections, [caseId]: { participant: member.participant, displayRole: member.role } }
  };
  return currentActorGrantPaths(previewState, caseId).some(({ grant }) =>
    grant.targetScopes.includes('RECORD') && grant.capabilities.includes('ACTION_ACCEPT'));
}

export function selectDemoActor(
  state: PrototypeState,
  caseId: string,
  participant: CaseParticipantRef,
  displayRole: DemoRole
): PrototypeState {
  return {
    ...state,
    activeRole: displayRole,
    demoActorSelections: { ...state.demoActorSelections, [caseId]: { participant, displayRole } },
    successMessage: null,
    successActionId: undefined
  };
}

export function shouldChooseActingContext(paths: PrototypeGrantPath[]) {
  return paths.length > 1;
}

export function grantPathAllows(grant: MockRoleGrant, requiredCapabilities: string[], requiredScope: 'CASE' | 'RECORD') {
  return requiredCapabilities.every((capability) => grant.capabilities.includes(capability)) && grant.targetScopes.includes(requiredScope);
}

export function anySingleGrantPathAllows(paths: PrototypeGrantPath[], requiredCapabilities: string[], requiredScope: 'CASE' | 'RECORD') {
  return paths.some((path) => grantPathAllows(path.grant, requiredCapabilities, requiredScope));
}

export function canTransitionAction(from: ActionStatus, to: ActionStatus) {
  return ACTION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function sameParticipant(left: CaseParticipantRef, right: CaseParticipantRef) {
  return left.identityId === right.identityId && left.membershipId === right.membershipId;
}

/** Existing record visibility policy applied to one complete, already-effective path. */
export function prototypePathCanViewScope(path: PrototypeGrantPath, scope: SharingScope, author?: CaseParticipantRef, participants: CaseParticipantRef[] = []) {
  if (!grantPathAllows(path.grant, ['RECORD_VIEW'], 'RECORD') || !path.grant.sharingScopes.includes(scope)) return false;
  const actor = participantForPath(path);
  if (scope === 'AUTHOR_ONLY') return Boolean(author && sameParticipant(actor, author));
  if (scope === 'FAMILY_ONLY') return path.membership.relationship === 'FAMILY_MEMBER';
  if (scope === 'DIRECT_PARTICIPANTS') return Boolean(author && sameParticipant(actor, author)) || participants.some(p => sameParticipant(actor, p));
  return scope === 'SHARED_CARE';
}

/** Target proof projection only: never changes the caller's account or Provider state. */
function actionRecipientPath(state: PrototypeState, caseId: string, participant: CaseParticipantRef, now: Date): PrototypeGrantPath | null {
  const members = state.members.filter(m => m.caseId === caseId && sameParticipant(m.participant, participant));
  const identities = state.identities.filter(i => i.id === participant.identityId);
  if (members.length !== 1 || identities.length !== 1 || !['ACTIVE', 'EXPIRING'].includes(members[0].status)) return null;
  const paths = currentActorGrantPaths({
    ...state, currentAccountId: identities[0].accountId,
    demoActorSelections: { ...state.demoActorSelections, [caseId]: { participant, displayRole: members[0].role } }
  }, caseId, now);
  if (paths.length !== 1 || !grantPathAllows(paths[0].grant, ['ACTION_ACCEPT', 'RECORD_VIEW'], 'RECORD')) return null;
  return paths[0];
}

function actionCreatorPaths(state: PrototypeState, caseId: string, actor: CaseParticipantRef, now: Date) {
  return currentActorGrantPaths(state, caseId, now).filter(path => sameParticipant(actor, participantForPath(path))
    && grantPathAllows(path.grant, ['ACTION_CREATE', 'ACTION_ASSIGN'], 'CASE')
    && grantPathAllows(path.grant, ['RECORD_VIEW'], 'RECORD'));
}

export function prototypeUpdateInvitationAllowed(state: PrototypeState, input: Pick<NewUpdateInput, 'caseId' | 'actor' | 'purpose' | 'sharingScope' | 'needsAction' | 'assignee'>, now = demoAuthorizationNow()) {
  if (!input.needsAction) return true;
  if (!input.assignee) return false;
  const updatePaths = careUpdateOperationPaths(state, input, now);
  const creatorPaths = actionCreatorPaths(state, input.caseId, input.actor, now);
  const target = actionRecipientPath(state, input.caseId, input.assignee, now);
  const participants = participantsForScope(input.sharingScope, input.actor, input.assignee);
  return updatePaths.length === 1 && creatorPaths.length === 1 && Boolean(target)
    && updatePaths[0].grant === creatorPaths[0].grant
    && prototypePathCanViewScope(creatorPaths[0], input.sharingScope, input.actor, participants)
    && prototypePathCanViewScope(target!, input.sharingScope, input.actor, participants);
}

/** Resolve a recorded source without guessing a private fact's legacy replacement. */
export function resolvePrototypeBackupSource(state: PrototypeState, caseId: string, sourceId: string) {
  const needs = state.careNeeds.filter(need => need.id === sourceId || need.legacySourceActionId === sourceId);
  if (needs.length > 1) return null;
  const careNeed = needs[0];
  if (careNeed && (careNeed.caseId !== caseId || state.careNeeds.filter(need => need.id === careNeed.id).length !== 1)) return null;
  const legacyId = careNeed?.legacySourceActionId ?? sourceId;
  const actions = state.actions.filter(action => action.id === legacyId);
  if (actions.length > 1) return null;
  const legacyAction = actions[0];
  if (legacyAction && (legacyAction.caseId !== caseId || legacyAction.backupForCareNeedId || legacyAction.backupForActionId)) return null;
  // An explicit legacy link must resolve. A Core-only source needs no legacy Action.
  if (careNeed?.legacySourceActionId && !legacyAction) return null;
  if (!careNeed && !legacyAction) return null;
  return { careNeed, legacyAction, legacyId };
}

function exactQuestionSource(state: PrototypeState, question: PrototypeQuestion) {
  const questions = state.questions.filter(q => q.id === question.id);
  const sources = state.timeline.filter(t => t.id === question.sourceTimelineEntryId);
  return questions.length === 1 && questions[0].caseId === question.caseId
    && questions[0].sourceTimelineEntryId === question.sourceTimelineEntryId
    && sources.length === 1 && sources[0].caseId === question.caseId ? sources[0] : null;
}

function questionReadableThroughPath(state: PrototypeState, question: PrototypeQuestion, path: PrototypeGrantPath) {
  const source = exactQuestionSource(state, question);
  return Boolean(source && path.membership.caseId === question.caseId
    && prototypePathCanViewScope(path, source.sharingScope, source.author, source.participantRefs));
}

export function prototypeActorCanViewQuestion(state: PrototypeState, question: PrototypeQuestion) {
  return currentActorGrantPaths(state, question.caseId).some(path => questionReadableThroughPath(state, question, path));
}

function questionSourceReadableThroughPath(state: PrototypeState, action: PrototypeAction, path: PrototypeGrantPath) {
  if (action.sourceTimelineEntryId !== undefined) {
    const sources = state.timeline.filter(t => t.id === action.sourceTimelineEntryId);
    if (sources.length !== 1 || sources[0].caseId !== action.caseId
      || !prototypePathCanViewScope(path, sources[0].sharingScope, sources[0].author, sources[0].participantRefs)) return false;
  }
  if (!action.linkedQuestionId) return true;
  const questions = state.questions.filter(q => q.id === action.linkedQuestionId);
  if (questions.length !== 1 || questions[0].caseId !== action.caseId) return false;
  return (!action.sourceTimelineEntryId || action.sourceTimelineEntryId === questions[0].sourceTimelineEntryId)
    && questionReadableThroughPath(state, questions[0], path);
}

function backupSourceReadableThroughPath(state: PrototypeState, caseId: string, sourceId: string, path: PrototypeGrantPath) {
  if (path.membership.caseId !== caseId || !grantPathAllows(path.grant, ['RECORD_VIEW'], 'RECORD')) return false;
  const source = resolvePrototypeBackupSource(state, caseId, sourceId);
  if (!source) return false;
  if (source.careNeed && selectVisibleCareNeedFacts([source.careNeed], caseId, [path]).length !== 1) return false;
  if (source.legacyAction && !questionSourceReadableThroughPath(state, source.legacyAction, path)) return false;
  // Legacy-only unlinked facts retain the case-shared read requirement.
  return Boolean(source.careNeed || source.legacyAction?.linkedQuestionId || source.legacyAction?.sourceTimelineEntryId)
    || prototypePathCanViewScope(path, 'SHARED_CARE');
}

/** Shared candidate/submission policy; target proof never switches the real caller. */
export function prototypeBackupInvitationAllowed(state: PrototypeState, input: {
  caseId: string; sourceId: string; actor: CaseParticipantRef; assignee: CaseParticipantRef;
}, now = demoAuthorizationNow()) {
  const creators = actionCreatorPaths(state, input.caseId, input.actor, now);
  const target = actionRecipientPath(state, input.caseId, input.assignee, now);
  return creators.length === 1 && Boolean(target)
    && backupSourceReadableThroughPath(state, input.caseId, input.sourceId, creators[0])
    && backupSourceReadableThroughPath(state, input.caseId, input.sourceId, target!);
}

function actionSourceReadableThroughPath(state: PrototypeState, action: PrototypeAction, path: PrototypeGrantPath) {
  if (path.membership.caseId !== action.caseId || !grantPathAllows(path.grant, ['RECORD_VIEW'], 'RECORD')) return false;
  if (action.backupForCareNeedId || action.backupForActionId) {
    const sourceId = action.backupForCareNeedId ?? action.backupForActionId!;
    const source = resolvePrototypeBackupSource(state, action.caseId, sourceId);
    if (!source || (action.backupForCareNeedId && action.backupForCareNeedId !== (source.careNeed?.id ?? source.legacyAction?.id))
      || (action.backupForActionId && action.backupForActionId !== source.legacyId)
      || !backupSourceReadableThroughPath(state, action.caseId, sourceId, path)) return false;
  }
  if (!questionSourceReadableThroughPath(state, action, path)) return false;
  // Unlinked historical Actions have no evidence for a private source. Preserve data,
  // but require the existing case-shared read policy instead of bypassing scope checks.
  return Boolean(action.sourceTimelineEntryId || action.linkedQuestionId || action.backupForCareNeedId || action.backupForActionId)
    || prototypePathCanViewScope(path, 'SHARED_CARE');
}

export function prototypeActorCanViewAction(state: PrototypeState, action: PrototypeAction) {
  if (state.actions.filter(item => item.id === action.id).length !== 1) return false;
  const current = deriveCurrentPrototypeResponsibilityCycle(state, action.id);
  const hasQuestion = state.questions.some(q => q.id === action.linkedQuestionId && q.caseId === action.caseId);
  return currentActorGrantPaths(state, action.caseId).some(path => actionSourceReadableThroughPath(state, action, path)
    && (sameParticipant(action.creator, participantForPath(path))
      || Boolean(current && current.caseId === action.caseId && sameParticipant(current.assignee, participantForPath(path)))
      || hasQuestion));
}

/** Read a recorded history item, never restore a current operation or responsibility.
 * Both source visibility and historical participation use the same effective path.
 */
export function prototypeActorCanViewActionHistory(
  state: PrototypeState,
  kind: 'STATUS' | 'RESPONSIBILITY',
  historyId: string
) {
  const records = kind === 'STATUS' ? state.actionStatusHistory : state.responsibilityHistory;
  const matches = records.filter(item => item.id === historyId);
  if (matches.length !== 1) return false;
  const history = matches[0];
  const actions = state.actions.filter(item => item.id === history.actionId);
  if (actions.length !== 1 || actions[0].caseId !== history.caseId) return false;
  const action = actions[0];
  const participant = 'actor' in history ? history.actor : history.formerAssignee;
  const cycles = state.responsibilityCycles.filter(cycle => cycle.actionId === action.id);
  if (cycles.some(cycle => cycle.caseId !== action.caseId
    || state.responsibilityCycles.filter(item => item.id === cycle.id).length !== 1)) return false;
  const participantCycles = cycles.filter(cycle => sameParticipant(cycle.assignee, participant));
  if (participantCycles.length === 0) return false;
  if ('formerAssignee' in history && !participantCycles.some(cycle =>
    cycle.status === 'ENDED' && cycle.endedAt === history.endedAt)) return false;
  return currentActorGrantPaths(state, action.caseId).some(path =>
    actionSourceReadableThroughPath(state, action, path)
    && prototypePathCanViewScope(path, 'DIRECT_PARTICIPANTS', action.creator, [participant]));
}

function participantForPath(path: PrototypeGrantPath): CaseParticipantRef {
  return { identityId: path.identity.id, membershipId: path.membership.id };
}

export function resolveCurrentDemoActor(state: PrototypeState, caseId: string): CaseParticipantRef | null {
  const participants = currentActorGrantPaths(state, caseId)
    .map(participantForPath)
    .filter((participant, index, all) => all.findIndex((candidate) => sameParticipant(candidate, participant)) === index);
  if (participants.length > 1) throw new Error('MULTIPLE_EFFECTIVE_DEMO_ACTORS');
  return participants[0] ?? null;
}

const EFFECTIVE_PROTOTYPE_RESPONSIBILITY_STATUSES: PrototypeResponsibilityCycle['status'][] = ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'];

export function deriveCurrentPrototypeResponsibilityCycle(state: PrototypeState, actionId: string) {
  const effective = state.responsibilityCycles.filter((cycle) =>
    cycle.actionId === actionId
    && cycle.endedAt === null
    && EFFECTIVE_PROTOTYPE_RESPONSIBILITY_STATUSES.includes(cycle.status));
  if (effective.length > 1) throw new Error('MULTIPLE_EFFECTIVE_RESPONSIBILITY_CYCLES');
  return effective[0] ?? null;
}

function responsibilityStatusForAction(status: ActionStatus): PrototypeResponsibilityCycle['status'] | null {
  if (status === 'PENDING_ACCEPTANCE') return 'ASSIGNED';
  if (status === 'DECLINED') return 'ENDED';
  if (status === 'ACCEPTED' || status === 'IN_PROGRESS' || status === 'COMPLETED') return status;
  return null;
}

export interface DemoOperationAvailability {
  source: 'DEMO_NON_AUTHORITATIVE';
  allowed: boolean;
  unavailableReason?: 'NO_CURRENT_RESPONSIBILITY' | 'NOT_CURRENT_ASSIGNEE' | 'NO_DEMO_PATH' | 'AMBIGUOUS_DEMO_PATH' | 'INVALID_TRANSITION' | 'CAPABILITY_MISSING';
}

function careUpdateOperationPaths(state: PrototypeState, input: Pick<NewUpdateInput, 'caseId' | 'actor' | 'purpose' | 'sharingScope'>, now: Date) {
  return currentActorGrantPaths(state, input.caseId, now).filter(({ identity, membership, grant }) =>
    sameParticipant(input.actor, { identityId: identity.id, membershipId: membership.id })
    && grant.purpose === input.purpose
    && grant.targetScopes.includes('CASE')
    && grant.capabilities.includes('CARE_UPDATE_CREATE')
    && grant.sharingScopes.includes(input.sharingScope));
}

export function demoCareUpdateOperationAvailability(
  state: PrototypeState,
  input: Pick<NewUpdateInput, 'caseId' | 'actor' | 'purpose' | 'sharingScope'>,
  now = demoAuthorizationNow()
): DemoOperationAvailability {
  const paths = careUpdateOperationPaths(state, input, now);
  if (paths.length > 1) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'AMBIGUOUS_DEMO_PATH' };
  return paths.length === 1
    ? { source: 'DEMO_NON_AUTHORITATIVE', allowed: true }
    : { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
}

export function demoActionCreationAvailability(
  state: PrototypeState,
  caseId: string,
  actor: CaseParticipantRef,
  now = demoAuthorizationNow()
): DemoOperationAvailability {
  const paths = actionCreatorPaths(state, caseId, actor, now);
  if (paths.length > 1) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'AMBIGUOUS_DEMO_PATH' };
  return paths.length === 1
    ? { source: 'DEMO_NON_AUTHORITATIVE', allowed: true }
    : { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
}

const ACTION_OPERATION_CAPABILITY: Partial<Record<ActionStatus, string>> = {
  ACCEPTED: 'ACTION_ACCEPT',
  // Demo simplification: the same exact recipient may decide not to take work.
  // Production uses a separate ACTION_DECLINE capability.
  DECLINED: 'ACTION_ACCEPT',
  IN_PROGRESS: 'ACTION_START',
  COMPLETED: 'ACTION_COMPLETE'
};

export function currentPrototypeAssigneeProjection(state: PrototypeState, actionId: string) {
  const current = deriveCurrentPrototypeResponsibilityCycle(state, actionId);
  if (!current) return null;
  const member = state.members.find((item) => sameParticipant(item.participant, current.assignee));
  return {
    participant: current.assignee,
    displayName: member?.name ?? '虛構個案成員',
    displayRole: member?.role ?? null
  };
}

/** Display projection may retain the assignee after the Action itself is completed. */
export function prototypeActionAssigneeProjection(state: PrototypeState, actionId: string) {
  const current = deriveCurrentPrototypeResponsibilityCycle(state, actionId);
  const completed = state.responsibilityCycles.filter((cycle) =>
    cycle.actionId === actionId && cycle.status === 'COMPLETED');
  if (completed.length > 1) throw new Error('MULTIPLE_COMPLETED_RESPONSIBILITY_CYCLES');
  const cycle = current ?? completed[0] ?? null;
  if (!cycle) return null;
  const member = state.members.find((item) => sameParticipant(item.participant, cycle.assignee));
  return { participant: cycle.assignee, displayName: member?.name ?? '虛構個案成員', displayRole: member?.role ?? null };
}

/** Demo CTA projection only. Real authorization remains a server/database concern. */
export function demoActionOperationAvailability(
  state: PrototypeState,
  actionId: string,
  nextStatus: ActionStatus
): DemoOperationAvailability {
  const action = exactlyOneOrNull(state.actions.filter((item) => item.id === actionId), 'MULTIPLE_EXACT_ACTIONS');
  const current = action ? deriveCurrentPrototypeResponsibilityCycle(state, action.id) : null;
  if (!action || !current) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_CURRENT_RESPONSIBILITY' };
  if (current.caseId !== action.caseId || (['ACCEPTED', 'DECLINED'].includes(nextStatus) && current.status !== 'ASSIGNED')) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'INVALID_TRANSITION' };
  const actorPaths = currentActorGrantPaths(state, action.caseId);
  if (actorPaths.length === 0) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
  const matchingPaths = actorPaths.filter((path) => sameParticipant(current.assignee, participantForPath(path)));
  if (matchingPaths.length === 0) {
    return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NOT_CURRENT_ASSIGNEE' };
  }
  if (matchingPaths.length > 1) {
    return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'AMBIGUOUS_DEMO_PATH' };
  }
  const actorPath = matchingPaths[0];
  if (!canTransitionAction(action.status, nextStatus)) {
    return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'INVALID_TRANSITION' };
  }
  const requiredCapability = ACTION_OPERATION_CAPABILITY[nextStatus];
  if (!requiredCapability || !actorPath.grant.targetScopes.includes('RECORD') || !actorPath.grant.capabilities.includes(requiredCapability)) {
    return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'CAPABILITY_MISSING' };
  }
  if (!actionSourceReadableThroughPath(state, action, actorPath)) {
    return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'CAPABILITY_MISSING' };
  }
  return { source: 'DEMO_NON_AUTHORITATIVE', allowed: true };
}

export function transitionAction(
  state: PrototypeState,
  actionId: string,
  nextStatus: ActionStatus,
  completionNote?: string
): PrototypeState {
  const action = exactlyOneOrNull(state.actions.filter((item) => item.id === actionId), 'MULTIPLE_EXACT_ACTIONS');
  const availability = demoActionOperationAvailability(state, actionId, nextStatus);
  const current = action ? deriveCurrentPrototypeResponsibilityCycle(state, action.id) : null;
  const actorPaths = action && current
    ? currentActorGrantPaths(state, action.caseId).filter((path) => sameParticipant(current.assignee, participantForPath(path)))
    : [];
  const actorPath = actorPaths.length === 1 ? actorPaths[0] : null;
  const nextResponsibilityStatus = responsibilityStatusForAction(nextStatus);
  if (!action || !current || !actorPath || !nextResponsibilityStatus || !availability.allowed) return state;
  const changedAt = demoRecordedAt(nextDemoActivitySequence(state, action.caseId));
  const transitioned: PrototypeState = {
    ...state,
    actions: state.actions.map((item) => item.id === actionId
      ? { ...item, status: nextStatus, ...(nextStatus === 'COMPLETED' && completionNote?.trim() ? { completionNote: completionNote.trim().slice(0, 300) } : {}) }
      : item),
    responsibilityCycles: state.responsibilityCycles.map((cycle) => cycle.id === current.id
      ? { ...cycle, status: nextResponsibilityStatus, ...(nextStatus === 'DECLINED' ? { endedAt: changedAt } : {}) }
      : cycle),
    actionStatusHistory: [...state.actionStatusHistory, {
      id: `action-status-history-${action.id}-${state.actionStatusHistory.length + 1}`,
      caseId: action.caseId,
      actionId: action.id,
      fromStatus: action.status,
      toStatus: nextStatus,
      actor: { identityId: actorPath.identity.id, membershipId: actorPath.membership.id },
      actorDisplayRole: state.demoActorSelections[action.caseId]?.displayRole ?? actorPath.grant.actingRole,
      changedAt,
      activitySequence: nextDemoActivitySequence(state, action.caseId)
    }],
    successMessage: nextStatus === 'DECLINED' ? '已回覆這次沒辦法，這件事不會算在你身上' : nextStatus === 'COMPLETED' ? '處理事項已完成；這不一定代表實際照顧已完成，問題也需另外確認。' : '處理事項狀態已更新'
  };
  return transitioned;
}

export function resolveQuestion(state: PrototypeState, questionId: string): PrototypeState {
  const questions = state.questions.filter((item) => item.id === questionId);
  const question = questions.length === 1 ? questions[0] : null;
  if (!question) return state;
  if (!demoQuestionOperationAvailability(state, questionId).allowed) return state;
  return {
    ...state,
    questions: state.questions.map((question) => question.id === questionId ? { ...question, status: 'RESOLVED' } : question),
    successMessage: '已將問題標示為已解決'
  };
}

export function demoQuestionOperationAvailability(state: PrototypeState, questionId: string): DemoOperationAvailability {
  const questions = state.questions.filter((item) => item.id === questionId);
  const question = questions.length === 1 ? questions[0] : null;
  if (!question || question.status === 'RESOLVED') return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
  const source = exactQuestionSource(state, question);
  if (!source) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
  const paths = currentActorGrantPaths(state, question.caseId).filter(path => questionReadableThroughPath(state, question, path));
  if (paths.length === 0) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'NO_DEMO_PATH' };
  const completePaths = paths.filter(({ grant }) => grant.targetScopes.includes('RECORD') && grant.capabilities.includes('QUESTION_RESOLVE'));
  if (completePaths.length === 0) {
    return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'CAPABILITY_MISSING' };
  }
  if (completePaths.length > 1) return { source: 'DEMO_NON_AUTHORITATIVE', allowed: false, unavailableReason: 'AMBIGUOUS_DEMO_PATH' };
  return { source: 'DEMO_NON_AUTHORITATIVE', allowed: true };
}

export function nextDemoActivitySequence(state: PrototypeState, caseId: string) {
  const sequences = [
    ...state.timeline.filter((item) => item.caseId === caseId).map((item) => item.activitySequence),
    ...state.professionalRecordVersions.filter((item) => item.caseId === caseId).map((item) => item.activitySequence),
    ...state.actionStatusHistory.filter((item) => item.caseId === caseId).map((item) => item.activitySequence),
    ...state.responsibilityHistory.filter((item) => item.caseId === caseId).map((item) => item.activitySequence)
    , ...state.careContinuityEvents.filter((item) => item.caseId === caseId).map((item) => item.activitySequence)
  ];
  return Math.max(0, ...sequences) + 1;
}

function demoRecordedAt(sequence: number) {
  return canonicalDemoActivityTimestamp(sequence);
}

export function demoActivityBoundary(caseId: string, sequence: number): ActivityBoundary {
  return { source: 'DEMO_NON_AUTHORITATIVE', caseId, value: `demo-boundary:${caseId}:${sequence}` };
}

function demoBoundarySequence(boundary: ActivityBoundary, caseId: string) {
  if (boundary.source !== 'DEMO_NON_AUTHORITATIVE' || boundary.caseId !== caseId) return null;
  const prefix = `demo-boundary:${caseId}:`;
  if (!boundary.value.startsWith(prefix)) return null;
  const sequence = Number(boundary.value.slice(prefix.length));
  return Number.isSafeInteger(sequence) && sequence >= 0 ? sequence : null;
}

export function advanceDemoReadCursor(state: PrototypeState, caseId: string, requestedBoundary: ActivityBoundary): PrototypeState {
  const owner = resolveCurrentDemoActor(state, caseId);
  const requestedSequence = demoBoundarySequence(requestedBoundary, caseId);
  if (!owner || requestedSequence === null || requestedSequence >= nextDemoActivitySequence(state, caseId)) return state;
  const existingMatches = state.readCursors.filter((cursor) => cursor.caseId === caseId && sameParticipant(cursor.owner, owner));
  if (existingMatches.length > 1) throw new Error('MULTIPLE_EXACT_READ_CURSORS');
  const existing = existingMatches[0] ?? null;
  const existingSequence = existing ? demoBoundarySequence(existing.boundary, caseId) : null;
  const resultingBoundary = existingSequence !== null && existingSequence > requestedSequence ? existing!.boundary : requestedBoundary;
  return {
    ...state,
    readCursors: [
      ...state.readCursors.filter((cursor) => cursor.caseId !== caseId || !sameParticipant(cursor.owner, owner)),
      { owner, caseId, boundary: resultingBoundary }
    ]
  };
}

function participantsForScope(scope: SharingScope, author: CaseParticipantRef, assignee?: CaseParticipantRef) {
  if (scope !== 'DIRECT_PARTICIPANTS') return undefined;
  const candidates = [author, ...(assignee ? [assignee] : [])];
  return candidates.filter((candidate, index) => candidates.findIndex((item) => sameParticipant(item, candidate)) === index);
}

function displayRolesForScope(scope: SharingScope, authorRole: DemoRole, assigneeRole?: DemoRole): DemoRole[] | undefined {
  if (scope !== 'DIRECT_PARTICIPANTS') return undefined;
  return Array.from(new Set([authorRole, ...(assigneeRole ? [assigneeRole] : [])]));
}

/** Allocate one ordinary Prototype Action and its ASSIGNED cycle. Callers retain their existing authorization checks. */
export function assignPrototypeAction(state: PrototypeState, action: PrototypeAction, assignee: CaseParticipantRef, now?: Date): PrototypeState {
  const at = now ?? demoAuthorizationNow();
  const target = actionRecipientPath(state, action.caseId, assignee, at);
  const creators = actionCreatorPaths(state, action.caseId, action.creator, at);
  if (creators.length !== 1 || !actionSourceReadableThroughPath(state, action, creators[0])
    || !target || !actionSourceReadableThroughPath(state, action, target)
    || action.status !== 'PENDING_ACCEPTANCE' || state.actions.some((item) => item.id === action.id)) return state;
  return {
    ...state,
    actions: [...state.actions, action],
    responsibilityCycles: [...state.responsibilityCycles, {
      id: `responsibility-cycle-${action.id}`, actionId: action.id, caseId: action.caseId,
      assignee, assignedBy: action.creator, status: 'ASSIGNED', endedAt: null
    }]
  };
}

export function addCareUpdate(state: PrototypeState, input: NewUpdateInput, now?: Date): PrototypeState {
  const activitySequence = nextDemoActivitySequence(state, input.caseId);
  const serverLikeNow = now ?? demoAuthorizationNow();
  const allowedPaths = careUpdateOperationPaths(state, input, serverLikeNow);
  if (allowedPaths.length > 1) throw new Error('MULTIPLE_EFFECTIVE_UPDATE_PATHS');
  const allowedPath = allowedPaths[0] ?? null;
  const actionAvailability = input.needsAction
    ? demoActionCreationAvailability(state, input.caseId, input.actor, serverLikeNow)
    : { source: 'DEMO_NON_AUTHORITATIVE' as const, allowed: true };
  const validCareTime = !input.needsAction || Boolean(input.careTime
    && !(input.careTime.exactTime && input.careTime.timeWindow)
    && (!input.careTime.timeWindow || (input.careTime.timeWindow.start && input.careTime.timeWindow.end)));
  const validAssignee = !input.needsAction || (Boolean(input.responsibilityKind) && Boolean(input.activityCategory)
    && Boolean(input.responseRequestedBy) && validCareTime && Boolean(input.assignee));
  if (!allowedPath || !actionAvailability.allowed || !validAssignee || !prototypeUpdateInvitationAllowed(state, input, serverLikeNow)) return state;
  const id = `demo-update-${state.timeline.length + 1}`;
  const occurredAt = `${input.occurredDate}T${input.occurredTime}:00+08:00`;
  const entry: TimelineEntry = {
    id,
    caseId: input.caseId,
    kind: input.kind,
    summary: input.content.trim(),
    occurredAt,
    recordedAt: serverLikeNow.toISOString(),
    author: { identityId: allowedPath.identity.id, membershipId: allowedPath.membership.id },
    authorDisplayRole: input.actorDisplayRole,
    source: input.source.trim(),
    sharingScope: input.sharingScope,
    participantRefs: participantsForScope(input.sharingScope, input.actor, input.needsAction ? input.assignee : undefined),
    participantDisplayRoles: displayRolesForScope(input.sharingScope, input.actorDisplayRole, input.needsAction ? input.assigneeDisplayRole : undefined),
    activitySequence,
    version: 1,
    hasUpdatedVersion: false,
    isCurrentVersion: true
  };
  const questionId = input.kind === 'QUESTION' ? `demo-question-${state.questions.length + 1}` : null;
  const nextQuestions = questionId
    ? [...state.questions, {
        id: questionId,
        caseId: input.caseId,
        sourceTimelineEntryId: id,
        text: input.content.trim(),
        status: 'OPEN' as const,
        author: input.actor,
        askedBy: input.actorDisplayRole === 'FAMILY' ? '家屬' : input.actorDisplayRole === 'NURSE' ? '陳護理師' : '日照人員'
      }]
    : state.questions;
  const actionId = `demo-action-${state.actions.length + 1}`;
  const withUpdate = { ...state, timeline: [entry, ...state.timeline], questions: nextQuestions };
  const assigned = input.needsAction && input.assignee && input.dueAt
    ? assignPrototypeAction(withUpdate, {
        id: actionId,
        caseId: input.caseId,
        title: `跟進：${input.content.trim().slice(0, 24)}`,
        detail: '由新增照顧變化時建立的虛構處理事項',
        creator: input.actor,
        responsibilityKind: input.responsibilityKind!,
        activityCategory: input.activityCategory,
        careTime: input.careTime,
        temporalPattern: input.temporalPattern,
        requestedAt: serverLikeNow.toISOString(),
        responseRequestedBy: input.responseRequestedBy,
        dueAt: input.dueAt,
        status: 'PENDING_ACCEPTANCE' as const,
        linkedQuestionId: questionId ?? '',
        sourceTimelineEntryId: id
      }, input.assignee, serverLikeNow)
    : withUpdate;
  if (input.needsAction && assigned === withUpdate) return state;
  return {
    ...assigned,
    successMessage: '已加入虛構照顧變化'
  };
}


/** Context receipt for a Prototype form; does not grant Backend authority. */
export interface CareUpdateFormContext {
  accountId: string;
  caseId: string;
  actor: CaseParticipantRef;
  purpose: string;
}
export type CareUpdateSubmitResult =
  | { ok: true; updateId: string; actionId?: string; questionId?: string }
  | { ok: false; code: 'CONTEXT_CHANGED' | 'INVALID_INPUT' | 'NOT_ALLOWED'; message: string };

export function submitPrototypeCareUpdate(state: PrototypeState, input: NewUpdateInput, context: CareUpdateFormContext): {
  state: PrototypeState; result: CareUpdateSubmitResult;
} {
  const rejected = (code: 'CONTEXT_CHANGED' | 'INVALID_INPUT' | 'NOT_ALLOWED', message: string) => ({ state, result: { ok: false as const, code, message } });
  const selected = state.demoActorSelections[context.caseId]?.participant;
  if (context.accountId !== state.currentAccountId || context.caseId !== input.caseId
    || !selected || !sameParticipant(context.actor, selected) || !sameParticipant(input.actor, context.actor)
    || context.purpose !== input.purpose) {
    return rejected('CONTEXT_CHANGED', '個案或使用身分已改變，這次沒有送出，請先重新確認');
  }
  const validDateTime = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
    const date = new Date(`${value}:00Z`);
    return Number.isFinite(date.getTime()) && date.getUTCFullYear() > 0 && date.toISOString().slice(0, 16) === value;
  };
  if (!input.content.trim() || !input.source.trim()
    || !['OBSERVATION', 'ARRANGEMENT', 'QUESTION'].includes(input.kind)
    || !validDateTime(`${input.occurredDate}T${input.occurredTime}`)
    || (input.needsAction && (!input.assignee || !input.responsibilityKind || !input.activityCategory
      || !input.careTime || !input.temporalPattern || !input.responseRequestedBy || !input.dueAt
      || !validDateTime(input.responseRequestedBy) || !validDateTime(input.dueAt)
      || (input.temporalPattern.recurrence === 'ONE_TIME'
        && (!input.temporalPattern.date || !validDateTime(`${input.temporalPattern.date}T00:00`)))))) {
    return rejected('INVALID_INPUT', '請確認內容、來源與日期時間，協助邀請也需要完整的安排資訊');
  }
  // Reuse the existing operation-specific grant and responsibility guards.
  try {
    const next = addCareUpdate(state, input);
    if (next === state) return rejected('NOT_ALLOWED', '目前的身分、分享範圍或協助對象不允許這次操作，資料尚未送出');
    const message = input.needsAction
      ? '已記錄並送出協助邀請，仍需等待對方接受'
      : input.kind === 'QUESTION' ? '已記錄問題，尚未通知或指定回覆者' : '已記錄照顧情況';
    const updateId = next.timeline[0].id;
    const actionId = input.needsAction ? next.actions.find(action => action.sourceTimelineEntryId === updateId)?.id : undefined;
    const questionId = next.questions.find(question => question.sourceTimelineEntryId === updateId)?.id;
    return { state: { ...next, successMessage: message, successActionId: actionId }, result: { ok: true, updateId, ...(actionId ? { actionId } : {}), ...(questionId ? { questionId } : {}) } };
  } catch {
    return rejected('NOT_ALLOWED', '目前無法確認唯一的授權路徑，資料尚未送出');
  }
}
