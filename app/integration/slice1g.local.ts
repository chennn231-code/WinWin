import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
const caseId='b5000000-0000-4000-8000-000000000001';
const grantId='e8000000-0000-4000-8000-000000000001';
const selector=(n:number)=>({identityId:`b2000000-0000-4000-8000-00000000000${n}`,caseId});
async function login(n:number) {
  const client=createClient(process.env.SLICE1B_SUPABASE_URL!,process.env.SLICE1B_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
  expect((await client.auth.signInWithPassword({email:`slice1b-${['a','b','c'][n-1]}@example.invalid`,password:process.env.SLICE1B_PASSWORD!})).error).toBeNull();
  return client;
}
const args=(n:number,key=crypto.randomUUID(),target=grantId)=>({p_selected_identity_id:selector(n).identityId,p_case_id:caseId,p_grant_id:target,p_idempotency_key:key});
describe.sequential('real issuer Grant revocation',()=>{
  const cycleIds:string[]=[];
  const key=crypto.randomUUID();
  let result:Record<string,unknown>;
  it('A prepares all responsibility stages; B/C/spoofed Identity cannot revoke; null issuer fails closed',async()=>{
    const a=await login(1),b=await login(2),c=await login(3);
    for(const [client,input] of [[b,args(2)],[c,args(3)],[b,args(1)],[a,args(1,crypto.randomUUID(),'b8000000-0000-4000-8000-000000000001')]] as const)
      expect((await client.rpc('winwin_revoke_grant',input)).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    const ar=new SupabaseActionRepository(a),br=new SupabaseActionRepository(b);
    const source=(await ar.listActions(selector(1)))[0];
    for(let stage=0;stage<4;stage++) {
      const created=await ar.createAssignedAction({selector:selector(1),sourceVersionId:source.sourceVersionId,
        assigneeIdentityId:selector(2).identityId,assigneeMembershipId:'b6000000-0000-4000-8000-000000000002',title:`Revocation stage ${stage}`,reason:'Synthetic verification',dueAt:null},crypto.randomUUID());
      cycleIds.push(created.cycleId);
      const command={selector:selector(2),actionId:created.id,cycleId:created.cycleId,expectedVersion:1};
      if(stage>=1) await br.acceptAction(command,crypto.randomUUID());
      if(stage>=2) await br.startAction({...command,expectedVersion:2},crypto.randomUUID());
      if(stage>=3) await br.completeAction({...command,expectedVersion:3},crypto.randomUUID());
    }
    for(const client of [a,b,c]) await client.auth.signOut();
  });
  it('same-key concurrent requests and retries return one durable revocation; other keys conflict',async()=>{
    const a=await login(1); const before=Date.now();
    const responses=await Promise.all([a.rpc('winwin_revoke_grant',args(1,key)),a.rpc('winwin_revoke_grant',args(1,key))]);
    for(const response of responses) expect(response.error).toBeNull();
    expect(responses[0].data).toEqual(responses[1].data);
    result=responses[0].data[0];
    const retry=await a.rpc('winwin_revoke_grant',args(1,key)); expect(retry.error).toBeNull(); expect(retry.data).toEqual(responses[0].data);
    expect(result.grant_id).toBe(grantId); expect(Number(result.ended_cycle_count)).toBeGreaterThanOrEqual(3);
    expect(Date.parse(String(result.revoked_at))).toBeGreaterThanOrEqual(before-1000); expect(Date.parse(String(result.revoked_at))).toBeLessThanOrEqual(Date.now()+1000);
    expect((await a.rpc('winwin_revoke_grant',args(1))).error?.message).toBe('WINWIN_CONFLICT');
    for(const table of ['winwin_grant_revocations','winwin_responsibility_cycle_ends','winwin_grant_revocation_receipts'])
      expect((await a.from(table).select('*')).error).not.toBeNull();
    await a.auth.signOut();
  });
  it('fresh authorized session sees gaps and preserved completion; revoked B and unrelated C cannot read',async()=>{
    const a=await login(1); const rows=await new SupabaseActionRepository(a).listActions(selector(1));
    for(let stage=0;stage<4;stage++) {
      const row=rows.find(x=>x.cycleId===cycleIds[stage])!;
      expect(row).toMatchObject({state:stage===3?'COMPLETED':'NEEDS_REASSIGNMENT',rowVersion:stage+1,canAccept:false,canStart:false,canComplete:false,assigneeIdentityId:selector(2).identityId});
      expect(row.acceptedAt!==null).toBe(stage>=1); expect(row.startedAt!==null).toBe(stage>=2); expect(row.completedAt!==null).toBe(stage>=3);
    }
    expect((await a.rpc('winwin_revoke_grant',args(1,key))).data?.[0]).toEqual(result);
    for(const n of [2,3]) { const client=await login(n); expect(await new SupabaseActionRepository(client).listActions(selector(n))).toEqual([]); await client.auth.signOut(); }
    await a.auth.signOut();
  });
});
