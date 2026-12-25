import { describe, expect, it } from 'vitest';
import appSource from '../src/App.tsx?raw';
import repositorySource from '../src/slice1b/supabaseCareUpdateRepository.ts?raw';
import providerSource from '../src/slice1b/Slice1BProvider.tsx?raw';

describe('Slice 1B route and authority isolation', () => {
  it('is lazy, environment-gated, and leaves the frozen default prototype route intact', () => {
    expect(appSource).toContain("lazy(() => import('./slice1b/Slice1BPage'))");
    expect(appSource).toContain("VITE_ENABLE_WINWIN_SLICE_1B === 'true'");
    expect(appSource).toContain('path="/experimental/care-updates"');
    expect(appSource).toContain("DEFAULT_PRODUCT_PATH = '/v2/prototype'");
  });

  it('uses only the four frozen RPCs and no direct table API or demo fallback', () => {
    expect(repositorySource.match(/'winwin_[a-z_]+'/g)?.sort()).toEqual([
      "'winwin_list_authorized_case_contexts'",
      "'winwin_list_care_updates'",
      "'winwin_list_case_care_context'",
      "'winwin_publish_care_update'"
    ].sort());
    expect(repositorySource).not.toContain('.from(');
    expect(providerSource).not.toContain('PrototypeProvider');
    expect(providerSource).not.toContain('mockData');
  });

  it('stores only retry metadata and generation-binds account transitions', () => {
    expect(providerSource).toContain("sessionStorage.setItem(RETRY_STORAGE_KEY, JSON.stringify({ ...value, accountId }))");
    expect(providerSource).toContain('readPendingAttempt(nextAccount)');
    expect(providerSource).toContain('readPendingAttempt(accountId)');
    expect(providerSource).toContain('operationGenerationRef.current.transition(nextAccount)');
    expect(providerSource).toContain('if (!operationIsCurrent(operation)) return');
    expect(providerSource).not.toContain('sessionStorage.setItem(RETRY_STORAGE_KEY, command');
  });

  it('fails discovery closed by clearing contexts and selection-bound data', () => {
    expect(providerSource).toContain('reconcileDiscoveryAuthorization(null, selectedRef.current)');
    expect(providerSource).toContain('setContexts(reconciliation.contexts);\n      clearSelectionState();');
    expect(providerSource).toContain('if (!selectionRemainsAuthorized) clearSelectionState();');
    expect(providerSource).toContain('setLoading(false);');
  });

  it('refetches discovery on authenticated initialization and never substitutes demo data', () => {
    expect(providerSource).toContain('if (next) void discover()');
    expect(providerSource).toContain('repository.listAuthorizedContexts()');
    expect(providerSource).toContain('repository.listCareUpdates(selector)');
    expect(providerSource).not.toContain('fixture');
    expect(providerSource).not.toContain('demo');
  });
});
