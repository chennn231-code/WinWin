// @vitest-environment jsdom
import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {CollaborationWorkspace} from '../src/core-mvp/CollaborationWorkspace';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),key:vi.fn()}));
vi.mock('../src/core-mvp/collaboration',()=>({coreRpc:mocks.rpc,commandKey:mocks.key,collaborationError:()=> '載入失敗'}));
let root:Root; let host:HTMLDivElement;
const candidates=[{identity_id:'identity-a',membership_id:'membership-a',display_name:'甲'},
 {identity_id:'identity-b',membership_id:'membership-b',display_name:'乙'}];
async function render({canReassign=true,ended=true,rows=candidates,historyCycle='cycle'}={}) {
 mocks.rpc.mockResolvedValue({label:'虛構個案',can_reassign:canReassign,updates:[],questions:[],actions:[{
  action_id:'action',cycle_id:'cycle',row_version:7,title:'虛構工作',state:'NEEDS_REASSIGNMENT',
  assignee_display_name:'原承接者',candidates:rows,can_accept:false,can_start:false,can_complete:false,
  history:[{cycle_id:historyCycle,assignee_display_name:'原承接者',assigned_at:'2026-12-01',
   ended_at:ended?'2026-12-02':null,end_reason:ended?'ACCESS_REVOKED':null}]
 }]});
 await act(async()=>root.render(<MemoryRouter><CollaborationWorkspace identityId="owner" caseId="case"/></MemoryRouter>));
}
beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 mocks.rpc.mockReset(); mocks.key.mockReset();
 mocks.key.mockResolvedValue({key:'request-key',storeKey:'request-store'});
 host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
it('requires an explicit choice and sends no command for an empty or unknown choice',async()=>{
 await render();
 const select=host.querySelector<HTMLSelectElement>('[name=assignee]')!;
 expect(select.value).toBe('');
 expect(select.options[0].disabled).toBe(true);
 expect(select.required).toBe(true);
 expect(select.checkValidity()).toBe(false);
 await act(async()=>select.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 select.add(new Option('不在候選名單內','not-a-candidate'));
 select.value='not-a-candidate';
 expect(select.value).toBe('not-a-candidate');
 await act(async()=>select.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(mocks.key).not.toHaveBeenCalled();
 expect(mocks.rpc.mock.calls.filter(([name])=>name==='winwin_core_command')).toHaveLength(0);
});
it('sends the explicitly chosen identity and membership with the current action version',async()=>{
 await render();
 const select=host.querySelector<HTMLSelectElement>('[name=assignee]')!;
 select.value='membership-b';
 await act(async()=>select.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(mocks.rpc).toHaveBeenCalledWith('winwin_core_command',{
  p_selected_identity_id:'owner',p_operation:'reassign',p_idempotency_key:'request-key',
  p_payload:{case_id:'case',action_id:'action',cycle_id:'cycle',expected_version:7,
   assignee_identity_id:'identity-b',assignee_membership_id:'membership-b'}
 });
});
it('explains an empty candidate list after the current responsibility has ended',async()=>{
 await render({rows:[]});
 expect(host.textContent).toContain('目前沒有符合權限的承接者');
 expect(host.textContent).toContain('更新資料');
 expect(host.querySelector('[name=assignee]')).toBeNull();
});
it('guides closure first when the current responsibility has not ended',async()=>{
 await render({ended:false,rows:[]});
 expect(host.textContent).toContain('確認並整理失效責任');
 expect(host.textContent).not.toContain('目前沒有符合權限的承接者');
});
it('hides reassignment controls and guidance without management permission even if candidates are supplied',async()=>{
 await render({canReassign:false});
 expect(host.querySelector('[name=assignee]')).toBeNull();
 expect(host.textContent).not.toContain('確認並整理失效責任');
});
it('does not show the empty-list guidance to a reader',async()=>{
 await render({canReassign:false,rows:[]});
 expect(host.textContent).not.toContain('目前沒有符合權限的承接者');
});
it('requires an explicit choice even with only one candidate',async()=>{
 await render({rows:[candidates[0]]});
 const select=host.querySelector<HTMLSelectElement>('[name=assignee]')!;
 expect(select.value).toBe('');
 expect(select.checkValidity()).toBe(false);
 await act(async()=>select.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(mocks.key).not.toHaveBeenCalled();
});
it('does not use a previous cycle closure to unlock current reassignment',async()=>{
 await render({rows:[],historyCycle:'previous-cycle'});
 expect(host.textContent).not.toContain('目前沒有符合權限的承接者');
 expect(host.textContent).toContain('確認並整理失效責任');
});
it('does not offer candidates until the current responsibility is closed',async()=>{
 await render({ended:false});
 expect(host.querySelector('[name=assignee]')).toBeNull();
 expect(host.textContent).toContain('確認並整理失效責任');
});
it('retries the selected recipient and original action payload after an uncertain response',async()=>{
 await render();
 const select=host.querySelector<HTMLSelectElement>('[name=assignee]')!;
 select.value='membership-b';
 mocks.rpc.mockRejectedValueOnce(new Error('response lost'));
 await act(async()=>select.form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 const retry=[...host.querySelectorAll('button')].find(b=>b.textContent==='重試剛才操作')!;
 expect(retry).toBeDefined();
 await act(async()=>retry.click());
 const calls=mocks.rpc.mock.calls.filter(([name])=>name==='winwin_core_command');
 expect(calls).toHaveLength(2);
 expect(calls[1]).toEqual(calls[0]);
 expect(calls[1][1].p_payload).toMatchObject({assignee_identity_id:'identity-b',assignee_membership_id:'membership-b',action_id:'action',cycle_id:'cycle',expected_version:7});
 expect(mocks.key.mock.calls[1]).toEqual(mocks.key.mock.calls[0]);
});

// These regression cases exercise existing workspace flows independently of reply reads.
vi.mock('../src/core-mvp/questionReplies',async original=>{const actual=await original<typeof import('../src/core-mvp/questionReplies')>();return{...actual,QuestionReplyRepository:class extends actual.QuestionReplyRepository{async list(){return [];}}};});
