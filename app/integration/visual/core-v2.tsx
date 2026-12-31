import {CoreQuestionReplies} from '../../src/core-mvp/CoreQuestionReplies';
// Layout-only harness. Not a production entry or evidence of database writes.
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {CoreActionEnding,V2InvitationComposer,V2ReceivedInvitation,v2Repository,v3Repository} from '../../src/core-mvp/CoreV2Panels';
import type {Action} from '../../src/core-mvp/collaboration';
import '../../src/styles.css';
import '../../src/core-mvp/core-mvp.css';
const identity='11111111-1111-4111-8111-111111111111',caseId='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const terms={profile_id:'BASIC_COLLABORATOR',profile_version:2,case_id:caseId,recipient_identity_id:identity,valid_from:'2099-01-01T00:00:00Z',valid_until:'2099-03-01T00:00:00Z',expires_at:'2099-01-08T00:00:00Z'};
const item={invitation_id:other,case_id:caseId,intent:'NEW_COLLABORATOR',status:'PENDING',terms_hash:'a'.repeat(64),proposal_hash:'b'.repeat(64),currently_effective:false,inviter_display_name:'合成協作者',expires_at:terms.expires_at};
v2Repository.preview=async()=>({preview_id:other,preview_expires_at:'2099-01-01T00:15:00Z',terms,terms_hash:'a'.repeat(64)});
v2Repository.invitation=async()=>({...item,terms});
v2Repository.ending=async()=>({action_id:identity,cycle_id:other,ended:false,can_decline:true,can_withdraw:false,can_view_reason:true});
const termsV3={...terms,profile_version:3,intent:'NEW_COLLABORATOR',source_profile_version:null};
v3Repository.preview=async()=>({preview_id:other,preview_expires_at:'2099-01-01T00:15:00Z',terms:termsV3,terms_hash:'a'.repeat(64)});
v3Repository.invitation=async()=>({...item,profile_version:3,terms:termsV3});
const run=async()=>true;
createRoot(document.getElementById('root')!).render(<StrictMode><main className="winwin-core"><section className="core-card"><h1>正式接線版面合成驗收</h1><p>只測版面與操作，不連線資料庫、不代表正式帳號驗收</p><V2InvitationComposer version={3} identityId={identity} caseId={caseId} busy={false} run={run}/><V2ReceivedInvitation identityId={identity} item={{...item,profile_version:3}} busy={false} run={run}/><article><h3>合成工作邀請</h3><button className="core-primary">接受並接手</button><CoreActionEnding identityId={identity} caseId={caseId} action={{action_id:identity,cycle_id:other,row_version:1,state:'ASSIGNED',can_accept:true} as Action} busy={false} run={run}/></article><h3>合成問題回覆</h3><CoreQuestionReplies thread={{question_id:other,asked_by_display_name:"合成提問者",is_asker:false,can_reply:true,replies:[]}} resolved={false} busy={false} run={run}/></section></main></StrictMode>);
