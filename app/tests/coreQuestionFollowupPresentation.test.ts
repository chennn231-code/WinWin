import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseData, Followup } from '../src/core-mvp/collaboration';
import { CollaborationWorkspace } from '../src/core-mvp/CollaborationWorkspace';

const view = vi.hoisted(() => ({ detail: undefined as unknown, slot: 0 }));
// Supply an already-loaded synthetic case while retaining React's real SSR renderer.
// Effects and event handlers do not execute during SSR; all RPC exports are mocked.
vi.mock('react', async load => {
  const actual = await load<typeof import('react')>();
  return { ...actual, useState<T>(initial: T | (() => T)) {
    const slot = ++view.slot;
    return actual.useState<T>((slot === 2 ? view.detail : slot === 3 ? false : initial) as T | (() => T));
  } };
});
vi.mock('../src/core-mvp/collaboration', () => ({
  coreRpc: vi.fn(() => { throw new Error('No backend calls permitted in presentation tests'); }),
  commandKey: vi.fn(),
  collaborationError: vi.fn(),
}));
import { coreRpc, commandKey } from '../src/core-mvp/collaboration';

const cases = [
  { name: 'referral remains pending', state: 'OPEN', outcome: 'REFERRAL', label: '安排轉介（仍待確認）' },
  { name: 'new action is an arrangement, not a created or completed action', state: 'OPEN', outcome: 'NEW_ACTION', label: '需要新工作（仍待確認）' },
  { name: 'monitoring remains pending', state: 'OPEN', outcome: 'MONITOR', label: '待確認' },
  { name: 'resolved confirmation', state: 'RESOLVED', outcome: 'RESOLVED', label: '已確認解決' },
  { name: 'legacy open event without outcome', state: 'OPEN', outcome: undefined, label: '待確認' },
  { name: 'legacy resolved event without outcome', state: 'RESOLVED', outcome: undefined, label: '已確認解決' },
  { name: 'unrecognized outcome preserves only known pending state', state: 'OPEN', outcome: 'FUTURE_OUTCOME', label: '待確認' },
  { name: 'unrecognized outcome cannot invent a resolution', state: 'RESOLVED', outcome: 'FUTURE_OUTCOME', label: '狀態尚未確認' },
  { name: 'inconsistent referral and resolved state', state: 'RESOLVED', outcome: 'REFERRAL', label: '狀態尚未確認' },
  { name: 'inconsistent resolved outcome and open state', state: 'OPEN', outcome: 'RESOLVED', label: '狀態尚未確認' },
  { name: 'unknown state does not inherit an action completion', state: 'COMPLETED', outcome: 'RESOLVED', label: '狀態尚未確認' },
  { name: 'missing state does not imply resolution', state: undefined, outcome: 'RESOLVED', label: '狀態尚未確認' },
];

function renderCase(state: string | undefined, outcome: string | undefined) {
  const followup = { state, outcome_kind: outcome, note: '合成後續說明 <script>not executable</script>',
    actor_display_name: '合成協作者', row_version: 2, occurred_at: '2026-12-13T00:00:00Z' } as Followup;
  const detail: CaseData = { label: '合成個案', can_publish: false, can_ask: false, can_resolve: false,
    can_invite: false, updates: [], invitations: [],
    questions: [{ question_id: 'synthetic-question', source_version_id: 'synthetic-update', title: '合成待確認問題',
      state: 'OPEN', row_version: 2, created_at: '2026-12-12T23:00:00Z', followups: [followup] }],
    actions: [{ action_id: 'synthetic-action', cycle_id: 'synthetic-cycle', title: '合成已完成工作', state: 'COMPLETED',
      row_version: 4, can_accept: false, can_start: false, can_complete: false, assignee_display_name: '合成承接者',
      question_id: 'synthetic-question', result_note: '工作已完成，問題另行確認', history: [], candidates: [] }],
  };
  const before = JSON.stringify(detail);
  view.detail = detail; view.slot = 0;
  const html = renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(CollaborationWorkspace, { identityId: 'synthetic-identity', caseId: 'synthetic-case' })));
  expect(JSON.stringify(detail)).toBe(before);
  const question = html.match(/<section id="core-questions">([\s\S]*?)<\/section>/)?.[1];
  const timeline = html.match(/<section id="core-timeline">([\s\S]*?)<\/section>/)?.[1];
  expect(question).toBeDefined(); expect(timeline).toBeDefined();
  return { html, question: question!, timeline: timeline! };
}

beforeEach(() => { vi.clearAllMocks(); });

describe('Core followup labels in the real question card and timeline', () => {
  it.each(cases)('$name', ({ state, outcome, label }) => {
    const { html, question, timeline } = renderCase(state, outcome);
    expect(question).toContain(`合成協作者 · ${label}：合成後續說明 &lt;script&gt;not executable&lt;/script&gt;</p>`);
    expect(timeline).toContain(`問題${label}：`);
    for (const fragment of [question, timeline]) {
      expect(fragment).toContain('合成後續說明 &lt;script&gt;not executable&lt;/script&gt;');
      expect(fragment).not.toContain('<script>');
      expect(fragment).not.toContain('undefined');
      if (label !== '已確認解決') expect(fragment).not.toContain('已確認解決');
    }
    expect(question).toContain('合成協作者');
    expect(timeline).toContain('<time>');
    expect(html).toContain('工作完成後，仍須另行確認問題是否解決。');
    expect(question).not.toContain('保存問題確認'); // No authorization expansion for a read-only viewer.
    expect(coreRpc).not.toHaveBeenCalled();
    expect(commandKey).not.toHaveBeenCalled();
  });
});
