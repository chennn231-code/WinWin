import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(pathToFileURL(process.env.SLICE1B_PLAYWRIGHT_MODULE).href);
const backend = process.env.SLICE1B_SUPABASE_URL;
const base = 'http://127.0.0.1:5193';
const title = 'Browser assigned follow-up';
const retryTitle = 'Browser uncertain Action retry';
const target = 'b2000000-0000-4000-8000-000000000002|b6000000-0000-4000-8000-000000000002';
const retryKey = 'winwin.slice1c.pending-action';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5193', '--strictPort'], {
  env: { ...process.env, VITE_ENABLE_WINWIN_SLICE_1B: 'true', VITE_ENABLE_WINWIN_SLICE_1C: 'true', VITE_ENABLE_WINWIN_SLICE_1D: 'false',
    VITE_SUPABASE_URL: backend, VITE_SUPABASE_PUBLISHABLE_KEY: process.env.SLICE1B_ANON_KEY }, stdio: 'ignore'
});
let browser;
let page;
async function visible(locator) { await locator.waitFor({ state: 'visible', timeout: 20_000 }); }
async function login(label) {
  await page.getByLabel('電子郵件').fill(`slice1b-${label}@example.invalid`);
  await page.getByLabel('密碼', { exact: true }).fill(process.env.SLICE1B_PASSWORD);
  await page.getByRole('button', { name: '登入', exact: true }).click();
  await visible(page.getByRole('heading', { name: '處理事項', exact: true }));
}
async function logout() {
  await page.getByRole('button', { name: '登出', exact: true }).click();
  await visible(page.getByRole('button', { name: '登入', exact: true }));
  assert.equal(await page.getByRole('heading', { name: title, exact: true }).count(), 0);
  assert.equal(await page.locator('#action-title').count(), 0);
  assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), retryKey), null);
}
async function fillAction(actionTitle, source) {
  await page.locator('#action-source').selectOption(source);
  await visible(page.locator('#action-title'));
  await page.locator('#action-title').fill(actionTitle);
  await page.locator('#action-reason').fill('Synthetic browser Action verification');
  await page.locator('#action-assignee').selectOption(target);
}
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error('Action verification server exited');
    try { if ((await fetch(base)).ok) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, executablePath: process.env.SLICE1B_BROWSER_EXECUTABLE || undefined });
  page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  const diagnostics = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => { if (message.text().includes('WinWin experimental')) diagnostics.push(message.text()); });
  await page.goto(`${base}/experimental/care-updates`);
  await login('a');
  const source = await page.locator('#action-source option').nth(1).getAttribute('value');
  await fillAction(title, source);
  assert.deepEqual(await page.locator('#action-assignee option').allTextContents(), ['請選擇', 'Slice 1B b · 家庭協作者']);
  const routeUrl = `${backend}/rest/v1/rpc/winwin_create_assigned_action`;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(routeUrl, async (route) => { await held; await route.continue(); });
  await page.getByRole('button', { name: '建立並指派', exact: true }).click();
  await visible(page.getByRole('button', { name: '指派中…', exact: true }));
  assert(await page.getByRole('button', { name: '指派中…', exact: true }).isDisabled());
  release();
  await visible(page.getByRole('heading', { name: title, exact: true }));
  await page.unroute(routeUrl);
  await page.reload();
  await visible(page.getByRole('heading', { name: title, exact: true }));
  console.log('PASS: A creates exact B assignment; submit disabled; backend refetch and reload preserve ASSIGNED');

  await fillAction(retryTitle, source);
  const keys = [];
  await page.route(routeUrl, async (route) => {
    keys.push(route.request().postDataJSON().p_idempotency_key);
    if (keys.length === 1) { await route.fetch(); await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('button', { name: '建立並指派', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert.match(await page.getByRole('alert').innerText(), /相同內容重試/);
  const pending = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), retryKey);
  assert.equal(pending.status, 'UNKNOWN');
  assert.deepEqual(Object.keys(pending).sort(), ['accountId', 'idempotencyKey', 'requestDigest', 'status']);
  await page.reload();
  await visible(page.getByRole('heading', { name: retryTitle, exact: true }));
  await fillAction(retryTitle, source);
  await page.getByRole('button', { name: '建立並指派', exact: true }).click();
  await visible(page.getByText('處理事項已指派，待協作者接受。', { exact: true }));
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  await page.unroute(routeUrl);
  assert.equal(await page.getByRole('heading', { name: retryTitle, exact: true }).count(), 1);
  await page.locator('#assigned-actions-heading').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${process.env.SLICE1B_EVIDENCE_ROOT}/action-desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `${process.env.SLICE1B_EVIDENCE_ROOT}/action-mobile.png` });
  await page.locator('#action-title').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${process.env.SLICE1B_EVIDENCE_ROOT}/action-mobile-form.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(routeUrl, (route) => route.abort('failed'));
  await page.locator('#action-title').fill('Uncommitted Action attempt');
  await page.getByRole('button', { name: '建立並指派', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert.equal(await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)).status, retryKey), 'UNKNOWN');
  await logout();
  await page.unroute(routeUrl);
  console.log('PASS: committed response loss retries same key across reload; pending retry clears on sign-out');

  await login('b');
  await visible(page.getByRole('heading', { name: title, exact: true }));
  assert.equal(await page.getByRole('button', { name: '接受指派', exact: true }).count(), 0);
  await page.locator('#action-source').selectOption(source);
  await visible(page.getByText('目前沒有可指派的協作者。', { exact: true }));
  assert.equal(await page.locator('#action-title').count(), 0);
  await logout();
  await login('c');
  await visible(page.getByText('目前沒有可顯示的處理事項。', { exact: true }));
  assert.equal(await page.getByRole('heading', { name: title, exact: true }).count(), 0);
  await logout();
  await login('a');
  await visible(page.getByRole('heading', { name: title, exact: true }));
  await page.route(`${backend}/rest/v1/rpc/winwin_list_actions`, (route) => route.abort('failed'));
  await page.getByRole('button', { name: '更新處理事項', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert.equal(await page.getByRole('heading', { name: title, exact: true }).count(), 0);
  assert.equal(await page.getByRole('alert').innerText(), '目前無法完成操作，請稍後再試。');
  assert.equal(pageErrors.length, 0);
  assert(diagnostics.every((line) => !line.includes(process.env.SLICE1B_PASSWORD) && !line.includes(title) && !/grant_id|membership_id|postgres/i.test(line)));
  console.log(`PASS: B read-only/no candidates; C isolated; offline clears Actions; desktop/mobile/privacy; Chrome ${browser.version()}`);
} catch (error) {
  if (page) console.log('Action browser failure state:', JSON.stringify({ url: page.url(),
    headings: await page.locator('h1,h2,h3').allTextContents(), alerts: await page.getByRole('alert').allTextContents() }));
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) { server.kill('SIGTERM'); await once(server, 'exit'); }
}
