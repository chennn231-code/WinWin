import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePrototype } from '../state/PrototypeProvider';
import { visibleQuestionsForCurrentActor, currentActorCanViewTimelineEntry, updateGrantPaths } from '../state/caseCollaborationSelectors';
import { canAnswerQuestion, questionReplyContext, visibleQuestionAnswers, validQuestionReply, QUESTION_REPLY_CHOICES } from '../state/questionReplies';
import { demoQuestionOperationAvailability } from '../state/prototypeState';
import { QUESTION_STATUS_LABELS, DEMO_ROLE_LABELS } from '../data/mockData';
import { UX_SHARING_SCOPE_LABELS } from '../data/uxCopy';
import { formatPrototypeDateTime } from '../data/careActivityPresentation';
import { focusRouteTarget } from '../navigation/focusRouteTarget';
import type { PrototypeQuestion } from '../types/prototype';

const GROUPS = [ ['confirm','待你確認'], ['reply','可以回覆'], ['waiting','等待中'], ['resolved','已解決'] ] as const;
type Draft = { context:string; text:string };

function ReplyEditor({ label, hasDraft, successSequence, children }: PropsWithChildren<{ label:string; hasDraft:boolean; successSequence:number }>) {
  const [open,setOpen] = useState(hasDraft);
  const previousSuccess = useRef(successSequence);
  useEffect(() => {
    if (successSequence !== previousSuccess.current && !hasDraft) setOpen(false);
    previousSuccess.current = successSequence;
  },[successSequence,hasDraft]);
  return <details className="v2-reply-editor" open={open} onToggle={event=>setOpen(event.currentTarget.open)}><summary>{label}</summary>{children}</details>;
}

