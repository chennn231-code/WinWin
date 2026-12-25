import type { CareCircleMember, CareFactGrantPath, CareStructureFacts, PrototypeCareNeed } from './facts';

export function selectVisibleCareNeedFacts(careNeeds: readonly PrototypeCareNeed[], caseId: string, paths: readonly CareFactGrantPath[]) {
  return careNeeds.filter((need) => {
    if (need.caseId !== caseId) return false;
    // No recorded author exists in this fact contract. Participants and legacy
    // Action creators are not author evidence; retain the fact but hide it.
    if (need.sharingScope === 'AUTHOR_ONLY') return false;
    return paths.some(({ identity, membership, grant }) => {
      // Effective Identity/Membership/time evidence is supplied by the adapter.
      // The narrower Core path type does not guarantee scope evidence exists.
      const scopes = 'sharingScopes' in grant ? grant.sharingScopes : undefined;
      if (!grant.targetScopes.includes('RECORD') || !grant.capabilities.includes('RECORD_VIEW')
        || !Array.isArray(scopes) || !scopes.includes(need.sharingScope)) return false;
      if (need.sharingScope === 'FAMILY_ONLY') return membership.relationship === 'FAMILY_MEMBER';
      if (need.sharingScope === 'DIRECT_PARTICIPANTS') return (need.participantRefs ?? []).some(participant =>
        participant.identityId === identity.id && participant.membershipId === membership.id);
      return need.sharingScope === 'SHARED_CARE';
    });
  });
}

export function selectCareStructureFacts(facts: { members: readonly CareCircleMember[]; careNeeds: readonly PrototypeCareNeed[] }, caseId: string, paths: readonly CareFactGrantPath[]): CareStructureFacts {
  const canManage = paths.some(({ grant }) => grant.targetScopes.includes('CASE') && grant.capabilities.includes('ACCESS_INVITE'));
  const participantsForActor = paths.map(({ identity, membership }) => ({ identityId: identity.id, membershipId: membership.id }));
  const members = facts.members.filter((member) => member.caseId === caseId && member.status === 'ACTIVE'
    && (canManage || participantsForActor.some((participant) => participant.identityId === member.participant.identityId && participant.membershipId === member.participant.membershipId)));
  const primaryCaregivers = members.filter((member) => member.careStructureRole === 'PRIMARY_CAREGIVER');
  if (primaryCaregivers.length > 1) throw new Error('MULTIPLE_PRIMARY_CAREGIVERS');
  const needs = selectVisibleCareNeedFacts(facts.careNeeds, caseId, paths);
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

export function addPrototypeCareNeed<T extends { careNeeds: PrototypeCareNeed[] }>(state: T, need: PrototypeCareNeed): T {
  if (state.careNeeds.some((item) => item.id === need.id) || !need.title.trim()) return state;
  return { ...state, careNeeds: [...state.careNeeds, { ...need, title: need.title.trim() }] };
}
