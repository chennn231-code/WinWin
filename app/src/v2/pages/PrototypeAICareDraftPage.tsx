import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  confirmAICareDraft,
  markAIDraftEdited,
  validateAICareExtractionResponse,
  type AICareDraftSession,
  type AICareTaskDraft,
  type AIOccurrenceType
} from '../ai/careDraftContract';
import { createMockRequest, extractMockAICareDraft, FICTIONAL_AI_CARE_CASES } from '../ai/mockCareExtractor';
import { SUPPORT_MODES, TASK_CATEGORIES, WEEKDAYS, type SupportMode, type TaskCategory } from '../../tasks/taskContract';

const CATEGORY_LABELS: Record<TaskCategory, string> = {
  MEDICATION: '用藥協助', MEAL: '備餐／進食', TOILETING: '如廁', BATHING: '洗澡', MOBILITY: '移動／移位',
  MEDICAL: '就醫／復健', NIGHT_CARE: '夜間需求', TRANSPORT: '交通接送', OTHER: '其他'
};
const SUPPORT_MODE_LABELS: Record<SupportMode, string> = { ON_SITE: '需要有人到現場', REMOTE_COORDINATION: '可以遠端協調', FLEXIBLE: '現場或遠端皆可' };
const OCCURRENCE_OPTIONS: Array<AIOccurrenceType | ''> = ['', 'DAILY', 'WEEKLY', 'ONCE', 'AS_NEEDED', 'UNKNOWN'];
const OCCURRENCE_LABELS: Record<AIOccurrenceType, string> = { DAILY: '每天', WEEKLY: '每週', ONCE: '一次', AS_NEEDED: '視需要', UNKNOWN: '尚不清楚' };
const WEEKDAY_LABELS = { MON: '一', TUE: '二', WED: '三', THU: '四', FRI: '五', SAT: '六', SUN: '日' } as const;

function csv(value: string[]) { return value.join('、'); }
function parseCsv(value: string) { return [...new Set(value.split(/[、,，]/).map((item) => item.trim()).filter(Boolean))]; }

