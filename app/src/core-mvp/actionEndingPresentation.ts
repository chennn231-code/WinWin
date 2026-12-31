import type {History} from './collaboration';
export function cycleParticipantLabel(cycle?:Pick<History,'accepted_at'>) { return cycle?.accepted_at?'接手者':'受邀者'; }
export function cycleEndLabel(reason:string|null) {
 if(reason==='DECLINED')return '這次沒辦法';
 if(reason==='WITHDRAWN')return '邀請已收回';
 if(reason==='AUTHORITY_ENDED')return '有效授權已失效';
 if(reason==='ACCESS_REVOKED')return '協作權限已撤銷';
 return '原責任已結束';
}
