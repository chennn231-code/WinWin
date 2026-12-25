/** Display persisted followup facts without deriving a question outcome from an Action. */
export function questionFollowupLabel(followup: Readonly<{
  state?: string | null;
  outcome_kind?: string | null;
}>): string {
  const { state, outcome_kind: outcome } = followup;
  if (state === 'OPEN') {
    if (outcome === 'REFERRAL') return '安排轉介（仍待確認）';
    if (outcome === 'NEW_ACTION') return '需要新工作（仍待確認）';
    if (outcome === 'RESOLVED') return '狀態尚未確認';
    return '待確認';
  }
  if (state === 'RESOLVED' && (outcome == null || outcome === 'RESOLVED')) {
    return '已確認解決';
  }
  return '狀態尚未確認';
}
