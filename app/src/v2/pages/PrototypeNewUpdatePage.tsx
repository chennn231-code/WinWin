import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { RESPONSIBILITY_KIND_LABELS } from '../data/actionPresentation';
import { CARE_ACTIVITY_CATEGORY_LABELS, DAYPART_LABELS, TIME_FLEXIBILITY_LABELS } from '../data/careActivityPresentation';
import { DEMO_ROLE_LABELS } from '../data/mockData';
import { usePrototype } from '../state/PrototypeProvider';
import type { NewUpdateInput, PrototypeCareActivityCategory, PrototypeDaypart, PrototypeRecurrence, PrototypeResponsibilityKind, PrototypeTimeFlexibility, SharingScope } from '../types/prototype';
import { allowedUpdateAssignees, allowedUpdateScopes, updateGrantPaths } from '../state/caseCollaborationSelectors';

const today = '2026-08-25';

export function PrototypeNewUpdatePage() {
  const { state, addUpdate } = usePrototype();
  const { caseId = '' } = useParams();
  const workspaceCase = state.workspaceCases.find((item) => item.id === caseId);
  const navigate = useNavigate();
  const updatePaths = updateGrantPaths(state, caseId);
  const activePath = updatePaths.length === 1 ? updatePaths[0] : undefined;
  const scopeOptions = allowedUpdateScopes(state, caseId);
  const assigneeOptions = allowedUpdateAssignees(state, caseId);
  const [form, setForm] = useState<NewUpdateInput>({
    caseId, kind: 'OBSERVATION', occurredDate: today, occurredTime: '09:00', content: '', source: '',
    actor: activePath
      ? { identityId: activePath.identity.id, membershipId: activePath.membership.id }
      : { identityId: '', membershipId: '' },
    actorDisplayRole: activePath?.grant.actingRole ?? state.activeRole,
    purpose: activePath?.grant.purpose ?? '',
    sharingScope: activePath?.grant.sharingScopes[0] ?? 'SHARED_CARE',
    needsAction: false,
    responsibilityKind: undefined,
    activityCategory: undefined,
    careTime: { daypart: 'MORNING', flexibility: 'FLEXIBLE' },
    temporalPattern: { recurrence: 'DAILY' },
    responseRequestedBy: '2026-08-25T17:00',
    assignee: undefined,
    assigneeDisplayRole: undefined,
    dueAt: '2026-08-27T17:00'
  });
  const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof NewUpdateInput>(key: K, value: NewUpdateInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.content.trim() || !form.source.trim()) { setError('請填寫內容與來源'); return; }
    if (form.needsAction && (!form.responsibilityKind || !form.activityCategory || !form.careTime || !form.temporalPattern || (form.temporalPattern.recurrence === 'ONE_TIME' && !form.temporalPattern.date) || !form.responseRequestedBy || !form.assignee || !form.dueAt)) { setError('請選擇責任類型、照顧活動分類、發生方式、時段、虛構負責人、希望回覆時間與處理事項期限'); return; }
    if (form.careTime?.exactTime && form.careTime.timeWindow) { setError('請擇一填寫確切時間或時間範圍'); return; }
    if (!activePath || !scopeOptions.includes(form.sharingScope) || (form.needsAction && !assigneeOptions.some(({ participant }) => participant.identityId === form.assignee?.identityId && participant.membershipId === form.assignee?.membershipId))) { setError('目前授權路徑不允許這組身分、目的、分享範圍或負責人'); return; }
    addUpdate(form);
    navigate(`/v2/prototype/cases/${caseId}/timeline`);
  };
  return (
    <section className="v2-page v2-form-page">
      <header className="v2-page-heading"><p className="eyebrow">{workspaceCase?.displayName ?? '虛構展示個案'}｜虛構展示個案</p><h1>新增照顧變化</h1><p>記錄有來源的觀察、安排或問題，不把觀察寫成醫療診斷</p></header>
      <div className="v2-card v2-ai-entry"><div><strong>想先把一段照顧描述整理成草稿？</strong><p>AI 整理助手是虛構資料 Prototype，不會直接建立正式照顧紀錄。</p></div><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/ai-care-draft`}>使用 AI 整理助手</Link></div>
      <form className="v2-card form-stack" onSubmit={submit}>
        {error && <p className="form-message error" role="alert">{error}</p>}
        <label>類型<select value={form.kind} onChange={(event) => update('kind', event.target.value as NewUpdateInput['kind'])}><option value="OBSERVATION">觀察</option><option value="ARRANGEMENT">照顧安排</option><option value="QUESTION">問題</option></select></label>
        <div className="v2-form-row"><label>發生日期<input type="date" value={form.occurredDate} onChange={(event) => update('occurredDate', event.target.value)} required /></label><label>發生時間<input type="time" value={form.occurredTime} onChange={(event) => update('occurredTime', event.target.value)} required /></label></div>
        <label>內容<textarea rows={5} value={form.content} onChange={(event) => update('content', event.target.value)} placeholder="例如：今天沐浴時注意到左手臂有一小片泛紅，長輩表示沒有疼痛" required /></label>
        <label>來源<input value={form.source} onChange={(event) => update('source', event.target.value)} placeholder="例如：家屬電話回報、日照服務觀察" required /></label>
        <div className="v2-form-row"><label>本次使用身分<input value={activePath ? DEMO_ROLE_LABELS[activePath.grant.actingRole] : '目前沒有可用身分'} readOnly /></label><label>使用目的<input value={activePath?.grant.purpose ?? '目前沒有可用目的'} readOnly /></label></div>
        <label>分享範圍<select value={form.sharingScope} onChange={(event) => update('sharingScope', event.target.value as SharingScope)}>{scopeOptions.map((scope) => <option value={scope} key={scope}>{scope === 'AUTHOR_ONLY' ? '僅作者' : scope === 'SHARED_CARE' ? '共同照顧' : scope === 'FAMILY_ONLY' ? '僅家庭' : '直接參與者'}</option>)}</select></label>
        <p className="v2-scope-note">這是 UI 模擬，不代表正式 RLS 或權限驗證；操作以唯一的具體身分與成員關係路徑投影。</p>
        <label className="v2-check"><input type="checkbox" checked={form.needsAction} onChange={(event) => update('needsAction', event.target.checked)} /><span>這筆變化需要建立後續處理事項</span></label>
        {form.needsAction && <div className="v2-followup-fields"><label>責任類型<select value={form.responsibilityKind ?? ''} onChange={(event) => update('responsibilityKind', (event.target.value || undefined) as PrototypeResponsibilityKind | undefined)}><option value="">請選擇這項責任的性質</option>{Object.entries(RESPONSIBILITY_KIND_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><p className="v2-scope-note">「聯絡／協調」不代表此人會親自提供照顧；「實際照顧」表示接受後預期由本人執行指定事項。</p><label>照顧活動分類<select value={form.activityCategory ?? ''} onChange={(event) => update('activityCategory', (event.target.value || undefined) as PrototypeCareActivityCategory | undefined)}><option value="">請選擇家人容易理解的分類</option>{Object.entries(CARE_ACTIVITY_CATEGORY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><div className="v2-form-row"><label>發生方式<select value={form.temporalPattern?.recurrence ?? ''} onChange={(event) => update('temporalPattern', { recurrence: event.target.value as PrototypeRecurrence })}><option value="DAILY">每天</option><option value="ONE_TIME">單次</option></select></label>{form.temporalPattern?.recurrence === 'ONE_TIME' && <label>發生日期<input type="date" value={form.temporalPattern.date ?? ''} onChange={(event) => update('temporalPattern', { recurrence: 'ONE_TIME', date: event.target.value })} /></label>}</div><div className="v2-form-row"><label>時段<select value={form.careTime?.daypart ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, daypart: event.target.value as PrototypeDaypart })}>{Object.entries(DAYPART_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>時間彈性<select value={form.careTime?.flexibility ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, flexibility: event.target.value as PrototypeTimeFlexibility })}>{Object.entries(TIME_FLEXIBILITY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div><div className="v2-form-row"><label>確切時間（選填）<input type="time" value={form.careTime?.exactTime ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, exactTime: event.target.value || undefined, timeWindow: undefined })} /></label><label>時間範圍（選填）<span className="v2-form-row"><input aria-label="時間範圍開始" type="time" value={form.careTime?.timeWindow?.start ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, exactTime: undefined, timeWindow: event.target.value ? { start: event.target.value, end: form.careTime?.timeWindow?.end ?? '' } : undefined })} /><input aria-label="時間範圍結束" type="time" value={form.careTime?.timeWindow?.end ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, exactTime: undefined, timeWindow: event.target.value ? { start: form.careTime?.timeWindow?.start ?? '', end: event.target.value } : undefined })} /></span></label></div><label>指定虛構負責人<select value={form.assignee ? `${form.assignee.identityId}|${form.assignee.membershipId}` : ''} onChange={(event) => { const matches = assigneeOptions.filter(({ participant }) => `${participant.identityId}|${participant.membershipId}` === event.target.value); if (matches.length > 1) throw new Error('MULTIPLE_EXACT_ASSIGNEE_OPTIONS'); const option = matches[0]; update('assignee', option?.participant); update('assigneeDisplayRole', option?.displayRole); }}><option value="">請選擇具名負責人</option>{assigneeOptions.map((option) => <option value={`${option.participant.identityId}|${option.participant.membershipId}`} key={`${option.participant.identityId}|${option.participant.membershipId}`}>{option.displayName}（{DEMO_ROLE_LABELS[option.displayRole]}）</option>)}</select></label><label>希望回覆時間<input type="datetime-local" value={form.responseRequestedBy ?? ''} onChange={(event) => update('responseRequestedBy', event.target.value)} /></label><label>處理事項期限（不是希望回覆時間）<input type="datetime-local" value={form.dueAt} onChange={(event) => update('dueAt', event.target.value)} /></label><p>建立後會先顯示「等待接受」，不會假設對方已同意處理或已有照顧者</p></div>}
        <div className="v2-form-actions"><button className="primary-button" type="submit">加入虛構時間軸</button><button className="secondary-button" type="button" onClick={() => navigate(-1)}>取消</button></div>
      </form>
    </section>
  );
}
