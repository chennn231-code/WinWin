export function PrototypeWelcome({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  return <section className="v2-card v2-welcome" aria-labelledby="welcome-heading">
    <p className="eyebrow">WinWin</p>
    <h2 id="welcome-heading">第一次使用 WinWin</h2>
    <p className="v2-welcome-copy">可以從展示個案開始，試著留一筆近況，或接下一件工作。</p>
    <div className="v2-form-actions"><button type="button" className="primary-button" onClick={onStart}>開始使用 WinWin</button><button type="button" className="secondary-button" onClick={onSkip}>略過</button></div>
    <details className="v2-welcome-details"><summary>了解更多</summary>
      <ul><li>留下照顧狀況、時間與資訊來源</li><li>記錄想詢問的問題，目前尚未提供獨立回覆與分流</li><li>邀請有權參與的成員幫忙，對方接受後才算接手</li><li>查看協助事項的接手與處理進度</li></ul>
      <p>這是虛構資料展示，重新整理會重置測試內容，只有介紹已閱偏好保存在這個瀏覽器</p>
    </details>
  </section>;
}
