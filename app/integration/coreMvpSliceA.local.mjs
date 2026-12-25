// Creates only unlinked temporary projects; never reads application .env or remote credentials.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const run=mkdtempSync(join(tmpdir(),'winwin-slice-a-'));
const project=`ww-slice-a-${process.pid}-${randomUUID().slice(0,6)}`;
const migrations=readFileSync(join(root,'supabase/tests/migration-manifest.sha256'),'utf8').trim().split('\n').map(line=>line.split(/\s+/)[1]);
assert.equal(migrations.length,25,'Verifier requires frozen 23 + Slice A 2');
const originalManifest=process.env.CORE_A_BASE_MANIFEST ? readFileSync(process.env.CORE_A_BASE_MANIFEST,'utf8')
  : command('git',['show','91d053207215f36ec19873ade3b236384374c7f1:supabase/tests/migration-manifest.sha256'],{cwd:root});
assert.equal(createHash('sha256').update(originalManifest).digest('hex'),'87fcfae068eeecd72878a5cb1b425365b8855ed6cbe72e6425339a9ac9b947d1','Exact frozen baseline manifest');
const protectedFiles=new Map(originalManifest.trim().split('\n').map(line=>{const [hash,name]=line.split(/\s+/);return [name,hash];}));
assert.deepEqual(migrations.slice(0,23),[...protectedFiles.keys()]);
for(const name of migrations.slice(0,23)) assert.equal(createHash('sha256').update(readFileSync(join(root,'supabase/migrations',name))).digest('hex'),protectedFiles.get(name));
const evidence=[]; const cleanup=[]; const sqlEvidence=[]; let exitStatus=0;
const pass=message=>{evidence.push(message); console.log(`PASS: ${message}`);};
const stacks=new Set(); const servers=[]; let browser;
function command(bin,args,options={}) {return execFileSync(bin,args,{encoding:'utf8',maxBuffer:16*1024*1024,...options});}
function setup(label,count) {
  const work=join(run,label); mkdirSync(join(work,'supabase/migrations'),{recursive:true});
  let config=readFileSync(join(root,'supabase/config.toml'),'utf8').replace(/^project_id = .*/m,`project_id = "${project}-${label}"`)
    .replace(/543([0-9]{2})/g,'598$1');
  writeFileSync(join(work,'supabase/config.toml'),config);
  for(const name of migrations.slice(0,count)) copyFileSync(join(root,'supabase/migrations',name),join(work,'supabase/migrations',name));
  return {work,id:`${project}-${label}`,container:`supabase_db_${project}-${label}`};
}
function start(stack) {
  stacks.add(stack);
  try { command('supabase',['--workdir',stack.work,'start','--exclude','realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'],{stdio:['ignore','pipe','pipe'],timeout:240_000}); }
  catch(error) { writeFileSync(join(run,`${stack.id}-startup.log`),error.stderr??''); throw new Error('Disposable Supabase startup failed; no remote fallback.'); }
  const env=command('supabase',['--workdir',stack.work,'status','-o','env'],{stdio:['ignore','pipe','ignore']});
  const get=key=>env.split('\n').find(line=>line.startsWith(`${key}=`))?.slice(key.length+1).replaceAll('"','');
  const url=get('API_URL'),key=get('PUBLISHABLE_KEY')||get('ANON_KEY');
  assert.equal(url,'http://127.0.0.1:59821'); assert(key); return {url,key};
}
function stop(stack) {
  command('supabase',['--workdir',stack.work,'stop','--no-backup'],{stdio:'ignore',timeout:60_000}); stacks.delete(stack);
  assert.equal(command('docker',['ps','-aq','--filter',`label=com.supabase.cli.project=${stack.id}`]).trim(),'','Owned project containers stopped');
  cleanup.push({project:stack.id,stopped:true,remainingContainers:0});
}
function sql(stack,input,args=[]) {
  const output=command('docker',['exec','-i',stack.container,'psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres',...args],{input});
  sqlEvidence.push({project:stack.id,inputSha256:createHash('sha256').update(input).digest('hex'),output}); return output;
}
function snapshot(stack) {return sql(stack,"SELECT format('SELECT %L || md5(coalesce(string_agg(to_jsonb(t)::text, '''' ORDER BY to_jsonb(t)::text), '''')) FROM public.%I t;',tablename,tablename) FROM pg_tables WHERE schemaname='public' ORDER BY tablename;\n\\gexec\n");}
const ident=n=>`a2000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const caseId=n=>`a5000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const password=`SliceA-${randomUUID()}!`;
try {
  command('docker',['info'],{stdio:'ignore'});
  const stack=setup('upgrade',23), {url,key}=start(stack);
  const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const accounts={};
  for(const label of ['a','b','x','y','z','rollback','future','ended','missing']) {
    const c=client(),email=`slice-a-${label}-${project}@example.invalid`;
    const result=await c.auth.signUp({email,password,options:{data:{display_name:`Synthetic ${label}`}}});
    assert.equal(result.error,null,'Synthetic registration'); assert(result.data.user?.id); assert(result.data.session);
    accounts[label]={client:c,subject:result.data.user.id,email};
  }
  pass('real local Auth signup satisfies display_name and Email profile trigger');
  sql(stack,readFileSync(join(root,'supabase/tests/winwin-slice-a/fixture.sql'),'utf8'),['-v',`x_subject=${accounts.x.subject}`,'-v',`y_subject=${accounts.y.subject}`,'-v',`z_subject=${accounts.z.subject}`]);
  const before=snapshot(stack);
  const oldDiscovery=sql(stack,"SELECT md5(pg_get_functiondef('public.winwin_list_authorized_case_contexts()'::regprocedure));");
  const profile=sql(stack,"SELECT winwin_private.basic_collaborator_profile_v1();");
  for(const name of migrations.slice(23)) sql(stack,readFileSync(join(root,'supabase/migrations',name),'utf8'));
  assert.equal(snapshot(stack),before); assert.equal(sql(stack,"SELECT md5(pg_get_functiondef('public.winwin_list_authorized_case_contexts()'::regprocedure));"),oldDiscovery);
  assert.equal(sql(stack,"SELECT winwin_private.basic_collaborator_profile_v1();"),profile);
  pass('23→25 upgrade preserves all existing public data, CASE discovery and BASIC_COLLABORATOR/1');
  sql(stack,"NOTIFY pgrst, 'reload schema';");
  sql(stack,readFileSync(join(root,'supabase/tests/winwin-slice-a/security.sql'),'utf8'));
  pass('RPC ACL, RLS, private helper and direct-table denial');
  // PostgREST schema reload is asynchronous. Only wait for the new read surface.
  for(let i=0;i<40;i++) { const r=await accounts.a.client.rpc('winwin_get_own_identity'); if(!r.error) break; if(i===39) throw new Error('Schema reload unavailable'); await new Promise(r=>setTimeout(r,100)); }
  const rpc=async(c,name,args)=>{const r=await c.rpc(name,args); assert.equal(r.error,null,`${name}: ${r.error?.message}`); return r.data;};
  assert.deepEqual(await rpc(accounts.a.client,'winwin_get_own_identity'),{status:'ENROLLMENT_REQUIRED'});
  const authorityBefore=sql(stack,"SELECT count(*) FROM public.winwin_cases UNION ALL SELECT count(*) FROM public.winwin_case_memberships UNION ALL SELECT count(*) FROM public.winwin_grants;");
  const a=await rpc(accounts.a.client,'winwin_enroll_current_account'); assert.equal(a.status,'READY');
  assert.deepEqual(await rpc(accounts.a.client,'winwin_enroll_current_account'),a);
  assert.equal(sql(stack,"SELECT count(*) FROM public.winwin_cases UNION ALL SELECT count(*) FROM public.winwin_case_memberships UNION ALL SELECT count(*) FROM public.winwin_grants;"),authorityBefore);
  pass('explicit first enrollment and retry reuse exactly one identity and issue no Case/Membership/Grant');
  const bClients=await Promise.all(Array.from({length:8},async()=>{const c=client(); assert.equal((await c.auth.signInWithPassword({email:accounts.b.email,password})).error,null); return c;}));
  const bs=await Promise.all(bClients.map(c=>rpc(c,'winwin_enroll_current_account'))); for(const b of bs) assert.deepEqual(b,bs[0]); assert.notEqual(a.identity_id,bs[0].identity_id);
  assert.equal(sql(stack,`SELECT count(*) FROM public.winwin_account_actor_links WHERE provider_subject_id='${accounts.b.subject}';`).trim(),'1');
  pass('8 real concurrent Auth sessions form one B identity, isolated from A');
  const untouched=snapshot(stack);
  assert.deepEqual(await rpc(accounts.x.client,'winwin_enroll_current_account'),{status:'READY',identity_id:ident(1)}); assert.equal(snapshot(stack),untouched);
  pass('existing unique identity is reused without canonical writes');
  const xEntries=await rpc(accounts.x.client,'winwin_list_workspace_entries',{p_selected_identity_id:ident(1)});
  assert.deepEqual(xEntries.map(e=>e.case_id),[caseId(1)]);
  const yEntries=await rpc(accounts.y.client,'winwin_list_workspace_entries',{p_selected_identity_id:ident(2)});
  assert.deepEqual(yEntries,[{identity_id:ident(2),case_id:caseId(2),can_open_case_context:false,can_read_shared_records:true,can_invite_members:false,can_request_membership_revocation:false}]);
  assert.deepEqual(await rpc(accounts.y.client,'winwin_list_authorized_case_contexts'),[]);
  assert.deepEqual(await rpc(accounts.y.client,'winwin_list_case_care_context',{p_selected_identity_id:ident(2),p_case_id:caseId(2)}),[]);
  assert.deepEqual(await rpc(accounts.z.client,'winwin_list_workspace_entries',{p_selected_identity_id:ident(3)}),[]);
  assert((await accounts.b.client.rpc('winwin_list_workspace_entries',{p_selected_identity_id:ident(1)})).error);
  assert((await client().rpc('winwin_enroll_current_account')).error);
  assert((await accounts.a.client.from('winwin_account_actor_links').select('*')).error);
  pass('RECORD-only discovery, no CASE expansion, unauthorized Case/account isolation, no split-Grant borrowing or expired/accept-only entries');
  sql(stack,`SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM public.winwin_grants WHERE case_id='${caseId(2)}';`);
  assert.deepEqual(await rpc(accounts.y.client,'winwin_list_workspace_entries',{p_selected_identity_id:ident(2)}),[]);
  sql(stack,`SELECT winwin_private.record_membership_lifecycle_event(membership_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM public.winwin_case_memberships WHERE case_id='${caseId(1)}';`);
  assert.deepEqual(await rpc(accounts.x.client,'winwin_list_workspace_entries',{p_selected_identity_id:ident(1)}),[]);
  pass('fresh Grant and Membership revocation remove entries');
  sql(stack,"INSERT INTO public.winwin_identities(identity_id) VALUES('a2000000-0000-4000-8000-000000000099'); INSERT INTO public.winwin_identity_actor_bindings(identity_id,actor_reference_id) VALUES('a2000000-0000-4000-8000-000000000099','a1000000-0000-4000-8000-000000000001');");
  const multi=snapshot(stack); assert.deepEqual(await rpc(accounts.x.client,'winwin_enroll_current_account'),{status:'RECOVERY_REQUIRED'}); assert.equal(snapshot(stack),multi);
  for(const [label,future] of [['future',true],['ended',false]]) {
    sql(stack,`WITH actor AS (INSERT INTO public.winwin_actor_references DEFAULT VALUES RETURNING actor_reference_id) INSERT INTO public.winwin_account_actor_links(provider_key,provider_subject_id,actor_reference_id,effective_at,ended_at,end_reason) SELECT 'SUPABASE','${accounts[label].subject}',actor_reference_id,${future?"'2099-01-01Z',NULL,NULL":"'2000-01-01Z','2001-01-01Z','TEST'"} FROM actor;`);
    assert.deepEqual(await rpc(accounts[label].client,'winwin_enroll_current_account'),{status:'RECOVERY_REQUIRED'});
  }
  sql(stack,`WITH actor AS (INSERT INTO public.winwin_actor_references DEFAULT VALUES RETURNING actor_reference_id) INSERT INTO public.winwin_account_actor_links(provider_key,provider_subject_id,actor_reference_id) SELECT 'SUPABASE','${accounts.missing.subject}',actor_reference_id FROM actor;`);
  assert.deepEqual(await rpc(accounts.missing.client,'winwin_enroll_current_account'),{status:'RECOVERY_REQUIRED'});
  pass('multiple, future, terminated and missing bindings require recovery with no repair');
  const rollback=snapshot(stack);
  sql(stack,"CREATE FUNCTION slice_a_harness.reject_enrollment() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'SYNTHETIC_FAILURE'; END $$; CREATE TRIGGER reject_enrollment BEFORE INSERT ON winwin_private.identity_enrollments FOR EACH ROW EXECUTE FUNCTION slice_a_harness.reject_enrollment();");
  assert((await accounts.rollback.client.rpc('winwin_enroll_current_account')).error); assert.equal(snapshot(stack),rollback);
  sql(stack,'DROP TRIGGER reject_enrollment ON winwin_private.identity_enrollments;');
  assert.equal((await rpc(accounts.rollback.client,'winwin_enroll_current_account')).status,'READY');
  pass('injected final-write failure rolls back Actor/Identity/link/binding and safe retry succeeds');
  sql(stack,`UPDATE auth.users SET email_confirmed_at=NULL WHERE id='${accounts.a.subject}';`);
  assert.equal((await accounts.a.client.rpc('winwin_get_own_identity')).error?.message,'WINWIN_ACCOUNT_NOT_ELIGIBLE');
  sql(stack,`UPDATE auth.users SET email_confirmed_at=clock_timestamp(),banned_until=clock_timestamp()+interval '1 hour' WHERE id='${accounts.a.subject}';`);
  assert.equal((await accounts.a.client.rpc('winwin_enroll_current_account')).error?.message,'WINWIN_ACCOUNT_NOT_ELIGIBLE');
  sql(stack,`UPDATE auth.users SET banned_until=NULL WHERE id='${accounts.a.subject}';`);
  pass('server-owned confirmation and banned-account gates reject stale authenticated clients');
  // Run browser tests against this owned stack before teardown, if requested.
  if(process.env.CORE_A_PLAYWRIGHT_MODULE) {
    const {chromium}=await import(pathToFileURL(process.env.CORE_A_PLAYWRIGHT_MODULE).href);
    const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5188','--strictPort'],{cwd:join(root,'app'),env:{...process.env,VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key},stdio:'ignore'}); servers.push(server);
    for(let i=0;i<80;i++) {try {if((await fetch('http://127.0.0.1:5188')).ok)break;}catch{} await new Promise(r=>setTimeout(r,100));}
    browser=await chromium.launch({headless:true,executablePath:process.env.CORE_A_BROWSER_EXECUTABLE||undefined});
    const page=await browser.newPage(); const errors=[]; page.on('pageerror',error=>errors.push(error.message));
    const login=async(email)=>{await page.getByLabel('電子郵件').fill(email);await page.getByLabel('密碼',{exact:true}).fill(password);await page.getByRole('button',{name:'登入',exact:true}).click();};
    await page.goto('http://127.0.0.1:5188/winwin/core'); await page.getByRole('button',{name:'登入',exact:true}).waitFor();
    await login(accounts.z.email); await page.getByRole('heading',{name:'我的工作區'}).waitFor(); await page.getByText('目前沒有可顯示的協作個案。',{exact:false}).waitFor();
    await page.reload(); await page.getByRole('heading',{name:'我的工作區'}).waitFor();
    sql(stack,"SELECT slice_a_harness.path(6,3,'RECORD');");
    await page.getByRole('button',{name:'重新整理',exact:true}).click();
    await page.getByRole('link',{name:'協作個案入口 1',exact:true}).click();
    await page.getByText('此入口已依目前授權確認。',{exact:true}).waitFor();
    await page.screenshot({path:join(run,'authorized-workspace.png'),fullPage:true});
    let release; const held=new Promise(resolve=>{release=resolve;}); let captured; const capturedResponse=new Promise(resolve=>{captured=resolve;});
    let delivered; const deliveredResponse=new Promise(resolve=>{delivered=resolve;});
    await page.route(`${url}/rest/v1/rpc/winwin_list_workspace_entries`,async route=>{
      if(route.request().postDataJSON().p_selected_identity_id!==ident(3)) return route.continue();
      const response=await route.fetch(); captured(); await held; await route.fulfill({response}); delivered();
    });
    await page.getByRole('button',{name:'重新整理',exact:true}).click(); await capturedResponse;
    // The delayed response has already passed server authorization; revoke and
    // switch accounts before delivery to exercise the browser generation guard.
    sql(stack,`SELECT winwin_private.record_grant_lifecycle_event(grant_id,'REVOKED',gen_random_uuid(),gen_random_uuid()) FROM public.winwin_grants WHERE case_id='${caseId(6)}';`);
    await page.getByRole('button',{name:'登出',exact:true}).click(); await page.getByRole('button',{name:'登入',exact:true}).waitFor();
    await login(accounts.a.email); await page.getByRole('heading',{name:'協作個案入口',exact:true}).waitFor(); release(); await deliveredResponse;
    await page.unroute(`${url}/rest/v1/rpc/winwin_list_workspace_entries`);
    assert.equal(await page.getByText(accounts.z.email,{exact:false}).count(),0);
    assert.equal(await page.getByText('此入口已依目前授權確認。',{exact:true}).count(),0);
    await page.getByRole('link',{name:'返回工作區',exact:true}).click();
    assert.equal(await page.getByRole('link',{name:'協作個案入口 1',exact:true}).count(),0);
    await page.getByRole('button',{name:'登出',exact:true}).click(); await page.getByRole('button',{name:'登入',exact:true}).waitFor();
    await login(accounts.z.email); await page.getByRole('heading',{name:'我的工作區'}).waitFor();
    assert.equal(await page.getByRole('link',{name:'協作個案入口 1',exact:true}).count(),0);
    await page.getByRole('button',{name:'登出',exact:true}).click(); await page.getByRole('button',{name:'登入',exact:true}).waitFor();
    // Hold a real Auth request. Focus/visibility must not admit a second token
    // request, and logout must drain the first mutation before removing Session.
    let authRelease, authCaptured; const authHeld=new Promise(resolve=>{authRelease=resolve;});
    const authSeen=new Promise(resolve=>{authCaptured=resolve;}); let tokenRequests=0;
    await page.route(`${url}/auth/v1/token?grant_type=password`,async route=>{
      tokenRequests++; const response=await route.fetch(); authCaptured(); await authHeld; await route.fulfill({response});
    });
    await login(accounts.a.email); await authSeen;
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
    assert(await page.getByRole('button',{name:'處理中…',exact:true}).isDisabled());
    await page.getByLabel('電子郵件').fill(accounts.b.email); await page.getByLabel('密碼',{exact:true}).fill(password);
    await page.locator('form').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
    assert.equal(tokenRequests,1); authRelease();
    await page.getByRole('heading',{name:'我的工作區'}).waitFor();
    const storedAccount=()=>page.evaluate(()=>{const key=Object.keys(localStorage).find(key=>key.endsWith('-auth-token'));return key?JSON.parse(localStorage.getItem(key)).user.id:null;});
    assert.equal(await storedAccount(),accounts.a.subject); await page.getByText(`目前帳號：${accounts.a.email}`,{exact:true}).waitFor();
    await page.unroute(`${url}/auth/v1/token?grant_type=password`);
    await page.getByRole('button',{name:'登出',exact:true}).click(); await page.getByRole('button',{name:'登入',exact:true}).waitFor(); assert.equal(await storedAccount(),null);
    await login(accounts.b.email); await page.getByRole('heading',{name:'我的工作區'}).waitFor();
    assert.equal(await storedAccount(),accounts.b.subject); await page.getByText(`目前帳號：${accounts.b.email}`,{exact:true}).waitFor();
    await page.getByRole('button',{name:'登出',exact:true}).click(); await page.getByRole('button',{name:'登入',exact:true}).waitFor();
    await login(accounts.a.email); await page.getByRole('heading',{name:'我的工作區'}).waitFor();
    assert.equal(await storedAccount(),accounts.a.subject); await page.getByText(`目前帳號：${accounts.a.email}`,{exact:true}).waitFor();
    await page.getByRole('button',{name:'登出',exact:true}).click(); await page.getByRole('button',{name:'登入',exact:true}).waitFor();
    pass('browser P1: focus/visibility preserve mutation lock, no overlapping B token request, actual SDK storage and displayed A→B→A accounts agree');
    // Actual registration UI, then explicit enrollment. Never silently creates an identity.
    await page.getByRole('button',{name:'建立新帳號'}).click(); await page.getByLabel('顯示名稱').fill('Synthetic browser');
    await page.getByLabel('電子郵件').fill(`browser-${project}@example.invalid`); await page.getByLabel('密碼',{exact:true}).fill(password);
    await page.getByRole('button',{name:'註冊',exact:true}).click(); await page.getByRole('button',{name:'確認建立我的 WinWin 身分'}).waitFor();
    await page.getByRole('button',{name:'確認建立我的 WinWin 身分'}).click(); await page.getByRole('heading',{name:'我的工作區'}).waitFor();
    await page.goto('http://127.0.0.1:5188/v2/prototype'); await page.getByRole('heading',{name:'今天想先處理什麼呢？'}).waitFor(); assert.deepEqual(errors,[]);
    pass('real browser signup/login/enrollment, persistent session, RECORD-only entry, delayed Z→A response isolation, revocation and Prototype regression');
    await browser.close(); browser=null;
  }
  stop(stack);
  const fresh=setup('fresh',25); start(fresh); sql(fresh,readFileSync(join(root,'supabase/tests/winwin-slice-a/security.sql'),'utf8')); stop(fresh);
  pass('full 25-migration fresh install and security structure');
} catch(error) { exitStatus=1; throw error; } finally {
  await browser?.close(); for(const server of servers) server.kill('SIGTERM');
  for(const stack of stacks) {try{stop(stack);}catch{cleanup.push({project:stack.id,stopped:false});console.error('Owned disposable stack cleanup failed:',stack.id);process.exitCode=1;exitStatus=1;}}
  const result={passed:evidence,exitStatus,browserRequested:Boolean(process.env.CORE_A_PLAYWRIGHT_MODULE),cleanup,sqlEvidence};
  writeFileSync(join(run,'results.json'),JSON.stringify(result,null,2));
  if(process.env.CORE_A_RESULT_FILE) writeFileSync(process.env.CORE_A_RESULT_FILE,JSON.stringify(result,null,2));
  console.log('Non-secret evidence:',join(run,'results.json'));
}
