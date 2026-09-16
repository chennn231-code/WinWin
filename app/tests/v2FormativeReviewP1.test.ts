import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  CARE_ACTIVITY_CATEGORY_LABELS,
  CARE_ACTIVITY_CLASSIFICATION_NOTE,
  DAYPART_LABELS,
  careTimeDetail
} from '../src/v2/data/careActivityPresentation';
import { PrototypeActionsPage } from '../src/v2/pages/PrototypeActionsPage';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { addCareUpdate, createInitialPrototypeState } from '../src/v2/state/prototypeState';

function actionInput() {
  return {
    caseId: 'demo-case', kind: 'ARRANGEMENT' as const, occurredDate: '2026-08-25', occurredTime: '09:00',
    content: '請協助安排回診交通', source: '虛構家屬安排',
    actor: { identityId: 'demo-identity-family', membershipId: 'demo-membership-family' },
    actorDisplayRole: 'FAMILY' as const, purpose: '家庭共同照顧', sharingScope: 'DIRECT_PARTICIPANTS' as const,
    needsAction: true, responsibilityKind: 'COORDINATION' as const, activityCategory: 'MEDICAL_VISIT' as const,
    careTime: { daypart: 'MORNING' as const, exactTime: '08:00', flexibility: 'FIXED' as const },
    responseRequestedBy: '2026-08-25T17:00',
    assignee: { identityId: 'demo-identity-day-care', membershipId: 'demo-membership-day-care' },
    assigneeDisplayRole: 'DAY_CARE' as const, dueAt: '2026-08-28T08:00'
  };
}

describe('first formative review P1 corrections', () => {
  it('stores waiting target timing separately from the care/action due time without accepting or reassigning', () => {
    const state = createInitialPrototypeState();
    const next = addCareUpdate(state, actionInput(), new Date('2026-08-25T06:30:00Z'));
    const action = next.actions.at(-1)!;
    expect(action.requestedAt).toBe('2026-08-25T06:30:00.000Z');
    expect(action.responseRequestedBy).toBe('2026-08-25T17:00');
    expect(action.dueAt).toBe('2026-08-28T08:00');
    expect(action.responseRequestedBy).not.toBe(action.dueAt);
    expect(action.status).toBe('PENDING_ACCEPTANCE');
    expect(next.responsibilityCycles.at(-1)?.status).toBe('ASSIGNED');
    expect(next.actions.filter((item) => item.id !== action.id)).toEqual(state.actions);
  });

  it('represents daypart with optional exact time or optional raw time window', () => {
    expect(DAYPART_LABELS).toEqual({ MORNING: '早晨', NOON: '中午', AFTERNOON: '下午', EVENING: '晚上', NIGHT: '夜間' });
    expect(careTimeDetail({ daypart: 'MORNING' })).toBe('早晨');
    expect(careTimeDetail({ daypart: 'MORNING', exactTime: '08:00' })).toBe('早晨 08:00');
    expect(careTimeDetail({ daypart: 'EVENING', timeWindow: { start: '18:00', end: '20:00' } })).toBe('晚上 18:00–20:00');
    expect(careTimeDetail({ daypart: 'NIGHT', timeWindow: { start: '22:00', end: '02:00' } })).toBe('夜間 22:00–02:00');
    expect(careTimeDetail({ daypart: 'MORNING', exactTime: '08:00', timeWindow: { start: '08:00', end: '09:00' } })).toBeNull();
  });

  it('does not infer time precision or responsibility from the family-facing category', () => {
    const state = createInitialPrototypeState();
    const flexible = addCareUpdate(state, {
      ...actionInput(), activityCategory: 'MEDICAL_VISIT', responsibilityKind: 'COORDINATION',
      careTime: { daypart: 'MORNING', flexibility: 'FLEXIBLE' }
    }, new Date('2026-08-25T06:30:00Z'));
    expect(flexible.actions.at(-1)).toMatchObject({
      activityCategory: 'MEDICAL_VISIT', responsibilityKind: 'COORDINATION',
      careTime: { daypart: 'MORNING', flexibility: 'FLEXIBLE' }
    });
    expect(flexible.actions.at(-1)?.careTime?.exactTime).toBeUndefined();
  });

  it('maps all approved categories to family-facing language without requiring ADL/IADL', () => {
    expect(Object.values(CARE_ACTIVITY_CATEGORY_LABELS)).toEqual([
      '日常生活照顧', '飲食', '用藥相關協助／提醒', '家務', '陪伴', '外出／交通', '就醫', '聯繫／協調', '臨時協助'
    ]);
    expect(Object.values(CARE_ACTIVITY_CATEGORY_LABELS).join(' ')).not.toMatch(/\bADL\b|\bIADL\b/);
    expect(CARE_ACTIVITY_CLASSIFICATION_NOTE).toContain('不是長照資格');
  });

  it('keeps existing actions without P1 metadata representable', () => {
    const existing = { ...createInitialPrototypeState().actions[0], activityCategory: undefined, careTime: undefined, requestedAt: undefined, responseRequestedBy: undefined };
    expect(existing.title).toBeTruthy();
    expect(careTimeDetail(existing.careTime)).toBeNull();
  });

  it('renders waiting target, separate times, category and care-time explanation', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case/actions'] },
      createElement(PrototypeProvider, null, createElement(PrototypeActionsPage))));
    expect(html).toContain('等待回覆：陳護理師');
    expect(html).toContain('詢問時間');
    expect(html).toContain('希望回覆時間');
    expect(html).toContain('希望回覆時間不是照顧時間，也不是處理事項期限');
    expect(html).toContain('等待回覆不代表對方已接受');
    expect(html).toContain('日常生活照顧');
    expect(html).toContain('下午 15:00–17:00');
  });
});
