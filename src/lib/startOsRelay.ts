import type { RelayMetadata } from '@/contexts/AppContext';
import { isRelayUrlSecure } from '@/lib/relay';

/** Relay hint written by the StartOS package to /startos.json. */
export interface StartOsRelayHint {
  label: string;
  /** Browser-reachable wss:// URL. Null when StartOS only published an internal address. */
  url: string | null;
  /** Container address on the StartOS network. The browser cannot open this. */
  internal: string;
}

export interface StartOsConfig {
  relays: StartOsRelayHint[];
}

export function normalizeRelayUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function parseStartOsConfig(value: unknown): StartOsConfig | null {
  if (!value || typeof value !== 'object') return null;
  const relays = (value as { relays?: unknown }).relays;
  if (!Array.isArray(relays)) return null;

  const parsed: StartOsRelayHint[] = [];
  for (const entry of relays) {
    if (!entry || typeof entry !== 'object') continue;
    const hint = entry as { label?: unknown; url?: unknown; internal?: unknown };
    if (typeof hint.label !== 'string' || typeof hint.internal !== 'string') continue;
    if (hint.url !== null && typeof hint.url !== 'string') continue;
    parsed.push({
      label: hint.label,
      url: hint.url,
      internal: hint.internal,
    });
  }
  return { relays: parsed };
}

/** First secure WebSocket URL the browser can actually open. */
export function pickBrowserRelayUrl(relays: StartOsRelayHint[]): string | null {
  for (const relay of relays) {
    if (!relay.url) continue;
    const url = normalizeRelayUrl(relay.url);
    if (isRelayUrlSecure(url)) return url;
  }
  return null;
}

/**
 * Prepend the StartOS relay when it is not already in the list.
 * Returns the same array reference when nothing changes.
 */
export function withStartOsRelay(
  relays: RelayMetadata['relays'],
  relayUrl: string,
): RelayMetadata['relays'] {
  const target = normalizeRelayUrl(relayUrl);
  if (relays.some((relay) => normalizeRelayUrl(relay.url) === target)) {
    return relays;
  }
  return [{ url: target, read: true, write: true }, ...relays];
}
