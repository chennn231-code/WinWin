/** Compatibility exports only; Core facts and analysis projections have separate owners. */
export { visibleCareNeeds, addPrototypeCareNeed } from '../core/prototypeFactSelectors';
export { careNeedAsLegacyAction, careNeedSourceActions } from './factAdapter';
