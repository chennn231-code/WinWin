import { isValidElement, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypeProvider, usePrototype } from '../src/v2/state/PrototypeProvider';
import { PrototypeCoverageScenarioPage } from '../src/v2/pages/PrototypeCoverageScenarioPage';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { saveCareInterruptionScenario, submitScenarioBackup, type ScenarioBackupContext } from '../src/v2/scenario/applicationState';
import type { PrototypeState } from '../src/v2/types/prototype';

// Exercise real Provider methods/stateRef and real page callbacks, including a
// queued state change before React has rendered the updated form snapshot.
const hooks = vi.hoisted(() => ({ mode: 'provider', cursor: 0, refCursor: 0,
  providerValues: [] as unknown[], pageValues: [] as unknown[], refs: [] as { current: unknown }[], context: undefined as unknown }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(),
  useState: <T,>(initial: T | (() => T)) => {
    const values = hooks.mode === 'provider' ? hooks.providerValues : hooks.pageValues;
    const index = hooks.cursor++;
    if (!(index in values)) values[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
    return [values[index], (next: T | ((previous: T) => T)) => {
      values[index] = typeof next === 'function' ? (next as (previous: T) => T)(values[index] as T) : next;
    }];
  },
  useRef: <T,>(initial: T) => { const index = hooks.refCursor++; return hooks.refs[index] ??= { current: initial }; },
  useMemo: <T,>(factory: () => T) => factory(), useEffect: () => {}, useContext: () => hooks.context
}));
vi.mock('react-router-dom', async original => ({ ...await original<typeof import('react-router-dom')>(),
  useParams: () => ({ caseId: 'demo-case' }), useSearchParams: () => [new URLSearchParams('backupNeedId=timeline-daily-breakfast')]
}));
const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const worker = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
function initial() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72' });
}
const input = (s: PrototypeState) => ({ scenarioId: s.activeCareInterruptionScenarioId!, careNeedActionId: 'timeline-daily-breakfast', assignee: worker, responsibilityKind: 'CARE_EXECUTION' as const, responseRequestedBy: '2026-09-19T17:00' });
const context = (s: PrototypeState): ScenarioBackupContext => ({ accountId: s.currentAccountId, caseId: 'demo-case', actor: family, scenarioId: s.activeCareInterruptionScenarioId!, sourceId: 'timeline-daily-breakfast' });
type Context = ReturnType<typeof usePrototype>;
type Props = { children?: ReactNode; value?: string; id?: string; role?: string;
  onChange?: (event: { target: { value: string } }) => void; onClick?: () => void; onSubmit?: (event: FormEvent) => void };
