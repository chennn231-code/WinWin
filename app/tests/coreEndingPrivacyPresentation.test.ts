import {expect,it,vi} from 'vitest';
vi.mock('../src/lib/supabase',()=>({supabase:{}}));
import {cycleParticipantLabel,cycleEndLabel} from '../src/core-mvp/actionEndingPresentation';
import {commandIdentityPayload} from '../src/core-mvp/collaboration';
it('never calls an unaccepted declined or withdrawn participant a person who took responsibility',()=>{
 expect(cycleParticipantLabel({accepted_at:null})).toBe('受邀者');expect(cycleParticipantLabel()).toBe('受邀者');
 expect(cycleParticipantLabel({accepted_at:'2099-01-01T00:00:00Z'})).toBe('接手者');
 expect(cycleEndLabel('DECLINED')).toBe('這次沒辦法');expect(cycleEndLabel('WITHDRAWN')).toBe('邀請已收回');
});
it('omits reason text from persisted operation identification without changing the RPC payload',()=>{
 const payload={case_id:'case',action_id:'action',cycle_id:'cycle',expected_version:1,reason:'只可放私有區的合成原因'};
 const identification=commandIdentityPayload('action_withdraw',payload);
 expect(identification).toEqual({case_id:'case',action_id:'action',cycle_id:'cycle',expected_version:1});
 expect(JSON.stringify(identification)).not.toContain('reason');expect(payload.reason).toBe('只可放私有區的合成原因');
});
