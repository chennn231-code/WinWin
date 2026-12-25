import type { PrototypeAction, PrototypeState } from '../types/prototype';
import type { PrototypeCareNeed } from '../core/facts';
import { visibleCareNeeds } from '../core/prototypeFactSelectors';
import { selectVisibleCareNeedFacts } from '../core/careFactSelectors';
import { currentActorGrantPaths, prototypePathCanViewScope } from '../state/prototypeState';
import { currentActorCanViewAction, visibleCareCircleForCurrentActor } from '../state/caseCollaborationSelectors';
import { demoAuthorizationNow } from '../data/demoClock';

export function hasScenarioReadEvidence(state: PrototypeState, caseId: string) {
  return currentActorGrantPaths(state, caseId).some(({ grant }) =>
    grant.targetScopes.includes('RECORD') && grant.capabilities.includes('RECORD_VIEW') && grant.sharingScopes.length > 0);
}

/** Existing Action/source policy plus CareNeed policy, proved through one path. */
function readableScenarioActions(state: PrototypeState, caseId: string) {
  const paths = currentActorGrantPaths(state, caseId);
  return state.actions.filter(action => {
    if (action.caseId !== caseId || state.actions.filter(other => other.id === action.id).length !== 1) return false;
    const linkedNeeds = state.careNeeds.filter(need => need.id === action.id || need.legacySourceActionId === action.id
      || need.id === action.backupForCareNeedId || need.id === action.backupForActionId);
    if (linkedNeeds.some(need => need.caseId !== caseId || state.careNeeds.filter(other => other.id === need.id).length !== 1)) return false;
    if (action.backupForCareNeedId && !linkedNeeds.some(need => need.id === action.backupForCareNeedId)) return false;
    return paths.some(path => {
      const onePathState = { ...state, roleGrants: [path.grant] };
      // A standalone legacy need can be read through its explicit, readable
      // backup relation. It still requires case-shared read evidence on this path.
      const throughBackup = !action.linkedQuestionId && !linkedNeeds.length && !action.backupForActionId && !action.backupForCareNeedId
        && prototypePathCanViewScope(path, 'SHARED_CARE')
        && state.actions.some(backup => backup.caseId === caseId && backup.backupForActionId === action.id
          && state.actions.filter(other => other.id === backup.id).length === 1 && currentActorCanViewAction(onePathState, backup));
      if ((!currentActorCanViewAction(onePathState, action) && !throughBackup)
        || linkedNeeds.some(need => selectVisibleCareNeedFacts([need], caseId, [path]).length !== 1)) return false;
      // Unlinked historical Actions have the existing case-shared Action policy.
      return Boolean(action.linkedQuestionId || linkedNeeds.length)
        || prototypePathCanViewScope(path, 'SHARED_CARE');
    });
  });
}

/** Internal read view for the unchanged Engine, never a Backend DTO or mutation. */
export function authorizedScenarioInput(state: PrototypeState, caseId: string): PrototypeState {
  const actions = readableScenarioActions(state, caseId);
  const actionIds = new Set(actions.map(action => action.id));
  const visibleNames = new Set(visibleCareCircleForCurrentActor(state, caseId).map(member => member.id));
  return {
    ...state,
    careNeeds: visibleCareNeeds(state, caseId),
    actions,
    responsibilityCycles: state.responsibilityCycles.filter(cycle => cycle.caseId === caseId && actionIds.has(cycle.actionId)),
    // Keep factual references for coverage, redact names outside the circle projection.
    members: state.members.filter(member => member.caseId === caseId).map(member =>
      visibleNames.has(member.id) ? member : { ...member, name: '' })
  };
}

/** Authorization/source visibility fingerprint only; it creates no authority. */
export function scenarioReadContextKey(state: PrototypeState, caseId: string) {
  const paths = currentActorGrantPaths(state, caseId);
  const sources = readableScenarioActions(state, caseId).filter(action => !action.backupForActionId && !action.backupForCareNeedId);
  return JSON.stringify([
    state.currentAccountId, caseId, demoAuthorizationNow().toISOString(),
    paths.map(path => [path.identity, path.membership, path.grant]),
    visibleCareNeeds(state, caseId).map(need => [need.id, need.sharingScope, need.participantRefs, need.legacySourceActionId]),
    sources.map(action => [action.id, action.creator, action.linkedQuestionId,
      state.questions.filter(question => question.id === action.linkedQuestionId && question.caseId === caseId).map(question =>
        state.timeline.filter(entry => entry.id === question.sourceTimelineEntryId && entry.caseId === caseId)
          .map(entry => [entry.id, entry.sharingScope, entry.author, entry.participantRefs]))]),
    visibleCareCircleForCurrentActor(state, caseId).map(member => [member.id, member.name])
  ]);
}

/** Invalidate selections on recipient evidence changes without inventing eligibility rules. */
export function scenarioRecipientContextKey(state: PrototypeState, caseId: string) {
  const memberships = state.memberships.filter(membership => membership.caseId === caseId);
  return JSON.stringify([
    memberships,
    state.identities.filter(identity => memberships.some(membership => membership.identityId === identity.id)),
    state.roleGrants.filter(grant => memberships.some(membership => membership.id === grant.membershipId))
  ]);
}

/** Phase 1/2 compatibility only. New scenario logic starts from CareNeed. */
export function careNeedAsLegacyAction(need: PrototypeCareNeed): PrototypeAction {
  return {
    id: need.id,
    caseId: need.caseId,
    title: need.title,
    detail: `照顧需求來源：${need.sourceLabel}`,
    creator: need.participantRefs?.[0] ?? { identityId: '', membershipId: '' },
    responsibilityKind: need.currentResponsibilityKind,
    activityCategory: need.activityCategory,
    careTime: need.careTime,
    temporalPattern: need.temporalPattern,
    coverageInformationComplete: need.coverageInformationComplete,
    dueAt: need.temporalPattern.date
      ? `${need.temporalPattern.date}T${need.careTime.exactTime ?? '23:59'}:00+08:00`
      : '2026-12-31T23:59:00+08:00',
    status: 'ACCEPTED',
    linkedQuestionId: ''
  };
}

export function careNeedSourceActions(state: PrototypeState, caseId: string) {
  const needs = visibleCareNeeds(state, caseId);
  const readable = readableScenarioActions(state, caseId);
  const legacySources = readable.filter(action => !action.backupForActionId && !action.backupForCareNeedId);
  const legacyFixtureIsIntact = needs.every((need) => !need.legacySourceActionId
    || state.actions.some((action) => action.id === need.legacySourceActionId && action.caseId === caseId));
  const unmappedLegacy = legacySources.filter(action => !state.careNeeds.some(need =>
    need.id === action.id || need.legacySourceActionId === action.id));
  // Preserve the historical Action-only mode without resurrecting hidden Core facts.
  if (!legacyFixtureIsIntact && unmappedLegacy.length) return unmappedLegacy;
  return needs.map((need) => {
    const legacy = need.legacySourceActionId && legacySources.find((action) => action.id === need.legacySourceActionId);
    return legacy ? { ...careNeedAsLegacyAction(need), status: legacy.status } : careNeedAsLegacyAction(need);
  });
}

