/** Return only to known destinations in the current case, never browser history or an arbitrary URL. */
export function taskReturnPath(caseId: string, requested: string | null) {
  const base = `/v2/prototype/cases/${encodeURIComponent(caseId)}`;
  return requested === 'actions' || requested === 'timeline' || requested === 'questions' ? `${base}/${requested}` : base;
}
