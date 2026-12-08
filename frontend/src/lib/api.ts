import { useAuthStore, AuthUser } from '../store/authStore';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** True only when the server explicitly rejected the session (not for network errors, 429s or 5xx). */
export function isAuthRejection(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}

type RefreshOutcome = 'refreshed' | 'rejected' | 'unavailable';
let refreshPromise: Promise<RefreshOutcome> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
}

async function tryRefreshSession(): Promise<RefreshOutcome> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async (): Promise<RefreshOutcome> => {
    try {
      const csrf = readCookie('resqnet_csrf') || useAuthStore.getState().csrfToken;
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'x-csrf-token': csrf } : undefined,
      });
      if (res.status === 401 || res.status === 403) return 'rejected';
      if (!res.ok) return 'unavailable';
      const json = await res.json();
      const data = json?.data as { user?: AuthUser; accessToken?: string; csrfToken?: string } | undefined;
      if (data?.user && data?.accessToken) {
        useAuthStore.getState().setSession(data.user, data.accessToken, data.csrfToken || '');
        return 'refreshed';
      }
      return 'rejected';
    } catch {
      // Network failure / aborted request (e.g. page reload): keep the session.
      return 'unavailable';
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const state = useAuthStore.getState();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }
  const csrfToken = readCookie('resqnet_csrf') || state.csrfToken;
  if (csrfToken) {
    headers.set('x-csrf-token', csrfToken);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(
      'Unable to reach the ResQNet server. Check that the backend is running and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const isAuthRoute = path.startsWith('/auth/login') || path.startsWith('/auth/register') || path.startsWith('/auth/refresh');
    if (res.status === 401 && !isAuthRoute) {
      const outcome = allowRetry ? await tryRefreshSession() : 'rejected';
      if (outcome === 'refreshed') {
        return apiFetch<T>(path, options, false);
      }
      if (outcome === 'rejected') {
        state.clearSession();
      }
    }
    const fallbackMessage =
      res.status === 429
        ? 'Too many requests; please wait a moment and try again.'
        : res.status >= 500
          ? 'The server encountered an error. Please try again.'
          : `Request failed (HTTP ${res.status})`;
    throw new ApiError(
      json?.error?.message || fallbackMessage,
      res.status,
      json?.error?.code || 'API_ERROR',
      json?.error?.details
    );
  }
  return (json?.data ?? json) as T;
}
