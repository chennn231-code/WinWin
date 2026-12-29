import { caseActivityForCurrentActor, visibleActionsForCurrentActor, visibleCareCircleForCurrentActor } from '../state/caseCollaborationSelectors';
import { Link } from 'react-router-dom';
import { V2_PRODUCT_DESCRIPTION } from '../data/branding';
import { canCurrentActorAccessCase } from '../state/invitationWorkspaceState';
import { usePrototype } from '../state/PrototypeProvider';

export function PrototypeCasesPage() {
  const { state } = usePrototype();
  const canOpenDemoCase = canCurrentActorAccessCase(state, 'demo-case');
  const activities = canOpenDemoCase ? caseActivityForCurrentActor(state, 'demo-case') : [];
  const members = canOpenDemoCase ? visibleCareCircleForCurrentActor(state, 'demo-case') : [];
  const actions = canOpenDemoCase ? visibleActionsForCurrentActor(state, 'demo-case').filter(action => ['PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS'].includes(action.status)) : [];
  return (
    <section className="v2-page v2-cases-page">
      <header className="v2-page-heading"><p className="eyebrow">照顧協作個案</p><h1>選擇一個展示個案</h1><p>{V2_PRODUCT_DESCRIPTION}</p><p>這裡只有虛構資料，不會連線或寫入任何照顧資料庫</p><div className="v2-inline-links"><Link className="text-button" to="/v2/prototype/register">體驗主要身分註冊</Link><Link className="text-button" to="/v2/prototype/workspace">查看我的個案工作區</Link></div></header>
      {canOpenDemoCase ? <Link className="v2-card v2-case-card" to="/v2/prototype/cases/demo-case">
        <div><span className="v2-fake-label">虛構展示個案</span><h2>林奶奶</h2><p>家庭與跨角色照顧協作流程</p></div>
        <dl><div><dt>照顧圈</dt><dd>{members.length} 位成員</dd></div><div><dt>目前可見</dt><dd>{activities.length} 筆活動</dd></div><div><dt>邀請與進行中協助</dt><dd>{actions.length} 項</dd></div><div><dt>最近更新</dt><dd>{activities[0] ? new Date(activities[0].displayTimestamp).toLocaleString('zh-TW') : '尚無可見活動'}</dd></div></dl>
        <span className="v2-link-label">開啟展示個案 →</span>
      </Link> : <section className="v2-empty-state"><h2>目前沒有可開啟的展示個案</h2><p>這裡不會顯示已失權或不存在個案的名稱與數量</p><Link className="primary-button" to="/v2/prototype/workspace">返回我的個案</Link></section>}
    </section>
  );
}
