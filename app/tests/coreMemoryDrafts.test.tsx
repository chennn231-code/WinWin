// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {CollaborationWorkspace} from '../src/core-mvp/CollaborationWorkspace';
import {MemoryDrafts} from '../src/core-mvp/memoryDrafts';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),key:vi.fn()}));
vi.mock('../src/core-mvp/collaboration',()=>({coreRpc:mocks.rpc,commandKey:mocks.key,collaborationError:()=> '目前無法完成'}));
let root:Root,host:HTMLDivElement,store:MemoryDrafts;
const question=(id:string)=>({question_id:id,source_version_id:'source-'+id,title:id,state:'OPEN',row_version:1,created_at:'2026-12-01',followups:[]});
const detail={label:'虛構個案',can_publish:true,can_resolve:true,can_ask:false,can_invite:false,questions:[question('q1'),question('q2')],actions:[],updates:[{care_update_id:'saved',care_update_version_id:'saved-v',content:'已保存虛構內容',published_at:'2026-12-01'}]};
const button=(text:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===text)!;
const input=(name:string,index=0)=>host.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(`[name="${name}"]`)[index];
async function type(name:string,text:string,index=0){await act(async()=>{input(name,index).value=text;input(name,index).dispatchEvent(new Event('input',{bubbles:true}));});}
async function render(identityId='owner',caseId='case'){await act(async()=>root.render(<MemoryRouter><CollaborationWorkspace draftStore={store} identityId={identityId} caseId={caseId}/></MemoryRouter>));}
async function submit(name:string,index=0){await act(async()=>{input(name,index).form!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});}
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});store=new MemoryDrafts();mocks.rpc.mockReset();mocks.key.mockResolvedValue({key:'test-key',storeKey:'test-key'});mocks.rpc.mockImplementation(async name=>name==='winwin_core_case_details'?detail:{});host=document.createElement('div');document.body.append(host);root=createRoot(host);sessionStorage.clear();});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();sessionStorage.clear();});
it('preserves unrelated drafts after a successful save, clears only the submitted form, and isolates repeated labels',async()=>{
 await render();await type('content','未送近況');await type('source','未送來源');await type('note','第一題未送',0);await type('note','第二題未送',1);
 await submit('note',0);
 expect(input('note',0).value).toBe('');expect(input('note',1).value).toBe('第二題未送');expect(input('content').value).toBe('未送近況');expect(input('source').value).toBe('未送來源');
 expect(sessionStorage.length).toBe(0);
});
it('keeps drafts through a failed reread while removing all saved care content from the page, then restores after current authority succeeds',async()=>{
 await render();await type('content','斷線草稿');let fail=true;mocks.rpc.mockImplementation(async()=>{if(fail)throw new Error('UNAVAILABLE');return detail;});
 await act(async()=>button('更新資料').click());expect(input('content')).toBeUndefined();expect(host.textContent).not.toContain('已保存虛構內容');expect(host.textContent).not.toContain('斷線草稿');
 fail=false;await act(async()=>button('重新讀取資料').click());expect(input('content').value).toBe('斷線草稿');expect(sessionStorage.length).toBe(0);
});
it('clears drafts on confirmed read denial and never restores them after a later grant',async()=>{
 await render();await type('content','失權草稿');mocks.rpc.mockRejectedValueOnce(new Error('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED'));
 await act(async()=>button('更新資料').click());expect(input('content')).toBeUndefined();await act(async()=>button('重新讀取資料').click());expect(input('content').value).toBe('');
});
it('clears every draft on definite command denial, including unrelated forms',async()=>{
 await render();await type('content','私人草稿');await type('note','問題草稿');mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error('WINWIN_NOT_AUTHORIZED');});
 await submit('note');expect(input('content')).toBeUndefined();await act(async()=>button('重新讀取資料').click());expect(input('content').value).toBe('');expect(input('note').value).toBe('');
});
it('restores transient-error drafts after the protected component remounts, without mixing case or identity',async()=>{
 await render();await type('content','個案一草稿');await act(async()=>root.render(null));await render('owner','other-case');expect(input('content').value).toBe('');await render('other-owner','case');expect(input('content').value).toBe('');await render();expect(input('content').value).toBe('個案一草稿');
});
it('discards all drafts when the mounted app detects an account switch, authority change, or definitive account rejection',async()=>{
 store.guard('a','READY','identity-a','read');await render();await type('content','第一份');
 store.guard('a','ERROR',null,undefined,false);await act(async()=>root.render(null));store.guard('a','READY','identity-a','read');await render();expect(input('content').value).toBe('第一份');
 store.guard('b','READY','identity-b','read');await act(async()=>root.render(null));await render();expect(input('content').value).toBe('');
 await type('content','第二份');store.guard('b','READY','identity-b','changed');expect(input('content').value).toBe('');
 await type('content','第三份');store.guard('b','ERROR',null,undefined,true);expect(input('content').value).toBe('');
});
it('discards drafts when a fresh detail response changes available capabilities',async()=>{
 await render();await type('content','舊權限草稿');mocks.rpc.mockResolvedValue({...detail,can_resolve:false});await act(async()=>button('更新資料').click());expect(input('content').value).toBe('');
});

