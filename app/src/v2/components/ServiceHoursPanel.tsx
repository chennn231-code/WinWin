import { useEffect, useRef, useState } from 'react';
import { usePrototype } from '../state/PrototypeProvider';
import { currentActorGrantPaths } from '../state/prototypeState';
import { DEFAULT_SERVICE_HOURS, SERVICE_PREVIEW_TIMES, ownPendingReminders, reminderDecision, serviceHoursKey, type ServiceHours } from '../workload/serviceProtection';

const DAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
export function ServiceHoursPanel({ caseId }: { caseId: string }) {
  const { state, saveServiceHours, setServicePreviewTime } = usePrototype();
  const paths = currentActorGrantPaths(state, caseId);
  if (paths.length !== 1) return null;
  const participant = { identityId: paths[0].identity.id, membershipId: paths[0].membership.id };
  const ownerKey = serviceHoursKey(caseId, participant);
  return <OwnServiceHours key={ownerKey} caseId={caseId} ownerKey={ownerKey} participant={participant} state={state} save={saveServiceHours} setTime={setServicePreviewTime} />;
}
function OwnServiceHours({ caseId, ownerKey, participant, state, save, setTime }: {
  caseId: string; ownerKey: string; participant: { identityId: string; membershipId: string };
  state: ReturnType<typeof usePrototype>['state']; save: ReturnType<typeof usePrototype>['saveServiceHours']; setTime: ReturnType<typeof usePrototype>['setServicePreviewTime'];
}) {
  const saved = state.serviceHours?.[ownerKey];
  const [draft, setDraft] = useState<ServiceHours>(() => structuredClone(saved ?? DEFAULT_SERVICE_HOURS));
  const [message, setMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const editor = useRef<HTMLDetailsElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (message) feedback.current?.focus(); }, [message, saveFailed]);
  const now = new Date(state.servicePreviewTime ?? SERVICE_PREVIEW_TIMES[0].value);
  const decision = reminderDecision(saved, now);
  const pending = ownPendingReminders(state, caseId);
  const status = decision.status === 'READY' ? '服務時段內' : decision.status === 'DEFERRED' ? '休息中・提醒延後' : decision.status === 'PAUSED' ? '提醒已暫停' : '尚未確認時段・暫不提醒';
  return <section className="v2-service-hours" aria-labelledby="service-hours-heading">
    <h2 id="service-hours-heading">我的服務時段與提醒</h2>
    <p><strong>{status}</strong> · 台北時間（UTC+8）</p>
    <p>排程展示時間：{now.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}，不是目前實際時間。</p>
    <p>下班與休息日不催回覆。收到邀請不算承接，接受後才成立工作責任。</p>
    {saved && <p>每週{saved.days.map(day => DAY_LABELS[day]).join('、')} {saved.start}–{saved.end}</p>}
    {decision.nextAt && <p>下次釋出站內提醒：{new Date(decision.nextAt).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}</p>}
    <details ref={editor} className="v2-quick-details"><summary>{saved ? '調整我的服務時段' : '設定我的服務時段'}</summary>
      <form className="form-stack" onChange={() => setMessage('')} onSubmit={event => { event.preventDefault(); const ok = save(caseId, participant, draft); setSaveFailed(!ok); setMessage(ok ? '已保存本次展示設定；重新整理後重置' : '請至少選一天，結束時間須晚於開始時間，並確認目前身分仍有效'); if (ok && editor.current) editor.current.open = false; }}>
        <fieldset><legend>常用班別</legend><div className="v2-source-choices">
          <button type="button" className="secondary-button" aria-pressed={draft.start === '09:00' && draft.end === '17:00' && JSON.stringify(draft.days) === '[1,2,3,4,5]'} onClick={() => { setMessage(''); setDraft(current => ({ ...current, days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' })); }}>平日 09:00–17:00</button>
          <button type="button" className="secondary-button" aria-pressed={draft.start === '13:00' && draft.end === '21:00' && JSON.stringify(draft.days) === '[1,2,3,4,5]'} onClick={() => { setMessage(''); setDraft(current => ({ ...current, days: [1, 2, 3, 4, 5], start: '13:00', end: '21:00' })); }}>平日 13:00–21:00</button>
        </div></fieldset>
        <fieldset><legend>服務日</legend><div className="v2-service-days">{DAY_LABELS.map((label, day) => <label key={day}><input type="checkbox" checked={draft.days.includes(day)} onChange={event => setDraft(current => ({ ...current, days: event.target.checked ? [...current.days, day].sort() : current.days.filter(value => value !== day) }))} />週{label}</label>)}</div></fieldset>
        <div className="v2-form-row"><label>開始時間<input type="time" required value={draft.start} onChange={event => setDraft(current => ({ ...current, start: event.target.value }))} /></label><label>結束時間<input type="time" required value={draft.end} onChange={event => setDraft(current => ({ ...current, end: event.target.value }))} /></label></div>
        <label><input type="checkbox" checked={draft.paused} onChange={event => setDraft(current => ({ ...current, paused: event.target.checked }))} />休假中，暫停所有站內提醒</label>
        <p>僅設定目前個案關係下自己的時段，不修改其他人的班表。此版支援同一天內的班別；跨夜或多段班仍待支援。</p>
        <button className="primary-button" type="submit">保存服務時段</button>
      </form>
    </details>
    {message && <p ref={feedback} role={saveFailed ? 'alert' : 'status'} tabIndex={-1}>{message}</p>}
    <details className="v2-quick-details"><summary>查看提醒排程展示</summary>
      <label>模擬台北時間<select value={state.servicePreviewTime ?? SERVICE_PREVIEW_TIMES[0].value} onChange={event => setTime(event.target.value)}>{SERVICE_PREVIEW_TIMES.map(time => <option value={time.value} key={time.value}>{time.label}</option>)}</select></label>
      <p>只模擬提醒時段，不改變授權、期限、邀請或工作狀態。</p>
      <h3>{decision.status === 'READY' ? '本次可查看的邀請提醒' : '提醒暫不釋出'}</h3>
      {decision.status === 'READY' ? pending.length ? <ul>{pending.map(action => <li key={action.id}><a href={`#action-${action.id}`}>{action.title}</a> · 尚未承接</li>)}</ul> : <p>沒有等待你接受的協助邀請。</p> : <p>邀請仍保留在協助進度，你可自行查看；不推播、不催回覆、不列為已承接工作。</p>}
    </details>
    <small>此為站內排程展示，尚未接手機推播、Email 或背景通知服務。緊急狀況請使用事先約定的緊急聯絡方式，不要等待平台回覆。</small>
  </section>;
}
