import { expect, it } from 'vitest';
import { visibleActionGroups } from '../src/v2/state/actionGroups';
import { createInitialPrototypeState, selectDemoActor, transitionAction } from '../src/v2/state/prototypeState';
import { visibleActionsForCurrentActor } from '../src/v2/state/caseCollaborationSelectors';
it('partitions exactly the visible work for each full participant without omissions or duplicates', () => {
  for (const [suffix, role, expected] of [['family','FAMILY',[0,2,5,4,1]],['nurse','NURSE',[3,1,0,0,0]],['day-care','DAY_CARE',[0,0,0,0,0]]] as const) {
    const state = selectDemoActor(createInitialPrototypeState(), 'demo-case', { identityId: `demo-identity-${suffix}`, membershipId: `demo-membership-${suffix}` }, role);
    const groups = visibleActionGroups(state, 'demo-case');
    expect(groups.map(g => g.actions.length)).toEqual(expected);
    const ids = groups.flatMap(g => g.actions.map(a => a.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(visibleActionsForCurrentActor(state, 'demo-case').map(a => a.id).sort());
  }
});
it('moves acceptance to current work and completion to ended without resolving the question', () => {
  let state = selectDemoActor(createInitialPrototypeState(), 'demo-case', { identityId:'demo-identity-nurse', membershipId:'demo-membership-nurse' }, 'NURSE');
  const id = 'action-skin-check';
  state = transitionAction(state, id, 'ACCEPTED');
  expect(visibleActionGroups(state,'demo-case').find(g=>g.id==='active')?.actions.some(a=>a.id===id)).toBe(true);
  state = transitionAction(transitionAction(state,id,'IN_PROGRESS'),id,'COMPLETED');
  expect(visibleActionGroups(state,'demo-case').find(g=>g.id==='ended')?.actions.some(a=>a.id===id)).toBe(true);
  expect(state.questions.find(q=>q.id==='skin-question')?.status).toBe('ANSWERED');
});
