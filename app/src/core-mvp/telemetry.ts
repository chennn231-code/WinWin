import { supabase } from '../lib/supabase';
let last=0;
export function recordClientFault(area:'workspace'|'case'|'mutation'|'runtime',code:'NETWORK'|'TIMEOUT'|'SERVER'|'INVALID_RESPONSE'|'RENDER') {
 if(Date.now()-last<1000)return;last=Date.now();
 // No exception text, URL, email, credential, case ID or care payload is transmitted.
 void supabase.rpc('winwin_report_client_error',{p_event_id:crypto.randomUUID(),p_area:area,p_code:code}).abortSignal(AbortSignal.timeout(3000)).then(()=>{});
}
