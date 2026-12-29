import { isValidElement, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypeNewUpdatePage } from '../src/v2/pages/PrototypeNewUpdatePage';
import { createInitialPrototypeState, selectDemoActor, submitPrototypeCareUpdate, type CareUpdateFormContext } from '../src/v2/state/prototypeState';
import type { NewUpdateInput, PrototypeState } from '../src/v2/types/prototype';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0, context: undefined as unknown, caseId: 'demo-case', query: '', navigate: vi.fn() }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useMemo: <T,>(factory: () => T) => factory(),
  useRef: <T,>(initial: T) => { const index = hooks.cursor++; if (!(index in hooks.values)) hooks.values[index] = { current: initial }; return hooks.values[index] as { current: T }; },
  useState: <T,>(initial: T | (() => T)) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
    return [hooks.values[index] as T, (next: T | ((previous: T) => T)) => {
      hooks.values[index] = typeof next === 'function' ? (next as (previous: T) => T)(hooks.values[index] as T) : next;
    }];
  }
}));
vi.mock('react-router-dom', async (original) => ({
  ...await original<typeof import('react-router-dom')>(),
  useParams: () => ({ caseId: hooks.caseId }),
  useSearchParams: () => [new URLSearchParams(hooks.query)],
  useNavigate: () => hooks.navigate
}));
vi.mock('../src/v2/state/PrototypeProvider', () => ({ usePrototype: () => hooks.context }));

