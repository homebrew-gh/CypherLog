import { useCallback, useEffect, useState } from 'react';

import { authorizedBlobUrl, isServerUrl } from '@/lib/api/client';
import { getSessionToken } from '@/lib/api/server';

const MAX_CACHED_BLOBS = 48;

interface CachedBlobEntry {
  blobUrl: string;
  refs: number;
  token: string;
}

const cachedBlobs = new Map<string, CachedBlobEntry>();
const inFlightFetches = new Map<string, Promise<string>>();

function safeRevoke(blobUrl: string): void {
  try {
    URL.revokeObjectURL(blobUrl);
  } catch {
    // ignore
  }
}

function purgeOtherTokens(activeToken: string): void {
  for (const [key, entry] of cachedBlobs) {
    if (entry.token !== activeToken && entry.refs === 0) {
      cachedBlobs.delete(key);
      safeRevoke(entry.blobUrl);
    }
  }
}

function evictOverflow(): void {
  if (cachedBlobs.size <= MAX_CACHED_BLOBS) return;
  for (const [key, entry] of cachedBlobs) {
    if (cachedBlobs.size <= MAX_CACHED_BLOBS) break;
    if (entry.refs === 0) {
      cachedBlobs.delete(key);
      safeRevoke(entry.blobUrl);
    }
  }
}

/** Revoke all cached authorized blob URLs and clear in-flight tracking. */
export function clearAuthorizedBlobCache(): void {
  for (const entry of cachedBlobs.values()) {
    safeRevoke(entry.blobUrl);
  }
  cachedBlobs.clear();
  inFlightFetches.clear();
}

/**
 * A URL an `<img>` or `<iframe>` can load. A server file needs the session's token when the app
 * signs in with a bearer token (Android), so it is fetched and shown as a cached `blob:` URL;
 * every other URL (a server file on the web, where the cookie goes with it, or a link elsewhere)
 * is unchanged. Until the fetch finishes the result is `undefined`.
 */
export function useAuthorizedUrl(url: string): {
  url: string | undefined;
  failed: boolean;
  retry: () => void;
} {
  const token = getSessionToken();
  const needsToken = !!url && isServerUrl(url) && !!token;
  const bareUrl = url ? url.split('#')[0] : '';
  const cacheKey = needsToken ? `${token}\0${bareUrl}` : '';

  const [retryTick, setRetryTick] = useState(0);
  const [state, setState] = useState<{ key: string; blob?: string; failed: boolean }>({
    key: '',
    failed: false,
  });

  // Read-only lookup during render; LRU ordering is updated inside useEffect.
  const cachedUrl = cacheKey ? cachedBlobs.get(cacheKey)?.blobUrl : undefined;

  const retry = useCallback(() => {
    if (!cacheKey) return;
    const existing = cachedBlobs.get(cacheKey);
    if (existing && existing.refs <= 1) {
      cachedBlobs.delete(cacheKey);
    }
    inFlightFetches.delete(cacheKey);
    setState({ key: cacheKey, blob: undefined, failed: false });
    setRetryTick((tick) => tick + 1);
  }, [cacheKey]);

  useEffect(() => {
    if (!needsToken || !cacheKey || !token) return;

    purgeOtherTokens(token);

    let cancelled = false;
    let retainedEntry: CachedBlobEntry | undefined;

    const release = () => {
      if (!retainedEntry) return;
      const entry = retainedEntry;
      retainedEntry = undefined;
      entry.refs = Math.max(0, entry.refs - 1);
      if (entry.refs === 0 && cachedBlobs.get(cacheKey) !== entry) {
        safeRevoke(entry.blobUrl);
      }
      evictOverflow();
    };

    const existing = cachedBlobs.get(cacheKey);
    if (existing) {
      existing.refs += 1;
      retainedEntry = existing;
      // Touch entry for LRU order.
      cachedBlobs.delete(cacheKey);
      cachedBlobs.set(cacheKey, existing);
      setState({ key: cacheKey, blob: existing.blobUrl, failed: false });
      return () => {
        cancelled = true;
        release();
      };
    }

    let request = inFlightFetches.get(cacheKey);
    if (!request) {
      request = authorizedBlobUrl(url).finally(() => {
        if (inFlightFetches.get(cacheKey) === request) {
          inFlightFetches.delete(cacheKey);
        }
      });
      inFlightFetches.set(cacheKey, request);
    }

    request
      .then((blobUrl) => {
        let entry = cachedBlobs.get(cacheKey);
        if (!entry) {
          entry = { blobUrl, refs: 0, token };
          cachedBlobs.set(cacheKey, entry);
        } else if (entry.blobUrl !== blobUrl) {
          safeRevoke(blobUrl);
        }

        if (!cancelled) {
          entry.refs += 1;
          retainedEntry = entry;
          setState({ key: cacheKey, blob: entry.blobUrl, failed: false });
        }
        evictOverflow();
      })
      .catch(() => {
        if (!cancelled) {
          setState({ key: cacheKey, blob: undefined, failed: true });
        }
      });

    return () => {
      cancelled = true;
      release();
    };
  }, [url, needsToken, cacheKey, token, retryTick]);

  // Recover automatically if the device/VPN reconnects after a transient failure.
  useEffect(() => {
    if (!needsToken || state.key !== cacheKey || !state.failed) return;
    if (typeof window === 'undefined') return;
    const onOnline = () => retry();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [needsToken, state.key, state.failed, cacheKey, retry]);

  if (!needsToken) return { url, failed: false, retry };
  if (cachedUrl) return { url: cachedUrl, failed: false, retry };
  return state.key === cacheKey
    ? { url: state.blob, failed: state.failed, retry }
    : { url: undefined, failed: false, retry };
}
