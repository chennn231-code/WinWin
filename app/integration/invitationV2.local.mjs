// Isolated local Auth/PostgREST V2 acceptance. Credentials stay in a private tmp file.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {localConnection,sql} from './releaseEnvironment.mjs';

const statePath=process.env.WINWIN_V2_STATE;
assert(statePath?.startsWith('/private/tmp/winwin-v2-'),'Set WINWIN_V2_STATE to a private temporary WinWin V2 state file');
const {url,key,mail}=localConnection();
const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const one=data=>Array.isArray(data)?data[0]:data;
const rpc=async(c,name,args)=>{const r=await c.rpc(name,args);assert.equal(r.error,null,name+': '+r.error?.message);return one(r.data);};
const command=(a,op,payload)=>rpc(a.client,'winwin_core_command',{p_selected_identity_id:a.id,p_operation:op,p_payload:payload,p_idempotency_key:randomUUID()});
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
const jsonSql=query=>JSON.parse(sql(query).trim());
// Hold the canonical Case lock until both real API requests are actually
// waiting. This proves overlap rather than merely using Promise.all.
async function caseRace(caseId,startLeft,startRight){
 const gate=spawn('docker',['exec','-i','supabase_db_winwin-release-final-20261209','psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{stdio:['pipe','pipe','pipe']});
 let output='',error='';gate.stdout.on('data',part=>output+=part);gate.stderr.on('data',part=>error+=part);
 const done=new Promise((resolve,reject)=>{gate.on('error',reject);gate.on('close',code=>code===0?resolve():reject(new Error('Local race gate failed')));});
 gate.stdin.write(`BEGIN; SELECT 1 FROM public.winwin_cases WHERE case_id=${literal(caseId)} FOR UPDATE; SELECT 'V2_GATE_READY';\n`);
 try{
  for(let n=0;n<100&&!output.includes('V2_GATE_READY');n++)await new Promise(resolve=>setTimeout(resolve,25));
  assert(output.includes('V2_GATE_READY'),'Case gate must be acquired');
  const left=startLeft(),right=startRight();
  let waiting=0;
  for(let n=0;n<100;n++){
   waiting=Number(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND backend_type='client backend' AND query LIKE '%winwin_%' AND query NOT LIKE '%pg_stat_activity%';").trim());
   if(waiting>=2)break;
   await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert(waiting>=2,'Both real API requests must wait on the canonical Case gate');
  gate.stdin.end('COMMIT;\n');await done;
  return await Promise.all([left,right]);
 }finally{
  if(!gate.stdin.writableEnded)gate.stdin.end('ROLLBACK;\n');
  await done;
 }
}
const v1Functions=()=>jsonSql(`SELECT jsonb_object_agg(n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',md5(pg_get_functiondef(p.oid))) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname IN ('basic_collaborator_profile_v1','validate_basic_collaborator_terms','request_hash','winwin_propose_invitation','winwin_get_invitation_proposal','winwin_accept_invitation');`);
const v1Profile=()=>jsonSql('SELECT winwin_private.basic_collaborator_profile_v1();');
async function signup(label,password,tag){
 const c=client(),email=`v2-${tag}-${label}@example.test`;
 const signed=await c.auth.signUp({email,password,options:{data:{display_name:'V2 虛構驗收 '+label}}});
 assert.equal(signed.error,null);assert.equal(signed.data.session,null);
 let token;
 for(let n=0;n<100&&!token;n++){
  const listing=await(await fetch(mail+'/api/v1/messages')).json();
  for(const message of listing.messages??[]){
   if(!(message.To??[]).some(to=>to.Address===email))continue;
   const body=await(await fetch(mail+'/api/v1/message/'+message.ID)).json();
   for(const raw of String(body.HTML??body.Text??'').match(/https?:[^\s"<>]+/g)??[]){
    const link=new URL(raw.replaceAll('&amp;','&'));
    if(link.origin==='http://127.0.0.1:5192'&&link.pathname==='/winwin/core/callback'&&link.searchParams.get('type')==='signup')token=link.searchParams.get('token_hash');
   }
  }
  if(!token)await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert(token,'Real local email confirmation must arrive');
 assert.equal((await c.auth.verifyOtp({token_hash:token,type:'signup'})).error,null);
 await c.auth.signOut({scope:'local'});
 assert.equal((await c.auth.signInWithPassword({email,password})).error,null);
 const own=await rpc(c,'winwin_enroll_current_account');
 return{client:c,email,id:own.identity_id};
}
async function login(saved,password){
 const c=client();assert.equal((await c.auth.signInWithPassword({email:saved.email,password})).error,null);
 return{...saved,client:c};
}
async function v1Invite(a,b,caseId,purpose='V2 升級驗收'){
 const now=new Date(),end=new Date(now.valueOf()+2*86400000);
 const terms={...v1Profile(),case_id:caseId,recipient_identity_id:b.id,relationship_type:'OTHER',purpose,valid_from:now.toISOString(),valid_until:end.toISOString(),expires_at:end.toISOString()};
 const proposed=await rpc(a.client,'winwin_propose_invitation',{p_selected_identity_id:a.id,p_case_id:caseId,p_recipient_identity_id:b.id,p_terms:terms,p_idempotency_key:randomUUID()});
 return{...proposed,case_id:caseId};
}
const acceptV1=(b,p)=>rpc(b.client,'winwin_accept_invitation',{p_selected_identity_id:b.id,p_case_id:p.case_id,p_invitation_id:p.invitation_id,p_terms_hash:p.terms_hash,p_proposal_hash:p.proposal_hash});
async function caseWithV1(a,b){
 const {case_id}=await command(a,'create_case',{label:'V2 隔離虛構個案'});
 const invitation=await v1Invite(a,b,case_id);const formation=await acceptV1(b,invitation);
 return{caseId:case_id,invitation,formation};
}
const memberSnapshot=f=>jsonSql(`SELECT jsonb_build_object('member',to_jsonb(m),'grant',to_jsonb(g),'relationship',to_jsonb(r),'formation',to_jsonb(f),'capabilities',(SELECT jsonb_agg(capability_key ORDER BY capability_key) FROM public.winwin_grant_capabilities WHERE grant_id=g.grant_id)) FROM public.winwin_invitation_formations f JOIN public.winwin_case_memberships m USING(membership_id) JOIN public.winwin_grants g USING(grant_id) JOIN public.winwin_case_relationships r ON r.relationship_id=f.relationship_id WHERE f.invitation_id=${literal(f.invitation_id)};`);

async function prepare(){
 assert(!existsSync(statePath),'Refuse to overwrite a previous fixture checkpoint');
 const password='V2-local-'+randomUUID()+'!',tag=randomUUID().slice(0,8);
 const a=await signup('a',password,tag),b=await signup('b',password,tag),c=await signup('c',password,tag);
 const bounded=await caseWithV1(a,b);
 const {case_id}=await command(a,'create_case',{label:'V1 待接受相容性虛構個案'});
 const pending=await v1Invite(a,c,case_id,'Migration 前 V1 待接受');
 const pendingRow=jsonSql(`SELECT to_jsonb(p) FROM public.winwin_invitation_proposals p WHERE invitation_id=${literal(pending.invitation_id)};`);
 const profile=v1Profile(),functions=v1Functions();
 const state={password,accounts:[a,b,c].map(({client,...row})=>row),bounded,pending,pendingRow,profile,functions,boundedSnapshot:memberSnapshot(bounded.formation)};
 writeFileSync(statePath,JSON.stringify(state),{mode:0o600});
 await Promise.all([a,b,c].map(x=>x.client.auth.signOut({scope:'local'})));
 console.log('PASS: three confirmed real local accounts; bounded V1 membership and pending V1 invitation checkpointed before V2 migration');
}

async function prepareAction(){
 const state=JSON.parse(readFileSync(statePath,'utf8'));
 assert(!state.originalAction,'Original action baseline already exists');
 const a=await login(state.accounts[0],state.password),b=state.accounts[1],caseId=state.bounded.caseId;
 const update=await command(a,'publish',{case_id:caseId,content:'V2 升級前虛構觀察',source:'隔離驗收',occurred_at:null});
 const question=await command(a,'ask',{case_id:caseId,source_version_id:update.care_update_version_id,title:'V2 升級前待確認問題'});
 state.originalAction=await command(a,'assign',{case_id:caseId,question_id:question.question_id,title:'V2 升級前原始工作',assignee_identity_id:b.id,assignee_membership_id:state.bounded.formation.membership_id});
 state.originalActions=jsonSql(`SELECT jsonb_agg(to_jsonb(a) ORDER BY action_id) FROM public.winwin_actions a WHERE case_id=${literal(caseId)};`);
 writeFileSync(statePath,JSON.stringify(state),{mode:0o600});
 await a.client.auth.signOut({scope:'local'});
 console.log('PASS: V1-assigned work checkpointed before V2 migration');
}

async function verifyV1(acceptPending=true){
 const state=JSON.parse(readFileSync(statePath,'utf8'));
 assert.deepEqual(v1Functions(),state.functions,'V1 function bodies must remain frozen');
 assert.deepEqual(v1Profile(),state.profile,'V1 profile must remain frozen');
 assert.deepEqual(memberSnapshot(state.bounded.formation),state.boundedSnapshot,'Original V1 member, Grant, Relationship and formation must not change');
 const row=jsonSql(`SELECT to_jsonb(p) FROM public.winwin_invitation_proposals p WHERE invitation_id=${literal(state.pending.invitation_id)};`);
 assert.deepEqual(row,state.pendingRow,'Pending V1 proposal must not change');
 const hashes=jsonSql(`WITH p AS (SELECT * FROM public.winwin_invitation_proposals WHERE invitation_id=${literal(state.pending.invitation_id)}), c AS (SELECT p.*,winwin_private.validate_basic_collaborator_terms(case_id,recipient_identity_id,(terms-'terms_hash')||jsonb_build_object('valid_from',to_char(valid_from AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'valid_until',to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'expires_at',to_char(expires_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))) AS canonical FROM p) SELECT jsonb_build_object('terms',terms_hash=canonical->>'terms_hash','request',request_hash=winwin_private.request_hash(jsonb_build_object('proposer_identity_id',proposer_identity_id,'case_id',case_id,'recipient_identity_id',recipient_identity_id,'terms_hash',canonical->>'terms_hash')),'proposal',proposal_hash=winwin_private.request_hash(jsonb_build_object('invitation_id',invitation_id,'terms',canonical,'account_actor_link_id',account_actor_link_id,'proposer_identity_id',proposer_identity_id,'proposer_membership_id',proposer_membership_id,'authority_relationship_id',authority_relationship_id,'authority_grant_id',authority_grant_id,'proposed_at',extract(epoch FROM proposed_at)))) FROM c;`);
 assert.deepEqual(hashes,{terms:true,request:true,proposal:true});
 if(!acceptPending){console.log('PASS: pre-migration V1 profile/function baseline and all three hash formulas verified');return;}
 const c=await login(state.accounts[2],state.password),formed=await acceptV1(c,state.pending);
 const capabilities=jsonSql(`SELECT jsonb_agg(capability_key ORDER BY capability_key) FROM public.winwin_grant_capabilities WHERE grant_id=${literal(formed.grant_id)};`);
 assert.deepEqual(capabilities,['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_START','RECORD_VIEW']);
 if(state.originalActions)assert.deepEqual(jsonSql(`SELECT jsonb_agg(to_jsonb(a) ORDER BY action_id) FROM public.winwin_actions a WHERE case_id=${literal(state.bounded.caseId)};`),state.originalActions);
 await c.client.auth.signOut({scope:'local'});
 if(process.env.WINWIN_V2_EVIDENCE){
  const directory=process.env.WINWIN_V2_EVIDENCE;mkdirSync(directory,{recursive:true});
  assert(!existsSync(join(directory,'v1-results.json')),'Do not overwrite V1 compatibility evidence');
  writeFileSync(join(directory,'v1-results.json'),JSON.stringify({result:'PASS',frozen_function_count:Object.keys(state.functions).length,profile_unchanged:true,bounded_member_and_v1_evidence_unchanged:true,original_work_unchanged:true,pending_pre_migration_v1_acceptance:'PASS',original_four_capabilities:true,hashes},null,2)+'\n');
 }
 console.log('PASS: V1 functions/profile, three hashes, original work and bounded membership unchanged; pending V1 accepted with exactly four capabilities');
}

const previewArgs=(a,b,caseId,source)=>({p_selected_identity_id:a.id,p_case_id:caseId,p_intent:source?'UPGRADE':'NEW_COLLABORATOR',...(source?{p_target_membership_id:source.formation.membership_id,p_source_invitation_id:source.invitation.invitation_id}:{p_recipient_email:b.email})});
const proposeArgs=(a,p,operationKey=randomUUID())=>({p_selected_identity_id:a.id,p_case_id:p.terms.case_id,p_preview_id:p.preview_id,p_terms:p.terms,p_idempotency_key:operationKey});
const acceptArgs=(b,p,x)=>({p_selected_identity_id:b.id,p_case_id:p.terms.case_id,p_invitation_id:x.invitation_id,p_terms_hash:x.terms_hash,p_proposal_hash:x.proposal_hash});
const revokeArgs=(a,caseId,grantId)=>({p_selected_identity_id:a.id,p_case_id:caseId,p_grant_id:grantId,p_idempotency_key:randomUUID()});
const revokeMember=(a,caseId,id)=>a.client.rpc('winwin_revoke_membership',{p_selected_identity_id:a.id,p_case_id:caseId,p_membership_id:id,p_idempotency_key:randomUUID()}).then(r=>r);
const request=(a,name,args)=>a.client.rpc(name,args).then(r=>r);
const expectError=async(promise,message)=>{const r=await promise;assert(r.error,'Request must be denied');if(message)assert.equal(r.error.message,message);return r;};
const declinePathCount=(id,caseId)=>Number(sql(`SELECT count(*) FROM winwin_private.resolve_action_path(${literal(id)},${literal(caseId)},ARRAY['ACTION_DECLINE'],'RECORD',clock_timestamp());`).trim());
const caseCounts=caseId=>jsonSql(`SELECT jsonb_build_object('members',(SELECT count(*) FROM public.winwin_case_memberships WHERE case_id=${literal(caseId)}),'grants',(SELECT count(*) FROM public.winwin_grants WHERE case_id=${literal(caseId)}),'relationships',(SELECT count(*) FROM public.winwin_case_relationships WHERE case_id=${literal(caseId)}),'formations',(SELECT count(*) FROM winwin_private.invitation_v2_formations WHERE case_id=${literal(caseId)}),'outcomes',(SELECT count(*) FROM winwin_private.invitation_v2_outcomes o JOIN winwin_private.invitation_v2_proposals x USING(invitation_id) JOIN winwin_private.invitation_v2_previews p USING(preview_id) WHERE p.case_id=${literal(caseId)}));`);

async function verifyV2(){
 const state=JSON.parse(readFileSync(statePath,'utf8'));
 const [a,b,c]=await Promise.all(state.accounts.map(row=>login(row,state.password)));
 const evidence=process.env.WINWIN_V2_EVIDENCE;assert(evidence,'Set WINWIN_V2_EVIDENCE to a new evidence directory');
 assert(!existsSync(join(evidence,'results.json')),'Do not overwrite an earlier acceptance run');mkdirSync(evidence,{recursive:true});
 const checks=[];const pass=check=>{checks.push({check,result:'PASS'});console.log('PASS: '+check);};
 const preview=(caseId,source,recipient=b)=>rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,recipient,caseId,source));
 const propose=p=>rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,p));
 const accept=(p,x,recipient=b)=>rpc(recipient.client,'winwin_accept_invitation_v2',acceptArgs(recipient,p,x));
 const withdraw=(p,x)=>request(a,'winwin_withdraw_invitation_v2',{p_selected_identity_id:a.id,p_case_id:p.terms.case_id,p_invitation_id:x.invitation_id});
 try{
  const acl=jsonSql(`SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'name',p.proname,'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'service',has_function_privilege('service_role',p.oid,'EXECUTE'),'path',p.proconfig)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE (n.nspname='winwin_private' AND (p.proname LIKE 'invitation_v2_%' OR p.proname IN ('basic_collaborator_profile_v2','validate_basic_collaborator_terms_v2'))) OR (n.nspname='public' AND p.proname LIKE 'winwin_%invitation%_v2');`);
  assert.equal(acl.length,20);for(const f of acl){assert.equal(f.anon,false);assert.equal(f.service,false);assert.equal(f.authenticated,f.schema==='public');assert(f.path.includes('search_path=""'));}
  const tables=jsonSql(`SELECT jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity,'force',c.relforcerowsecurity,'app',has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'),'service',has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE'))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='winwin_private' AND c.relname IN ('invitation_v2_previews','invitation_v2_proposals','invitation_v2_outcomes','invitation_v2_formations');`);
  assert.equal(tables.length,4);for(const t of tables){assert(t.rls&&t.force);assert.equal(t.app,false);assert.equal(t.service,false);}
  await expectError(client().rpc('winwin_list_received_invitations_v2',{p_selected_identity_id:b.id}));
  await expectError(b.client.schema('winwin_private').from('invitation_v2_previews').select('*'));
  pass('20 functions fixed search_path and exact ACL; four forced-RLS private tables; anonymous and direct private reads denied');

  const bounded=await caseWithV1(a,b),caseId=bounded.caseId,original=memberSnapshot(bounded.formation);
  const update=await command(a,'publish',{case_id:caseId,content:'V2 升級前工作觀察',source:'虛構驗收',occurred_at:null});
  const question=await command(a,'ask',{case_id:caseId,source_version_id:update.care_update_version_id,title:'V2 升級前待確認'});
  const oldWork=await command(a,'assign',{case_id:caseId,question_id:question.question_id,title:'V2 升級前已指派工作',assignee_identity_id:b.id,assignee_membership_id:bounded.formation.membership_id});
  const p=await preview(caseId,bounded);
  assert.equal(p.terms.profile_version,2);assert.equal(p.terms.intent,'UPGRADE');assert.equal(p.terms.target_membership_id,bounded.formation.membership_id);
  assert.deepEqual(p.terms.capability_scope_tuples.map(t=>t.capability),['ACTION_ACCEPT','ACTION_COMPLETE','ACTION_DECLINE','ACTION_START','RECORD_VIEW']);
  assert(p.terms.capability_scope_tuples.every(t=>t.scope==='RECORD'));
  assert.equal(Date.parse(p.terms.valid_until),Date.parse(original.member.valid_until));assert.equal(declinePathCount(b.id,caseId),0);
  for(const patch of [{profile_version:3},{expansion_hash:'changed'},{purpose:'changed'},{extra:true},{valid_until:new Date(Date.parse(p.terms.valid_until)+86400000*100).toISOString()},{valid_from:new Date(p.terms.valid_from).toISOString()},{capability_scope_tuples:[...p.terms.capability_scope_tuples,p.terms.capability_scope_tuples[0]]},{capability_scope_tuples:p.terms.capability_scope_tuples.map(t=>({...t,scope:'CASE'}))}]){
   await expectError(request(a,'winwin_propose_invitation_v2',{...proposeArgs(a,p),p_terms:{...p.terms,...patch}}),'WINWIN_INVALID_INVITATION_TERMS');
  }
  await expectError(request(a,'winwin_propose_invitation',{p_selected_identity_id:a.id,p_case_id:caseId,p_recipient_identity_id:b.id,p_terms:p.terms,p_idempotency_key:randomUUID()}),'WINWIN_INVALID_INVITATION_TERMS');
  const args=proposeArgs(a,p),x=await rpc(a.client,'winwin_propose_invitation_v2',args);
  assert.deepEqual(await rpc(a.client,'winwin_propose_invitation_v2',args),x);
  await expectError(request(a,'winwin_propose_invitation_v2',proposeArgs(a,p)),'WINWIN_CONFLICT');
  await expectError(request(a,'winwin_propose_invitation_v2',{...args,p_terms:{...p.terms,purpose:'changed'}}),'WINWIN_CONFLICT');
  assert.equal(declinePathCount(b.id,caseId),0);
  pass('bounded exact five-tuple preview; forged versions/tuples/periods/microseconds rejected; V1 cannot propose V2; proposal replay and consumption are exact; no authority before consent');

  const getArgs={p_selected_identity_id:b.id,p_invitation_id:x.invitation_id};
  const shown=await rpc(b.client,'winwin_get_invitation_v2',getArgs);assert.deepEqual(shown.terms,p.terms);assert.equal(shown.status,'PENDING');
  assert.equal(shown.read_surface_disclosure,'CASE_SHARED');assert.equal(shown.currently_effective,false);
  for(const other of [a,c])await expectError(request(other,'winwin_get_invitation_v2',{...getArgs,p_selected_identity_id:other.id}),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  await expectError(request(c,'winwin_get_invitation_v2',getArgs),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  await expectError(request(b,'winwin_accept_invitation',acceptArgs(b,p,x)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  await expectError(request(b,'winwin_accept_invitation_v2',{...acceptArgs(b,p,x),p_terms_hash:'changed'}),'WINWIN_CONFLICT');
  await expectError(request(c,'winwin_accept_invitation_v2',{...acceptArgs(b,p,x),p_selected_identity_id:c.id}),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  assert(!('authority_grant_id' in shown)&&!('case_label' in shown));
  const inbox=await request(b,'winwin_list_received_invitations_v2',{p_selected_identity_id:b.id});assert.equal(inbox.error,null);assert(inbox.data.some(i=>i.invitation_id===x.invitation_id));
  const formed=await accept(p,x);assert.equal(formed.membership_created,false);assert.equal(formed.membership_id,bounded.formation.membership_id);
  assert.deepEqual(await accept(p,x),formed);assert.deepEqual(memberSnapshot(bounded.formation),original);assert.equal(declinePathCount(b.id,caseId),1);
  const grant=jsonSql(`SELECT jsonb_build_object('end',g.valid_until,'caps',(SELECT jsonb_agg(capability_key ORDER BY capability_key) FROM public.winwin_grant_capabilities WHERE grant_id=g.grant_id)) FROM public.winwin_grants g WHERE g.grant_id=${literal(formed.grant_id)};`);
  assert.equal(Date.parse(grant.end),Date.parse(original.member.valid_until));assert.equal(grant.caps.length,5);
  await expectError(withdraw(p,x),'WINWIN_CONFLICT');await expectError(request(a,'winwin_preview_invitation_v2',previewArgs(a,b,caseId,bounded)),'WINWIN_FORMATION_CONFLICT');
  for(const operation of ['accept','start','complete']){
   const detail=await rpc(b.client,'winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:caseId}),work=detail.actions.find(row=>row.action_id===oldWork.action_id);assert(work);
   await command(b,operation,{case_id:caseId,action_id:work.action_id,cycle_id:work.cycle_id,expected_version:work.row_version,...(operation==='complete'?{result_note:'虛構驗收完成'}:{})});
  }
  const completed=await rpc(b.client,'winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:caseId});
  assert.equal(completed.actions.find(row=>row.action_id===oldWork.action_id).state,'COMPLETED');assert.equal(completed.questions.find(row=>row.question_id===question.question_id).state,'OPEN');
  pass('exact recipient consent, restricted disclosures/inbox, fingerprint binding, V1 acceptance bypass denied; bounded upgrade reuses member and preserves V1 evidence; one active V2');

  assert.equal((await request(a,'winwin_revoke_grant',revokeArgs(a,caseId,formed.grant_id))).error,null);
  assert.equal(declinePathCount(b.id,caseId),0);assert.equal((await rpc(b.client,'winwin_get_invitation_v2',getArgs)).currently_effective,false);
  const renewed=await preview(caseId,bounded),renewedX=await propose(renewed);const renewedF=await accept(renewed,renewedX);
  assert.equal(renewedF.membership_id,formed.membership_id);assert.notEqual(renewedF.grant_id,formed.grant_id);
  assert.deepEqual(memberSnapshot(bounded.formation),original);
  pass('revoked V2 is not current authority; fresh explicit V2 renewal works while original V1 and Membership remain unchanged');

  const withdrawnCase=await caseWithV1(a,b),wp=await preview(withdrawnCase.caseId,withdrawnCase),wx=await propose(wp);
  const wr=await withdraw(wp,wx);assert.equal(wr.error,null);assert.deepEqual((await withdraw(wp,wx)).data,wr.data);
  await expectError(request(b,'winwin_accept_invitation_v2',acceptArgs(b,wp,wx)),'WINWIN_INVITATION_WITHDRAWN');
  assert.equal((await rpc(b.client,'winwin_get_invitation_v2',{p_selected_identity_id:b.id,p_invitation_id:wx.invitation_id})).status,'WITHDRAWN');
  pass('withdrawal is idempotent, visible to recipient and prevents acceptance');

  const newCase=(await command(a,'create_case',{label:'V2 新成員虛構個案'})).case_id;
  const np=await preview(newCase,null,c),np2=await preview(newCase,null,c),nx=await propose(np),nx2=await propose(np2);
  const nf=await accept(np,nx,c);assert.equal(nf.membership_created,true);
  await expectError(request(c,'winwin_accept_invitation_v2',acceptArgs(c,np2,nx2)),'WINWIN_MEMBERSHIP_CONFLICT');
  assert.equal((await revokeMember(a,newCase,nf.membership_id)).error,null);assert.equal(declinePathCount(c.id,newCase),0);
  await expectError(request(c,'winwin_accept_invitation_v2',acceptArgs(c,np2,nx2)),'WINWIN_INVITATION_NOT_ELIGIBLE');
  const np3=await preview(newCase,null,c),nx3=await propose(np3),nf3=await accept(np3,nx3,c);assert.notEqual(nf3.membership_id,nf.membership_id);
  pass('new V2 membership provenance supports existing stop-collaboration; old pending consent cannot resurrect it; fresh V2 reinvitation creates a new generation');

  const stale=await caseWithV1(a,b),sp=await preview(stale.caseId,stale),sx=await propose(sp);
  assert.equal((await revokeMember(a,stale.caseId,stale.formation.membership_id)).error,null);
  const before=caseCounts(stale.caseId);
  await expectError(request(b,'winwin_accept_invitation_v2',acceptArgs(b,sp,sx)),'WINWIN_MEMBERSHIP_CONFLICT');assert.deepEqual(caseCounts(stale.caseId),before);
  pass('UPGRADE after membership revocation fails without creating or rebinding any member or Grant');

  const alternate=await caseWithV1(a,b),ap=await preview(alternate.caseId,alternate),ax=await propose(ap),otherGrant='ffffffff-ffff-4fff-8fff-'+randomUUID().replaceAll('-','').slice(0,12);
  sql(`INSERT INTO public.winwin_grants SELECT (jsonb_populate_record(NULL::public.winwin_grants,to_jsonb(g)||jsonb_build_object('grant_id',${literal(otherGrant)}))).* FROM public.winwin_grants g WHERE g.grant_id=${literal(ap.authority_grant_id)}; INSERT INTO public.winwin_grant_capabilities SELECT ${literal(otherGrant)}::uuid,capability_key FROM public.winwin_grant_capabilities WHERE grant_id=${literal(ap.authority_grant_id)}; INSERT INTO public.winwin_grant_scopes SELECT ${literal(otherGrant)}::uuid,scope_key FROM public.winwin_grant_scopes WHERE grant_id=${literal(ap.authority_grant_id)}; SELECT winwin_private.record_grant_lifecycle_event(${literal(otherGrant)},'ACTIVATED',gen_random_uuid(),gen_random_uuid());`);
  assert.equal((await request(a,'winwin_revoke_grant',revokeArgs(a,alternate.caseId,ap.authority_grant_id))).error,null);
  assert.equal(sql(`SELECT grant_id FROM winwin_private.resolve_action_path(${literal(a.id)},${literal(alternate.caseId)},ARRAY['ACCESS_INVITE'],'CASE',clock_timestamp());`).trim(),otherGrant);
  await expectError(request(b,'winwin_accept_invitation_v2',acceptArgs(b,ap,ax)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  await expectError(request(a,'winwin_propose_invitation_v2',proposeArgs(a,ap)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  pass('preview binds one exact issuer Grant; fresh operations and replay do not fall back to another still-live invite path');

  const expiredBase=await caseWithV1(a,b),ep=await preview(expiredBase.caseId,expiredBase);
  const expiredId=randomUUID();
  // Test-only historical preview fixture: no disabling immutable guards or clocks.
  const expired=jsonSql(`WITH original AS (SELECT * FROM winwin_private.invitation_v2_previews WHERE preview_id=${literal(ep.preview_id)}), shifted AS (SELECT original.*,terms||jsonb_build_object('valid_from',winwin_private.invitation_v2_time(previewed_at-interval '16 minutes')) AS old_terms FROM original), inserted AS (INSERT INTO winwin_private.invitation_v2_previews SELECT (jsonb_populate_record(NULL::winwin_private.invitation_v2_previews,to_jsonb(shifted)-'old_terms'||jsonb_build_object('preview_id',${literal(expiredId)},'previewed_at',previewed_at-interval '16 minutes','preview_expires_at',previewed_at-interval '1 minute','valid_from',previewed_at-interval '16 minutes','terms',old_terms,'terms_hash',winwin_private.validate_basic_collaborator_terms_v2(case_id,recipient_identity_id,old_terms)))).* FROM shifted RETURNING *) SELECT jsonb_build_object('preview_id',preview_id,'terms',terms) FROM inserted;`);
  await expectError(request(a,'winwin_propose_invitation_v2',proposeArgs(a,expired)),'WINWIN_PREVIEW_EXPIRED');
  pass('expired 15-minute preview rejected using a historical fixture without modifying clocks or immutable rows');

  const rollback=await caseWithV1(a,b),rp=await preview(rollback.caseId,rollback),rx=await propose(rp),beforeRollback=caseCounts(rollback.caseId);
  sql(`CREATE FUNCTION winwin_private.test_fail_v2_formation() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN IF NEW.case_id=${literal(rollback.caseId)}::uuid THEN RAISE EXCEPTION 'V2_TEST_AUDIT_FAILURE'; END IF; RETURN NEW; END $$; REVOKE ALL ON FUNCTION winwin_private.test_fail_v2_formation() FROM PUBLIC,anon,authenticated,service_role; CREATE TRIGGER test_v2_atomic_failure BEFORE INSERT ON winwin_private.invitation_v2_formations FOR EACH ROW EXECUTE FUNCTION winwin_private.test_fail_v2_formation();`);
  try{await expectError(request(b,'winwin_accept_invitation_v2',acceptArgs(b,rp,rx)),'V2_TEST_AUDIT_FAILURE');assert.deepEqual(caseCounts(rollback.caseId),beforeRollback);}
  finally{sql('DROP TRIGGER test_v2_atomic_failure ON winwin_private.invitation_v2_formations; DROP FUNCTION winwin_private.test_fail_v2_formation();');}
  await accept(rp,rx);pass('late formation evidence failure rolls back outcome/Grant/Relationship; original request succeeds after removing test-only fault');

  const suspended=await caseWithV1(a,b),suspendedP=await preview(suspended.caseId,suspended),suspendedX=await propose(suspendedP),suspendedF=await accept(suspendedP,suspendedX);
  sql(`SELECT winwin_private.record_grant_lifecycle_event(${literal(suspendedF.grant_id)},'SUSPENDED',gen_random_uuid(),gen_random_uuid());`);
  await expectError(request(a,'winwin_preview_invitation_v2',previewArgs(a,b,suspended.caseId,suspended)),'WINWIN_FORMATION_CONFLICT');
  const suspendedMember=await caseWithV1(a,b);sql(`SELECT winwin_private.record_membership_lifecycle_event(${literal(suspendedMember.formation.membership_id)},'SUSPENDED',gen_random_uuid(),gen_random_uuid());`);
  await expectError(request(a,'winwin_preview_invitation_v2',previewArgs(a,b,suspendedMember.caseId)),'WINWIN_PENDING_MEMBERSHIP_CONFLICT');
  pass('suspended V2 and suspended Membership cannot be bypassed with a fresh invitation');

  for(const kind of ['two-upgrades','accept-withdraw','accept-member-revoke','accept-proposer-revoke','two-proposal-keys']){
   const fixture=await caseWithV1(a,b),lp=await preview(fixture.caseId,fixture),lx=kind==='two-proposal-keys'?null:await propose(lp);
   let outcomes;
   if(kind==='two-upgrades'){
    const rightP=await preview(fixture.caseId,fixture),rightX=await propose(rightP);
    outcomes=await caseRace(fixture.caseId,()=>request(b,'winwin_accept_invitation_v2',acceptArgs(b,lp,lx)),()=>request(b,'winwin_accept_invitation_v2',acceptArgs(b,rightP,rightX)));
    assert.equal(outcomes.filter(r=>!r.error).length,1);assert.equal(outcomes.find(r=>r.error).error.message,'WINWIN_FORMATION_CONFLICT');assert.equal(caseCounts(fixture.caseId).formations,1);
   }else if(kind==='accept-withdraw'){
    outcomes=await caseRace(fixture.caseId,()=>request(b,'winwin_accept_invitation_v2',acceptArgs(b,lp,lx)),()=>withdraw(lp,lx));assert.equal(outcomes.filter(r=>!r.error).length,1);assert.equal(caseCounts(fixture.caseId).outcomes,1);
   }else if(kind==='accept-member-revoke'){
    outcomes=await caseRace(fixture.caseId,()=>request(b,'winwin_accept_invitation_v2',acceptArgs(b,lp,lx)),()=>revokeMember(a,fixture.caseId,fixture.formation.membership_id));
    assert.equal(outcomes[1].error,null);assert.equal(declinePathCount(b.id,fixture.caseId),0);if(outcomes[0].error)assert.equal(caseCounts(fixture.caseId).formations,0);
   }else if(kind==='accept-proposer-revoke'){
    outcomes=await caseRace(fixture.caseId,()=>request(b,'winwin_accept_invitation_v2',acceptArgs(b,lp,lx)),()=>request(a,'winwin_revoke_grant',revokeArgs(a,fixture.caseId,lp.authority_grant_id)));
    assert.equal(outcomes[1].error,null);if(outcomes[0].error){assert.equal(outcomes[0].error.message,'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');assert.equal(caseCounts(fixture.caseId).formations,0);}
    else assert.equal(sql(`SELECT (f.accepted_at<=r.revoked_at)::text FROM winwin_private.invitation_v2_formations f CROSS JOIN public.winwin_grant_revocations r WHERE f.invitation_id=${literal(lx.invitation_id)} AND r.grant_id=${literal(lp.authority_grant_id)};`).trim(),'true');
   }else{
    outcomes=await caseRace(fixture.caseId,()=>request(a,'winwin_propose_invitation_v2',proposeArgs(a,lp)),()=>request(a,'winwin_propose_invitation_v2',proposeArgs(a,lp)));assert.equal(outcomes.filter(r=>!r.error).length,1);assert.equal(outcomes.find(r=>r.error).error.message,'WINWIN_CONFLICT');
   }
   pass('controlled real PostgREST race: '+kind+'; both requests observed waiting on Case lock; consistent terminal facts');
  }
  for(const table of ['previews','proposals','outcomes','formations']){
   const name='invitation_v2_'+table;
   sql(`DO $$ BEGIN BEGIN DELETE FROM winwin_private.${name} WHERE ctid=(SELECT ctid FROM winwin_private.${name} LIMIT 1); RAISE EXCEPTION 'IMMUTABILITY_TEST_UNEXPECTED_SUCCESS'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'WINWIN_IMMUTABLE_ROW' THEN RAISE; END IF; END; END $$;`);
  }
  pass('all four evidence tables reject even owner deletion via immutable guards');
  writeFileSync(join(evidence,'results.json'),JSON.stringify({result:'PASS',checks},null,2)+'\n');
 }catch(error){writeFileSync(join(evidence,'results.json'),JSON.stringify({result:'FAIL',checks,message:String(error.message).replaceAll(state.password,'[REDACTED]')},null,2)+'\n');throw error;}
 finally{await Promise.all([a,b,c].map(row=>row.client.auth.signOut({scope:'local'})));}
}

async function verifyAdditional(){
 const state=JSON.parse(readFileSync(statePath,'utf8'));
 const [a,b,c]=await Promise.all(state.accounts.map(row=>login(row,state.password)));
 const checks=[],pass=check=>{checks.push({check,result:'PASS'});console.log('PASS: '+check);};
 const evidence=process.env.WINWIN_V2_EVIDENCE;assert(evidence);assert(!existsSync(join(evidence,'additional-results.json')));mkdirSync(evidence,{recursive:true});
 try{
  const caseId=(await command(a,'create_case',{label:'V2 新成員並行虛構個案'})).case_id;
  const left=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,c,caseId));
  const right=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,c,caseId));
  const lx=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,left)),rx=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,right));
  const results=await caseRace(caseId,()=>request(c,'winwin_accept_invitation_v2',acceptArgs(c,left,lx)),()=>request(c,'winwin_accept_invitation_v2',acceptArgs(c,right,rx)));
  assert.equal(results.filter(r=>!r.error).length,1);assert.equal(results.find(r=>r.error).error.message,'WINWIN_MEMBERSHIP_CONFLICT');
  const counts=caseCounts(caseId);assert.equal(counts.members,2);assert.equal(counts.formations,1);assert.equal(counts.outcomes,1);
  pass('controlled two-NEW_COLLABORATOR race creates only one recipient Membership and one formation');

  const failCase=(await command(a,'create_case',{label:'V2 新成員回滾虛構個案'})).case_id;
  const fp=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,c,failCase)),fx=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,fp)),before=caseCounts(failCase);
  sql(`CREATE FUNCTION winwin_private.test_fail_v2_new_member() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN IF NEW.case_id=${literal(failCase)}::uuid THEN RAISE EXCEPTION 'V2_TEST_NEW_MEMBER_FAILURE'; END IF; RETURN NEW; END $$; REVOKE ALL ON FUNCTION winwin_private.test_fail_v2_new_member() FROM PUBLIC,anon,authenticated,service_role; CREATE TRIGGER test_v2_new_failure BEFORE INSERT ON winwin_private.invitation_v2_formations FOR EACH ROW EXECUTE FUNCTION winwin_private.test_fail_v2_new_member();`);
  try{await expectError(request(c,'winwin_accept_invitation_v2',acceptArgs(c,fp,fx)),'V2_TEST_NEW_MEMBER_FAILURE');assert.deepEqual(caseCounts(failCase),before);}
  finally{sql('DROP TRIGGER test_v2_new_failure ON winwin_private.invitation_v2_formations; DROP FUNCTION winwin_private.test_fail_v2_new_member();');}
  pass('late NEW_COLLABORATOR formation failure rolls back Membership, issuance, activation, Grant and terminal outcome');

  // A manually seeded historical receipt exercises ordering after expiry without
  // altering clocks, mutating an immutable row or waiting fifteen real minutes.
  const fixture=await caseWithV1(a,b),p=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,b,fixture.caseId,fixture));
  const oldId=randomUUID(),invitationId=randomUUID(),operationKey=randomUUID();
  const historical=jsonSql(`WITH original AS (SELECT * FROM winwin_private.invitation_v2_previews WHERE preview_id=${literal(p.preview_id)}), shifted AS (SELECT original.*,terms||jsonb_build_object('valid_from',winwin_private.invitation_v2_time(previewed_at-interval '16 minutes')) AS old_terms FROM original), inserted AS (INSERT INTO winwin_private.invitation_v2_previews SELECT (jsonb_populate_record(NULL::winwin_private.invitation_v2_previews,to_jsonb(shifted)-'old_terms'||jsonb_build_object('preview_id',${literal(oldId)},'previewed_at',previewed_at-interval '16 minutes','preview_expires_at',previewed_at-interval '1 minute','valid_from',previewed_at-interval '16 minutes','terms',old_terms,'terms_hash',winwin_private.validate_basic_collaborator_terms_v2(case_id,recipient_identity_id,old_terms)))).* FROM shifted RETURNING *) SELECT jsonb_build_object('preview_id',preview_id,'terms',terms) FROM inserted;`);
  sql(`INSERT INTO winwin_private.invitation_v2_proposals SELECT ${literal(invitationId)}::uuid,p.preview_id,p.account_actor_link_id,p.proposer_identity_id,${literal(operationKey)}::uuid,p.previewed_at+interval '1 minute',winwin_private.invitation_v2_request_hash(p,p.terms),winwin_private.invitation_v2_proposal_hash(p,${literal(invitationId)}::uuid,p.previewed_at+interval '1 minute') FROM winwin_private.invitation_v2_previews p WHERE p.preview_id=${literal(oldId)};`);
  const replay=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,historical,operationKey));assert.equal(replay.invitation_id,invitationId);
  await expectError(request(a,'winwin_propose_invitation_v2',{...proposeArgs(a,historical,operationKey),p_terms:{...historical.terms,purpose:'changed'}}),'WINWIN_CONFLICT');
  await expectError(request(a,'winwin_propose_invitation_v2',proposeArgs(a,historical)),'WINWIN_CONFLICT');
  const proof=sql(`SELECT authority_grant_id FROM winwin_private.invitation_v2_previews WHERE preview_id=${literal(oldId)};`).trim();
  assert.equal((await request(a,'winwin_revoke_grant',revokeArgs(a,fixture.caseId,proof))).error,null);
  await expectError(request(a,'winwin_propose_invitation_v2',proposeArgs(a,historical,operationKey)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  pass('historical expired-preview receipt replays only exact key/content under current authority; changed payload or revoked authority is denied');
  writeFileSync(join(evidence,'additional-results.json'),JSON.stringify({result:'PASS',checks,historical_time_test:'privileged insert-only fixture, no clock changes'},null,2)+'\n');
 }catch(error){writeFileSync(join(evidence,'additional-results.json'),JSON.stringify({result:'FAIL',checks,message:String(error.message).replaceAll(state.password,'[REDACTED]')},null,2)+'\n');throw error;}
 finally{await Promise.all([a,b,c].map(row=>row.client.auth.signOut({scope:'local'})));}
}

