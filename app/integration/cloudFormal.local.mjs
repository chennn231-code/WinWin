// Explicitly scoped real cloud Auth/API acceptance. Private fixture and credentials never leave tmp.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
import {build} from 'esbuild';
import {createClient} from '@supabase/supabase-js';
const fixture=process.env.WINWIN_CLOUD_STATE,evidence=process.env.WINWIN_CLOUD_EVIDENCE;
assert(fixture?.startsWith('/private/tmp/winwin-cloud-'));assert(evidence?.startsWith('/private/tmp/winwin-'));
const state=JSON.parse(readFileSync(fixture,'utf8'));assert.equal(state.url,'https://nisrzmtzdacpapqhgosi.supabase.co');assert(state.key.startsWith('sb_publishable_'));
mkdirSync(evidence,{recursive:true});assert(!existsSync(join(evidence,'results.json')));
const compiled=join(evidence,'repositories.mjs');
await build({stdin:{contents:"export * from './app/src/core-mvp/v2Collaboration.ts';export * from './app/src/core-mvp/questionReplies.ts';",resolveDir:new URL('../../',import.meta.url).pathname},bundle:true,format:'esm',platform:'node',outfile:compiled,logLevel:'silent'});
const {V3CollaborationRepository,QuestionReplyRepository}=await import(pathToFileURL(compiled).href);
const accounts=state.accounts.map(row=>({...row,client:createClient(state.url,state.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})}));
const [a,b,c]=accounts,checks=[];
const call=async(who,name,args)=>{const r=await who.client.rpc(name,args);assert.equal(r.error,null,name+': '+r.error?.message);return r.data;};
const command=(who,operation,payload)=>call(who,'winwin_core_command',{p_selected_identity_id:who.id,p_operation:operation,p_payload:payload,p_idempotency_key:randomUUID()});
const details=(who,caseId)=>call(who,'winwin_core_case_details',{p_selected_identity_id:who.id,p_case_id:caseId});
const repo=who=>new V3CollaborationRepository((name,args)=>call(who,name,args));
const replies=who=>new QuestionReplyRepository((name,args)=>call(who,name,args));
const pass=check=>{checks.push({check,result:'PASS'});console.log('PASS: '+check);};
async function invite(caseId,recipient,accept=true){const A=repo(a),R=repo(recipient),p=await A.preview(a.id,caseId,{email:recipient.email});assert.equal(p.terms.profile_version,3);assert.equal(p.terms.capability_scope_tuples.length,6);await A.execute(a.id,caseId,'invite_v3_propose',{preview_id:p.preview_id,terms:p.terms},randomUUID());const item=(await A.sent(a.id,caseId)).find(row=>row.status==='PENDING'&&row.recipient_display_name?.endsWith(recipient===b?'b':'c'));assert(item);const view=await R.invitation(recipient.id,item.invitation_id);assert.deepEqual(view.terms,p.terms);if(!accept)return item;const payload={case_id:caseId,invitation_id:item.invitation_id,terms_hash:view.terms_hash,proposal_hash:view.proposal_hash};await R.execute(recipient.id,undefined,'invite_v3_accept',payload,randomUUID());await R.execute(recipient.id,undefined,'invite_v3_accept',payload,randomUUID());return (await A.sent(a.id,caseId)).find(row=>row.invitation_id===item.invitation_id);}
const target=action=>({action_id:action.action_id,cycle_id:action.cycle_id,expected_version:action.row_version});
try{
 for(const who of accounts)assert.equal((await who.client.auth.signInWithPassword({email:who.email,password:state.password})).error,null);
 pass('Three distinct real cloud Auth sessions using synthetic accounts');
 const {case_id:caseId}=await command(a,'create_case',{label:'WinWin 雲端 API 合成驗收'});
 const before=await call(b,'winwin_core_workspace',{p_selected_identity_id:b.id});assert(!before.cases.some(row=>row.case_id===caseId));
 const B=await invite(caseId,b),C=await invite(caseId,c);assert(B.currently_effective&&C.currently_effective);
 pass('Exact V3 consent and idempotent acceptance grant access only after acceptance');
 const update=await command(a,'publish',{case_id:caseId,content:'合成照顧近況，不是真實個案',source:'雲端隔離驗收',occurred_at:null}),question=await command(a,'ask',{case_id:caseId,source_version_id:update.care_update_version_id,title:'雲端合成待確認問題'});
 const key=randomUUID();await replies(b).reply(b.id,caseId,question.question_id,'這是自願補充，不是承接工作',key);await replies(b).reply(b.id,caseId,question.question_id,'這是自願補充，不是承接工作',key);
 assert.equal((await replies(a).list(a.id,caseId)).find(q=>q.question_id===question.question_id).replies.length,1);
 let detail=await details(a,caseId);assert.equal(detail.actions.length,0);assert.equal(detail.questions.find(q=>q.question_id===question.question_id).state,'OPEN');
 pass('Voluntary reply saves once without creating work or resolving the question');
 const assigned=await command(a,'assign',{case_id:caseId,question_id:question.question_id,title:'合成工作邀請',assignee_identity_id:b.id,assignee_membership_id:B.membership_id});
 let action=(await details(b,caseId)).actions.find(row=>row.action_id===assigned.action_id);
 await repo(b).execute(b.id,caseId,'action_decline',target(action),randomUUID());
 detail=await details(a,caseId);action=detail.actions.find(row=>row.action_id===assigned.action_id);assert.equal(action.state,'NEEDS_REASSIGNMENT');assert.equal(action.history.find(row=>row.cycle_id===action.cycle_id).accepted_at,null);
 await command(a,'reassign',{case_id:caseId,...target(action),assignee_identity_id:c.id,assignee_membership_id:C.membership_id});
 action=(await details(c,caseId)).actions.find(row=>row.action_id===assigned.action_id);assert.equal(action.state,'ASSIGNED');
 for(const op of ['accept','start','complete']){await command(c,op,{case_id:caseId,...target(action),...(op==='complete'?{result_note:'合成工作已完成'}:{})});action=(await details(c,caseId)).actions.find(row=>row.action_id===assigned.action_id);}
 assert.equal(action.state,'COMPLETED');detail=await details(a,caseId);assert.equal(detail.questions.find(q=>q.question_id===question.question_id).state,'OPEN');
 pass('Real recipient B declines without a reason; owner reassigns to C; C explicitly accepts, starts and completes');
 const q=detail.questions.find(q=>q.question_id===question.question_id);
 await call(a,'winwin_care_facts_command',{p_selected_identity_id:a.id,p_operation:'followup_extended',p_payload:{case_id:caseId,question_id:q.question_id,expected_version:q.row_version,outcome_kind:'RESOLVED',note:'合成確認已解決'},p_idempotency_key:randomUUID()});
 await assert.rejects(replies(b).reply(b.id,caseId,q.question_id,'已解決不應新增',randomUUID()),/WINWIN_CONFLICT/);await replies(b).reply(b.id,caseId,q.question_id,'這是自願補充，不是承接工作',key);
 pass('Question resolution is a separate owner decision; prior reply receipt recovers after resolution');
 await command(a,'revoke',{case_id:caseId,membership_id:B.membership_id});
 await assert.rejects(replies(b).list(b.id,caseId),/WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED/);
 pass('Stopping collaboration immediately removes the former collaborator read/reply authority');
 const {case_id:phoneCase}=await command(a,'create_case',{label:'WinWin iPhone 實機驗收（合成資料）'});
 await invite(phoneCase,b,false);writeFileSync(join(evidence,'phone-fixture-private.json'),JSON.stringify({caseId:phoneCase}),{mode:0o600,flag:'wx'});
 const sources=['app/src/core-mvp/v2Collaboration.ts','app/src/core-mvp/questionReplies.ts'];
 writeFileSync(join(evidence,'results.json'),JSON.stringify({result:'PASS',scope:'real remote Supabase Auth/PostgREST; synthetic accounts and records; not physical iPhone or email delivery acceptance',checks,sources:sources.map(path=>({path,sha256:createHash('sha256').update(readFileSync(new URL('../../'+path,import.meta.url))).digest('hex')}))},null,2)+'\n');
}finally{await Promise.all(accounts.map(who=>who.client.auth.signOut({scope:'local'})));}
