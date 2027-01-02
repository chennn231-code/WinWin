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
  onSubmit?: (event: FormEvent) => void; onClick?: () => void; open?: boolean;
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
    rerender:render, get state() { return state; }, get tree() { return tree; }, switchActor: () => { state = selectDemoActor(state, 'demo-case', recipient, 'DAY_CARE'); render(); }, get draft() { return hooks.values[0] as NewUpdateInput; }, addUpdate, field,
    click: (label: string) => { elements(tree).find(e => e.type === 'button' && text(e) === label)!.props.onClick!(); render(); },
    byName: (name: string) => elements(tree).find(e => e.props.name === name)!,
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


describe('S2 single-page quick care recording', () => {
  it('starts without inferred content or source, and keeps sharing visible outside disclosures', () => {
    const page = mount('task=record');
    expect(page.draft.content).toBe(''); expect(page.draft.source).toBe('');
    expect(page.draft.needsAction).toBe(false);
    const disclosures = elements(page.tree).filter(e => e.type === 'details');
    expect(disclosures.every(e => e.props.open !== true)).toBe(true);
    expect(disclosures.every(e => !elements(e).includes(page.field('誰可以查看')))).toBe(true);
    expect(text(page.tree)).toContain('預填的是展示日期與時間');
  });

  it('uses an explicitly chosen source shortcut and preserves manual edits and scope', () => {
    const page = mount(); const originalScope = page.draft.sharingScope;
    page.click('家人告知'); expect(page.draft.source).toBe('家人告知');
    page.change('來源', '妹妹電話告知'); expect(page.draft.source).toBe('妹妹電話告知');
    expect(page.draft.sharingScope).toBe(originalScope); expect(page.addUpdate).not.toHaveBeenCalled();
    page.change('內容', '合成記錄：早餐吃得較少'); page.submit();
    expect(page.state.timeline[0].source).toBe('妹妹電話告知');
    expect(page.state.actions).toEqual(createInitialPrototypeState().actions);
    expect(hooks.navigate).toHaveBeenCalledWith('/v2/prototype/cases/demo-case/timeline');
  });

  it('retains the question-only flow without selecting a responder or creating an Action', () => {
    const page = mount('task=question');
    page.change('內容', '合成問題：如何確認餐點安排？'); page.click('我親自觀察'); page.submit();
    expect(page.state.questions.at(-1)?.status).toBe('OPEN');
    expect(page.state.actions).toEqual(createInitialPrototypeState().actions);
    expect(text(page.tree)).toContain('系統不會催回覆，急事請直接聯絡');
  });

  it('marks the single occurrence date separately and preserves legal invitation input on failure', () => {
    const page = mount(); page.change('內容', '合成協助安排'); page.click('照顧人員告知');
    chooseRecipient(page); page.change('責任類型', 'COORDINATION'); page.change('照顧活動分類', 'COORDINATION');
    page.change('發生方式', 'ONE_TIME'); const before = structuredClone(page.state); page.submit();
    expect(page.byName('needDate').props['aria-invalid']).toBe(true);
    expect(page.draft.assignee).toEqual(recipient); expect(page.state).toEqual(before);
    expect(page.addUpdate).not.toHaveBeenCalled();
    page.byName('needDate').props.onChange!({ target: { value: '2026-09-20' } }); page.submit();
    expect(page.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
  });

  it('rejects malformed dates and clears the corrected field hint without changing record content', () => {
    const page = mount(); page.change('內容', '合成記錄'); page.click('我親自觀察');
    page.change('發生日期', '2026-02-30'); page.submit();
    expect(page.byName('occurredDate').props['aria-invalid']).toBe(true); expect(page.addUpdate).not.toHaveBeenCalled();
    page.change('發生日期', '2026-09-20');
    expect(page.byName('occurredDate').props['aria-invalid']).toBe(false);
    expect(page.draft.content).toBe('合成記錄'); page.submit(); expect(page.addUpdate).toHaveBeenCalledTimes(1);
  });

  it('does not navigate or report success when the real Provider rejects submission', () => {
    const page = mount(); page.change('內容', '合成記錄'); page.click('家人告知');
    page.addUpdate.mockImplementationOnce(() => ({ ok: false, code: 'NOT_ALLOWED', message: '目前無法送出' }));
    const before = structuredClone(page.state); page.submit();
    expect(page.state).toEqual(before); expect(hooks.navigate).not.toHaveBeenCalled();
    expect(text(page.tree)).toContain('目前無法送出'); expect(page.draft.content).toBe('合成記錄');
  });

  it('blocks drafts after an identity switch and keeps the original values for review', () => {
    const page = mount(); page.change('內容', '原身分合成草稿'); page.click('我親自觀察');
    page.switchActor(); page.submit();
    expect(page.addUpdate).not.toHaveBeenCalled(); expect(hooks.navigate).not.toHaveBeenCalled();
    expect(page.draft.content).toBe('原身分合成草稿'); expect(text(page.tree)).toContain('原填寫內容尚未送出');
  });

  it('preserves cancel navigation to the originating timeline or Action task', () => {
    const page = mount('task=record&returnTo=timeline'); page.click('取消');
    expect(hooks.navigate).toHaveBeenCalledWith('/v2/prototype/cases/demo-case/timeline');
  });

  it('keeps optional time controls editable inside a disclosure without changing the DTO', () => {
    const page = mount('task=help');
    const optional = elements(page.tree).find(e => e.type === 'details' && text(e).includes('補充精確時間或時間範圍'))!;
    expect(optional.props.open).not.toBe(true);
    expect(elements(optional)).toContain(page.field('確切時間（選填）'));
    page.change('確切時間（選填）', '08:30'); expect(page.draft.careTime?.exactTime).toBe('08:30');
    expect(page.draft.careTime?.timeWindow).toBeUndefined();
  });
});

describe('choice-first care entry',()=>{
 it('fills a common assistance request only after an explicit choice without choosing a recipient or source',()=>{
  const page=mount('task=help'),before=structuredClone(page.draft);expect(page.draft.content).toBe('');
  page.click('單次餐點協調');expect(page.draft.content).toBe('請協助聯絡並確認這次的餐點安排。');expect(page.draft.responsibilityKind).toBe('COORDINATION');expect(page.draft.activityCategory).toBe('MEALS');
  expect(page.draft.temporalPattern).toEqual({recurrence:'ONE_TIME',date:before.dueAt!.slice(0,10)});expect(page.draft.assignee).toBeUndefined();expect(page.draft.source).toBe('由我提出');
  expect(page.draft.actor).toEqual(before.actor);expect(page.draft.purpose).toBe(before.purpose);expect(page.draft.sharingScope).toBe(before.sharingScope);expect(page.addUpdate).not.toHaveBeenCalled();
 });
 it('keeps custom words and an explicitly selected recipient when changing the request preset',()=>{
  const page=mount('task=help');page.change('內容','自訂的協助說明');page.change('邀請哪位展示成員幫忙',recipient.identityId+'|'+recipient.membershipId);page.click('單次外出陪同');
  expect(page.draft.content).toBe('自訂的協助說明');expect(page.draft.assignee).toEqual(recipient);expect(page.draft.responsibilityKind).toBeUndefined();page.click('套用選項設定');expect(page.draft.content).toBe('自訂的協助說明');expect(page.draft.responsibilityKind).toBe('CARE_EXECUTION');expect(page.draft.activityCategory).toBe('OUTING_TRANSPORT');expect(page.addUpdate).not.toHaveBeenCalled();
 });
 it('distinguishes daily assistance from a single occurrence and preserves an edited single date',()=>{
  const page=mount('task=help');page.click('單次餐點協調');page.byName('needDate').props.onChange!({target:{value:'2026-09-20'}});page.rerender();page.click('單次外出陪同');page.click('套用選項設定');expect(page.draft.temporalPattern).toEqual({recurrence:'ONE_TIME',date:'2026-09-20'});
  page.click('每天陪伴');expect(page.draft.temporalPattern).toEqual({recurrence:'DAILY'});expect(page.draft.activityCategory).toBe('COMPANIONSHIP');
 });
 it('prefills a prospective request source but still requires an explicit member',()=>{
  const page=mount('task=help');page.click('單次餐點協調');page.submit();expect(page.addUpdate).not.toHaveBeenCalled();expect(page.draft.source).toBe('由我提出');expect(page.byName('assignee').props['aria-invalid']).toBe(true);
  page.change('邀請哪位展示成員幫忙',recipient.identityId+'|'+recipient.membershipId);page.submit();expect(page.addUpdate).toHaveBeenCalledOnce();expect(page.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
 });
 it('uses record and question shortcuts without creating work or submitting automatically',()=>{
  const record=mount('task=record');record.click('補充交接事項');expect(record.draft.needsAction).toBe(false);expect(record.addUpdate).not.toHaveBeenCalled();
  hooks.values=[];const question=mount('task=question');question.click('確認用餐安排');expect(question.draft.kind).toBe('QUESTION');expect(question.draft.needsAction).toBe(false);expect(question.addUpdate).not.toHaveBeenCalled();
 });
});


it('returns the exact new action target and excludes the acting participant from recipient choices', () => {
 const page=mount('task=help');
 expect(text(page.tree)).toContain('需要什麼幫忙？');
 expect(elements(page.field('邀請哪位展示成員幫忙')).some(e=>e.props.value===family.identityId+'|'+family.membershipId)).toBe(false);
 page.click('單次餐點協調');page.change('邀請哪位展示成員幫忙',recipient.identityId+'|'+recipient.membershipId);page.submit();
 const action=page.state.actions.at(-1)!;
 expect(hooks.navigate).toHaveBeenCalledWith('/v2/prototype/cases/demo-case/actions#action-'+action.id);
 expect(page.state.successActionId).toBe(action.id);
 expect(page.draft.responseRequestedBy).toBe('2026-09-21T17:00');
 expect(page.draft.dueAt).toBe('2026-09-22T17:00');
});


describe('protects explicit choices',()=>{
 it('keeps a custom source until replacement is confirmed',()=>{const page=mount('task=record');page.change('來源','妹妹電話告知');page.click('家人告知');expect(page.draft.source).toBe('妹妹電話告知');page.click('保留原來源');expect(page.draft.source).toBe('妹妹電話告知');page.click('家人告知');page.click('改用這個來源');expect(page.draft.source).toBe('家人告知');expect(page.addUpdate).not.toHaveBeenCalled();});
 it('does not submit an uncompleted record starter',()=>{const page=mount('task=record');page.click('近況需要留意');page.click('家人告知');page.submit();expect(page.addUpdate).not.toHaveBeenCalled();expect(text(page.tree)).toContain('請在開頭後補充實際情況');});
 it('preserves manually selected assistance settings until the user confirms a preset',()=>{const page=mount('task=help');page.change('責任類型','COORDINATION');page.click('單次外出陪同');expect(page.draft.responsibilityKind).toBe('COORDINATION');expect(page.draft.content).toBe('');page.click('保留原內容與設定');expect(page.draft.responsibilityKind).toBe('COORDINATION');});
});
