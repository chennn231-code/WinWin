import type { Action, Question } from './collaboration';

export function CaseSummary({ questions, actions }: {
  questions: Pick<Question, 'state'>[];
  actions: Pick<Action, 'state' | 'can_accept' | 'can_start' | 'can_complete'>[];
}) {
  const counts = [
    ['待確認問題', questions.filter(q => q.state === 'OPEN').length, 'core-questions'],
    ['我可處理的工作', actions.filter(a => a.can_accept || a.can_start || a.can_complete).length, 'core-actions'],
    ['需重新指派', actions.filter(a => a.state === 'NEEDS_REASSIGNMENT').length, 'core-actions']
  ] as const;
  return <nav aria-label="個案待辦摘要" className="case-summary">
    {counts.map(([label, count, target]) =>
      <a key={label} href={'#' + target} data-active={count > 0}><span>{label}</span><strong>{count}</strong></a>)}
  </nav>;
}

/** Newest first for display; entries whose time cannot be read stay last. */
export function newestFirst<T extends {at:string}>(events: T[]): T[] {
  const sorted = [...events].sort(compareEventTime);
  const readable = sorted.filter(event => !Number.isNaN(Date.parse(event.at)));
  return [...readable.reverse(), ...sorted.filter(event => Number.isNaN(Date.parse(event.at)))];
}

export function compareEventTime(a: {at:string}, b: {at:string}) {
  const left = Date.parse(a.at);
  const right = Date.parse(b.at);
  if (Number.isNaN(left)) return Number.isNaN(right) ? 0 : 1;
  return Number.isNaN(right) ? -1 : left - right;
}
