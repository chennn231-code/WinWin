import {describe,expect,it,vi} from 'vitest';
import {SupabaseActionRepository} from '../src/slice1c/supabaseActionRepository';
const selector={identityId:'b',caseId:'case'};
const command={selector,actionId:'a',cycleId:'c',expectedVersion:2};
describe('Action start repository contract',()=>{
  it('sends exact effective version, never client starter/time/authority',async()=>{
    const rpc=vi.fn(async()=>({data:[{action_id:'a',cycle_id:'c',started_by_identity_id:'b',started_by_membership_id:'m',started_at:'server',row_version:3}],error:null}));
    expect(await new SupabaseActionRepository({rpc}).startAction(command,'key')).toEqual({id:'a',cycleId:'c',startedByIdentityId:'b',startedByMembershipId:'m',startedAt:'server',rowVersion:3});
    expect(rpc.mock.calls[0]).toEqual(['winwin_start_action',{p_selected_identity_id:'b',p_case_id:'case',p_action_id:'a',p_cycle_id:'c',p_expected_version:2,p_idempotency_key:'key'}]);
  });
  it('maps IN_PROGRESS without losing acceptance; rejects malformed and premature start facts',async()=>{
    const row={action_id:'a',source_version_id:'v',title:'t',reason:'r',due_at:null,cycle_id:'c',assignee_identity_id:'b',assignee_membership_id:'m',
      assignee_display_name:'B',state:'IN_PROGRESS',assigned_at:'assigned',row_version:3,can_accept:false,can_start:false,
      accepted_by_identity_id:'b',accepted_by_membership_id:'m',accepted_at:'accepted',started_by_identity_id:'b',started_by_membership_id:'m',started_at:'started',
      can_complete:false,completed_at:null,completed_by_identity_id:null,completed_by_membership_id:null};
    const repository=new SupabaseActionRepository({rpc:async()=>({data:[row],error:null})});
    expect(await repository.listActions(selector)).toContainEqual(expect.objectContaining({state:'IN_PROGRESS',rowVersion:3,acceptedAt:'accepted',startedAt:'started'}));
    for(const patch of [{accepted_at:null},{row_version:2},{started_at:null},{started_by_identity_id:'other'},{can_start:true},{state:'COMPLETED'}])
      await expect(new SupabaseActionRepository({rpc:async()=>({data:[{...row,...patch}],error:null})}).listActions(selector)).rejects.toMatchObject({safeCode:'SERVER_ERROR'});
  });
  it('preserves unknown network/timeout outcomes and safe stale conflicts',async()=>{
    await expect(new SupabaseActionRepository({rpc:()=>Promise.reject(new Error('raw'))}).startAction(command,'key')).rejects.toMatchObject({safeCode:'RETRY_SAFE_FAILURE'});
    await expect(new SupabaseActionRepository({rpc:async()=>({data:null,error:{message:'WINWIN_CONFLICT'}})}).startAction(command,'key')).rejects.toMatchObject({safeCode:'CONFLICT'});
    vi.useFakeTimers();
    try {
      const stalled=new SupabaseActionRepository({rpc:()=>new Promise(()=>{})},25);
      const result=expect(stalled.startAction(command,'key')).rejects.toMatchObject({safeCode:'RETRY_SAFE_FAILURE'});
      await vi.advanceTimersByTimeAsync(25); await result;
    } finally {vi.useRealTimers();}
  });
});
