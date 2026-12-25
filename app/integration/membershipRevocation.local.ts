import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseActionRepository } from '../src/slice1c/supabaseActionRepository';
import { SupabaseActionReassignmentRepository } from '../src/slice1h/supabaseActionReassignmentRepository';
import type { AssignedAction } from '../src/slice1c/contracts';
declare const process: { env: Record<string,string | undefined> };
const caseId='a5000000-0000-4000-8000-000000000001';
const target=process.env.MEMBERSHIP_REVOCATION_TARGET!;
const pending=process.env.MEMBERSHIP_REVOCATION_PENDING!;
type Label='a'|'b'|'c'|'d';
const selector=(label:Label)=>({identityId:`b2000000-0000-4000-8000-00000000000${{a:1,b:2,c:3,d:4}[label]}`,caseId});
const client=()=>createClient(process.env.SLICE1B_SUPABASE_URL!,process.env.SLICE1B_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
async function login(label:Label) {
  const value=client(); expect((await value.auth.signInWithPassword({email:`slice1b-${label}@example.invalid`,password:process.env.SLICE1B_PASSWORD!})).error).toBeNull(); return value;
}
const args=(label:Label,key=crypto.randomUUID(),membership=target)=>({p_selected_identity_id:selector(label).identityId,p_case_id:caseId,p_membership_id:membership,p_idempotency_key:key});
describe.sequential('real Membership issuer revocation and responsibility closure',()=>{
  const key=crypto.randomUUID(); let baseline:AssignedAction[]=[]; let result:Record<string,unknown>;
  it('authenticated nonissuer with REVOKE authority, target, cross-Case C, spoofed account and legacy unknown issuer all deny',async()=>{
    const a=await login('a'),b=await login('b'),c=await login('c'),d=await login('d');
    for(const [value,input] of [[b,args('b')],[d,args('d')],[c,args('c')],[b,args('a')],
      [a,args('a',crypto.randomUUID(),'a6000000-0000-4000-8000-000000000002')],
      [a,{...args('a'),p_case_id:'b5000000-0000-4000-8000-000000000001'}]] as const)
      expect((await value.rpc('winwin_revoke_membership',input)).error?.message).toBe('WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED');
    expect((await client().rpc('winwin_revoke_membership',args('a'))).error).not.toBeNull();
    baseline=await new SupabaseActionRepository(a).listActions(selector('a'));
    expect(baseline).toHaveLength(7);
    for(const value of [a,b,c,d]) await value.auth.signOut();
  });
  it('public clients cannot forge provenance or directly mutate Membership or responsibility authority',async()=>{
    const a=await login('a');
    for(const table of ['winwin_case_memberships','winwin_membership_lifecycle_events','winwin_membership_issuances',
      'winwin_membership_revocations','winwin_membership_revocation_receipts','winwin_responsibility_cycles','winwin_responsibility_cycle_ends'])
      expect((await a.from(table).select('*')).error).not.toBeNull();
    expect((await a.from('winwin_case_memberships').update({valid_until:new Date().toISOString()}).eq('membership_id',target)).error).not.toBeNull();
    expect((await a.from('winwin_membership_issuances').update({issued_by_identity_id:selector('b').identityId}).eq('membership_id',target)).error).not.toBeNull();
    expect((await a.from('winwin_responsibility_cycles').update({ended_at:new Date().toISOString()}).eq('assignee_membership_id',target)).error).not.toBeNull();
    expect((await a.rpc('winwin_revoke_membership',{...args('a'),p_revoked_at:new Date().toISOString()})).error).not.toBeNull();
    await a.auth.signOut();
  });
  it('concurrent same-key revokes and fresh-session retry return one server revocation with exactly three closures',async()=>{
    const a=await login('a'),second=await login('a'),before=Date.now();
    const responses=await Promise.all([a.rpc('winwin_revoke_membership',args('a',key)),second.rpc('winwin_revoke_membership',args('a',key))]);
    for(const response of responses) expect(response.error).toBeNull();
    expect(responses[0].data).toEqual(responses[1].data); result=responses[0].data[0];
    expect(result).toMatchObject({membership_id:target,ended_cycle_count:3});
    expect(Date.parse(String(result.revoked_at))).toBeGreaterThanOrEqual(before-1000);
    expect(Date.parse(String(result.revoked_at))).toBeLessThanOrEqual(Date.now()+1000);
    for(const value of [a,second]) await value.auth.signOut();
    const fresh=await login('a');
    expect((await fresh.rpc('winwin_revoke_membership',args('a',key))).data?.[0]).toEqual(result);
    expect((await fresh.rpc('winwin_revoke_membership',args('a'))).error?.message).toBe('WINWIN_CONFLICT');
    expect((await fresh.rpc('winwin_revoke_membership',args('a',key,pending))).error?.message).toBe('WINWIN_CONFLICT');
    await fresh.auth.signOut();
  });
  it('fresh A/B readers see ended stages without attribution changes; completion, pre-ended and unrelated histories remain exact; D/C lose read',async()=>{
    for(const label of ['a','b'] as const) {
      const value=await login(label); const rows=await new SupabaseActionRepository(value).listActions(selector(label));
      expect(rows).toHaveLength(baseline.length);
      for(const old of baseline) {
        const current=rows.find(row=>row.id===old.id)!;
        if(['assigned','accepted','started'].some(stage=>old.title===`Membership test ${stage}`))
          expect(current).toMatchObject({state:'NEEDS_REASSIGNMENT',rowVersion:old.rowVersion,canAccept:false,canStart:false,canComplete:false,
            cycleId:old.cycleId,assigneeIdentityId:old.assigneeIdentityId,assigneeMembershipId:old.assigneeMembershipId,
            assignedAt:old.assignedAt,acceptedAt:old.acceptedAt,startedAt:old.startedAt,completedAt:null});
        else expect({...current,canAccept:old.canAccept,canStart:old.canStart,canComplete:old.canComplete}).toEqual(old);
        const history=await new SupabaseActionReassignmentRepository(value).listHistory(selector(label),old.id);
        expect(history).toHaveLength(1); expect(history[0].assigneeMembershipId).toBe(old.assigneeMembershipId);
        if(old.title==='Membership test started') expect(history[0]).toMatchObject({endedAt:result.revoked_at,endReason:'ACCESS_REVOKED',startedAt:old.startedAt});
      }
      await value.auth.signOut();
    }
    for(const label of ['c','d'] as const) {
      const value=await login(label); expect(await new SupabaseActionRepository(value).listActions(selector(label))).toEqual([]); await value.auth.signOut();
    }
  });
  it('WAITING_START revoke with trusted provenance is a zero-closure lifecycle transition, not activation',async()=>{
    const a=await login('a'),pendingKey=crypto.randomUUID();
    const response=await a.rpc('winwin_revoke_membership',args('a',pendingKey,pending));
    expect(response.error).toBeNull(); expect(response.data[0]).toMatchObject({membership_id:pending,ended_cycle_count:0});
    expect((await a.rpc('winwin_revoke_membership',args('a',pendingKey,pending))).data).toEqual(response.data);
    expect((await a.rpc('winwin_revoke_membership',args('a',crypto.randomUUID(),pending))).error?.message).toBe('WINWIN_CONFLICT');
    await a.auth.signOut();
  });
});
