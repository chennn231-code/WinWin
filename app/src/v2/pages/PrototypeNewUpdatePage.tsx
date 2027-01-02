import '../../components/choice-text-field.css';
import { demoCareUpdateDefaults } from '../data/demoClock';
import { recipientReminderMessage, SERVICE_PREVIEW_TIMES } from '../workload/serviceProtection';
import { QUICK_ENTRY_PRESETS, applyQuickEntryPreset, incompleteRecordPreset, type QuickEntryPreset } from '../data/quickEntryPresets';
import { PURPOSE_EXPLANATION, DIRECT_PARTICIPANTS_EXPLANATION, UX_SHARING_SCOPE_LABELS } from '../data/uxCopy';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { RESPONSIBILITY_KIND_LABELS } from '../data/actionPresentation';
import { CARE_ACTIVITY_CATEGORY_LABELS, DAYPART_LABELS, TIME_FLEXIBILITY_LABELS } from '../data/careActivityPresentation';
import { DEMO_ROLE_LABELS } from '../data/mockData';
import { usePrototype } from '../state/PrototypeProvider';
import type { NewUpdateInput, PrototypeCareActivityCategory, PrototypeDaypart, PrototypeRecurrence, PrototypeResponsibilityKind, PrototypeTimeFlexibility, SharingScope } from '../types/prototype';
import { careTask, TASK_LABELS } from '../data/taskEntryPresentation';
import { taskReturnPath } from '../navigation/taskReturnContext';
import type { CareUpdateFormContext } from '../state/prototypeState';
import { allowedUpdateAssignees, allowedUpdateScopes, updateGrantPaths } from '../state/caseCollaborationSelectors';

const suggestedDates = demoCareUpdateDefaults();
const SOURCE_CHOICES = ['我親自觀察', '家人告知', '照顧人員告知'] as const;

function validLocalDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const date = new Date(`${value}:00Z`);
  return Number.isFinite(date.getTime()) && date.getUTCFullYear() > 0 && date.toISOString().slice(0, 16) === value;
}

