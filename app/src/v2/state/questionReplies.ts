import type { PrototypeState, TimelineEntry, PrototypeQuestion } from '../types/prototype';
import { currentActorGrantPaths, prototypePathCanViewScope, sameParticipant, nextDemoActivitySequence } from './prototypeState';
import { demoAuthorizationNow } from '../data/demoClock';

export const QUESTION_REPLY_CHOICES = ['目前知道的是：', '這件事需要再確認'] as const;
export function validQuestionReply(text: string): boolean {
  const content = text.trim();
  return content.length > 0 && content.length <= 300 && content !== QUESTION_REPLY_CHOICES[0];
}

function exactSource(state: PrototypeState, questionId: string) {
  const questions = state.questions.filter(q => q.id === questionId);
  if (questions.length !== 1) return null;
  const question = questions[0];
  const sources = state.timeline.filter(t => t.id === question.sourceTimelineEntryId);
  if (sources.length !== 1 || sources[0].caseId !== question.caseId || sources[0].kind === 'ANSWER') return null;
  return { question, source: sources[0] };
}
function readPaths(state: PrototypeState, questionId: string) {
  const found = exactSource(state, questionId);
  return found ? currentActorGrantPaths(state, found.question.caseId).filter(path => prototypePathCanViewScope(path, found.source.sharingScope, found.source.author, found.source.participantRefs)) : [];
}
export function prototypeActorCanViewAnswerEntry(state: PrototypeState, entry: TimelineEntry): boolean {
  if (entry.kind !== 'ANSWER' || !entry.answersQuestionId) return false;
  const found = exactSource(state, entry.answersQuestionId);
  if (!found || entry.caseId !== found.question.caseId) return false;
  return readPaths(state, found.question.id).some(path => prototypePathCanViewScope(path, entry.sharingScope, entry.author, entry.participantRefs));
}
export function visibleQuestionAnswers(state: PrototypeState, question: PrototypeQuestion) {
  return state.timeline.filter(entry => entry.answersQuestionId === question.id && prototypeActorCanViewAnswerEntry(state, entry)).sort((a,b) => a.activitySequence-b.activitySequence);
}
export function questionReplyContext(state: PrototypeState, questionId: string): string | null {
  const found = exactSource(state, questionId);
  if (!found || !readPaths(state, questionId).length) return null;
  const { source, question } = found;
  return JSON.stringify([state.currentAccountId, state.demoActorSelections[question.caseId]?.participant, question.caseId, question.id, question.author, source.id, source.version, source.sharingScope, source.author, source.participantRefs ?? [], currentActorGrantPaths(state, question.caseId).map(p => [p.grant.id, p.grant.purpose, p.grant.capabilities, p.grant.sharingScopes])]);
}
export function canAnswerQuestion(state: PrototypeState, questionId: string): boolean {
  const found = exactSource(state, questionId);
  if (!found || found.question.status === 'RESOLVED') return false;
  const paths = readPaths(state, questionId).filter(path => path.grant.capabilities.includes('QUESTION_ANSWER') && !sameParticipant(found.question.author, {identityId:path.identity.id,membershipId:path.membership.id}));
  return paths.length === 1;
}
export function answerQuestion(state: PrototypeState, questionId: string, text: string, context: string): PrototypeState {
  if (!context || context !== questionReplyContext(state, questionId) || !canAnswerQuestion(state, questionId)) return state;
  const content = text.trim();
  if (!validQuestionReply(content)) return state;
  const { question, source } = exactSource(state, questionId)!;
  const path = readPaths(state, questionId).find(p => p.grant.capabilities.includes('QUESTION_ANSWER'))!;
  const participants = [source.author, ...(source.participantRefs ?? [])].filter((p,i,all) => all.findIndex(other => sameParticipant(p,other)) === i);
  const sequence = nextDemoActivitySequence(state, question.caseId);
  const now = demoAuthorizationNow().toISOString();
  const entry: TimelineEntry = {
    id: `demo-answer-${question.caseId}-${sequence}`, caseId: question.caseId, kind: 'ANSWER', answersQuestionId: questionId,
    summary: content, occurredAt: now, recordedAt: now, author: {identityId:path.identity.id,membershipId:path.membership.id}, authorDisplayRole:path.grant.actingRole,
    source:'問題回覆', sharingScope:source.sharingScope, participantRefs:participants, participantDisplayRoles:source.participantDisplayRoles,
    activitySequence:sequence, version:1, hasUpdatedVersion:false, isCurrentVersion:true
  };
  return { ...state, timeline:[entry,...state.timeline], questions:state.questions.map(q => q.id === questionId ? {...q,status:'ANSWERED'} : q), successMessage:'回覆已送出，問題仍待確認', successActionId:undefined };
}
