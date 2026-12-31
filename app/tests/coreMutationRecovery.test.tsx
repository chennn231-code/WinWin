// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {CollaborationWorkspace} from '../src/core-mvp/CollaborationWorkspace';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/lib/supabase',()=>({supabase:{}}));
vi.mock('../src/core-mvp/collaboration',async original=>({...await original<typeof import('../src/core-mvp/collaboration')>(),coreRpc:mocks.rpc}));
const {webcrypto}=await vi.importActual<{webcrypto:Crypto}>('node:crypto');
let root:Root,host:HTMLDivElement;
const detail={label:'虛構個案',can_publish:true,can_ask:false,can_invite:false,questions:[],actions:[],updates:[]};
const button=(text:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===text)!;
async function render(identityId="owner"){await act(async()=>root.render(<MemoryRouter><CollaborationWorkspace identityId={identityId} caseId="case"/></MemoryRouter>));}
async function settled(){
 // Retry runs while the form may be hidden, so its processing label is absent.
 // The navigation refresh button remains mounted and reflects busy/loading.
 for(let n=0;n<1000&&(button('處理中…')||button('更新資料')?.disabled);n++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,2));});
 expect(button('處理中…')).toBeUndefined();
 expect(button('更新資料')?.disabled).toBe(false);
}
async function publish(text="重複內容的虛構觀察"){
 const content=host.querySelector<HTMLTextAreaElement>('[name=content]')!;
 const disclosure=content.closest('details');
 if(disclosure&&!disclosure.open)await act(async()=>disclosure.querySelector('summary')!.click());
 expect(disclosure?.open).toBe(true);content.value=text;
 host.querySelector<HTMLInputElement>('[name=source]')!.value='虛構本人觀察';
 await act(async()=>content.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await settled();
}
beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 sessionStorage.clear();mocks.rpc.mockReset();host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();sessionStorage.clear();});
it('does not revive an abandoned retry after a successful reread and a later read failure',async()=>{
 let readFails=false;
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details'){if(readFails)throw new Error('UNAVAILABLE');return detail;}throw new Error('UNAVAILABLE');});
 await render();await publish();expect(button('重試剛才操作')).toBeDefined();
 await act(async()=>button('重新讀取資料').click());
 readFails=true;await act(async()=>button('更新資料').click());
 expect(button('重試剛才操作')).toBeUndefined();
 expect(mocks.rpc.mock.calls.filter(([name])=>name==='winwin_care_facts_command')).toHaveLength(1);
});
it('requires explicit confirmation of an uncertain matching operation after reread and keeps its real operation key',async()=>{
 const mutations:Record<string,any>[]=[];let responseLost=true;const saved=new Set<string>();
 mocks.rpc.mockImplementation(async(name,args)=>{
  if(name==='winwin_core_case_details')return detail;
  mutations.push(args);saved.add(args.p_idempotency_key);
  if(responseLost){responseLost=false;throw new Error('UNAVAILABLE');}return{};
 });
 await render();await publish();
 await act(async()=>button('重新讀取資料').click());
 await publish();
 expect(mutations).toHaveLength(1);
 expect(host.textContent).toContain('先前');
 await act(async()=>button('重試剛才操作').click());await settled();
 expect(mutations).toHaveLength(2);expect(mutations[1]).toEqual(mutations[0]);expect(saved.size).toBe(1);
 expect(host.textContent).toContain('不會重複新增');
 // Once the old operation has been explicitly confirmed, an intentional new publication gets a new key.
 await publish();expect(mutations).toHaveLength(3);expect(saved.size).toBe(2);
});
it('retains the draft on a known conflict and blocks blind resubmission until the user rereads',async()=>{
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error('WINWIN_VERSION_CONFLICT');});
 await render();await publish();
 const content=host.querySelector<HTMLTextAreaElement>('[name=content]');
 expect(content).not.toBeNull();expect(content!.value).toBe('重複內容的虛構觀察');
 expect(content!.closest('details')?.open).toBe(true);
 expect(button('重試剛才操作')).toBeUndefined();
 await publish();expect(mocks.rpc.mock.calls.filter(([name])=>name==='winwin_care_facts_command')).toHaveLength(1);
 expect(sessionStorage.length).toBe(0);
});
it('clears protected content on denied authority and does not offer a replay of the denied command',async()=>{
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error('WINWIN_NOT_AUTHORIZED');});
 await render();await publish();
 expect(host.querySelector('[name=content]')).toBeNull();expect(button('重試剛才操作')).toBeUndefined();expect(sessionStorage.length).toBe(0);
});
it('places keyboard focus on the saved result after reloading the protected view',async()=>{
 mocks.rpc.mockImplementation(async name=>name==='winwin_core_case_details'?detail:{});
 await render();await publish();
 expect(document.activeElement?.getAttribute('role')).toBe('status');
 expect(document.activeElement?.textContent).toContain('已保存');
});
it.each(['WINWIN_SESSION_REVOKED','WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED','WINWIN_ACCOUNT_NOT_ELIGIBLE','WINWIN_FUTURE_UNKNOWN_DENIAL'])(
 'retains the uncertain operation key across a denied retry (%s) and a new authenticated visit',async code=>{
 const mutations:Record<string,any>[]=[];const writes=new Set<string>();let phase=0;
 mocks.rpc.mockImplementation(async(name,args)=>{
  if(name==='winwin_core_case_details')return detail;
  mutations.push(args);
  if(phase++===0){writes.add(args.p_idempotency_key);throw new Error('UNAVAILABLE');}
  if(phase===2)throw new Error(code);
  writes.add(args.p_idempotency_key);return{};
 });
 await render();await publish();
 await act(async()=>button('重試剛才操作').click());await settled();
 expect(host.querySelector('[name=content]')).toBeNull();expect(button('重試剛才操作')).toBeUndefined();
 expect(sessionStorage.length).toBe(1);
 await act(async()=>root.render(null));await render(); // Same identity after authentication/authority restoration.
 await publish();expect(mutations).toHaveLength(2);expect(host.textContent).toContain('先前');
 await act(async()=>button('重試剛才操作').click());await settled();
 expect(mutations).toHaveLength(3);expect(mutations[2]).toEqual(mutations[0]);expect(writes.size).toBe(1);
 expect(sessionStorage.length).toBe(0);
});
it('discards a reused key when the server definitively reports a version conflict',async()=>{
 let phase=0;
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error(phase++===0?'UNAVAILABLE':'WINWIN_VERSION_CONFLICT');});
 await render();await publish();await act(async()=>button('重試剛才操作').click());await settled();
 expect(sessionStorage.length).toBe(0);expect(button('重試剛才操作')).toBeUndefined();
});
it('keeps an invalid-input draft and gives corrective feedback instead of a nonexistent retry instruction',async()=>{
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error('WINWIN_INVALID_INPUT');});
 await render();await publish();
 expect(host.querySelector<HTMLTextAreaElement>('[name=content]')?.value).toBe('重複內容的虛構觀察');
 expect(host.querySelector<HTMLTextAreaElement>('[name=content]')?.closest('details')?.open).toBe(true);
 expect(host.textContent).toContain('修正');expect(host.textContent).not.toContain('重試會使用');
 expect(button('重試剛才操作')).toBeUndefined();expect(sessionStorage.length).toBe(0);
});
it('returns focus to the conflict message when another stale submission is attempted',async()=>{
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error('WINWIN_VERSION_CONFLICT');});
 await render();await publish();host.querySelector<HTMLTextAreaElement>('[name=content]')!.focus();
 await publish();expect(document.activeElement?.getAttribute('role')).toBe('alert');
});
it('places focus on the case heading after an explicit reread',async()=>{
 mocks.rpc.mockImplementation(async name=>name==='winwin_core_case_details'?detail:{});
 await render();await act(async()=>button('更新資料').click());
 expect(document.activeElement?.tagName).toBe('H2');expect(document.activeElement?.textContent).toBe('虛構個案');
});

