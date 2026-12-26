// Current manager loses only reassignment, while retaining independent read access.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {rpc,command,literal,login,caseWithV1,previewArgs,proposeArgs,acceptArgs,revokeArgs,request,caseRace,sql} from './invitationV2.local.mjs';
const state=JSON.parse(readFileSync(process.env.WINWIN_V2_STATE,'utf8'));
const evidence=process.env.WINWIN_ENDING_EVIDENCE;assert(evidence);mkdirSync(evidence,{recursive:true});assert(!existsSync(join(evidence,'manager-privacy.json')));
const [a,b]=await Promise.all(state.accounts.slice(0,2).map(row=>login(row,state.password)));
const checks=[];
try{
 for(const revokeFirst of [false,true]){
  const f=await caseWithV1(a,b),p=await rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,b,f.caseId,f)),x=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,p));await rpc(b.client,'winwin_accept_invitation_v2',acceptArgs(b,p,x));
  const update=await command(a,'publish',{case_id:f.caseId,content:'虛構觀察',source:'隔離驗收',occurred_at:null}),question=await command(a,'ask',{case_id:f.caseId,source_version_id:update.care_update_version_id,title:'虛構確認問題'});
  const assigned=await command(a,'assign',{case_id:f.caseId,question_id:question.question_id,title:'虛構工作',assignee_identity_id:b.id,assignee_membership_id:f.formation.membership_id});
  const detail=await rpc(b.client,'winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:f.caseId}),work=detail.actions.find(row=>row.action_id===assigned.action_id),marker='PRIVATE_MANAGER_'+randomUUID();assert(work);
  const base={p_case_id:f.caseId,p_action_id:work.action_id,p_cycle_id:work.cycle_id};
  await rpc(b.client,'winwin_decline_action',{...base,p_selected_identity_id:b.id,p_expected_version:1,p_reason_category:'OTHER',p_reason_detail:marker,p_idempotency_key:randomUUID()});
  const managerGrant=sql(`SELECT grant_id FROM winwin_private.resolve_action_path(${literal(a.id)},${literal(f.caseId)},ARRAY['ACTION_REASSIGN'],'RECORD',clock_timestamp());`).trim(),readGrant=randomUUID();
  sql(`INSERT INTO public.winwin_grants SELECT (jsonb_populate_record(NULL::public.winwin_grants,to_jsonb(g)||jsonb_build_object('grant_id',${literal(readGrant)}))).* FROM public.winwin_grants g WHERE grant_id=${literal(managerGrant)}; INSERT INTO public.winwin_grant_capabilities VALUES(${literal(readGrant)},'RECORD_VIEW'); INSERT INTO public.winwin_grant_scopes VALUES(${literal(readGrant)},'RECORD'); SELECT winwin_private.record_grant_lifecycle_event(${literal(readGrant)},'ACTIVATED',gen_random_uuid(),gen_random_uuid());`);
  const get=()=>request(a,'winwin_get_action_ending',{...base,p_selected_identity_id:a.id}),revoke=()=>request(a,'winwin_revoke_grant',revokeArgs(a,f.caseId,managerGrant));
  const first=revokeFirst?revoke:get,second=revokeFirst?get:revoke;
  const results=await caseRace(f.caseId,first,async()=>{
   let waiting=0;for(let n=0;n<100;n++){waiting=Number(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%winwin_%' AND query NOT LIKE '%pg_stat_activity%';").trim());if(waiting>=1)break;await new Promise(resolve=>setTimeout(resolve,25));}assert(waiting>=1);return second();
  });
  assert(results.every(row=>row.error===null));const viewed=results[revokeFirst?1:0];
  if(revokeFirst){assert(!('reason_category' in viewed.data));assert(!('reason_detail' in viewed.data));assert.equal(viewed.data.can_view_reason,false);}else assert.equal(viewed.data.reason_detail,marker);
  const after=await get();assert.equal(after.error,null);assert.equal(after.data.end_reason,'DECLINED');assert(!('reason_detail' in after.data));
  const audits=Number(sql(`SELECT count(*) FROM winwin_private.action_end_reason_reads WHERE cycle_id=${literal(work.cycle_id)};`).trim());assert.equal(audits,revokeFirst?0:1);
  const check='reason read / manager-reassignment revoke / '+(revokeFirst?'revoke first':'read first');checks.push({check,result:'PASS',read_audit_count:audits,metadata_remains_readable:true});console.log('PASS: '+check);
 }
 writeFileSync(join(evidence,'manager-privacy.json'),JSON.stringify({result:'PASS',checks,source_sha256:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex')},null,2)+'\n');
}catch(error){writeFileSync(join(evidence,'manager-privacy.json'),JSON.stringify({result:'FAIL',checks,message:String(error.message).replaceAll(state.password,'[REDACTED]')},null,2)+'\n');throw error;}
finally{await Promise.all([a,b].map(row=>row.client.auth.signOut({scope:'local'})));}
