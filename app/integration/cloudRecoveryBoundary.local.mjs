// Manual cloud functional regression; stdin credentials stay in memory. No email is sent.
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
class BoundaryFailure extends Error {}
const check=(value,code)=>{if(!value)throw new BoundaryFailure(code);};
let client=null,report=null,failure=null,cleanup='NOT_STARTED',evidence=null;
try{
 const p=JSON.parse(readFileSync(0,'utf8'));
 check(p.url==='https://nisrzmtzdacpapqhgosi.supabase.co','PROJECT_SCOPE_INVALID');
 check(typeof p.syntheticEmail==='string'&&p.syntheticEmail.endsWith('@example.test'),'SYNTHETIC_SCOPE_INVALID');
 check(typeof p.syntheticAuthUserId==='string'&&/^[0-9a-f-]{36}$/i.test(p.syntheticAuthUserId),'SYNTHETIC_USER_ID_REQUIRED');
 if(p.evidence){check(p.evidence.startsWith('/private/tmp/winwin-'),'EVIDENCE_PATH_INVALID');evidence=p.evidence;}
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const admin=createClient(p.url,p.adminKey,options);client=createClient(p.url,p.key,options);
 const existing=await admin.auth.admin.getUserById(p.syntheticAuthUserId);
 check(!existing.error&&existing.data.user?.email===p.syntheticEmail&&!!existing.data.user.email_confirmed_at,'EXISTING_CONFIRMED_SYNTHETIC_USER_REQUIRED');
 const generated=await admin.auth.admin.generateLink({type:'recovery',email:p.syntheticEmail,options:{redirectTo:'https://chennn231-code.github.io/WinWin/app/winwin/core/callback'}});
 check(!generated.error,'SYNTHETIC_RECOVERY_LINK_FAILED');
 const verified=await client.auth.verifyOtp({token_hash:generated.data.properties.hashed_token,type:'recovery'});
 check(!verified.error&&verified.data.session,'SYNTHETIC_RECOVERY_VERIFY_FAILED');
 const claims=JSON.parse(Buffer.from(verified.data.session.access_token.split('.')[1],'base64url').toString());
 check((claims.amr??[]).some(x=>x.method==='otp'),'EXPECTED_RECOVERY_OTP_METHOD');
 check(!(claims.amr??[]).some(x=>x.method==='password'),'RECOVERY_MUST_NOT_CARRY_PASSWORD_METHOD');
 const read=await client.rpc('winwin_get_own_identity');
 check(read.error?.message==='WINWIN_PASSWORD_SIGNIN_REQUIRED','RECOVERY_IDENTITY_READ_NOT_BLOCKED');
 const enroll=await client.rpc('winwin_enroll_current_account');
 check(enroll.error?.message==='WINWIN_PASSWORD_SIGNIN_REQUIRED','RECOVERY_ENROLLMENT_NOT_BLOCKED');
 report={result:'PASS',scope:'Actual selected Supabase Auth and PostgREST; existing confirmed synthetic account; no email or password change',recovery_auth_method:'otp',identity_read:'DENIED_WINWIN_PASSWORD_SIGNIN_REQUIRED',identity_enrollment:'DENIED_WINWIN_PASSWORD_SIGNIN_REQUIRED',real_user_session_used:false,limitations:'Only these two RPCs tested; not email, UI, Storage, Realtime or comprehensive device acceptance'};
}catch(error){failure=error instanceof BoundaryFailure?error.message:'UNEXPECTED';}
finally{
 if(client){try{const out=await client.auth.signOut({scope:'local'});cleanup=out.error?'FAILED':'PASS';}catch{cleanup='FAILED';}}
 if(cleanup==='FAILED'&&!failure)failure='SYNTHETIC_SIGNOUT_FAILED';
}
if(failure){console.error('FAIL: '+failure+'; synthetic_signout='+cleanup);process.exitCode=1;}
else{report.synthetic_sdk_signout=cleanup;if(evidence)writeFileSync(evidence,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
