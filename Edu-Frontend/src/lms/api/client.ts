/**
 * Thin fetch wrapper for the Django REST backend. Deliberately does NOT
 * import the auth store directly (that would create a circular import,
 * since the auth store's actions call endpoint functions that go through
 * this client) — instead the access token is held in a module-level
 * variable that the auth store pushes into via setAccessToken(), and the
 * 401-retry flow calls a refresh handler the auth store registers once at
 * startup via registerRefreshHandler().
 */
import { getActiveTenantSlug } from '../../utils/tenant';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/lms').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

type QueryValue = string | number | boolean | undefined | null;
export type Query = Record<string, QueryValue>;

let accessToken: string | null = null;
let refreshHandler: (() => Promise<boolean>) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function registerRefreshHandler(handler: () => Promise<boolean>): void {
  refreshHandler = handler;
}

function buildUrl(path: string, query?: Query): string {
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (/^https?:\/\//i.test(API_BASE_URL)) {
        const base = new URL(API_BASE_URL);
        url.protocol = base.protocol;
        url.host = base.host;
      }
      if (query) {
        for (const [key, value] of Object.entries(query)) {
          if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
        }
      }
      return url.toString();
    } catch {
      return path;
    }
  }

  const cleanPath = path.replace(/^\/+/, '');
  const params = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return `${API_BASE_URL}/${cleanPath}${qs ? `?${qs}` : ''}`;
}

function extractErrorMessage(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const obj = data as Record<string, unknown>;
  if (typeof obj.detail === 'string') return obj.detail;
  for (const value of Object.values(obj)) {
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    if (typeof value === 'string') return value;
  }
  return undefined;
}

function extractFieldErrors(data: unknown): Record<string, string[]> | undefined {
  if (!data || typeof data !== 'object' || 'detail' in data) return undefined;
  return data as Record<string, string[]>;
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) return undefined;
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

async function finishResponse<T>(response: Response): Promise<T> {
  const data = await parseBody(response);
  if (!response.ok) {
    const message = extractErrorMessage(data) ?? `Request failed with status ${response.status}.`;
    throw new ApiError(response.status, message, extractFieldErrors(data));
  }
  return data as T;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
}

const REFRESH_PATH = 'auth/refresh/';

export async function request<T>(path: string, options: RequestOptions = {}, _isRetry = false): Promise<T> {
  const { method = 'GET', body, query } = options;
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Tenant-Slug': getActiveTenantSlug() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(buildUrl(path, query), {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && !_isRetry && path !== REFRESH_PATH && refreshHandler) {
    const refreshed = await refreshHandler();
    if (refreshed) {
      return request<T>(path, options, true);
    }
  }

  return finishResponse<T>(response);
}

/** Multipart upload variant — used for avatar/cover-image/journal-file
 * uploads. Never set Content-Type manually; the browser adds the correct
 * multipart boundary for a FormData body. */
export async function requestUpload<T>(
  path: string,
  formData: FormData,
  method: 'POST' | 'PATCH' | 'PUT' = 'POST',
  _isRetry = false,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Tenant-Slug': getActiveTenantSlug() };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(buildUrl(path), {
    method,
    headers,
    credentials: 'include',
    body: formData,
  });

  if (response.status === 401 && !_isRetry && refreshHandler) {
    const refreshed = await refreshHandler();
    if (refreshed) {
      return requestUpload<T>(path, formData, method, true);
    }
  }

  return finishResponse<T>(response);
}

export interface BlobWithHeaders {
  blob: Blob;
  headers: Headers;
}

export async function requestBlobWithHeaders(path: string, _isRetry = false): Promise<BlobWithHeaders> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(buildUrl(path), { headers, credentials: 'include' });

  if (response.status === 401 && !_isRetry && refreshHandler) {
    const refreshed = await refreshHandler();
    if (refreshed) {
      return requestBlobWithHeaders(path, true);
    }
  }

  if (!response.ok) {
    const data = await parseBody(response);
    throw new ApiError(response.status, extractErrorMessage(data) ?? `Request failed with status ${response.status}.`);
  }
  const blob = await response.blob();
  return { blob, headers: response.headers };
}

/** Raw binary fetch (file downloads) — same auth/401-retry handling as
 * `request`, but returns the Blob directly instead of parsing JSON. */
export async function requestBlob(path: string): Promise<Blob> {
  const res = await requestBlobWithHeaders(path);
  return res.blob;
}

/** Follows DRF's `next` pagination links to assemble the full collection.
 * Fine for this app's dataset size; large tables should prefer passing
 * `query: {page, pageSize}` to `request<Paginated<T>>` directly instead. */
export async function listAll<T>(
  path: string,
  query?: Query,
  onPage?: (accumulated: T[], pageResults: T[], total: number) => void,
): Promise<T[]> {
  const pageSize = query?.pageSize ?? 1000;
  const first = await request<Paginated<T>>(path, { query: { pageSize, ...query } });
  const results = [...first.results];
  onPage?.(results, first.results, first.count);
  let next = first.next;
  while (next) {
    const page = await request<Paginated<T>>(next);
    results.push(...page.results);
    onPage?.(results, page.results, first.count);
    next = page.next;
  }
  return results;
}
