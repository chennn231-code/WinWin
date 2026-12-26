import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { hasSeenWelcome, rememberWelcome, WELCOME_PREFERENCE_KEY, WELCOME_VERSION } from '../src/v2/preferences/welcomePreference';
import { PrototypeWelcome } from '../src/v2/components/PrototypeWelcome';
import { PrototypeLandingPage } from '../src/v2/pages/PrototypeLandingPage';
import { PrototypeProvider } from '../src/v2/state/PrototypeProvider';
import { PURPOSE_EXPLANATION, DIRECT_PARTICIPANTS_EXPLANATION, UX_ACTION_STATUS_LABELS, UX_SHARING_SCOPE_LABELS, operationFeedback } from '../src/v2/data/uxCopy';
import { createInitialPrototypeState } from '../src/v2/state/prototypeState';

let storage: Map<string, string>;
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('window', { localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value)
  } });
});
afterEach(() => vi.unstubAllGlobals());
function landing() {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(PrototypeProvider, null, createElement(PrototypeLandingPage))));
}
function buttons(node: ReactNode): ReactElement<{ children?: ReactNode; onClick?: () => void }>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) return [];
  return [...(node.type === 'button' ? [node] : []), ...buttons(node.props.children)];
}
describe('welcome preference and usable introduction', () => {
  it('shows first visit introduction without writing a preference before a choice', () => {
    expect(hasSeenWelcome()).toBe(false);
    const html = landing();
    expect(html).toContain('第一次使用 WinWin');
    for (const text of ['開始使用 WinWin', '了解更多', '略過']) expect(html).toContain(text);
    expect(storage.size).toBe(0);
  });
  it('persists only version and seen state, then offers reopening instead of forcing another introduction', () => {
    const before = structuredClone(createInitialPrototypeState());
    rememberWelcome();
    expect([...storage.keys()]).toEqual([WELCOME_PREFERENCE_KEY]);
    expect(JSON.parse(storage.get(WELCOME_PREFERENCE_KEY)!)).toEqual({ version: WELCOME_VERSION, seen: true });
    expect(hasSeenWelcome()).toBe(true);
    const html = landing();
    expect(html).not.toContain('id="welcome-heading"');
    expect(html).toContain('重新查看 WinWin 介紹');
    expect(createInitialPrototypeState()).toEqual(before);
  });
  it.each(['invalid', 'null', '[]', '{"seen":true,"version":0}', '{"seen":false,"version":1}'])('unrecognized preference %s does not hide the introduction', value => {
    storage.set(WELCOME_PREFERENCE_KEY, value);
    expect(hasSeenWelcome()).toBe(false);
    expect(landing()).toContain('id="welcome-heading"');
  });
  it('denied storage reads and writes cannot block usage', () => {
    vi.stubGlobal('window', { get localStorage() { throw new Error('storage blocked'); } });
    expect(hasSeenWelcome()).toBe(false);
    expect(() => rememberWelcome()).not.toThrow();
    expect(landing()).toContain('體驗展示個案');
  });
  it('full storage does not block dismissal', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => { throw new Error('quota'); } } });
    expect(() => rememberWelcome()).not.toThrow();
  });
  it('works without a browser window', () => {
    vi.stubGlobal('window', undefined);
    expect(hasSeenWelcome()).toBe(false); expect(() => rememberWelcome()).not.toThrow();
  });
  it('start and skip invoke different explicit actions and more information is a native disclosure', () => {
    const start = vi.fn(); const skip = vi.fn();
    const node = PrototypeWelcome({ onStart: start, onSkip: skip });
    const controls = buttons(node);
    controls.find(b => b.props.children === '略過')!.props.onClick!();
    expect(skip).toHaveBeenCalledOnce(); expect(start).not.toHaveBeenCalled();
    controls.find(b => b.props.children === '開始使用 WinWin')!.props.onClick!();
    expect(start).toHaveBeenCalledOnce();
    const html = renderToStaticMarkup(node);
    expect(html).toContain('<details'); expect(html).toContain('目前尚未提供獨立回覆與分流');
    expect(html).toContain('對方接受後才算接手');
  });
});
describe('plain labels preserve domain distinctions', () => {
  it('purpose is still a data-use restriction rather than an identity label', () => {
    expect(PURPOSE_EXPLANATION).toContain('授權允許的資料用途');
    expect(PURPOSE_EXPLANATION).toContain('與使用身分不同');
    expect(DIRECT_PARTICIPANTS_EXPLANATION).toContain('不會自動授予閱讀權限');
    expect(Object.keys(UX_SHARING_SCOPE_LABELS).sort()).toEqual(['AUTHOR_ONLY', 'DIRECT_PARTICIPANTS', 'FAMILY_ONLY', 'SHARED_CARE']);
  });
  it('pending, acceptance and completion have distinct labels', () => {
    expect(UX_ACTION_STATUS_LABELS.PENDING_ACCEPTANCE).toBe('等待對方接手');
    expect(UX_ACTION_STATUS_LABELS.ACCEPTED).toBe('已接受協助');
    expect(UX_ACTION_STATUS_LABELS.COMPLETED).toBe('協助事項已完成');
    expect(UX_ACTION_STATUS_LABELS.NEEDS_REASSIGNMENT).toBe('需要重新邀請接手');
  });
  it('receipt presentation retains the wait for acceptance and explicit question follow-up', () => {
    expect(operationFeedback('已記錄並送出協助邀請，仍需等待對方接受')).toBe('協助邀請已建立，等待對方接受');
    expect(operationFeedback('處理事項已完成；這不一定代表實際照顧已完成，問題也需另外確認。')).toContain('仍需另外確認');
    expect(operationFeedback('已記錄問題，尚未通知或指定回覆者')).toContain('尚未通知或指定回覆者');
    expect(operationFeedback('目前無法送出')).toBe('目前無法送出');
  });
});