const input: NewUpdateInput = {
  caseId: 'demo-case', kind: 'OBSERVATION', occurredDate: '2026-08-25', occurredTime: '10:00',
  content: '虛構測試觀察', source: '虛構來源', actor: { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' },
  actorDisplayRole: 'FAMILY', purpose: '家庭共同照顧', sharingScope: 'SHARED_CARE', needsAction: false
};
const context: CareUpdateFormContext = { accountId: 'demo-account', caseId: input.caseId, actor: input.actor, purpose: input.purpose };

describe('submission result and preservation', () => {
  it('returns a real receipt only after the existing mutation succeeds', () => {
    const state = createInitialPrototypeState();
    const submission = submitPrototypeCareUpdate(state, input, context);
    expect(submission.result.ok).toBe(true);
    expect(submission.state.timeline).toHaveLength(state.timeline.length + 1);
    expect(submission.state.successMessage).toBe('已記錄照顧情況');
    expect(submission.state.careNeeds).toEqual(state.careNeeds);
    expect(submission.state.actions).toEqual(state.actions);
  });
  it('records a Question without an Action or an implied recipient', () => {
    const state = createInitialPrototypeState();
    const next = submitPrototypeCareUpdate(state, { ...input, kind: 'QUESTION' }, context);
    expect(next.state.questions).toHaveLength(state.questions.length + 1);
    expect(next.state.actions).toEqual(state.actions);
    expect(next.state.successMessage).toContain('尚未通知或指定回覆者');
  });
  it.each(['', '2026-02-30', '2026-13-01'])('rejects malformed date %s without any write', (occurredDate) => {
    const state = createInitialPrototypeState();
    const next = submitPrototypeCareUpdate(state, { ...input, occurredDate }, context);
    expect(next.result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(next.state).toBe(state);
  });
  it('keeps a valid help invitation pending until explicit acceptance', () => {
    const state = createInitialPrototypeState();
    const next = submitPrototypeCareUpdate(state, { ...input, kind: 'ARRANGEMENT', needsAction: true,
      responsibilityKind: 'COORDINATION', activityCategory: 'COORDINATION', careTime: { daypart: 'MORNING' },
      temporalPattern: { recurrence: 'DAILY' }, responseRequestedBy: '2026-09-19T17:00', dueAt: '2026-09-20T17:00',
      assignee: { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' }, assigneeDisplayRole: 'DAY_CARE'
    }, context);
    expect(next.result.ok).toBe(true);
    expect(next.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
    expect(next.state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(next.state.successMessage).toContain('仍需等待對方接受');
  });
  it('rejects expired membership without creating an update', () => {
    const state = createInitialPrototypeState();
    state.memberships = state.memberships.map((membership) => membership.id === input.actor.membershipId ? { ...membership, status: 'REVOKED' } : membership);
    const next = submitPrototypeCareUpdate(state, input, context);
    expect(next.result.ok).toBe(false); expect(next.state).toBe(state);
  });
  it('rejects account and case switches' , () => {
    const state = createInitialPrototypeState();
    expect(submitPrototypeCareUpdate({ ...state, currentAccountId: 'other' }, input, context).result).toMatchObject({ ok: false, code: 'CONTEXT_CHANGED' });
    expect(submitPrototypeCareUpdate(state, { ...input, caseId: 'sun-case' }, context).result).toMatchObject({ ok: false, code: 'CONTEXT_CHANGED' });
  });
  it('rejects an old participant after switching roles', () => {
    const state = selectDemoActor(createInitialPrototypeState(), 'demo-case', { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, 'NURSE');
    expect(submitPrototypeCareUpdate(state, input, context)).toMatchObject({ state, result: { ok: false, code: 'CONTEXT_CHANGED' } });
  });
  it('rejects revocation and unauthorized scope through existing guards', () => {
    const state = createInitialPrototypeState();
    state.roleGrants = state.roleGrants.filter((grant) => grant.id !== 'demo-grant-family');
    expect(submitPrototypeCareUpdate(state, input, context).result).toMatchObject({ ok: false, code: 'NOT_ALLOWED' });
    expect(submitPrototypeCareUpdate(createInitialPrototypeState(), { ...input, sharingScope: 'AUTHOR_ONLY' }, context).result.ok).toBe(false);
  });
});

type Props = { children?: ReactNode; value?: string; role?: string; disabled?: boolean; onChange?: (event: { target: { value: string } }) => void; onSubmit?: (event: FormEvent) => void; onClick?: () => void };
function elements(node: ReactNode): ReactElement<Props>[] {
  return Array.isArray(node) ? node.flatMap(elements) : isValidElement<Props>(node) ? [node, ...elements(node.props.children)] : [];
}
function text(node: ReactNode): string {
  return Array.isArray(node) ? node.map(text).join('') : isValidElement<Props>(node) ? text(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
function mount(query = '') {
  let state: PrototypeState = createInitialPrototypeState();
  const addUpdate = vi.fn((draft: NewUpdateInput, captured: CareUpdateFormContext) => {
    const next = submitPrototypeCareUpdate(state, draft, captured); state = next.state; return next.result;
  });
  hooks.context = { get state() { return state; }, addUpdate };
  hooks.query = query;
  let tree: ReactNode;
  const render = () => { hooks.cursor = 0; tree = PrototypeNewUpdatePage(); };
  const find = (type: string, label: string) => elements(tree).find((item) => item.type === type && text(item).startsWith(label))!;
  const field = (label: string) => elements(find('label', label)).find((item) => item.type === 'input' || item.type === 'select' || item.type === 'textarea')!;
  render();
  return {
    render, addUpdate, field,
    get state() { return state; }, set state(value) { state = value; },
    content: () => text(tree),
    change: (label: string, value: string) => { field(label).props.onChange!({ target: { value } }); render(); },
    submit: () => { elements(tree).find((item) => item.type === 'form')!.props.onSubmit!({ preventDefault: vi.fn() } as unknown as FormEvent); render(); },
    click: (label: string) => { find('button', label).props.onClick!(); render(); }
  };
}
beforeEach(() => { hooks.values = []; hooks.cursor = 0; hooks.caseId = 'demo-case'; hooks.query = ''; hooks.navigate.mockReset(); });

describe('real form handlers', () => {
  it('records a question and navigates to its exact reply thread', () => {
    const page = mount('task=question');
    expect(page.content()).toContain('系統不會催回覆，急事請直接聯絡');
    page.change('內容', '新的虛構問題'); page.change('來源', '虛構家屬'); page.submit();
    expect(page.state.questions.at(-1)?.text).toBe('新的虛構問題');
    expect(hooks.navigate).toHaveBeenCalledWith(`/v2/prototype/cases/demo-case/questions#question-${page.state.questions.at(-1)?.id}`);
  });
  it('preserves input and does not navigate after malformed dates are rejected', () => {
    const page = mount();
    page.change('內容', '保留這段文字'); page.change('來源', '虛構來源'); page.change('發生日期', '2026-02-30'); page.submit();
    expect(hooks.navigate).not.toHaveBeenCalled();
    expect(page.content()).toContain('請確認紀錄的日期與時間是否有效');
    expect(page.field('內容').props.value).toBe('保留這段文字');
    page.change('發生日期', '2026-08-25'); page.submit();
    expect(hooks.navigate).toHaveBeenCalledTimes(1);
  });
  it('blocks a stale role context until an explicit new draft is confirmed', () => {
    const page = mount(); page.change('內容', '原身分草稿'); page.change('來源', '虛構來源');
    page.state = selectDemoActor(page.state, 'demo-case', { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, 'NURSE'); page.render(); page.submit();
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(hooks.navigate).not.toHaveBeenCalled();
    expect(page.field('內容').props.value).toBe('原身分草稿');
    page.click('清除草稿並使用目前個案與身分');
    expect(page.field('內容').props.value).toBe('');
    page.change('內容', '新身分草稿'); page.change('來源', '虛構護理'); page.submit();
    expect(page.state.timeline[0].author.identityId).toBe('demo-identity-nurse');
  });
  it('does not move an old case draft into a newly selected case', () => {
    const page = mount(); page.change('內容', '原個案草稿');
    hooks.caseId = 'sun-case'; page.render(); page.submit();
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(hooks.navigate).not.toHaveBeenCalled();
    expect(page.content()).toContain('原填寫內容尚未送出');
    page.click('取消');
    expect(hooks.navigate).toHaveBeenCalledWith('/v2/prototype/cases/sun-case');
  });
  it('uses a deterministic return location even on a direct URL', () => {
    const page = mount('returnTo=actions'); page.click('取消');
    expect(hooks.navigate).toHaveBeenCalledWith('/v2/prototype/cases/demo-case/actions');
  });
  it('does not disguise an incomplete help invitation as success', () => {
    const page = mount('task=help'); page.change('內容', '需要協助'); page.change('來源', '虛構來源'); page.submit();
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(hooks.navigate).not.toHaveBeenCalled();
    expect(page.content()).toContain('請選擇責任類型');
  });
  it('shows refusal without navigation if authorization changes at submission', () => {
    const page = mount(); page.change('內容', '虛構內容'); page.change('來源', '虛構來源');
    page.addUpdate.mockImplementationOnce(() => ({ ok: false, code: 'NOT_ALLOWED', message: '授權已變更，沒有送出' }));
    page.submit();
    expect(hooks.navigate).not.toHaveBeenCalled(); expect(page.content()).toContain('授權已變更');
  });
});


describe('Provider latest-state receipts', () => {
  it('rejects a stale form even before a role change has rendered', async () => {
    const { PrototypeProvider } = await vi.importActual<typeof import('../src/v2/state/PrototypeProvider')>('../src/v2/state/PrototypeProvider');
    const value = PrototypeProvider({ children: null }).props.value;
    value.selectActor('demo-case', { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, 'NURSE');
    expect(value.addUpdate(input, context)).toMatchObject({ ok: false, code: 'CONTEXT_CHANGED' });
    expect((hooks.values[0] as PrototypeState).timeline).toHaveLength(createInitialPrototypeState().timeline.length);
  });
  it('does not lose successful updates batched through the same context value', async () => {
    const { PrototypeProvider } = await vi.importActual<typeof import('../src/v2/state/PrototypeProvider')>('../src/v2/state/PrototypeProvider');
    const value = PrototypeProvider({ children: null }).props.value;
    const first = value.addUpdate(input, context);
    const second = value.addUpdate({ ...input, content: '第二筆虛構記錄' }, context);
    expect(first.ok).toBe(true); expect(second.ok).toBe(true);
    expect(first.updateId).not.toBe(second.updateId);
    expect((hooks.values[0] as PrototypeState).timeline).toHaveLength(createInitialPrototypeState().timeline.length + 2);
  });
});
