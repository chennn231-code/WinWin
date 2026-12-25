import { createClient } from '@supabase/supabase-js';
import { describe,expect,it } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
const caseId='b5000000-0000-4000-8000-000000000001';
const selector=(n:number)=>({identityId:`b2000000-0000-4000-8000-00000000000${n}`,caseId});
async function login(n:number) {
  const client=createClient(process.env.SLICE1B_SUPABASE_URL!,process.env.SLICE1B_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
  expect((await client.auth.signInWithPassword({email:`slice1b-${['a','b','c'][n-1]}@example.invalid`,password:process.env.SLICE1B_PASSWORD!})).error).toBeNull();
  return client;
}
describe.sequential('real accepted assignee completes an Action',()=>{
  let actionId=''; let cycleId=''; let completedAt='';
  it('requires exact accepted participant, current permission, correct cycle/version; no skip from ASSIGNED',async()=>{
    const a=await login(1); const b=await login(2); const c=await login(3);
    const repository=new SupabaseActionRepository(a);
    const action=(await repository.listActions(selector(1)))[0]; actionId=action.id; cycleId=action.cycleId;
    const command={selector:selector(2),actionId,cycleId,expectedVersion:3};
    expect(action.canComplete).toBe(false);
    expect((await new SupabaseActionRepository(b).listActions(selector(2)))[0].canComplete).toBe(true);
    for(const [client,selection] of [[a,selector(1)],[c,selector(3)],[a,selector(2)]] as const)
      await expect(new SupabaseActionRepository(client).completeAction({...command,selector:selection},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    await expect(new SupabaseActionRepository(b).completeAction({...command,expectedVersion:1},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(new SupabaseActionRepository(b).completeAction({...command,cycleId:crypto.randomUUID()},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    const unaccepted=await repository.createAssignedAction({selector:selector(1),sourceVersionId:action.sourceVersionId,assigneeIdentityId:selector(2).identityId,
      assigneeMembershipId:action.assigneeMembershipId,title:'Unstarted completion denied',reason:'Synthetic verification',dueAt:null},crypto.randomUUID());
    await expect(new SupabaseActionRepository(b).completeAction({...command,actionId:unaccepted.id,cycleId:unaccepted.cycleId},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    const accepted=await new SupabaseActionRepository(b).acceptAction({selector:selector(2),actionId:unaccepted.id,cycleId:unaccepted.cycleId,expectedVersion:1},crypto.randomUUID());
    await expect(new SupabaseActionRepository(b).completeAction({...command,actionId:accepted.id,cycleId:accepted.cycleId},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    for(const client of [a,b,c]) await client.auth.signOut();
  });
  it('same-key concurrency returns one server completion; other keys and changed payload conflict',async()=>{
    const b=await login(2); const repository=new SupabaseActionRepository(b);
    const command={selector:selector(2),actionId,cycleId,expectedVersion:3}; const key=crypto.randomUUID(); const before=Date.now();
    const results=await Promise.all([repository.completeAction(command,key),repository.completeAction(command,key)]);
    expect(results[0]).toEqual(results[1]); expect(await repository.completeAction(command,key)).toEqual(results[0]); completedAt=results[0].completedAt;
    expect(results[0]).toMatchObject({completedByIdentityId:selector(2).identityId,completedByMembershipId:'b6000000-0000-4000-8000-000000000002',rowVersion:4});
    expect(Date.parse(completedAt)).toBeGreaterThanOrEqual(before-1000); expect(Date.parse(completedAt)).toBeLessThanOrEqual(Date.now()+1000);
    await expect(repository.completeAction(command,crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(repository.completeAction({...command,expectedVersion:4},key)).rejects.toMatchObject({safeCode:'CONFLICT'});
    expect((await b.from('winwin_action_completions').select('*')).error).not.toBeNull();
    expect((await b.from('winwin_action_completion_receipts').insert({operation_key:crypto.randomUUID()})).error).not.toBeNull();
    await b.auth.signOut();
  });
  it('new authorized sessions see durable COMPLETED and all historical times; C cannot read',async()=>{
    for(const n of [1,2]) {
      const client=await login(n); const row=(await new SupabaseActionRepository(client).listActions(selector(n))).find(x=>x.id===actionId)!;
      expect(row).toMatchObject({state:'COMPLETED',completedAt,rowVersion:4,canAccept:false,canComplete:false,completedByIdentityId:selector(2).identityId});
      expect(row.acceptedAt).not.toBeNull(); expect(row.startedAt).not.toBeNull(); expect(Date.parse(completedAt)).toBeGreaterThanOrEqual(Date.parse(row.startedAt!)); expect(Date.parse(completedAt)).toBeGreaterThanOrEqual(Date.parse(row.acceptedAt!));
      await client.auth.signOut();
    }
    const c=await login(3); expect(await new SupabaseActionRepository(c).listActions(selector(3))).toEqual([]); await c.auth.signOut();
  });
  it('different concurrent operation keys have one winner',async()=>{
    const b=await login(2); const repository=new SupabaseActionRepository(b);
    const row=(await repository.listActions(selector(2))).find(x=>x.title==='Concurrent acceptance keys')!;
    const command={selector:selector(2),actionId:row.id,cycleId:row.cycleId,expectedVersion:3};
    const results=await Promise.allSettled([repository.completeAction(command,crypto.randomUUID()),repository.completeAction(command,crypto.randomUUID())]);
    expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1); expect(results.find(x=>x.status==='rejected')).toMatchObject({reason:{safeCode:'CONFLICT'}});
    await b.auth.signOut();
  });
});
