import {useLayoutEffect,useState} from 'react';
import {useFormDraft} from './memoryDrafts';
import {replyBodyValid,type QuestionReplyThread} from './questionReplies';
import type {CoreCommandRun} from './CoreV2Panels';
const presets=['目前知道的是：','這件事需要再確認'];
export function CoreQuestionReplies({thread,resolved,busy,run}:{thread:QuestionReplyThread;resolved:boolean;busy:boolean;run:CoreCommandRun}){
 const draft=useFormDraft(`reply:${thread.question_id}`),[body,setBody]=useState(''),[preset,setPreset]=useState('');
 useLayoutEffect(()=>{const input=draft.ref.current?.elements.namedItem('body');if(input instanceof HTMLTextAreaElement)setBody(input.value);},[thread.question_id]);
 return <section aria-label="問題回覆"><p>提問者：{thread.asked_by_display_name}</p>{thread.replies.map(reply=><article key={reply.reply_id}><p>{reply.author_display_name}{reply.is_own?'（你）':''} · {new Date(reply.replied_at).toLocaleString('zh-TW')}</p><p className="core-preserve-lines">{reply.body}</p></article>)}
 <details><summary>{thread.can_reply&&!resolved?'自願補充回覆':'查看回覆與暫存文字'}</summary><p>回覆是自願的，不代表接手工作，也不會標示問題已解決；不要求下班回覆</p>
 {!thread.can_reply&&<p>{resolved?'問題已解決，不能新增回覆；未送出文字可複製保留':thread.is_asker?'你可以確認問題進度，回覆由受邀協作者自願補充':'目前沒有本題的回覆權限'}</p>}
 <form hidden={(!thread.can_reply||resolved)&&!body} ref={draft.ref} onInput={draft.capture} onChange={draft.capture} onSubmit={async event=>{event.preventDefault();draft.capture();if(!thread.can_reply||resolved||!replyBodyValid(body))return;if(await run('question_reply',{question_id:thread.question_id,body},false,draft.key)){draft.saved();setBody('');setPreset('');const disclosure=draft.ref.current?.closest('details');if(disclosure)disclosure.open=false;}}}>
 {thread.can_reply&&!resolved&&<label>常用文字（可選）<select value={preset} disabled={busy} onChange={event=>{const next=event.target.value;if(!body||body===preset){setBody(next);const input=draft.ref.current?.elements.namedItem('body');if(input instanceof HTMLTextAreaElement){input.value=next;draft.capture();}}setPreset(next);}}><option value="">自己寫</option>{presets.map(value=><option key={value}>{value}</option>)}</select></label>}
 <label>補充內容<textarea name="body" value={body} readOnly={!thread.can_reply||resolved} disabled={busy} onChange={event=>setBody(event.target.value)} /></label>
 <small>{Array.from(body).length}／300 字</small>{thread.can_reply&&!resolved&&<button className="core-primary" disabled={busy||!replyBodyValid(body)}>送出回覆</button>}
 </form></details></section>;
}
