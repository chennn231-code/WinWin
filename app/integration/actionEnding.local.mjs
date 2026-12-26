// Real local Auth/API acceptance for single-cycle decline/withdrawal and privacy.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {client,rpc,command,literal,jsonSql,login,caseWithV1,previewArgs,proposeArgs,acceptArgs,revokeArgs,revokeMember,request,expectError,caseRace,sql} from './invitationV2.local.mjs';

const state=JSON.parse(readFileSync(process.env.WINWIN_V2_STATE,'utf8'));
const evidence=process.env.WINWIN_ENDING_EVIDENCE;assert(evidence);mkdirSync(evidence,{recursive:true});
assert(!existsSync(join(evidence,'results.json')),'Refuse to overwrite previous evidence');
const [a,b,c]=await Promise.all(state.accounts.map(row=>login(row,state.password)));
const checks=[],pass=(check,details={})=>{checks.push({check,result:'PASS',...details});console.log('PASS: '+check);};
const args=(who,f,work=f.work)=>({p_selected_identity_id:who.id,p_case_id:f.caseId,p_action_id:work.action_id,p_cycle_id:work.cycle_id});
const declineArgs=(who,f,patch={},work=f.work)=>({...args(who,f,work),p_expected_version:1,p_reason_category:'PREFER_NOT_TO_SAY',p_idempotency_key:randomUUID(),...patch});
const withdrawArgs=(who,f,patch={},work=f.work)=>({...args(who,f,work),p_expected_version:1,p_reason:'虛構工作調整',p_idempotency_key:randomUUID(),...patch});
const decline=(who,f,patch={},work=f.work)=>request(who,'winwin_decline_action',declineArgs(who,f,patch,work));
const withdraw=(who,f,patch={},work=f.work)=>request(who,'winwin_withdraw_assigned_action',withdrawArgs(who,f,patch,work));
const get=(who,f,work=f.work)=>request(who,'winwin_get_action_ending',args(who,f,work));
const code=r=>r.error?.message??'SUCCESS';
async function upgrade(f){
 const p=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,b,f.caseId,f));
 const x=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,p));
 f.v2=await rpc(b.client,'winwin_accept_invitation_v2',acceptArgs(b,p,x));return f;
}
async function work(f){
 const update=await command(a,'publish',{case_id:f.caseId,content:'虛構工作觀察',source:'隔離驗收',occurred_at:null});
 const question=await command(a,'ask',{case_id:f.caseId,source_version_id:update.care_update_version_id,title:'虛構問題仍待確認'});
 const assigned=await command(a,'assign',{case_id:f.caseId,question_id:question.question_id,title:'虛構單一工作',assignee_identity_id:b.id,assignee_membership_id:f.formation.membership_id});
 const detail=await rpc(b.client,'winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:f.caseId});
 return{...detail.actions.find(row=>row.action_id===assigned.action_id),questionId:question.question_id};
}
async function fixture(v2=true,spectator=false){
 const f=await caseWithV1(a,b);f.work=await work(f);
 if(spectator){
  const x=await command(a,'invite',{case_id:f.caseId,email:c.email});
  const inbox=await rpc(c.client,'winwin_core_workspace',{p_selected_identity_id:c.id}),item=inbox.invitations.find(row=>row.invitation_id===x.invitation_id);assert(item);
  f.spectator=await command(c,'accept_invitation',{case_id:f.caseId,invitation_id:item.invitation_id,terms_hash:item.terms_hash,proposal_hash:item.proposal_hash});
 }
 if(v2)await upgrade(f);return f;
}
const authoritySnapshot=f=>jsonSql(`SELECT jsonb_build_object('members',(SELECT jsonb_agg(to_jsonb(m) ORDER BY membership_id) FROM public.winwin_case_memberships m WHERE case_id=${literal(f.caseId)}),'grants',(SELECT jsonb_agg(to_jsonb(g) ORDER BY grant_id) FROM public.winwin_grants g WHERE case_id=${literal(f.caseId)}),'member_events',(SELECT count(*) FROM public.winwin_membership_lifecycle_events WHERE case_id=${literal(f.caseId)}),'grant_events',(SELECT count(*) FROM public.winwin_grant_lifecycle_events WHERE case_id=${literal(f.caseId)}));`);
const endingCounts=f=>jsonSql(`SELECT jsonb_build_object('ends',(SELECT count(*) FROM public.winwin_responsibility_cycle_ends WHERE case_id=${literal(f.caseId)}),'events',(SELECT count(*) FROM public.winwin_action_transition_events WHERE case_id=${literal(f.caseId)}),'activity',(SELECT count(*) FROM public.winwin_case_activity_events WHERE case_id=${literal(f.caseId)}),'audits',(SELECT count(*) FROM public.winwin_action_audit_events WHERE case_id=${literal(f.caseId)}),'proofs',(SELECT count(*) FROM public.winwin_action_audit_proofs WHERE case_id=${literal(f.caseId)}),'reasons',(SELECT count(*) FROM winwin_private.action_end_reasons WHERE cycle_id IN(SELECT cycle_id FROM public.winwin_responsibility_cycles WHERE case_id=${literal(f.caseId)})),'receipts',(SELECT count(*) FROM winwin_private.action_ending_receipts WHERE cycle_id IN(SELECT cycle_id FROM public.winwin_responsibility_cycles WHERE case_id=${literal(f.caseId)})),'sequence',(SELECT last_sequence FROM public.winwin_case_activity_counters WHERE case_id=${literal(f.caseId)}));`);
async function reassign(f,who,member,work=f.work){
 return request(a,'winwin_reassign_ended_action',{...args(a,f,work),p_expected_version:1,p_assignee_identity_id:who.id,p_assignee_membership_id:member,p_idempotency_key:randomUUID()});
}
async function step(f,operation,who=b,actionId=f.work.action_id){
 const detail=await rpc(who.client,'winwin_core_case_details',{p_selected_identity_id:who.id,p_case_id:f.caseId}),w=detail.actions.find(row=>row.action_id===actionId);assert(w);
 return command(who,operation,{case_id:f.caseId,action_id:w.action_id,cycle_id:w.cycle_id,expected_version:w.row_version,...(operation==='complete'?{result_note:'虛構驗收完成'}:{})});
}
function extraGrant(baseGrant,capabilities,scope='RECORD'){
 const id=randomUUID();
 sql(`INSERT INTO public.winwin_grants SELECT (jsonb_populate_record(NULL::public.winwin_grants,to_jsonb(g)||jsonb_build_object('grant_id',${literal(id)}))).* FROM public.winwin_grants g WHERE grant_id=${literal(baseGrant)}; INSERT INTO public.winwin_grant_capabilities SELECT ${literal(id)}::uuid,cap FROM unnest(ARRAY[${capabilities.map(literal).join(',')}]) cap; INSERT INTO public.winwin_grant_scopes VALUES(${literal(id)},${literal(scope)}); SELECT winwin_private.record_grant_lifecycle_event(${literal(id)},'ACTIVATED',gen_random_uuid(),gen_random_uuid());`);
 return id;
}
async function ordered(f,first,second){
 return caseRace(f.caseId,first,async()=>{
  let n=0;
  for(let attempt=0;attempt<100;attempt++){
   n=Number(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND backend_type='client backend' AND query LIKE '%winwin_%' AND query NOT LIKE '%pg_stat_activity%';").trim());
   if(n>=1)break;await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert(n>=1,'First API must be blocked before second starts');return second();
 });
}

async function reasonReadDuringUncommittedRevoke(f,marker){
 // Reproduce the discovered window: the revocation has written its facts and
 // holds the Grant row, but has not committed when the reason request begins.
 const namespace=891031,key=parseInt(randomUUID().slice(0,7),16);
 const gate=spawn('docker',['exec','-i','supabase_db_winwin-release-final-20261209','psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{stdio:['pipe','pipe','pipe']});
 let output='';gate.stdout.on('data',part=>output+=part);gate.stderr.on('data',()=>{});
 const done=new Promise((resolve,reject)=>{gate.on('error',reject);gate.on('close',status=>status===0?resolve():reject(new Error('Reason read gate failed')));});
 gate.stdin.write(`SELECT pg_advisory_lock(${namespace},${key}); SELECT 'REASON_GATE_READY';\n`);
 let revoke,read;
 try{
  for(let n=0;n<100&&!output.includes('REASON_GATE_READY');n++)await new Promise(resolve=>setTimeout(resolve,25));
  assert(output.includes('REASON_GATE_READY'));
  sql(`CREATE FUNCTION winwin_private.test_hold_reason_revoke() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN IF NEW.grant_id=${literal(f.v2.grant_id)}::uuid THEN PERFORM pg_advisory_xact_lock(${namespace},${key}); END IF; RETURN NEW; END $$; REVOKE ALL ON FUNCTION winwin_private.test_hold_reason_revoke() FROM PUBLIC,anon,authenticated,service_role; CREATE TRIGGER test_hold_reason_revoke AFTER INSERT ON public.winwin_grant_revocations FOR EACH ROW EXECUTE FUNCTION winwin_private.test_hold_reason_revoke();`);
  revoke=request(a,'winwin_revoke_grant',revokeArgs(a,f.caseId,f.v2.grant_id));
  let waiting=0;
  for(let n=0;n<100;n++){waiting=Number(sql("SELECT count(*) FROM pg_stat_activity WHERE wait_event='advisory' AND query LIKE '%winwin_revoke_grant%' AND query NOT LIKE '%pg_stat_activity%';").trim());if(waiting>=1)break;await new Promise(resolve=>setTimeout(resolve,25));}
  assert(waiting>=1,'Revocation must have reached its uncommitted write gate');
  read=get(b,f);
  for(let n=0;n<100;n++){waiting=Number(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%winwin_%' AND query NOT LIKE '%pg_stat_activity%';").trim());if(waiting>=2)break;await new Promise(resolve=>setTimeout(resolve,25));}
  assert(waiting>=2,'Reason read must be waiting while revocation is uncommitted');
  gate.stdin.end(`SELECT pg_advisory_unlock(${namespace},${key});\n`);await done;
  const [revoked,viewed]=await Promise.all([revoke,read]);assert.equal(revoked.error,null);assert.equal(code(viewed),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');assert(!JSON.stringify(viewed).includes(marker));
  assert.equal(Number(sql(`SELECT count(*) FROM winwin_private.action_end_reason_reads WHERE cycle_id=${literal(f.work.cycle_id)};`).trim()),0);
 }finally{
  if(!gate.stdin.writableEnded)gate.stdin.end('SELECT pg_advisory_unlock_all();\n');await done;
  if(revoke)await revoke;if(read)await read;
  sql('DROP TRIGGER IF EXISTS test_hold_reason_revoke ON public.winwin_grant_revocations; DROP FUNCTION IF EXISTS winwin_private.test_hold_reason_revoke();');
 }
}

try{
 const prior=JSON.parse(readFileSync('docs/reports/action-ending-local/function-baseline.json','utf8'));
 const current=jsonSql(`SELECT jsonb_object_agg(n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',md5(pg_get_functiondef(p.oid))) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname LIKE 'winwin_%' OR n.nspname='winwin_private';`);
 const changed=Object.keys(prior).filter(key=>current[key]!==prior[key]);assert.equal(changed.length,2);assert(changed.some(key=>key.startsWith('public.winwin_list_action_reassignment_candidates(')));assert(changed.some(key=>key.startsWith('public.winwin_reassign_ended_action(')));
 const security=jsonSql(`SELECT jsonb_agg(jsonb_build_object('name',p.proname,'schema',n.nspname,'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'service',has_function_privilege('service_role',p.oid,'EXECUTE'),'auth',has_function_privilege('authenticated',p.oid,'EXECUTE'),'config',p.proconfig)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname IN('winwin_decline_action','winwin_withdraw_assigned_action','winwin_get_action_ending','end_unaccepted_action');`);
 assert.equal(security.length,4);for(const row of security){assert.equal(row.anon,false);assert.equal(row.service,false);assert.equal(row.auth,row.schema==='public');assert(row.config.includes('search_path=""'));}
 const tables=jsonSql(`SELECT jsonb_agg(jsonb_build_object('rls',c.relrowsecurity,'force',c.relforcerowsecurity,'app',has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'),'service',has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE'))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='winwin_private' AND c.relname IN('action_declines','action_withdrawals','action_end_reasons','action_ending_receipts','action_end_reason_reads');`);
 assert.equal(tables.length,5);for(const row of tables){assert(row.rls&&row.force);assert(!row.app&&!row.service);}
 pass('only two expected existing functions changed; four new functions have exact ACL/search_path; five private evidence tables force RLS');

 const f=await fixture(false,true),otherWork=await work(f),originalAuthority=authoritySnapshot(f);
 await expectError(decline(b,f),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 await expectError(withdraw(b,f),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 await expectError(decline(c,f),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 await expectError(client().rpc('winwin_decline_action',declineArgs(b,f)));
 await expectError(request(c,'winwin_get_action_ending',args(b,f)),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 extraGrant(f.formation.grant_id,['ACTION_DECLINE'],'CASE');
 await expectError(decline(b,f),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 await upgrade(f);
 const before=await get(b,f);assert.equal(before.error,null);assert.equal(before.data.can_decline,true);assert.equal(before.data.ended,false);
 for(const patch of [{p_reason_category:null},{p_reason_category:'UNKNOWN'},{p_reason_detail:'x'.repeat(1001)}])await expectError(decline(b,f,patch),'WINWIN_INVALID_INPUT');
 for(const text of ['', ' \t\n', '\u00a0\u200b\u3000\ufeff', 'x'.repeat(1001)])await expectError(withdraw(a,f,{p_reason:text}),'WINWIN_INVALID_INPUT');
 pass('V1/other caller/anonymous/spoofed identity and split capability-scope denied; V2 explicit upgrade enables decline; invalid categories and Unicode-empty reasons rejected');

 const marker='PRIVATE_ENDING_'+randomUUID(),declineRequest=declineArgs(b,f,{p_reason_category:'HEALTH_OR_PERSONAL',p_reason_detail:marker});
 const withV2Authority=authoritySnapshot(f),declined=await request(b,'winwin_decline_action',declineRequest);assert.equal(declined.error,null);assert.equal(declined.data.end_reason,'DECLINED');
 assert(!JSON.stringify(declined.data).includes(marker));assert(!('reason_category' in declined.data));
 assert.deepEqual((await request(b,'winwin_decline_action',declineRequest)).data,declined.data);
 await expectError(request(b,'winwin_decline_action',{...declineRequest,p_reason_detail:'changed'}),'WINWIN_CONFLICT');
 await expectError(decline(b,f),'WINWIN_CONFLICT');await expectError(withdraw(a,f),'WINWIN_CONFLICT');
 assert.deepEqual(authoritySnapshot(f),withV2Authority);
 const own=await get(b,f),manager=await get(a,f);
 const restrictedReads=Number(sql(`SELECT count(*) FROM winwin_private.action_end_reason_reads WHERE cycle_id=${literal(f.work.cycle_id)};`).trim());assert.equal(restrictedReads,2);
 const reader=await get(c,f);assert.equal(Number(sql(`SELECT count(*) FROM winwin_private.action_end_reason_reads WHERE cycle_id=${literal(f.work.cycle_id)};`).trim()),restrictedReads);
 for(const r of [own,manager]){assert.equal(r.error,null);assert.equal(r.data.reason_detail,marker);assert.equal(r.data.reason_category,'HEALTH_OR_PERSONAL');}
 assert.equal(reader.error,null);assert.equal(reader.data.end_reason,'DECLINED');assert(!('reason_category' in reader.data));assert(!('reason_detail' in reader.data));
 assert.equal(reader.data.can_view_reason,false);
 for(const [name,input] of [['winwin_core_case',{p_selected_identity_id:c.id,p_case_id:f.caseId}],['winwin_core_case_details',{p_selected_identity_id:c.id,p_case_id:f.caseId}],['winwin_core_workspace',{p_selected_identity_id:c.id}],['winwin_list_actions',{p_selected_identity_id:c.id,p_case_id:f.caseId}],['winwin_list_action_responsibility_history',{p_selected_identity_id:c.id,p_case_id:f.caseId,p_action_id:f.work.action_id}]]){
  const r=await request(c,name,input);assert.equal(r.error,null);const body=JSON.stringify(r.data);assert(!body.includes(marker)&&!body.includes('HEALTH_OR_PERSONAL'));assert(!/"(?:has_reason|has_detail|reason_provided|detail_provided)"/.test(body));
 }
 sql(`DO $$ DECLARE t record; n bigint; BEGIN FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin_%' LOOP EXECUTE format('SELECT count(*) FROM public.%I r WHERE strpos(to_jsonb(r)::text,%L)>0',t.tablename,${literal(marker)}) INTO n; IF n<>0 THEN RAISE EXCEPTION 'PRIVATE_REASON_FOUND_IN_PUBLIC'; END IF; END LOOP; END $$;`);
 const after=await rpc(b.client,'winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:f.caseId});assert.equal(after.actions.find(row=>row.action_id===f.work.action_id).state,'NEEDS_REASSIGNMENT');assert.equal(after.actions.find(row=>row.action_id===otherWork.action_id).state,'ASSIGNED');assert.equal(after.questions.find(row=>row.question_id===f.work.questionId).state,'OPEN');
 pass('decline appends one immutable ending; exact retries and conflicts; other work/access/Question unchanged; private category/detail visible only to current exact assignee/manager and absent from all public tables/APIs');

 for(const operation of ['winwin_accept_action','winwin_start_action','winwin_complete_action'])await expectError(request(b,operation,{...args(b,f),p_expected_version:1,p_idempotency_key:randomUUID()}),'WINWIN_CONFLICT');
 const candidates=await request(a,'winwin_list_action_reassignment_candidates',args(a,f));assert.equal(candidates.error,null);assert(!candidates.data.some(row=>row.identity_id===b.id&&row.membership_id===f.formation.membership_id));
 await expectError(reassign(f,b,f.formation.membership_id),'WINWIN_CONFLICT');
 const successor=await reassign(f,c,f.spectator.membership_id);assert.equal(successor.error,null);
 const successorWork={...f.work,cycle_id:successor.data[0].cycle_id};
 await expectError(request(c,'winwin_start_action',{...args(c,f,successorWork),p_expected_version:1,p_idempotency_key:randomUUID()}),'WINWIN_CONFLICT');
 await step(f,'accept',c);await step(f,'start',c);await step(f,'complete',c);
 assert.equal((await rpc(c.client,'winwin_core_case_details',{p_selected_identity_id:c.id,p_case_id:f.caseId})).questions.find(row=>row.question_id===f.work.questionId).state,'OPEN');
 pass('ended old commands denied; decline excludes exact assignee in list and direct API; successor needs its own accept/start/complete and does not resolve Question');

 const w=await fixture(true,true),wa=withdrawArgs(a,w,{p_reason:'PRIVATE_WITHDRAW_'+randomUUID()}),wr=await request(a,'winwin_withdraw_assigned_action',wa);assert.equal(wr.error,null);
 assert.deepEqual((await request(a,'winwin_withdraw_assigned_action',wa)).data,wr.data);
 const wc=await request(a,'winwin_list_action_reassignment_candidates',args(a,w));assert.equal(wc.error,null);assert(wc.data.some(row=>row.identity_id===b.id&&row.membership_id===w.formation.membership_id));
 assert.equal((await reassign(w,b,w.formation.membership_id)).error,null);
 await step(w,'accept');
 const another=await fixture(true,true);extraGrant(another.spectator.grant_id,['ACTION_REASSIGN']);
 assert.equal((await withdraw(c,another)).error,null);
 pass('withdrawal replays; list and direct API permit explicit same-pair reassignment with fresh acceptance; another currently authorized manager may withdraw');

 const categories=['TIME_CONFLICT','BEYOND_ABILITY','HEALTH_OR_PERSONAL','OTHER','PREFER_NOT_TO_SAY'];
 for(const category of categories){const item=await work(w);assert.equal((await decline(b,w,{p_reason_category:category,p_reason_detail:'\u00a0\u200b'},item)).error,null);const viewed=await get(b,w,item);assert.equal(viewed.data.reason_category,category);assert.equal(viewed.data.reason_detail,null);}
 pass('all five categories accepted, including prefer-not-to-say; optional Unicode-whitespace detail normalizes to absent');

 const lost=await fixture(true,true);assert.equal((await decline(b,lost,{p_reason_detail:marker})).error,null);assert.equal((await revokeMember(a,lost.caseId,lost.formation.membership_id)).error,null);
 await expectError(get(b,lost),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 const np=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,b,lost.caseId)),nx=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,np));await rpc(b.client,'winwin_accept_invitation_v2',acceptArgs(b,np,nx));
 const newGeneration=await get(b,lost);assert.equal(newGeneration.error,null);assert(!('reason_detail' in newGeneration.data));assert.equal(newGeneration.data.can_view_reason,false);
 const noRead=await fixture(true);const ap=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,c,noRead.caseId));extraGrant(ap.authority_grant_id,['ACTION_REASSIGN']);assert.equal((await request(a,'winwin_revoke_grant',revokeArgs(a,noRead.caseId,ap.authority_grant_id))).error,null);
 await expectError(get(a,noRead),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');await expectError(withdraw(a,noRead),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 pass('revocation removes reason access; same Identity under a new Membership gets no old private reason; reassign capability without independent RECORD_VIEW is insufficient');

 for(const kind of ['decline','withdraw'])for(const target of ['public.winwin_action_audit_events','winwin_private.action_ending_receipts']){
  const r=await fixture(true),counts=endingCounts(r);
  sql(`CREATE FUNCTION winwin_private.test_action_ending_failure() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN IF NEW.cycle_id=${literal(r.work.cycle_id)}::uuid THEN RAISE EXCEPTION 'ACTION_ENDING_TEST_FAILURE'; END IF; RETURN NEW; END $$; REVOKE ALL ON FUNCTION winwin_private.test_action_ending_failure() FROM PUBLIC,anon,authenticated,service_role; CREATE TRIGGER test_action_ending_failure BEFORE INSERT ON ${target} FOR EACH ROW EXECUTE FUNCTION winwin_private.test_action_ending_failure();`);
  try{await expectError(kind==='decline'?decline(b,r):withdraw(a,r),'ACTION_ENDING_TEST_FAILURE');assert.deepEqual(endingCounts(r),counts);}
  finally{sql(`DROP TRIGGER test_action_ending_failure ON ${target}; DROP FUNCTION winwin_private.test_action_ending_failure();`);}
  assert.equal((await(kind==='decline'?decline(b,r):withdraw(a,r))).error,null);
 }
 pass('audit and final-receipt fault injection rolls back all end/reason/event/activity/audit facts for both operations; retry succeeds');

 const forged=await fixture(true),event=sql(`SELECT event_id FROM public.winwin_action_transition_events WHERE cycle_id=${literal(forged.work.cycle_id)} ORDER BY occurred_at LIMIT 1;`).trim();
 sql(`DO $$ BEGIN BEGIN INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,transition_event_id,declined_cycle_id) VALUES(${literal(forged.work.cycle_id)},${literal(forged.work.action_id)},${literal(forged.caseId)},'DECLINED',clock_timestamp(),1,${literal(event)},${literal(forged.work.cycle_id)}); RAISE EXCEPTION 'EXPECTED_EXACT_SOURCE_REJECTION'; EXCEPTION WHEN foreign_key_violation THEN NULL; END; BEGIN INSERT INTO public.winwin_responsibility_cycle_ends(cycle_id,action_id,case_id,end_reason,ended_at,ended_after_version,transition_event_id,revoked_grant_id,declined_cycle_id) VALUES(${literal(forged.work.cycle_id)},${literal(forged.work.action_id)},${literal(forged.caseId)},'ACCESS_REVOKED',clock_timestamp(),1,${literal(event)},${literal(forged.v2.grant_id)},${literal(forged.work.cycle_id)}); RAISE EXCEPTION 'EXPECTED_MIXED_SOURCE_REJECTION'; EXCEPTION WHEN check_violation THEN NULL; END; END $$;`);
 for(const table of ['action_declines','action_withdrawals','action_end_reasons','action_ending_receipts','action_end_reason_reads'])sql(`DO $$ BEGIN BEGIN DELETE FROM winwin_private.${table} WHERE ctid=(SELECT ctid FROM winwin_private.${table} LIMIT 1); RAISE EXCEPTION 'EXPECTED_IMMUTABILITY_REJECTION'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'WINWIN_IMMUTABLE_ROW' THEN RAISE; END IF; END; END $$;`);
 pass('source FK rejects a forged decline; old/new source types cannot mix; all five private evidence tables reject owner deletion');

 const blockedRead=await fixture(true);assert.equal((await request(a,'winwin_revoke_grant',revokeArgs(a,blockedRead.caseId,blockedRead.formation.grant_id))).error,null);
 assert.equal((await decline(b,blockedRead,{p_reason_detail:marker})).error,null);
 await reasonReadDuringUncommittedRevoke(blockedRead,marker);
 pass('actual uncommitted Grant revocation blocks reason read; after revocation commit read is denied, no reason returned and no private read audit written');

 for(const kind of ['accept-decline','accept-withdraw','decline-withdraw','complete-withdraw','decline-member-revoke','reason-read-member-revoke'])for(const reverse of [false,true]){
  const r=await fixture(true);let left,right,expected;
  if(kind==='accept-decline'){left=()=>request(b,'winwin_accept_action',{...args(b,r),p_expected_version:1,p_idempotency_key:randomUUID()});right=()=>decline(b,r);expected=reverse?['WINWIN_CONFLICT','SUCCESS']:['SUCCESS','WINWIN_CONFLICT'];}
  else if(kind==='accept-withdraw'){left=()=>request(b,'winwin_accept_action',{...args(b,r),p_expected_version:1,p_idempotency_key:randomUUID()});right=()=>withdraw(a,r);expected=reverse?['WINWIN_CONFLICT','SUCCESS']:['SUCCESS','WINWIN_CONFLICT'];}
  else if(kind==='decline-withdraw'){left=()=>decline(b,r);right=()=>withdraw(a,r);expected=reverse?['WINWIN_CONFLICT','SUCCESS']:['SUCCESS','WINWIN_CONFLICT'];}
  else if(kind==='complete-withdraw'){await step(r,'accept');await step(r,'start');left=()=>request(b,'winwin_complete_action',{...args(b,r),p_expected_version:3,p_idempotency_key:randomUUID()});right=()=>withdraw(a,r,{p_expected_version:3});expected=['SUCCESS','WINWIN_CONFLICT'];}
  else if(kind==='decline-member-revoke'){left=()=>decline(b,r);right=()=>revokeMember(a,r.caseId,r.formation.membership_id);expected=reverse?['WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED','SUCCESS']:['SUCCESS','SUCCESS'];}
  else{assert.equal((await decline(b,r,{p_reason_detail:marker})).error,null);left=()=>get(b,r);right=()=>revokeMember(a,r.caseId,r.formation.membership_id);expected=reverse?['WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED','SUCCESS']:['SUCCESS','SUCCESS'];}
  const results=await ordered(r,reverse?right:left,reverse?left:right),normal=reverse?[results[1],results[0]]:results;
  assert.deepEqual(normal.map(code),expected,kind+' exact outcomes');
  if(kind==='reason-read-member-revoke'){if(!reverse)assert.equal(normal[0].data.reason_detail,marker);await expectError(get(b,r),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');}
  pass(kind+' / '+(reverse?'right':'left')+' queued first',{outcome_in_enqueue_order:results.map(code)});
 }
 const report={result:'PASS',checks,source_sha256:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex')};
 writeFileSync(join(evidence,'results.json'),JSON.stringify(report,null,2)+'\n');
}catch(error){writeFileSync(join(evidence,'results.json'),JSON.stringify({result:'FAIL',checks,message:String(error.message).replaceAll(state.password,'[REDACTED]')},null,2)+'\n');throw error;}
finally{await Promise.all([a,b,c].map(row=>row.client.auth.signOut({scope:'local'})));}
