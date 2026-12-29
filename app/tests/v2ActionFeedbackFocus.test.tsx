// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { PrototypeShell } from '../src/v2/components/PrototypeShell';
import { PrototypeActionsPage } from '../src/v2/pages/PrototypeActionsPage';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
let root: Root, host: HTMLDivElement;
const scrollDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());host.remove();vi.restoreAllMocks();
  if (scrollDescriptor) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scrollDescriptor); else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
});
async function render() {
  const state = selectDemoActor(createInitialPrototypeState(), 'demo-case', { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' }, 'NURSE');
  state.successMessage = '先前已完成的操作提示';
  await act(async () => root.render(<MemoryRouter initialEntries={['/v2/prototype/cases/demo-case/actions#question-skin-question']}><PrototypeProvider initialState={state}><Routes><Route path="/v2/prototype" element={<PrototypeShell />}><Route path="cases/:caseId/actions" element={<PrototypeActionsPage />} /></Route></Routes></PrototypeProvider></MemoryRouter>));
}
it('old feedback does not steal focus from a linked question when entering the work page', async () => {
  await render();
  expect(document.activeElement?.id).toBe('question-skin-question');
  expect(host.querySelector('#question-skin-question')?.closest('details')?.open).toBe(true);
});
it('a new decline still focuses its result even when entering the page with a hash', async () => {
  await render();
  const card = host.querySelector('#action-action-skin-check')!;
  const decline = [...card.querySelectorAll('button')].find(button => button.textContent === '這次沒辦法')!;
  await act(async () => decline.click());
  expect(document.activeElement?.id).toBe('action-feedback-global');
  expect(document.activeElement?.textContent).toContain('已回覆這次沒辦法');
});

it('every consecutive decline focuses a fresh result even when its message is identical', async () => {
  await render();
  for (const actionId of ['action-skin-check', 'timeline-daily-toileting', 'backup-timeline-daily-toileting']) {
    const card = host.querySelector(`#action-${actionId}`)!;
    const decline = [...card.querySelectorAll('button')].find(button => button.textContent === '這次沒辦法')!;
    expect(decline).toBeDefined();
    const previousScrolls = vi.mocked(HTMLElement.prototype.scrollIntoView).mock.calls.length;
    await act(async () => { decline.focus(); decline.click(); });
    expect(document.activeElement?.id).toBe('action-feedback-global');
    expect(document.activeElement?.textContent).toContain('已回覆這次沒辦法');
    expect(vi.mocked(HTMLElement.prototype.scrollIntoView).mock.calls.length).toBeGreaterThan(previousScrolls);
  }
});
