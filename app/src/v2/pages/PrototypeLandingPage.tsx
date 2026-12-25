import { useState } from 'react';
import { PrototypeWelcome } from '../components/PrototypeWelcome';
import { hasSeenWelcome, rememberWelcome } from '../preferences/welcomePreference';
import { Link, useNavigate } from 'react-router-dom';
import { V2_PRODUCT_TAGLINE } from '../data/branding';
import { canCurrentActorAccessCase, prototypeDemoCaseEntryPath } from '../state/invitationWorkspaceState';
import { usePrototype } from '../state/PrototypeProvider';

export function PrototypeLandingPage() {
  const [welcomeOpen, setWelcomeOpen] = useState(() => !hasSeenWelcome());
  const navigate = useNavigate();
  const dismissWelcome = () => { rememberWelcome(); setWelcomeOpen(false); };
  const { state } = usePrototype();
  const canOpenDemoCase = canCurrentActorAccessCase(state, 'demo-case');
  return (
    <section className="v2-page v2-landing-page">
      {welcomeOpen && <PrototypeWelcome onSkip={dismissWelcome} onStart={() => { dismissWelcome(); navigate(prototypeDemoCaseEntryPath(state)); }} />}
      <header className="v2-page-heading">
        <div className="v2-landing-brand">
          <p>{V2_PRODUCT_TAGLINE}</p>
        </div>
        <h1>讓每一份照顧，都有清楚的下一步</h1>
        <p>WinWin 以長者與個案為中心，讓家屬與照顧團隊一起掌握變化、確認誰來處理，並追蹤後續結果。</p>
        <p>這裡使用虛構資料，重新整理會重置測試內容，不會建立真實帳號或連線資料庫</p>
        {!welcomeOpen && <button type="button" className="secondary-button" onClick={() => setWelcomeOpen(true)}>重新查看 WinWin 介紹</button>}
      </header>
      <nav className="v2-home-section-nav" aria-label="認識 WinWin">
        <a href="#winwin-features">主要功能</a>
        <a href="#winwin-line">為什麼不只用 LINE？</a>
        <a href="#winwin-strengths">WinWin 的優勢</a>
        <a href="#winwin-start">開始體驗</a>
      </nav>

      <section className="v2-home-section" id="winwin-features" aria-labelledby="winwin-features-title">
        <p className="eyebrow">WinWin 可以幫上什麼忙</p>
        <h2 id="winwin-features-title">從照顧更新，到有人接手與後續確認</h2>
        <div className="v2-home-feature-grid">
          <article className="v2-card"><h3>記下照顧變化</h3><p>集中記錄個案的近況，保留作者、來源與時間，讓交接的人知道發生了什麼。</p></article>
          <article className="v2-card"><h3>把疑問持續追蹤</h3><p>從照顧更新提出問題，記錄後續處理與確認結果，讓需要關注的事有地方接續。</p></article>
          <article className="v2-card"><h3>確認誰來做、做到哪裡</h3><p>把工作指派給具權限的協作者，分別追蹤指派、接受、開始與完成，清楚知道下一步由誰接手。</p></article>
          <article className="v2-card"><h3>邀請協作、按權限共享</h3><p>邀請家屬與照顧團隊參與個案，依有效授權查看紀錄與時間軸；人員異動時也能撤銷權限。</p></article>
        </div>
      </section>

      <section className="v2-home-section v2-home-comparison" id="winwin-line" aria-labelledby="winwin-line-title">
        <p className="eyebrow">聯絡之後，還需要有人接住</p>
        <h2 id="winwin-line-title">為什麼照顧協作不只用 LINE 就好？</h2>
        <p>LINE 很適合即時聯絡、交換近況。當照顧需要多人交接，除了「訊息傳到了」，還需要知道「誰接受了工作、目前進度如何、原本的問題改善了嗎」。WinWin 把這些後續整理成可追蹤的紀錄。</p>
        <div className="v2-home-comparison-grid">
          <article className="v2-card"><h3>一段照顧近況，之後怎麼找？</h3><dl><dt>在 LINE 聊天時</dt><dd>透過對話與搜尋，回找當時的說明。</dd><dt>在 WinWin 協作時</dt><dd>沿著個案時間軸，查看更新的作者、時間與相關問題。</dd></dl></article>
          <article className="v2-card"><h3>說了「幫忙處理」，接下來呢？</h3><dl><dt>在 LINE 聊天時</dt><dd>透過訊息來回確認由誰處理、是否開始及完成。</dd><dt>在 WinWin 協作時</dt><dd>指派、接受、開始、完成各自有狀態與責任歷史。</dd></dl></article>
          <article className="v2-card"><h3>工作做完，問題就解決了嗎？</h3><dl><dt>在 LINE 聊天時</dt><dd>透過後續對話，另外確認處理結果。</dd><dt>在 WinWin 協作時</dt><dd>完成工作後，仍保留原問題，另行記錄追蹤或解決結果。</dd></dl></article>
        </div>
        <p className="v2-home-example"><strong>例如：</strong>家人回報「長輩這幾天胃口不好」，團隊可以提出問題、指派聯絡工作，等協作者接受、開始並回報完成，再確認長輩的狀況是否改善。</p>
      </section>

      <section className="v2-home-section" id="winwin-strengths" aria-labelledby="winwin-strengths-title">
        <p className="eyebrow">讓家屬與團隊更容易接續照顧</p>
        <h2 id="winwin-strengths-title">WinWin 的優勢</h2>
        <div className="v2-home-strength-grid">
          <article><span aria-hidden="true">01</span><h3>資訊有脈絡</h3><p>圍繞同一個個案串起更新、問題與工作，交接時更容易理解前因後果。</p></article>
          <article><span aria-hidden="true">02</span><h3>責任有確認</h3><p>把「已指派」和「對方已接受」分開，讓協作建立在明確回應上。</p></article>
          <article><span aria-hidden="true">03</span><h3>過程可回看</h3><p>保留授權範圍內的時間軸與責任歷史，方便回顧做過什麼、還有哪些事待確認。</p></article>
        </div>
      </section>

      <section className="v2-home-section" id="winwin-start" aria-labelledby="winwin-start-title">
      <h2 id="winwin-start-title">今天想先處理什麼呢？</h2>
      <p>以下為虛構資料展示，可先體驗主要協作情境。</p>
      <div className="v2-choice-grid">
        <article className="v2-card">
          <span className="v2-fake-label">既有展示</span>
          <h2>進入個案開始協作</h2>
          <p>記錄照顧情況、提出問題、請人幫忙，或查看協助進度</p>
          <Link className="primary-button" to={prototypeDemoCaseEntryPath(state)}>{canOpenDemoCase ? '體驗展示個案' : '返回我的個案'}</Link>
        </article>
        <article className="v2-card">
          <span className="v2-fake-label">新增流程</span>
          <h2>主要身分註冊</h2>
          <p>了解身分登錄、驗證、個案關係與權限之間的差異</p>
          <Link className="secondary-button" to="/v2/prototype/register">體驗註冊流程</Link>
        </article>
        <article className="v2-card">
          <span className="v2-fake-label">純前端模擬</span>
          <h2>邀請與我的個案</h2>
          <p>體驗最低必要邀請預覽、專業驗證等待、接受邀請與私人分類</p>
          <Link className="secondary-button" to="/v2/prototype/workspace">開啟我的個案</Link>
        </article>
      </div>
      </section>
    </section>
  );
}
