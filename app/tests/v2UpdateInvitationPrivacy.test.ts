import { isValidElement, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypeNewUpdatePage } from '../src/v2/pages/PrototypeNewUpdatePage';
import { addCareUpdate, createInitialPrototypeState, selectDemoActor, submitPrototypeCareUpdate, transitionAction, type CareUpdateFormContext } from '../src/v2/state/prototypeState';
import { currentActorCanViewQuestion, currentActorCanViewTimelineEntry } from '../src/v2/state/caseCollaborationSelectors';
import type { NewUpdateInput, PrototypeState, SharingScope } from '../src/v2/types/prototype';

// Exercise the real page handlers and real submission guards without a DOM dependency.
// Browser verification separately covers native controls and rendered visibility.
const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0, context: undefined as unknown, query: '', navigate: vi.fn() }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(),
  useState: <T,>(initial: T | (() => T)) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
    return [hooks.values[index] as T, (next: T | ((previous: T) => T)) => {
      hooks.values[index] = typeof next === 'function' ? (next as (previous: T) => T)(hooks.values[index] as T) : next;
    }];
  }
}));
vi.mock('react-router-dom', async original => ({ ...await original<typeof import('react-router-dom')>(),
  useParams: () => ({ caseId: 'demo-case' }), useSearchParams: () => [new URLSearchParams(hooks.query)], useNavigate: () => hooks.navigate
}));
vi.mock('../src/v2/state/PrototypeProvider', () => ({ usePrototype: () => hooks.context }));

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const recipient = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const context: CareUpdateFormContext = { accountId: 'demo-account', caseId: 'demo-case', actor: family, purpose: '家庭共同照顧' };
const input: NewUpdateInput = {
  caseId: 'demo-case', kind: 'OBSERVATION', occurredDate: '2026-09-18', occurredTime: '09:00',
  content: '合成測試：只記錄資訊', source: '合成測試來源', actor: family, actorDisplayRole: 'FAMILY',
  purpose: context.purpose, sharingScope: 'DIRECT_PARTICIPANTS', needsAction: false,
  assignee: recipient, assigneeDisplayRole: 'DAY_CARE',
  responsibilityKind: 'COORDINATION', activityCategory: 'COORDINATION', careTime: { daypart: 'MORNING' },
  temporalPattern: { recurrence: 'ONE_TIME', date: '2026-09-20' }, responseRequestedBy: '2026-09-19T17:00', dueAt: '2026-09-20T17:00'
};

