import { Link, useParams } from 'react-router-dom';

export function PrototypeSupportDirectionsPage() {
  const { caseId = 'demo-case' } = useParams();
  return <section className="v2-page"><header className="v2-page-heading"><p className="eyebrow">支持方向資訊</p><h1>可以再詢問哪些照顧支持方向？</h1><p>當家庭成員暫時無法承接時，可向所在地的正式窗口了解喘息、居家、日間或短期照顧等支持方向。</p></header><div className="v2-action-list">{['喘息支持方向', '居家照顧支持方向', '日間照顧支持方向', '短期照顧／住宿式支持方向'].map((title) => <article className="v2-card" key={title}><h2>{title}</h2><p>可向所在地政府公開的長期照顧諮詢窗口了解適用條件、申請方式與當地資訊。</p></article>)}</div><section className="v2-governance-note"><h2>使用前請留意</h2><p>本頁只提供一般資訊方向，不判定資格、不列出即時服務單位，也不保證名額、核准或可用時間。正式發布前，政策名稱與聯絡資訊仍需依可信官方來源複核。</p></section><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/backup-plan`}>返回本次中斷情境的備援整理</Link></section>;
}
