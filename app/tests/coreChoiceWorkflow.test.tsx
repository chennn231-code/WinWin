// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {CollaborationWorkspace} from '../src/core-mvp/CollaborationWorkspace';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),key:vi.fn()}));
vi.mock('../src/core-mvp/collaboration',()=>({coreRpc:mocks.rpc,commandKey:mocks.key,collaborationError:()=> '載入失敗'}));
let host:HTMLDivElement,root:Root;
const questions=[{question_id:'q1',source_version_id:'u1',title:'用餐由誰準備？',state:'OPEN',row_version:1,followups:[]},{question_id:'q2',source_version_id:'u2',title:'字'.repeat(161),state:'OPEN',row_version:1,followups:[]}];
const detail={label:'合成個案',can_ask:true,can_resolve:true,updates:[],questions,actions:[]};
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});mocks.rpc.mockReset();mocks.key.mockReset();mocks.rpc.mockImplementation(async(name)=>name==='winwin_core_case_details'?detail:name==='winwin_list_action_assignees'?[{identity_id:'b',membership_id:'mb',display_name:'乙'}]:[]);vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{fn(0);return 0;});host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();});
async function render(){await act(async()=>root.render(<MemoryRouter><CollaborationWorkspace identityId="a" caseId="case"/></MemoryRouter>));}
async function arrange(n:number){await act(async()=>{host.querySelectorAll<HTMLAnchorElement>('.core-arrange-link')[n].click();});}
const title=()=>host.querySelector<HTMLInputElement>('#core-assign input[name=title]')!;
it('arranges from the correct question without choosing an assignee or submitting',async()=>{await render();await arrange(0);expect(host.querySelector<HTMLSelectElement>('#core-assign select')!.value).toBe('q1');expect(title().value).toBe('');await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('#core-assign button')].find(b=>b.textContent==='沿用問題文字')!.click());expect(title().value).toBe(questions[0].title);expect(host.querySelector<HTMLSelectElement>('[name=assignee]')!.value).toBe('');expect(mocks.key).not.toHaveBeenCalled();});
it('does not truncate long questions and restores separate work drafts when switching',async()=>{await render();await arrange(0);await act(async()=>{title().value='第一題工作草稿';title().dispatchEvent(new Event('input',{bubbles:true}));});await arrange(1);expect(title().value).toBe('');expect(host.textContent).toContain('問題文字較長，請簡短改寫');expect([...host.querySelectorAll('#core-assign button')].some(b=>b.textContent==='字'.repeat(160))).toBe(false);await arrange(0);expect(title().value).toBe('第一題工作草稿');});
it('keeps progress editing collapsed while retaining its explicit submit action',async()=>{await render();const summaries=[...host.querySelectorAll('summary')].filter(s=>s.textContent==='更新問題進度');expect(summaries).toHaveLength(2);expect(summaries.every(s=>(s.parentElement as HTMLDetailsElement).open===false)).toBe(true);expect([...host.querySelectorAll('button')].filter(b=>b.textContent==='保存問題確認')).toHaveLength(2);});
