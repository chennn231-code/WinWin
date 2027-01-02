import type { NewUpdateInput, PrototypeCareActivityCategory, PrototypeRecurrence, PrototypeResponsibilityKind } from '../types/prototype';

export interface QuickEntryPreset {
  id:string;
  label:string;
  content:string;
  kind:NewUpdateInput['kind'];
  assistance?:{responsibilityKind:PrototypeResponsibilityKind;activityCategory:PrototypeCareActivityCategory;recurrence:PrototypeRecurrence};
}
export const QUICK_ENTRY_PRESETS: Record<'record'|'question'|'help',QuickEntryPreset[]> = {
  record:[
    {id:'arrangement',label:'照顧安排有調整',kind:'ARRANGEMENT',content:'安排有調整：'},
    {id:'change',label:'近況需要留意',kind:'OBSERVATION',content:'今天的變化：'},
    {id:'handoff',label:'補充交接事項',kind:'ARRANGEMENT',content:'交接時請留意：'}
  ],
  question:[
    {id:'meal-question',label:'確認用餐安排',kind:'QUESTION',content:'想確認這次用餐由誰準備，以及需要哪些協助？'},
    {id:'transport-question',label:'確認接送安排',kind:'QUESTION',content:'想確認接送時間與陪同安排。'},
    {id:'status-question',label:'詢問照顧近況',kind:'QUESTION',content:'想了解最近的照顧近況，以及需要留意的事。'}
  ],
  help:[
    {id:'meal-help',label:'單次餐點協調',kind:'ARRANGEMENT',content:'請協助聯絡並確認這次的餐點安排。',assistance:{responsibilityKind:'COORDINATION',activityCategory:'MEALS',recurrence:'ONE_TIME'}},
    {id:'outing-help',label:'單次外出陪同',kind:'ARRANGEMENT',content:'請協助這次外出的陪同安排。',assistance:{responsibilityKind:'CARE_EXECUTION',activityCategory:'OUTING_TRANSPORT',recurrence:'ONE_TIME'}},
    {id:'company-help',label:'每天陪伴',kind:'ARRANGEMENT',content:'希望有人協助每天的陪伴安排。',assistance:{responsibilityKind:'CARE_EXECUTION',activityCategory:'COMPANIONSHIP',recurrence:'DAILY'}}
  ]
};

/** An explicit choice fills routine fields; authority, recipients and custom text stay untouched. */
export function applyQuickEntryPreset(current:NewUpdateInput,preset:QuickEntryPreset):NewUpdateInput {
  const reusableContent=current.content.trim()==='' || Object.values(QUICK_ENTRY_PRESETS).flat().some(item=>item.content===current.content);
  return {...current,kind:preset.kind,content:reusableContent?preset.content:current.content,
    ...(preset.assistance ? {needsAction:true,responsibilityKind:preset.assistance.responsibilityKind,activityCategory:preset.assistance.activityCategory,
      temporalPattern:preset.assistance.recurrence==='DAILY' ? {recurrence:'DAILY' as const} : {recurrence:'ONE_TIME' as const,date:current.temporalPattern?.recurrence==='ONE_TIME'&&current.temporalPattern.date ? current.temporalPattern.date : (current.dueAt?.slice(0,10) || current.occurredDate)}}
    : {})};
}

export const incompleteRecordPreset=(body:string)=>QUICK_ENTRY_PRESETS.record.some(p=>p.content===body.trim());
