import type { PrototypeAction, PrototypeCareNeed, PrototypeState } from '../types/prototype';
import { currentActorGrantPaths } from '../state/prototypeState';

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

export function visibleCareNeeds(state: PrototypeState, caseId: string) {
  const paths = currentActorGrantPaths(state, caseId);
  const visibleParticipants = new Set(paths.map(({ identity, membership }) => `${identity.id}:${membership.id}`));
  return state.careNeeds.filter((need) => {
    if (need.caseId !== caseId) return false;
    if (need.sharingScope === 'FAMILY_ONLY') return paths.some(({ membership }) => membership.relationship === 'FAMILY_MEMBER');
    if (need.sharingScope === 'AUTHOR_ONLY' || need.sharingScope === 'DIRECT_PARTICIPANTS') {
      return (need.participantRefs ?? []).some((participant) =>
        visibleParticipants.has(`${participant.identityId}:${participant.membershipId}`));
    }
    return paths.some(({ grant }) => grant.targetScopes.includes('RECORD') && grant.capabilities.includes('RECORD_VIEW'));
  });
}

export function careNeedSourceActions(state: PrototypeState, caseId: string) {
  const needs = visibleCareNeeds(state, caseId);
  const legacyFixtureIsIntact = needs.every((need) => !need.legacySourceActionId
    || state.actions.some((action) => action.id === need.legacySourceActionId));
  if (!legacyFixtureIsIntact) {
    return state.actions.filter((action) => action.caseId === caseId && !action.backupForActionId && !action.backupForCareNeedId);
  }
  return needs.map((need) => {
    const legacy = need.legacySourceActionId && state.actions.find((action) => action.id === need.legacySourceActionId);
    return legacy ? { ...careNeedAsLegacyAction(need), status: legacy.status } : careNeedAsLegacyAction(need);
  });
}

export function addPrototypeCareNeed(state: PrototypeState, need: PrototypeCareNeed): PrototypeState {
  if (state.careNeeds.some((item) => item.id === need.id) || !need.title.trim()) return state;
  return { ...state, careNeeds: [...state.careNeeds, { ...need, title: need.title.trim() }] };
}
