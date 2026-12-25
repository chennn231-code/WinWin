import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PrototypeShell } from '../src/v2/components/PrototypeShell';
import { PrototypeActionsPage } from '../src/v2/pages/PrototypeActionsPage';
import { PrototypeCoverageScenarioPage } from '../src/v2/pages/PrototypeCoverageScenarioPage';
import { deriveCareBackupPlan } from '../src/v2/scenario/backupPlan';
import { COVERAGE_STATUS_LABELS } from '../src/v2/scenario/presentation';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { createInitialPrototypeState, demoActorPreviewMembers, selectDemoActor } from '../src/v2/state/prototypeState';
import { BACKUP_ACCEPTANCE_REANALYSIS_MESSAGE, createScenarioBackupAction, recordCareContinuityAnalysis, saveCareInterruptionScenario, transitionCompetitionAction as transitionAction } from '../src/v2/scenario/applicationState';

const family = { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' };
const dayCare = { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' };
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };

function scenarioState() {
  return saveCareInterruptionScenario(createInitialPrototypeState(), {
    caseId: 'demo-case', unavailableMemberId: 'member-family',
    startAt: '2026-09-20T08:00', duration: 'HOURS_72'
  });
}

function renderActions(state: ReturnType<typeof createInitialPrototypeState>) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case/actions'] },
    createElement(PrototypeProvider, { initialState: state }, createElement(PrototypeActionsPage))));
}

describe('WinWin canonical demo P1 stabilization', () => {
  it('uses one chronological care-continuity demo clock without changing occurrence time', () => {
    const created = scenarioState();
    const scenario = created.careInterruptionScenarios[0];
    const analyzed = recordCareContinuityAnalysis(created, scenario.id);
    const plan = deriveCareBackupPlan(analyzed, scenario, analyzed.careContinuityEvents.at(-1)!.occurredAt);
    const eventTimes = analyzed.careContinuityEvents.map((event) => Date.parse(event.occurredAt));
    expect(eventTimes).toEqual([...eventTimes].sort((left, right) => left - right));
    expect(eventTimes[0]).toBe(Date.parse(scenario.createdAt));
    expect(Date.parse(plan.analysedAt)).toBeGreaterThanOrEqual(Date.parse(scenario.createdAt));
    expect(Date.parse(scenario.startAt)).toBeGreaterThan(eventTimes.at(-1)!);
  });

  it('includes the still-effective expiring nurse but excludes invalid actor paths', () => {
    const state = createInitialPrototypeState();
    const candidates = demoActorPreviewMembers(state, 'demo-case');
    expect(candidates.map((member) => member.id)).toEqual(['member-family', 'member-day-care', 'member-nurse']);
    expect(state.members.find((member) => member.id === 'member-nurse')).toMatchObject({ status: 'EXPIRING', validUntil: '2026-11-30' });
    const expired = structuredClone(state);
    expired.memberships = expired.memberships.map((membership) => membership.id === 'demo-membership-nurse'
      ? { ...membership, validUntil: '2026-09-17' }
      : membership);
    expect(demoActorPreviewMembers(expired, 'demo-case').map((member) => member.id)).not.toContain('member-nurse');
    expect(demoActorPreviewMembers(state, 'future-case')).toEqual([]);
  });

  it('shows clear demo-only role switching without account-login claims', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case/actions'] },
      createElement(PrototypeProvider, null, createElement(PrototypeShell))));
    expect(html).toContain('切換展示角色');
    expect(html).toContain('Prototype 展示用');
    expect(html).toContain('這不是正式帳號登入或使用者切換');
    expect(html).toContain('陳護理師');
    expect(html).not.toContain('Prototype 權限預覽工具');
  });

  it('gives re-analysis feedback and existing-route CTAs only for accepted backup actions', () => {
    const analyzed = recordCareContinuityAnalysis(scenarioState(), 'care-interruption-1');
    const pending = createScenarioBackupAction(analyzed, {
      scenarioId: 'care-interruption-1', careNeedActionId: 'timeline-daily-breakfast', assignee: dayCare,
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    const accepted = transitionAction(selectDemoActor(pending, 'demo-case', dayCare, 'DAY_CARE'), pending.actions.at(-1)!.id, 'ACCEPTED');
    const backupHtml = renderActions(accepted);
    expect(accepted.successMessage).toBe(BACKUP_ACCEPTANCE_REANALYSIS_MESSAGE);
    expect(backupHtml).toContain('重新分析照顧安排');
    expect(backupHtml).toContain('查看照顧動態');

    const ordinary = transitionAction(selectDemoActor(createInitialPrototypeState(), 'demo-case', nurse, 'NURSE'), 'action-skin-check', 'ACCEPTED');
    expect(ordinary.successMessage).toBe('處理事項狀態已更新');
    expect(renderActions(ordinary)).not.toContain('重新分析照顧安排');
  });

  it('removes the dead family-contact control without adding messaging scope', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case/coverage-scenario'] },
      createElement(PrototypeProvider, { initialState: scenarioState() }, createElement(PrototypeCoverageScenarioPage))));
    expect(html).not.toContain('詢問其他家庭成員');
    expect(html).not.toMatch(/聊天|傳送訊息|通知系統/);
  });

  it('uses safer family wording while preserving engine enum keys', () => {
    expect(COVERAGE_STATUS_LABELS).toEqual({
      COVERED: '已有確認安排', UNCONFIRMED: '尚待確認', UNCOVERED: '目前沒有替代安排', UNKNOWN: '資料不足'
    });
    expect(Object.keys(COVERAGE_STATUS_LABELS)).toEqual(['COVERED', 'UNCONFIRMED', 'UNCOVERED', 'UNKNOWN']);
  });

  it('keeps wrong actors unable to accept the canonical backup action', () => {
    const analyzed = recordCareContinuityAnalysis(scenarioState(), 'care-interruption-1');
    const pending = createScenarioBackupAction(analyzed, {
      scenarioId: 'care-interruption-1', careNeedActionId: 'timeline-daily-breakfast', assignee: dayCare,
      responsibilityKind: 'CARE_EXECUTION', responseRequestedBy: '2026-09-19T17:00'
    });
    const actionId = pending.actions.at(-1)!.id;
    const wrongActor = transitionAction(selectDemoActor(pending, 'demo-case', family, 'FAMILY'), actionId, 'ACCEPTED');
    expect(wrongActor).toEqual(selectDemoActor(pending, 'demo-case', family, 'FAMILY'));
    expect(wrongActor.actions.find((action) => action.id === actionId)?.status).toBe('PENDING_ACCEPTANCE');
  });
});
