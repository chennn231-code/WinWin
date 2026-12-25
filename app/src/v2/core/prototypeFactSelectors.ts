import type { PrototypeState } from '../types/prototype';
import { currentActorGrantPaths } from '../state/prototypeState';
import { selectCareStructureFacts, selectVisibleCareNeedFacts } from './careFactSelectors';
export { addPrototypeCareNeed } from './careFactSelectors';

/** Existing non-authoritative Prototype access paths; no new authorization model. */
export function visibleCareNeeds(state: PrototypeState, caseId: string) {
  const unambiguous = state.careNeeds.filter(need => state.careNeeds.filter(other => other.id === need.id).length === 1);
  return selectVisibleCareNeedFacts(unambiguous, caseId, currentActorGrantPaths(state, caseId));
}

export function deriveCareStructure(state: PrototypeState, caseId: string) {
  return selectCareStructureFacts({ ...state, careNeeds: visibleCareNeeds(state, caseId) }, caseId, currentActorGrantPaths(state, caseId));
}
