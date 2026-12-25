export type CareTask = 'record' | 'question' | 'help';

export function careTask(value: string | null): CareTask {
  return value === 'question' || value === 'help' ? value : 'record';
}

export const TASK_LABELS: Record<CareTask, string> = {
  record: '記錄照顧情況', question: '提出問題', help: '請人幫忙'
};

export function caseTaskEntries(caseId: string) {
  const base = `/v2/prototype/cases/${encodeURIComponent(caseId)}`;
  return [
    { label: TASK_LABELS.record, description: '記下今天的照顧狀況與重要變化', to: `${base}/updates/new?task=record`, task: 'record' },
    { label: TASK_LABELS.question, description: '記錄想詢問的照顧問題', to: `${base}/updates/new?task=question`, task: 'question' },
    { label: TASK_LABELS.help, description: '邀請其他成員協助處理照顧事項', to: `${base}/updates/new?task=help`, task: 'help' },
    { label: '查看協助進度', description: '查看已建立的協助事項目前處理到哪裡', to: `${base}/actions`, task: 'progress' }
  ];
}
