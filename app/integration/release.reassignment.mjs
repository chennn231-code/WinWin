// Real local Auth/SMTP/Postgres + Core UI. Fixtures use APIs; workflow uses keyboard only.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {localConnection,root,site} from './releaseEnvironment.mjs';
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

const {url,key,mail}=localConnection();
const evidence=process.env.WINWIN_REASSIGNMENT_EVIDENCE||join(root,'docs/reports/real-acceptance-20261225/reassignment');
mkdirSync(evidence,{recursive:true});
const checks=[],keyboardSteps=[],pageErrors=[],focusAfterSave=[];
const pass=check=>{checks.push({check,result:'PASS'});console.log('PASS: '+check);};
const password='Local-test-'+randomUUID()+'!';
const tag=randomUUID().slice(0,8);
const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const rpc=async(c,name,args)=>{const r=await c.rpc(name,args);assert.equal(r.error,null,name+': '+r.error?.message);return r.data;};
const command=(account,op,payload)=>rpc(account.client,'winwin_core_command',{
 p_selected_identity_id:account.id,p_operation:op,p_payload:payload,p_idempotency_key:randomUUID()
});
async function account(who){
 const c=client(),email=`reassign-${tag}-${who.toLowerCase()}@example.test`,name=`${who}｜虛構驗收`+(who==='C'?'長姓名測試'.repeat(10):'');
 const signed=await c.auth.signUp({email,password,options:{data:{display_name:name}}});
 assert.equal(signed.error,null);assert.equal(signed.data.session,null);
 let token;
 for(let n=0;n<100&&!token;n++){
  const listing=await(await fetch(mail+'/api/v1/messages')).json();
  for(const message of listing.messages??[]){
   if(!(message.To??[]).some(to=>to.Address===email))continue;
   const body=await(await fetch(mail+'/api/v1/message/'+message.ID)).json();
   for(const link of String(body.HTML??body.Text??'').match(/https?:[^\s"<>]+/g)??[]){
    const target=new URL(link.replaceAll('&amp;','&'));
    if(target.origin===site&&target.pathname==='/winwin/core/callback'&&target.searchParams.get('type')==='signup')token=target.searchParams.get('token_hash');
   }
  }
  if(!token)await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert(token,'Real local confirmation mail is required');
 assert.equal((await c.auth.verifyOtp({token_hash:token,type:'signup'})).error,null);
 await c.auth.signOut({scope:'local'});
 assert.equal((await c.auth.signInWithPassword({email,password})).error,null);
 const identity=await rpc(c,'winwin_enroll_current_account');
 return{client:c,id:identity.identity_id,email,name};
}
// Tab traversal compares focus only. No locator.focus(), click(), fill(), selectOption(),
// DOM mutation, synthetic submit, or mouse input drives the tested workflow.
async function tabTo(page,locator,label){
 await page.bringToFront();
 await locator.waitFor({state:'visible'});
 for(let tabs=0;tabs<150;tabs++){
  if(await locator.evaluate(element=>element===document.activeElement)){
   const visible=await locator.evaluate(element=>{
    const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
    return{inside:rect.left>=-1&&rect.right<=innerWidth+1&&rect.top>=-1&&rect.bottom<=innerHeight+1,
     outline:style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>0};
   });
   assert(visible.inside,'Focused control must be within viewport: '+label);
   assert(visible.outline,'Focused control must have a visible outline: '+label);
   keyboardSteps.push({label,tabs,viewport:page.viewportSize(),visibleFocus:true});return;
  }
  await page.keyboard.press('Tab');
 }
 throw new Error('Keyboard could not reach '+label);
}
async function pressButton(page,name){
 await tabTo(page,page.getByRole('button',{name,exact:true}),name);
 await page.keyboard.press('Enter');
}
async function choose(page,select,value,label){
 await tabTo(page,select,label);
 const options=await select.locator('option').evaluateAll(rows=>rows.map(row=>({value:row.value,disabled:row.disabled,label:row.label})));
 const index=options.findIndex(option=>option.value===value);assert(index>=0&&!options[index].disabled);
 // Chrome on this Mac supports native select type-ahead; fixture names have unique ASCII prefixes.
 const prefix=options[index].label.charAt(0);assert(/^[A-Z]$/.test(prefix));
 assert.equal(options.filter(option=>option.label.startsWith(prefix)).length,1);
 await page.keyboard.press(prefix.toLowerCase());
 assert.equal(await select.inputValue(),value,'Keyboard type-ahead must select: '+label);
 await page.keyboard.press('Tab');
}
async function login(page,who){
 await page.goto(site+'/winwin/core');
 await tabTo(page,page.getByRole('link',{name:'跳至主要內容',exact:true}),'登入頁跳至主要內容');await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'core-workspace','Skip link moves focus to the permanent content target');
 await tabTo(page,page.getByLabel('電子郵件',{exact:true}),'登入電子郵件');await page.keyboard.type(who.email);
 await page.keyboard.press('Tab');await page.keyboard.type(password);
 await pressButton(page,'登入');
 await page.getByRole('heading',{name:'我的工作區',exact:true}).waitFor();
}
async function reflow(page,label){
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' has horizontal overflow');
 await page.screenshot({path:join(evidence,label+'.png'),fullPage:true});
}
function assertOriginalHistory(current,ended){
 const {successor_cycle_id,...facts}=current.history.find(row=>row.cycle_id===ended.cycle_id);
 const {successor_cycle_id:previousSuccessor,...oldFacts}=ended.history[0];
 assert.equal(previousSuccessor,null);assert.equal(successor_cycle_id,current.cycle_id);
 assert.deepEqual(facts,oldFacts); // Only the derived successor link may change; original facts must not.
}
async function savedFocus(page,label){
 await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='status');
 focusAfterSave.push({label,...await page.evaluate(()=>({tag:document.activeElement.tagName,role:document.activeElement.getAttribute('role'),text:document.activeElement.textContent}))});
}
let browser,server;
try{
 const [a,b,c]=await Promise.all(['A','B','C'].map(account));
 const {case_id:caseId}=await command(a,'create_case',{label:'真實重派鍵盤驗收虛構個案'});
 for(const collaborator of [b,c]){
  const invitation=await command(a,'invite',{case_id:caseId,email:collaborator.email});
  const inbox=await rpc(collaborator.client,'winwin_core_workspace',{p_selected_identity_id:collaborator.id});
  const item=inbox.invitations.find(row=>row.invitation_id===invitation.invitation_id);assert(item);
  await command(collaborator,'accept_invitation',{case_id:caseId,invitation_id:item.invitation_id,terms_hash:item.terms_hash,proposal_hash:item.proposal_hash});
 }
 const update=await command(a,'publish',{case_id:caseId,content:'虛構觀察，需持續確認餐食用品',source:'虛構測試觀察',occurred_at:null});
 const question=await command(a,'ask',{case_id:caseId,source_version_id:update.care_update_version_id,title:'虛構用品問題仍待確認'});
 const candidates=await rpc(a.client,'winwin_list_action_assignees',{p_selected_identity_id:a.id,p_case_id:caseId,p_source_version_id:update.care_update_version_id});
 const original=candidates.find(row=>row.identity_id===b.id);assert(original);
 const assigned=await command(a,'assign',{case_id:caseId,question_id:question.question_id,title:'虛構工作重新指派驗收'+'長標題'.repeat(20),assignee_identity_id:b.id,assignee_membership_id:original.membership_id});
 const details=who=>rpc(who.client,'winwin_core_case_details',{p_selected_identity_id:who.id,p_case_id:caseId});
 const findAction=detail=>detail.actions.find(action=>action.action_id===assigned.action_id);
 const findQuestion=detail=>detail.questions.find(row=>row.question_id===question.question_id);
 pass('three independent real password accounts confirmed via local SMTP; API fixtures create case/invitations/update/question/assigned action');
 let frontendAnnounced=false;
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5192','--strictPort'],{
  cwd:join(root,'app'),env:{...process.env,VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key},stdio:['ignore','pipe','ignore']
 });
 server.stdout.on('data',chunk=>{if(String(chunk).includes(site))frontendAnnounced=true;});
 let listening=false;
 for(let n=0;n<100;n++){
  assert.equal(server.exitCode,null,'Acceptance frontend failed to start; do not reuse an unknown process');
  try{if(frontendAnnounced&&(await fetch(site)).ok){listening=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert(listening,'Local test frontend must be ready');
 browser=await chromium.launch({headless:true,executablePath:process.env.WINWIN_BROWSER_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const contexts=await Promise.all([
  browser.newContext({viewport:{width:1365,height:1000}}),
  browser.newContext({viewport:{width:390,height:844}}),
  browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3})
 ]);
 const [pa,pb,pc]=await Promise.all(contexts.map(context=>context.newPage()));
 for(const page of [pa,pb,pc]){page.setDefaultTimeout(15000);page.on('pageerror',error=>pageErrors.push(error.message));}
 await login(pa,a);await login(pb,b);await login(pc,c);
 const casePath=site+'/winwin/core/cases/'+caseId;
 for(const page of [pa,pb,pc])await page.goto(casePath);
 await pressButton(pb,'更多');assert.equal(await pb.getByRole('button',{name:'更多',exact:true}).getAttribute('aria-expanded'),'true');
 await tabTo(pb,pb.getByRole('link',{name:'時間軸',exact:true}),'協作者更多選單時間軸');await pb.keyboard.press('Enter');
 await pb.waitForFunction(()=>location.hash==='#core-timeline'&&document.querySelector('#core-more-links')?.hidden===true);
 assert(await pb.locator('#core-timeline').evaluate(element=>{const r=element.getBoundingClientRect();return r.top>=-1&&r.top<innerHeight;}),'Selected section scrolls into view after 更多 closes');
 await pressButton(pb,'接受工作');await pb.getByText('承接者：B｜虛構驗收 · 已接受',{exact:true}).waitFor();await savedFocus(pb,'B 接受');
 await pressButton(pb,'開始工作');await pb.getByText('承接者：B｜虛構驗收 · 處理中',{exact:true}).waitFor();await savedFocus(pb,'B 開始');
 const before=findAction(await details(a));assert.equal(before.state,'IN_PROGRESS');assert.equal(before.history.length,1);
 await reflow(pb,'mobile-original-in-progress');
 // Open the B invitation disclosure using keyboard and revoke through the real UI.
 const invite=pa.locator('#core-members article').filter({hasText:'B｜虛構驗收'});
 await tabTo(pa,invite.locator('summary'),'B 變更存取權限');await pa.keyboard.press('Enter');
 await pressButton(pa,'確認撤銷協作權限');await pa.getByText('B｜虛構驗收 · 已撤銷',{exact:true}).waitFor();await savedFocus(pa,'A 撤權');
 await pb.getByRole('alert').waitFor({timeout:22000}); // No manual refresh: prove background authority polling.
 assert.equal(await pb.getByRole('button',{name:'接受工作',exact:true}).count(),0);
 assert.equal(await pb.getByText('虛構觀察，需持續確認餐食用品',{exact:true}).count(),0);
 assert((await b.client.rpc('winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:caseId})).error);
 await reflow(pb,'mobile-revoked-original');
 let detail=await details(a),ended=findAction(detail);assert.equal(ended.state,'NEEDS_REASSIGNMENT');
 assert.equal(ended.history.length,1);assert.equal(ended.history[0].end_reason,'ACCESS_REVOKED');assert(ended.history[0].ended_at);
 assert(ended.history[0].accepted_at&&ended.history[0].started_at);assert.equal(findQuestion(detail).state,'OPEN');
 pass('keyboard-only B acceptance/start and A revocation; B UI clears content via background polling and real API denies further access; original responsibility closes with history preserved');
 await pa.setViewportSize({width:390,height:844});await pa.reload();
 const select=pa.getByLabel('新的承接者',{exact:true});await select.waitFor();
 assert.equal(await select.inputValue(),'');assert.equal(await select.getAttribute('required'),'');
 const reassignRequests=[];
 pa.on('request',request=>{if(request.url()===url+'/rest/v1/rpc/winwin_core_command'){
  const body=request.postDataJSON();if(body?.p_operation==='reassign')reassignRequests.push(body);
 }});
 await pressButton(pa,'重新指派工作');
 assert.equal(await select.evaluate(element=>element.validity.valueMissing),true);
 assert.equal(await select.evaluate(element=>element===document.activeElement),true);
 assert.equal(reassignRequests.length,0);assert.equal(findAction(await details(a)).cycle_id,ended.cycle_id);
 const successor=ended.candidates.find(row=>row.identity_id===c.id);assert(successor);
 await choose(pa,select,successor.membership_id,'明選新的承接者 C');
 await reflow(pa,'mobile-keyboard-selected-c');
 let attempts=0;
 await pa.route(url+'/rest/v1/rpc/winwin_core_command',async route=>{
  if(route.request().postDataJSON().p_operation==='reassign'&&attempts++===0){
   const response=await route.fetch();assert(response.ok());await route.abort('failed');
  }else await route.continue();
 });
 await pressButton(pa,'重新指派工作');await pa.getByRole('button',{name:'重試剛才操作',exact:true}).waitFor();
 await pressButton(pa,'重試剛才操作');await pa.getByText(`承接者：${c.name} · 已指派，等待接受`,{exact:true}).waitFor();
 await pa.unroute(url+'/rest/v1/rpc/winwin_core_command');
 assert.equal(reassignRequests.length,2);assert.deepEqual(reassignRequests[1],reassignRequests[0]);
 assert.equal(reassignRequests[0].p_payload.assignee_identity_id,c.id);
 assert.equal(reassignRequests[0].p_payload.assignee_membership_id,successor.membership_id);
 detail=await details(a);let current=findAction(detail);assert.equal(current.state,'ASSIGNED');assert.notEqual(current.cycle_id,ended.cycle_id);
 assert.equal(current.history.length,2);assertOriginalHistory(current,ended);
 assert.equal(current.row_version,1);
 const fresh=current.history.find(row=>row.cycle_id===current.cycle_id);
 assert.equal(fresh.accepted_at,null);assert.equal(fresh.started_at,null);assert.equal(fresh.completed_at,null);
 assert.equal(findQuestion(detail).state,'OPEN');assert.equal(findQuestion(detail).followups.length,0);
 await pa.reload();await pa.getByText(`承接者：${c.name} · 已指派，等待接受`,{exact:true}).waitFor();
 await reflow(pa,'mobile-reassigned-waiting-acceptance');
 pass('mobile keyboard-only explicit C selection; blank submit sends zero commands; lost successful response retry uses identical operation/payload and creates exactly one new cycle; question remains OPEN');
 await pressButton(pc,'更新資料');
 assert.equal(await pc.locator('#core-care-facts,#core-members').count(),0);
 assert.equal(await pc.getByRole('button',{name:'重新指派工作',exact:true}).count(),0);
 assert.equal(await pc.getByLabel('確認結果',{exact:true}).count(),0);
 await pressButton(pc,'接受工作');await pc.getByText(`承接者：${c.name} · 已接受`,{exact:true}).waitFor();await savedFocus(pc,'C 接受');
 detail=await details(a);current=findAction(detail);assert.equal(current.state,'ACCEPTED');assert.equal(current.history.length,2);
 assert(current.history.find(row=>row.cycle_id===current.cycle_id).accepted_at);assert.equal(findQuestion(detail).state,'OPEN');
 await reflow(pc,'mobile-successor-accepted');
 await pressButton(pc,'開始工作');await pc.getByText(`承接者：${c.name} · 處理中`,{exact:true}).waitFor();
 await tabTo(pc,pc.getByLabel('處理結果',{exact:true}),'C 處理結果');await pc.keyboard.insertText('虛構用品已確認，問題仍待 A 獨立確認');
 await pressButton(pc,'完成工作');await pc.getByText(`承接者：${c.name} · 工作已完成`,{exact:true}).waitFor();await savedFocus(pc,'C 完成');
 detail=await details(a);current=findAction(detail);assert.equal(current.state,'COMPLETED');assert.equal(current.history.length,2);
 assert.equal(findQuestion(detail).followups.length,0);
 assertOriginalHistory(current,ended);assert.equal(findQuestion(detail).state,'OPEN');
 await pc.reload();await pc.getByText(`承接者：${c.name} · 工作已完成`,{exact:true}).waitFor();
 await pressButton(pa,'更新資料');await pa.getByText(`承接者：${c.name} · 工作已完成`,{exact:true}).waitFor();
 await pa.waitForFunction(()=>document.activeElement?.tagName==='H2');
 focusAfterSave.push({label:'A 明確重新讀取後',tag:'H2',role:null,text:await pa.getByRole('heading',{level:2}).innerText()});
 assert.equal(await pa.getByLabel('確認結果',{exact:true}).inputValue(),'OPEN');
 pass('C keyboard acceptance/start/completion persists after reload; B closed history retained; completion does not resolve the original question');
 for(const width of [320,390]){
  await pc.setViewportSize({width,height:844});await reflow(pc,'touch-successor-'+width);
  assert(await pc.evaluate(()=>navigator.maxTouchPoints>0));
  const update=pc.getByRole('button',{name:'更新資料',exact:true});await update.scrollIntoViewIfNeeded();
  const box=await update.boundingBox();assert(box&&box.height>=44);
  assert(await pc.getByRole('button').evaluateAll(rows=>rows.filter(row=>row.getClientRects().length).every(row=>row.getBoundingClientRect().height>=44)));
  await pc.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  await pc.getByText(`承接者：${c.name} · 工作已完成`,{exact:true}).waitFor();
 }
 for(const width of [320,390,768,1365]){
  await pa.setViewportSize({width,height:900});await reflow(pa,'owner-reflow-'+width);
 }
 await pa.setViewportSize({width:390,height:844});
 const coreFontSize=()=>pa.locator('.winwin-core').evaluate(element=>parseFloat(getComputedStyle(element).fontSize));
 const normalFontSize=await coreFontSize();
 await pa.addStyleTag({content:'html { font-size:200% !important; }'});
 assert.equal(await coreFontSize(),normalFontSize*2,'200% text must really double the Core text size');
 await reflow(pa,'mobile-owner-text-200-percent');
 await tabTo(pa,pa.getByRole('button',{name:'更新資料',exact:true}),'200% 文字更新資料');
 assert.equal(pageErrors.length,0,'Unexpected page errors');
 pass('320/390/768/1365 viewport reflow, 200% text, visible focus and viewport-contained keyboard controls; browser simulation only, no physical phone claim');
 writeFileSync(join(evidence,'state-summary.json'),JSON.stringify({caseIsSynthetic:true,finalState:current.state,questionState:findQuestion(detail).state,
  responsibilityCycles:current.history.length,originalClosed:true,reassignRequests:reassignRequests.length,sameIdempotencyAndPayload:true},null,2));
}catch(error){
 const message=String(error?.message??error).replaceAll(password,'[REDACTED]').replace(/(token_hash|access_token|refresh_token|code)=[^&\s"'>]+/g,'$1=[REDACTED]');
 checks.push({check:'real UI reassignment acceptance',result:'FAIL',error:message});console.error(message);process.exitCode=1;
 if(browser)for(const [index,context] of browser.contexts().entries())for(const page of context.pages()){
  // Never persist password entry pages or credential-bearing URLs.
  if(await page.locator('input[type=password]').count()===0){await page.screenshot({path:join(evidence,`failure-${index}.png`),fullPage:true});writeFileSync(join(evidence,`failure-${index}.txt`),await page.locator('body').innerText());}
 }
}finally{
 if(browser)await browser.close();if(server)server.kill();
 writeFileSync(join(evidence,'results.json'),JSON.stringify({at:new Date().toISOString(),checks,keyboardSteps,focusAfterSave,
  scope:'Real isolated local backend; desktop Chrome with mobile viewports; no physical device or assistive-technology claim',exitCode:process.exitCode??0},null,2));
}
