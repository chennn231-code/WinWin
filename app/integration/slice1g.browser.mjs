import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
const { chromium }=await import(pathToFileURL(process.env.SLICE1B_PLAYWRIGHT_MODULE).href);
const base='http://127.0.0.1:5199';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5199','--strictPort'],{
  env:{...process.env,VITE_ENABLE_WINWIN_SLICE_1B:'true',VITE_ENABLE_WINWIN_SLICE_1C:'true',VITE_ENABLE_WINWIN_SLICE_1D:'true',VITE_ENABLE_WINWIN_SLICE_1E:'true',VITE_ENABLE_WINWIN_SLICE_1F:'true',
    VITE_SUPABASE_URL:process.env.SLICE1B_SUPABASE_URL,VITE_SUPABASE_PUBLISHABLE_KEY:process.env.SLICE1B_ANON_KEY},stdio:'ignore'});
let browser;
try {
  let ready=false;
  for(let i=0;i<100;i++) {
    if(server.exitCode!==null) throw new Error('Revocation verification server exited');
    try { if((await fetch(base)).ok) {ready=true;break;} } catch {}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert(ready);
  browser=await chromium.launch({headless:true,executablePath:process.env.SLICE1B_BROWSER_EXECUTABLE||undefined});
  const page=await browser.newPage({viewport:{width:1280,height:800}}); const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const visible=locator=>locator.waitFor({state:'visible',timeout:20_000});
  const item=stage=>page.locator('li').filter({has:page.getByRole('heading',{name:`Revocation stage ${stage}`,exact:true})});
  async function login(label) {
    await page.getByLabel('電子郵件').fill(`slice1b-${label}@example.invalid`);
    await page.getByLabel('密碼',{exact:true}).fill(process.env.SLICE1B_PASSWORD);
    await page.getByRole('button',{name:'登入',exact:true}).click();
  }
  await page.goto(`${base}/experimental/care-updates`); await login('a');
  for(let stage=0;stage<3;stage++) {
    await visible(item(stage).getByText('待重新指派 · 原指派',{exact:false}));
    assert.equal(await item(stage).getByRole('button').count(),0);
  }
  await visible(item(3).getByText('完成者：',{exact:false}));
  await page.reload(); await visible(item(2).getByText('待重新指派 · 原指派',{exact:false}));
  await visible(item(2).getByText('接受者：',{exact:false})); await visible(item(2).getByText('開始者：',{exact:false}));
  assert.equal(await page.getByRole('button',{name:/撤銷/}).count(),0);
  await item(2).scrollIntoViewIfNeeded(); await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/revocation-desktop.png`});
  await page.setViewportSize({width:390,height:844}); assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await item(2).scrollIntoViewIfNeeded(); await page.screenshot({path:`${process.env.SLICE1B_EVIDENCE_ROOT}/revocation-mobile.png`});
  await page.getByRole('button',{name:'登出',exact:true}).click(); await visible(page.getByRole('button',{name:'登入',exact:true}));
  assert.equal(await page.getByText('Revocation stage 2',{exact:true}).count(),0);
  await login('b'); await visible(page.getByText('目前沒有可存取的照顧情境。',{exact:true}));
  assert.equal(await page.getByText('Revocation stage 2',{exact:true}).count(),0);
  assert.equal(errors.length,0);
  console.log(`PASS: issuer refresh sees durable gaps, original participant and historical times; completed history preserved; no revoke UI; logout clears data; revoked B cannot select Case; desktop/mobile Chrome ${browser.version()}`);
} finally {
  await browser?.close();
  if(server.exitCode===null) {server.kill('SIGTERM');await once(server,'exit');}
}
