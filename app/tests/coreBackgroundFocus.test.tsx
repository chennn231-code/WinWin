// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {it,expect,vi} from 'vitest';
import type {Session} from '@supabase/supabase-js';
import {CoreApp} from '../src/core-mvp/CoreRoutes';
import {CoreSession,type CoreAuth} from '../src/core-mvp/session';
import type {CoreRepository} from '../src/core-mvp/contracts';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/lib/supabase',()=>({supabase:{}}));
vi.mock('../src/core-mvp/collaboration',async original=>({...await original<typeof import('../src/core-mvp/collaboration')>(),coreRpc:mocks.rpc}));
it('preserves the active draft and focus through the real 15-second authorization polling path',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});sessionStorage.clear();vi.useFakeTimers();
 const visibility=Object.getOwnPropertyDescriptor(document,'visibilityState');
 Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});
 const session={user:{id:'owner',email:'owner@example.invalid'},expires_at:Math.floor(Date.now()/1000)+3600} as Session;
 const auth={getSession:vi.fn(async()=>({data:{session},error:null})),onAuthStateChange:vi.fn(()=>({data:{subscription:{unsubscribe:vi.fn()}}})),signOut:vi.fn(async()=>({error:null}))} as unknown as CoreAuth;
 const repository:CoreRepository={getOwnIdentity:vi.fn(async()=>({status:'READY' as const,identityId:'owner'})),enroll:vi.fn(),listEntries:vi.fn(async()=>[{identityId:'owner',caseId:'case',canOpenCaseContext:false,canReadSharedRecords:true,canInviteMembers:false,canRequestMembershipRevocation:false}])};
 const controller=new CoreSession(auth,repository),host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 mocks.rpc.mockResolvedValue({label:'虛構個案',can_publish:true,can_ask:false,can_invite:false,questions:[],actions:[],updates:[]});
 try{
  await act(async()=>{root.render(<MemoryRouter initialEntries={['/winwin/core/cases/case']}><CoreApp controller={controller}/></MemoryRouter>);for(let n=0;n<20;n++)await Promise.resolve();});
  expect(controller.getSnapshot().phase).toBe('READY');
  const input=host.querySelector<HTMLTextAreaElement>('[name=content]')!;expect(input).not.toBeNull();input.value='正在輸入的虛構草稿';input.focus();
  const reads=vi.mocked(repository.listEntries).mock.calls.length,detailReads=mocks.rpc.mock.calls.length;
  await act(async()=>{await vi.advanceTimersByTimeAsync(30_000);});
  expect(vi.mocked(repository.listEntries).mock.calls.length).toBe(reads+2);
  expect(mocks.rpc).toHaveBeenCalledTimes(detailReads);
  expect(document.activeElement).toBe(input);expect(host.querySelector('[name=content]')).toBe(input);expect(input.value).toBe('正在輸入的虛構草稿');
 }finally{
  await act(async()=>root.unmount());host.remove();vi.useRealTimers();sessionStorage.clear();
  if(visibility)Object.defineProperty(document,'visibilityState',visibility);else Reflect.deleteProperty(document,'visibilityState');
 }
});
