import { isValidElement, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypeCoverageScenarioPage } from '../src/v2/pages/PrototypeCoverageScenarioPage';
import { PrototypeBackupPlanPage } from '../src/v2/pages/PrototypeBackupPlanPage';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { analyzeAuthorizedScenario, createScenarioBackupAction, recordCareContinuityAnalysis, saveCareInterruptionScenario } from '../src/v2/scenario/applicationState';
import { scenarioReadContextKey } from '../src/v2/scenario/factAdapter';
import type { PrototypeState } from '../src/v2/types/prototype';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0, effectCursor: 0,
  deps: [] as unknown[][], effects: [] as (() => void)[], context: undefined as unknown, query: '' }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(),
  useState: <T,>(initial: T | (() => T)) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
    return [hooks.values[index], (next: T | ((previous: T) => T)) => {
      hooks.values[index] = typeof next === 'function' ? (next as (previous: T) => T)(hooks.values[index] as T) : next;
    }];
  },
  useEffect: (effect: () => void, deps: unknown[] = []) => {
    const index = hooks.effectCursor++; const previous = hooks.deps[index];
    if (!previous || deps.some((item, i) => !Object.is(item, previous[i]))) {
      hooks.deps[index] = [...deps]; hooks.effects.push(effect);
    }
  }
}));
vi.mock('react-router-dom', async original => ({ ...await original<typeof import('react-router-dom')>(),
  useParams: () => ({ caseId: 'demo-case' }), useSearchParams: () => [new URLSearchParams(hooks.query)]
}));
vi.mock('../src/v2/state/PrototypeProvider', () => ({ usePrototype: () => hooks.context }));

type Props = { children?: ReactNode; value?: string; allowContent?: boolean; onClick?: () => void;
  onChange?: (event: { target: { value: string } }) => void; onSubmit?: (event: FormEvent) => void };
