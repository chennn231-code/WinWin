// Local-only real Auth/PostgREST/browser acceptance. Never reads application .env.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const playwrightModule=process.env.WINWIN_PLAYWRIGHT_MODULE;
if(!playwrightModule){console.error('Set WINWIN_PLAYWRIGHT_MODULE to the installed Playwright index.mjs path before running local browser acceptance.');process.exit(2);}
let chromium;
try {
 ({chromium}=await import(pathToFileURL(playwrightModule).href));
 if(typeof chromium?.launch!=='function')throw new Error('Missing Chromium launcher');
} catch {
 console.error('WINWIN_PLAYWRIGHT_MODULE could not load a Playwright Chromium launcher. Check the installed module before running local browser acceptance.');
 process.exit(2);
}
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const work='/private/tmp/winwin-release-final-20261209';
const evidence=process.env.WINWIN_EVIDENCE_ROOT||join(root,'docs/reports/release-readiness-20261208/acceptance');mkdirSync(evidence,{recursive:true});
const output=execFileSync('supabase',['--workdir',work,'status','-o','env'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
const env=Object.fromEntries(output.split('\n').filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replaceAll('"','')];}));
const url=env.API_URL,key=env.PUBLISHABLE_KEY||env.ANON_KEY;
assert.equal(url,'http://127.0.0.1:59621');assert(key);
const results=[];const pass=s=>{results.push({check:s,result:'PASS'});console.log('PASS: '+s);};
const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const rpc=async(c,name,args)=>{const r=await c.rpc(name,args);if(r.error)throw new Error(name+': '+r.error.message);return r.data;};
const command=(c,id,op,payload,key=randomUUID())=>rpc(c,'winwin_core_command',{p_selected_identity_id:id,p_operation:op,p_payload:payload,p_idempotency_key:key});
const password='Test-'+randomUUID()+'!';const tag=randomUUID().slice(0,8);const accounts={};
const db=input=>execFileSync('docker',['exec','-i','supabase_db_winwin-release-final-20261209','psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input,encoding:'utf8'});
let browser,server; let replacementPassword='';
const safeError=e=>{let s=String(e?.message??e);for(const value of [password,replacementPassword])if(value)s=s.replaceAll(value,'[REDACTED]');return s.replace(/(token_hash|access_token|refresh_token|code)=[^&\s\"'>]+/g,'$1=[REDACTED]').replace(/[a-f0-9]{56,64}/gi,'[REDACTED]');};

async function mailLink(email,kind,afterId) {
 for(let n=0;n<100;n++){
  const listing=await (await fetch('http://127.0.0.1:59624/api/v1/messages')).json();
  for(const m of listing.messages??[]){
   if(m.ID===afterId||!(m.To??[]).some(t=>t.Address===email))continue;
   const detail=await (await fetch(`http://127.0.0.1:59624/api/v1/message/${m.ID}`)).json();
   const links=String(detail.HTML??detail.Text??'').match(/https?:[^\s"<>]+/g)??[];
   for(const raw of links){const link=raw.replaceAll('&amp;','&');const u=new URL(link);if(u.origin==='http://127.0.0.1:5192'&&u.pathname==='/winwin/core/callback'&&u.searchParams.get('type')===kind)return{id:m.ID,link,tokenHash:u.searchParams.get('token_hash')};}
  }
  await new Promise(r=>setTimeout(r,100));
 }
 throw new Error('Expected real SMTP message not received');
}

try {
for(const who of ['a','b','c']){const c=client(),email=`core-${tag}-${who}@example.test`;const r=await c.auth.signUp({email,password,options:{data:{display_name:`測試協作者 ${who.toUpperCase()}`}}});assert.equal(r.error,null);assert.equal(r.data.session,null,'Release setup requires real email confirmation');const before=await c.auth.signInWithPassword({email,password});assert(before.error,'Unconfirmed login must fail');const mail=await mailLink(email,'signup');const confirmed=await c.auth.verifyOtp({token_hash:mail.tokenHash,type:'signup'});assert.equal(confirmed.error,null);assert((await c.rpc('winwin_get_own_identity')).error,'Email-only Session cannot enter care API');await c.auth.signOut({scope:'local'});assert.equal((await c.auth.signInWithPassword({email,password})).error,null);const own=await rpc(c,'winwin_enroll_current_account');accounts[who]={client:c,id:own.identity_id,email};}
const {a,b,c}=accounts;
pass('three real SMTP confirmation messages; unconfirmed login and email-only Session care access denied; password login/enrollment succeeds');
const createKey=randomUUID();const created=await command(a.client,a.id,'create_case',{label:'權限驗證虛構個案'},createKey);const cid=created.case_id;
assert.deepEqual(await command(a.client,a.id,'create_case',{label:'權限驗證虛構個案'},createKey),created);
assert.equal((await rpc(a.client,'winwin_core_workspace',{p_selected_identity_id:a.id})).cases.length,1);
assert((await c.client.rpc('winwin_core_case',{p_selected_identity_id:c.id,p_case_id:cid})).error);
assert((await b.client.rpc('winwin_core_case',{p_selected_identity_id:a.id,p_case_id:cid})).error);
pass('atomic case bootstrap, idempotent replay, uninvited C and forged identity denied');
const invite=await command(a.client,a.id,'invite',{case_id:cid,email:b.email});
const inbox=await rpc(b.client,'winwin_core_workspace',{p_selected_identity_id:b.id});const item=inbox.invitations.find(i=>i.invitation_id===invite.invitation_id);assert(item);
const accept={case_id:cid,invitation_id:item.invitation_id,terms_hash:item.terms_hash,proposal_hash:item.proposal_hash};
const formed=await command(b.client,b.id,'accept_invitation',accept);assert.deepEqual(await command(b.client,b.id,'accept_invitation',accept),formed);
const bDetail=await rpc(b.client,'winwin_core_case',{p_selected_identity_id:b.id,p_case_id:cid});assert.equal(bDetail.label,'分享給我的照顧紀錄');assert.equal(bDetail.can_publish,false);assert.equal(bDetail.can_invite,false);
const other=await command(a.client,a.id,'create_case',{label:'未分享給 B 的虛構個案'});assert((await b.client.rpc('winwin_core_case',{p_selected_identity_id:b.id,p_case_id:other.case_id})).error);
assert.equal((await rpc(b.client,'winwin_list_case_care_context',{p_selected_identity_id:b.id,p_case_id:cid})).length,0);
pass('recipient-owned invitation inbox and duplicate acceptance form one membership/grant');
const updateKey=randomUUID();const up={case_id:cid,content:'虛構觀察：今日散步後膝部不適',source:'虛構本人觀察',occurred_at:null};
const updates=await Promise.all(Array.from({length:4},()=>command(a.client,a.id,'publish',up,updateKey)));assert(updates.every(u=>u.care_update_id===updates[0].care_update_id));
const q=await command(a.client,a.id,'ask',{case_id:cid,source_version_id:updates[0].care_update_version_id,title:'虛構膝部不適是否改善？'});
const candidates=await rpc(a.client,'winwin_list_action_assignees',{p_selected_identity_id:a.id,p_case_id:cid,p_source_version_id:updates[0].care_update_version_id});const target=candidates.find(x=>x.identity_id===b.id);assert(target);
const assign={case_id:cid,question_id:q.question_id,title:'虛構關懷電話',assignee_identity_id:b.id,assignee_membership_id:target.membership_id};const assignKey=randomUUID();const action=await command(a.client,a.id,'assign',assign,assignKey);assert.deepEqual(await command(a.client,a.id,'assign',assign,assignKey),action);
assert((await command(b.client,b.id,'start',{case_id:cid,action_id:action.action_id,cycle_id:action.cycle_id,expected_version:1}).then(()=>null,e=>e)));
const trans={case_id:cid,action_id:action.action_id,cycle_id:action.cycle_id};await command(b.client,b.id,'accept',{...trans,expected_version:1});
assert(await command(b.client,b.id,'accept',{...trans,expected_version:1}).then(()=>false,()=>true));
await command(b.client,b.id,'start',{...trans,expected_version:2});await command(b.client,b.id,'complete',{...trans,expected_version:3,result_note:'已電話確認，仍需後續觀察'});
let detail=await rpc(a.client,'winwin_core_case',{p_selected_identity_id:a.id,p_case_id:cid});assert.equal(detail.updates.length,1);assert.equal(detail.questions[0].state,'OPEN');assert.equal(detail.actions[0].state,'COMPLETED');assert.equal(detail.actions[0].result_note,'已電話確認，仍需後續觀察');
await command(a.client,a.id,'followup',{case_id:cid,question_id:q.question_id,expected_version:1,state:'RESOLVED',note:'另外確認已改善'});
assert(await command(a.client,a.id,'followup',{case_id:cid,question_id:q.question_id,expected_version:1,state:'OPEN',note:'過時請求'}).then(()=>false,()=>true));
pass('concurrent update and action dedupe; assignment/acceptance/start/completion separated; stale transitions rejected; question independently confirmed');
// Pending invitation withdrawal and expiry, including canonical direct API bypass attempts.
const withdrawn=await command(a.client,a.id,'invite',{case_id:cid,email:c.email});await command(a.client,a.id,'withdraw',{case_id:cid,invitation_id:withdrawn.invitation_id});
let ci=(await rpc(c.client,'winwin_core_workspace',{p_selected_identity_id:c.id})).invitations.find(i=>i.invitation_id===withdrawn.invitation_id);
assert.equal(ci.status,'WITHDRAWN');assert((await c.client.rpc('winwin_accept_invitation',{p_selected_identity_id:c.id,p_case_id:cid,p_invitation_id:ci.invitation_id,p_terms_hash:ci.terms_hash,p_proposal_hash:ci.proposal_hash})).error);
// Create a valid short-lived proposal through the canonical authenticated API, then let it genuinely expire.
const profile=JSON.parse(db('SELECT winwin_private.basic_collaborator_profile_v1();').trim());
const expiry=new Date(Date.now()+3000).toISOString();
const expiring=(await rpc(a.client,'winwin_propose_invitation',{p_selected_identity_id:a.id,p_case_id:cid,p_recipient_identity_id:c.id,
 p_terms:{...profile,case_id:cid,recipient_identity_id:c.id,relationship_type:'OTHER',purpose:'虛構到期驗證',valid_from:new Date().toISOString(),valid_until:new Date(Date.now()+90*86400000).toISOString(),expires_at:expiry},p_idempotency_key:randomUUID()}))[0];
await new Promise(r=>setTimeout(r,Math.max(0,new Date(expiry).getTime()-Date.now()+100)));
ci=(await rpc(c.client,'winwin_core_workspace',{p_selected_identity_id:c.id})).invitations.find(i=>i.invitation_id===expiring.invitation_id);assert.equal(ci.status,'EXPIRED');
const expiredError=await command(c.client,c.id,'accept_invitation',{case_id:cid,...ci}).then(()=>null,e=>e);assert(expiredError?.message.includes('WINWIN_INVITATION_NOT_ELIGIBLE'));
pass('withdrawn invitation denied by canonical acceptance API; expired invitation visible but cannot form authority');
const unfinished=await command(a.client,a.id,'assign',{...assign,title:'撤權前尚未完成工作'});
await command(a.client,a.id,'revoke',{case_id:cid,membership_id:formed.membership_id});
assert((await b.client.rpc('winwin_core_case',{p_selected_identity_id:b.id,p_case_id:cid})).error);
assert.equal((await rpc(b.client,'winwin_list_care_updates',{p_selected_identity_id:b.id,p_case_id:cid})).length,0);
assert(await command(b.client,b.id,'accept',{case_id:cid,action_id:unfinished.action_id,cycle_id:unfinished.cycle_id,expected_version:1}).then(()=>false,()=>true));
detail=await rpc(a.client,'winwin_core_case',{p_selected_identity_id:a.id,p_case_id:cid});assert.equal(detail.actions.find(x=>x.action_id===unfinished.action_id).state,'NEEDS_REASSIGNMENT');assert.equal(detail.actions.find(x=>x.action_id===action.action_id).history[0].completed_at!==null,true);
assert.equal((await rpc(c.client,'winwin_list_actions',{p_selected_identity_id:c.id,p_case_id:cid})).length,0);
for(const table of ['winwin_questions','winwin_question_followups','winwin_action_results','winwin_invitation_withdrawals'])assert((await b.client.from(table).select('*')).error);
const ended=detail.actions.find(x=>x.action_id===unfinished.action_id);const successor=ended.candidates.find(x=>x.identity_id===a.id);assert(successor);
const reassignment={case_id:cid,action_id:ended.action_id,cycle_id:ended.cycle_id,expected_version:ended.row_version,assignee_identity_id:successor.identity_id,assignee_membership_id:successor.membership_id};const reassignmentKey=randomUUID();const next=await command(a.client,a.id,'reassign',reassignment,reassignmentKey);assert.deepEqual(await command(a.client,a.id,'reassign',reassignment,reassignmentKey),next);
const reassigned=(await rpc(a.client,'winwin_core_case',{p_selected_identity_id:a.id,p_case_id:cid})).actions.find(x=>x.action_id===unfinished.action_id);assert.equal(reassigned.state,'ASSIGNED');assert.equal(reassigned.history.length,2);assert.equal(reassigned.history[0].end_reason,'ACCESS_REVOKED');
pass('revocation rejects subsequent reads/writes, closes unfinished responsibility, preserves completed history; direct protected tables denied');
await a.client.auth.signOut();await a.client.auth.signInWithPassword({email:a.email,password});assert.equal((await rpc(a.client,'winwin_core_case',{p_selected_identity_id:a.id,p_case_id:cid})).questions[0].state,'RESOLVED');
pass('real logout/login retains persisted records and independent question history');
if(process.env.WINWIN_SKIP_BROWSER!=='1') {
 let frontendAnnounced=false;
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5192','--strictPort'],{cwd:join(root,'app'),env:{...process.env,VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key},stdio:['ignore','pipe','ignore']});
 server.stdout.on('data',chunk=>{if(String(chunk).includes('http://127.0.0.1:5192'))frontendAnnounced=true;});
 let frontendReady=false;
 for(let n=0;n<100;n++){assert.equal(server.exitCode,null,'Owned acceptance frontend failed to start');try{if(frontendAnnounced&&(await fetch('http://127.0.0.1:5192')).ok){frontendReady=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
 assert(frontendReady,'Owned acceptance frontend did not become ready');
 browser=await chromium.launch({headless:true,executablePath:process.env.WINWIN_BROWSER_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const ca=await browser.newContext({viewport:{width:1365,height:1000}}),cb=await browser.newContext({viewport:{width:390,height:844}}),cc=await browser.newContext();
 const pa=await ca.newPage(),pb=await cb.newPage(),pc=await cc.newPage();const pageErrors=[];for(const p of [pa,pb,pc])p.on('pageerror',e=>pageErrors.push(e.message));
 const base='http://127.0.0.1:5192';const click=async(p,name)=>{await p.getByRole('button',{name,exact:true}).click();};const ready=p=>p.getByRole('heading',{name:'我的工作區',exact:true}).waitFor();
 const login=async(p,account,secret=password)=>{await p.goto(base+'/winwin/core');await p.getByLabel('電子郵件',{exact:true}).fill(account.email);await p.getByLabel('密碼',{exact:true}).fill(secret);await click(p,'登入');await ready(p);};
 await login(pa,a);await login(pb,b);await login(pc,c);
 await pa.getByText('建立新個案',{exact:true}).click();await pa.getByLabel('個案稱呼').fill('雙帳號驗收虛構個案');await click(pa,'建立個案');await pa.getByRole('link',{name:'雙帳號驗收虛構個案',exact:true}).waitFor();await pa.reload();await pa.getByRole('link',{name:'雙帳號驗收虛構個案',exact:true}).click();
 await pa.locator('summary').filter({hasText:/^送出協作邀請$/}).click();await pa.getByLabel('協作者電子郵件').fill(b.email);await click(pa,'送出協作邀請');await pa.getByText('測試協作者 B · 等待接受',{exact:true}).waitFor();await click(pb,'更新資料');await click(pb,'同意範圍並接受邀請');await pb.getByRole('link',{name:'分享給我的照顧紀錄',exact:true}).click();await pb.getByRole('heading',{name:'分享給我的照顧紀錄',exact:true}).waitFor();
 const caseUrl=pa.url();await pc.goto(caseUrl);await pc.getByRole('alert').waitFor();assert.equal(await pc.getByText('雙帳號驗收虛構個案',{exact:true}).count(),0);
 await pa.locator('summary').filter({hasText:/^發布照顧更新$/}).click();await pa.getByLabel('照顧情況').fill('虛構照顧更新：今天需要協助確認用品');await pa.getByLabel('資訊來源',{exact:true}).fill('虛構本人觀察');await click(pa,'發布照顧更新');await pa.locator('summary').filter({hasText:/^從此更新建立問題$/}).click();await pa.getByLabel('需要後續確認的問題').fill('虛構用品是否備齊？');await click(pa,'從此更新建立問題');
 await pa.getByLabel('選擇來源問題').selectOption({label:'虛構用品是否備齊？'});await pa.getByLabel('工作內容',{exact:true}).fill('虛構用品確認電話');await pa.getByLabel('指派給',{exact:true}).selectOption({label:'測試協作者 B'});let assignRequests=0;
 await pa.route(`${url}/rest/v1/rpc/winwin_core_command`,async route=>{if(route.request().postDataJSON().p_operation==='assign'&&assignRequests++===0){await route.fetch();await route.abort('failed');}else await route.continue();});
 await click(pa,'建立工作並指派');await pa.getByRole('button',{name:'重試剛才操作',exact:true}).waitFor();await click(pa,'重試剛才操作');await pa.unroute(`${url}/rest/v1/rpc/winwin_core_command`);
 const browserCase=caseUrl.split('/').at(-1);const savedActions=await rpc(a.client,'winwin_core_case',{p_selected_identity_id:a.id,p_case_id:browserCase});assert.equal(savedActions.actions.length,1);assert.equal(assignRequests,2);
 await pa.getByText('承接者：測試協作者 B · 已指派，等待接受',{exact:true}).waitFor();
 await click(pb,'更新資料');await click(pb,'接受工作');await click(pb,'開始工作');await pb.getByLabel('處理結果',{exact:true}).fill('已確認用品備齊，待 A 另行確認');await click(pb,'完成工作');await pb.getByText('處理結果：已確認用品備齊，待 A 另行確認',{exact:true}).waitFor();
 await click(pa,'更新資料');await pa.getByText('處理結果：已確認用品備齊，待 A 另行確認',{exact:true}).waitFor();assert.equal(await pa.getByLabel('確認結果').inputValue(),'OPEN');
 for(const p of [pa,pb])assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await pa.screenshot({path:join(evidence,'desktop-completed-question-open.png'),fullPage:true});await pb.screenshot({path:join(evidence,'mobile-completed-history.png'),fullPage:true});
 await pa.setViewportSize({width:390,height:844});await pb.setViewportSize({width:1365,height:1000});await pa.getByLabel('確認結果').selectOption('RESOLVED');await pa.getByLabel('確認說明').fill('另行確認用品已備齊，原問題解決');await click(pa,'保存問題確認');await pa.reload();await pa.locator('#core-questions article > p').filter({hasText:/^已確認解決$/}).waitFor();
 for(const p of [pa,pb])assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await pa.screenshot({path:join(evidence,'mobile-owner-question-confirmed.png'),fullPage:true});await pb.screenshot({path:join(evidence,'desktop-collaborator-results.png'),fullPage:true});
 // Browser logout/login persistence for both independent sessions.
 for(const [p,account] of [[pa,a],[pb,b]]){await click(p,'登出');await p.getByLabel('電子郵件',{exact:true}).fill(account.email);await p.getByLabel('密碼',{exact:true}).fill(password);await click(p,'登入');await p.getByText('工作與責任',{exact:true}).first().waitFor();await p.reload();await p.getByText('處理結果：已確認用品備齊，待 A 另行確認',{exact:true}).waitFor();}
 await pa.setViewportSize({width:1365,height:1000});await pb.setViewportSize({width:390,height:844});await pa.getByText('變更存取權限',{exact:true}).click();await click(pa,'確認撤銷協作權限');await pa.getByText('測試協作者 B · 已撤銷',{exact:true}).waitFor();await click(pb,'更新資料');await pb.getByRole('alert').waitFor();assert.equal(await pb.getByText('虛構照顧更新：今天需要協助確認用品',{exact:true}).count(),0);
 await pb.screenshot({path:join(evidence,'mobile-revoked.png'),fullPage:true});
 // Real SDK Auth race: hold A token response; focus/visibility must not admit B.
 await click(pa,'登出');let releaseAuth,seenAuth;const authHeld=new Promise(r=>releaseAuth=r),authSeen=new Promise(r=>seenAuth=r);let tokenRequests=0;
 await pa.route(`${url}/auth/v1/token?grant_type=password`,async route=>{tokenRequests++;const response=await route.fetch();seenAuth();await authHeld;await route.fulfill({response});});
 await pa.getByLabel('電子郵件',{exact:true}).fill(a.email);await pa.getByLabel('密碼',{exact:true}).fill(password);await click(pa,'登入');await authSeen;
 await pa.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});assert(await pa.getByRole('button',{name:'處理中…',exact:true}).isDisabled());
 await pa.getByLabel('電子郵件',{exact:true}).fill(b.email);await pa.getByLabel('密碼',{exact:true}).fill(password);await pa.locator('form').evaluate(f=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));releaseAuth();await pa.getByRole('heading',{name:'雙帳號驗收虛構個案',exact:true}).waitFor();assert.equal(tokenRequests,1);await pa.unroute(`${url}/auth/v1/token?grant_type=password`);assert.equal(await pa.getByText(`目前帳號：${a.email}`,{exact:true}).count(),1);
 pass('browser network outcome unknown retry reuses receipt without duplicate action; Auth mutation race blocks second login across focus/visibility');
 // Exercise real UI registration with a fourth synthetic account.
 await pc.goto(base+'/winwin/core');await click(pc,'登出');await click(pc,'建立新帳號');await pc.getByLabel('顯示名稱',{exact:true}).fill('虛構註冊測試');await pc.getByLabel('電子郵件',{exact:true}).fill(`core-${tag}-ui@example.test`);await pc.getByLabel('密碼',{exact:true}).fill(password);await click(pc,'註冊');await pc.getByText('若註冊可完成，請查看電子郵件確認信，確認後再登入。',{exact:true}).waitFor();const uiFirst=await mailLink(`core-${tag}-ui@example.test`,'signup');await new Promise(r=>setTimeout(r,1100));await click(pc,'重新寄送驗證信');await pc.getByLabel('電子郵件',{exact:true}).fill(`core-${tag}-ui@example.test`);await click(pc,'寄送驗證信');const uiMail=await mailLink(`core-${tag}-ui@example.test`,'signup',uiFirst.id);assert((await client().auth.verifyOtp({token_hash:uiFirst.tokenHash,type:'signup'})).error);await pc.goto(uiMail.link);await pc.getByText('信箱已驗證，請使用密碼登入。',{exact:true}).waitFor();await pc.getByRole('heading',{name:'登入 WinWin',exact:true}).waitFor();assert.equal(new URL(pc.url()).search,'');await pc.getByLabel('電子郵件',{exact:true}).fill(`core-${tag}-ui@example.test`);await pc.getByLabel('密碼',{exact:true}).fill(password);await click(pc,'登入');await click(pc,'確認建立我的 WinWin 身分');await ready(pc);

 // Actual browser transport throttling, duplicate-submit protection and mobile CareNeed interaction.
 await pc.setViewportSize({width:390,height:844});const slow=await cc.newCDPSession(pc);await slow.send('Network.enable');await slow.send('Network.emulateNetworkConditions',{offline:false,latency:500,downloadThroughput:65536,uploadThroughput:32768});let creates=0;
 await pc.route(`${url}/rest/v1/rpc/winwin_core_command`,async route=>{if(route.request().postDataJSON().p_operation==='create_case')creates++;await route.continue();});
 await pc.getByText('建立新個案',{exact:true}).click();await pc.getByLabel('個案稱呼').fill('慢網路手機虛構個案');await click(pc,'建立個案');await pc.locator('form').evaluate(f=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await pc.getByRole('link',{name:'慢網路手機虛構個案',exact:true}).click();assert.equal(creates,1);await pc.unroute(`${url}/rest/v1/rpc/winwin_core_command`);
 await pc.locator('summary').filter({hasText:/^新增照顧需求$/}).click();await pc.getByLabel('照顧需求名稱').fill('慢網路餐食協助');await click(pc,'新增照顧需求');await pc.getByText('已保存。',{exact:true}).waitFor();await pc.locator('summary').filter({hasText:/^發布照顧更新$/}).click();await pc.getByLabel('相關照顧需求').selectOption({label:'慢網路餐食協助'});await pc.getByLabel('照顧情況').fill('慢網路虛構觀察');await pc.getByLabel('資訊來源',{exact:true}).fill('虛構手機觀察');await click(pc,'發布照顧更新');await pc.getByText('慢網路虛構觀察',{exact:true}).waitFor();assert(await pc.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await pc.screenshot({path:join(evidence,'mobile-slow-network.png'),fullPage:true});
 await slow.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await slow.detach();pass('real resend confirmation invalidates old link; mobile network throttled at 500ms/64KBps; duplicate form submit creates one case; CareNeed and linked update work');
 // Recovery through real SMTP and a second independent signed-in device.
 const other=await browser.newContext();const po=await other.newPage();await login(po,a);
 await click(pa,'登出');await click(pa,'忘記密碼');await pa.getByLabel('電子郵件',{exact:true}).fill(a.email);await click(pa,'寄送密碼重設信');
 await pa.getByText('若此信箱可使用，我們已寄送密碼重設連結。請查看收件匣與垃圾郵件。',{exact:true}).waitFor();
 const recovery=await mailLink(a.email,'recovery');await pa.goto(recovery.link);await pa.getByRole('heading',{name:'設定新密碼',exact:true}).waitFor();await pa.getByLabel('新密碼',{exact:true}).waitFor();
 await pa.reload();await pa.getByLabel('新密碼',{exact:true}).waitFor();assert.equal(await pa.getByText('虛構用品是否備齊？',{exact:true}).count(),0);
 const recoveryDenied=await pa.evaluate(async({url,key,id})=>{const item=Object.keys(localStorage).find(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'));const session=JSON.parse(localStorage.getItem(item));const r=await fetch(url+'/rest/v1/rpc/winwin_get_own_identity',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});return{status:r.status,code:(await r.json()).message};},{url,key,id:a.id});assert.equal(recoveryDenied.code,'WINWIN_PASSWORD_SIGNIN_REQUIRED');
 replacementPassword='New-'+randomUUID()+'!';await pa.getByLabel('新密碼',{exact:true}).fill(replacementPassword);await pa.getByLabel('再次輸入新密碼',{exact:true}).fill('different-password');await click(pa,'更新密碼並登出所有裝置');await pa.getByText('兩次輸入的密碼不同。',{exact:true}).waitFor();
 await pa.getByLabel('再次輸入新密碼',{exact:true}).fill(replacementPassword);await click(pa,'更新密碼並登出所有裝置');await pa.getByRole('heading',{name:'登入 WinWin',exact:true}).waitFor();
 await po.getByRole('heading',{name:'登入 WinWin',exact:true}).waitFor({timeout:22000});assert.equal(await po.getByRole('heading',{name:'我的工作區',exact:true}).count(),0);
 const stale=await a.client.rpc('winwin_get_own_identity');assert.equal(stale.error?.message,'WINWIN_SESSION_REVOKED');const staleUser=await a.client.auth.getUser();assert(staleUser.error,'Auth user endpoint must reject revoked Session');assert((await client().auth.signInWithPassword({email:a.email,password})).error);assert.equal((await a.client.auth.signInWithPassword({email:a.email,password:replacementPassword})).error,null);
 await pa.goto(recovery.link);await pa.getByText('連結已過期、已使用或無法確認。請重新申請驗證或密碼重設信。',{exact:true}).waitFor();assert.equal(await pa.getByLabel('新密碼',{exact:true}).count(),0);await click(pa,'取消恢復並返回登入');
 pass('real recovery email/callback; reload stays restricted; recovery JWT denied at API; mismatched passwords rejected; password reset revokes every device; used link cannot reset again');
 // Server revocation must be retriable even when SDK clears local storage after a failed logout.
 await login(pa,a,replacementPassword);await login(po,a,replacementPassword);await pa.getByText('帳號安全',{exact:true}).click();let logoutRequests=0;
 await pa.route(`${url}/auth/v1/logout?scope=global`,async route=>{logoutRequests++;if(logoutRequests===1)await route.abort('failed');else await route.continue();});await click(pa,'登出所有裝置');await pa.getByRole('heading',{name:'受保護畫面已清除',exact:true}).waitFor();assert.equal((await a.client.rpc('winwin_get_own_identity')).error,null);await click(pa,'重試登出');await pa.getByRole('heading',{name:'登入 WinWin',exact:true}).waitFor();await po.getByRole('heading',{name:'登入 WinWin',exact:true}).waitFor({timeout:22000});assert.equal(logoutRequests,2);await pa.unroute(`${url}/auth/v1/logout?scope=global`);
 pass('failed global logout stays locked; retry revokes all devices after SDK local session removal instead of reporting a false success');
 // Invalid recovery link must never reset a pre-existing signed-in account.
 await pc.goto(base+'/winwin/core/callback?type=recovery&token_hash='+'0'.repeat(64));await pc.getByText('連結已過期、已使用或無法確認。請重新申請驗證或密碼重設信。',{exact:true}).waitFor();assert.equal(await pc.getByLabel('新密碼',{exact:true}).count(),0);await click(pc,'取消恢復並返回登入');assert.equal((await client().auth.signInWithPassword({email:`core-${tag}-ui@example.test`,password})).error,null);
const bSession=(await b.client.auth.getSession()).data.session;db(`UPDATE auth.users SET banned_until=clock_timestamp()+interval '1 hour' WHERE id='${bSession.user.id}';`);assert.equal((await b.client.rpc('winwin_list_care_updates',{p_selected_identity_id:b.id,p_case_id:cid})).error?.message,'WINWIN_ACCOUNT_NOT_ELIGIBLE');db(`UPDATE auth.users SET banned_until=NULL WHERE id='${bSession.user.id}';`);pass('server-owned account ban rejects stale JWT on historical protected RPCs');
 // Live not_after expiration denies an otherwise-unexpired access JWT.
 const exp=client();assert.equal((await exp.auth.signInWithPassword({email:b.email,password})).error,null);const expSession=(await exp.auth.getSession()).data.session;const claims=JSON.parse(Buffer.from(expSession.access_token.split('.')[1],'base64url').toString());assert(claims.exp>Math.floor(Date.now()/1000));db(`UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id='${claims.session_id}';`);assert.equal((await exp.rpc('winwin_get_own_identity')).error?.message,'WINWIN_SESSION_REVOKED');
 pass('invalid recovery link cannot change an existing account; server session expiration rejects still-unexpired JWT');
const du=client();assert.equal((await du.auth.signInWithPassword({email:`core-${tag}-ui@example.test`,password})).error,null);const duid=(await du.auth.getUser()).data.user.id;await new Promise(r=>setTimeout(r,1100));assert.equal((await du.auth.resetPasswordForEmail(`core-${tag}-ui@example.test`,{redirectTo:base+'/winwin/core/callback'})).error,null);const expiredMail=await mailLink(`core-${tag}-ui@example.test`,'recovery');db(`UPDATE auth.users SET recovery_sent_at=clock_timestamp()-interval '2 hours' WHERE id='${duid}';`);await pc.goto(expiredMail.link);await pc.getByText('連結已過期、已使用或無法確認。請重新申請驗證或密碼重設信。',{exact:true}).waitFor();assert.equal(await pc.getByLabel('新密碼',{exact:true}).count(),0);pass('unused real recovery email expires at server OTP boundary and cannot change a password');
 await pc.goto(base+'/v2/prototype');await pc.getByText('WinWin',{exact:false}).first().waitFor();
 await pc.goto(base+'/v2/prototype/cases/demo-case/coverage-scenario');await pc.getByRole('heading',{name:'如果明天我不能照顧呢？',exact:true}).waitFor();await pc.getByRole('group',{name:'暫時無法照顧的人',exact:true}).getByRole('button').first().click();await click(pc,'下一步');await pc.getByRole('group',{name:'情境期間',exact:true}).getByRole('button').filter({hasText:'72 小時'}).click();await pc.getByLabel('中斷開始時間').fill('2026-09-20T08:00');await click(pc,'下一步');await click(pc,'開始分析');await pc.getByRole('button',{name:'重新分析目前安排',exact:true}).waitFor();await click(pc,'重新分析目前安排');await pc.getByRole('link',{name:'查看照顧缺口與替代安排',exact:true}).click();await pc.getByRole('heading',{name:'本次 72 小時中斷情境的備援整理',exact:true}).waitFor();await pc.screenshot({path:join(evidence,'competition-72h-preserved.png'),fullPage:true});pass('existing explicitly synthetic competition 72-hour setup/analysis/reanalysis/backup view preserved; separate from real Core account acceptance');
 assert.equal(pageErrors.length,0,pageErrors.join('\n'));
 pass('desktop A/mobile B isolated browser sessions: create/reload/invite/accept/publish/question/assign/accept/start/complete/separate resolution/logout/relogin/revoke; C denied; UI signup; prototype smoke');
}
} catch(e){if(browser){let n=0;for(const context of browser.contexts())for(const page of context.pages()){writeFileSync(join(evidence,`failure-${n}.txt`),await page.locator('body').innerText());if(await page.locator('input[type=password]').count()===0){await page.screenshot({path:join(evidence,`failure-${n}.png`),fullPage:true});writeFileSync(join(evidence,`failure-${n}.txt`),await page.locator('body').innerText());}n++;}}results.push({check:'acceptance run',result:'FAIL',error:safeError(e)});console.error(safeError(e));process.exitCode=1;}
finally{if(browser)await browser.close();if(server)server.kill();writeFileSync(join(evidence,'results.json'),JSON.stringify({at:new Date().toISOString(),endpoint:url,results},null,2));}