it('does not resurrect a draft after a permission loss discovered following an error remount',async()=>{
 await render();await type('content','稍後撤去寫入權限');await act(async()=>root.render(null));mocks.rpc.mockResolvedValue({...detail,can_publish:false});await render();expect(input('content')).toBeUndefined();
 await act(async()=>root.render(null));mocks.rpc.mockResolvedValue(detail);await render();expect(input('content').value).toBe('');
});
it('clears the submitted draft after an explicit successful retry while preserving unrelated drafts',async()=>{
 let writes=0;mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;if(++writes===1)throw new Error('UNAVAILABLE');return {};});
 await render();await type('content','結果不確定的近況');await type('source','本人觀察');await type('note','另外一題未送');await submit('content');
 expect(input('content')).toBeUndefined();await act(async()=>button('重試剛才操作').click());
 expect(input('content').value).toBe('');expect(input('source').value).toBe('');expect(input('note').value).toBe('另外一題未送');expect(writes).toBe(2);
 await act(async()=>button('更新資料').click());expect(input('content').value).toBe('');
});
it.each(['WINWIN_RECIPIENT_NOT_READY','WINWIN_INVITATION_NOT_ELIGIBLE','WINWIN_INVITATION_WITHDRAWN','WINWIN_PREVIEW_EXPIRED','WINWIN_UPGRADE_SOURCE_NOT_ELIGIBLE'])('retains the page and unrelated drafts after a correctable operation outcome: %s',async code=>{
 mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return detail;throw new Error(code);});
 await render();await type('content','尚未送出');await type('note','需修正的表單');await submit('note');
 expect(input('content').value).toBe('尚未送出');expect(input('note').value).toBe('需修正的表單');expect(host.textContent).toContain('已保存虛構內容');expect(button('重試剛才操作')).toBeUndefined();
});
it('reopens the composer when a saved in-memory draft is restored',async()=>{
 await render();await type('content','尚未送出');await act(async()=>button('更新資料').click());expect(input('content').closest('details')?.open).toBe(true);
});
it('restores checked choices without changing radio or checkbox values',()=>{
 const form=document.createElement('form');form.innerHTML='<input name="reason" type="radio" value="a"><input name="reason" type="radio" value="b"><input name="scope" type="checkbox" value="x"><input name="scope" type="checkbox" value="y">';
 const inputs=form.querySelectorAll('input');inputs[1].checked=true;inputs[2].checked=true;store.save('choices',form);form.reset();store.mount('choices',form);
 expect([...inputs].map(i=>i.value)).toEqual(['a','b','x','y']);expect([...inputs].map(i=>i.checked)).toEqual([false,true,true,false]);
});

it('uses the latest server default after saving rather than restoring the old form default',async()=>{
 let saved=false;mocks.rpc.mockImplementation(async name=>{if(name==='winwin_core_case_details')return {...detail,questions:[{...question('q1'),state:saved?'RESOLVED':'OPEN'}]};saved=true;return {};});
 await render();await type('note','已確認');await submit('note');
 expect(host.querySelector<HTMLSelectElement>('[name=state]')?.value).toBe('RESOLVED');expect(input('note').value).toBe('');
 await act(async()=>button('更新資料').click());expect(host.querySelector<HTMLSelectElement>('[name=state]')?.value).toBe('RESOLVED');
});

it('uses the latest status for a completely untouched form after a reread',async()=>{
 await render();mocks.rpc.mockResolvedValue({...detail,questions:[{...question('q1'),state:'RESOLVED'}]});await act(async()=>button('更新資料').click());
 expect(host.querySelector<HTMLSelectElement>('[name=state]')?.value).toBe('RESOLVED');
});
it('preserves the edited note while refreshing an untouched status from the server',async()=>{
 await render();await type('note','只改說明，沒有改狀態');mocks.rpc.mockResolvedValue({...detail,questions:[{...question('q1'),state:'RESOLVED'}]});await act(async()=>button('更新資料').click());
 expect(input('note').value).toBe('只改說明，沒有改狀態');expect(host.querySelector<HTMLSelectElement>('[name=state]')?.value).toBe('RESOLVED');
});
it('preserves an explicitly edited status when another user changes the server state',async()=>{
 await render();const select=host.querySelector<HTMLSelectElement>('[name=state]')!;
 await act(async()=>{select.value='REFERRAL';select.dispatchEvent(new Event('change',{bubbles:true}));});
 mocks.rpc.mockResolvedValue({...detail,questions:[{...question('q1'),state:'RESOLVED'}]});await act(async()=>button('更新資料').click());
 expect(host.querySelector<HTMLSelectElement>('[name=state]')?.value).toBe('REFERRAL');
});

// These regression cases exercise existing workspace flows independently of reply reads.
vi.mock('../src/core-mvp/questionReplies',async original=>{const actual=await original<typeof import('../src/core-mvp/questionReplies')>();return{...actual,QuestionReplyRepository:class extends actual.QuestionReplyRepository{async list(){return [];}}};});
