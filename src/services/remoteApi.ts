const prefix = '/__timeflow/remote';
export class RemoteApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export async function remoteRequest<T = any>(route: string, token?: string, body?: unknown): Promise<T> {
  const abort = new AbortController();
  const timeout = window.setTimeout(() => abort.abort(), 4000);
  try {
    const response = await fetch(prefix + route, { method: body === undefined ? 'GET' : 'POST', cache: 'no-store', signal: abort.signal,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new RemoteApiError(result.error || `Remote request failed: HTTP ${response.status}`, response.status);
    return result;
  } catch (error) {
    if (error instanceof RemoteApiError) throw error;
    throw new RemoteApiError(`Could not reach the laptop (${(error as Error).message}). Check Wi-Fi and that TIMEFLOW is running.`, 0);
  } finally { window.clearTimeout(timeout); }
}
