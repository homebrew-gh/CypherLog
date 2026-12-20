/**
 * Where the CypherLog server is, and how this app proves who it is to it.
 *
 * - Web: the server serves this app, so the API is on the same origin and the session is an
 *   HttpOnly cookie the browser sends by itself.
 * - Android (Capacitor): the person types their server's address at first run; the session is a
 *   bearer token kept on the device, and requests go through Capacitor's native HTTP (no CORS).
 */
import { Capacitor } from '@capacitor/core';

const SERVER_URL_KEY = 'cypherlog:server-url';
const TOKEN_KEY = 'cypherlog:session-token';
const HOUSEHOLD_KEY = 'cypherlog:household';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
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
  return localStorage.getItem(SERVER_URL_KEY);
}

export function setStoredServerUrl(url: string | null): void {
  if (url) localStorage.setItem(SERVER_URL_KEY, url);
  else localStorage.removeItem(SERVER_URL_KEY);
}

/** The server's base URL: the stored address on Android, this page's origin on the web. */
export function serverBase(): string | null {
  if (isNativeApp()) return getStoredServerUrl();
  return window.location.origin;
}

export function getSessionToken(): string | null {
  return isNativeApp() ? localStorage.getItem(TOKEN_KEY) : null;
}

export function setSessionToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** The household (slug) the person last worked in. */
export function getStoredHousehold(): string | null {
  return localStorage.getItem(HOUSEHOLD_KEY);
}

export function setStoredHousehold(slug: string | null): void {
  if (slug) localStorage.setItem(HOUSEHOLD_KEY, slug);
  else localStorage.removeItem(HOUSEHOLD_KEY);
}
