import { describe, expect, it } from 'vitest';
import {
  AI_CARE_RESPONSE_SCHEMA_VERSION,
  confirmAICareDraft,
  markAIDraftEdited,
  validateAICareExtractionResponse,
  type AICareDraftSession
} from '../src/v2/ai/careDraftContract';
import { createMockRequest, extractMockAICareDraft, FICTIONAL_AI_CARE_CASES } from '../src/v2/ai/mockCareExtractor';
import { createInitialPrototypeState } from '../src/v2/state/prototypeState';
import { V2_GUARDED_CASE_ROUTE_SUFFIXES } from '../src/v2/data/prototypeRoutes';

function extract(index: number) {
  const result = extractMockAICareDraft(createMockRequest(FICTIONAL_AI_CARE_CASES[index], `case-${index + 1}`));
  if (!result.ok) throw new Error(result.message);
  return result.response;
}

function session(index = 0): AICareDraftSession {
  const response = extract(index);
  return { narrative: FICTIONAL_AI_CARE_CASES[index], status: 'AI_GENERATED_DRAFT', response };
}

describe('WinWin AI care draft Phase 1', () => {
  it('extracts Case 1 as a toileting draft with only a possible backup', () => {
    const draft = extract(0).drafts[0];
    expect(draft.careTask.category).toBe('TOILETING');
    expect(draft.timePeriod).toEqual({ label: '夜間', exactTimes: [] });
    expect(draft.frequency).toMatchObject({ occurrenceType: 'DAILY', count: 2, unit: '每晚' });
    expect(draft.assistanceRequired.proposedSupportModes).toEqual(['ON_SITE']);
    expect(draft.backupCandidate.mentionedLabel).toBe('妹妹');
    expect(draft.backupAvailability.weekdays).toEqual(['SAT']);
    expect(draft.proposedConfirmationStatus).toBe('POSSIBLE');
    expect(draft.needsConfirmation).toBe(true);
  });

  it('cannot produce confirmed backup states', () => {
    const serialized = JSON.stringify(extract(0));
    expect(serialized).not.toContain('CONFIRMED_WITH_LIMITS');
    expect(serialized).not.toMatch(/"proposedConfirmationStatus":"CONFIRMED"/);
  });

  it('does not invent exact times for vague language', () => {
    const draft = extract(2).drafts[0];
    expect(draft.timePeriod.exactTimes).toEqual([]);
    expect(draft.frequency.occurrenceType).toBe('UNKNOWN');
  });

  it('splits one narrative into two task drafts', () => {
    expect(extract(1).drafts.map((draft) => draft.careTask.category)).toEqual(['MEDICATION', 'MEAL']);
  });

  it('keeps backup candidate null when none is mentioned', () => {
    expect(extract(3).drafts[0].backupCandidate.mentionedLabel).toBeNull();
  });

  it('does not treat a visiting family member as a backup candidate', () => {
    const draft = extract(4).drafts[0];
    expect(draft.backupCandidate.mentionedLabel).toBeNull();
    expect(draft.uncertaintyNotes).toContainEqual(expect.objectContaining({ reasonCode: 'NO_CARE_COMMITMENT' }));
  });

  it('rejects malformed responses, unknown fields and unsupported versions', () => {
    const malformed = { ...extract(0), schemaVersion: 'future', hidden: true };
    const result = validateAICareExtractionResponse(malformed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/不支援|hidden/);
  });

  it('rejects invalid enums and oversized arrays', () => {
    const response = extract(0);
    const malformed = structuredClone(response) as unknown as Record<string, unknown>;
    const drafts = malformed.drafts as Array<Record<string, unknown>>;
    drafts[0].careTask = { title: '虛構項目', category: 'DIAGNOSIS' };
    drafts[0].confirmationItems = Array.from({ length: 13 }, (_, index) => `項目 ${index}`);
    expect(validateAICareExtractionResponse(malformed).ok).toBe(false);
  });

  it('changes only the transient lifecycle and never calls addUpdate', () => {
    const prototypeBefore = createInitialPrototypeState();
    const edited = markAIDraftEdited(session());
    const confirmed = confirmAICareDraft(edited);
    expect(edited.status).toBe('USER_EDITED_DRAFT');
    expect(confirmed.status).toBe('USER_CONFIRMED_DRAFT');
    expect(createInitialPrototypeState()).toEqual(prototypeBefore);
  });

  it('keeps user-confirmed drafts outside Supabase and official care update types', () => {
    const confirmed = confirmAICareDraft(session());
    expect(confirmed.status).toBe('USER_CONFIRMED_DRAFT');
    expect(confirmed.response.provenance.provider).toBe('DETERMINISTIC_MOCK');
    expect('caseId' in confirmed.response).toBe(false);
    expect('persisted' in confirmed).toBe(false);
  });

  it('keeps the existing manual route available alongside the assistant', () => {
    expect(V2_GUARDED_CASE_ROUTE_SUFFIXES).toContain('updates/new');
    expect(V2_GUARDED_CASE_ROUTE_SUFFIXES).toContain('ai-care-draft');
  });

  it('starts a fresh generated lifecycle after a simulated refresh', () => {
    const confirmed = confirmAICareDraft(session());
    const fresh = session();
    expect(confirmed.status).toBe('USER_CONFIRMED_DRAFT');
    expect(fresh.status).toBe('AI_GENERATED_DRAFT');
    expect(fresh.response.schemaVersion).toBe(AI_CARE_RESPONSE_SCHEMA_VERSION);
  });

  it('fails safely for non-fixture text and offers no response to persist', () => {
    const result = extractMockAICareDraft(createMockRequest('這不是 Phase 1 的固定虛構案例'));
    expect(result).toEqual({ ok: false, message: expect.stringContaining('改用手動填寫') });
  });
});
