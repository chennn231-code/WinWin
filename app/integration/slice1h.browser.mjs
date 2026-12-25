import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
const { chromium }=await import(pathToFileURL(process.env.SLICE1B_PLAYWRIGHT_MODULE).href);
const base='http://127.0.0.1:5200';
const backend=process.env.SLICE1B_SUPABASE_URL;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5200','--strictPort'],{
  env:{...process.env,VITE_ENABLE_WINWIN_SLICE_1B:'true',VITE_ENABLE_WINWIN_SLICE_1C:'true',VITE_ENABLE_WINWIN_SLICE_1D:'true',VITE_ENABLE_WINWIN_SLICE_1E:'true',VITE_ENABLE_WINWIN_SLICE_1F:'true',VITE_ENABLE_WINWIN_SLICE_1H:'false',
    VITE_SUPABASE_URL:backend,VITE_SUPABASE_PUBLISHABLE_KEY:process.env.SLICE1B_ANON_KEY},stdio:'ignore'});
let browser;
try {
  let ready=false;
  for(let i=0;i<100;i++) {
    if(server.exitCode!==null) throw new Error('Reassignment verification server exited');
    try { if((await fetch(base)).ok) {ready=true;break;} } catch {}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert(ready);
  browser=await chromium.launch({headless:true,executablePath:process.env.SLICE1B_BROWSER_EXECUTABLE||undefined});
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const visible=locator=>locator.waitFor({state:'visible',timeout:20_000});
  const item=stage=>page.locator('li').filter({has:page.getByRole('heading',{name:`Revocation stage ${stage}`,exact:true})});
  async function login(label) {
    await page.getByLabel('電子郵件').fill(`slice1b-${label}@example.invalid`); await page.getByLabel('密碼',{exact:true}).fill(process.env.SLICE1B_PASSWORD);
    await page.getByRole('button',{name:'登入',exact:true}).click(); await visible(page.getByRole('heading',{name:'處理事項',exact:true}));
  }
  async function logout() {
    await page.getByRole('button',{name:'登出',exact:true}).click(); await visible(page.getByRole('button',{name:'登入',exact:true}));
    assert.equal(await page.getByText('Revocation stage 1',{exact:true}).count(),0);
  }
  await page.goto(`${base}/experimental/care-updates`); await login('a');
  await visible(item(1).getByRole('button',{name:'接受指派',exact:true}));
  await visible(item(1).getByText('已指派，待接受 · Slice 1B a',{exact:true}));
  assert.equal(await item(1).getByText('接受者：',{exact:false}).count(),0);
  assert.equal(await page.getByRole('button',{name:/重新指派/}).count(),0);
  await item(1).getByRole('button',{name:'接受指派',exact:true}).click();
  await visible(item(1).getByRole('button',{name:'開始處理',exact:true}));
  await item(1).getByRole('button',{name:'開始處理',exact:true}).click();
  await visible(item(1).getByRole('button',{name:'完成處理',exact:true}));
  await item(1).getByRole('button',{name:'完成處理',exact:true}).click();
  await visible(item(1).getByText('完成者：Slice 1B a',{exact:false}));
  await page.reload(); await visible(item(1).getByText('完成者：Slice 1B a',{exact:false}));
  await visible(item(2).getByText('完成者：Slice 1B a',{exact:false}));
  assert.equal(await item(1).getByRole('button').count(),0);
  await item(1).scrollIntoViewIfNeeded(); await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/reassignment-desktop.png`});
  await page.setViewportSize({width:390,height:844}); assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await item(1).scrollIntoViewIfNeeded(); await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/reassignment-mobile.png`});
  await logout(); await login('b'); await visible(item(1).getByText('完成者：Slice 1B a',{exact:false}));
  assert.equal(await page.getByRole('button',{name:'接受指派',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'完成處理',exact:true}).count(),0);
  await logout(); await login('c'); await visible(page.getByText('目前沒有可顯示的處理事項。',{exact:true}));
  assert.equal(await page.getByText('Revocation stage 1',{exact:true}).count(),0);
  await logout(); await login('a');
  await visible(item(1));
  await page.route(`${backend}/rest/v1/rpc/winwin_list_actions`,route=>route.abort('failed'));
  await page.getByRole('button',{name:'更新處理事項',exact:true}).click();
  await visible(page.getByRole('alert')); assert.equal(await page.getByText('Revocation stage 1',{exact:true}).count(),0);
  await page.unroute(`${backend}/rest/v1/rpc/winwin_list_actions`); await page.reload(); await visible(item(1));
  assert.equal(errors.length,0);
  console.log(`PASS: fresh successor requires accept/start/complete by A; B reads but cannot act; C isolated; reload, account cleanup, offline fail closed; no reassignment UI; desktop/mobile Chrome ${browser.version()}`);
} finally {
  await browser?.close(); if(server.exitCode===null) {server.kill('SIGTERM');await once(server,'exit');}
}
