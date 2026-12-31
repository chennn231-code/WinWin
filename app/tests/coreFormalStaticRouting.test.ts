// @vitest-environment jsdom
import {beforeEach,it,expect,vi} from 'vitest';
const {runInNewContext}=await vi.importActual<{runInNewContext:(code:string,context:Record<string,unknown>)=>unknown}>('node:vm');
import {safeFormalCasePath,restoreFormalCaseRoute,formal404RedirectScript,FORMAL_ROUTE_KEY} from '../src/core-mvp/formalStaticRouting';
const id='11111111-1111-4111-8111-111111111111',casePath='/winwin/core/cases/'+id;
beforeEach(()=>{sessionStorage.clear();history.replaceState(null,'','/WinWin/app/winwin/core');});
it.each(['/winwin/core/cases/../../callback','https://example.test','/winwin/core/callback','/winwin/core/cases/'+id+'?code=secret','/winwin/core/cases/'+id+'#token','/winwin/core/cases/%2f'])('rejects an untrusted restored route %s',path=>expect(safeFormalCasePath(path)).toBeNull());
it('restores only the exact case route once at a clean formal entry',()=>{
 sessionStorage.setItem(FORMAL_ROUTE_KEY,casePath);restoreFormalCaseRoute();expect(location.pathname).toBe('/WinWin/app'+casePath);expect(sessionStorage.getItem(FORMAL_ROUTE_KEY)).toBeNull();
});
it('never replaces a callback or carries its credentials through saved navigation',()=>{
 history.replaceState(null,'','/WinWin/app/winwin/core/callback?code=private-code');sessionStorage.setItem(FORMAL_ROUTE_KEY,casePath);restoreFormalCaseRoute();expect(location.pathname).toContain('/callback');expect(location.search).toBe('?code=private-code');expect(sessionStorage.getItem(FORMAL_ROUTE_KEY)).toBeNull();
});
it('the generated Pages fallback saves case UUIDs but never query or fragment contents',()=>{
 for(const [pathname,search,hash,expected] of [['/WinWin/app'+casePath,'','',casePath],['/WinWin/app'+casePath,'?code=private','',''],['/WinWin/app/winwin/core/callback','?token_hash=private','#private','']]){
  const store=new Map<string,string>(),replace=vi.fn(),window:{__winwinFormalRedirect?:boolean}={};runInNewContext(formal404RedirectScript,{window,location:{pathname,search,hash,replace},sessionStorage:{removeItem:(key:string)=>store.delete(key),setItem:(key:string,value:string)=>store.set(key,value)}});
  expect(window.__winwinFormalRedirect).toBe(true);expect(store.get(FORMAL_ROUTE_KEY)??'').toBe(expected);expect(replace).toHaveBeenCalledWith('/WinWin/app/winwin/core');expect(JSON.stringify([...store])).not.toContain('private');
 }
});
it('does not redirect the existing public demonstration routes',()=>{
 const replace=vi.fn();runInNewContext(formal404RedirectScript,{location:{pathname:'/WinWin/v2/prototype',replace}});expect(replace).not.toHaveBeenCalled();
});
