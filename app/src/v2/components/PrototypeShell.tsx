import { focusRouteTarget } from '../navigation/focusRouteTarget';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BASE_DOCUMENT_TITLE, V2_DOCUMENT_TITLE, V2_PRODUCT_LOGO, V2_PRODUCT_LOGO_ALT, V2_PRODUCT_LOGO_HEIGHT, V2_PRODUCT_LOGO_WIDTH, V2_PROTOTYPE_NOTICE } from '../data/branding';
import { DEMO_ROLE_LABELS, IDENTITY_TYPE_LABELS, VERIFICATION_STATUS_LABELS } from '../data/mockData';
import { usePrototype } from '../state/PrototypeProvider';
import { canCurrentActorAccessCase, canViewInvitationPreview } from '../state/invitationWorkspaceState';
import { currentCaseActorContext } from '../state/caseCollaborationSelectors';
import { demoActorPreviewMembers } from '../state/prototypeState';

export function shouldShowAccountSummary(pathname: string) {
  return !pathname.startsWith('/v2/prototype/register') || pathname.endsWith('/complete');
}

export function PrototypeShell() {
  const { state, selectActor, clearSuccess } = usePrototype();
  const location = useLocation();
  const rolePanel=useRef<HTMLDetailsElement>(null);
  const caseId = location.pathname.match(/^\/v2\/prototype\/cases\/([^/]+)/)?.[1];
  const previousCase = useRef(caseId);
  useEffect(() => {
    if (previousCase.current !== caseId) { clearSuccess(); previousCase.current = caseId; }
  }, [caseId]);
  const isCaseRoute = Boolean(caseId && canCurrentActorAccessCase(state, caseId));
  const caseActorContext = caseId ? currentCaseActorContext(state, caseId) : null;
  const invitationId = location.pathname.match(/^\/v2\/prototype\/invitations\/(?!new$|created$)([^/]+)/)?.[1];
  const showAccountSummary = shouldShowAccountSummary(location.pathname) && (!invitationId || canViewInvitationPreview(state, invitationId));
  const primaryIdentity = state.identities.find((identity) => identity.accountId === state.currentAccountId && identity.isPrimary);
  const demoActors = caseId ? demoActorPreviewMembers(state, caseId) : [];

  useEffect(() => {
    focusRouteTarget(location.hash);
  }, [location.pathname, location.search, location.hash, location.key]);

  useEffect(() => {
    document.title = import.meta.env.VITE_WINWIN_DEMO_ONLY === 'true' ? BASE_DOCUMENT_TITLE : V2_DOCUMENT_TITLE;
    return () => {
      document.title = BASE_DOCUMENT_TITLE;
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.VITE_WINWIN_DEMO_ONLY !== 'true') return;
    const robots = document.querySelector<HTMLMetaElement>('meta[name=robots]');
    if (robots) robots.content = /^\/v2\/prototype\/?$/.test(location.pathname) ? 'index,follow' : 'noindex,follow';
  }, [location.pathname]);

  return (
    <div className="v2-prototype">
      <a className="v2-skip-link" href="#v2-main">跳到主要內容</a>
      <header className="v2-topbar">
        <Link className="v2-brand" to="/v2/prototype" aria-label="返回 WinWin 首頁"><img src={V2_PRODUCT_LOGO} alt={V2_PRODUCT_LOGO_ALT} width={V2_PRODUCT_LOGO_WIDTH} height={V2_PRODUCT_LOGO_HEIGHT} /></Link>
        <Link className="text-button" to="/v2/prototype/workspace">我的個案</Link>
        {showAccountSummary && <Link className="v2-account-summary" to="/v2/prototype/profile/identities"><span>主要身分</span><strong>{primaryIdentity ? IDENTITY_TYPE_LABELS[primaryIdentity.identityType] : '尚未登錄'}</strong><small>{primaryIdentity ? VERIFICATION_STATUS_LABELS[primaryIdentity.verificationStatus] : '前往體驗註冊'}</small></Link>}
      </header>
      <div className="v2-prototype-notice" role="note" title={`${V2_PROTOTYPE_NOTICE}；尚未提供正式身分、個案關係或權限驗證`}><strong>虛構資料 · 非正式身分／權限驗證 · 重整後重置</strong>{import.meta.env.VITE_WINWIN_DEMO_ONLY === 'true' && <span> · 請勿輸入真實個資或照顧資料</span>}</div>
      {isCaseRoute && caseActorContext && <><div className="v2-case-context"><span>目前個案關係：{caseActorContext.relationshipLabel}</span><span>身分狀態：已驗證</span><span>可使用權限：依目前身分與個案關係</span></div><details ref={rolePanel} className="v2-permission-preview"><summary>展示角色：{DEMO_ROLE_LABELS[state.activeRole]} · 切換</summary>
        <h2 id="demo-role-heading">切換展示角色</h2>
        <p>Prototype 展示用：切換不同虛構角色，查看各角色可執行的操作。這不是正式帳號登入或使用者切換。</p>
        <div className="v2-demo-role" role="group" aria-label="Prototype 模擬檢視角色">
          {demoActors.map((member) => {
            const selected = state.demoActorSelections[caseId!]?.participant;
            const active = selected?.identityId === member.participant.identityId && selected.membershipId === member.participant.membershipId;
            return <button type="button" className={active ? 'active' : ''} aria-pressed={active} onClick={() => {selectActor(caseId!, member.participant, member.role);if(rolePanel.current){rolePanel.current.open=false;rolePanel.current.querySelector<HTMLElement>('summary')?.focus();}}} key={`${member.participant.identityId}:${member.participant.membershipId}`}>{member.name}（{DEMO_ROLE_LABELS[member.role]}）</button>;
          })}
        </div>
      </details><nav className="v2-case-nav" aria-label="展示個案導覽">
        <NavLink to={`/v2/prototype/cases/${caseId}`} end>個案首頁</NavLink>
        <NavLink to={`/v2/prototype/cases/${caseId}/timeline`}>照顧動態</NavLink>
        <NavLink to={`/v2/prototype/cases/${caseId}/actions`}>協助進度</NavLink>
        <NavLink to={`/v2/prototype/cases/${caseId}/questions`}>問題</NavLink>
        <NavLink to={`/v2/prototype/cases/${caseId}/circle`}>照顧圈</NavLink>
        <NavLink to={`/v2/prototype/cases/${caseId}/care-structure`}>平常照顧安排</NavLink>
        <NavLink to={`/v2/prototype/cases/${caseId}/records`}>專業紀錄</NavLink>
      </nav><p className="v2-case-nav-hint" aria-hidden="true">左右滑動查看更多個案功能</p></>}
      <main id="v2-main" className="v2-main"><Outlet /></main>
    </div>
  );
}

export function StatusPill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'pending' | 'active' | 'complete' }) {
  return <span className={`v2-status v2-status-${tone}`}>{children}</span>;
}
