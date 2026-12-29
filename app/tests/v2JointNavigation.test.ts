// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoCareUpdateDefaults } from '../src/v2/data/demoClock';
import { focusRouteTarget } from '../src/v2/navigation/focusRouteTarget';
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });
describe('agreed invitation date suggestions', () => {
  it('uses Taipei demo time and suggests future weekdays across a weekend', () => {
    expect(demoCareUpdateDefaults(new Date('2026-09-18T04:00:00Z'))).toEqual({ occurredDate: '2026-09-18', occurredTime: '12:00', responseRequestedBy: '2026-09-21T17:00', dueAt: '2026-09-22T17:00' });
  });
  it('handles month boundaries without relying on the device timezone', () => {
    const dates = demoCareUpdateDefaults(new Date('2026-09-30T23:00:00-07:00'));
    expect(dates.occurredDate).toBe('2026-10-01');
    expect(dates.responseRequestedBy).toBe('2026-10-02T17:00');
    expect(dates.dueAt).toBe('2026-10-05T17:00');
  });
});
describe('rendered hash navigation', () => {
  it('opens the target disclosure, moves focus and scrolls to it instead of the page top', () => {
    const scrollTop = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    document.body.innerHTML = '<details><summary>詳情</summary><section id="question-測試">已授權問題</section></details>';
    const target = document.getElementById('question-測試')!;
    const scroll = vi.fn();target.scrollIntoView = scroll;
    expect(focusRouteTarget('#question-%E6%B8%AC%E8%A9%A6')).toBe(true);
    expect(document.querySelector('details')!.open).toBe(true);
    expect(document.activeElement).toBe(target);
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollTop).not.toHaveBeenCalled();
  });
  it.each(['', '#missing', '#%E0%A4%A'])('safely returns to top for an absent or malformed hash %s', hash => {
    const scrollTop = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    expect(focusRouteTarget(hash)).toBe(false);
    expect(scrollTop).toHaveBeenCalledWith(0, 0);
  });
});
