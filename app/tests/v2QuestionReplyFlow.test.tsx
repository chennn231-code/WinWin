// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { PrototypeProvider, usePrototype } from '../src/v2/state/PrototypeProvider';
import { questionReplyContext } from '../src/v2/state/questionReplies';
import { PrototypeQuestionsPage } from '../src/v2/pages/PrototypeQuestionsPage';
import { PrototypeShell } from '../src/v2/components/PrototypeShell';
import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
let root:Root,host:HTMLDivElement,api:ReturnType<typeof usePrototype>;
const descriptor=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'scrollIntoView');
function Capture(){api=usePrototype();return null;}
beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 Object.defineProperty(HTMLElement.prototype,'scrollIntoView',{configurable:true,value:vi.fn()});
 host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();if(descriptor)Object.defineProperty(HTMLElement.prototype,'scrollIntoView',descriptor);else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;});
async function render(family=false, resolvePermission=false){
 const initialState=family?createInitialPrototypeState():selectDemoActor(createInitialPrototypeState(),'demo-case',{identityId:'demo-identity-nurse',membershipId:'demo-membership-nurse'},'NURSE');
 if(resolvePermission)initialState.roleGrants.find(g=>g.membershipId==='demo-membership-nurse')!.capabilities.push('QUESTION_RESOLVE');
 await act(async()=>root.render(<MemoryRouter initialEntries={['/v2/prototype/cases/demo-case/questions#question-skin-question']}><PrototypeProvider initialState={initialState}><Capture/><Routes><Route path="/v2/prototype" element={<PrototypeShell/>}><Route path="cases/:caseId/questions" element={<PrototypeQuestionsPage/>}/></Route></Routes></PrototypeProvider></MemoryRouter>));
}
async function type(text:string){const editor=host.querySelector<HTMLDetailsElement>('.v2-reply-editor')!;if(!editor.open)await act(async()=>{editor.querySelector('summary')!.click();});const input=host.querySelector('textarea')!;await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(input,text);input.dispatchEvent(new Event('input',{bubbles:true}));});}
async function submit(){const button=[...host.querySelectorAll('button')].find(b=>b.textContent==='送出回覆')!;await act(async()=>{button.focus();button.click();});}
it('keeps append-only consecutive replies and refocuses each result',async()=>{
 await render();expect(document.activeElement?.id).toBe('question-skin-question');
 for(const text of ['第一則合成回覆','第二則合成回覆']){
  await type(text);const previous=vi.mocked(HTMLElement.prototype.scrollIntoView).mock.calls.length;await submit();
  expect(document.activeElement?.id).toBe('question-feedback-skin-question');expect(vi.mocked(HTMLElement.prototype.scrollIntoView).mock.calls.length).toBeGreaterThan(previous);
  expect(host.querySelector('textarea')?.value).toBe('');
 }
 expect(host.querySelectorAll('.v2-question-answer')).toHaveLength(3);
 expect(api.state.questions.find(q=>q.id==='skin-question')?.status).toBe('ANSWERED');
});
it('keeps invalid input and rejects empty or too-long content without changing state',async()=>{
 await render();const before=api.state;await type('x'.repeat(301));
 await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(api.state).toBe(before);expect(host.querySelector('textarea')?.value).toBe('x'.repeat(301));expect(host.textContent).toContain('請填寫 1 至 300 字');
});
it('clears an unsent reply when changing full actor context, and hides private questions',async()=>{
 await render();await type('未送出的私有草稿');
 await act(async()=>api.selectActor('demo-case',{identityId:'demo-identity-family',membershipId:'demo-membership-family'},'FAMILY'));
 expect(host.querySelector('textarea')).toBeNull();expect(host.textContent).not.toContain('未送出的私有草稿');
 await act(async()=>api.selectActor('demo-case',{identityId:'demo-identity-nurse',membershipId:'demo-membership-nurse'},'NURSE'));
 expect(host.querySelector('textarea')?.value).toBe('');expect(host.textContent).not.toContain('下週一的午餐由誰準備');
});
it('separately resolves the question and opens its ended group with a visible focused result',async()=>{
 await render(true);const card=host.querySelector('#question-skin-question')!;
 expect(card.querySelector('textarea')).toBeNull();
 const button=[...card.querySelectorAll('button')].find(b=>b.textContent==='標示問題已解決')!;
 await act(async()=>{button.focus();button.click();});
 expect(document.activeElement?.id).toBe('question-feedback-skin-question');expect(document.activeElement?.closest('details')?.open).toBe(true);
 expect(api.state.questions.find(q=>q.id==='skin-question')?.status).toBe('RESOLVED');
 const previous=api.state;await act(async()=>{expect(api.markQuestionResolved('skin-question').ok).toBe(false);});expect(api.state).toBe(previous);
});

it('preserves unsent text for copying when the question is resolved while composing',async()=>{
 await render(false,true);await type('還沒送出但需要保留的文字');
 await act(async()=>{expect(api.markQuestionResolved('skin-question').ok).toBe(true);});
 expect(host.querySelector('textarea')?.value).toBe('還沒送出但需要保留的文字');
 expect(host.querySelector('textarea')?.readOnly).toBe(true);
 for(let parent=host.querySelector('textarea')?.parentElement;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)expect(parent.open).toBe(true);
 expect(host.textContent).toContain('文字尚未送出，可自行複製保留');
 expect([...host.querySelectorAll('button')].some(button=>button.textContent==='送出回覆')).toBe(false);
 const previous=api.state;await act(async()=>{expect(api.answerQuestion('skin-question','遲到的送出',questionReplyContext(api.state,'skin-question')!).ok).toBe(false);});expect(api.state).toBe(previous);
});

it('keeps the editor open and focused when clearing text before rewriting',async()=>{
 await render();await type('一個字');const input=host.querySelector('textarea')!;input.focus();await type('');
 expect(host.querySelector<HTMLDetailsElement>('.v2-reply-editor')?.open).toBe(true);expect(document.activeElement).toBe(input);
 await type('重新寫的合成回覆');await submit();expect(host.querySelector<HTMLDetailsElement>('.v2-reply-editor')?.open).toBe(false);
 expect(document.activeElement?.id).toBe('question-feedback-skin-question');
});
it('allows correcting an unchanged preset, protects custom text and rejects the unfinished starter',async()=>{
 await render();await type('');
 const choice=(text:string)=>[...host.querySelectorAll('button')].find(button=>button.textContent===text)!;
 await act(async()=>choice('目前知道的是：').click());
 expect(choice('送出回覆').disabled).toBe(true);
 await act(async()=>choice('這件事需要再確認').click());expect(host.querySelector('textarea')?.value).toBe('這件事需要再確認');
 await type('我自己輸入的內容');await act(async()=>choice('目前知道的是：').click());expect(host.querySelector('textarea')?.value).toBe('我自己輸入的內容');
});
