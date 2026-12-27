// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {ProfessionalRecordForm} from '../src/v2/components/ProfessionalRecordForm';
import {EMPTY_PROFESSIONAL_RECORD_DRAFT} from '../src/v2/state/professionalRecordState';
let root:Root,host:HTMLDivElement;
const publish=vi.fn(()=>null);
const button=(label:string)=>[...host.querySelectorAll('button')].find(e=>e.textContent===label)!;
async function render(valid=true){
 const draft=structuredClone(EMPTY_PROFESSIONAL_RECORD_DRAFT);
 if(valid)Object.assign(draft.content,{objectiveObservation:'虛構觀察',serviceProvided:'虛構服務',followUpPlan:'虛構後續'});
 await act(async()=>root.render(<MemoryRouter><ProfessionalRecordForm initialDraft={draft} heading="測試填寫" description="僅虛構資料" submitLabel="發布紀錄" caseDisplayName="虛構個案" onPublish={publish}/></MemoryRouter>));
}
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});HTMLElement.prototype.scrollIntoView=vi.fn();host=document.createElement('div');document.body.append(host);root=createRoot(host);publish.mockClear();});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
it('requires a separate publication click after the preview button changes',async()=>{
 await render();const preview=button('預覽分享內容');expect(preview.type).toBe('button');
 await act(async()=>{preview.click();await new Promise(resolve=>setTimeout(resolve,0));});
 expect(publish).not.toHaveBeenCalled();expect(host.querySelector('#record-preview-heading')).not.toBeNull();expect(document.activeElement?.id).toBe('record-share-preview');
 expect(button('發布紀錄')).not.toBe(preview);expect(preview.type).toBe('button');
 await act(async()=>button('發布紀錄').click());expect(publish).toHaveBeenCalledOnce();
});
it('does not publish through form submission before previewing',async()=>{
 await render();await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));expect(publish).not.toHaveBeenCalled();
});
it('keeps invalid content in editing and focuses the error summary',async()=>{
 await render(false);await act(async()=>{button('預覽分享內容').click();await new Promise(resolve=>setTimeout(resolve,0));});
 expect(publish).not.toHaveBeenCalled();expect(host.querySelector('#record-preview-heading')).toBeNull();expect(document.activeElement?.id).toBe('record-error-summary');expect(button('預覽分享內容')).toBeDefined();
});

it('keeps same-page section navigation available while an edited draft is protected',async()=>{
 await render();const textarea=host.querySelector<HTMLTextAreaElement>('textarea')!;
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(textarea,'新的虛構草稿');textarea.dispatchEvent(new Event('input',{bubbles:true}));});
 await act(async()=>button('取消').click());expect(host.querySelector('[role=dialog]')).not.toBeNull();
 await act(async()=>button('繼續編輯').click());
 await act(async()=>host.querySelector<HTMLAnchorElement>('a[href="#record-observation"]')!.click());expect(host.querySelector('[role=dialog]')).toBeNull();
});
