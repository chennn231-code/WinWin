// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it } from 'vitest';
import { PrototypeProvider, usePrototype } from '../src/v2/state/PrototypeProvider';
import { ServiceHoursPanel } from '../src/v2/components/ServiceHoursPanel';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import { serviceHoursKey } from '../src/v2/workload/serviceProtection';
import type { PrototypeState } from '../src/v2/types/prototype';
const nurse = { identityId: 'demo-identity-nurse', membershipId: 'demo-membership-nurse' };
let root: Root, host: HTMLDivElement, observed: PrototypeState;
function Probe() { observed = usePrototype().state; return <ServiceHoursPanel caseId="demo-case" />; }
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent === label)!;
async function render(paused = false) {
  let state = selectDemoActor(createInitialPrototypeState(), 'demo-case', nurse, 'NURSE');
  if (paused) state = { ...state, serviceHours: { [serviceHoursKey('demo-case', nurse)]: { days: [1,2,3,4,5], start: '09:00', end: '17:00', paused: true } } };
  await act(async () => root.render(<PrototypeProvider initialState={state}><Probe /></PrototypeProvider>));
  await act(async () => host.querySelector('summary')!.click());
}
beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
it('changing a preset preserves vacation pause and reports a saved result outside the closed editor', async () => {
  await render(true);
  const before = observed!.actions;
  await act(async () => button('平日 13:00–21:00').click());
  expect(button('平日 13:00–21:00').getAttribute('aria-pressed')).toBe('true');
  expect(host.querySelector<HTMLInputElement>('input[type=checkbox]:last-of-type')).not.toBeNull();
  await act(async () => button('保存服務時段').click());
  const schedule = observed!.serviceHours![serviceHoursKey('demo-case', nurse)];
  expect(schedule).toEqual({ days: [1,2,3,4,5], start: '13:00', end: '21:00', paused: true });
  expect(observed!.actions).toBe(before);
  expect(host.querySelector('details')!.open).toBe(false);
  const result = host.querySelector('[role=status]')!;
  expect(result.closest('details')).toBeNull();
  expect(document.activeElement).toBe(result);
  expect(host.textContent).toContain('提醒已暫停');
});
it('invalid empty service days keep the editor open and focus a corrective message', async () => {
  await render();
  for (const box of host.querySelectorAll<HTMLInputElement>('fieldset input[type=checkbox]:checked')) await act(async () => box.click());
  await act(async () => button('保存服務時段').click());
  expect(observed!.serviceHours).toBeUndefined();
  expect(host.querySelector('details')!.open).toBe(true);
  expect(document.activeElement).toBe(host.querySelector('[role=alert]'));
  expect(host.querySelector('[role=alert]')?.textContent).toContain('請至少選一天');
});
