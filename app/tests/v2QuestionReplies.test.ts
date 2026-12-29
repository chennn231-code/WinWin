import { describe, expect, it } from 'vitest';
import { createInitialPrototypeState, selectDemoActor, resolveQuestion } from '../src/v2/state/prototypeState';
import { answerQuestion, canAnswerQuestion, questionReplyContext, visibleQuestionAnswers } from '../src/v2/state/questionReplies';
import { caseActivityForCurrentActor, visibleTimelineForCurrentActor, visibleQuestionsForCurrentActor } from '../src/v2/state/caseCollaborationSelectors';
import type { PrototypeState } from '../src/v2/types/prototype';
const nurse={identityId:'demo-identity-nurse',membershipId:'demo-membership-nurse'};
const family={identityId:'demo-identity-family',membershipId:'demo-membership-family'};
const worker={identityId:'demo-identity-day-care',membershipId:'demo-membership-day-care'};
const asNurse=(s=createInitialPrototypeState())=>selectDemoActor(s,'demo-case',nurse,'NURSE');
const send=(s:PrototypeState,text='合成回覆')=>answerQuestion(s,'skin-question',text,questionReplyContext(s,'skin-question') ?? '');
describe('voluntary question replies are explicit operations on the same readable source path',()=>{
 it('appends two replies without overwriting, resolving or creating any work',()=>{
  let s=asNurse();const actions=structuredClone(s.actions),before=s.timeline.length;
  s=send(s,' 第一則 ');s=send(s,'第二則');
  expect(s.timeline).toHaveLength(before+2);expect(s.timeline[0].summary).toBe('第二則');expect(s.timeline[1].summary).toBe('第一則');
  expect(s.questions.find(q=>q.id==='skin-question')?.status).toBe('ANSWERED');expect(s.actions).toEqual(actions);
  expect(s.timeline[0].author).toEqual(nurse);expect(s.timeline[0].answersQuestionId).toBe('skin-question');
 });
 it('lets the original author read a direct reply even if omitted from the source participant list, excluding third parties',()=>{
  let s=asNurse();s.timeline.find(t=>t.id==='question-skin')!.participantRefs=[nurse];s=send(s);
  const id=s.timeline[0].id;
  s=selectDemoActor(s,'demo-case',family,'FAMILY');expect(visibleTimelineForCurrentActor(s,'demo-case').some(e=>e.id===id)).toBe(true);
  expect(caseActivityForCurrentActor(s,'demo-case').some(e=>e.sourceId===id)).toBe(true);
  s=selectDemoActor(s,'demo-case',worker,'DAY_CARE');expect(visibleTimelineForCurrentActor(s,'demo-case').some(e=>e.id===id)).toBe(false);
  expect(caseActivityForCurrentActor(s,'demo-case').some(e=>e.sourceId===id)).toBe(false);
 });
 it.each(['FAMILY_ONLY','AUTHOR_ONLY'] as const)('hides %s question and replies from professionals across both activity projections',scope=>{
  let s=send(asNurse());const id=s.timeline[0].id;s.timeline.find(t=>t.id==='question-skin')!.sharingScope=scope;
  expect(visibleQuestionsForCurrentActor(s,'demo-case').some(q=>q.id==='skin-question')).toBe(false);
  expect(visibleQuestionAnswers(s,s.questions[0])).toEqual([]);
  expect(visibleTimelineForCurrentActor(s,'demo-case').some(e=>e.id===id)).toBe(false);
  expect(caseActivityForCurrentActor(s,'demo-case').some(e=>e.sourceId===id)).toBe(false);
 });
 it.each(['missing-question','duplicate-question','cross-case','missing-link','missing-source','duplicate-source'] as const)('fails closed for %s answer provenance',mode=>{
  const s=send(asNurse()),id=s.timeline[0].id;
  if(mode==='missing-question')s.questions=s.questions.filter(q=>q.id!=='skin-question');
  if(mode==='duplicate-question')s.questions.push(structuredClone(s.questions[0]));
  if(mode==='cross-case')s.timeline[0].caseId='sun-case';
  if(mode==='missing-link')s.timeline[0].answersQuestionId=undefined;
  if(mode==='missing-source')s.timeline=s.timeline.filter(t=>t.id!=='question-skin');
  if(mode==='duplicate-source')s.timeline.push(structuredClone(s.timeline.find(t=>t.id==='question-skin')!));
  expect(visibleTimelineForCurrentActor(s,'demo-case').some(e=>e.id===id)).toBe(false);
  expect(caseActivityForCurrentActor(s,'demo-case').some(e=>e.sourceId===id)).toBe(false);
 });
 it('does not combine read-only and answer-only grants or use a role name as authority',()=>{
  const s=asNurse(),g=s.roleGrants.find(g=>g.membershipId===nurse.membershipId)!;
  s.roleGrants.push({...structuredClone(g),id:'answer-only',capabilities:['QUESTION_ANSWER']});g.capabilities=g.capabilities.filter(c=>c!=='QUESTION_ANSWER');
  expect(canAnswerQuestion(s,'skin-question')).toBe(false);expect(send(s)).toBe(s);
 });
 it('requires one path to read both the reply and its current question source',()=>{
  const s=send(asNurse()),g=s.roleGrants.find(g=>g.membershipId===nurse.membershipId)!;
  s.timeline.find(t=>t.id==='question-skin')!.sharingScope='SHARED_CARE';
  s.roleGrants.push({...structuredClone(g),id:'other-scope',sharingScopes:['SHARED_CARE']});g.sharingScopes=['DIRECT_PARTICIPANTS'];
  expect(visibleTimelineForCurrentActor(s,'demo-case').some(t=>t.id===s.timeline[0].id)).toBe(false);
  expect(caseActivityForCurrentActor(s,'demo-case').some(t=>t.sourceId===s.timeline[0].id)).toBe(false);
 });
 it.each(['','   ','x'.repeat(301),' 目前知道的是： '])('rejects invalid reply content without state changes',text=>{const s=asNurse();expect(send(s,text)).toBe(s);});
 it('does not allow the question author, a different actor, or a revoked member to reply',()=>{
  const s=asNurse(),context=questionReplyContext(s,'skin-question')!;
  const f=selectDemoActor(s,'demo-case',family,'FAMILY');expect(canAnswerQuestion(f,'skin-question')).toBe(false);expect(send(f)).toBe(f);
  s.memberships.find(m=>m.id===nurse.membershipId)!.status='REVOKED';expect(send(s)).toBe(s);
 });
 it('rejects stale source sharing or identity context but preserves context on an ordinary answer',()=>{
  const s=asNurse(),ctx=questionReplyContext(s,'skin-question')!;const next=send(s);
  expect(questionReplyContext(next,'skin-question')).toBe(ctx);
  s.timeline.find(t=>t.id==='question-skin')!.participantRefs=[family];expect(answerQuestion(s,'skin-question','內容',ctx)).toBe(s);
  const f=selectDemoActor(next,'demo-case',family,'FAMILY');expect(answerQuestion(f,'skin-question','內容',ctx)).toBe(f);
 });
 it('does not answer or resolve again after resolution, retaining all prior state including feedback',()=>{
  let s=selectDemoActor(send(asNurse()),'demo-case',family,'FAMILY');s=resolveQuestion(s,'skin-question');
  expect(resolveQuestion(s,'skin-question')).toBe(s);
  s=asNurse(s);expect(send(s)).toBe(s);
 });
});
