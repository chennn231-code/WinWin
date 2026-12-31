import type {DatabaseRpc} from './v2Collaboration';
export interface QuestionReply {reply_id:string;author_display_name:string;is_own:boolean;body:string;replied_at:string;}
export interface QuestionReplyThread {question_id:string;asked_by_display_name:string;is_asker:boolean;can_reply:boolean;replies:QuestionReply[];}
const invalid=():never=>{throw new Error('WINWIN_INVALID_RESPONSE');};
const record=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
const text=(v:unknown)=>typeof v==='string'?v:invalid();
const bool=(v:unknown)=>typeof v==='boolean'?v:invalid();
const id=(v:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text(v))?text(v):invalid();
export const replyBodyValid=(body:string)=>{const trimmed=body.replace(/^[\s\u00a0\u200b\u3000\ufeff]+|[\s\u00a0\u200b\u3000\ufeff]+$/g,'');return trimmed!==''&&trimmed!=='目前知道的是：'&&Array.from(trimmed).length<=300;};
export class QuestionReplyRepository {
 constructor(private readonly rpc:DatabaseRpc){}
 async list(identityId:string,caseId:string):Promise<QuestionReplyThread[]>{
  const rows=await this.rpc('winwin_list_question_replies',{p_selected_identity_id:identityId,p_case_id:caseId});if(!Array.isArray(rows))return invalid();
  return rows.map(value=>{const r=record(value);if(!Array.isArray(r.replies))return invalid();return{question_id:id(r.question_id),asked_by_display_name:text(r.asked_by_display_name),is_asker:bool(r.is_asker),can_reply:bool(r.can_reply),replies:r.replies.map(value=>{const reply=record(value),date=text(reply.replied_at);if(!Number.isFinite(Date.parse(date)))invalid();return{reply_id:id(reply.reply_id),author_display_name:text(reply.author_display_name),is_own:bool(reply.is_own),body:text(reply.body),replied_at:date};})};});
 }
 async reply(identityId:string,caseId:string,questionId:string,body:string,key:string){
  if(!replyBodyValid(body))throw new Error('WINWIN_INVALID_INPUT');
  const response=await this.rpc('winwin_reply_to_question',{p_selected_identity_id:identityId,p_case_id:caseId,p_question_id:questionId,p_body:body,p_idempotency_key:key});
  // The write may have committed: malformed success data must retain its operation key.
  try{const r=record(response);id(r.reply_id);if(id(r.question_id)!==questionId||!Number.isFinite(Date.parse(text(r.replied_at))))invalid();}catch{throw new Error('UNAVAILABLE');}
 }
}
