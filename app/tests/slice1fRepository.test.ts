import {describe,expect,it,vi} from 'vitest';
import {SupabaseActionRepository} from '../src/slice1c/supabaseActionRepository';
const selector={identityId:'b',caseId:'case'};
const command={selector,actionId:'a',cycleId:'c',expectedVersion:3};
describe('Action completion contract',()=>{
  it('sends exact effective version, never client completer/time/proof',async()=>{
    const rpc=vi.fn(async()=>({data:[{action_id:'a',cycle_id:'c',completed_by_identity_id:'b',completed_by_membership_id:'m',completed_at:'server',row_version:4}],error:null}));
    expect(await new SupabaseActionRepository({rpc}).completeAction(command,'key')).toEqual({id:'a',cycleId:'c',completedByIdentityId:'b',completedByMembershipId:'m',completedAt:'server',rowVersion:4});
    expect(rpc.mock.calls[0]).toEqual(['winwin_complete_action',{p_selected_identity_id:'b',p_case_id:'case',p_action_id:'a',p_cycle_id:'c',p_expected_version:3,p_idempotency_key:'key'}]);
  });
  it('maps terminal history and rejects skipped or inconsistent completion',async()=>{
    const row={action_id:'a',source_version_id:'v',title:'t',reason:'r',due_at:null,cycle_id:'c',assignee_identity_id:'b',assignee_membership_id:'m',
      assignee_display_name:'B',state:'COMPLETED',assigned_at:'assigned',row_version:4,can_accept:false,can_start:false,can_complete:false,
      accepted_by_identity_id:'b',accepted_by_membership_id:'m',accepted_at:'accepted',started_by_identity_id:'b',started_by_membership_id:'m',started_at:'started',
      completed_by_identity_id:'b',completed_by_membership_id:'m',completed_at:'completed'};
    expect(await new SupabaseActionRepository({rpc:async()=>({data:[row],error:null})}).listActions(selector)).toContainEqual(expect.objectContaining({state:'COMPLETED',rowVersion:4,acceptedAt:'accepted',startedAt:'started',completedAt:'completed'}));
    for(const patch of [{started_at:null},{row_version:3},{completed_at:null},{completed_by_identity_id:'other'},{can_complete:true},{state:'NEEDS_REASSIGNMENT'}])
      await expect(new SupabaseActionRepository({rpc:async()=>({data:[{...row,...patch}],error:null})}).listActions(selector)).rejects.toMatchObject({safeCode:'SERVER_ERROR'});
  });
  it('keeps unknown network outcomes retry-safe and stale state a safe conflict',async()=>{
    await expect(new SupabaseActionRepository({rpc:()=>Promise.reject(new Error('raw'))}).completeAction(command,'key')).rejects.toMatchObject({safeCode:'RETRY_SAFE_FAILURE'});
    await expect(new SupabaseActionRepository({rpc:async()=>({data:null,error:{message:'WINWIN_CONFLICT'}})}).completeAction(command,'key')).rejects.toMatchObject({safeCode:'CONFLICT'});
  });
});
