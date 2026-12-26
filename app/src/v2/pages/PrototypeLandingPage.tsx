import { useState } from 'react';
import { PrototypeWelcome } from '../components/PrototypeWelcome';
import { hasSeenWelcome, rememberWelcome } from '../preferences/welcomePreference';
import { Link, useNavigate } from 'react-router-dom';
import { canCurrentActorAccessCase, prototypeDemoCaseEntryPath } from '../state/invitationWorkspaceState';
import { usePrototype } from '../state/PrototypeProvider';

export function PrototypeLandingPage() {
  const [welcomeOpen, setWelcomeOpen] = useState(() => !hasSeenWelcome());
  const navigate = useNavigate();
  const dismissWelcome = () => { rememberWelcome(); setWelcomeOpen(false); };
  const { state } = usePrototype();
  const canOpenDemoCase = canCurrentActorAccessCase(state, 'demo-case');
  return <section className="v2-page v2-landing-page">
    <header className="v2-page-heading">
      <h1>一起照顧，<br />也一起把事情接下去。</h1>
      <p>記下今天的狀況，看看誰能幫忙。下次交接時，不用再從頭問起。</p>
      <p className="v2-landing-note">目前為虛構資料展示，重新整理會重置測試內容，不會建立真實帳號或連線資料庫。</p>
    </header>
    <section className="v2-home-section v2-home-start" id="winwin-start" aria-labelledby="winwin-start-title">
      <h2 id="winwin-start-title">從這裡開始</h2>
      <div className="v2-home-entry-list">
        <Link to={prototypeDemoCaseEntryPath(state)} className="v2-home-entry"><span><strong>{canOpenDemoCase ? '體驗展示個案' : '返回我的個案'}</strong><small>看看近況、待處理的工作與照顧紀錄</small></span><span aria-hidden="true">›</span></Link>
        <Link to="/v2/prototype/workspace" className="v2-home-entry"><span><strong>我的個案與邀請</strong><small>查看參與的個案，確認收到的協作邀請</small></span><span aria-hidden="true">›</span></Link>
        <Link to="/v2/prototype/register" className="v2-home-entry"><span><strong>第一次來？建立協作身分</strong><small>體驗註冊流程，了解身分與個案權限</small></span><span aria-hidden="true">›</span></Link>
      </div>
    </section>
    {welcomeOpen ? <PrototypeWelcome onSkip={dismissWelcome} onStart={() => { dismissWelcome(); navigate(prototypeDemoCaseEntryPath(state)); }} /> : <button type="button" className="text-button" onClick={() => setWelcomeOpen(true)}>重新查看 WinWin 介紹</button>}
    <details className="v2-home-about">
      <summary>WinWin 怎麼幫忙？</summary>
      <section className="v2-home-section" id="winwin-features" aria-labelledby="winwin-features-title">
        <h2 id="winwin-features-title">一筆近況，接著有人處理</h2>
        <div className="v2-home-feature-grid">
          <article><h3>留下當時的狀況</h3><p>誰記錄、什麼時間、從哪裡得知，都跟著紀錄保留下來。</p></article>
          <article><h3>說清楚誰接手</h3><p>工作先指派，對方接受後才算接手。開始處理與完成也各有紀錄。</p></article>
        </div>
      </section>
      <section className="v2-home-section" id="winwin-line" aria-labelledby="winwin-line-title">
        <h2 id="winwin-line-title">和 LINE 一起用，也可以</h2>
        <p>臨時聯絡照常用 LINE。需要交接或持續追蹤的事，再留下紀錄，讓下一位照顧的人找得到。</p>
        <p className="v2-home-example">例如家人提到「這幾天胃口不好」，可以記下近況、請人聯絡了解，處理完再回來確認狀況有沒有改善。</p>
      </section>
      <section className="v2-home-section" id="winwin-strengths" aria-labelledby="winwin-strengths-title">
        <h2 id="winwin-strengths-title">做完工作，還要回頭確認</h2>
        <p>聯絡完成，不等於原本的問題已經解決。WinWin 會保留問題，讓團隊繼續追蹤；紀錄只分享給有權參與的協作者。</p>
      </section>
    </details>
  </section>;
}
