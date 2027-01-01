import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import { CoreSession, type CoreAuth } from '../src/core-mvp/session';
import type { CoreRepository } from '../src/core-mvp/contracts';
const A='b0000000-0000-4000-8000-000000000001',B='b0000000-0000-4000-8000-000000000002';
const session=(id=A)=>({access_token:'header.'+btoa(JSON.stringify({session_id:id}))+'.signature',expires_at:Math.floor(Date.now()/1000)+3600,user:{id,email:id+'@example.test'}} as Session);
const flush=async()=>{for(let n=0;n<12;n++)await Promise.resolve();};
function harness(initial:Session|null=null){let current=initial;let notify: (event:string,value:Session|null)=>void=()=>{};const emit=(e:string,s:Session|null)=>{current=s;notify(e,s);};
 const auth={getSession:vi.fn(async()=>({data:{session:current},error:null})),onAuthStateChange:vi.fn((fn:typeof notify)=>{notify=fn;return{data:{subscription:{unsubscribe(){}}}};}),signInWithPassword:vi.fn(async()=>({data:{session:session(B)},error:null})),signUp:vi.fn(async()=>({data:{session:null},error:null})),signOut:vi.fn(async()=>{emit('SIGNED_OUT',null);return{error:null};}),verifyOtp:vi.fn(async()=>({data:{session:null},error:new Error('INVALID_LINK')})),updateUser:vi.fn(async()=>({data:{user:current?.user},error:null})),resetPasswordForEmail:vi.fn(async()=>({data:{},error:null})),resend:vi.fn(async()=>({data:{},error:new Error('ACCOUNT_STATE_MUST_NOT_BE_DISCLOSED')}))};
 const repository:CoreRepository={getOwnIdentity:vi.fn(async()=>({status:'READY' as const,identityId:A})),enroll:vi.fn(async()=>({status:'READY' as const,identityId:A})),listEntries:vi.fn(async()=>[])};
 const core=new CoreSession(auth as unknown as CoreAuth,repository);const stop=core.start();return{core,auth,repository,emit,stop};
}
afterEach(()=>{vi.unstubAllGlobals();});
describe('Release account recovery security',()=>{
 it('invalid recovery link cannot reset an already signed-in account',async()=>{const h=harness(session());await flush();await h.core.verifyLink('0'.repeat(64),'recovery');await h.core.resetPassword('long-new-password');expect(h.auth.updateUser).not.toHaveBeenCalled();expect(h.core.getSnapshot()).toMatchObject({phase:'PASSWORD_RECOVERY',canResetPassword:false});h.core.refresh();expect(h.core.getSnapshot().phase).toBe('PASSWORD_RECOVERY');h.stop();});
 it('verified recovery stays restricted after reload and is tied to its exact session',async()=>{const store=new Map<string,string>();vi.stubGlobal('sessionStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)});
 const h=harness();await flush();h.emit('PASSWORD_RECOVERY',session());expect(h.core.getSnapshot().canResetPassword).toBe(true);h.stop();vi.mocked(h.repository.getOwnIdentity).mockClear();const restored=new CoreSession(h.auth as unknown as CoreAuth,h.repository);const stop=restored.start();await flush();expect(restored.getSnapshot()).toMatchObject({phase:'PASSWORD_RECOVERY',canResetPassword:true});expect(h.repository.getOwnIdentity).not.toHaveBeenCalled();h.emit('SIGNED_IN',session(B));await restored.resetPassword('long-new-password');expect(restored.getSnapshot().canResetPassword).toBe(false);expect(h.auth.updateUser).not.toHaveBeenCalled();stop();});
 it('password mutation and queued logout finish with global revocation',async()=>{const h=harness();await flush();h.emit('PASSWORD_RECOVERY',session());let release!:(v:never)=>void;h.auth.updateUser.mockImplementationOnce(()=>new Promise(r=>{release=r;}) as never);const pending=h.core.resetPassword('long-new-password');await flush();const out=h.core.signOut();await h.core.authenticate('login','b@example.test','irrelevant','', 'http://localhost');expect(h.auth.signInWithPassword).not.toHaveBeenCalled();release({data:{user:session().user},error:null} as never);await pending;await out;await flush();expect(h.auth.signOut).toHaveBeenCalledWith({scope:'global'});expect(h.core.getSnapshot().phase).toBe('SIGNED_OUT');h.stop();});
 it('double callback effects verify a one-time link once and require explicit password login',async()=>{const h=harness();await flush();h.auth.verifyOtp.mockImplementationOnce(async()=>{h.emit('SIGNED_IN',session());return{data:{session:session()},error:null} as never;});await Promise.all([h.core.verifyLink('a'.repeat(64),'signup'),h.core.verifyLink('a'.repeat(64),'signup')]);await flush();expect(h.auth.verifyOtp).toHaveBeenCalledTimes(1);expect(h.auth.signOut).toHaveBeenCalledWith({scope:'local'});expect(h.core.getSnapshot()).toMatchObject({phase:'SIGNED_OUT',busy:false});h.stop();});
 it('recovery return is restricted before any initial SDK session event',async()=>{
 const h=harness();await flush();h.stop();h.emit('SIGNED_IN',session());
 const core=new CoreSession(h.auth as unknown as CoreAuth,h.repository,false,true);const stop=core.start();await flush();
 expect(core.getSnapshot()).toMatchObject({phase:'PASSWORD_RECOVERY',canResetPassword:false});expect(h.repository.getOwnIdentity).not.toHaveBeenCalled();
 h.emit('PASSWORD_RECOVERY',session());expect(core.getSnapshot().canResetPassword).toBe(true);stop();
 });
 it('implicit confirmation never reads workspace and revokes its return token before password login',async()=>{
 const h=harness();await flush();const admin={signOut:vi.fn(async()=>({error:null}))};Object.assign(h.auth,{admin});
 await h.core.finishConfirmationReturn('opaque-return-token');await flush();
 expect(admin.signOut).toHaveBeenCalledWith('opaque-return-token','local');expect(h.auth.signOut).toHaveBeenCalledWith({scope:'local'});
 expect(h.repository.getOwnIdentity).not.toHaveBeenCalled();expect(h.core.getSnapshot()).toMatchObject({phase:'SIGNED_OUT',busy:false,message:'信箱已驗證，請使用密碼登入'});h.stop();
 });
 it('unverifiable confirmation does not claim success or open workspace',async()=>{
 const h=harness();await flush();Object.assign(h.auth,{admin:{signOut:vi.fn(async()=>({error:new Error('INVALID')}))}});
 await h.core.finishConfirmationReturn('forged');await flush();expect(h.core.getSnapshot().message).toContain('若無法登入');expect(h.core.getSnapshot().message).not.toContain('已驗證');expect(h.repository.getOwnIdentity).not.toHaveBeenCalled();h.stop();
 });
 it('expired-link notice survives an existing session event and workspace reload',async()=>{
 const h=harness(session());await flush();h.core.invalidLink();h.emit('SIGNED_IN',session());await flush();
 expect(h.core.getSnapshot().phase).toBe('READY');expect(h.core.getSnapshot().message).toContain('若先前已完成驗證');h.stop();
 });
 it('failed token-hash verification preserves its notice for an already signed-in user',async()=>{
 const h=harness(session());await flush();await h.core.verifyLink('a'.repeat(64),'email');await flush();
 expect(h.core.getSnapshot().phase).toBe('READY');expect(h.core.getSnapshot().message).toContain('若先前已完成驗證');h.stop();
 });
 it('global logout retry retains revocation authority after SDK clears local storage on network failure',async()=>{const h=harness(session());await flush();const admin={signOut:vi.fn(async()=>({error:null}))};Object.assign(h.auth,{admin});h.auth.signOut.mockImplementationOnce(async()=>{h.emit('SIGNED_OUT',null);return{error:new Error('NETWORK_FAILURE')} as never;});await h.core.signOutEverywhere();expect(h.core.getSnapshot().phase).toBe('LOCKED');await h.core.signOut();await flush();expect(admin.signOut).toHaveBeenCalledWith(session().access_token,'global');expect(h.core.getSnapshot().phase).toBe('SIGNED_OUT');h.stop();});
 it('resend response never discloses account state',async()=>{const h=harness();await flush();await h.core.requestEmail('confirm','unknown@example.test','http://localhost');await flush();expect(h.core.getSnapshot().message).toContain('若此帳號仍需驗證');expect(h.core.getSnapshot().message).not.toContain('ACCOUNT_STATE');h.stop();});
 it('unchanged background authorization does not replace current screen state',async()=>{const h=harness(session());await flush();const snapshot=h.core.getSnapshot();await h.core.revalidate();expect(h.core.getSnapshot()).toBe(snapshot);h.stop();});
});
