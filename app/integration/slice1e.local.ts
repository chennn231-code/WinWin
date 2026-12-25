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
describe.sequential('real accepted assignee starts an Action',()=>{
  let actionId=''; let cycleId=''; let startedAt='';
  it('requires exact accepted participant, current permission, correct cycle/version; no skip from ASSIGNED',async()=>{
    const a=await login(1); const b=await login(2); const c=await login(3);
    const repository=new SupabaseActionRepository(a);
    const action=(await repository.listActions(selector(1)))[0]; actionId=action.id; cycleId=action.cycleId;
    const command={selector:selector(2),actionId,cycleId,expectedVersion:2};
    expect(action.canStart).toBe(false);
    expect((await new SupabaseActionRepository(b).listActions(selector(2)))[0].canStart).toBe(true);
    for(const [client,selection] of [[a,selector(1)],[c,selector(3)],[a,selector(2)]] as const)
      await expect(new SupabaseActionRepository(client).startAction({...command,selector:selection},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    await expect(new SupabaseActionRepository(b).startAction({...command,expectedVersion:1},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(new SupabaseActionRepository(b).startAction({...command,cycleId:crypto.randomUUID()},crypto.randomUUID())).rejects.toMatchObject({safeCode:'NOT_FOUND_OR_NOT_AUTHORIZED'});
    const unaccepted=await repository.createAssignedAction({selector:selector(1),sourceVersionId:action.sourceVersionId,assigneeIdentityId:selector(2).identityId,
      assigneeMembershipId:action.assigneeMembershipId,title:'Unaccepted start denied',reason:'Synthetic verification',dueAt:null},crypto.randomUUID());
    await expect(new SupabaseActionRepository(b).startAction({...command,actionId:unaccepted.id,cycleId:unaccepted.cycleId},crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    for(const client of [a,b,c]) await client.auth.signOut();
  });
  it('same-key concurrency returns one server start; other keys and changed payload conflict',async()=>{
    const b=await login(2); const repository=new SupabaseActionRepository(b);
    const command={selector:selector(2),actionId,cycleId,expectedVersion:2}; const key=crypto.randomUUID(); const before=Date.now();
    const results=await Promise.all([repository.startAction(command,key),repository.startAction(command,key)]);
    expect(results[0]).toEqual(results[1]); expect(await repository.startAction(command,key)).toEqual(results[0]); startedAt=results[0].startedAt;
    expect(results[0]).toMatchObject({startedByIdentityId:selector(2).identityId,startedByMembershipId:'b6000000-0000-4000-8000-000000000002',rowVersion:3});
    expect(Date.parse(startedAt)).toBeGreaterThanOrEqual(before-1000); expect(Date.parse(startedAt)).toBeLessThanOrEqual(Date.now()+1000);
    await expect(repository.startAction(command,crypto.randomUUID())).rejects.toMatchObject({safeCode:'CONFLICT'});
    await expect(repository.startAction({...command,expectedVersion:3},key)).rejects.toMatchObject({safeCode:'CONFLICT'});
    expect((await b.from('winwin_action_starts').select('*')).error).not.toBeNull();
    expect((await b.from('winwin_action_start_receipts').insert({operation_key:crypto.randomUUID()})).error).not.toBeNull();
    await b.auth.signOut();
  });
  it('new authorized sessions see durable IN_PROGRESS and both historical times; C cannot read',async()=>{
    for(const n of [1,2]) {
      const client=await login(n); const row=(await new SupabaseActionRepository(client).listActions(selector(n))).find(x=>x.id===actionId)!;
      expect(row).toMatchObject({state:'IN_PROGRESS',startedAt,rowVersion:3,canAccept:false,canStart:false,startedByIdentityId:selector(2).identityId});
      expect(row.acceptedAt).not.toBeNull(); expect(Date.parse(startedAt)).toBeGreaterThanOrEqual(Date.parse(row.acceptedAt!));
      await client.auth.signOut();
    }
    const c=await login(3); expect(await new SupabaseActionRepository(c).listActions(selector(3))).toEqual([]); await c.auth.signOut();
  });
  it('different concurrent operation keys have one winner',async()=>{
    const b=await login(2); const repository=new SupabaseActionRepository(b);
    const row=(await repository.listActions(selector(2))).find(x=>x.title==='Concurrent acceptance keys')!;
    const command={selector:selector(2),actionId:row.id,cycleId:row.cycleId,expectedVersion:2};
    const results=await Promise.allSettled([repository.startAction(command,crypto.randomUUID()),repository.startAction(command,crypto.randomUUID())]);
    expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1); expect(results.find(x=>x.status==='rejected')).toMatchObject({reason:{safeCode:'CONFLICT'}});
    await b.auth.signOut();
  });
});
