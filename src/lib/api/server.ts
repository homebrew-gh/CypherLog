/**
 * Where the CypherLog server is, and how this app proves who it is to it.
 *
 * - Web: the server serves this app, so the API is on the same origin and the session is an
 *   HttpOnly cookie the browser sends by itself.
 * - Android (Capacitor): the person types their server's address at first run; the session is a
 *   bearer token kept on the device, and requests go through Capacitor's native HTTP (no CORS).
 */
import { Capacitor } from '@capacitor/core';
import { AppLock } from '@/lib/capacitor/appLockPlugin';

export const SERVER_URL_KEY = 'cypherlog:server-url';
export const TOKEN_KEY = 'cypherlog:session-token';
export const HOUSEHOLD_KEY = 'cypherlog:household';
export const LAST_USER_ID_KEY = 'cypherlog:last-user-id';
export const LAST_USER_NAME_KEY = 'cypherlog:last-username';
export const PREVIOUS_SERVER_URL_KEY = 'cypherlog:previous-server-url';

const nativeCache = new Map<string, string>();

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function readKey(key: string): string | null {
  if (isNativeApp()) {
    return nativeCache.get(key) ?? null;
  }
  return localStorage.getItem(key);
}

function writeKey(key: string, value: string | null): void {
  if (isNativeApp()) {
    if (value) nativeCache.set(key, value);
    else nativeCache.delete(key);
    void AppLock.setVaultItems({ entries: { [key]: value ?? null } }).catch(() => {});
    return;
  }
  if (value) localStorage.setItem(key, value);
  else localStorage.removeItem(key);
}

/** Populate the in-memory native cache from the decrypted Android vault snapshot. */
export function __hydrateServerVault(entries: Record<string, string>): void {
  nativeCache.clear();
  for (const key of [
    SERVER_URL_KEY,
    TOKEN_KEY,
    HOUSEHOLD_KEY,
    LAST_USER_ID_KEY,
    LAST_USER_NAME_KEY,
    PREVIOUS_SERVER_URL_KEY,
  ]) {
    const val = entries[key];
    if (typeof val === 'string' && val.length > 0) {
      nativeCache.set(key, val);
    }
  }
}

/** Clear the in-memory native cache on vault lock or wipe without touching disk. */
export function __clearServerVaultCache(): void {
  nativeCache.clear();
}

/** A server address as the person typed it, or null if it isn't one. */
export function normalizeServerUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.search || u.hash) return null;
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

/** The stored server address (Android), or null before first run. */
export function getStoredServerUrl(): string | null {
  return readKey(SERVER_URL_KEY);
}

export function setStoredServerUrl(url: string | null): void {
  writeKey(SERVER_URL_KEY, url);
}

/** The server's base URL: the stored address on Android, this page's origin on the web. */
export function serverBase(): string | null {
  if (isNativeApp()) return getStoredServerUrl();
  return window.location.origin;
}

export function getSessionToken(): string | null {
  return isNativeApp() ? readKey(TOKEN_KEY) : null;
}

export function setSessionToken(token: string | null): void {
  if (!isNativeApp()) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    return;
  }
  writeKey(TOKEN_KEY, token);
}

/** The household (slug) the person last worked in. */
export function getStoredHousehold(): string | null {
  return readKey(HOUSEHOLD_KEY);
}

export function setStoredHousehold(slug: string | null): void {
  writeKey(HOUSEHOLD_KEY, slug);
}

export function getLastUserId(): string | null {
  return readKey(LAST_USER_ID_KEY);
}

export function setLastUserId(userId: string | null): void {
  writeKey(LAST_USER_ID_KEY, userId);
}

export function getLastUsername(): string | null {
  return readKey(LAST_USER_NAME_KEY);
}

export function setLastUsername(username: string | null): void {
  writeKey(LAST_USER_NAME_KEY, username);
}

export function getPreviousServerUrl(): string | null {
  return readKey(PREVIOUS_SERVER_URL_KEY);
}

export function setPreviousServerUrl(url: string | null): void {
  writeKey(PREVIOUS_SERVER_URL_KEY, url);
}
