import type {
  AuthorizedContextDto,
  CareNeedDto,
  CareUpdateDto,
  CareUpdateRepository,
  CaseCareContextDto,
  CaseSelectorDto,
  PublishCareUpdateCommand,
  PublishedCareUpdateDto
} from './contracts';
import { Slice1BError } from './slice1bErrors';
import { callSliceRpc, type Slice1BRpcClient } from './sliceRpc';
export type { Slice1BRpcClient } from './sliceRpc';

const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

function row(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。');
  }
  return value as Record<string, unknown>;
}

function rows(value: unknown) {
  if (!Array.isArray(value)) throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。');
  return value.map(row);
}

function requiredString(value: unknown) {
  if (typeof value !== 'string' || !value) throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。');
  return value;
}

export class SupabaseCareUpdateRepository implements CareUpdateRepository {
  constructor(
    private readonly client: Slice1BRpcClient,
    private readonly requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
  ) {}

  private async call(name: string, args: Record<string, unknown> | undefined, operation: 'READ' | 'PUBLISH') {
    return callSliceRpc(this.client, name, args, operation, this.requestTimeoutMs);
  }

  async listAuthorizedContexts(): Promise<AuthorizedContextDto[]> {
    const data = await this.call('winwin_list_authorized_case_contexts', undefined, 'READ');
    return rows(data).map((item) => ({
      identityId: requiredString(item.identity_id),
      caseId: requiredString(item.case_id),
      canPublishCareUpdate: item.can_publish_care_update === true
    }));
  }

  async listCaseCareContext(selector: CaseSelectorDto): Promise<CaseCareContextDto> {
    const data = await this.call('winwin_list_case_care_context', {
      p_selected_identity_id: selector.identityId,
      p_case_id: selector.caseId
    }, 'READ');
    const mapped: CareNeedDto[] = rows(data)
      .filter((item) => item.care_need_id !== null)
      .map((item) => ({ id: requiredString(item.care_need_id), label: requiredString(item.care_need_label) }));
    return { caseId: selector.caseId, careNeeds: mapped };
  }

  async listCareUpdates(selector: CaseSelectorDto): Promise<CareUpdateDto[]> {
    const data = await this.call('winwin_list_care_updates', {
      p_selected_identity_id: selector.identityId,
      p_case_id: selector.caseId
    }, 'READ');
    return rows(data).map((item) => ({
      id: requiredString(item.care_update_id),
      versionId: requiredString(item.care_update_version_id),
      caseId: requiredString(item.case_id),
      careNeedId: item.care_need_id === null ? null : requiredString(item.care_need_id),
      category: item.category === 'ARRANGEMENT' ? 'ARRANGEMENT' : item.category === 'OBSERVATION' ? 'OBSERVATION' : (() => { throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。'); })(),
      content: requiredString(item.content),
      sourceDescription: requiredString(item.source_description),
      occurredAt: item.occurred_at === null ? null : requiredString(item.occurred_at),
      publishedAt: requiredString(item.published_at)
    }));
  }

  async publishCareUpdate(command: PublishCareUpdateCommand, idempotencyKey: string): Promise<PublishedCareUpdateDto> {
    const data = await this.call('winwin_publish_care_update', {
      p_selected_identity_id: command.selector.identityId,
      p_case_id: command.selector.caseId,
      p_care_need_id: command.careNeedId,
      p_category: command.category,
      p_content: command.content,
      p_source_description: command.sourceDescription,
      p_occurred_at: command.occurredAt,
      p_visibility_policy: 'CASE_SHARED',
      p_idempotency_key: idempotencyKey
    }, 'PUBLISH');
    const result = rows(data);
    if (result.length !== 1) throw new Slice1BError('SERVER_ERROR', '目前無法完成操作，請稍後再試。');
    return {
      id: requiredString(result[0].care_update_id),
      versionId: requiredString(result[0].care_update_version_id),
      publishedAt: requiredString(result[0].published_at)
    };
  }
}