async function verifyDiscovery(){
 const state=JSON.parse(readFileSync(statePath,'utf8'));
 const [a,b,c]=await Promise.all(state.accounts.map(row=>login(row,state.password)));
 try{
  const rows=jsonSql(`SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT DISTINCT ON(o.outcome) p.case_id,p.recipient_identity_id,x.invitation_id,o.outcome FROM winwin_private.invitation_v2_previews p JOIN winwin_private.invitation_v2_proposals x USING(preview_id) JOIN winwin_private.invitation_v2_outcomes o USING(invitation_id) WHERE p.proposer_identity_id=${literal(a.id)} AND EXISTS(SELECT 1 FROM winwin_private.resolve_action_path(p.proposer_identity_id,p.case_id,ARRAY['ACCESS_INVITE'],'CASE',clock_timestamp())) ORDER BY o.outcome,x.proposed_at DESC) t;`);
  assert.equal(rows.length,2);
  for(const row of rows){
   const sent=await request(a,'winwin_list_sent_invitations_v2',{p_selected_identity_id:a.id,p_case_id:row.case_id});assert.equal(sent.error,null);
   assert.equal(sent.data.find(i=>i.invitation_id===row.invitation_id).status,row.outcome);
   const recipient=[b,c].find(who=>who.id===row.recipient_identity_id);assert(recipient);
   const received=await request(recipient,'winwin_list_received_invitations_v2',{p_selected_identity_id:recipient.id});assert.equal(received.error,null);
   assert.equal(received.data.find(i=>i.invitation_id===row.invitation_id).status,row.outcome);
   await expectError(request(recipient,'winwin_list_sent_invitations_v2',{p_selected_identity_id:recipient.id,p_case_id:row.case_id}),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
   await expectError(request(recipient,'winwin_list_sent_invitations_v2',{p_selected_identity_id:a.id,p_case_id:row.case_id}),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
  }
  const result={result:'PASS',checks:[{check:'sent and received lists reflect ACCEPTED/WITHDRAWN; non-manager and spoofed sender identity cannot inspect sent list',result:'PASS'}]};
  const evidence=process.env.WINWIN_V2_EVIDENCE;assert(evidence);mkdirSync(evidence,{recursive:true});assert(!existsSync(join(evidence,'discovery-results.json')));writeFileSync(join(evidence,'discovery-results.json'),JSON.stringify(result,null,2)+'\n');
  console.log('PASS: '+result.checks[0].check);
 }finally{await Promise.all([a,b,c].map(row=>row.client.auth.signOut({scope:'local'})));}
}

export {client,rpc,command,literal,jsonSql,login,caseWithV1,previewArgs,proposeArgs,acceptArgs,revokeArgs,revokeMember,request,expectError,declinePathCount,caseCounts,caseRace,sql};

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
if(process.argv.includes('--prepare'))await prepare();
else if(process.argv.includes('--prepare-action'))await prepareAction();
else if(process.argv.includes('--baseline-check'))await verifyV1(false);
else if(process.argv.includes('--verify-v1'))await verifyV1();
else if(process.argv.includes('--verify-v2'))await verifyV2();
else if(process.argv.includes('--verify-additional'))await verifyAdditional();
else if(process.argv.includes('--verify-discovery'))await verifyDiscovery();
else throw new Error('Choose --prepare, --prepare-action, --baseline-check, --verify-v1, --verify-v2, --verify-additional or --verify-discovery');
}
