// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {CoreQuestionReplies} from '../src/core-mvp/CoreQuestionReplies';
import {MemoryDrafts,DraftScope} from '../src/core-mvp/memoryDrafts';
import {QuestionReplyRepository,replyBodyValid,type QuestionReplyThread} from '../src/core-mvp/questionReplies';
import {decodeV2Preview,decodeV3Preview} from '../src/core-mvp/v2Collaboration';
const thread:QuestionReplyThread={question_id:'11111111-1111-4111-8111-111111111111',asked_by_display_name:'合成提問者',is_asker:false,can_reply:true,replies:[]};
let root:Root,host:HTMLDivElement,store:MemoryDrafts;const run=vi.fn();
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});store=new MemoryDrafts();run.mockReset().mockResolvedValue(true);host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
async function render(resolved=false){await act(async()=>root.render(<DraftScope store={store} scope="synthetic"><CoreQuestionReplies thread={{...thread,can_reply:!resolved}} resolved={resolved} busy={false} run={run}/></DraftScope>));}
const input=()=>host.querySelector('textarea')!;
async function type(body:string){await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(input(),body);input().dispatchEvent(new Event('input',{bubbles:true}));});}
async function choose(body:string){await act(async()=>{const select=host.querySelector('select')!;select.value=body;select.dispatchEvent(new Event('change',{bubbles:true}));});}
it('keeps an opened editor and focus after clearing, and only submits complete text',async()=>{
 await render();host.querySelector('details')!.open=true;input().focus();await type('合成文字');await type('');
 expect(host.querySelector('details')!.open).toBe(true);expect(document.activeElement).toBe(input());expect(host.querySelector('button')!.disabled).toBe(true);
 await type('目前知道的是：');expect(host.querySelector('button')!.disabled).toBe(true);
 await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));expect(run).not.toHaveBeenCalled();
 await type('可自願補充');await act(async()=>host.querySelector('button')!.click());expect(run).toHaveBeenCalledWith('question_reply',{question_id:thread.question_id,body:'可自願補充'},false,expect.any(String));
});
it('allows changing suggested text without overwriting a custom response',async()=>{
 await render();await choose('目前知道的是：');expect(input().value).toBe('目前知道的是：');await choose('這件事需要再確認');expect(input().value).toBe('這件事需要再確認');
 await type('自己的合成說明');await choose('目前知道的是：');expect(input().value).toBe('自己的合成說明');
});
it('retains a draft through remount and makes it copyable when the question resolves',async()=>{
 await render();await type('尚未送出的合成說明');store.capture();await act(async()=>root.render(null));await render(true);
 expect(input().value).toBe('尚未送出的合成說明');expect(input().readOnly).toBe(true);expect(host.querySelector('details')!.open).toBe(true);expect(host.querySelector('button')).toBeNull();
});
it('keeps text when the write is uncertain',async()=>{
 run.mockResolvedValue(false);await render();await type('斷線時保存草稿');host.querySelector('details')!.open=true;
 await act(async()=>host.querySelector('button')!.click());expect(input().value).toBe('斷線時保存草稿');expect(host.querySelector('details')!.open).toBe(true);
});
it('counts Unicode codepoints consistently with PostgreSQL and denies an incomplete preset',async()=>{
 expect(replyBodyValid('🙂'.repeat(300))).toBe(true);expect(replyBodyValid('🙂'.repeat(301))).toBe(false);expect(replyBodyValid('\u200b')).toBe(false);expect(replyBodyValid('目前知道的是：')).toBe(false);
 const rpc=vi.fn(),repository=new QuestionReplyRepository(rpc);await expect(repository.reply('identity','case',thread.question_id,'目前知道的是：','key')).rejects.toThrow('WINWIN_INVALID_INPUT');expect(rpc).not.toHaveBeenCalled();
});
it('V2 never accepts six-capability consent, and V3 requires explicit source version',()=>{
 const terms={profile_id:'BASIC_COLLABORATOR',profile_version:3,intent:'UPGRADE',source_profile_version:2,target_membership_id:thread.question_id,source_invitation_id:thread.question_id,source_relationship_id:thread.question_id,source_grant_id:thread.question_id,case_id:thread.question_id,recipient_identity_id:thread.question_id,valid_from:'2026-12-01T00:00:00Z',valid_until:'2027-01-01T00:00:00Z',expires_at:'2026-12-08T00:00:00Z',capability_scope_tuples:['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','QUESTION_ANSWER','RECORD_VIEW'].map(capability=>({capability,scope:'RECORD'}))};
 const p={preview_id:thread.question_id,preview_expires_at:'2026-12-01T00:15:00Z',terms,terms_hash:'a'.repeat(64)};
 expect(decodeV3Preview(p).terms).toEqual(terms);expect(()=>decodeV2Preview(p)).toThrow('WINWIN_INVALID_RESPONSE');expect(()=>decodeV3Preview({...p,terms:{...terms,source_profile_version:null}})).toThrow('WINWIN_INVALID_RESPONSE');
});

it('treats a malformed write receipt as uncertain so the same operation key can recover it',async()=>{
 const rpc=vi.fn().mockResolvedValue({reply_id:thread.question_id}),repository=new QuestionReplyRepository(rpc);
 await expect(repository.reply('identity','case',thread.question_id,'合成回覆','same-key')).rejects.toThrow('UNAVAILABLE');
 expect(rpc.mock.calls[0][1].p_idempotency_key).toBe('same-key');
});
it('hides the empty read-only form while leaving it mounted for later draft restoration',async()=>{
 await render(true);expect(host.querySelector('form')!.hidden).toBe(true);expect(input()).not.toBeNull();
});


it('does not misleadingly select a preset over custom text and appends only on request',async()=>{
 await render();await type('自己的合成說明');await choose('這件事需要再確認');expect(input().value).toBe('自己的合成說明');expect(host.querySelector('select')!.value).toBe('');expect(host.textContent).toContain('已保留你寫的內容');
 await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='加在後面')!.click());expect(input().value).toBe('自己的合成說明\n這件事需要再確認');expect(document.activeElement).toBe(host.querySelector('select'));expect(run).not.toHaveBeenCalled();
});
it('keeps a long custom reply when appending would exceed the limit',async()=>{
 await render();await type('字'.repeat(299));await choose('這件事需要再確認');await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='加在後面')!.click());expect(input().value).toBe('字'.repeat(299));expect(host.textContent).toContain('超過 300 字');expect(run).not.toHaveBeenCalled();
});
