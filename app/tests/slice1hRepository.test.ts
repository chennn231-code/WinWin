import { describe, expect, it, vi } from 'vitest';
import { SupabaseActionReassignmentRepository } from '../src/slice1h/supabaseActionReassignmentRepository';
const selector={identityId:'issuer',caseId:'case'};
const command={selector,actionId:'action',cycleId:'old',expectedVersion:3,assigneeIdentityId:'new-person',assigneeMembershipId:'new-membership'};
const result={action_id:'action',predecessor_cycle_id:'old',cycle_id:'new-cycle',assigned_at:'server',row_version:1};
describe('ended Action reassignment adapter',()=>{
  it('sends exact participant and CAS metadata, not client authority or server facts',async()=>{
    const rpc=vi.fn(async()=>({data:[result],error:null}));
    expect(await new SupabaseActionReassignmentRepository({rpc}).reassign(command,'key')).toEqual({actionId:'action',predecessorCycleId:'old',cycleId:'new-cycle',assignedAt:'server',rowVersion:1});
    expect(rpc.mock.calls[0]).toEqual(['winwin_reassign_ended_action',{p_selected_identity_id:'issuer',p_case_id:'case',p_action_id:'action',p_cycle_id:'old',p_expected_version:3,p_assignee_identity_id:'new-person',p_assignee_membership_id:'new-membership',p_idempotency_key:'key'}]);
  });
  it('rejects malformed, mismatched or nonfresh successor responses',async()=>{
    for(const data of [[],[result,result],[{...result,cycle_id:'old'}],[{...result,row_version:2}],[{...result,predecessor_cycle_id:'other'}]])
      await expect(new SupabaseActionReassignmentRepository({rpc:async()=>({data,error:null})}).reassign(command,'key')).rejects.toMatchObject({safeCode:'SERVER_ERROR'});
  });
  it('maps eligible candidates without exposing Grant topology',async()=>{
    const rpc=vi.fn(async(_name:string)=>({data:[{identity_id:'new-person',membership_id:'new-membership',display_name:'Person',relationship_label:'FAMILY'}],error:null}));
    expect(await new SupabaseActionReassignmentRepository({rpc}).listCandidates(command)).toEqual([{identityId:'new-person',membershipId:'new-membership',displayName:'Person',relationshipLabel:'FAMILY'}]);
    expect(rpc.mock.calls[0][0]).toBe('winwin_list_action_reassignment_candidates');
  });
  it('preserves historical end and rejects impossible lifecycle history',async()=>{
    const row={cycle_id:'old',assignee_identity_id:'person',assignee_membership_id:'member',assignee_display_name:'Person',assigner_identity_id:'issuer',assigner_membership_id:'issuer-member',assigned_at:'assigned',accepted_at:'accepted',started_at:'started',completed_at:null,ended_at:'ended',end_reason:'ACCESS_REVOKED',successor_cycle_id:'new'};
    expect(await new SupabaseActionReassignmentRepository({rpc:async()=>({data:[row],error:null})}).listHistory(selector,'action')).toContainEqual(expect.objectContaining({endedAt:'ended',successorCycleId:'new',startedAt:'started'}));
    for(const patch of [{accepted_at:null},{completed_at:'done'},{end_reason:null},{successor_cycle_id:'old'},{ended_at:null}])
      await expect(new SupabaseActionReassignmentRepository({rpc:async()=>({data:[{...row,...patch}],error:null})}).listHistory(selector,'action')).rejects.toMatchObject({safeCode:'SERVER_ERROR'});
  });
  it('unknown transport outcomes are retry safe; stale state is a safe conflict',async()=>{
    await expect(new SupabaseActionReassignmentRepository({rpc:()=>Promise.reject(new Error('private diagnostic'))}).reassign(command,'key')).rejects.toMatchObject({safeCode:'RETRY_SAFE_FAILURE'});
    await expect(new SupabaseActionReassignmentRepository({rpc:async()=>({data:null,error:{message:'WINWIN_CONFLICT'}})}).reassign(command,'key')).rejects.toMatchObject({safeCode:'CONFLICT'});
  });
});
