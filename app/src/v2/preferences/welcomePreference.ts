// Presentation preference only: never persist identities, case data or health information.
export const WELCOME_PREFERENCE_KEY = 'winwin.prototype.welcome';
export const WELCOME_VERSION = 1;

export function hasSeenWelcome(): boolean {
  try {
    const raw = window.localStorage.getItem(WELCOME_PREFERENCE_KEY);
    if (!raw) return false;
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null
      && 'version' in value && value.version === WELCOME_VERSION
      && 'seen' in value && value.seen === true;
  } catch {
    return false;
  }
}

export function rememberWelcome(): void {
  try {
    window.localStorage.setItem(WELCOME_PREFERENCE_KEY, JSON.stringify({ version: WELCOME_VERSION, seen: true }));
  } catch {
    // Storage can be blocked or full; dismissing the introduction must still work.
  }
}
