// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {newestFirst} from '../src/core-mvp/CaseSummary';
import {CollaborationWorkspace} from '../src/core-mvp/CollaborationWorkspace';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/lib/supabase',()=>({supabase:{}}));
vi.mock('../src/core-mvp/collaboration',async original=>({...await original<typeof import('../src/core-mvp/collaboration')>(),coreRpc:mocks.rpc}));
let root:Root;let host:HTMLDivElement;
const base={label:'虛構個案',can_publish:false,can_ask:false,can_resolve:false,can_invite:false,questions:[],actions:[],updates:[]};
async function render(detail:Record<string,unknown>) {
 mocks.rpc.mockImplementation(async name=>['winwin_list_question_replies','winwin_list_sent_invitations_v2','winwin_list_sent_invitations_v3'].includes(name)?[]:{...base,...detail});
 await act(async()=>root.render(<MemoryRouter><CollaborationWorkspace identityId="owner" caseId="case"/></MemoryRouter>));
}
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});mocks.rpc.mockReset();host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
const more=()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='更多')!;
const links=()=>[...host.querySelectorAll('#core-more-links a')].map(a=>a.textContent);

it('shows newest events first and keeps unreadable times last without changing the source',()=>{
 const events=[{at:'bad'},{at:'2026-12-24T01:00:00Z'},{at:'2026-12-25T01:00:00Z'}];
 expect(newestFirst(events).map(e=>e.at)).toEqual(['2026-12-25T01:00:00Z','2026-12-24T01:00:00Z','bad']);
 expect(events[0].at).toBe('bad');
});
it('folds older timeline entries but keeps every record on the page',async()=>{
 await render({updates:Array.from({length:7},(_,n)=>({care_update_id:'u'+n,care_update_version_id:'v'+n,content:'紀錄'+n,source_description:'虛構',author:'甲',occurred_at:null,published_at:`2026-12-2${n}T01:00:00Z`}))});
 const items=[...host.querySelectorAll('#core-timeline li')].map(li=>li.querySelector('p')!.textContent);
 expect(items).toHaveLength(7);expect(items[0]).toContain('紀錄6');
 expect(host.querySelector('#core-timeline summary')!.textContent).toBe('查看較早的 2 筆紀錄');
});
it('lists only permitted sections behind 更多 and closes after a choice',async()=>{
 await render({});
 expect(more().getAttribute('aria-expanded')).toBe('false');expect(host.querySelector<HTMLElement>('#core-more-links')!.hidden).toBe(true);
 await act(async()=>more().click());
 expect(more().getAttribute('aria-expanded')).toBe('true');expect(links()).toEqual(['時間軸']);
 await act(async()=>host.querySelector<HTMLAnchorElement>('#core-more-links a')!.click());
 expect(more().getAttribute('aria-expanded')).toBe('false');
});
it('gives managers every shortcut and each one has a target',async()=>{
 await render({can_ask:true,can_manage_facts:true,can_invite:true,care_needs:[],members:[],invitations:[]});
 expect(links()).toEqual(['指派工作','照顧需求','協作者','時間軸']);
 for(const a of host.querySelectorAll('.core-tabs a'))expect(host.querySelector(a.getAttribute('href')!)).not.toBeNull();
});
it('keeps Core text sizes relative so enlarged text really grows',async()=>{
 const {readFileSync}=await vi.importActual<{readFileSync:(path:string,encoding:string)=>string}>('node:fs');
 const coreCss=readFileSync('src/core-mvp/core-mvp.css','utf8');
 expect(coreCss).toContain('font-size:1.0625rem');
 expect(coreCss.match(/font-size:[^;}]*px/g)).toBeNull();
});

// These regression cases exercise existing workspace flows independently of reply reads.
vi.mock('../src/core-mvp/questionReplies',async original=>{const actual=await original<typeof import('../src/core-mvp/questionReplies')>();return{...actual,QuestionReplyRepository:class extends actual.QuestionReplyRepository{async list(){return [];}}};});
