// Review follow-up only. Real sessions use the same private local fixture.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {rpc,command,literal,jsonSql,login,caseWithV1,previewArgs,proposeArgs,acceptArgs,revokeArgs,revokeMember,request,expectError,declinePathCount,caseCounts,caseRace,sql} from './invitationV2.local.mjs';

const state=JSON.parse(readFileSync(process.env.WINWIN_V2_STATE,'utf8'));
const evidence=process.env.WINWIN_V2_EVIDENCE;assert(evidence);mkdirSync(evidence,{recursive:true});
assert(!existsSync(join(evidence,'review-followup.json')),'Do not overwrite previous review evidence');
const [a,b,c]=await Promise.all(state.accounts.map(row=>login(row,state.password)));
const checks=[],pass=(check,details={})=>{checks.push({check,result:'PASS',...details});console.log('PASS: '+check);};
const preview=(fixture,recipient=b)=>rpc(a.client,'winwin_preview_invitation_v2',previewArgs(a,recipient,fixture.caseId,fixture.formation?fixture:null));
const propose=p=>rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,p));
const accept=(recipient,p,x)=>request(recipient,'winwin_accept_invitation_v2',acceptArgs(recipient,p,x));
const withdraw=(p,x)=>request(a,'winwin_withdraw_invitation_v2',{p_selected_identity_id:a.id,p_case_id:p.terms.case_id,p_invitation_id:x.invitation_id});
const waiting=()=>Number(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND backend_type='client backend' AND query LIKE '%winwin_%' AND query NOT LIKE '%pg_stat_activity%';").trim());
async function orderedRace(caseId,first,second){
 return caseRace(caseId,first,async()=>{
  let count=0;
  for(let n=0;n<100;n++){count=waiting();if(count>=1)break;await new Promise(resolve=>setTimeout(resolve,25));}
  assert(count>=1,'First request must already be blocked before starting second');
  return second();
 });
}
const code=r=>r.error?.message??'SUCCESS';

try{
 for(const kind of ['two-upgrades','two-new','accept-withdraw','accept-member-revoke','accept-proposer-revoke','two-proposal-keys'])for(const reverse of [false,true]){
  const fixture=kind==='two-new'?{caseId:(await command(a,'create_case',{label:'V2 新成員順序競爭虛構個案'})).case_id}:await caseWithV1(a,b);
  const recipient=kind==='two-new'?c:b,p=await preview(fixture,recipient);
  const x=kind==='two-proposal-keys'?null:await propose(p);
  let left,right,rightLabel,other;
  left=()=>accept(recipient,p,x);
  if(kind==='two-upgrades'||kind==='two-new'){
   const q=await preview(fixture,recipient),y=await propose(q);right=()=>accept(recipient,q,y);rightLabel='other-invitation';
  }else if(kind==='accept-withdraw'){right=()=>withdraw(p,x);rightLabel='withdraw';}
  else if(kind==='accept-member-revoke'){right=()=>revokeMember(a,fixture.caseId,fixture.formation.membership_id);rightLabel='membership-revoke';}
  else if(kind==='accept-proposer-revoke'){right=()=>request(a,'winwin_revoke_grant',revokeArgs(a,fixture.caseId,p.authority_grant_id));rightLabel='issuer-grant-revoke';}
  else{left=()=>request(a,'winwin_propose_invitation_v2',proposeArgs(a,p));right=()=>request(a,'winwin_propose_invitation_v2',proposeArgs(a,p));rightLabel='other-key';}
  const outcomes=await orderedRace(fixture.caseId,reverse?right:left,reverse?left:right);
  const [l,r]=reverse?[outcomes[1],outcomes[0]]:outcomes;
  if(kind==='two-upgrades'||kind==='two-new'||kind==='two-proposal-keys'){
   assert.equal(code(outcomes[0]),'SUCCESS');
   assert.equal(code(outcomes[1]),kind==='two-upgrades'?'WINWIN_FORMATION_CONFLICT':kind==='two-new'?'WINWIN_MEMBERSHIP_CONFLICT':'WINWIN_CONFLICT');
   if(kind!=='two-proposal-keys')assert.equal(caseCounts(fixture.caseId).formations,1);
  }else if(kind==='accept-withdraw'){
   assert.deepEqual([code(l),code(r)],reverse?['WINWIN_INVITATION_WITHDRAWN','SUCCESS']:['SUCCESS','WINWIN_CONFLICT']);
   assert.equal(caseCounts(fixture.caseId).outcomes,1);
  }else if(kind==='accept-member-revoke'){
   assert.equal(code(r),'SUCCESS');assert.equal(code(l),reverse?'WINWIN_MEMBERSHIP_CONFLICT':'SUCCESS');assert.equal(declinePathCount(b.id,fixture.caseId),0);
  }else{
   assert.equal(code(r),'SUCCESS');assert.equal(code(l),reverse?'WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED':'SUCCESS');
   if(!reverse)assert.equal(sql(`SELECT (f.accepted_at<=r.revoked_at)::text FROM winwin_private.invitation_v2_formations f CROSS JOIN public.winwin_grant_revocations r WHERE f.invitation_id=${literal(x.invitation_id)} AND r.grant_id=${literal(p.authority_grant_id)};`).trim(),'true');
  }
  pass(kind+' / '+(reverse?rightLabel:'accept-or-first-key')+' queued first',{scheduled_first:reverse?rightLabel:'accept-or-first-key',outcome_in_enqueue_order:outcomes.map(code)});
 }

 // These are original receipts that have now naturally aged past preview expiry.
 const old=jsonSql(`SELECT jsonb_build_object('preview_id',p.preview_id,'terms',p.terms,'key',x.operation_key,'invitation_id',x.invitation_id,'age_seconds',extract(epoch FROM clock_timestamp()-p.previewed_at)) FROM winwin_private.invitation_v2_previews p JOIN winwin_private.invitation_v2_proposals x USING(preview_id) WHERE p.proposer_identity_id=${literal(a.id)} AND p.preview_expires_at<clock_timestamp() AND winwin_private.invitation_v2_exact_path(p.proposer_identity_id,p.case_id,p.proposer_membership_id,p.authority_relationship_id,p.authority_grant_id,ARRAY['ACCESS_INVITE'],'CASE',clock_timestamp()) ORDER BY p.previewed_at LIMIT 1;`);
 assert(old?.age_seconds>=900,'Requires an original naturally aged preview from the earlier acceptance run');
 const replay=await rpc(a.client,'winwin_propose_invitation_v2',proposeArgs(a,old,old.key));assert.equal(replay.invitation_id,old.invitation_id);
 pass('original real proposal receipt replays after natural preview expiry',{preview_age_seconds:Number(old.age_seconds),historical_fixture:false});

 const pending=jsonSql(`SELECT jsonb_build_object('preview_id',p.preview_id,'terms',p.terms,'invitation_id',x.invitation_id,'terms_hash',p.terms_hash,'proposal_hash',x.proposal_hash,'recipient_identity_id',p.recipient_identity_id,'age_seconds',extract(epoch FROM clock_timestamp()-p.previewed_at)) FROM winwin_private.invitation_v2_previews p JOIN winwin_private.invitation_v2_proposals x USING(preview_id) WHERE p.proposer_identity_id=${literal(a.id)} AND p.intent='NEW_COLLABORATOR' AND p.preview_expires_at<clock_timestamp() AND p.expires_at>clock_timestamp() AND NOT EXISTS(SELECT 1 FROM winwin_private.invitation_v2_outcomes o WHERE o.invitation_id=x.invitation_id) AND NOT EXISTS(SELECT 1 FROM public.winwin_active_memberships m WHERE m.case_id=p.case_id AND m.identity_id=p.recipient_identity_id) AND NOT EXISTS(SELECT 1 FROM public.winwin_membership_lifecycle_events e WHERE e.case_id=p.case_id AND e.identity_id=p.recipient_identity_id AND e.event_type NOT IN('WAITING_START','ACTIVATED') AND e.occurred_at>=p.previewed_at) AND winwin_private.invitation_v2_exact_path(p.proposer_identity_id,p.case_id,p.proposer_membership_id,p.authority_relationship_id,p.authority_grant_id,ARRAY['ACCESS_INVITE'],'CASE',clock_timestamp()) ORDER BY p.previewed_at LIMIT 1;`);
 assert(pending,'Requires an original pending invitation whose preview naturally expired');
 const who=[b,c].find(row=>row.id===pending.recipient_identity_id);assert(who);
 assert.equal((await accept(who,pending,pending)).error,null);
 pass('original invitation remains acceptable after its preview naturally expires',{preview_age_seconds:Number(pending.age_seconds),historical_fixture:false});

 const fixture=await caseWithV1(a,b),base=await preview(fixture),oldId=randomUUID(),oldInvitation=randomUUID(),oldKey=randomUUID();
 // Insert-only synthetic past evidence to exercise the seven-day guard; not a real seven-day wait.
 const aged=jsonSql(`WITH original AS (SELECT * FROM winwin_private.invitation_v2_previews WHERE preview_id=${literal(base.preview_id)}), times AS (SELECT original.*,previewed_at-interval '8 days' AS old_start FROM original), documents AS (SELECT times.*,times.terms||jsonb_build_object('valid_from',winwin_private.invitation_v2_time(old_start),'valid_until',winwin_private.invitation_v2_time(old_start+interval '9 days'),'expires_at',winwin_private.invitation_v2_time(old_start+interval '7 days')) AS old_terms FROM times), inserted AS (INSERT INTO winwin_private.invitation_v2_previews SELECT (jsonb_populate_record(NULL::winwin_private.invitation_v2_previews,to_jsonb(documents)-'old_start'-'old_terms'||jsonb_build_object('preview_id',${literal(oldId)},'previewed_at',old_start,'preview_expires_at',old_start+interval '15 minutes','valid_from',old_start,'valid_until',old_start+interval '9 days','expires_at',old_start+interval '7 days','terms',old_terms,'terms_hash',winwin_private.validate_basic_collaborator_terms_v2(case_id,recipient_identity_id,old_terms)))).* FROM documents RETURNING *) SELECT jsonb_build_object('preview_id',preview_id,'terms',terms,'terms_hash',terms_hash) FROM inserted;`);
 sql(`INSERT INTO winwin_private.invitation_v2_proposals SELECT ${literal(oldInvitation)}::uuid,p.preview_id,p.account_actor_link_id,p.proposer_identity_id,${literal(oldKey)}::uuid,p.previewed_at+interval '1 minute',winwin_private.invitation_v2_request_hash(p,p.terms),winwin_private.invitation_v2_proposal_hash(p,${literal(oldInvitation)}::uuid,p.previewed_at+interval '1 minute') FROM winwin_private.invitation_v2_previews p WHERE p.preview_id=${literal(oldId)};`);
 const oldProposal=jsonSql(`SELECT jsonb_build_object('invitation_id',invitation_id,'terms_hash',p.terms_hash,'proposal_hash',x.proposal_hash) FROM winwin_private.invitation_v2_proposals x JOIN winwin_private.invitation_v2_previews p USING(preview_id) WHERE x.invitation_id=${literal(oldInvitation)};`);
 await expectError(accept(b,aged,oldProposal),'WINWIN_INVITATION_NOT_ELIGIBLE');
 pass('seven-day expired invitation rejected',{historical_fixture:true});
 const report={result:'PASS',checks,source_sha256:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex')};
 writeFileSync(join(evidence,'review-followup.json'),JSON.stringify(report,null,2)+'\n');
}catch(error){writeFileSync(join(evidence,'review-followup.json'),JSON.stringify({result:'FAIL',checks,message:String(error.message).replaceAll(state.password,'[REDACTED]')},null,2)+'\n');throw error;}
finally{await Promise.all([a,b,c].map(row=>row.client.auth.signOut({scope:'local'})));}
