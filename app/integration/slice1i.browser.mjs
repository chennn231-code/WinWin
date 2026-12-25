import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
const { chromium }=await import(pathToFileURL(process.env.SLICE1B_PLAYWRIGHT_MODULE).href);
const backend=process.env.SLICE1B_SUPABASE_URL,base='http://127.0.0.1:5201';
function startServer(port,enabled) {return spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{
  env:{...process.env,VITE_ENABLE_WINWIN_SLICE_1B:'true',VITE_ENABLE_WINWIN_SLICE_1C:'true',VITE_ENABLE_WINWIN_SLICE_1D:'true',VITE_ENABLE_WINWIN_SLICE_1E:'true',VITE_ENABLE_WINWIN_SLICE_1F:'true',VITE_ENABLE_WINWIN_SLICE_1H:String(enabled),
    VITE_SUPABASE_URL:backend,VITE_SUPABASE_PUBLISHABLE_KEY:process.env.SLICE1B_ANON_KEY},stdio:'ignore'});}
const servers=[startServer(5201,true),startServer(5202,false)];
let browser; const errors=[];
try {
  for(const [index,server] of servers.entries()) {
    let ready=false; for(let i=0;i<100;i++) {
      if(server.exitCode!==null) throw new Error('Responsibility UI server exited');
      try {if((await fetch(`http://127.0.0.1:${5201+index}`)).ok) {ready=true;break;}} catch {}
      await new Promise(resolve=>setTimeout(resolve,100));
    } assert(ready);
  }
  browser=await chromium.launch({headless:true,executablePath:process.env.SLICE1B_BROWSER_EXECUTABLE||undefined});
  const page=await browser.newPage({viewport:{width:1280,height:800}}),requests=[];
  page.on('pageerror',error=>errors.push(error.message)); page.on('request',request=>requests.push(request.url()));
  const visible=locator=>locator.waitFor({state:'visible',timeout:20_000});
  const item=title=>page.locator('li').filter({has:page.getByRole('heading',{name:title,exact:true})});
  async function login(label) {
    await page.getByLabel('電子郵件').fill(`slice1b-${label}@example.invalid`); await page.getByLabel('密碼',{exact:true}).fill(process.env.SLICE1B_PASSWORD);
    await page.getByRole('button',{name:'登入',exact:true}).click(); await visible(page.getByRole('heading',{name:'處理事項',exact:true}));
  }
  async function logout() {
    await page.getByRole('button',{name:'登出',exact:true}).click(); await visible(page.getByRole('button',{name:'登入',exact:true}));
    assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('winwin.slice1h.reassign:')).length),0);
    assert.equal(await page.locator('.responsibility-history li').count(),0);
  }
  const normalTitle='Unstarted completion denied',retryTitle='In-progress completion revocation target',lateTitle='Issuer revoke completion race';
  await page.goto('http://127.0.0.1:5202/experimental/care-updates'); await login('a'); await visible(item(normalTitle));
  const client=createClient(backend,process.env.SLICE1B_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  assert.equal((await client.auth.signInWithPassword({email:'slice1b-a@example.invalid',password:process.env.SLICE1B_PASSWORD})).error,null);
  const selection={p_selected_identity_id:'b2000000-0000-4000-8000-000000000001',p_case_id:'b5000000-0000-4000-8000-000000000001'};
  const original=(await client.rpc('winwin_list_actions',selection)).data.find(row=>row.title===normalTitle);
  assert.equal((await client.rpc('winwin_list_action_reassignment_candidates',{...selection,p_action_id:original.action_id,p_cycle_id:original.cycle_id})).data.length,1);
  await client.auth.signOut();
  assert.equal(await page.getByText('責任歷史',{exact:true}).count(),0); assert.equal(await page.getByRole('button',{name:'重新指派',exact:true}).count(),0);
  assert(!requests.some(url=>url.includes('ActionResponsibilityPanel')||url.endsWith('/rpc/winwin_list_action_reassignment_candidates')||url.endsWith('/rpc/winwin_list_action_responsibility_history')));
  await logout(); requests.length=0;
  console.log('PASS: disabled flag loads no responsibility UI module/history/candidate RPCs despite real authorized candidate');
  await page.goto(`${base}/experimental/care-updates`); await login('a');
  const normal=item(normalTitle),retry=item(retryTitle),late=item(lateTitle);
  await visible(normal.getByLabel('新協作者')); assert.equal(await normal.getByRole('button',{name:'重新指派',exact:true}).isDisabled(),true);
  assert(!requests.some(url=>url.endsWith('/rpc/winwin_list_action_responsibility_history')));
  await normal.locator('summary').click(); await visible(normal.locator('.responsibility-history h4'));
  assert.match(await normal.locator('.responsibility-history').innerText(),/Slice 1B b · 已結束/);
  assert.match(await normal.locator('.responsibility-history').innerText(),/權限已撤銷/);
  const target=await normal.getByLabel('新協作者').locator('option').nth(1).getAttribute('value');
  assert.equal(target,'b2000000-0000-4000-8000-000000000001|b6000000-0000-4000-8000-000000000001');
  await normal.getByLabel('新協作者').selectOption(target);
  const url=`${backend}/rest/v1/rpc/winwin_reassign_ended_action`;
  let release; const held=new Promise(resolve=>{release=resolve;}); let count=0;
  await page.route(url,async route=>{count++;await held;await route.continue();});
  await normal.getByRole('button',{name:'重新指派',exact:true}).click(); await visible(normal.getByRole('button',{name:'重新指派中…',exact:true}));
  assert(await normal.getByRole('button',{name:'重新指派中…',exact:true}).isDisabled());
  await normal.getByRole('button',{name:'重新指派中…',exact:true}).dispatchEvent('click'); release();
  await visible(normal.getByText('已指派，待接受 · Slice 1B a',{exact:true})); assert.equal(count,1); await page.unroute(url);
  await normal.locator('.responsibility-history li').nth(1).waitFor({state:'visible'});
  assert.equal(await normal.locator('.responsibility-history li').count(),2);
  await page.reload(); await visible(normal.getByText('已指派，待接受 · Slice 1B a',{exact:true}));
  await normal.locator('summary').click(); await visible(normal.locator('.responsibility-history li').nth(1));
  console.log('PASS: explicit exact candidate required; double click sends once; successor/history persist and refresh without optimistic assignment');

  const keys=[];
  await retry.getByLabel('新協作者').selectOption(target);
  await page.route(url,async route=>{keys.push(route.request().postDataJSON().p_idempotency_key);if(keys.length===1){await route.fetch();await route.abort('failed');}else await route.continue();});
  await retry.getByRole('button',{name:'重新指派',exact:true}).click(); await visible(retry.getByRole('alert'));
  const stored=await page.evaluate(()=>Object.entries(sessionStorage).filter(([key])=>key.startsWith('winwin.slice1h.reassign:')).map(([,value])=>JSON.parse(value)));
  assert.equal(stored.length,1); assert.deepEqual(Object.keys(stored[0]).sort(),['assigneeIdentityId','assigneeMembershipId','cycleId','expectedVersion','key']);
  await page.reload(); await visible(retry.getByRole('button',{name:'重試重新指派',exact:true}));
  await visible(retry.getByText('已指派，待接受 · Slice 1B a',{exact:true}));
  await retry.getByRole('button',{name:'重試重新指派',exact:true}).click(); await retry.getByRole('button',{name:'重試重新指派',exact:true}).waitFor({state:'detached'});
  assert.equal(keys.length,2); assert.equal(keys[0],keys[1]); await page.unroute(url);
  await retry.locator('summary').click(); await visible(retry.locator('.responsibility-history li').nth(1));
  assert.equal(await retry.locator('.responsibility-history li').count(),2);
  await retry.locator('.responsibility-history').scrollIntoViewIfNeeded(); await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/responsibility-ui-desktop.png`});
  await page.setViewportSize({width:390,height:844}); assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await retry.locator('.responsibility-history').scrollIntoViewIfNeeded(); await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/responsibility-ui-mobile.png`});
  await page.setViewportSize({width:1280,height:800});
  console.log('PASS: committed response loss retries original predecessor/target/key after reload onto new leaf; two cycles only; desktop/mobile history');

  await late.getByLabel('新協作者').selectOption(target); await page.route(url,route=>route.abort('failed'));
  await late.getByRole('button',{name:'重新指派',exact:true}).click(); await visible(late.getByRole('alert'));
  assert.equal(await late.getByText('已指派，待接受 · Slice 1B a',{exact:true}).count(),0);
  await page.unroute(url);
  await page.route(url,route=>route.continue({postData:JSON.stringify({...route.request().postDataJSON(),p_expected_version:1})}));
  await late.getByRole('button',{name:'重試重新指派',exact:true}).click(); await visible(late.getByRole('alert'));
  assert.match(await late.getByRole('alert').innerText(),/不一致/); await visible(late.getByLabel('新協作者'));
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('winwin.slice1h.reassign:')).length),0);
  await page.unroute(url);
  await late.getByLabel('新協作者').selectOption(target);
  let releaseLate,committed; const hold=new Promise(resolve=>{releaseLate=resolve;}),commit=new Promise(resolve=>{committed=resolve;});
  await page.route(url,async route=>{const response=await route.fetch();committed();await hold;await route.fulfill({response});});
  await late.getByRole('button',{name:'重新指派',exact:true}).click(); await commit;
  await logout(); await login('c');
  const delivered=page.waitForResponse(url);releaseLate();await delivered;await page.unroute(url);
  await visible(page.getByText('目前沒有可顯示的處理事項。',{exact:true}));
  assert.equal(await page.getByText(normalTitle,{exact:true}).count(),0);assert.equal(await page.getByRole('alert').count(),0);
  await logout();await login('b');await visible(normal.locator('summary'));
  assert.equal(await page.getByRole('button',{name:'重新指派',exact:true}).count(),0);
  await normal.locator('summary').click();await visible(normal.locator('.responsibility-history li').nth(1));
  assert.match(await normal.locator('.responsibility-history').innerText(),/Slice 1B a · 已指派/);
  await normal.locator('summary').click();
  const historyUrl=`${backend}/rest/v1/rpc/winwin_list_action_responsibility_history`;
  let releaseHistory,historyFetched;
  const historyHeld=new Promise(resolve=>{releaseHistory=resolve;}),fetched=new Promise(resolve=>{historyFetched=resolve;});
  await page.route(historyUrl,async route=>{const response=await route.fetch();historyFetched();await historyHeld;await route.fulfill({response});});
  await normal.locator('summary').click();await fetched;
  await logout();await login('c');
  const historyDelivered=page.waitForResponse(historyUrl);releaseHistory();await historyDelivered;await page.unroute(historyUrl);
  assert.equal(await page.locator('.responsibility-history li').count(),0);assert.equal(await page.getByRole('alert').count(),0);
  await logout();await login('a'); await visible(normal.locator('summary'));
  await page.route(`${backend}/rest/v1/rpc/winwin_list_action_responsibility_history`,route=>route.abort('failed'));
  await normal.locator('summary').click();await visible(normal.getByRole('alert'));assert.equal(await normal.locator('.responsibility-history li').count(),0);
  await page.unroute(`${backend}/rest/v1/rpc/winwin_list_action_responsibility_history`);
  await normal.getByRole('button',{name:'重試載入歷史',exact:true}).click();await visible(normal.locator('.responsibility-history li').nth(1));
  assert.equal(errors.length,0);
  console.log(`PASS: offline mutation has no optimistic result; stale rejection clears metadata; late mutation/history cannot restore C data; B read-only history; offline history clears and retries; Chrome ${browser.version()}`);
} finally {
  await browser?.close();for(const server of servers)if(server.exitCode===null){server.kill('SIGTERM');await once(server,'exit');}
}
