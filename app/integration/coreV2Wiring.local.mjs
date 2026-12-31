// Real local Auth/API exercise of the same repository used by the formal UI.
// Requires an owned private fixture; never logs accounts, credentials or reasons.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {login,command,rpc,caseWithV1} from './invitationV2.local.mjs';
const version=Number(process.env.WINWIN_CORE_INVITATION_VERSION??2);assert([2,3].includes(version));
const state=JSON.parse(readFileSync(process.env.WINWIN_V2_STATE,'utf8'));
const evidence=process.env.WINWIN_CORE_V2_EVIDENCE;
assert(evidence?.startsWith('/private/tmp/winwin-'));mkdirSync(evidence,{recursive:true});assert(!existsSync(join(evidence,'results.json')));
const compiled=join(evidence,'repository.mjs');
await build({entryPoints:[new URL('../src/core-mvp/v2Collaboration.ts',import.meta.url).pathname],bundle:true,format:'esm',platform:'node',outfile:compiled,logLevel:'silent'});
const {V2CollaborationRepository,V3CollaborationRepository}=await import(pathToFileURL(compiled).href);
const accounts=await Promise.all(state.accounts.map(row=>login(row,state.password)));
const [a,b,c]=accounts;
const repo=who=>new (version===3?V3CollaborationRepository:V2CollaborationRepository)(async(name,args)=>{const result=await who.client.rpc(name,args);if(result.error)throw new Error(result.error.message);return result.data;});
const A=repo(a),B=repo(b),C=repo(c),checks=[];
const pass=check=>{checks.push({check,result:'PASS'});console.log('PASS: '+check);};
async function invite(recipient,repository,caseId){
 const preview=await A.preview(a.id,caseId,{email:recipient.email});
 const key=randomUUID();await A.execute(a.id,caseId,`invite_v${version}_propose`,{preview_id:preview.preview_id,terms:preview.terms},key);
 await A.execute(a.id,caseId,`invite_v${version}_propose`,{preview_id:preview.preview_id,terms:preview.terms},key);
 const sent=await A.sent(a.id,caseId),item=sent.find(i=>i.status==='PENDING');assert(item);
 const detail=await repository.invitation(recipient.id,item.invitation_id);assert.deepEqual(detail.terms,preview.terms);
 await repository.execute(recipient.id,undefined,`invite_v${version}_accept`,{case_id:caseId,invitation_id:item.invitation_id,terms_hash:detail.terms_hash,proposal_hash:detail.proposal_hash},randomUUID());
 const accepted=(await A.sent(a.id,caseId)).find(i=>i.invitation_id===item.invitation_id);assert(accepted.currently_effective&&accepted.membership_id);return accepted;
}
try{
 const {case_id:caseId}=await command(a,'create_case',{label:'正式接線合成驗收'});
 const before=await rpc(b.client,'winwin_core_workspace',{p_selected_identity_id:b.id});assert(!before.cases.some(row=>row.case_id===caseId));
 const accepted=await invite(b,B,caseId);
 assert.equal((await A.sent(a.id,caseId)).length,1);assert((await B.received(b.id)).some(i=>i.invitation_id===accepted.invitation_id&&i.status==='ACCEPTED'));
 assert((await rpc(b.client,'winwin_core_workspace',{p_selected_identity_id:b.id})).cases.some(row=>row.case_id===caseId));pass(`V${version} preview, exact terms, stable proposal retry, explicit acceptance and workspace discovery`);
 await invite(c,C,caseId);
 const update=await command(a,'publish',{case_id:caseId,content:'合成照顧近況',source:'隔離接線驗收',occurred_at:null});
 const question=await command(a,'ask',{case_id:caseId,source_version_id:update.care_update_version_id,title:'合成待確認問題'});
 if(version===3){const replyCompiled=join(evidence,'replies.mjs');await build({entryPoints:[new URL('../src/core-mvp/questionReplies.ts',import.meta.url).pathname],bundle:true,format:'esm',platform:'node',outfile:replyCompiled,logLevel:'silent'});const {QuestionReplyRepository}=await import(pathToFileURL(replyCompiled).href);const replies=new QuestionReplyRepository(async(name,args)=>{const r=await b.client.rpc(name,args);if(r.error)throw new Error(r.error.message);return r.data;});const key=randomUUID();await replies.reply(b.id,caseId,question.question_id,'同一前端 repository 的合成自願回覆',key);await replies.reply(b.id,caseId,question.question_id,'同一前端 repository 的合成自願回覆',key);assert.equal((await replies.list(b.id,caseId)).find(q=>q.question_id===question.question_id).replies.length,1);pass('Formal reply repository uses real Auth/API and retains one receipt on retry');}
 const assign=async()=>{const made=await command(a,'assign',{case_id:caseId,question_id:question.question_id,title:'合成邀請工作',assignee_identity_id:b.id,assignee_membership_id:accepted.membership_id});const detail=await rpc(b.client,'winwin_core_case_details',{p_selected_identity_id:b.id,p_case_id:caseId});return detail.actions.find(row=>row.action_id===made.action_id);};
 const action=await assign(),target={action_id:action.action_id,cycle_id:action.cycle_id,expected_version:action.row_version};
 assert((await B.ending(b.id,caseId,action.action_id,action.cycle_id)).can_decline);
 assert((await A.ending(a.id,caseId,action.action_id,action.cycle_id)).can_withdraw);
 const key=randomUUID();await B.execute(b.id,caseId,'action_decline',target,key);await B.execute(b.id,caseId,'action_decline',target,key);
 const ended=await B.ending(b.id,caseId,action.action_id,action.cycle_id);assert(ended.ended);assert.equal(ended.reason_category,'PREFER_NOT_TO_SAY');assert.equal(ended.reason_detail,null);
 const detail=await rpc(a.client,'winwin_core_case_details',{p_selected_identity_id:a.id,p_case_id:caseId});assert.equal(detail.questions.find(q=>q.question_id===question.question_id).state,'OPEN');assert.equal(detail.actions.find(row=>row.action_id===action.action_id).state,'NEEDS_REASSIGNMENT');pass('exact recipient declines without supplying a reason; retry does not duplicate or resolve question');
 const outsider=await C.ending(c.id,caseId,action.action_id,action.cycle_id);assert.equal(outsider.can_view_reason,false);assert(!Object.hasOwn(outsider,'reason_category'));assert(!Object.hasOwn(outsider,'reason_detail'));pass('another current reader sees the ending but receives no reason fields');
 const second=await assign(),target2={action_id:second.action_id,cycle_id:second.cycle_id,expected_version:second.row_version};
 await assert.rejects(A.execute(a.id,caseId,'action_withdraw',{...target2,reason:'   '},randomUUID()),/WINWIN_INVALID_INPUT/);
 await A.execute(a.id,caseId,'action_withdraw',{...target2,reason:'合成安排變更'},randomUUID());
 assert.equal((await A.ending(a.id,caseId,second.action_id,second.cycle_id)).end_reason,'WITHDRAWN');pass('manager withdrawal requires a reason and persists a distinct ending');
 const original=await caseWithV1(a,b),preview=await A.preview(a.id,original.caseId,{membershipId:original.formation.membership_id,sourceInvitationId:original.invitation.invitation_id});
 await A.execute(a.id,original.caseId,`invite_v${version}_propose`,{preview_id:preview.preview_id,terms:preview.terms},randomUUID());
 const upgrade=(await A.sent(a.id,original.caseId)).find(row=>row.status==='PENDING'),upgradeView=await B.invitation(b.id,upgrade.invitation_id);
 await B.execute(b.id,undefined,`invite_v${version}_accept`,{case_id:original.caseId,invitation_id:upgrade.invitation_id,terms_hash:upgradeView.terms_hash,proposal_hash:upgradeView.proposal_hash},randomUUID());
 assert.equal((await A.sent(a.id,original.caseId)).find(row=>row.invitation_id===upgrade.invitation_id).membership_id,original.formation.membership_id);pass('V1 upgrade preserves the exact existing membership and original terms');
 const {case_id:withdrawCase}=await command(a,'create_case',{label:'合成邀請撤回驗收'}),withdrawPreview=await A.preview(a.id,withdrawCase,{email:c.email});
 await A.execute(a.id,withdrawCase,`invite_v${version}_propose`,{preview_id:withdrawPreview.preview_id,terms:withdrawPreview.terms},randomUUID());const pending=(await A.sent(a.id,withdrawCase))[0];
 await A.execute(a.id,withdrawCase,`invite_v${version}_withdraw`,{invitation_id:pending.invitation_id},randomUUID());assert.equal((await C.received(c.id)).find(row=>row.invitation_id===pending.invitation_id).status,'WITHDRAWN');pass(`invitation withdrawal uses the V${version} route and recipient discovery reflects it`);
 const hash=createHash('sha256').update(readFileSync(new URL('../src/core-mvp/v2Collaboration.ts',import.meta.url))).digest('hex');
 writeFileSync(join(evidence,'results.json'),JSON.stringify({result:'PASS',invitationVersion:version,sourceSha256:hash,checks},null,2)+'\n');
}finally{await Promise.all(accounts.map(who=>who.client.auth.signOut({scope:'local'})));}
