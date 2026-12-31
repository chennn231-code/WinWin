// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {it,expect,vi} from 'vitest';
import {CollaborationWorkspace} from '../src/core-mvp/CollaborationWorkspace';
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/core-mvp/collaboration',()=>({coreRpc:rpc,collaborationError:()=> '載入失敗'}));
it('isolates question choices, retries, and ignores late results',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const host=document.createElement('div');
 const root=createRoot(host);
 let finish!:(value:unknown)=>void;
 const pending=new Promise(resolve=>{finish=resolve});
 rpc.mockResolvedValueOnce({can_ask:true,actions:[],updates:[],questions:['a','b'].map(id=>({
  title:id,question_id:id,source_version_id:id,state:'OPEN',followups:[],created_at:'2026-12-01'
 }))}).mockReturnValueOnce(pending).mockRejectedValueOnce(new Error('offline'))
 .mockResolvedValueOnce([{membership_id:'member',display_name:'新名單'}]).mockResolvedValueOnce([]);
 await act(async()=>{root.render(<MemoryRouter><CollaborationWorkspace identityId="test" caseId="demo"/></MemoryRouter>)});
 const choose=(id:string)=>act(async()=>{
  const select=host.querySelector('select')!;
  select.value=id;
  select.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await choose('a');
 expect(host.textContent).toContain('正在查詢');
 await choose('b');
 expect(host.textContent).toContain('重新載入承接者');
 await act(async()=>host.querySelector<HTMLButtonElement>('#core-assign button')!.click());
 await act(async()=>finish([{membership_id:'old',display_name:'舊名單'}]));
 expect(host.textContent).not.toContain('舊名單');
 expect(host.textContent).toContain('新名單');
 expect(host.querySelector<HTMLSelectElement>('[name=assignee]')!.checkValidity()).toBe(false);
 await choose('a');
 expect(host.textContent).toContain('目前沒有符合權限');
 expect(host.querySelector('[name=assignee]')).toBeNull();
 await act(async()=>root.unmount());
});

// These regression cases exercise existing workspace flows independently of reply reads.
vi.mock('../src/core-mvp/questionReplies',async original=>{const actual=await original<typeof import('../src/core-mvp/questionReplies')>();return{...actual,QuestionReplyRepository:class extends actual.QuestionReplyRepository{async list(){return [];}}};});
