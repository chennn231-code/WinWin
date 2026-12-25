import { mapSlice1BBackendError, Slice1BError } from './slice1bErrors';

interface RpcResult { data: unknown; error: unknown }
interface RpcCall extends PromiseLike<RpcResult> {
  abortSignal?(signal: AbortSignal): PromiseLike<RpcResult>;
}
export interface Slice1BRpcClient {
  rpc(name: string, args?: Record<string, unknown>): RpcCall;
}

export async function callSliceRpc(client: Slice1BRpcClient, name: string, args: Record<string, unknown> | undefined,
  operation: 'READ' | 'PUBLISH', timeoutMs = 10_000) {
  const controller = new AbortController();
  const rpc = client.rpc(name, args);
  const request = rpc.abortSignal?.(controller.signal) ?? rpc;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(mapSlice1BBackendError({}, operation));
    }, timeoutMs);
  });
  try {
    const { data, error } = await Promise.race([Promise.resolve(request), timedOut]);
    if (error) throw mapSlice1BBackendError(error, operation);
    return data;
  } catch (error) {
    throw error instanceof Slice1BError ? error : mapSlice1BBackendError(error, operation);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}
