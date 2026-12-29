import { operationFeedback } from '../data/uxCopy';
import { Link, useParams } from 'react-router-dom';
import { TimelineCard } from '../components/TimelineCard';
import { usePrototype } from '../state/PrototypeProvider';
import { caseActivityForCurrentActor, currentActorCanViewAction } from '../state/caseCollaborationSelectors';

export function PrototypeTimelinePage() {
  const { state, clearSuccess } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const workspaceCase = state.workspaceCases.find((item) => item.id === caseId);
  const entries = caseActivityForCurrentActor(state, caseId);
  return (
    <section className="v2-page v2-timeline-page">
      <header className="v2-page-heading v2-heading-actions"><div><p className="eyebrow">{workspaceCase?.displayName}｜虛構展示個案</p><h1>照顧動態</h1><p>依時間查看近況、處理紀錄與後續回應。</p></div><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/updates/new?task=record&returnTo=timeline`}>記錄照顧情況</Link></header>
      {state.successMessage && <div className="v2-toast" role="status"><span>{operationFeedback(state.successMessage)}</span><button type="button" onClick={clearSuccess}>關閉提示</button></div>}
      <p className="v2-scope-note">目前只顯示這個模擬角色依單一分享路徑可見的虛構紀錄，不顯示被隱藏資料的數量</p>
      <div className="v2-timeline">{entries.map((entry) => <TimelineCard entry={entry} linkedActionVisible={state.actions.some(action => action.id === entry.linkedActionId && action.caseId === caseId && currentActorCanViewAction(state, action))} key={entry.id} />)}</div>
      {entries.length === 0 && <section className="v2-empty-state"><h2>目前沒有可見的個案活動</h2><p>這不代表沒有其他資料；此頁只顯示目前授權範圍內的內容。</p></section>}
    </section>
  );
}
