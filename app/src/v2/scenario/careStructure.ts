import type { PrototypeState } from '../types/prototype';
import { visibleCareNeeds } from './careNeedModel';
import { currentActorGrantPaths, sameParticipant } from '../state/prototypeState';

export function deriveCareStructure(state: PrototypeState, caseId: string) {
  const paths = currentActorGrantPaths(state, caseId);
  const canManage = paths.some(({ grant }) => grant.targetScopes.includes('CASE') && grant.capabilities.includes('ACCESS_INVITE'));
  const participantsForActor = paths.map(({ identity, membership }) => ({ identityId: identity.id, membershipId: membership.id }));
  const members = state.members.filter((member) => member.caseId === caseId && member.status === 'ACTIVE'
    && (canManage || participantsForActor.some((participant) => sameParticipant(participant, member.participant))));
  const primaryCaregivers = members.filter((member) => member.careStructureRole === 'PRIMARY_CAREGIVER');
  if (primaryCaregivers.length > 1) throw new Error('MULTIPLE_PRIMARY_CAREGIVERS');
  const needs = visibleCareNeeds(state, caseId);
  const participants = members.map((member) => ({
    member,
    careNeeds: needs.filter((need) => need.currentResponsibleMemberId === member.id),
    formalServiceInvolvement: member.formalServiceLabel ?? null
  }));
  return {
    caseId,
    primaryCaregiver: primaryCaregivers[0] ?? null,
    participants,
    totalCareNeeds: needs.length,
    unassignedCareNeeds: needs.filter((need) => !need.currentResponsibleMemberId)
  };
}
