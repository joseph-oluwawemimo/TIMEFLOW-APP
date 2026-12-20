const prefix = '/__timeflow/remote';
const BASE_URL_KEY = 'timeflow_remote_host_base_url';

export class RemoteApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export function getRemoteHostBaseUrl(): string {
  try {
    if (typeof window === 'undefined') return '';
    // On LAN browser directly served by the laptop, relative requests go straight to origin
    if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && /^https?:$/.test(window.location.protocol)) {
      return '';
    }
    const saved = localStorage.getItem(BASE_URL_KEY) || '';
    if (!saved) return '';
    // Never override localhost if user is testing locally unless saved is a remote LAN IP
    return saved.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setRemoteHostBaseUrl(url: string): void {
  try {
    const clean = url.trim().split('?')[0].split('#')[0].replace(/\/+$/, '');
    if (!clean) {
      localStorage.removeItem(BASE_URL_KEY);
      return;
    }
    const normalized = /^https?:\/\//i.test(clean) ? clean : `http://${clean}`;
    localStorage.setItem(BASE_URL_KEY, normalized);
  } catch {}
}

export async function remoteRequest<T = any>(route: string, token?: string, body?: unknown, explicitBaseUrl?: string): Promise<T> {
  const abort = new AbortController();
  const timeout = window.setTimeout(() => abort.abort(), 4000);
  const base = (explicitBaseUrl !== undefined ? explicitBaseUrl : getRemoteHostBaseUrl()).replace(/\/+$/, '');
  const endpoint = `${base}${prefix}${route}`;
  try {
    const response = await fetch(endpoint, {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      signal: abort.signal,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new RemoteApiError(result.error || `Remote request failed: HTTP ${response.status}`, response.status);
    return result;
  } catch (error) {
    if (error instanceof RemoteApiError) throw error;
    throw new RemoteApiError(`Could not reach the laptop (${(error as Error).message}). Check Wi-Fi and that TIMEFLOW is running.`, 0);
  } finally {
    window.clearTimeout(timeout);
  }
}
