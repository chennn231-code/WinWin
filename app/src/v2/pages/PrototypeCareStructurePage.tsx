import { Link, useParams } from 'react-router-dom';
import { RESPONSIBILITY_KIND_LABELS } from '../data/actionPresentation';
import { CARE_ACTIVITY_CATEGORY_LABELS, careTimeDetail } from '../data/careActivityPresentation';
import { usePrototype } from '../state/PrototypeProvider';
import { deriveCareStructure } from '../core/prototypeFactSelectors';

export function PrototypeCareStructurePage() {
  const { state } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const structure = deriveCareStructure(state, caseId);
  return <section className="v2-page">
    <header className="v2-page-heading v2-heading-actions"><div><p className="eyebrow">目前的家庭照顧安排</p><h1>誰平常負責哪些照顧需求？</h1><p>先整理平常的照顧方式，再檢查主要照顧者暫時無法照顧時會有哪些缺口。</p></div><Link className="primary-button" to={`/v2/prototype/cases/${caseId}/coverage-scenario`}>如果明天我不能照顧呢？</Link></header>
    <section className="v2-card"><h2>主要照顧者</h2>{structure.primaryCaregiver ? <><strong>{structure.primaryCaregiver.name}</strong><p>目前主要負責日常照顧安排的人。這是本次虛構資料中的明確紀錄，不是法律或臨床認定。</p></> : <p>目前尚未記錄主要照顧者。</p>}<p>目前共有 {structure.totalCareNeeds} 項已記錄的照顧需求。</p></section>
    <div className="v2-action-list">{structure.participants.map(({ member, careNeeds, formalServiceInvolvement }) => <article className="v2-card" key={member.id}><div className="v2-card-heading"><div><span className="v2-fake-label">{member.careStructureRole === 'PRIMARY_CAREGIVER' ? '主要照顧者' : member.role === 'FAMILY' ? '其他家庭成員' : '專業／服務參與者'}</span><h2>{member.name}</h2></div><strong>{careNeeds.length} 項</strong></div><p>{member.relationship}</p>{formalServiceInvolvement && <p>已記錄的正式服務參與：{formalServiceInvolvement}。這不代表目前一定有名額或可立即提供服務。</p>}<ul>{careNeeds.map((need) => <li key={need.id}><strong>{need.title}</strong>｜{CARE_ACTIVITY_CATEGORY_LABELS[need.activityCategory]}｜{RESPONSIBILITY_KIND_LABELS[need.currentResponsibilityKind]}｜{careTimeDetail(need.careTime)}</li>)}</ul>{careNeeds.length === 0 && <p>目前沒有由此成員主要負責的可見照顧需求。</p>}{careNeeds.length >= 3 && <p className="v2-scope-note">目前有 {careNeeds.length} 項照顧需求主要由{member.name}負責。這是事實整理，不是風險或韌性評分。</p>}</article>)}</div>
    {structure.unassignedCareNeeds.length > 0 && <section className="v2-card"><h2>目前負責人尚未確認</h2><ul>{structure.unassignedCareNeeds.map((need) => <li key={need.id}>{need.title}</li>)}</ul></section>}
  </section>;
}
