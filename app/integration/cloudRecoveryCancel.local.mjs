// Manual functional acceptance: actual Auth + frontend controller; no real email or device UI.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {createClient} from '@supabase/supabase-js';
class AcceptanceFailure extends Error {}
const check=(value,code)=>{if(!value)throw new AcceptanceFailure(code);};
let client=null,probe=null,dom=null,stop=null,report=null,failure=null,cleanup='PASS',evidence=null;
const globals=new Map(['window','document','sessionStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
try{
 const p=JSON.parse(readFileSync(0,'utf8'));
 check(p.url==='https://nisrzmtzdacpapqhgosi.supabase.co','PROJECT_SCOPE_INVALID');
 check(typeof p.syntheticEmail==='string'&&p.syntheticEmail.endsWith('@example.test'),'SYNTHETIC_SCOPE_INVALID');
 check(typeof p.syntheticAuthUserId==='string'&&/^[0-9a-f-]{36}$/i.test(p.syntheticAuthUserId),'SYNTHETIC_USER_REQUIRED');
 check(typeof p.syntheticPassword==='string'&&p.syntheticPassword.length>=10,'SYNTHETIC_PASSWORD_REQUIRED');
 check(p.evidenceDir?.startsWith('/private/tmp/winwin-'),'EVIDENCE_PATH_INVALID');
 mkdirSync(p.evidenceDir,{recursive:true});evidence=p.evidenceDir+'/results.json';
 const compiled=p.evidenceDir+'/controller.mjs';
 await build({stdin:{contents:"export * from './app/src/core-mvp/session';export * from './app/src/core-mvp/callbackLocation';export * from './app/src/core-mvp/repository';",resolveDir:new URL('../../',import.meta.url).pathname},outfile:compiled,bundle:true,format:'esm',platform:'node',logLevel:'silent'});
 const {CoreSession,SupabaseCoreRepository,isRecoveryCallback,coreCallbackPath}=await import(pathToFileURL(compiled).href);
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const admin=createClient(p.url,p.adminKey,options);
 const existing=await admin.auth.admin.getUserById(p.syntheticAuthUserId);
 check(!existing.error&&existing.data.user?.email===p.syntheticEmail&&!!existing.data.user.email_confirmed_at,'EXISTING_CONFIRMED_SYNTHETIC_REQUIRED');
 const redirect='https://chennn231-code.github.io/WinWin/app/winwin/core/callback';
 const link=await admin.auth.admin.generateLink({type:'recovery',email:p.syntheticEmail,options:{redirectTo:redirect}});
 check(!link.error,'RECOVERY_LINK_GENERATION_FAILED');
 const first=await fetch(link.data.properties.action_link,{redirect:'manual'});
 check(first.status===303,'RECOVERY_VERIFY_REDIRECT_FAILED');
 const returned=first.headers.get('location');check(returned?.startsWith(redirect+'#')&&isRecoveryCallback(new URL(returned),'/WinWin/app/'),'RECOVERY_CALLBACK_INVALID');
 dom=new JSDOM('<!doctype html><html></html>',{url:returned});
 for(const key of ['window','document','sessionStorage'])Object.defineProperty(globalThis,key,{value:key==='window'?dom.window:dom.window[key],configurable:true,writable:true});
 const saved=new Map();const storage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)};
 client=createClient(p.url,p.key,{auth:{persistSession:true,storage,autoRefreshToken:false,detectSessionInUrl:url=>isRecoveryCallback(url,'/WinWin/app/')}});
 let repositoryCalls=0;const repository=new SupabaseCoreRepository({rpc:(...args)=>{repositoryCalls++;return client.rpc(...args);}});
 const core=new CoreSession(client.auth,repository,false,true);stop=core.start();
 const restored=await client.auth.getSession();await new Promise(resolve=>setTimeout(resolve,100));
 check(!restored.error&&!!restored.data.session,'RECOVERY_SESSION_UNAVAILABLE');
 check(core.getSnapshot().phase==='PASSWORD_RECOVERY'&&core.getSnapshot().canResetPassword===true,'RECOVERY_FORM_NOT_READY');
 check(repositoryCalls===0,'RECOVERY_READ_PROTECTED_REPOSITORY');
 const refreshToken=restored.data.session.refresh_token;
 check(window.location.hash===''&&!window.location.search,'SDK_LEFT_CALLBACK_CREDENTIALS');
 window.history.replaceState(null,'',coreCallbackPath('/WinWin/app/'));
 await core.signOut();await new Promise(resolve=>setTimeout(resolve,50));
 check(core.getSnapshot().phase==='SIGNED_OUT','CANCEL_DID_NOT_RETURN_SIGNED_OUT');
 check((await client.auth.getSession()).data.session===null&&saved.size===0,'CANCEL_LEFT_PERSISTED_SESSION');
 check(sessionStorage.getItem('winwin-recovery-pending')===null,'CANCEL_LEFT_RECOVERY_MARKER');
 check(repositoryCalls===0,'CANCEL_READ_PROTECTED_REPOSITORY');
 check(window.location.pathname==='/WinWin/app/winwin/core/callback'&&!window.location.search&&!window.location.hash,'CALLBACK_CREDENTIALS_NOT_CLEARED');
 stop();stop=null;
 probe=createClient(p.url,p.key,options);
 const revoked=await probe.auth.refreshSession({refresh_token:refreshToken});
 check(['refresh_token_not_found','session_not_found'].includes(revoked.error?.code)&&revoked.data.session===null,'CANCELLED_REFRESH_TOKEN_STILL_USABLE');
 const replay=await fetch(link.data.properties.action_link,{redirect:'manual'});
 check(replay.status===303,'REUSE_REDIRECT_FAILED');
 const replayURL=new URL(replay.headers.get('location'));const fragment=new URLSearchParams(replayURL.hash.slice(1));
 check(replayURL.origin===new URL(redirect).origin&&replayURL.pathname===new URL(redirect).pathname,'REUSE_RETURNED_WRONG_CALLBACK');
 check(fragment.has('error')&&fragment.get('error_code')==='otp_expired'&&!fragment.has('access_token')&&!fragment.has('refresh_token'),'USED_LINK_CREATED_NEW_SESSION');
 const login=await probe.auth.signInWithPassword({email:p.syntheticEmail,password:p.syntheticPassword});
 check(!login.error&&!!login.data.session,'CANCEL_CHANGED_SYNTHETIC_PASSWORD');
 report={result:'PASS',scope:'Actual selected Supabase Auth plus installed SDK, CoreSession and callback helpers in DOM test environment; no external email or real iPhone UI',checks:{recovery_form_ready:'PASS',protected_repository_reads:0,cancel_to_signed_out:'PASS',persisted_session_and_recovery_marker_cleared:'PASS',sdk_removed_callback_credentials:'PASS',canonical_path_set_by_test_harness:true,cancelled_refresh_token_rejected:'PASS',same_one_time_link_rejected_without_new_tokens:'PASS',original_synthetic_password_still_works:'PASS'},real_user_account_used:false,email_sent:false,password_update_called:false,device_ui_acceptance:'NOT_PERFORMED'};
}catch(error){failure=error instanceof AcceptanceFailure?error.message:'UNEXPECTED';}
finally{
 if(stop)stop();
 for(const c of [client,probe])if(c){try{if((await c.auth.signOut({scope:'local'})).error)cleanup='FAILED';}catch{cleanup='FAILED';}finally{await c.auth.dispose();}}
 dom?.window.close();
 for(const [key,descriptor]of globals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
 if(cleanup==='FAILED'&&!failure)failure='SYNTHETIC_SIGNOUT_FAILED';
}
if(failure){console.error('FAIL: '+failure+'; synthetic_signout='+cleanup);process.exitCode=1;}
else{report.synthetic_sdk_signout=cleanup;writeFileSync(evidence,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