function elements(node: ReactNode): ReactElement<Props>[] {
  return Array.isArray(node) ? node.flatMap(elements) : isValidElement<Props>(node) ? [node, ...elements(node.props.children)] : [];
}
function text(node: ReactNode): string {
  return Array.isArray(node) ? node.map(text).join('') : isValidElement<Props>(node) ? text(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
function mount() {
  let tree: ReactNode; const start = initial(); const analyze = vi.fn();
  const provider = () => {
    hooks.mode = 'provider'; hooks.cursor = 0; hooks.refCursor = 0;
    const node = PrototypeProvider({ initialState: start });
    const value = node.props.value as Context;
    const realAnalyze = value.analyzeInterruptionScenario;
    value.analyzeInterruptionScenario = id => { analyze(id); realAnalyze(id); };
    hooks.context = value;
    return value;
  };
  const render = () => { provider(); hooks.mode = 'page'; hooks.cursor = 0; tree = PrototypeCoverageScenarioPage(); };
  render();
  return {
    get state() { return hooks.refs[0].current as PrototypeState; }, provider, render, analyze,
    content: () => text(tree),
    latest: (change: (s: PrototypeState) => PrototypeState) => {
      const next = change(hooks.refs[0].current as PrototypeState);
      hooks.refs[0].current = next; hooks.providerValues[0] = next;
    },
    choose: () => {
      const label = elements(tree).find(e => e.type === 'label' && text(e).startsWith('詢問成員'))!;
      elements(label).find(e => e.type === 'select')!.props.onChange!({ target: { value: 'member-day-care' } }); render();
    },
    confirm: () => { elements(tree).find(e => e.type === 'form' && e.props.id === 'backup-invitation-form')!.props.onSubmit!({ preventDefault() {} } as FormEvent); render(); },
    sendFrozen: () => { elements(tree).find(e => e.type === 'button' && text(e) === '送出協助邀請')!.props.onClick!(); render(); }
  };
}
beforeEach(() => { hooks.providerValues = []; hooks.pageValues = []; hooks.refs = []; hooks.cursor = 0; hooks.refCursor = 0; hooks.context = undefined; });

describe('actual Provider result and latest context', () => {
  it('returns the actual allocated Action and synchronously updates the latest stateRef', () => {
    const page = mount(); const value = page.provider(); const before = page.state;
    const result = value.createScenarioBackup(input(before), context(before));
    expect(result.ok).toBe(true);
    if (result.ok) expect(page.state.actions.at(-1)?.id).toBe(result.actionId);
    expect(page.state.actions).toHaveLength(before.actions.length + 1);
    expect(page.state.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
  });
  it.each(['account', 'actor', 'case', 'scenario', 'source'] as const)('rejects a mismatched %s form context with no writes', field => {
    const page = mount(); const s = page.state; const expected = context(s);
    if (field === 'account') expected.accountId = 'other-account';
    if (field === 'actor') expected.actor = worker;
    if (field === 'case') expected.caseId = 'other-case';
    if (field === 'scenario') expected.scenarioId = 'old-scenario';
    if (field === 'source') expected.sourceId = 'other-source';
    const result = page.provider().createScenarioBackup(input(s), expected);
    expect(result.ok).toBe(false); expect(page.state).toBe(s);
  });
  it('rejects an old context when the active scenario changes without actor or case changes', () => {
    const page = mount(); const old = page.state; const expected = context(old);
    page.latest(s => saveCareInterruptionScenario(s, { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-21T08:00', duration: 'HOURS_24' }));
    const before = page.state;
    expect(page.provider().createScenarioBackup(input(old), expected).ok).toBe(false); expect(page.state).toBe(before);
  });
  it('rejects malformed/ambiguous scenarios and does not partially mutate state', () => {
    const s = initial(); s.careInterruptionScenarios.push(structuredClone(s.careInterruptionScenarios[0]));
    const before = structuredClone(s); const result = submitScenarioBackup(s, input(s), context(s));
    expect(result.result.ok).toBe(false); expect(result.state).toBe(s); expect(s).toEqual(before);
  });
});

describe('frozen form callbacks cannot fake Provider success', () => {
  it.each([
    ['target revocation', (s: PrototypeState) => ({ ...s, memberships: s.memberships.map(m => m.id === worker.membershipId ? { ...m, status: 'REVOKED' as const } : m) })],
    ['target Grant scope loss', (s: PrototypeState) => ({ ...s, roleGrants: s.roleGrants.map(g => g.membershipId === worker.membershipId ? { ...g, sharingScopes: [] } : g) })],
    ['source becomes private', (s: PrototypeState) => ({ ...s, careNeeds: s.careNeeds.map(n => n.id === 'timeline-daily-breakfast' ? { ...n, sharingScope: 'FAMILY_ONLY' as const } : n) })],
    ['actor switch', (s: PrototypeState) => selectDemoActor(s, 'demo-case', worker, 'DAY_CARE')],
    ['account switch', (s: PrototypeState) => ({ ...s, currentAccountId: 'other-account' })]
  ])('does not show success or analyze after a queued %s', (_name, change) => {
    const page = mount(); page.choose(); page.confirm();
    expect(page.content()).toContain('送出協助邀請');
    // Update latest authority without rendering the captured form callback.
    page.latest(change); const before = page.state; const snapshot = structuredClone(before);
    page.sendFrozen();
    expect(page.state).toBe(before); expect(page.state).toEqual(snapshot);
    expect(page.analyze).not.toHaveBeenCalled();
    expect(page.content()).not.toContain('已送出協助邀請，等待對方接受');
  });
  it('shows an actionable Provider rejection and keeps legal form input', () => {
    const page = mount(); page.choose(); page.confirm();
    page.latest(s => ({ ...s, roleGrants: s.roleGrants.map(g => g.membershipId === worker.membershipId ? { ...g, capabilities: ['ACTION_ACCEPT'] } : g) }));
    page.sendFrozen();
    expect(page.content()).toContain('目前無法送出邀請');
    expect(hooks.pageValues[11]).toBe('2026-09-19T17:00');
    expect(page.analyze).not.toHaveBeenCalled();
  });
  it('shows waiting only after the real Provider writes a pending invitation', () => {
    const page = mount(); page.choose(); page.confirm(); const before = page.state;
    page.sendFrozen();
    expect(page.state.actions).toHaveLength(before.actions.length + 1);
    expect(page.state.actions.at(-1)?.status).toBe('PENDING_ACCEPTANCE');
    expect(page.content()).toContain('已送出協助邀請，等待對方接受');
    expect(page.analyze).toHaveBeenCalledOnce();
  });
});
