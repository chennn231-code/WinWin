import { isValidElement, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypeCoverageScenarioPage } from '../src/v2/pages/PrototypeCoverageScenarioPage';
import type { usePrototype } from '../src/v2/state/PrototypeProvider';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { createScenarioBackupAction, submitScenarioBackup, type ScenarioBackupContext, recordCareContinuityAnalysis, saveCareInterruptionScenario, transitionCompetitionAction } from '../src/v2/scenario/applicationState';
import { analyzeScenarioTimeline } from '../src/v2/scenario/occurrenceEngine';
import type { NewCareInterruptionScenario, ScenarioBackupInput } from '../src/v2/scenario/model';
import type { PrototypeState } from '../src/v2/types/prototype';

// Drive the real page handlers without adding a DOM dependency. State transitions
// and authorization are real; native controls are also exercised in browser E2E.
const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0, context: undefined as unknown, query: '', effects: [] as (() => void)[] }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useEffect: (effect: () => void) => { hooks.effects.push(effect); },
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
  useParams: () => ({ caseId: 'demo-case' }),
  useSearchParams: () => [new URLSearchParams(hooks.query)]
}));
vi.mock('../src/v2/state/PrototypeProvider', () => ({ usePrototype: () => hooks.context }));

type Props = {
  children?: ReactNode; value?: string; role?: string; id?: string; "aria-pressed"?: boolean;
  onChange?: (event: { target: { value: string } }) => void;
  onSubmit?: (event: FormEvent) => void; onClick?: () => void;
};
type Element = ReactElement<Props>;
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  return isValidElement<Props>(node) ? [node, ...elements(node.props.children)] : [];
}
function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('');
  if (isValidElement<Props>(node)) return text(node.props.children);
  return typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
