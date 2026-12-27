export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');
const accessTokenStorageKey = 'expense_tracker_access_token';
const rememberedAccessTokenStorageKey = 'expense_tracker_remembered_access_token';
type CachedResponse = { value: unknown; updatedAt: number };
const responseCache = new Map<string, CachedResponse>();
const requestsInFlight = new Map<string, Promise<unknown>>();
let authGeneration = 0;
let cacheRevision = 0;

function cacheTtl(path: string): number {
  if (path.startsWith('/profile')) return 5 * 60_000;
  if (path.startsWith('/accounts')) return 60_000;
  if (path.startsWith('/dashboard') || path.startsWith('/transactions') || path.startsWith('/transfers') || path.startsWith('/loans')) return 30_000;
  return 30_000;
}

function cacheKey(path: string): string {
  return `${authGeneration}:${path}`;
}

export function getCachedApiData<T>(path: string): T | undefined {
  return responseCache.get(cacheKey(path))?.value as T | undefined;
}

function refreshCachedRequest<T>(path: string, token: string, key: string, notify: boolean): Promise<T> {
  const existing = requestsInFlight.get(key);
  if (existing) return existing as Promise<T>;
  const requestGeneration = authGeneration;
  const requestRevision = cacheRevision;
  const request = sendRequest<T>(path, { method: 'GET' }, token).then((value) => {
    if (requestGeneration === authGeneration && requestRevision === cacheRevision && getAccessToken() === token) {
      responseCache.set(key, { value, updatedAt: Date.now() });
      if (notify && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('expense-tracker:api-data-updated', { detail: { path } }));
      }
    }
    return value;
  }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) clearAuthSession();
    throw error;
  }).finally(() => { if (requestsInFlight.get(key) === request) requestsInFlight.delete(key); });
  requestsInFlight.set(key, request);
  return request;
}

export function invalidateApiCache(paths?: string[]): void {
  cacheRevision += 1;
  if (!paths) {
    responseCache.clear();
    requestsInFlight.clear();
    return;
  }
  for (const key of [...responseCache.keys(), ...requestsInFlight.keys()]) {
    const path = key.slice(key.indexOf(':') + 1);
    if (paths.some((prefix) => path === prefix || path.startsWith(`${prefix}?`) || path.startsWith(`${prefix}/`))) {
      responseCache.delete(key);
      requestsInFlight.delete(key);
    }
  }
}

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
  const token = window.localStorage.getItem(rememberedAccessTokenStorageKey) ?? window.sessionStorage.getItem(accessTokenStorageKey);
  if (token && isAccessTokenExpired(token)) {
    clearAuthSession();
    return null;
  }
  return token;
}

function readAccessTokenExpiry(token: string): number | null {
  try {
    const encodedPayload = token.split('.')[1];
    if (!encodedPayload) return null;
    const normalized = encodedPayload.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(window.atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function isAccessTokenExpired(token: string): boolean {
  const expiry = readAccessTokenExpiry(token);
  return expiry !== null && expiry <= Date.now();
}

export function getAccessTokenExpiry(): number | null {
  const token = typeof window === 'undefined'
    ? null
    : window.localStorage.getItem(rememberedAccessTokenStorageKey) ?? window.sessionStorage.getItem(accessTokenStorageKey);
  return token ? readAccessTokenExpiry(token) : null;
}

export function setAccessToken(token: string, rememberMe = false): void {
  authGeneration += 1;
  responseCache.clear();
  requestsInFlight.clear();
  window.sessionStorage.removeItem(accessTokenStorageKey);
  window.localStorage.removeItem(rememberedAccessTokenStorageKey);
  if (rememberMe) window.localStorage.setItem(rememberedAccessTokenStorageKey, token);
  else window.sessionStorage.setItem(accessTokenStorageKey, token);
  window.dispatchEvent(new Event('expense-tracker:auth-changed'));
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  authGeneration += 1;
  responseCache.clear();
  requestsInFlight.clear();
  window.sessionStorage.removeItem(accessTokenStorageKey);
  window.localStorage.removeItem(rememberedAccessTokenStorageKey);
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
  const method = (init.method ?? 'GET').toUpperCase();
  if (method === 'GET') {
    const key = cacheKey(path);
    const cached = responseCache.get(key);
    if (cached) {
      if (Date.now() - cached.updatedAt > cacheTtl(path)) void refreshCachedRequest<T>(path, token, key, true).catch(() => undefined);
      return cached.value as T;
    }
    try {
      return await refreshCachedRequest<T>(path, token, key, false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearAuthSession();
      throw error;
    }
  }
  try {
    return await sendRequest<T>(path, init, token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) clearAuthSession();
    throw error;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('expense-tracker:financial-data-updated', () => {
    invalidateApiCache(['/dashboard', '/accounts', '/transactions', '/loans']);
  });
  window.addEventListener('expense-tracker:profile-updated', (event) => {
    const profile = (event as CustomEvent<unknown>).detail;
    if (profile) responseCache.set(cacheKey('/profile'), { value: profile, updatedAt: Date.now() });
  });
}

export function publicApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return sendRequest<T>(path, init);
}
