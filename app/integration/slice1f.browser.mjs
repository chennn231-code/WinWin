import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.SLICE1B_PLAYWRIGHT_MODULE).href);
const backend=process.env.SLICE1B_SUPABASE_URL;
const base='http://127.0.0.1:5197';
function startServer(port,enabled) { return spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{
  env:{ ...process.env,VITE_ENABLE_WINWIN_SLICE_1B:'true',VITE_ENABLE_WINWIN_SLICE_1C:'true',VITE_ENABLE_WINWIN_SLICE_1D:'true',VITE_ENABLE_WINWIN_SLICE_1E:'true',VITE_ENABLE_WINWIN_SLICE_1F:String(enabled),
    VITE_SUPABASE_URL:backend,VITE_SUPABASE_PUBLISHABLE_KEY:process.env.SLICE1B_ANON_KEY },stdio:'ignore'
}); }
const server=startServer(5197,true);
const disabledServer=startServer(5198,false);
let browser; let page;
const errors=[];
async function visible(locator) { await locator.waitFor({state:'visible',timeout:20_000}); }
async function login(label) {
  await page.getByLabel('電子郵件').fill(`slice1b-${label}@example.invalid`);
  await page.getByLabel('密碼',{exact:true}).fill(process.env.SLICE1B_PASSWORD);
  await page.getByRole('button',{name:'登入',exact:true}).click();
  await visible(page.getByRole('heading',{name:'處理事項',exact:true}));
}
async function logout() {
  await page.getByRole('button',{name:'登出',exact:true}).click();
  await visible(page.getByRole('button',{name:'登入',exact:true}));
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('winwin.slice1f.complete:')).length),0);
  assert.equal(await page.getByText('完成者：',{exact:false}).count(),0);
}
const item=title=>page.locator('li').filter({has:page.getByRole('heading',{name:title,exact:true})});
try {
  for(const [process,url] of [[server,base],[disabledServer,'http://127.0.0.1:5198']]) {
    for(let i=0;i<100;i++) {
      if(process.exitCode!==null) throw new Error('Completion server exited');
      try { if((await fetch(url)).ok) break; } catch {}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
  }
  browser=await chromium.launch({headless:true,executablePath:process.env.SLICE1B_BROWSER_EXECUTABLE||undefined});
  page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:5198/experimental/care-updates');
  const projection=page.waitForResponse(response=>response.url()===`${backend}/rest/v1/rpc/winwin_list_actions`);
  await login('b');
  assert((await (await projection).json()).some(row=>row.can_complete===true));
  assert.equal(await page.getByRole('button',{name:'完成處理',exact:true}).count(),0);
  await logout();
  console.log('PASS: disabled completion flag hides controls despite current backend can_complete proof');
  await page.goto(`${base}/experimental/care-updates`);
  await login('a');
  await visible(item('Browser assigned follow-up'));
  assert.equal(await page.getByRole('button',{name:'完成處理',exact:true}).count(),0);
  await logout();
  await login('b');
  const first=item('Browser assigned follow-up');
  await visible(first.getByRole('button',{name:'完成處理',exact:true}));
  const url=`${backend}/rest/v1/rpc/winwin_complete_action`;
  let release; const held=new Promise(resolve=>{release=resolve;}); let requests=0;
  await page.route(url,async route=>{requests++; await held; await route.continue();});
  await first.getByRole('button',{name:'完成處理',exact:true}).click();
  await visible(first.getByRole('button',{name:'完成中…',exact:true}));
  assert(await first.getByRole('button',{name:'完成中…',exact:true}).isDisabled());
  // Dispatch a second click while the request is held to exercise the synchronous guard.
  await first.getByRole('button',{name:'完成中…',exact:true}).dispatchEvent('click');
  release();
  await visible(first.getByText('完成者：Slice 1B b',{exact:false}));
  assert.equal(requests,1);
  await page.unroute(url);
  await page.reload(); await visible(first.getByText('完成者：Slice 1B b',{exact:false}));
  assert.equal(await first.getByRole('button').count(),0);
  console.log('PASS: exact B completes; double-click sends once; server completion survives reload');

  const retry=item('Browser uncertain Action retry'); const keys=[];
  await page.route(url,async route=>{
    keys.push(route.request().postDataJSON().p_idempotency_key);
    if(keys.length===1) { await route.fetch(); await route.abort('failed'); } else await route.continue();
  });
  await retry.getByRole('button',{name:'完成處理',exact:true}).click();
  await visible(retry.getByRole('alert'));
  const pending=await page.evaluate(()=>Object.entries(sessionStorage).filter(([k])=>k.startsWith('winwin.slice1f.complete:')).map(([,v])=>JSON.parse(v)));
  assert.equal(pending.length,1); assert.deepEqual(Object.keys(pending[0]).sort(),['expectedVersion','key']);
  await page.reload(); await visible(retry.getByRole('button',{name:'重試完成',exact:true}));
  await retry.getByRole('button',{name:'重試完成',exact:true}).click();
  await visible(retry.getByText('完成者：Slice 1B b',{exact:false}));
  await retry.getByRole('button',{name:'重試完成',exact:true}).waitFor({state:'detached'});
  assert.equal(keys.length,2); assert.equal(keys[0],keys[1]); await page.unroute(url);
  await page.locator('#assigned-actions-heading').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/completion-desktop.png`});
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await first.scrollIntoViewIfNeeded();
  await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/completion-mobile.png`});
  await page.setViewportSize({width:1280,height:800});
  await logout(); await login('a');
  await visible(first.getByText('完成者：Slice 1B b',{exact:false}));
  assert.equal(await first.getByRole('button').count(),0);
  await logout(); await login('b');
  const offline=item('Browser offline acceptance'); await visible(offline.getByRole('button',{name:'完成處理',exact:true}));
  await page.route(url,route=>route.abort('failed'));
  await offline.getByRole('button',{name:'完成處理',exact:true}).click(); await visible(offline.getByRole('alert'));
  assert.equal(await offline.getByText('完成者：',{exact:false}).count(),0);
  await visible(offline.getByRole('button',{name:'重試完成',exact:true}));
  await page.unroute(url);
  await page.route(url,route=>route.continue({postData:JSON.stringify({...route.request().postDataJSON(),p_expected_version:1})}));
  await offline.getByRole('button',{name:'重試完成',exact:true}).click();
  await visible(offline.getByRole('alert'));
  assert.match(await offline.getByRole('alert').innerText(),/不一致/);
  await visible(offline.getByRole('button',{name:'完成處理',exact:true}));
  assert.equal(await offline.getByText('完成者：',{exact:false}).count(),0);
  await page.unroute(url);
  let releaseLate; const late=new Promise(resolve=>{releaseLate=resolve;});
  let committed; const committedResponse=new Promise(resolve=>{committed=resolve;});
  await page.route(url,async route=>{const response=await route.fetch(); committed(); await late; await route.fulfill({response});});
  await offline.getByRole('button',{name:'完成處理',exact:true}).click();
  await committedResponse;
  await logout(); await login('c');
  const delivered=page.waitForResponse(url); releaseLate(); await delivered;
  await page.unroute(url);
  await visible(page.getByText('目前沒有可顯示的處理事項。',{exact:true}));
  assert.equal(await page.getByRole('button',{name:'完成處理',exact:true}).count(),0);
  assert.equal(await page.getByText('完成者：',{exact:false}).count(),0);
  assert.equal(await page.getByRole('alert').count(),0);
  assert.equal(errors.length,0);
  console.log(`PASS: response loss reuses key after reload; A sees B completion; offline not optimistic; stale version rejected; late response ignored across account switch; C denied; mobile; Chrome ${browser.version()}`);
} finally {
  await browser?.close();
  for(const process of [server,disabledServer]) if(process.exitCode===null) {process.kill('SIGTERM'); await once(process,'exit');}
}