type Props = {
  children?: ReactNode; value?: string; checked?: boolean; name?: string;
  'aria-invalid'?: boolean; 'aria-describedby'?: string;
  onChange?: (event: { target: { value?: string; checked?: boolean } }) => void;
  onSubmit?: (event: FormEvent) => void;
};
function elements(node: ReactNode): ReactElement<Props>[] {
  return Array.isArray(node) ? node.flatMap(elements) : isValidElement<Props>(node) ? [node, ...elements(node.props.children)] : [];
}
function text(node: ReactNode): string {
  return Array.isArray(node) ? node.map(text).join('') : isValidElement<Props>(node) ? text(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
function mount(query = '') {
  let state = createInitialPrototypeState(); let tree: ReactNode;
  const addUpdate = vi.fn((draft: NewUpdateInput, captured: CareUpdateFormContext) => {
    const result = submitPrototypeCareUpdate(state, draft, captured); state = result.state; return result.result;
  });
  hooks.context = { get state() { return state; }, addUpdate }; hooks.query = query;
  const render = () => { hooks.cursor = 0; tree = PrototypeNewUpdatePage(); };
  const field = (label: string) => {
    const parent = elements(tree).find(e => e.type === 'label' && text(e).startsWith(label));
    if (!parent) throw new Error('Missing field: ' + label);
    return elements(parent).find(e => ['input', 'select', 'textarea'].includes(String(e.type)))!;
  };
  render();
  return {
    get state() { return state; }, get draft() { return hooks.values[0] as NewUpdateInput; }, addUpdate, field,
    change: (label: string, value: string) => { field(label).props.onChange!({ target: { value } }); render(); },
    toggle: (checked: boolean) => { field('這筆紀錄需要邀請成員協助處理').props.onChange!({ target: { checked } }); render(); },
    submit: () => { elements(tree).find(e => e.type === 'form')!.props.onSubmit!({ preventDefault: vi.fn() } as unknown as FormEvent); render(); }
  };
}
function chooseRecipient(page: ReturnType<typeof mount>) {
  page.toggle(true);
  page.change('邀請哪位展示成員幫忙', recipient.identityId + '|' + recipient.membershipId);
}
beforeEach(() => { hooks.values = []; hooks.cursor = 0; hooks.query = ''; hooks.navigate.mockReset(); });

describe('cancelled invitation UI privacy', () => {
  it('marks missing invitation fields and preserves input until correction', () => {
    const page = mount(); page.change('內容', '合成邀請紀錄'); page.change('來源', '合成來源');
    chooseRecipient(page); page.change('責任類型', 'CARE_EXECUTION'); page.change('發生方式', 'ONE_TIME');
    const before = structuredClone(page.state); page.submit();
    expect(page.field('照顧活動分類').props['aria-invalid']).toBe(true);
    expect(page.field('照顧活動分類').props['aria-describedby']).toBe('update-error-activityCategory');
    expect(page.field('邀請哪位展示成員幫忙').props.value).toBe(recipient.identityId + '|' + recipient.membershipId);
    expect(page.draft.content).toBe('合成邀請紀錄');
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(page.state).toEqual(before);
    page.change('照顧活動分類', 'COORDINATION');
    page.draft.temporalPattern = { recurrence: 'ONE_TIME', date: '2026-09-20' }; page.submit();
    expect(page.field('照顧活動分類').props['aria-invalid']).toBe(false);
    expect(page.addUpdate).toHaveBeenCalledTimes(1);
    expect(page.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
  });
  it('identifies blank record fields without submission or navigation', () => {
    const page = mount(); page.change('發生時間', ''); page.submit();
    for (const label of ['內容', '來源', '發生時間']) expect(page.field(label).props['aria-invalid']).toBe(true);
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(hooks.navigate).not.toHaveBeenCalled();
  });

  it('clears only the hidden assignee while preserving the record, scope and context', () => {
    const page = mount();
    page.change('內容', '保留這段合成紀錄'); page.change('來源', '合成來源');
    page.change('發生日期', '2026-09-18'); page.change('發生時間', '10:30'); page.change('誰可以查看', 'DIRECT_PARTICIPANTS');
    chooseRecipient(page);
    expect(page.draft.assignee).toEqual(recipient); expect(page.draft.assigneeDisplayRole).toBe('DAY_CARE');
    const before = structuredClone(page.draft);
    page.toggle(false);
    expect(page.draft).toEqual({ ...before, needsAction: false, assignee: undefined, assigneeDisplayRole: undefined });
    page.toggle(true);
    expect(page.field('邀請哪位展示成員幫忙').props.value).toBe('');
    expect(page.draft.assigneeDisplayRole).toBeUndefined();
    expect(page.field('內容').props.value).toBe(before.content);
    expect(page.field('誰可以查看').props.value).toBe(before.sharingScope);
  });

  it.each(['record', 'question'])('saves %s without exposing it to the canceled recipient', task => {
    const page = mount('task=' + task); const before = structuredClone(page.state);
    page.change('內容', '合成取消邀請紀錄'); page.change('來源', '合成測試'); page.change('誰可以查看', 'DIRECT_PARTICIPANTS');
    chooseRecipient(page); page.toggle(false); page.submit();
    expect(page.addUpdate.mock.calls[0][0].assignee).toBeUndefined();
    const entry = page.state.timeline[0];
    expect(entry.participantRefs).toEqual([family]); expect(entry.participantDisplayRoles).toEqual(['FAMILY']);
    expect(page.state.actions).toEqual(before.actions); expect(page.state.responsibilityCycles).toEqual(before.responsibilityCycles);
    expect(page.state.roleGrants).toEqual(before.roleGrants); expect(page.state.memberships).toEqual(before.memberships);
    expect(currentActorCanViewTimelineEntry(selectDemoActor(page.state, 'demo-case', recipient, 'DAY_CARE'), entry)).toBe(false);
    expect(currentActorCanViewTimelineEntry(page.state, entry)).toBe(true);
    if (task === 'question') expect(page.state.questions.at(-1)?.status).toBe('OPEN');
    expect(hooks.navigate).toHaveBeenCalledWith(task === 'question' ? `/v2/prototype/cases/demo-case/questions#question-${page.state.questions.at(-1)?.id}` : '/v2/prototype/cases/demo-case/timeline');
  });

  it('requires a new selection after re-enabling an invitation', () => {
    const page = mount(); page.change('內容', '合成協助事項'); page.change('來源', '合成來源');
    chooseRecipient(page); page.change('責任類型', 'COORDINATION'); page.change('照顧活動分類', 'COORDINATION');
    page.toggle(false); page.toggle(true); page.submit();
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(hooks.navigate).not.toHaveBeenCalled();
    page.change('邀請哪位展示成員幫忙', recipient.identityId + '|' + recipient.membershipId); page.submit();
    expect(page.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
    expect(page.state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
  });

  it('ignores inactive invitation time conflicts but still rejects them for an active invitation', () => {
    const page = mount(); page.change('內容', '合成紀錄'); page.change('來源', '合成來源');
    page.change('誰可以查看', 'DIRECT_PARTICIPANTS');
    chooseRecipient(page); page.change('責任類型', 'COORDINATION'); page.change('照顧活動分類', 'COORDINATION');
    page.draft.careTime = { daypart: 'MORNING', exactTime: '09:00', timeWindow: { start: '09:00', end: '10:00' } };
    page.submit(); expect(page.addUpdate).not.toHaveBeenCalled();
    page.toggle(false); page.submit(); expect(page.addUpdate).toHaveBeenCalledTimes(1);
    expect(page.state.timeline[0].participantRefs).toEqual([family]);
  });
});

describe('save-side defense against disabled invitation fields', () => {
  it.each(['OBSERVATION', 'QUESTION'] as const)('ignores a stale assignee when saving %s without an invitation', kind => {
    const before = createInitialPrototypeState(); const snapshot = structuredClone(before);
    const saved = submitPrototypeCareUpdate(before, { ...input, kind }, context);
    expect(saved.result.ok).toBe(true);
    const entry = saved.state.timeline[0];
    expect(entry.sharingScope).toBe('DIRECT_PARTICIPANTS'); expect(entry.participantRefs).toEqual([family]);
    expect(entry.participantDisplayRoles).toEqual(['FAMILY']);
    expect(currentActorCanViewTimelineEntry(selectDemoActor(saved.state, 'demo-case', recipient, 'DAY_CARE'), entry)).toBe(false);
    expect(currentActorCanViewTimelineEntry(saved.state, entry)).toBe(true);
    expect(saved.state.roleGrants).toEqual(snapshot.roleGrants); expect(saved.state.memberships).toEqual(snapshot.memberships);
    expect(saved.state.actions).toEqual(snapshot.actions); expect(saved.state.responsibilityCycles).toEqual(snapshot.responsibilityCycles);
    expect(saved.state.careNeeds).toEqual(snapshot.careNeeds); expect(saved.state.responsibilityHistory).toEqual(snapshot.responsibilityHistory);
    expect(saved.state.timeline.slice(1)).toEqual(snapshot.timeline); expect(before).toEqual(snapshot);
    if (kind === 'QUESTION') {
      const question = saved.state.questions.at(-1)!;
      expect(question.status).toBe('OPEN');
      expect(currentActorCanViewQuestion(selectDemoActor(saved.state, 'demo-case', recipient, 'DAY_CARE'), question)).toBe(false);
    } else expect(saved.state.questions).toEqual(snapshot.questions);
  });

  it('protects callers of the lower-level mutation too', () => {
    const before = createInitialPrototypeState(); const saved = addCareUpdate(before, input);
    expect(saved.timeline[0].participantRefs).toEqual([family]);
    expect(saved.timeline[0].participantDisplayRoles).toEqual(['FAMILY']);
    expect(saved.actions).toEqual(before.actions); expect(saved.responsibilityCycles).toEqual(before.responsibilityCycles);
  });

  it('ignores invalid disabled invitation data rather than interpreting it as a request', () => {
    const before = createInitialPrototypeState();
    const saved = submitPrototypeCareUpdate(before, { ...input,
      assignee: { identityId: 'missing', membershipId: 'other-case' }, responseRequestedBy: 'invalid', dueAt: 'invalid',
      temporalPattern: { recurrence: 'ONE_TIME' }, careTime: { daypart: 'NIGHT', exactTime: 'invalid', timeWindow: { start: '', end: '' } }
    }, context);
    expect(saved.result.ok).toBe(true); expect(saved.state.timeline[0].participantRefs).toEqual([family]);
    expect(saved.state.actions).toEqual(before.actions); expect(saved.state.responsibilityCycles).toEqual(before.responsibilityCycles);
  });

  it.each(['SHARED_CARE', 'FAMILY_ONLY'] as SharingScope[])('preserves %s without creating direct participants', sharingScope => {
    const saved = submitPrototypeCareUpdate(createInitialPrototypeState(), { ...input, sharingScope }, context);
    expect(saved.result.ok).toBe(true); expect(saved.state.timeline[0].sharingScope).toBe(sharingScope);
    expect(saved.state.timeline[0].participantRefs).toBeUndefined(); expect(saved.state.timeline[0].participantDisplayRoles).toBeUndefined();
  });

  it('preserves an authorized AUTHOR_ONLY record', () => {
    const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
    const state = selectDemoActor(createInitialPrototypeState(), 'demo-case', nurse, 'NURSE');
    const command: NewUpdateInput = { ...input, actor: nurse, actorDisplayRole: 'NURSE', purpose: '日照護理服務紀錄與交接', sharingScope: 'AUTHOR_ONLY' };
    const saved = submitPrototypeCareUpdate(state, command, { ...context, actor: nurse, purpose: command.purpose });
    expect(saved.result.ok).toBe(true); expect(saved.state.timeline[0].sharingScope).toBe('AUTHOR_ONLY');
    expect(saved.state.timeline[0].participantRefs).toBeUndefined(); expect(currentActorCanViewTimelineEntry(saved.state, saved.state.timeline[0])).toBe(true);
  });

  it('preserves a valid invitation and requires separate acceptance', () => {
    const before = createInitialPrototypeState();
    const saved = submitPrototypeCareUpdate(before, { ...input, kind: 'QUESTION', needsAction: true }, context);
    expect(saved.result.ok).toBe(true);
    const entry = saved.state.timeline[0]; expect(entry.participantRefs).toEqual([family, recipient]);
    const action = saved.state.actions.at(-1)!; expect(action.status).toBe('PENDING_ACCEPTANCE');
    expect(saved.state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(transitionAction(saved.state, action.id, 'ACCEPTED')).toBe(saved.state);
    const receiver = selectDemoActor(saved.state, 'demo-case', recipient, 'DAY_CARE');
    expect(currentActorCanViewTimelineEntry(receiver, entry)).toBe(true);
    const accepted = transitionAction(receiver, action.id, 'ACCEPTED');
    expect(accepted.actions.at(-1)?.status).toBe('ACCEPTED'); expect(accepted.questions.at(-1)?.status).toBe('OPEN');
    expect(accepted.roleGrants).toEqual(before.roleGrants); expect(accepted.memberships).toEqual(before.memberships);
  });

  it('does not make a revoked author able to save a canceled invitation', () => {
    const state = createInitialPrototypeState(); state.memberships.find(m => m.id === family.membershipId)!.status = 'REVOKED';
    expect(submitPrototypeCareUpdate(state, input, context)).toMatchObject({ state, result: { ok: false } });
  });
});
