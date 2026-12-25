import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { V2_GUARDED_CASE_ROUTE_SUFFIXES } from '../src/v2/data/prototypeRoutes';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { createInitialPrototypeState } from '../src/v2/state/prototypeState';
import { saveCareInterruptionScenario } from '../src/v2/scenario/applicationState';
import { PrototypeBackupPlanPage } from '../src/v2/pages/PrototypeBackupPlanPage';
import { PrototypeCareStructurePage } from '../src/v2/pages/PrototypeCareStructurePage';
import { PrototypeCoverageScenarioPage } from '../src/v2/pages/PrototypeCoverageScenarioPage';
import { PrototypeSupportDirectionsPage } from '../src/v2/pages/PrototypeSupportDirectionsPage';
import { PrototypeTimelinePage } from '../src/v2/pages/PrototypeTimelinePage';
import { PrototypeActionsPage } from '../src/v2/pages/PrototypeActionsPage';

function render(component: ReactNode, path = '/v2/prototype/cases/demo-case', withScenario = false) {
  const initialState = withScenario
    ? saveCareInterruptionScenario(createInitialPrototypeState(), { caseId: 'demo-case', unavailableMemberId: 'member-family', startAt: '2026-09-20T08:00', duration: 'HOURS_72' })
    : createInitialPrototypeState();
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(PrototypeProvider, { initialState }, component)));
}

describe('Core Phase 3 family-facing journey', () => {
  it('exposes guarded destinations for care structure, backup plan and support directions', () => {
    expect(V2_GUARDED_CASE_ROUTE_SUFFIXES).toEqual(expect.arrayContaining(['care-structure', 'backup-plan', 'support-directions']));
  });

  it('uses distinct family-facing names for collaboration activity and interruption arrangements', () => {
    expect(render(createElement(PrototypeTimelinePage))).toContain('照顧動態');
    const scenario = render(createElement(PrototypeCoverageScenarioPage));
    expect(scenario).toContain('如果明天我不能照顧呢？');
    expect(scenario).not.toContain('Coverage Summary');
  });

  it('provides the complete backup-plan groups and functional navigation', () => {
    const page = render(createElement(PrototypeBackupPlanPage), '/v2/prototype/cases/demo-case/backup-plan', true);
    for (const label of ['已有確認安排', '等待對方確認', '尚未找到替代安排', '資料不足，需要確認', '時間資訊需要確認']) expect(page).toContain(label);
    expect(page).toContain('本次 72 小時中斷情境的備援整理');
    expect(page).not.toContain('照顧備援計畫');
    expect(page).toContain('選擇替代安排成員');
    expect(page).toContain('查看等待中的邀請');
    expect(page).toContain('不會修改照顧需求');
    expect(page).toContain('新增照顧情況紀錄');
    expect(page).toContain('查看可考慮的支持方向');
  });

  it('preserves no-guarantee and non-scoring language', () => {
    const plan = render(createElement(PrototypeBackupPlanPage), '/v2/prototype/cases/demo-case/backup-plan', true);
    const structure = render(createElement(PrototypeCareStructurePage));
    const support = render(createElement(PrototypeSupportDirectionsPage));
    expect(plan).toContain('不代表實際服務一定可提供');
    expect(structure).toContain('不是風險或韌性評分');
    expect(support).toContain('不判定資格');
    expect(`${plan}${structure}${support}`).not.toMatch(/risk score|resilience score|完成百分比/i);
  });

  it('shows persisted Prototype completion notes as non-clinical information', () => {
    const state = createInitialPrototypeState();
    state.actions = state.actions.map((action) => action.id === 'action-meal-followup'
      ? { ...action, status: 'COMPLETED', completionNote: '已完成聯絡。' }
      : action);
    state.responsibilityCycles = state.responsibilityCycles.map((cycle) => cycle.actionId === 'action-meal-followup'
      ? { ...cycle, status: 'COMPLETED' }
      : cycle);
    const page = renderToStaticMarkup(createElement(MemoryRouter, null,
      createElement(PrototypeProvider, { initialState: state }, createElement(PrototypeActionsPage))));
    expect(page).toContain('完成補充');
    expect(page).toContain('不是臨床紀錄');
  });
});