function scenarioState() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), {
    caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72'
  });
}
function mount(state = createInitialPrototypeState(), query = '') {
  let currentState = state;
  const context = {
    get state() { return currentState; },
    set state(next: PrototypeState) { currentState = next; },
    saveInterruptionScenario: vi.fn((input: NewCareInterruptionScenario) => { currentState = saveCareInterruptionScenario(currentState, input); }),
    createScenarioBackup: vi.fn((input: ScenarioBackupInput, expected: ScenarioBackupContext) => {
      const submission = submitScenarioBackup(currentState, input, expected);
      currentState = submission.state;
      return submission.result;
    }),
    analyzeInterruptionScenario: vi.fn((id: string) => { currentState = recordCareContinuityAnalysis(currentState, id); })
  } satisfies Pick<ReturnType<typeof usePrototype>, 'state' | 'saveInterruptionScenario' | 'createScenarioBackup' | 'analyzeInterruptionScenario'>;
  hooks.context = context;
  hooks.query = query;
  let tree: ReactNode;
  function render() {
    // Flush effects against the committed Provider state, then render the feedback.
    for (let pass = 0; pass < 2; pass++) {
      hooks.cursor = 0; hooks.effects = []; tree = PrototypeCoverageScenarioPage();
      hooks.effects.forEach(effect => effect());
    }
  }
  function find(type: string, label: string) {
    const found = elements(tree).find((element) => element.type === type && text(element).startsWith(label));
    if (!found) throw new Error(`Missing ${type}: ${label}`);
    return found;
  }
  function field(label: string) {
    return elements(find('label', label)).find((element) => element.type === 'input' || element.type === 'select')!;
  }
  render();
  return {
    context, render, field,
    content: () => text(tree),
    alerts: () => elements(tree).filter((element) => element.props.role === 'alert').map(text),
    change: (label: string, value: string) => { field(label).props.onChange!({ target: { value } }); render(); },
    submit: (title: string) => { elements(tree).find(item => item.type === 'form' && item.props.id === (title === '建立情境' ? 'scenario-setup-form' : 'backup-invitation-form'))!.props.onSubmit!({ preventDefault: vi.fn() } as unknown as FormEvent); render(); },
    settings: () => { if (text(tree).includes('修改情境設定')) { find('button', '修改情境設定').props.onClick!(); render(); } find('button', '林怡君').props.onClick!(); render(); find('button', '下一步').props.onClick!(); render(); },
    pressed: (label: string) => find('button', label).props['aria-pressed'],
    click: (label: string) => { find('button', label).props.onClick!(); render(); }
  };
}
beforeEach(() => {
  hooks.values = []; hooks.cursor = 0; hooks.query = '';
  vi.stubGlobal('document', { getElementById: () => null });
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { callback(); return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

describe('P0-01 scenario time form', () => {
  it.each(['', ' ', 'not-a-date', '0000-09-20T08:00', '2026-02-30T08:00', '2026-02-29T08:00', '2026-13-20T08:00', '2026-09-20T25:00', '2026-09-20', '2026-09-20T08:00:30'])(
    'rejects invalid time %j before writing or discarding existing analysis', (value) => {
      const page = mount(scenarioState());
      page.click('重新分析目前安排');
      const before = structuredClone(page.context.state);
      page.settings();
      page.change('中斷開始時間', value);
      page.submit('建立情境');
      expect(page.context.saveInterruptionScenario).not.toHaveBeenCalled();
      expect(page.context.state).toEqual(before);
      expect(page.field('中斷開始時間').props.value).toBe(value);
      expect(page.context.state.careInterruptionScenarios[0].unavailableMemberId).toBe('member-family');
      expect(page.pressed('72 小時')).toBe(true);
      expect(page.alerts()[0]).toContain('有效的中斷開始日期與時間');
      expect(page.content()).toContain('本次中斷期間分析 13 次照顧需求');
      expect(page.content()).toContain('已有確認安排3');
    });
  it.each(['2026-09-20T08:00', '2024-02-29T00:00', '2026-12-31T23:59'])('preserves valid explicit time %s', (value) => {
    const page = mount();
    const before = structuredClone(page.context.state);
    page.settings();
    page.change('中斷開始時間', value);
    page.click('下一步');
    page.submit('建立情境');
    expect(page.context.state.careInterruptionScenarios[0].startAt).toBe(value);
    expect(page.context.state.actions).toEqual(before.actions);
    expect(page.context.state.careNeeds).toEqual(before.careNeeds);
    expect(page.context.state.responsibilityCycles).toEqual(before.responsibilityCycles);
    expect(page.alerts()).toEqual([]);
    page.click('重新分析目前安排');
    expect(page.content()).toContain('照顧安排摘要');
  });
  it('recovers after an error without replacing the previous scenario', () => {
    const page = mount(scenarioState());
    const previous = structuredClone(page.context.state.careInterruptionScenarios[0]);
    page.settings();
    page.change('中斷開始時間', '');
    page.submit('建立情境');
    page.change('中斷開始時間', '2026-09-21T09:00');
    page.click('下一步');
    page.submit('建立情境');
    expect(page.alerts()).toEqual([]);
    expect(page.context.state.careInterruptionScenarios).toHaveLength(2);
    expect(page.context.state.careInterruptionScenarios[0]).toEqual(previous);
    expect(page.context.state.careInterruptionScenarios[1].startAt).toBe('2026-09-21T09:00');
  });
});

describe('P0-02 backup form from Plan', () => {
  const query = 'backupNeedId=timeline-daily-breakfast';
  it('renders an explicit empty selection and rejects unselected submission with feedback', () => {
    const page = mount(scenarioState(), query);
    const select = page.field('詢問成員');
    expect(select.props.value).toBe('');
    expect(elements(select).filter((element) => element.type === 'option')[0].props.value).toBe('');
    expect(text(select)).toContain('請選擇成員');
    const before = structuredClone(page.context.state);
    page.submit('建立虛構替代安排');
    expect(page.alerts()).toEqual(['請選擇一位目前可承接安排的成員']);
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(before);
  });
  it('creates a pending arrangement after explicit selection and requires separate acceptance', () => {
    const page = mount(scenarioState(), query);
    page.submit('建立虛構替代安排');
    page.change('詢問成員', 'member-day-care');
    expect(page.field('詢問成員').props.value).toBe('member-day-care');
    const before = structuredClone(page.context.state);
    page.submit('建立虛構替代安排');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    page.click('送出協助邀請');
    const state = page.context.state;
    expect(page.context.createScenarioBackup).toHaveBeenCalledTimes(1);
    expect(page.alerts()).toEqual([]);
    expect(page.content()).not.toContain('照顧安排已變更');
    expect(state.actions).toHaveLength(before.actions.length + 1);
    const action = state.actions.at(-1)!;
    expect(action).toMatchObject({ backupForCareNeedId: 'timeline-daily-breakfast', status: 'PENDING_ACCEPTANCE' });
    expect(state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(state.careNeeds).toEqual(before.careNeeds);
    expect(state.questions).toEqual(before.questions);
    const scenario = state.careInterruptionScenarios[0];
    expect(analyzeScenarioTimeline(state, scenario).coverage.counts).toEqual({ COVERED: 3, UNCONFIRMED: 6, UNCOVERED: 1, UNKNOWN: 3 });
    const wrongActor = transitionCompetitionAction(state, action.id, 'ACCEPTED');
    expect(wrongActor).toBe(state);
    const accepted = transitionCompetitionAction(selectDemoActor(state, 'demo-case', {
      identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care'
    }, 'DAY_CARE'), action.id, 'ACCEPTED');
    expect(analyzeScenarioTimeline(accepted, scenario).coverage.counts).toEqual({ COVERED: 6, UNCONFIRMED: 3, UNCOVERED: 1, UNKNOWN: 3 });
    page.context.state = { ...state, actions: accepted.actions, responsibilityCycles: accepted.responsibilityCycles };
    page.render();
    expect(page.content()).toContain('照顧安排已變更');
    page.click('重新分析目前安排');
    expect(page.content()).not.toContain('照顧安排已變更');
  });
  it('requires explicit selection through the inline analysis entry too', () => {
    const page = mount(scenarioState());
    page.click('重新分析目前安排');
    page.click('邀請成員協助這項安排');
    expect(page.field('詢問成員').props.value).toBe('');
    page.submit('建立虛構替代安排');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.alerts()[0]).toContain('請選擇');
  });
  it('rejects a selected member whose eligibility was revoked', () => {
    const page = mount(scenarioState(), query);
    page.change('詢問成員', 'member-day-care');
    page.context.state = { ...page.context.state, memberships: page.context.state.memberships.map((membership) =>
      membership.id === 'demo-membership-day-care' ? { ...membership, status: 'REVOKED' } : membership) };
    page.render();
    expect(page.field('詢問成員').props.value).toBe('');
    const before = structuredClone(page.context.state);
    page.submit('建立虛構替代安排');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(before);
    expect(page.alerts()[0]).toContain('請選擇');
  });
  it('preserves existing authority when a manager lacks Action creation capability', () => {
    const initial = scenarioState();
    const state = { ...initial, roleGrants: initial.roleGrants.map((grant) => ({ ...grant,
      capabilities: grant.capabilities.filter((capability) => capability !== 'ACTION_CREATE') })) };
    const page = mount(state, query);
    page.change('詢問成員', 'member-day-care');
    page.submit('建立虛構替代安排');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toBe(state);
    expect(page.alerts()[0]).toContain('確認權限與需求');
  });
  it('does not offer the form to an unauthorized role', () => {
    const page = mount(selectDemoActor(scenarioState(), 'demo-case', {
      identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care'
    }, 'DAY_CARE'), query);
    expect(page.content()).toContain('目前無法使用照顧中斷情境');
    expect(page.content()).not.toContain('建立虛構替代安排');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
  });
  it('reports invalid need context rather than silently closing the form', () => {
    const page = mount(scenarioState(), 'backupNeedId=nonexistent');
    const before = structuredClone(page.context.state);
    const options = elements(page.field('詢問成員')).filter(element => element.type === 'option');
    expect(options.map(option => option.props.value)).toEqual(['']);
    // Deliberately inject an unavailable value: it must not become effective.
    page.change('詢問成員', 'member-day-care');
    expect(page.field('詢問成員').props.value).toBe('');
    page.submit('建立虛構替代安排');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.analyzeInterruptionScenario).not.toHaveBeenCalled();
    expect(page.alerts()[0]).toContain('確認權限與需求');
    expect(page.field('詢問成員').props.value).toBe('');
    expect(page.field('希望回覆時間').props.value).toBe('2026-09-19T17:00');
    expect(page.context.state).toEqual(before);
    expect(page.content()).not.toContain('已送出協助邀請');
  });
});

describe('S3 guided setup and invitation', () => {
  it('requires an explicit unavailable member without creating any scenario', () => {
    const page = mount(); const before = structuredClone(page.context.state);
    page.click('下一步');
    expect(page.alerts()).toEqual(['請選擇一位暫時無法照顧的人']);
    expect(page.content()).toContain('步驟 1／3');
    expect(page.context.state).toEqual(before);
  });
  it.each([['24 小時', 'HOURS_24'], ['72 小時', 'HOURS_72'], ['7 天', 'DAYS_7'], ['長期無法照顧', 'LONG_TERM']])('keeps the %s selection and writes only after confirmation', (label, duration) => {
    const page = mount(); const before = structuredClone(page.context.state);
    page.settings(); page.click(label); page.change('中斷開始時間', '2026-09-20T09:30'); page.click('下一步');
    expect(page.content()).toContain('確認情境');
    expect(page.content()).toContain('分析使用的資料範圍');
    expect(page.context.state).toEqual(before);
    page.click('返回修改');
    expect(page.field('中斷開始時間').props.value).toBe('2026-09-20T09:30');
    expect(page.pressed(label)).toBe(true);
    page.click('上一步'); expect(page.pressed('林怡君')).toBe(true);
    page.click('下一步'); page.click('下一步'); page.submit('建立情境');
    expect(page.context.state.careInterruptionScenarios.at(-1)).toMatchObject({ duration, startAt: '2026-09-20T09:30', unavailableMemberId: 'member-family' });
    expect(page.content()).toContain('照顧安排摘要');
    expect(page.context.state.careNeeds).toEqual(before.careNeeds);
    expect(page.context.state.actions).toEqual(before.actions);
  });
  it('keeps old scenario and analysis while cancelling edits', () => {
    const page = mount(scenarioState()); page.click('重新分析目前安排');
    const before = structuredClone(page.context.state);
    page.settings(); page.change('中斷開始時間', '2026-09-21T10:30'); page.click('取消修改');
    expect(page.context.state).toEqual(before);
    expect(page.content()).toContain('本次中斷期間分析 13 次照顧需求');
  });
  it('does not expose members from another case', () => {
    const state = createInitialPrototypeState();
    state.members.push({ ...state.members[0], id: 'hidden-member', caseId: 'other-case', name: 'SECRET_OTHER_MEMBER' });
    const page = mount(state);
    expect(page.content()).not.toContain('SECRET_OTHER_MEMBER');
  });
  it('preserves invitation fields on returning from confirmation and never sends early', () => {
    const page = mount(scenarioState(), 'backupNeedId=timeline-daily-breakfast');
    page.change('詢問成員', 'member-day-care'); page.change('希望回覆時間', '2026-09-19T16:00');
    page.submit('建立虛構替代安排');
    expect(page.content()).toContain('確認協助邀請');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    page.click('返回修改邀請');
    expect(page.field('詢問成員').props.value).toBe('member-day-care');
    expect(page.field('希望回覆時間').props.value).toBe('2026-09-19T16:00');
    page.submit('建立虛構替代安排'); page.click('送出協助邀請');
    expect(page.context.createScenarioBackup).toHaveBeenCalledTimes(1);
    expect(page.content()).toContain('等待對方接受');
    expect(page.context.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
  });
  it('rechecks recipient revocation after confirmation before sending', () => {
    const page = mount(scenarioState(), 'backupNeedId=timeline-daily-breakfast');
    page.change('詢問成員', 'member-day-care'); page.submit('建立虛構替代安排');
    page.context.state = { ...page.context.state, memberships: page.context.state.memberships.map(m => m.id === 'demo-membership-day-care' ? { ...m, status: 'REVOKED' } : m) };
    page.render(); const before = structuredClone(page.context.state); page.click('送出協助邀請');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(before);
    expect(page.alerts()).toEqual(['請選擇一位目前可承接安排的成員']);
  });
  it('rejects invalid reply time before confirmation', () => {
    const page = mount(scenarioState(), 'backupNeedId=timeline-daily-breakfast');
    page.change('詢問成員', 'member-day-care'); page.change('責任類型', 'COORDINATION');
    page.change('希望回覆時間', '');
    const before = structuredClone(page.context.state);
    page.submit('建立虛構替代安排');
    expect(page.alerts()).toEqual(['請填寫有效的希望回覆時間']);
    expect(page.field('詢問成員').props.value).toBe('member-day-care');
    expect(page.field('責任類型').props.value).toBe('COORDINATION');
    expect(page.field('希望回覆時間').props.value).toBe('');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.analyzeInterruptionScenario).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(before);
    expect(page.content()).not.toContain('已送出協助邀請');
    page.change('希望回覆時間', '2026-09-19T16:00');
    page.submit('建立虛構替代安排');
    expect(page.alerts()).toEqual([]);
    expect(page.content()).toContain('確認協助邀請');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(before);
    expect(page.content()).not.toContain('已送出協助邀請');
    page.click('送出協助邀請');
    expect(page.context.createScenarioBackup).toHaveBeenCalledOnce();
    expect(page.context.state.actions).toHaveLength(before.actions.length + 1);
    expect(page.context.state.actions.at(-1)).toMatchObject({ status: 'PENDING_ACCEPTANCE', responsibilityKind: 'COORDINATION', responseRequestedBy: '2026-09-19T16:00' });
    expect(page.context.state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(page.content()).toContain('已送出協助邀請，等待對方接受');
  });
  it('invalidates an invitation draft when source participant visibility changes', () => {
    const page = mount(scenarioState(), 'backupNeedId=timeline-daily-breakfast');
    page.change('詢問成員', 'member-day-care'); page.submit('建立虛構替代安排');
    expect(page.content()).toContain('確認協助邀請');
    page.context.state = { ...page.context.state, careNeeds: page.context.state.careNeeds.map(need =>
      need.id === 'timeline-daily-breakfast' ? { ...need, sharingScope: 'DIRECT_PARTICIPANTS',
        participantRefs: [{ identityId: 'demo-identity-family', membershipId: 'demo-membership-family' }] } : need) };
    const before = structuredClone(page.context.state);
    page.render();
    expect(page.content()).toContain('請重新確認個案與使用身分');
    expect(page.content()).not.toContain('送出協助邀請');
    expect(hooks.values[9]).toBe('');
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(before);
    page.click('重新設定情境'); page.click('重新分析目前安排'); page.click('邀請成員協助這項安排');
    const options = elements(page.field('詢問成員')).filter(element => element.type === 'option');
    expect(options.map(option => option.props.value)).toEqual(['']);
    expect(page.field('詢問成員').props.value).toBe('');
    const latest = structuredClone(page.context.state);
    // A stale target ID cannot be reused even while the creator can read the source.
    page.change('詢問成員', 'member-day-care'); page.submit('建立虛構替代安排');
    expect(page.field('詢問成員').props.value).toBe('');
    expect(page.alerts()).toEqual(['請選擇一位目前可承接安排的成員']);
    expect(page.context.createScenarioBackup).not.toHaveBeenCalled();
    expect(page.context.state).toEqual(latest);
    expect(page.content()).not.toContain('已送出協助邀請');
  });
  it('shows no authorized case content after account switch', () => {
    const page = mount(scenarioState()); page.click('重新分析目前安排');
    page.context.state = { ...page.context.state, currentAccountId: 'other-account' }; page.render();
    expect(page.content()).toContain('目前無法使用照顧中斷情境');
    expect(page.content()).not.toContain('早餐協助');
  });
});