function elements(node: ReactNode): ReactElement<Props>[] {
  return Array.isArray(node) ? node.flatMap(elements) : isValidElement<Props>(node) ? [node, ...elements(node.props.children)] : [];
}
function text(node: ReactNode): string {
  return Array.isArray(node) ? node.map(text).join('') : isValidElement<Props>(node) ? text(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
function initial() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72' });
}
function mount(query = '', initialState = initial()) {
  let state = initialState; let tree: ReactNode;
  hooks.query = query;
  const analyze = vi.fn((id: string) => { state = recordCareContinuityAnalysis(state, id); });
  hooks.context = { get state() { return state; }, analyzeInterruptionScenario: analyze,
    saveInterruptionScenario: vi.fn(), createScenarioBackup: vi.fn() };
  const render = () => { hooks.cursor = 0; hooks.effectCursor = 0; tree = PrototypeCoverageScenarioPage(); };
  render();
  return {
    get state() { return state; }, analyze,
    render, content: () => text(tree),
    flush: () => { const effects = hooks.effects.splice(0); effects.forEach(effect => effect()); render(); },
    changeState: (update: (current: PrototypeState) => PrototypeState) => { state = update(state); render(); },
    click: (label: string) => { const button = elements(tree).find(e => e.type === 'button' && text(e) === label); if (!button) throw new Error('Missing button '+label); button.props.onClick!(); render(); },
    choose: (label: string, value: string) => {
      const parent = elements(tree).find(e => e.type === 'label' && text(e).startsWith(label));
      elements(parent).find(e => e.type === 'select')!.props.onChange!({ target: { value } }); render();
    },
    selectedMember: () => {
      const label = elements(tree).find(e => e.type === 'label' && text(e).startsWith('詢問成員'));
      return elements(label).find(e => e.type === 'select')?.props.value;
    },
    backupPage: () => PrototypeBackupPlanPage()
  };
}
beforeEach(() => {
  hooks.values = []; hooks.cursor = 0; hooks.effectCursor = 0; hooks.deps = []; hooks.effects = []; hooks.query = '';
  vi.stubGlobal('document', { getElementById: () => null });
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
});

describe('authorization changes invalidate Scenario output before effects', () => {
  it('hides old names and counts immediately after RECORD_VIEW removal, then clears draft state', () => {
    const page = mount('backupNeedId=timeline-daily-breakfast');
    page.click('重新分析目前安排'); page.choose('詢問成員', 'member-day-care');
    expect(page.content()).toContain('早餐協助');
    const history = structuredClone(page.state.careContinuityEvents);
    page.changeState(state => ({ ...state, roleGrants: state.roleGrants.map(g => g.id === 'demo-grant-family' ? { ...g, capabilities: g.capabilities.filter(c => c !== 'RECORD_VIEW') } : g) }));
    expect(page.content()).not.toContain('早餐協助'); expect(page.content()).not.toContain('照顧安排摘要');
    expect(page.content()).toContain('目前無法使用照顧中斷情境');
    expect(page.backupPage().props.allowContent).toBe(false);
    page.flush(); expect(hooks.values[5]).toBeNull(); expect(hooks.values[8]).toBeNull(); expect(hooks.values[9]).toBe('');
    expect(page.state.careContinuityEvents).toEqual(history);
    page.changeState(state => ({ ...state, roleGrants: state.roleGrants.map(g => g.id === 'demo-grant-family' ? { ...g, capabilities: [...g.capabilities, 'RECORD_VIEW'] } : g) }));
    expect(page.content()).not.toContain('照顧安排摘要');
  });

  it('hides a newly private source even when actor and role do not change', () => {
    const page = mount(); page.click('重新分析目前安排');
    expect(page.content()).toContain('早餐協助');
    page.changeState(state => ({ ...state, careNeeds: state.careNeeds.map(n => n.id === 'timeline-daily-breakfast' ? { ...n, sharingScope: 'AUTHOR_ONLY' } : n) }));
    expect(page.content()).not.toContain('早餐協助'); expect(page.content()).not.toContain('照顧安排摘要');
    expect(page.content()).toContain('請重新確認個案與使用身分');
    page.flush(); page.click('重新設定情境'); page.click('重新分析目前安排');
    expect(page.content()).not.toContain('早餐協助');
    expect(text(page.backupPage())).not.toContain('早餐協助');
  });

  it('detects sharing-scope removal and exact participant changes', () => {
    const state = initial(); const before = scenarioReadContextKey(state, 'demo-case');
    const restricted = { ...state, roleGrants: state.roleGrants.map(g => g.id === 'demo-grant-family' ? { ...g, sharingScopes: ['DIRECT_PARTICIPANTS' as const] } : g) };
    expect(scenarioReadContextKey(restricted, 'demo-case')).not.toBe(before);
    const direct = initial(); direct.careNeeds[1].sharingScope = 'DIRECT_PARTICIPANTS'; direct.careNeeds[1].participantRefs = [{ identityId: 'demo-identity-family', membershipId: 'demo-membership-family' }];
    const key = scenarioReadContextKey(direct, 'demo-case'); direct.careNeeds[1].participantRefs = [];
    expect(scenarioReadContextKey(direct, 'demo-case')).not.toBe(key);
  });

  it('clears member drafts when case member authorization changes without altering eligibility rules', () => {
    const page = mount('backupNeedId=timeline-daily-breakfast'); page.choose('詢問成員', 'member-day-care');
    page.changeState(state => ({ ...state, roleGrants: state.roleGrants.map(g => g.id === 'demo-grant-day-care' ? { ...g, capabilities: g.capabilities.filter(c => c !== 'RECORD_VIEW') } : g) }));
    expect(page.selectedMember()).toBe('');
    page.flush(); expect(hooks.values[9]).toBe('');
    expect(page.selectedMember()).toBe('');
  });

  it('does not leak the family analysis after switching identity', () => {
    const page = mount(); page.click('重新分析目前安排');
    page.changeState(state => selectDemoActor(state, 'demo-case', { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' }, 'DAY_CARE'));
    expect(page.content()).not.toContain('早餐協助'); expect(page.content()).not.toContain('照顧安排摘要');
    page.flush(); expect(hooks.values[5]).toBeNull();
  });

  it('does not invalidate context simply because a valid backup was created', () => {
    const state = initial(); const before = scenarioReadContextKey(state, 'demo-case');
    const pending = createScenarioBackupAction(state, { scenarioId: state.activeCareInterruptionScenarioId!, careNeedActionId: 'timeline-daily-breakfast', assignee: { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' }, responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00' });
    expect(scenarioReadContextKey(pending, 'demo-case')).toBe(before);
  });

  it('Provider result and both pages omit hidden facts and preserve visible Engine totals', () => {
    const state = initial(); state.careNeeds.push({ ...state.careNeeds[1], id: 'hidden', title: 'HIDDEN_SOURCE', sharingScope: 'AUTHOR_ONLY', legacySourceActionId: undefined });
    const page = mount('', state); page.click('重新分析目前安排');
    expect(page.content()).not.toContain('HIDDEN_SOURCE'); expect(text(page.backupPage())).not.toContain('HIDDEN_SOURCE');
    const result = analyzeAuthorizedScenario(page.state, page.state.careInterruptionScenarios[0]);
    expect(page.state.careContinuityEvents.find(e => e.type === 'COVERAGE_ANALYZED')?.counts).toEqual(result.coverage.counts);
    expect(page.content()).toContain('本次中斷期間分析 13 次照顧需求');
  });
});
