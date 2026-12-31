// @vitest-environment jsdom
import {act,StrictMode} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {V2InvitationComposer,V2ReceivedInvitation,CoreActionEnding} from '../src/core-mvp/CoreV2Panels';
import type {Action} from '../src/core-mvp/collaboration';
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/core-mvp/collaboration',()=>({coreRpc:mock.rpc,collaborationError:()=> '尚未完成，請再確認'}));
const identity='11111111-1111-4111-8111-111111111111',caseId='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333',hash='a'.repeat(64);
const terms={profile_id:'BASIC_COLLABORATOR',profile_version:2,capability_scope_tuples:['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','RECORD_VIEW'].map(capability=>({capability,scope:'RECORD'})),case_id:caseId,recipient_identity_id:identity,valid_from:'2099-01-01T00:00:00.000001Z',valid_until:'2099-03-01T00:00:00.000001Z',expires_at:'2099-01-08T00:00:00.000001Z'};
const preview={preview_id:other,preview_expires_at:'2099-01-01T00:15:00Z',terms,terms_hash:hash};
const invitation={invitation_id:other,case_id:caseId,intent:'NEW_COLLABORATOR',status:'PENDING',terms_hash:hash,proposal_hash:hash,currently_effective:false};
let root:Root,host:HTMLDivElement;const run=vi.fn();
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});mock.rpc.mockReset();run.mockReset().mockResolvedValue(true);host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
const button=(label:string)=>[...host.querySelectorAll('button')].find(e=>e.textContent===label)!;
async function fill(selector:string,value:string){const input=host.querySelector<HTMLInputElement|HTMLTextAreaElement>(selector)!;await act(async()=>{Object.getOwnPropertyDescriptor(input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));});}
it('shows literal preview and requires explicit confirmation before proposing, including StrictMode',async()=>{
 mock.rpc.mockResolvedValue(preview);await act(async()=>root.render(<StrictMode><V2InvitationComposer identityId={identity} caseId={caseId} busy={false} run={run}/></StrictMode>));
 await fill('input[type=email]','synthetic@example.test');await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(host.textContent).toContain('接受不會重新延長');expect(button('確認並送出邀請').disabled).toBe(true);expect(run).not.toHaveBeenCalled();
 await act(async()=>host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());await act(async()=>button('確認並送出邀請').click());
 expect(run).toHaveBeenCalledWith('invite_v2_propose',{preview_id:other,terms});
});
it('invalidates a preview and confirmation when the recipient changes',async()=>{
 mock.rpc.mockResolvedValue(preview);await act(async()=>root.render(<V2InvitationComposer identityId={identity} caseId={caseId} busy={false} run={run}/>));
 await fill('input[type=email]','synthetic@example.test');await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 await act(async()=>host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());await fill('input[type=email]','changed@example.test');
 expect(button('確認並送出邀請')).toBeUndefined();expect(run).not.toHaveBeenCalled();
});
it('reads current recipient terms and accepts only after consent, using server hashes',async()=>{
 mock.rpc.mockResolvedValue({...invitation,terms});await act(async()=>root.render(<StrictMode><V2ReceivedInvitation identityId={identity} item={invitation} busy={false} run={run}/></StrictMode>));
 await act(async()=>button('查看本次範圍與期限').click());expect(button('同意並接受邀請').disabled).toBe(true);
 await act(async()=>host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());await act(async()=>button('同意並接受邀請').click());
 expect(run).toHaveBeenCalledWith('invite_v2_accept',{case_id:caseId,invitation_id:other,terms_hash:hash,proposal_hash:hash});
});
it('uses the server hint for an exact-cycle decline without a reason field',async()=>{
 mock.rpc.mockResolvedValue({action_id:identity,cycle_id:other,ended:false,can_decline:true,can_withdraw:false,can_view_reason:true});
 const action={action_id:identity,cycle_id:other,row_version:1,state:'ASSIGNED',can_accept:true} as Action;
 await act(async()=>root.render(<StrictMode><CoreActionEnding canReassign identityId={identity} caseId={caseId} action={action} busy={false} run={run}/></StrictMode>));
 expect(host.querySelector('textarea')).toBeNull();await act(async()=>button('這次沒辦法').click());
 expect(run).toHaveBeenCalledWith('action_decline',{action_id:identity,cycle_id:other,expected_version:1});
});
it('requires a nonempty manager withdrawal reason and does not offer decline',async()=>{
 mock.rpc.mockResolvedValue({action_id:identity,cycle_id:other,ended:false,can_decline:false,can_withdraw:true,can_view_reason:true});
 const action={action_id:identity,cycle_id:other,row_version:1,state:'ASSIGNED',can_accept:true} as Action;
 await act(async()=>root.render(<CoreActionEnding canReassign identityId={identity} caseId={caseId} action={action} busy={false} run={run}/>));
 expect(button('這次沒辦法')).toBeUndefined();expect(button('確認收回邀請').disabled).toBe(true);
 await fill('textarea','合成安排調整');await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(run).toHaveBeenCalledWith('action_withdraw',{action_id:identity,cycle_id:other,expected_version:1,reason:'合成安排調整'});
});
it('does not read reason-bearing ending history until the user requests it',async()=>{
 const action={action_id:identity,cycle_id:other,row_version:2,state:'NEEDS_REASSIGNMENT',history:[{cycle_id:other,ended_at:'2099-01-01T00:00:00Z'}]} as Action;
 await act(async()=>root.render(<CoreActionEnding canReassign identityId={identity} caseId={caseId} action={action} busy={false} run={run}/>));expect(mock.rpc).not.toHaveBeenCalled();
 mock.rpc.mockResolvedValue({action_id:identity,cycle_id:other,ended:true,can_decline:false,can_withdraw:false,can_view_reason:false,end_reason:'DECLINED',ended_at:'2099-01-01T00:00:00Z',ended_by_display_name:'合成成員'});
 await act(async()=>button('查看這次邀請的結束紀錄').click());expect(host.textContent).toContain('這次沒辦法，尚未有人接手');expect(host.textContent).not.toContain('原因分類');
});
it('V3 names voluntary reply consent while retaining V2 literal terms and routes',async()=>{
 const v3Terms={...terms,profile_version:3,intent:'NEW_COLLABORATOR',source_profile_version:null,capability_scope_tuples:['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','QUESTION_ANSWER','RECORD_VIEW'].map(capability=>({capability,scope:'RECORD'}))};
 mock.rpc.mockResolvedValue({...invitation,terms:v3Terms});
 await act(async()=>root.render(<V2ReceivedInvitation identityId={identity} item={{...invitation,profile_version:3}} busy={false} run={run}/>));
 await act(async()=>button('查看本次範圍與期限').click());expect(mock.rpc).toHaveBeenCalledWith('winwin_get_invitation_v3',expect.any(Object));
 expect(host.textContent).toContain('不要求必答或下班回覆');expect(host.textContent).not.toContain('不包含回覆問題的權限');expect(button('同意並接受邀請').disabled).toBe(true);
 await act(async()=>host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());await act(async()=>button('同意並接受邀請').click());expect(run.mock.calls[0][0]).toBe('invite_v3_accept');
});
