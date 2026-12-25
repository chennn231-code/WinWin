export type CareUpdateCategory = 'OBSERVATION' | 'ARRANGEMENT';

export interface AuthorizedContextDto {
  identityId: string;
  caseId: string;
  canPublishCareUpdate: boolean;
}

export interface CaseSelectorDto {
  identityId: string;
  caseId: string;
}

export interface CareNeedDto {
  id: string;
  label: string;
}

export interface CaseCareContextDto {
  caseId: string;
  careNeeds: CareNeedDto[];
}

export interface CareUpdateDto {
  id: string;
  versionId: string;
  caseId: string;
  careNeedId: string | null;
  category: CareUpdateCategory;
  content: string;
  sourceDescription: string;
  occurredAt: string | null;
  publishedAt: string;
}

export interface PublishCareUpdateCommand {
  selector: CaseSelectorDto;
  careNeedId: string | null;
  category: CareUpdateCategory;
  content: string;
  sourceDescription: string;
  occurredAt: string | null;
}

export interface PublishedCareUpdateDto {
  id: string;
  versionId: string;
  publishedAt: string;
}

export interface CareUpdateRepository {
  listAuthorizedContexts(): Promise<AuthorizedContextDto[]>;
  listCaseCareContext(selector: CaseSelectorDto): Promise<CaseCareContextDto>;
  listCareUpdates(selector: CaseSelectorDto): Promise<CareUpdateDto[]>;
  publishCareUpdate(command: PublishCareUpdateCommand, idempotencyKey: string): Promise<PublishedCareUpdateDto>;
}

export interface PendingPublicationAttempt {
  idempotencyKey: string;
  requestDigest: string;
  status: 'PENDING' | 'UNKNOWN';
}

export interface StoredPendingPublicationAttempt extends PendingPublicationAttempt {
  accountId: string;
}

export function pendingPublicationAttemptForAccount(
  stored: StoredPendingPublicationAttempt | null,
  accountId: string
): PendingPublicationAttempt | null {
  if (!stored || stored.accountId !== accountId) return null;
  const { idempotencyKey, requestDigest, status } = stored;
  return { idempotencyKey, requestDigest, status };
}

export interface AccountOperationToken {
  accountId: string | null;
  generation: number;
}

export class AccountOperationGeneration {
  private accountId: string | null = null;
  private generation = 0;

  transition(accountId: string | null) {
    if (this.accountId !== accountId) {
      this.accountId = accountId;
      this.generation += 1;
    }
    return this.capture();
  }

  invalidate() {
    this.generation += 1;
    return this.capture();
  }

  capture(): AccountOperationToken {
    return { accountId: this.accountId, generation: this.generation };
  }

  isCurrent(token: AccountOperationToken) {
    return token.accountId === this.accountId && token.generation === this.generation;
  }
}

export function discoveredContextsContain(
  contexts: AuthorizedContextDto[],
  selected: CaseSelectorDto | null
) {
  return selected === null || contexts.some((item) =>
    item.identityId === selected.identityId && item.caseId === selected.caseId);
}

export function reconcileDiscoveryAuthorization(
  contexts: AuthorizedContextDto[] | null,
  selected: CaseSelectorDto | null
) {
  return {
    contexts: contexts ?? [],
    selectionRemainsAuthorized: contexts !== null && discoveredContextsContain(contexts, selected)
  };
}

export function canonicalPublicationPayload(command: PublishCareUpdateCommand) {
  return JSON.stringify({
    identityId: command.selector.identityId,
    caseId: command.selector.caseId,
    careNeedId: command.careNeedId,
    category: command.category,
    content: command.content.trim(),
    sourceDescription: command.sourceDescription.trim(),
    occurredAt: command.occurredAt
  });
}

export async function publicationRequestDigest(command: PublishCareUpdateCommand) {
  const bytes = new TextEncoder().encode(canonicalPublicationPayload(command));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

export function choosePublicationAttempt(
  previous: PendingPublicationAttempt | null,
  requestDigest: string,
  createKey: () => string = () => crypto.randomUUID()
): PendingPublicationAttempt {
  if (previous?.requestDigest === requestDigest
      && (previous.status === 'PENDING' || previous.status === 'UNKNOWN')) {
    return { ...previous, status: 'PENDING' };
  }
  return { idempotencyKey: createKey(), requestDigest, status: 'PENDING' };
}
