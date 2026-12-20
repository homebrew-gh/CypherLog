/**
 * The one way the app talks to the CypherLog server (`/api/v1`, SCHEMA §3, docs/openapi.json).
 */
import { getSessionToken, serverBase } from './server';

/** An answer other than 2xx. `status` and the server's `error` text are kept for callers. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code ? `${status}: ${code}` : `HTTP ${status}`);
    this.name = 'ApiError';
  }

  /** Someone else changed the record first (`expected_version` didn't match), or a uniqueness clash. */
  get isConflict(): boolean {
    return this.status === 409;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  /** The change feed cursor is too old; start again from a full read. */
  get isResync(): boolean {
    return this.status === 410;
  }
}

/** The server can't be reached (offline, wrong address, server down). */
export class ServerUnreachableError extends Error {
  constructor(cause?: unknown) {
    super('The server could not be reached');
    this.name = 'ServerUnreachableError';
    this.cause = cause;
  }
}

export class NoServerError extends Error {
  constructor() {
    super('No server address is set');
    this.name = 'NoServerError';
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  /** Raw bytes (file uploads); sent as-is with `contentType`. */
  raw?: Blob;
  contentType?: string;
  signal?: AbortSignal;
}

/** A full URL for an API path (`/api/v1/...`). */
export function apiUrl(path: string, query?: Query): string {
  const base = serverBase();
  if (!base) throw new NoServerError();
  const u = new URL(base + path);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  return u.toString();
}

export async function apiRequest<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.raw) {
    body = opts.raw;
    headers['Content-Type'] = opts.contentType || opts.raw.type || 'application/octet-stream';
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(path, opts.query), {
      method: opts.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      credentials: 'same-origin',
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ServerUnreachableError(e);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown = undefined;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
  }
  if (!res.ok) {
    const code = json && typeof json === 'object' && 'error' in json ? String((json as { error: unknown }).error) : '';
    throw new ApiError(res.status, code);
  }
  return json as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => apiRequest<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, query?: Query) => apiRequest<T>(path, { method: 'POST', body: body ?? {}, query }),
  put: <T>(path: string, body: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T = void>(path: string, query?: Query) => apiRequest<T>(path, { method: 'DELETE', query }),
};

/** True when `url` is a file or other path on this app's server. */
export function isServerUrl(url: string): boolean {
  const base = serverBase();
  return !!base && url.startsWith(`${base}/api/`);
}

/**
 * Fetches a server file with the session's bearer token and returns a `blob:` URL for it.
 * The Android app needs this: an `<img>` or `<iframe>` can't send the token, and the server is
 * another origin. On the web the session cookie goes with a same-origin `<img>`, so no fetch.
 */
export async function authorizedBlobUrl(url: string, signal?: AbortSignal): Promise<string> {
  const token = getSessionToken();
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'same-origin', signal });
  if (!res.ok) throw new ApiError(res.status, 'file request failed');
  return URL.createObjectURL(await res.blob());
}