export function PrototypeQuestionsPage() {
  const { state } = usePrototype();
  const { caseId = 'demo-case' } = useParams();
  const actor = state.demoActorSelections[caseId]?.participant;
  return <QuestionWorkspace key={`${caseId}:${state.currentAccountId}:${actor?.identityId}:${actor?.membershipId}`} caseId={caseId} />;
}
function QuestionWorkspace({caseId}:{caseId:string}) {
  const { state, answerQuestion, markQuestionResolved } = usePrototype();
  const questions = visibleQuestionsForCurrentActor(state, caseId);
  const [drafts,setDrafts] = useState<Record<string,Draft>>({});
  const [feedback,setFeedback] = useState<{id:string;text:string;sequence:number} | null>(null);
  const [error,setError] = useState<{id:string;text:string} | null>(null);
  const previousFeedback = useRef(0);
  const previousResolvedDrafts = useRef(new Set<string>());
  useEffect(() => {
    const resolvedDrafts = new Set(questions.filter(question => question.status === 'RESOLVED' && drafts[question.id]?.text && drafts[question.id].context === questionReplyContext(state,question.id)).map(question=>question.id));
    for (const id of resolvedDrafts) {
      if (previousResolvedDrafts.current.has(id)) continue;
      const card = document.getElementById(`question-${id}`);
      for (let parent = card?.parentElement; parent; parent = parent.parentElement) if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    previousResolvedDrafts.current = resolvedDrafts;
  },[state,drafts]);

  useEffect(() => {
    setDrafts(current => Object.fromEntries(Object.entries(current).filter(([id,draft]) => draft.context === questionReplyContext(state,id))));
  },[state]);
  useEffect(() => {
    if (!feedback || feedback.sequence === previousFeedback.current) return;
    previousFeedback.current = feedback.sequence;
    focusRouteTarget(`#question-feedback-${feedback.id}`);
  },[feedback]);
  const groupFor = (question:PrototypeQuestion) => question.status === 'RESOLVED' ? 'resolved' : question.status === 'ANSWERED' && demoQuestionOperationAvailability(state,question.id).allowed ? 'confirm' : canAnswerQuestion(state,question.id) ? 'reply' : 'waiting';
  const showResult = (id:string,text:string) => { setError(null);setFeedback(current => ({id,text,sequence:(current?.sequence ?? 0)+1})); };
  return <section className="v2-page v2-questions-page">
    <header className="v2-page-heading"><p className="eyebrow">照顧中的疑問</p><h1>問題與回覆</h1><p>方便時再回就好，看到問題不代表需要負責</p></header>
    {updateGrantPaths(state,caseId).length === 1 && <Link className="secondary-button" to={`/v2/prototype/cases/${caseId}/updates/new?task=question&returnTo=questions`}>提出問題</Link>}
    <p className="v2-scope-note">系統不會催回覆，急事請直接聯絡。回覆不會建立工作，也不會自動標示問題已解決</p>
    {GROUPS.map(([id,label]) => {
      const items = questions.filter(q => groupFor(q) === id);
      return items.length ? <details className="v2-question-group" key={id} open={id !== 'resolved' ? true : undefined}><summary>{label} · {items.length} 項</summary>{items.map(question => {
        const context = questionReplyContext(state,question.id);
        const text = context && drafts[question.id]?.context === context ? drafts[question.id].text : '';
        const source = state.timeline.find(entry => entry.id === question.sourceTimelineEntryId && entry.caseId === caseId && currentActorCanViewTimelineEntry(state,entry));
        const canReply = canAnswerQuestion(state,question.id);
        const answers = visibleQuestionAnswers(state,question);
        const change = (value:string) => { if(context) setDrafts(current => ({...current,[question.id]:{context,text:value}})); };
        return <article className="v2-card v2-question-card" key={question.id} id={`question-${question.id}`}>
          <span className="v2-scope-note">{QUESTION_STATUS_LABELS[question.status]}</span><h2>{question.text}</h2>
          <p className="v2-question-byline">{question.askedBy}提出{source ? ` · ${formatPrototypeDateTime(source.recordedAt)}` : ''}</p>
          {source && <small>誰可以查看：{UX_SHARING_SCOPE_LABELS[source.sharingScope]}，回覆沿用相同範圍</small>}
          {answers.map(answer => <blockquote className="v2-question-answer" key={answer.id}><p>{answer.summary}</p><small>{DEMO_ROLE_LABELS[answer.authorDisplayRole]} · {formatPrototypeDateTime(answer.recordedAt)}</small></blockquote>)}
          {!answers.length && <p className="v2-scope-note">目前還沒有可見的回覆</p>}
          {feedback?.id === question.id && <p className="v2-toast" id={`question-feedback-${question.id}`} tabIndex={-1} role="status">{feedback.text}</p>}
          {error?.id === question.id && <p role="alert" className="form-message error">{error.text}</p>}
          {(canReply || text) && <ReplyEditor label={canReply ? answers.length ? '補充回覆' : '回覆這個問題' : '查看未送出的文字'} hasDraft={Boolean(text)} successSequence={feedback?.id === question.id ? feedback.sequence : 0}>
            <form className="form-stack" onSubmit={event => {
              event.preventDefault();
              if (!validQuestionReply(text)) {setError({id:question.id,text:'請填寫 1 至 300 字的完整回覆'});return;}
              const result = answerQuestion(question.id,text,context ?? '');
              if(!result.ok) {setError({id:question.id,text:result.message});return;}
              setDrafts(current => { const next={...current};delete next[question.id];return next; });showResult(question.id,'回覆已送出，問題仍待確認');
            }}>
              {canReply && <div className="v2-quick-source-options">{QUESTION_REPLY_CHOICES.map(choice => <button className="secondary-button" type="button" key={choice} onClick={() => {if(!text.trim() || QUESTION_REPLY_CHOICES.some(item=>item===text.trim()))change(choice);}}>{choice}</button>)}</div>}
              <label>回覆內容<textarea rows={3} value={text} readOnly={!canReply} onChange={event=>change(event.target.value)} aria-describedby={`reply-length-${question.id}`} /></label>
              <small id={`reply-length-${question.id}`}>{text.trim().length} / 300 字 · 身分與時間會自動記錄</small>
              {canReply ? <button className="primary-button" type="submit" disabled={!validQuestionReply(text)}>送出回覆</button> : <p>問題已解決或目前無法回覆，文字尚未送出，可自行複製保留</p>}
            </form>
          </ReplyEditor>}
          {demoQuestionOperationAvailability(state,question.id).allowed && <div className="v2-question-resolution"><p>確認問題已處理好，再標示解決</p><button className="secondary-button" type="button" onClick={()=>{
            const result=markQuestionResolved(question.id);if(!result.ok){setError({id:question.id,text:result.message});return;}showResult(question.id,'已將問題標示為已解決');
          }}>標示問題已解決</button></div>}
        </article>;
      })}</details> : null;
    })}
    {!questions.length && <p>目前沒有可見的問題</p>}
  </section>;
}
