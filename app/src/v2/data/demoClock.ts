/** Single in-memory canonical clock for the demo-case fixture. Not production time. */
export const CANONICAL_DEMO_NOW = '2026-09-18T12:00:00+08:00';

export function canonicalDemoActivityTimestamp(sequence: number) {
  return new Date(Date.parse(CANONICAL_DEMO_NOW) + sequence * 60_000).toISOString();
}

/** Fresh Date per call: consumers cannot mutate the shared authorization clock. */
export function demoAuthorizationNow() {
  return new Date(CANONICAL_DEMO_NOW);
}

/** Suggestions only: recipients still confirm arrangements, not a service promise. */
export function demoCareUpdateDefaults(now = demoAuthorizationNow()) {
  const local = new Date(now.getTime() + 8 * 3600_000);
  const date = local.toISOString().slice(0, 10);
  const nextWeekday = (value: Date) => {
    const next = new Date(value);
    do { next.setUTCDate(next.getUTCDate() + 1); } while ([0, 6].includes(next.getUTCDay()));
    return next;
  };
  const reply = nextWeekday(local);
  const finish = nextWeekday(reply);
  return { occurredDate: date, occurredTime: local.toISOString().slice(11, 16), responseRequestedBy: `${reply.toISOString().slice(0, 10)}T17:00`, dueAt: `${finish.toISOString().slice(0, 10)}T17:00` };
}
