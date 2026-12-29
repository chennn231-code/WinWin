import { usePrototype } from '../state/PrototypeProvider';
import { currentActorCanViewAction } from '../state/caseCollaborationSelectors';
import { UX_ACTION_STATUS_LABELS, UX_SHARING_SCOPE_LABELS } from '../data/uxCopy';
import { Link } from 'react-router-dom';
import { DEMO_ROLE_LABELS, QUESTION_STATUS_LABELS } from '../data/mockData';
import type { CaseActivityItem } from '../types/prototype';
import { StatusPill } from './PrototypeShell';

const sourceLabels = { TIMELINE_ENTRY: '照顧變化', PROFESSIONAL_RECORD: '專業照顧紀錄', ACTION: '處理事項', CARE_CONTINUITY_EVENT: '照顧連續性分析' } as const;

function formatTime(value: string) {
  return new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Taipei' }).format(new Date(value));
}

export function TimelineCard({ entry }: { entry: CaseActivityItem }) {
  const { state } = usePrototype();
  const linkedActionVisible = state.actions.some(action => action.id === entry.linkedActionId && action.caseId === entry.caseId && currentActorCanViewAction(state, action));
  return (
    <article className="v2-card v2-timeline-card">
      <div className="v2-card-heading">
        <div><StatusPill tone="active">{sourceLabels[entry.sourceType]}</StatusPill><h2>{entry.summary}</h2></div>
      </div>
      <p className="v2-timeline-byline">{formatTime(entry.displayTimestamp)} · {entry.actorLabel}</p>
      <details className="v2-action-details"><summary>來源與分享範圍</summary><dl className="v2-meta-grid">
        <div><dt>活動時間</dt><dd>{formatTime(entry.displayTimestamp)}</dd></div>
        <div><dt>執行者</dt><dd>{entry.actorLabel}（{DEMO_ROLE_LABELS[entry.actorDisplayRole]}）</dd></div>
        <div><dt>來源類型</dt><dd>{sourceLabels[entry.sourceType]}</dd></div>
        <div><dt>來源資訊</dt><dd>{entry.sourceLabel}</dd></div>
        <div><dt>誰可以查看</dt><dd>{UX_SHARING_SCOPE_LABELS[entry.sharingScope]}</dd></div>
      </dl></details>
      {(entry.linkedQuestionId || entry.linkedActionId) && <div className="v2-timeline-links">
        {entry.linkedQuestionId && entry.linkedQuestionStatus && <div><span>相關問題：<strong>{QUESTION_STATUS_LABELS[entry.linkedQuestionStatus]}</strong></span>{linkedActionVisible ? <Link className="text-button" to={`/v2/prototype/cases/${entry.caseId}/actions#question-${entry.linkedQuestionId}`}>查看相關問題與事項</Link> : <small>原始問題已記錄，獨立回覆與分流尚未提供</small>}</div>}
        {linkedActionVisible && entry.linkedActionStatus && <div><span>處理事項：<strong>{UX_ACTION_STATUS_LABELS[entry.linkedActionStatus]}</strong></span><Link className="text-button" to={`/v2/prototype/cases/${entry.caseId}/actions#action-${entry.linkedActionId}`}>查看處理事項</Link></div>}
      </div>}
    </article>
  );
}