export function PrototypeNewUpdatePage() {
  const { state, addUpdate } = usePrototype();
  const { caseId = '' } = useParams();
  const workspaceCase = state.workspaceCases.find((item) => item.id === caseId);
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const task = careTask(search.get('task'));
  const returnPath = taskReturnPath(caseId, search.get('returnTo'));
  const updatePaths = updateGrantPaths(state, caseId);
  const activePath = updatePaths.length === 1 ? updatePaths[0] : undefined;
  const scopeOptions = allowedUpdateScopes(state, caseId);
  const initialForm = (): NewUpdateInput => ({
    caseId, kind: task === 'question' ? 'QUESTION' : task === 'help' ? 'ARRANGEMENT' : 'OBSERVATION', ...suggestedDates, content: '', source: task === 'help' ? '由我提出' : '',
    actor: activePath
      ? { identityId: activePath.identity.id, membershipId: activePath.membership.id }
      : { identityId: '', membershipId: '' },
    actorDisplayRole: activePath?.grant.actingRole ?? state.activeRole,
    purpose: activePath?.grant.purpose ?? '',
    sharingScope: activePath?.grant.sharingScopes[0] ?? 'SHARED_CARE',
    needsAction: task === 'help',
    responsibilityKind: undefined,
    activityCategory: undefined,
    careTime: { daypart: 'MORNING', flexibility: 'FLEXIBLE' },
    temporalPattern: { recurrence: 'DAILY' },
    responseRequestedBy: suggestedDates.responseRequestedBy,
    assignee: undefined,
    assigneeDisplayRole: undefined,
    dueAt: suggestedDates.dueAt
  });
  const [form, setForm] = useState<NewUpdateInput>(initialForm);
  const [pendingPreset,setPendingPreset]=useState<QuickEntryPreset|null>(null),[presetSettingsEdited,setPresetSettingsEdited]=useState(false);
  const [pendingSource,setPendingSource]=useState<string|null>(null);
  const focusChoice=(label:string)=>{if(typeof document!=='undefined')[...document.querySelectorAll<HTMLButtonElement>('.v2-quick-source-options button')].find(b=>b.textContent===label)?.focus();};
  const applyPreset=(preset:QuickEntryPreset)=>{focusChoice(preset.label);setForm(current=>applyQuickEntryPreset(current,preset));setPendingPreset(null);setPresetSettingsEdited(false);setFieldErrors({});setError(null);};
  const choosePreset=(preset:QuickEntryPreset)=>{const custom=form.content.trim()!==''&&!Object.values(QUICK_ENTRY_PRESETS).flat().some(item=>item.content===form.content);if(custom||presetSettingsEdited)setPendingPreset(preset);else applyPreset(preset);};
  const chooseSource=(source:string)=>{if(form.source.trim()&&!SOURCE_CHOICES.some(item=>item===form.source))setPendingSource(source);else update('source',source);};
  const assigneeOptions = allowedUpdateAssignees(state, caseId, form.sharingScope).filter(option => option.participant.identityId !== form.actor.identityId || option.participant.membershipId !== form.actor.membershipId);
  const [draftTask, setDraftTask] = useState(task);
  const [context, setContext] = useState<CareUpdateFormContext>(() => ({
    accountId: state.currentAccountId, caseId, actor: form.actor, purpose: form.purpose
  }));
  const contextChanged = context.caseId !== caseId || context.accountId !== state.currentAccountId
    || draftTask !== task || (Boolean(activePath) && (context.actor.identityId !== activePath!.identity.id
      || context.actor.membershipId !== activePath!.membership.id || context.purpose !== activePath!.grant.purpose));
  const restart = () => {
    const next = initialForm();
    setForm(next); setDraftTask(task);setPendingPreset(null);setPendingSource(null);setPresetSettingsEdited(false);
    setContext({ accountId: state.currentAccountId, caseId, actor: next.actor, purpose: next.purpose });
    setError(null); setFieldErrors({});
  };
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const hint = (key: string) => fieldErrors[key] ? <span className="form-message error" id={`update-error-${key}`}>{fieldErrors[key]}</span> : null;
  const update = <K extends keyof NewUpdateInput>(key: K, value: NewUpdateInput[K]) => {
    if(['kind','responsibilityKind','activityCategory'].includes(key)||key==='temporalPattern')setPresetSettingsEdited(true);
    if(key==='source')setPendingSource(null);
    setPendingPreset(null);
    setForm((current) => ({ ...current, [key]: value }));
    const changedKeys = key === 'temporalPattern' ? ['needDate', 'recurrence'] : key === 'careTime' ? ['daypart', 'careTime'] : [key];
    setFieldErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !changedKeys.includes(field))));
  };
  const toggleActionInvitation = (needsAction: boolean) => setForm((current) => ({
    ...current,
    needsAction,
    ...(!needsAction ? { assignee: undefined, assigneeDisplayRole: undefined } : {})
  }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (contextChanged) { setError('個案、使用身分或任務已改變，這次沒有送出，請先重新確認'); return; }
    const missing: Record<string, string> = {};
    if (!form.occurredDate) missing.occurredDate = '請填寫紀錄的發生日期';
    if (!form.occurredTime) missing.occurredTime = '請填寫紀錄的發生時間';
    if (form.occurredDate && form.occurredTime && !validLocalDateTime(`${form.occurredDate}T${form.occurredTime}`)) missing.occurredDate = '請確認紀錄的日期與時間是否有效';
    if (!form.content.trim()) missing.content = '請填寫照顧紀錄內容';
    else if(incompleteRecordPreset(form.content))missing.content='請在開頭後補充實際情況';
    if (!form.source.trim()) missing.source = '請填寫資訊來源';
    if (form.needsAction) {
      if (!form.responsibilityKind) missing.responsibilityKind = '請選擇責任類型';
      if (!form.activityCategory) missing.activityCategory = '請選擇照顧活動分類';
      if (!form.temporalPattern) missing.recurrence = '請選擇發生方式';
      if (form.temporalPattern?.recurrence === 'ONE_TIME' && !form.temporalPattern.date) missing.needDate = '請填寫單次協助的發生日期';
      if (!form.careTime) missing.daypart = '請選擇照顧時段';
      if (!form.assignee) missing.assignee = '請選擇協助成員';
      if (!form.responseRequestedBy || !validLocalDateTime(form.responseRequestedBy)) missing.responseRequestedBy = '請填寫有效的希望回覆時間';
      if (!form.dueAt || !validLocalDateTime(form.dueAt)) missing.dueAt = '請填寫有效的處理事項期限';
    }
    setFieldErrors(missing);
    if (Object.keys(missing).length) {
      setError('尚未送出，請完成下方標示的欄位');
      const first = event.currentTarget?.querySelector<HTMLElement>(`[name="${Object.keys(missing)[0]}"]`);
      const disclosure = first?.closest('details');
      if (disclosure) disclosure.open = true;
      first?.focus();
      first?.scrollIntoView({ block: 'center' });
      return;
    }
    if (form.needsAction && form.careTime?.exactTime && form.careTime.timeWindow) { setError('請擇一填寫確切時間或時間範圍'); return; }
    if (!activePath || !scopeOptions.includes(form.sharingScope) || (form.needsAction && !assigneeOptions.some(({ participant }) => participant.identityId === form.assignee?.identityId && participant.membershipId === form.assignee?.membershipId))) { setError('目前無法用這個身分、資料用途、查看範圍或協助對象送出'); return; }
    const result = addUpdate(form, context);
    if (!result.ok) { setError(result.message); return; }
    navigate(result.actionId ? `/v2/prototype/cases/${caseId}/actions#action-${result.actionId}` : result.questionId ? `/v2/prototype/cases/${caseId}/questions#question-${result.questionId}` : `/v2/prototype/cases/${caseId}/timeline`);
  };
  return (
    <section className="v2-page v2-form-page">
      <header className="v2-page-heading"><p className="eyebrow">{workspaceCase?.displayName ?? '虛構展示個案'}｜虛構展示個案</p><h1>{TASK_LABELS[task]}</h1><p>{task === 'question' ? '記下想確認的問題，有權查看的成員可以自願回覆' : task === 'help' ? '說明需要什麼協助，再確認邀請對象與安排' : '先記下重要變化，再確認來源與誰可以查看'}</p></header>
      <Link className="text-button" to={returnPath}>返回{search.get('returnTo') === 'actions' ? '協助進度' : search.get('returnTo') === 'timeline' ? '照顧動態' : search.get('returnTo') === 'questions' ? '問題與回覆' : '個案首頁'}</Link>
      {(task === 'question' || form.kind === 'QUESTION') && <section className="v2-card" role="note"><h2>不必指定誰回答</h2><p>不必指定專業人員，送出後可在問題頁查看與回覆</p><p>系統不會催回覆，急事請直接聯絡；提出問題不代表有人必須立即回答</p></section>}
      {task === 'help' && <p role="note">這會記錄照顧安排並建立協助邀請，對方明確接受前，尚未接手責任</p>}
      {contextChanged && <div className="form-message error" role="alert"><p>個案、使用身分或任務已改變，原填寫內容尚未送出</p><button className="secondary-button" type="button" onClick={restart}>清除草稿並使用目前個案與身分</button></div>}
      {!activePath && <p role="alert">目前沒有可用的記錄權限，請返回個案首頁確認使用身分</p>}

      <form className="v2-card form-stack v2-quick-update" onSubmit={submit} noValidate>
        {error && <p className="form-message error" role="alert">{error}</p>}
        <h2>{task === 'help' ? '需要什麼幫忙？' : task === 'question' ? '想確認什麼問題？' : '記下這次照顧情況'}</h2>
        <p className="v2-quick-help">{task === 'help' ? '選擇或寫下需要的協助，再確認找誰、時間與分享範圍' : '內容、來源與日期時間必填，送出前請確認分享範圍'}</p>
        {task === 'record' && <label>類型<select value={form.kind} onChange={(event) => update('kind', event.target.value as NewUpdateInput['kind'])}><option value="OBSERVATION">觀察</option><option value="ARRANGEMENT">照顧安排</option><option value="QUESTION">問題</option></select></label>}

        <fieldset className="v2-quick-presets"><legend>{task === 'help' ? '先選一種常用協助' : '選擇常用內容，或直接輸入'}</legend>
          <div className="v2-quick-source-options">{QUICK_ENTRY_PRESETS[task === 'help' ? 'help' : task === 'question' ? 'question' : 'record'].map(preset=><button type="button" className="secondary-button" key={preset.id} onClick={()=>choosePreset(preset)}>{preset.label}</button>)}</div>
          <small>請選符合實際情況的內容，送出前都可以修改。已有自訂文字時不會被選項覆蓋。</small>
        </fieldset>
        {pendingPreset&&<div className="text-choice-confirm"><p role="status">已保留你寫的內容與設定，要套用「{pendingPreset.label}」的類型與安排嗎？自訂文字會保留</p><div className="text-choice-options"><button className="secondary-button" type="button" onClick={()=>applyPreset(pendingPreset)}>套用選項設定</button><button className="secondary-button" type="button" onClick={()=>{focusChoice(pendingPreset.label);setPendingPreset(null);}}>保留原內容與設定</button></div></div>}
        <label>內容<textarea rows={3} name="content" aria-invalid={Boolean(fieldErrors.content)} aria-describedby={fieldErrors.content ? "update-error-content" : undefined} value={form.content} onChange={(event) => update('content', event.target.value)} placeholder={task === 'help' ? '例如：想請人幫忙聯絡下週的餐點安排' : '例如：今天沐浴時注意到左手臂有一小片泛紅，長輩表示沒有疼痛'} required />{hint("content")}</label>
        {form.needsAction && <label>邀請哪位展示成員幫忙<select name="assignee" aria-invalid={Boolean(fieldErrors.assignee)} aria-describedby={fieldErrors.assignee ? "update-error-assignee" : undefined} value={form.assignee ? `${form.assignee.identityId}|${form.assignee.membershipId}` : ''} onChange={(event) => { const matches = assigneeOptions.filter(({ participant }) => `${participant.identityId}|${participant.membershipId}` === event.target.value); if (matches.length > 1) throw new Error('MULTIPLE_EXACT_ASSIGNEE_OPTIONS'); const option = matches[0]; update('assignee', option?.participant); update('assigneeDisplayRole', option?.displayRole); }}><option value="">請選擇協助成員</option>{assigneeOptions.map((option) => <option value={`${option.participant.identityId}|${option.participant.membershipId}`} key={`${option.participant.identityId}|${option.participant.membershipId}`}>{option.displayName}（{DEMO_ROLE_LABELS[option.displayRole]}）</option>)}</select>{hint("assignee")}</label>}
        {form.needsAction && assigneeOptions.length === 0 && <p role="status">目前沒有可邀請的成員</p>}
        {task !== 'help' && <div className="v2-quick-source" role="group" aria-label="快速選擇資訊來源">
          <p>這些資訊從哪裡來？選擇符合實際情況的來源，也可以自行填寫</p>
          <div className="v2-quick-source-options">{SOURCE_CHOICES.map((source) => <button className="secondary-button" type="button" key={source} aria-pressed={form.source === source} onClick={() => chooseSource(source)}>{source}</button>)}</div>
        </div>}
        {pendingSource&&<div className="text-choice-confirm"><p role="status">已保留你寫的來源，要改用「{pendingSource}」嗎？</p><div className="text-choice-options"><button className="secondary-button" type="button" onClick={()=>{focusChoice(pendingSource);update('source',pendingSource);}}>改用這個來源</button><button className="secondary-button" type="button" onClick={()=>{focusChoice(pendingSource);setPendingSource(null);}}>保留原來源</button></div></div>}
        <p className="v2-quick-help">目前來源：{form.source || '尚未選擇'}</p>
        <details className="v2-quick-details"><summary>其他來源或補充說明</summary>
        <label>來源<input name="source" aria-invalid={Boolean(fieldErrors.source)} aria-describedby={fieldErrors.source ? "update-error-source" : undefined} value={form.source} onChange={(event) => update('source', event.target.value)} placeholder="例如：家屬電話回報、日照服務觀察" required />{hint("source")}</label>
        <p className="v2-quick-help">可補充誰告知、透過什麼方式得知，不確定時請先確認</p>
        </details>
        <details className="v2-quick-details"><summary>發生時間：{form.occurredDate} {form.occurredTime} · 修改</summary>
        <div className="v2-form-row"><label>發生日期<input type="date" name="occurredDate" aria-invalid={Boolean(fieldErrors.occurredDate)} aria-describedby={fieldErrors.occurredDate ? "update-error-occurredDate" : undefined} value={form.occurredDate} onChange={(event) => update('occurredDate', event.target.value)} required />{hint("occurredDate")}</label>
          <label>發生時間<input type="time" name="occurredTime" aria-invalid={Boolean(fieldErrors.occurredTime)} aria-describedby={fieldErrors.occurredTime ? "update-error-occurredTime" : undefined} value={form.occurredTime} onChange={(event) => update('occurredTime', event.target.value)} required />{hint("occurredTime")}</label></div>
        <p className="v2-quick-help">預填的是展示日期與時間，請依這筆紀錄的實際情況確認或修改</p>
        </details>
        <label>誰可以查看<select value={form.sharingScope} onChange={(event) => update('sharingScope', event.target.value as SharingScope)}>{scopeOptions.map((scope) => <option value={scope} key={scope}>{UX_SHARING_SCOPE_LABELS[scope]}</option>)}</select></label>
        {form.sharingScope === 'DIRECT_PARTICIPANTS' && <p className="v2-scope-note">{DIRECT_PARTICIPANTS_EXPLANATION}</p>}
        <details className="v2-quick-details">
          <summary>查看本次使用身分與資料用途</summary>
          <div className="form-stack">
        <div className="v2-form-row"><label>本次使用身分<input value={activePath ? DEMO_ROLE_LABELS[activePath.grant.actingRole] : '目前沒有可用身分'} readOnly /></label>
          <label>這次資料的用途<input value={activePath?.grant.purpose ?? '目前沒有可用目的'} readOnly /></label></div>
        <p className="v2-scope-note">{PURPOSE_EXPLANATION}</p>
          <p className="v2-quick-help">這是虛構資料 Prototype，仍依目前身分與個案授權檢查，不代表正式 Backend 驗證</p>
          </div>
        </details>
        {task !== 'help' && <label className="v2-check"><input type="checkbox" checked={form.needsAction} onChange={(event) => toggleActionInvitation(event.target.checked)} /><span>這筆紀錄需要邀請成員協助處理</span></label>}
        {form.needsAction && <div className="v2-followup-fields v2-quick-invitation"><h2>邀請成員協助</h2><p>請補齊協助內容與時間，送出後仍需等待對方接受</p><details className="v2-quick-details"><summary>{form.responsibilityKind && form.activityCategory ? `${RESPONSIBILITY_KIND_LABELS[form.responsibilityKind]} · ${CARE_ACTIVITY_CATEGORY_LABELS[form.activityCategory]} · ${form.temporalPattern?.recurrence === 'DAILY' ? '每天' : `單次 ${form.temporalPattern?.date ?? ''}`} · ${form.careTime ? DAYPART_LABELS[form.careTime.daypart] : '尚未選時段'}（可修改）` : '自行設定協助類型與時間（必填）'}</summary><div className="form-stack"><label>責任類型<select name="responsibilityKind" aria-invalid={Boolean(fieldErrors.responsibilityKind)} aria-describedby={fieldErrors.responsibilityKind ? "update-error-responsibilityKind" : undefined} value={form.responsibilityKind ?? ''} onChange={(event) => update('responsibilityKind', (event.target.value || undefined) as PrototypeResponsibilityKind | undefined)}><option value="">請選擇這項責任的性質</option>{Object.entries(RESPONSIBILITY_KIND_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>{hint("responsibilityKind")}</label><p className="v2-scope-note">「聯絡／協調」不代表此人會親自提供照顧；「實際照顧」表示接受後預期由本人執行指定事項</p><label>照顧活動分類<select name="activityCategory" aria-invalid={Boolean(fieldErrors.activityCategory)} aria-describedby={fieldErrors.activityCategory ? "update-error-activityCategory" : undefined} value={form.activityCategory ?? ''} onChange={(event) => update('activityCategory', (event.target.value || undefined) as PrototypeCareActivityCategory | undefined)}><option value="">請選擇家人容易理解的分類</option>{Object.entries(CARE_ACTIVITY_CATEGORY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>{hint("activityCategory")}</label>
          <div className="v2-form-row"><label>發生方式<select name="recurrence" aria-invalid={Boolean(fieldErrors.recurrence)} aria-describedby={fieldErrors.recurrence ? "update-error-recurrence" : undefined} value={form.temporalPattern?.recurrence ?? ''} onChange={(event) => update('temporalPattern', { recurrence: event.target.value as PrototypeRecurrence })}><option value="DAILY">每天</option><option value="ONE_TIME">單次</option></select>{hint("recurrence")}</label>{form.temporalPattern?.recurrence === 'ONE_TIME' && <label>發生日期<input type="date" name="needDate" aria-invalid={Boolean(fieldErrors.needDate)} aria-describedby={fieldErrors.needDate ? "update-error-needDate" : undefined} value={form.temporalPattern.date ?? ''} onChange={(event) => update('temporalPattern', { recurrence: 'ONE_TIME', date: event.target.value })} />{hint("needDate")}</label>}</div><div className="v2-form-row"><label>時段<select name="daypart" aria-invalid={Boolean(fieldErrors.daypart)} aria-describedby={fieldErrors.daypart ? "update-error-daypart" : undefined} value={form.careTime?.daypart ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, daypart: event.target.value as PrototypeDaypart })}>{Object.entries(DAYPART_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>{hint("daypart")}</label>
          <label>時間彈性<select value={form.careTime?.flexibility ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, flexibility: event.target.value as PrototypeTimeFlexibility })}>{Object.entries(TIME_FLEXIBILITY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div><details className="v2-quick-details"><summary>補充精確時間或時間範圍（選填）</summary><div className="v2-form-row"><label>確切時間（選填）<input type="time" value={form.careTime?.exactTime ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, exactTime: event.target.value || undefined, timeWindow: undefined })} /></label>
          <label>時間範圍（選填）<span className="v2-form-row"><input aria-label="時間範圍開始" type="time" value={form.careTime?.timeWindow?.start ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, exactTime: undefined, timeWindow: event.target.value ? { start: event.target.value, end: form.careTime?.timeWindow?.end ?? '' } : undefined })} /><input aria-label="時間範圍結束" type="time" value={form.careTime?.timeWindow?.end ?? ''} onChange={(event) => update('careTime', { ...form.careTime!, exactTime: undefined, timeWindow: event.target.value ? { start: form.careTime?.timeWindow?.start ?? '', end: event.target.value } : undefined })} /></span></label></div></details></div></details>
          <details className="v2-quick-details"><summary>希望回覆：{form.responseRequestedBy?.replace('T',' ')}／希望完成：{form.dueAt?.replace('T',' ') ?? '尚未設定'} · 修改</summary><div className="form-stack">
          <label>希望回覆時間<input type="datetime-local" name="responseRequestedBy" aria-invalid={Boolean(fieldErrors.responseRequestedBy)} aria-describedby={fieldErrors.responseRequestedBy ? "update-error-responseRequestedBy" : undefined} value={form.responseRequestedBy ?? ''} onChange={(event) => update('responseRequestedBy', event.target.value)} />{hint("responseRequestedBy")}</label>
          <label>希望完成時間（待對方確認）<input type="datetime-local" name="dueAt" aria-invalid={Boolean(fieldErrors.dueAt)} aria-describedby={fieldErrors.dueAt ? "update-error-dueAt" : undefined} value={form.dueAt} onChange={(event) => update('dueAt', event.target.value)} />{hint("dueAt")}</label></div></details><p>系統不會催對方回覆，對方接受後才算接手</p></div>}
        <section className="v2-quick-review" aria-label="送出前確認">
          <h2>送出前確認</h2>
          {form.needsAction && form.assignee && <p role="note">{recipientReminderMessage(state, caseId, form.assignee, new Date(state.servicePreviewTime ?? SERVICE_PREVIEW_TIMES[0].value))}</p>}
          <p>誰可以查看：{UX_SHARING_SCOPE_LABELS[form.sharingScope]}</p>
          <p>{form.needsAction ? '這次會建立照顧紀錄並送出協助邀請，對方尚未接受' : form.kind === 'QUESTION' ? '這次只記錄問題，不會自動通知或指定回覆者' : '這次只建立照顧紀錄，不會送出協助邀請'}</p>
        </section>
        {error && <p className="form-message error" role="status">{error}</p>}
        <div className="v2-form-actions"><button className="primary-button" type="submit" disabled={contextChanged || !activePath || (form.needsAction && assigneeOptions.length === 0)}>{form.needsAction ? '送出邀請' : task === 'question' ? '記錄問題' : '記錄照顧情況'}</button><button className="secondary-button" type="button" onClick={() => navigate(returnPath)}>取消</button></div>
      </form>
      <details className="v2-card v2-quick-details"><summary>其他展示工具</summary>
      <div className="v2-card v2-ai-entry"><div><strong>想先把一段照顧描述整理成草稿？</strong><p>AI 整理助手是虛構資料 Prototype，不會直接建立正式照顧紀錄</p></div><Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/ai-care-draft`}>使用 AI 整理助手</Link></div>
      </details>
    </section>
  );
}
