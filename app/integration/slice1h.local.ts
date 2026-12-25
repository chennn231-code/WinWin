import { createClient } from '@supabase/supabase-js';
import { describe,expect,it } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
import { SupabaseActionReassignmentRepository, type ReassignEndedActionCommand, type ResponsibilityHistory } from '../src/slice1h/supabaseActionReassignmentRepository';
const caseId='b5000000-0000-4000-8000-000000000001';
const selector=(n:number)=>({identityId:`b2000000-0000-4000-8000-00000000000${n}`,caseId});
async function login(n:number,dropReassignmentResponse=false) {
  let shouldDrop=dropReassignmentResponse;
  const client=createClient(process.env.SLICE1B_SUPABASE_URL!,process.env.SLICE1B_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,init)=>{
    const response=await fetch(input,init); const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
    if(shouldDrop && url.endsWith('/rpc/winwin_reassign_ended_action')) {shouldDrop=false;throw new Error('Synthetic committed response loss');}
    return response;
  }}});
  expect((await client.auth.signInWithPassword({email:`slice1b-${['a','b','c'][n-1]}@example.invalid`,password:process.env.SLICE1B_PASSWORD!})).error).toBeNull();
  return client;
}
describe.sequential('real ended Action successor reassignment',()=>{
  let command:ReassignEndedActionCommand; let original:ResponsibilityHistory; let successorId:string; let assignedAt:string;
  const key=crypto.randomUUID();
  it('eligible concrete A is listed; assigner history, B/C and impersonation grant no authority; stale/completed/same-participant requests deny',async()=>{
    const a=await login(1),b=await login(2),c=await login(3); const ar=new SupabaseActionRepository(a),rr=new SupabaseActionReassignmentRepository(a);
    const old=(await ar.listActions(selector(1))).find(x=>x.title==='Revocation stage 2')!;
    command={selector:selector(1),actionId:old.id,cycleId:old.cycleId,expectedVersion:3,assigneeIdentityId:selector(1).identityId,assigneeMembershipId:'b6000000-0000-4000-8000-000000000001'};
    original=(await rr.listHistory(selector(1),old.id))[0]; expect(original.endReason).toBe('ACCESS_REVOKED');
    expect((await b.rpc('winwin_list_authorized_case_contexts')).data).toContainEqual({identity_id:selector(2).identityId,case_id:caseId,can_publish_care_update:false});
    expect(await rr.listCandidates(command)).toEqual([expect.objectContaining({identityId:selector(1).identityId,membershipId:command.assigneeMembershipId})]);
    for(const [client,selection] of [[b,selector(2)],[c,selector(3)],[b,selector(1)]] as const) {
      const repository=new SupabaseActionReassignmentRepository(client);
      expect(await repository.listCandidates({...command,selector:selection})).toEqual([]);
      await expect(repository.reassign({...command,selector:selection},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    }
    await expect(rr.reassign({...command,expectedVersion:1},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(rr.reassign({...command,assigneeIdentityId:selector(3).identityId,assigneeMembershipId:'b6000000-0000-4000-8000-000000000003'},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    await expect(rr.reassign({...command,assigneeMembershipId:'b6000000-0000-4000-8000-000000000002'},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    await expect(rr.reassign({...command,assigneeIdentityId:selector(2).identityId,assigneeMembershipId:'b6000000-0000-4000-8000-000000000002'},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    const done=(await ar.listActions(selector(1))).find(x=>x.title==='Revocation stage 3')!;
    await expect(rr.reassign({...command,actionId:done.id,cycleId:done.cycleId,expectedVersion:4},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    for(const client of [a,b,c]) await client.auth.signOut();
  });
  it('same-key concurrent/repeated requests create one fresh ASSIGNED cycle; other key/payload conflict',async()=>{
    const a=await login(1),rr=new SupabaseActionReassignmentRepository(a); const before=Date.now();
    const results=await Promise.all([rr.reassign(command,key),rr.reassign(command,key)]); expect(results[0]).toEqual(results[1]); expect(await rr.reassign(command,key)).toEqual(results[0]);
    successorId=results[0].cycleId; assignedAt=results[0].assignedAt; expect(successorId).not.toBe(command.cycleId);
    expect(Date.parse(assignedAt)).toBeGreaterThanOrEqual(before-1000); expect(Date.parse(assignedAt)).toBeLessThanOrEqual(Date.now()+1000);
    await expect(rr.reassign(command,crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(rr.reassign({...command,expectedVersion:2},key)).rejects.toMatchObject({safeCode:'CONFLICT'});
    const rows=await new SupabaseActionRepository(a).listActions(selector(1)); expect(rows.filter(x=>x.id===command.actionId)).toHaveLength(1);
    expect(rows.find(x=>x.id===command.actionId)).toMatchObject({cycleId:successorId,state:'ASSIGNED',rowVersion:1,canAccept:true,acceptedAt:null,startedAt:null,completedAt:null});
    for(const table of ['winwin_responsibility_successors','winwin_action_reassignment_receipts']) expect((await a.from(table).select('*')).error).not.toBeNull();
    await a.auth.signOut();
  });
  it('old B cannot act on new A cycle even with valid work capabilities; A must accept/start/complete in order',async()=>{
    const a=await login(1),b=await login(2); const ar=new SupabaseActionRepository(a),br=new SupabaseActionRepository(b);
    const transition={selector:selector(1),actionId:command.actionId,cycleId:successorId,expectedVersion:1};
    await expect(br.acceptAction({...transition,selector:selector(2)},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    await expect(ar.startAction({...transition,expectedVersion:2},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(ar.completeAction({...transition,expectedVersion:3},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await ar.acceptAction(transition,crypto.randomUUID()); await ar.startAction({...transition,expectedVersion:2},crypto.randomUUID());
    await expect(br.completeAction({...transition,selector:selector(2),expectedVersion:3},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    await ar.completeAction({...transition,expectedVersion:3},crypto.randomUUID());
    await expect(br.acceptAction({selector:selector(2),actionId:command.actionId,cycleId:command.cycleId,expectedVersion:1},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await a.auth.signOut(); await b.auth.signOut();
  });
  it('fresh A/B sessions see one current completed successor and unchanged old cycle history; C cannot see either',async()=>{
    for(const n of [1,2]) {
      const client=await login(n),rr=new SupabaseActionReassignmentRepository(client); const history=await rr.listHistory(selector(n),command.actionId);
      expect(history).toHaveLength(2); expect(history[0]).toEqual({...original,successorCycleId:successorId});
      expect(history[1]).toMatchObject({cycleId:successorId,assigneeIdentityId:selector(1).identityId,assignedAt,endedAt:null,successorCycleId:null});
      expect(history[1].acceptedAt).not.toBeNull(); expect(history[1].startedAt).not.toBeNull(); expect(history[1].completedAt).not.toBeNull();
      const current=(await new SupabaseActionRepository(client).listActions(selector(n))).filter(x=>x.id===command.actionId);
      expect(current).toHaveLength(1); expect(current[0]).toMatchObject({cycleId:successorId,state:'COMPLETED',rowVersion:4,assigneeIdentityId:selector(1).identityId});
      await client.auth.signOut();
    }
    const a=await login(1); expect(await new SupabaseActionReassignmentRepository(a).reassign(command,key)).toMatchObject({cycleId:successorId,rowVersion:1,assignedAt}); await a.auth.signOut();
    const c=await login(3); expect(await new SupabaseActionReassignmentRepository(c).listHistory(selector(3),command.actionId)).toEqual([]); await c.auth.signOut();
  });
  it('different concurrent keys select only one successor',async()=>{
    const a=await login(1); const row=(await new SupabaseActionRepository(a).listActions(selector(1))).find(x=>x.title==='Revocation stage 1')!;
    const rr=new SupabaseActionReassignmentRepository(a),next={...command,actionId:row.id,cycleId:row.cycleId,expectedVersion:2};
    const results=await Promise.allSettled([rr.reassign(next,crypto.randomUUID()),rr.reassign(next,crypto.randomUUID())]);
    expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1); expect(results.find(x=>x.status==='rejected')).toMatchObject({reason:{safeCode:'CONFLICT'}});
    await a.auth.signOut();
  });
  it('a committed response loss retries the same key without creating another cycle',async()=>{
    const a=await login(1,true); const row=(await new SupabaseActionRepository(a).listActions(selector(1))).find(x=>x.title==='Unaccepted start denied')!;
    const rr=new SupabaseActionReassignmentRepository(a),retryKey=crypto.randomUUID(),next={...command,actionId:row.id,cycleId:row.cycleId,expectedVersion:1};
    await expect(rr.reassign(next,retryKey)).rejects.toMatchObject({safeCode:'RETRY_SAFE_FAILURE'});
    const result=await rr.reassign(next,retryKey); expect(await rr.reassign(next,retryKey)).toEqual(result);
    expect(await rr.listHistory(selector(1),row.id)).toHaveLength(2);
    expect((await new SupabaseActionRepository(a).listActions(selector(1))).filter(x=>x.id===row.id)).toHaveLength(1);
    await a.auth.signOut();
  });
});
