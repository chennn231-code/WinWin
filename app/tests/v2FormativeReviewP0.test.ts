import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  ACTION_COMPLETION_EXPLANATION,
  NO_AVAILABILITY_GUARANTEE,
  PROTOTYPE_RECOVERY_CHOICES,
  RESPONSIBILITY_KIND_LABELS,
  recoveryGuidance,
  recoveryHeading,
  responsibilityStatusMessage
} from '../src/v2/data/actionPresentation';
import { ACTION_STATUS_LABELS } from '../src/v2/data/mockData';
import { PrototypeActionsPage } from '../src/v2/pages/PrototypeActionsPage';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { addCareUpdate, createInitialPrototypeState, selectDemoActor, transitionAction } from '../src/v2/state/prototypeState';

describe('first formative review P0 corrections', () => {
  it('keeps acceptance, progress, action completion and care completion semantically separate', () => {
    const selected = selectDemoActor(createInitialPrototypeState(), 'demo-case', {
      identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse'
    }, 'NURSE');
    const accepted = transitionAction(selected, 'action-skin-check', 'ACCEPTED');
    expect(accepted.actions.find((action) => action.id === 'action-skin-check')?.status).toBe('ACCEPTED');
    expect(responsibilityStatusMessage(accepted.actions[0], '陳護理師')).toContain('尚未表示照顧已完成');
    const active = transitionAction(accepted, 'action-skin-check', 'IN_PROGRESS');
    const completed = transitionAction(active, 'action-skin-check', 'COMPLETED');
    expect(completed.actions.find((action) => action.id === 'action-skin-check')?.status).toBe('COMPLETED');
    expect(ACTION_STATUS_LABELS.COMPLETED).toBe('處理事項已完成');
    expect(ACTION_COMPLETION_EXPLANATION).toContain('不一定代表實際照顧已完成');
  });

  it('stores one explicitly selected responsibility kind without inferring it from role', () => {
    const state = createInitialPrototypeState();
    const next = addCareUpdate(state, {
      caseId: 'demo-case', kind: 'ARRANGEMENT', occurredDate: '2026-08-25', occurredTime: '10:00',
      content: '請協調後續聯絡窗口', source: '虛構家屬安排',
      actor: { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' },
      actorDisplayRole: 'FAMILY', purpose: '家庭共同照顧', sharingScope: 'DIRECT_PARTICIPANTS',
      needsAction: true, responsibilityKind: 'COORDINATION',
      activityCategory: 'COORDINATION', careTime: { daypart: 'AFTERNOON', flexibility: 'FLEXIBLE' }, responseRequestedBy: '2026-08-25T17:00',
      assignee: { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' },
      assigneeDisplayRole: 'DAY_CARE', dueAt: '2026-08-27T17:00'
    }, new Date('2026-08-25T06:30:00Z'));
    expect(next.actions.at(-1)?.responsibilityKind).toBe('COORDINATION');
    expect(RESPONSIBILITY_KIND_LABELS.COORDINATION).not.toBe(RESPONSIBILITY_KIND_LABELS.CARE_EXECUTION);
    expect(responsibilityStatusMessage({ ...next.actions.at(-1)!, status: 'ACCEPTED' }, '王照服員')).toContain('不代表實際照顧者已確認');
  });

  it('requires an explicit responsibility kind when creating a follow-up action', () => {
    const state = createInitialPrototypeState();
    const next = addCareUpdate(state, {
      caseId: 'demo-case', kind: 'ARRANGEMENT', occurredDate: '2026-08-25', occurredTime: '10:00',
      content: '缺少責任類型的安排', source: '虛構家屬安排',
      actor: { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' },
      actorDisplayRole: 'FAMILY', purpose: '家庭共同照顧', sharingScope: 'DIRECT_PARTICIPANTS',
      needsAction: true,
      assignee: { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' },
      assigneeDisplayRole: 'NURSE', dueAt: '2026-08-27T17:00'
    });
    expect(next).toBe(state);
  });

  it('offers the approved recovery choices for declined, cancelled and reassignment states', () => {
    expect(recoveryHeading('DECLINED')).toBe('目前尚未找到可協助者');
    expect(recoveryHeading('NEEDS_REASSIGNMENT')).toBe('目前尚未找到可協助者');
    expect(recoveryHeading('CANCELLED')).toContain('目前尚未找到可協助者');
    expect(PROTOTYPE_RECOVERY_CHOICES.map((choice) => choice.label)).toEqual([
      '再次詢問', '改詢問其他成員', '通知主要協調者', '查看可考慮的長照／在地資源'
    ]);
    expect(recoveryGuidance('VIEW_RESOURCES')).toContain(NO_AVAILABILITY_GUARANTEE);
  });

  it('renders family-facing recovery and no-guarantee wording in the actions UI', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case/actions'] },
      createElement(PrototypeProvider, null, createElement(PrototypeActionsPage))));
    expect(html).toContain('責任類型');
    expect(html).toContain('聯絡／協調');
    expect(html).toContain('實際照顧');
    expect(html).toContain('目前尚未找到可協助者');
    expect(html).toContain('再次詢問');
    expect(html).toContain('改詢問其他成員');
    expect(html).toContain('通知主要協調者');
    expect(html).toContain('查看可考慮的長照／在地資源');
    expect(html).toContain('不代表一定能找到可協助者或取得正式服務');
    expect(html).toContain('緊急或立即安全問題');
  });
});
