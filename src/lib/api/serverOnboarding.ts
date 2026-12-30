import { ServerOnboarding, type HealthProbeResult } from '@/lib/capacitor/serverOnboardingPlugin';
import { isNativeApp } from './server';

export const ONBOARDING_ERRORS = {
  not_address:
    'That code isn’t a server address. In StartOS, open CypherLog, choose Interfaces and click QR.',
  wireguard: 'That is the WireGuard code. Scan it in the WireGuard app.',
  not_found:
    'This phone can’t find that address. A .local address works only on your home network. Away from home, use your StartTunnel address.',
  no_answer:
    'Your server didn’t answer. Check that CypherLog is running. Away from home, check that WireGuard is on.',
  cert_untrusted: 'This phone doesn’t trust your server’s certificate yet.',
  cert_mismatch:
    'Your server’s certificate isn’t for this address. Use one of the addresses StartOS lists for CypherLog.',
  wrong_app: 'Something answered at that address, but it isn’t CypherLog.',
} as const;

export type ParsedServerAddress =
  | { kind: 'ok'; url: string }
  | { kind: 'wireguard' }
  | { kind: 'not_address' };

/**
 * Strictly parse a scanned QR value or manually typed server address.
 * Discards WireGuard configs (`[Interface]`) immediately, requires HTTPS, and strips
 * any userinfo, path, query string, or fragment.
 */
export function parseServerAddress(raw: string, mode: 'scan' | 'manual'): ParsedServerAddress {
  const withoutBom = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  const trimmed = withoutBom.trim();
  if (!trimmed) return { kind: 'not_address' };

  if (trimmed.startsWith('[Interface]')) {
    return { kind: 'wireguard' };
  }

  if (/\s/.test(trimmed)) {
    return { kind: 'not_address' };
  }

  let candidate = trimmed;
  if (mode === 'scan') {
    if (!/^https:\/\//i.test(candidate)) {
      return { kind: 'not_address' };
    }
  } else {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
      if (!/^https:\/\//i.test(candidate)) {
        return { kind: 'not_address' };
      }
    } else {
      candidate = `https://${candidate}`;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      return { kind: 'not_address' };
    }
    return { kind: 'ok', url: `https://${parsed.host}` };
  } catch {
    return { kind: 'not_address' };
  }
}

/**
 * Probe `<url>/api/v1/health` without authentication and confirm `app === 'cypherlog'`.
 * On Android native, delegates to Java `HttpsURLConnection` so TLS and DNS failures are
 * classified accurately while respecting `network_security_config.xml`.
 */
export async function probeServerHealth(url: string): Promise<HealthProbeResult> {
  if (isNativeApp()) {
    return ServerOnboarding.probeHealth({ url });
  }
  try {
    const res = await fetch(`${url}/api/v1/health`, {
      signal: AbortSignal.timeout(15_000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return { status: 'wrong_app' };
    const json = (await res.json()) as { app?: unknown; version?: unknown };
    if (json && json.app === 'cypherlog') {
      return {
        status: 'ok',
        app: 'cypherlog',
        version: typeof json.version === 'string' ? json.version : undefined,
      };
    }
    return { status: 'wrong_app' };
  } catch {
    return { status: 'no_answer' };
  }
}