export function PrototypeAICareDraftPage() {
  const { caseId = '' } = useParams();
  const [narrative, setNarrative] = useState<string>(FICTIONAL_AI_CARE_CASES[0]);
  const [session, setSession] = useState<AICareDraftSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  const organize = () => {
    const result = extractMockAICareDraft(createMockRequest(narrative));
    if (!result.ok) { setError(result.message); setSession(null); return; }
    setError(null);
    setSession({ narrative: narrative.trim(), status: 'AI_GENERATED_DRAFT', response: result.response });
  };
  const updateDraft = (draftId: string, updater: (draft: AICareTaskDraft) => AICareTaskDraft) => {
    if (!session) return;
    setSession(markAIDraftEdited({
      ...session,
      response: { ...session.response, drafts: session.response.drafts.map((draft) => draft.id === draftId ? updater(draft) : draft) }
    }));
  };
  const restart = () => { setSession(null); setError(null); };
  const confirm = () => {
    if (!session) return;
    const validation = validateAICareExtractionResponse(session.response);
    if (!validation.ok) { setError('草稿欄位格式仍需修正，目前未建立任何紀錄。'); return; }
    setError(null);
    setSession(confirmAICareDraft(session));
  };

  return (
    <section className="v2-page v2-form-page v2-ai-draft-page">
      <header className="v2-page-heading">
        <p className="eyebrow">DEMO · NON-AUTHORITATIVE · FICTIONAL DATA ONLY</p>
        <h1>AI 照顧敘述整理助手</h1>
        <p>你可以用平常說話的方式描述照顧情況，系統會先整理成草稿，再由你確認。AI 不會直接替你建立正式照顧紀錄。</p>
      </header>

      {!session && <div className="v2-card form-stack">
        <p className="v2-ai-warning" role="note"><strong>目前為虛構資料測試版本</strong><br />請勿輸入真實姓名、聯絡方式、疾病資料或其他個人資料。</p>
        <label>選擇固定虛構案例<select value={narrative} onChange={(event) => setNarrative(event.target.value)}>{FICTIONAL_AI_CARE_CASES.map((example, index) => <option value={example} key={example}>案例 {index + 1}</option>)}</select></label>
        <label>照顧敘述<textarea rows={6} maxLength={1000} value={narrative} onChange={(event) => setNarrative(event.target.value)} /></label>
        <small>{narrative.length} / 1000 字。Phase 1 mock 只支援上方五個固定虛構案例。</small>
        {error && <p className="form-message error" role="alert">{error}</p>}
        <div className="v2-form-actions"><button className="primary-button" type="button" onClick={organize}>幫我整理</button><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new`}>改用手動填寫</Link></div>
      </div>}

      {session && <div className="v2-ai-review-grid">
        <section className="v2-card"><p className="eyebrow">原始描述</p><p className="v2-ai-narrative">{session.narrative}</p></section>
        <section className="v2-card form-stack">
          <div className="v2-section-title"><div><p className="eyebrow">AI 整理草稿</p><h2>{session.response.drafts.length} 項照顧事項</h2></div><span className="v2-status v2-status-pending">{session.status === 'USER_CONFIRMED_DRAFT' ? '使用者已確認草稿' : '需要確認'}</span></div>
          {session.response.drafts.map((draft, index) => <fieldset className="v2-ai-draft-fieldset" key={draft.id} disabled={session.status === 'USER_CONFIRMED_DRAFT'}>
            <legend>草稿 {index + 1}</legend>
            <label>照顧事項<input value={draft.careTask.title} maxLength={150} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, careTask: { ...item.careTask, title: event.target.value } }))} /></label>
            <label>類別<select value={draft.careTask.category ?? ''} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, careTask: { ...item.careTask, category: (event.target.value || null) as TaskCategory | null } }))}><option value="">需要確認</option>{TASK_CATEGORIES.map((category) => <option value={category} key={category}>{CATEGORY_LABELS[category]}</option>)}</select></label>
            <div className="v2-form-row"><label>發生時段<input value={draft.timePeriod.label ?? ''} placeholder="需要確認" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, timePeriod: { ...item.timePeriod, label: event.target.value || null } }))} /></label><label>確切時間<input value={csv(draft.timePeriod.exactTimes)} placeholder="未提供，不自行推測" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, timePeriod: { ...item.timePeriod, exactTimes: parseCsv(event.target.value) } }))} /></label></div>
            <div className="v2-form-row"><label>頻率<select value={draft.frequency.occurrenceType ?? ''} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, frequency: { ...item.frequency, occurrenceType: (event.target.value || null) as AIOccurrenceType | null } }))}>{OCCURRENCE_OPTIONS.map((value) => <option value={value} key={value || 'empty'}>{value ? OCCURRENCE_LABELS[value] : '需要確認'}</option>)}</select></label><label>頻率原文<input value={draft.frequency.freeText ?? ''} placeholder="需要確認" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, frequency: { ...item.frequency, freeText: event.target.value || null } }))} /></label></div>
            <div className="v2-form-row"><label>次數<input type="number" min="1" max="100" value={draft.frequency.count ?? ''} placeholder="需要確認" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, frequency: { ...item.frequency, count: event.target.value ? Number(event.target.value) : null } }))} /></label><label>頻率單位<input value={draft.frequency.unit ?? ''} placeholder="需要確認" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, frequency: { ...item.frequency, unit: event.target.value || null } }))} /></label></div>
            <div><strong>發生星期</strong><div className="v2-ai-checkboxes">{WEEKDAYS.map((day) => <label className="v2-check" key={day}><input type="checkbox" checked={draft.frequency.weekdays.includes(day)} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, frequency: { ...item.frequency, weekdays: event.target.checked ? [...item.frequency.weekdays, day] : item.frequency.weekdays.filter((current) => current !== day) } }))} /><span>週{WEEKDAY_LABELS[day]}</span></label>)}</div></div>
            <label>是否需要他人協助<select value={draft.assistanceRequired.value === null ? '' : String(draft.assistanceRequired.value)} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, assistanceRequired: { ...item.assistanceRequired, value: event.target.value === '' ? null : event.target.value === 'true' } }))}><option value="">需要確認</option><option value="true">是</option><option value="false">否</option></select></label>
            <div><strong>建議協助方式</strong><div className="v2-ai-checkboxes">{SUPPORT_MODES.map((mode) => <label className="v2-check" key={mode}><input type="checkbox" checked={draft.assistanceRequired.proposedSupportModes.includes(mode)} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, assistanceRequired: { ...item.assistanceRequired, proposedSupportModes: event.target.checked ? [...new Set([...item.assistanceRequired.proposedSupportModes, mode])] : item.assistanceRequired.proposedSupportModes.filter((current) => current !== mode) } }))} /><span>{SUPPORT_MODE_LABELS[mode]}</span></label>)}</div></div>
            <label>目前困難<input value={draft.currentDifficulty ?? ''} placeholder="未提及" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, currentDifficulty: event.target.value || null }))} /></label>
            <div className="v2-form-row"><label>可能備援者<input value={draft.backupCandidate.mentionedLabel ?? ''} placeholder="未提及" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, backupCandidate: { mentionedLabel: event.target.value || null }, proposedConfirmationStatus: event.target.value ? 'POSSIBLE' : null }))} /></label><label>備援時間<input value={csv(draft.backupAvailability.exactTimes)} placeholder="未提及" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, backupAvailability: { ...item.backupAvailability, exactTimes: parseCsv(event.target.value) } }))} /></label></div>
            <label>備援限制原文<input value={draft.backupAvailability.freeText ?? ''} placeholder="未提及" onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, backupAvailability: { ...item.backupAvailability, freeText: event.target.value || null } }))} /></label>
            <div><strong>備援可協助日</strong><div className="v2-ai-checkboxes">{WEEKDAYS.map((day) => <label className="v2-check" key={day}><input type="checkbox" checked={draft.backupAvailability.weekdays.includes(day)} onChange={(event) => updateDraft(draft.id, (item) => ({ ...item, backupAvailability: { ...item.backupAvailability, weekdays: event.target.checked ? [...item.backupAvailability.weekdays, day] : item.backupAvailability.weekdays.filter((current) => current !== day) } }))} /><span>週{WEEKDAY_LABELS[day]}</span></label>)}</div></div>
            <p className="v2-ai-possible-note">備援狀態：{draft.proposedConfirmationStatus === 'POSSIBLE' ? '可能可以協助，尚未確認' : '未提出備援人選'}。本助手不會產生「已確認」。</p>
            {(draft.needsConfirmation || draft.confirmationItems.length > 0) && <div className="v2-ai-confirmation"><strong>需要確認</strong><ul>{draft.confirmationItems.map((item) => <li key={item}>{item}</li>)}</ul></div>}
          </fieldset>)}
          {error && <p className="form-message error" role="alert">{error}</p>}
          {session.status !== 'USER_CONFIRMED_DRAFT' ? <div className="v2-form-actions"><button className="primary-button" type="button" onClick={confirm}>確認這份草稿</button><button className="secondary-button" type="button" onClick={restart}>重新整理</button><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new`}>改用手動填寫</Link></div> : <div className="v2-ai-confirmed" role="status"><strong>草稿已確認，但目前尚未寫入正式照顧紀錄。</strong><p>這只是 Prototype state 中的 USER_CONFIRMED_DRAFT，不是正式 Care Update，也不會執行照顧覆蓋分析。</p><div className="v2-form-actions"><button className="secondary-button" type="button" onClick={() => setSession(markAIDraftEdited(session))}>繼續修改</button><button className="secondary-button" type="button" onClick={restart}>重新整理</button></div></div>}
        </section>
      </div>}
    </section>
  );
}