it('keeps the same uncertain key through consecutive denials and authenticated revisits',async()=>{
 const mutations:Record<string,any>[]=[];const writes=new Set<string>();
 mocks.rpc.mockImplementation(async(name,args)=>{
  if(name==='winwin_core_case_details')return detail;
  mutations.push(args);
  if(mutations.length===1){writes.add(args.p_idempotency_key);throw new Error('UNAVAILABLE');}
  if(mutations.length===2)throw new Error('WINWIN_SESSION_REVOKED');
  if(mutations.length===3)throw new Error('WINWIN_FUTURE_UNKNOWN_DENIAL');
  writes.add(args.p_idempotency_key);return{};
 });
 await render();await publish();
 await act(async()=>button('重試剛才操作').click());await settled();
 for(let visit=0;visit<2;visit++){
  expect(sessionStorage.length).toBe(1);
  await act(async()=>root.render(null));await render();
  const count=mutations.length;await publish();
  expect(mutations).toHaveLength(count);expect(host.textContent).toContain('先前');
  await act(async()=>button('重試剛才操作').click());await settled();
 }
 expect(mutations).toHaveLength(4);expect(mutations.every(args=>args.p_idempotency_key===mutations[0].p_idempotency_key)).toBe(true);
 expect(writes.size).toBe(1);expect(sessionStorage.length).toBe(0);
});
it('isolates an uncertain operation from another identity in the same browser tab',async()=>{
 const mutations:Record<string,any>[]=[];
 mocks.rpc.mockImplementation(async(name,args)=>{if(name==='winwin_core_case_details')return detail;mutations.push(args);if(mutations.length===1)throw new Error('UNAVAILABLE');return{};});
 await render();await publish();await act(async()=>root.render(null));await render('other-identity');await publish();
 expect(mutations).toHaveLength(2);expect(mutations[1].p_idempotency_key).not.toBe(mutations[0].p_idempotency_key);
 expect(host.textContent).not.toContain('先前結果');expect(button('重試剛才操作')).toBeUndefined();
 expect(sessionStorage.length).toBe(1); // The first identity's unresolved key remains isolated.
});
it('allows an invalid draft to be corrected and saved with a new operation key without rereading',async()=>{
 const mutations:Record<string,any>[]=[];
 mocks.rpc.mockImplementation(async(name,args)=>{if(name==='winwin_core_case_details')return detail;mutations.push(args);if(mutations.length===1)throw new Error('WINWIN_INVALID_INPUT');return{};});
 await render();await publish();await publish('已修正的虛構觀察');
 expect(mutations).toHaveLength(2);expect(mutations[1].p_idempotency_key).not.toBe(mutations[0].p_idempotency_key);
 expect(host.textContent).toContain('已保存');expect(mocks.rpc.mock.calls.filter(([name])=>name==='winwin_core_case_details')).toHaveLength(2);
});
it('does not steal focus on the initial case load',async()=>{
 const external=document.createElement('button');document.body.append(external);external.focus();
 try{mocks.rpc.mockImplementation(async name=>name==='winwin_core_case_details'?detail:{});await render();expect(document.activeElement).toBe(external);}
 finally{external.remove();}
});

// These regression cases exercise existing workspace flows independently of reply reads.
vi.mock('../src/core-mvp/questionReplies',async original=>{const actual=await original<typeof import('../src/core-mvp/questionReplies')>();return{...actual,QuestionReplyRepository:class extends actual.QuestionReplyRepository{async list(){return [];}}};});
