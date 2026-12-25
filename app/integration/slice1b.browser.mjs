import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(pathToFileURL(process.env.SLICE1B_PLAYWRIGHT_MODULE).href);
const backend = process.env.SLICE1B_SUPABASE_URL;
const content = 'Browser synthetic care update';
const retryContent = 'Browser uncertain response retry';
let browser;
let activePage;
const servers = [];
async function serve(port, enabled) {
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    env: { ...process.env, VITE_ENABLE_WINWIN_SLICE_1B: String(enabled), VITE_ENABLE_WINWIN_SLICE_1C: 'false', VITE_SUPABASE_URL: backend,
      VITE_SUPABASE_PUBLISHABLE_KEY: process.env.SLICE1B_ANON_KEY }, stdio: 'ignore'
  });
  servers.push(child);
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('Verification server exited');
    try { if ((await fetch(`http://127.0.0.1:${port}`)).ok) return `http://127.0.0.1:${port}`; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Verification server unavailable');
}
async function visible(locator) { await locator.waitFor({ state: 'visible', timeout: 20_000 }); }
async function login(page, label) {
  await page.getByLabel('電子郵件').fill(`slice1b-${label}@example.invalid`);
  await page.getByLabel('密碼', { exact: true }).fill(process.env.SLICE1B_PASSWORD);
  await page.getByRole('button', { name: '登入', exact: true }).click();
  await visible(page.getByRole('button', { name: '登出', exact: true }));
}
async function logout(page) {
  await page.getByRole('button', { name: '登出', exact: true }).click();
  await visible(page.getByRole('button', { name: '登入', exact: true }));
  assert.equal(await page.getByText(content, { exact: true }).count(), 0);
  assert.equal(await page.locator('textarea').count(), 0);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('winwin.slice1b.pending-publication')), null);
}
try {
  const enabledUrl = await serve(5191, true);
  const disabledUrl = await serve(5192, false);
  browser = await chromium.launch({ headless: true, executablePath: process.env.SLICE1B_BROWSER_EXECUTABLE || undefined });
  const context = await browser.newContext();
  const page = await context.newPage();
  activePage = page;
  const diagnostics = [];
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.text().includes('WinWin experimental')) diagnostics.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const modules = [];
  page.on('request', (request) => modules.push(request.url()));
  await page.goto(`${disabledUrl}/experimental/care-updates`);
  await visible(page.getByText('此實驗功能未在目前環境啟用。'));
  assert(!modules.some((url) => /slice1b\/|\/lib\/supabase/.test(url)));
  await page.goto(`${disabledUrl}/v2/prototype`);
  await visible(page.locator('h1'));
  assert.equal(await page.getByRole('button', { name: '登入', exact: true }).count(), 0);
  console.log('PASS: disabled route imports no Slice 1B/Supabase module; frozen Prototype opens');
  await page.goto(`${enabledUrl}/experimental/care-updates`);
  await visible(page.getByRole('heading', { name: /Experimental \/ Non-Production/ }));
  await login(page, 'a');
  await visible(page.getByText('每日照顧狀況', { exact: true }).first());
  await page.locator('textarea').fill(content);
  await page.getByLabel('資料來源說明').fill('Synthetic browser verification');
  const publishRoute = `${backend}/rest/v1/rpc/winwin_publish_care_update`;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(publishRoute, async (route) => { await held; await route.continue(); });
  await page.getByRole('button', { name: '發布', exact: true }).click();
  await visible(page.getByRole('button', { name: '發布中…', exact: true }));
  assert(await page.getByRole('button', { name: '發布中…', exact: true }).isDisabled());
  release();
  await visible(page.getByText(content, { exact: true }));
  await page.unroute(publishRoute);
  await page.reload();
  await visible(page.getByText(content, { exact: true }));
  console.log('PASS: A publishes, submission is disabled, backend refetch and browser reload preserve content');
  await page.locator('textarea').fill(retryContent);
  await page.getByLabel('資料來源說明').fill('Synthetic browser verification');
  const keys = [];
  await page.route(publishRoute, async (route) => {
    keys.push(route.request().postDataJSON().p_idempotency_key);
    if (keys.length === 1) { await route.fetch(); await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('button', { name: '發布', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert.match(await page.getByRole('alert').innerText(), /相同內容重試/);
  const pending = await page.evaluate(() => JSON.parse(sessionStorage.getItem('winwin.slice1b.pending-publication')));
  assert.equal(pending.status, 'UNKNOWN');
  assert.deepEqual(Object.keys(pending).sort(), ['accountId', 'idempotencyKey', 'requestDigest', 'status']);
  await page.getByRole('button', { name: '發布', exact: true }).click();
  await visible(page.getByText(retryContent, { exact: true }));
  assert.equal(keys.length, 2);
  assert.equal(typeof keys[0], 'string');
  assert.equal(keys[0], keys[1]);
  await page.unroute(publishRoute);
  await page.screenshot({ path: `${process.env.SLICE1B_EVIDENCE_ROOT}/browser-a.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({ path: `${process.env.SLICE1B_EVIDENCE_ROOT}/browser-a-mobile.png` });
  await page.locator('textarea').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${process.env.SLICE1B_EVIDENCE_ROOT}/browser-a-mobile-form.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route(publishRoute, (route) => route.abort('failed'));
  await page.locator('textarea').fill('Uncommitted synthetic attempt');
  await page.getByRole('button', { name: '發布', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('winwin.slice1b.pending-publication')).status), 'UNKNOWN');
  await logout(page);
  await page.unroute(publishRoute);
  await login(page, 'b');
  await visible(page.getByText(content, { exact: true }));
  await visible(page.getByText(/此照顧情境目前為唯讀/));
  assert.equal(await page.locator('textarea').count(), 0);
  await logout(page);
  await login(page, 'c');
  await visible(page.getByText('目前沒有可顯示的照顧變化。'));
  assert(!(await page.locator('option').allTextContents()).join(' ').includes('b5000000-0000-4000-8000-000000000001'));
  assert.equal(await page.getByText(content, { exact: true }).count(), 0);
  await logout(page);
  console.log('PASS: uncertain committed publication retries with same key; A/B/C account state and retry metadata clear');
  await login(page, 'a');
  await visible(page.getByText(content, { exact: true }));
  await page.route(`${backend}/rest/v1/rpc/**`, (route) => route.abort('failed'));
  await page.getByRole('button', { name: '重新整理', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert.equal(await page.getByRole('alert').innerText(), '目前無法完成操作，請稍後再試。');
  assert.equal(await page.getByText(content, { exact: true }).count(), 0);
  await page.reload();
  await visible(page.getByRole('alert'));
  assert.equal(await page.locator('textarea').count(), 0);
  assert.equal(await page.locator('option').count(), 0);
  assert.equal(pageErrors.length, 0);
  for (const diagnostic of diagnostics) {
    assert(!diagnostic.includes(process.env.SLICE1B_PASSWORD));
    assert(!diagnostic.includes(content));
    assert(!/SQL|postgres|grant_id|membership_id/i.test(diagnostic));
  }
  assert(diagnostics.length > 0);
  assert(!modules.some((url) => /\/slice1c\//.test(url)));
  console.log(`PASS: application diagnostics sanitized; browser ${browser.version()}; desktop and mobile screenshots captured`);
  console.log('PASS: offline read/discovery fail closed with safe error and no demo fallback');
} catch (error) {
  if (activePage) console.log('Browser failure state:', JSON.stringify({
    url: activePage.url(),
    headings: await activePage.locator('h1, h2').allTextContents(),
    alerts: await activePage.getByRole('alert').allTextContents(),
    forms: await activePage.locator('form').count(),
    textareas: await activePage.locator('textarea').count()
  }));
  throw error;
} finally {
  await browser?.close();
  for (const child of servers) {
    if (child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit'); }
  }
}
