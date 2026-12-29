import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { caseTaskEntries, careTask } from '../src/v2/data/taskEntryPresentation';
import { taskReturnPath } from '../src/v2/navigation/taskReturnContext';
import { PrototypeCaseHomePage } from '../src/v2/pages/PrototypeCaseHomePage';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { createInitialPrototypeState } from '../src/v2/state/prototypeState';
import { TimelineCard } from '../src/v2/components/TimelineCard';
import { caseActivityForCurrentActor } from '../src/v2/state/caseCollaborationSelectors';

describe('Slice 1 task destinations', () => {
  it('uses four real existing destinations in the selected case', () => {
    expect(caseTaskEntries('demo-case').map((entry) => [entry.label, entry.to])).toEqual([
      ['記錄照顧情況', '/v2/prototype/cases/demo-case/updates/new?task=record'],
      ['提出問題', '/v2/prototype/cases/demo-case/updates/new?task=question'],
      ['請人幫忙', '/v2/prototype/cases/demo-case/updates/new?task=help'],
      ['查看協助進度', '/v2/prototype/cases/demo-case/actions']
    ]);
  });
  it('does not treat an arbitrary task query as a new feature', () => {
    expect(careTask('unknown')).toBe('record');
    expect(careTask(null)).toBe('record');
  });
  it.each(['https://evil.invalid', '//evil.invalid', '../other-case', 'javascript:alert(1)', '/v2/prototype/cases/other/actions', null])('limits return target %s to the current case', (requested) => {
    expect(taskReturnPath('demo-case', requested)).toBe('/v2/prototype/cases/demo-case');
  });
  it('supports returning to the invoking task without browser history', () => {
    expect(taskReturnPath('demo-case', 'actions')).toBe('/v2/prototype/cases/demo-case/actions');
    expect(taskReturnPath('demo-case', 'timeline')).toBe('/v2/prototype/cases/demo-case/timeline');
  });
  it('renders the task homepage and retains a separate competition entry', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case'] },
      createElement(PrototypeProvider, null, createElement(Routes, null,
        createElement(Route, { path: '/v2/prototype/cases/:caseId', element: createElement(PrototypeCaseHomePage) })))));
    for (const text of ['今天想先處理什麼呢？', '記錄照顧情況', '提出問題', '請人幫忙', '查看協助進度', '競賽情境展示', '有權查看的成員可以自願回覆']) expect(html).toContain(text);
    expect(html).toContain('/coverage-scenario');
  });
  it('does not expose creation links without a complete create path', () => {
    const state = createInitialPrototypeState();
    state.roleGrants = state.roleGrants.map((grant) => ({ ...grant, capabilities: ['RECORD_VIEW'] }));
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/v2/prototype/cases/demo-case'] },
      createElement(PrototypeProvider, { initialState: state }, createElement(Routes, null,
        createElement(Route, { path: '/v2/prototype/cases/:caseId', element: createElement(PrototypeCaseHomePage) })))));
    expect(html).not.toContain('updates/new?task=');
    expect(html).toContain('目前使用身分沒有這項操作權限');
  });
  it('does not send an unlinked question to an empty Action anchor', () => {
    const entry = caseActivityForCurrentActor(createInitialPrototypeState(), 'demo-case').find((item) => item.linkedQuestionId)!;
    const html = renderToStaticMarkup(createElement(MemoryRouter, null,
      createElement(TimelineCard, { entry: { ...entry, linkedActionId: undefined, linkedActionStatus: undefined } })));
    expect(html).toContain(`/questions#question-${entry.linkedQuestionId}`);
    expect(html).not.toContain('/actions#question-');
  });
});
