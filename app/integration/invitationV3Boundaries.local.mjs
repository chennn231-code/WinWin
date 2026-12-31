// Additional consent/version/concurrency boundaries against owned local real Auth.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {login,command,rpc,caseWithV1,previewArgs,proposeArgs,acceptArgs,jsonSql,literal,caseRace,revokeArgs,revokeMember,sql} from './invitationV2.local.mjs';
const state=JSON.parse(readFileSync(process.env.WINWIN_V2_STATE,'utf8')),evidence=process.env.WINWIN_V3_EVIDENCE;
assert(evidence?.startsWith('/private/tmp/winwin-'));mkdirSync(evidence,{recursive:true});assert(!existsSync(join(evidence,'boundaries.json')));
const accounts=await Promise.all(state.accounts.map(row=>login(row,state.password))),[a,b]=accounts,checks=[];
const pass=check=>{checks.push({check,result:'PASS'});console.log('PASS: '+check);};
const req=(who,name,args)=>who.client.rpc(name,args).then(r=>r);
const deny=async(promise,code)=>{const result=await promise;assert(result.error);if(code)assert.equal(result.error.message,code);return result.error.message;};
const preview=(caseId,source,v=3)=>rpc(a.client,'winwin_preview_invitation_v'+v,previewArgs(a,b,caseId,source));
const propose=(p,v=3)=>rpc(a.client,'winwin_propose_invitation_v'+v,proposeArgs(a,p));
const accept=(p,x,v=3)=>rpc(b.client,'winwin_accept_invitation_v'+v,acceptArgs(b,p,x));
const counts=caseId=>jsonSql(`SELECT jsonb_build_object('grants',(SELECT count(*) FROM public.winwin_grants WHERE case_id=${literal(caseId)}),'formations',(SELECT count(*) FROM winwin_private.invitation_v3_formations WHERE case_id=${literal(caseId)}));`);
async function pendingV1(caseId){const profile=jsonSql('SELECT winwin_private.basic_collaborator_profile_v1();'),now=new Date(),end=new Date(now.valueOf()+86400000);return rpc(a.client,'winwin_propose_invitation',{p_selected_identity_id:a.id,p_case_id:caseId,p_recipient_identity_id:b.id,p_terms:{...profile,case_id:caseId,recipient_identity_id:b.id,relationship_type:'OTHER',purpose:'舊邀請相容性合成驗收',valid_from:now.toISOString(),valid_until:end.toISOString(),expires_at:end.toISOString()},p_idempotency_key:randomUUID()});}
try{
 const oldBase=await caseWithV1(a,b),oldP=await preview(oldBase.caseId,oldBase,2),oldX=await propose(oldP,2),newP=await preview(oldBase.caseId,oldBase),newX=await propose(newP);await accept(newP,newX);
 const before=counts(oldBase.caseId);await deny(req(b,'winwin_accept_invitation_v2',acceptArgs(b,oldP,oldX)),'WINWIN_FORMATION_CONFLICT');assert.deepEqual(counts(oldBase.caseId),before);
 const {case_id:newCase}=await command(a,'create_case',{label:'舊待接受邀請合成驗收'}),v1=await pendingV1(newCase),v2p=await preview(newCase,undefined,2),v2x=await propose(v2p,2),v3p=await preview(newCase),v3x=await propose(v3p);await accept(v3p,v3x);
 const beforeOld=counts(newCase);
 await deny(req(b,'winwin_accept_invitation_v2',acceptArgs(b,v2p,v2x)),'WINWIN_MEMBERSHIP_CONFLICT');
 const v1Code=await deny(req(b,'winwin_accept_invitation',{p_selected_identity_id:b.id,p_case_id:newCase,p_invitation_id:v1.invitation_id,p_terms_hash:v1.terms_hash,p_proposal_hash:v1.proposal_hash}));
 assert.deepEqual(counts(newCase),beforeOld);pass('Accepted V3 rejects older V1 and V2 pending formations without adding authority');
 const twin=await caseWithV1(a,b),p1=await preview(twin.caseId,twin),p2=await preview(twin.caseId,twin),x1=await propose(p1),x2=await propose(p2);
 const outcomes=await caseRace(twin.caseId,()=>req(b,'winwin_accept_invitation_v3',acceptArgs(b,p1,x1)),()=>req(b,'winwin_accept_invitation_v3',acceptArgs(b,p2,x2)));
 assert.equal(outcomes.filter(r=>!r.error).length,1);assert.equal(outcomes.find(r=>r.error).error.message,'WINWIN_FORMATION_CONFLICT');pass('Two truly overlapping V3 upgrade acceptances create exactly one formation');
 const stop=await caseWithV1(a,b),sp=await preview(stop.caseId,stop),sx=await propose(sp);
 const stopRace=await caseRace(stop.caseId,()=>req(b,'winwin_accept_invitation_v3',acceptArgs(b,sp,sx)),()=>revokeMember(a,stop.caseId,stop.formation.membership_id));
 assert.equal(stopRace[1].error,null);
 assert.equal(Number(sql(`SELECT count(*) FROM winwin_private.resolve_action_path(${literal(b.id)},${literal(stop.caseId)},ARRAY['RECORD_VIEW'],'RECORD',clock_timestamp());`).trim()),0);
 pass('Overlapping V3 acceptance and stop-collaboration leave no effective reading or answering path');
 for(const acceptFirst of [true,false]){
  const ordered=await caseWithV1(a,b),op=await preview(ordered.caseId,ordered),ox=await propose(op);
  if(acceptFirst)await accept(op,ox);
  assert.equal((await revokeMember(a,ordered.caseId,ordered.formation.membership_id)).error,null);
  if(!acceptFirst)await deny(req(b,'winwin_accept_invitation_v3',acceptArgs(b,op,ox)));
  assert.equal(Number(sql(`SELECT count(*) FROM winwin_private.resolve_action_path(${literal(b.id)},${literal(ordered.caseId)},ARRAY['RECORD_VIEW'],'RECORD',clock_timestamp());`).trim()),0);
 }
 pass('Both deterministic acceptance/stop orderings invalidate the original and V3 authority');
 assert.equal(sql("SELECT has_table_privilege('authenticated','winwin_private.question_replies','SELECT') OR has_table_privilege('anon','winwin_private.question_replies','INSERT') OR has_table_privilege('service_role','winwin_private.question_replies','SELECT');").trim(),'f');
 pass('Private reply table has no direct client or service-role read/write grant');

 const stale=await caseWithV1(a,b),staleP=await preview(stale.caseId,stale),staleX=await propose(staleP);
 assert.equal((await req(a,'winwin_revoke_grant',revokeArgs(a,stale.caseId,stale.formation.grant_id))).error,null);
 await deny(req(a,'winwin_propose_invitation_v3',proposeArgs(a,staleP)));
 await deny(req(b,'winwin_accept_invitation_v3',acceptArgs(b,staleP,staleX)));
 pass('Revoked exact source invalidates both proposal and acceptance without fallback');
 const split=await caseWithV1(a,b),answerGrant=randomUUID();
 sql(`INSERT INTO public.winwin_grants SELECT (jsonb_populate_record(NULL::public.winwin_grants,to_jsonb(g)||jsonb_build_object('grant_id',${literal(answerGrant)}))).* FROM public.winwin_grants g WHERE g.grant_id=${literal(split.formation.grant_id)}; INSERT INTO public.winwin_grant_capabilities VALUES(${literal(answerGrant)},'QUESTION_ANSWER'); INSERT INTO public.winwin_grant_scopes SELECT ${literal(answerGrant)}::uuid,scope_key FROM public.winwin_grant_scopes WHERE grant_id=${literal(split.formation.grant_id)}; SELECT winwin_private.record_grant_lifecycle_event(${literal(answerGrant)},'ACTIVATED',gen_random_uuid(),gen_random_uuid());`);
 const u=await command(a,'publish',{case_id:split.caseId,content:'合成分離授權來源',source:'隔離驗收',occurred_at:null}),q=await command(a,'ask',{case_id:split.caseId,source_version_id:u.care_update_version_id,title:'不可拼接授權'});
 await deny(req(b,'winwin_reply_to_question',{p_selected_identity_id:b.id,p_case_id:split.caseId,p_question_id:q.question_id,p_body:'不得拼接兩份能力',p_idempotency_key:randomUUID()}),'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
 pass('Read and answer capabilities split across two live grants cannot authorize a reply');
 writeFileSync(join(evidence,'boundaries.json'),JSON.stringify({result:'PASS',scope:'owned local real Auth/PostgREST',olderV1AfterV3Error:v1Code,checks},null,2)+'\n');
}finally{await Promise.all(accounts.map(who=>who.client.auth.signOut({scope:'local'})));}
