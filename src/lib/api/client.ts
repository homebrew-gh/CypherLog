/**
 * The one way the app talks to the CypherLog server (`/api/v1`, SCHEMA §3, docs/openapi.json).
 */
import { CapacitorHttp, type HttpResponse } from '@capacitor/core';
import { getSessionToken, isNativeApp, serverBase } from './server';

/** An answer other than 2xx. `status` and the server's `error` text are kept for callers. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? (code ? `${status}: ${code}` : `HTTP ${status}`));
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
  headers?: Record<string, string>;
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

async function nativeJsonRequest<T>(url: string, method: string, headers: Record<string, string>, body: unknown): Promise<T> {
  const base = serverBase();
  const h: Record<string, string> = { ...headers, 'Content-Type': 'application/json' };
  if (base) h.Origin = new URL(base).origin;
  let res: HttpResponse;
  try {
    res = await CapacitorHttp.request({ url, method, headers: h, data: body ?? {} });
  } catch (e) {
    throw new ServerUnreachableError(e);
  }
  let json: unknown = res.data;
  if (typeof json === 'string' && json) {
    try {
      json = JSON.parse(json);
    } catch {
      json = undefined;
    }
  }
  if (res.status < 200 || res.status >= 300) {
    const code = json && typeof json === 'object' && 'error' in json ? String((json as { error: unknown }).error) : '';
    throw new ApiError(res.status, code);
  }
  return (res.status === 204 ? undefined : json) as T;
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
  if (opts.headers) {
    Object.assign(headers, opts.headers);
  }
  const method = opts.method ?? (body ? 'POST' : 'GET');
  // Sign-in sets a cookie, so the server wants its own site's Origin on it (BACKEND rule 11, a
  // guard against other websites). The Android app is a first-party client of the server it was
  // given, but its webview's origin is https://localhost, and the patched fetch drops an Origin
  // header (browsers forbid setting it). So native writes without a token (sign-in, invitations)
  // go straight to the native HTTP plugin with the server's own origin.
  if (isNativeApp() && !token && method !== 'GET' && !opts.raw) {
    return nativeJsonRequest<T>(apiUrl(path, opts.query), method, headers, opts.body);
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(path, opts.query), {
      method,
      headers,
      body,
      credentials: 'same-origin',
      cache: isNativeApp() ? 'no-store' : undefined,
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
    // In a browser, a refused write is almost always the page being open at an address other
    // than the server's own (the server's guard against other websites).
    if (res.status === 403 && code === 'forbidden' && !isNativeApp() && method !== 'GET' && !token) {
      throw new ApiError(
        res.status,
        code,
        `The server refused this change because CypherLog is open at ${window.location.origin}, which isn't one of the server's own addresses. Restart CypherLog on your server so it picks up its current addresses, or open it at its .local address.`,
      );
    }
    throw new ApiError(res.status, code);
  }
  return json as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => apiRequest<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, query?: Query, headers?: Record<string, string>) =>
    apiRequest<T>(path, { method: 'POST', body: body ?? {}, query, headers }),
  put: <T>(path: string, body: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body: unknown, headers?: Record<string, string>) => apiRequest<T>(path, { method: 'PATCH', body, headers }),
  delete: <T = void>(path: string, query?: Query, body?: unknown, headers?: Record<string, string>) =>
    apiRequest<T>(path, { method: 'DELETE', query, body, headers }),
};

/** Compute lowercase hex SHA-256 digest of a UTF-8 string. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Encode a UTF-8 string as standard base64 (safe for non-ASCII characters). */
export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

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
  const [fetchUrl, hash] = url.split('#');
  const token = getSessionToken();
  const res = await fetch(fetchUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'same-origin',
    cache: isNativeApp() ? 'no-store' : undefined,
    signal,
  });
  if (!res.ok) throw new ApiError(res.status, 'file request failed');
  const rawBlob = await res.blob();
  const hintMime = hash ? new URLSearchParams(hash).get('mime') : null;
  const blob =
    hintMime && (!rawBlob.type || rawBlob.type === 'application/octet-stream')
      ? new Blob([rawBlob], { type: hintMime })
      : rawBlob;
  return URL.createObjectURL(blob);
}
