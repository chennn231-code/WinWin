// Disposable local-only 25->26 upgrade and all-26 fresh installation verifier.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,readdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const run=mkdtempSync('/private/tmp/winwin-core-migrations-');const evidence=process.env.WINWIN_EVIDENCE_ROOT||join(run,'evidence');mkdirSync(evidence,{recursive:true});
const results=[];const stacks=[];const migration='20261208090000_winwin_core_collaboration.sql';
const names=readdirSync(join(root,'supabase/migrations')).filter(n=>n.endsWith('.sql')).sort();assert.equal(names.length,26);
const hash=s=>createHash('sha256').update(s).digest('hex');
const cmd=(bin,args,options={})=>execFileSync(bin,args,{encoding:'utf8',maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe'],...options});
const pass=check=>{results.push({check,result:'PASS'});console.log('PASS: '+check);};
function setup(label,count){const id=`ww-core-${process.pid}-${label}`;const work=join(run,label);mkdirSync(join(work,'supabase/migrations'),{recursive:true});const config=readFileSync(join(root,'supabase/config.toml'),'utf8').replace(/^project_id = .*/m,`project_id = "${id}"`).replace(/543([0-9]{2})/g,'597$1');writeFileSync(join(work,'supabase/config.toml'),config);for(const n of names.slice(0,count))copyFileSync(join(root,'supabase/migrations',n),join(work,'supabase/migrations',n));return{work,id,container:'supabase_db_'+id};}
function start(s){stacks.push(s);try{cmd('supabase',['--workdir',s.work,'start','--exclude','realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'],{timeout:240000});}catch{throw new Error('Isolated migration environment failed to start (startup credentials suppressed)');}}
function stop(s){cmd('supabase',['--workdir',s.work,'stop','--no-backup'],{timeout:60000});stacks.splice(stacks.indexOf(s),1);}
const sql=(s,input)=>cmd('docker',['exec','-i',s.container,'psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input});
function snapshot(s,tables){return sql(s,tables.map(n=>`SELECT '${n}:'||md5(coalesce(string_agg(to_jsonb(t)::text,'' ORDER BY to_jsonb(t)::text),'')) FROM public."${n}" t;`).join('\n'));}
const definitions=s=>sql(s,"SELECT p.oid::regprocedure::TEXT||':'||pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE (n.nspname='public' AND p.proname LIKE 'winwin_%') OR n.nspname='winwin_private' ORDER BY p.oid::regprocedure::TEXT;");
async function smoke(s){const output=cmd('supabase',['--workdir',s.work,'status','-o','env']);const get=k=>output.split('\n').find(l=>l.startsWith(k+'='))?.slice(k.length+1).replaceAll('"','');assert.equal(get('API_URL'),'http://127.0.0.1:59721');const c=createClient(get('API_URL'),get('PUBLISHABLE_KEY')||get('ANON_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});const password='Migration-'+randomUUID()+'!';const r=await c.auth.signUp({email:`migration-${randomUUID()}@example.test`,password,options:{data:{display_name:'虛構 migration 驗證'}}});assert.equal(r.error,null);const call=async(n,args)=>{const r=await c.rpc(n,args);assert.equal(r.error,null,r.error?.message);return r.data;};const own=await call('winwin_enroll_current_account');const command=async(op,payload)=>call('winwin_core_command',{p_selected_identity_id:own.identity_id,p_operation:op,p_payload:payload,p_idempotency_key:randomUUID()});const created=await command('create_case',{label:'全新建立虛構個案'});await command('publish',{case_id:created.case_id,content:'全新 migration 寫入驗證',source:'虛構觀察',occurred_at:null});assert.equal((await call('winwin_core_case',{p_selected_identity_id:own.identity_id,p_case_id:created.case_id})).updates.length,1);await c.auth.signOut();}
try {
 const upgrade=setup('upgrade',25);start(upgrade);
 sql(upgrade,"INSERT INTO public.winwin_identities(identity_id) VALUES ('d1000000-0000-4000-8000-000000000001'); INSERT INTO public.winwin_cases(case_id,created_by_identity_id) VALUES ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001'); INSERT INTO public.winwin_care_needs(case_id,label) VALUES ('d2000000-0000-4000-8000-000000000001','升級前虛構照顧需求');");
 const tables=sql(upgrade,"SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename;").trim().split('\n');const before=snapshot(upgrade,tables);const defsBefore=definitions(upgrade);
 sql(upgrade,readFileSync(join(root,'supabase/migrations',migration),'utf8'));assert.equal(snapshot(upgrade,tables),before);
 // Every original canonical function remains byte-identical after the additive migration.
 const newNames=['winwin_core_workspace','winwin_core_case','winwin_core_command','core_require','guard_withdrawn_invitation'];
 const oldDefSql="SELECT p.oid::regprocedure::TEXT||':'||pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE ((n.nspname='public' AND p.proname LIKE 'winwin_%') OR n.nspname='winwin_private') AND p.proname NOT IN ("+newNames.map(n=>"'"+n+"'").join(',')+") ORDER BY p.oid::regprocedure::TEXT;";
 assert.equal(sql(upgrade,oldDefSql),defsBefore);await smoke(upgrade);const upgradedDefs=definitions(upgrade);stop(upgrade);
 results.push({check:'upgrade row preservation evidence',tables:tables.length,beforeSha256:hash(before),afterSha256:hash(before),canonicalFunctionsSha256:hash(defsBefore),result:'PASS'});pass('25→26 additive upgrade preserves all pre-existing public rows and original canonical functions; real Auth/API writes work');
 const fresh=setup('fresh',26);start(fresh);assert.equal(sql(fresh,'SELECT count(*) FROM supabase_migrations.schema_migrations;').trim(),'26');assert.equal(definitions(fresh),upgradedDefs);await smoke(fresh);stop(fresh);
 pass('all 26 migrations create from zero; fresh/upgrade functions identical; real signup/enrollment/case/publish/read succeeds');
} catch(e){results.push({check:'migration acceptance',result:'FAIL',error:e.message});console.error(e.message);process.exitCode=1;}
finally{for(const s of [...stacks]){try{stop(s);}catch{results.push({check:'owned stack cleanup',project:s.id,result:'FAIL'});}}writeFileSync(join(evidence,'migrations.json'),JSON.stringify({at:new Date().toISOString(),migrationSha256:hash(readFileSync(join(root,'supabase/migrations',migration))),results},null,2));}
