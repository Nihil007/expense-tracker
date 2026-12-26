export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');
const accessTokenStorageKey = 'expense_tracker_access_token';

export class ApiError extends Error {
  readonly status: number;
  readonly unauthenticated: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.unauthenticated = status === 401 || status === 403;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(accessTokenStorageKey);
}

export function setAccessToken(token: string): void {
  window.sessionStorage.setItem(accessTokenStorageKey, token);
  window.dispatchEvent(new Event('expense-tracker:auth-changed'));
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(accessTokenStorageKey);
  window.sessionStorage.removeItem('expense_tracker_profile_cache');
  window.dispatchEvent(new Event('expense-tracker:auth-changed'));
}

export function apiAssetUrl(reference: string | null): string | null {
  if (!reference) return null;
  return reference.startsWith('http://') || reference.startsWith('https://') ? reference : `${apiBaseUrl}${reference.startsWith('/') ? '' : '/'}${reference}`;
}

function errorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = body.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return detail.map((issue) => typeof issue === 'object' && issue && 'msg' in issue ? String(issue.msg) : String(issue)).join(', ');
  }
  return fallback;
}

async function sendRequest<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(typeof FormData !== 'undefined' && init.body instanceof FormData)) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('The service could not be reached. Check that the API is running and try again.', 0);
  }

  if (!response.ok) {
    let body: unknown;
    try { body = await response.json(); } catch { body = null; }
    throw new ApiError(errorMessage(body, `Request failed (${response.status}).`), response.status);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  if (!token) throw new ApiError('Authentication is required to access this data.', 401);
  try {
    return await sendRequest<T>(path, init, token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) clearAuthSession();
    throw error;
  }
}

export function publicApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return sendRequest<T>(path, init);
}
