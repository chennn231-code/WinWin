/** Focus only a rendered target; hashes never select data or grant access. */
export function focusRouteTarget(hash: string): boolean {
  let id = '';
  try { id = decodeURIComponent(hash.replace(/^#/, '')); } catch { window.scrollTo(0, 0); return false; }
  const target = id ? document.getElementById(id) : null;
  if (!target) { window.scrollTo(0, 0); return false; }
  for (let parent = target.parentElement; parent; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
  }
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
  return true;
}
