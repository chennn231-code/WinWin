/** Single in-memory canonical clock for the demo-case fixture. Not production time. */
export const CANONICAL_DEMO_NOW = '2026-09-18T12:00:00+08:00';

export function canonicalDemoActivityTimestamp(sequence: number) {
  return new Date(Date.parse(CANONICAL_DEMO_NOW) + sequence * 60_000).toISOString();
}

/** Fresh Date per call: consumers cannot mutate the shared authorization clock. */
export function demoAuthorizationNow() {
  return new Date(CANONICAL_DEMO_NOW);
}
