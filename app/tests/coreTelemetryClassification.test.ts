import {beforeEach,it,expect,vi} from 'vitest';
import {coreRpc} from '../src/core-mvp/collaboration';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/lib/supabase',()=>({supabase:{rpc:mocks.rpc}}));
beforeEach(()=>{
 mocks.rpc.mockReset();
 mocks.rpc.mockImplementation(name=>({abortSignal:()=>Promise.resolve({data:null,error:name==='winwin_report_client_error'?null:{message:'temporary server failure'}})}));
});
it.each([
 ['winwin_core_case','case'],['winwin_core_case_details','case'],['winwin_list_action_assignees','case'],
 ['winwin_core_command','mutation'],['winwin_care_facts_command','mutation'],['winwin_close_unavailable_responsibilities','mutation'],
 ['winwin_propose_invitation_v3','mutation'],['winwin_accept_invitation_v3','mutation'],['winwin_withdraw_invitation_v3','mutation'],['winwin_reply_to_question','mutation'],['winwin_list_question_replies','case'],['winwin_list_sent_invitations_v3','case'],
 ['winwin_core_workspace','workspace']
])('classifies %s without transmitting case or care payload',async(name,area)=>{
 await expect(coreRpc(name,{private_care_text:'must not be sent in telemetry'})).rejects.toThrow('UNAVAILABLE');
 const call=mocks.rpc.mock.calls.find(([rpcName])=>rpcName==='winwin_report_client_error')!;
 expect(call[1]).toEqual({p_event_id:expect.any(String),p_area:area,p_code:'SERVER'});
 expect(JSON.stringify(call[1])).not.toContain('private_care_text');
});
