import { useCallback } from 'react';
import { isServerUrl } from '@/lib/api/client';
import { UPLOAD_SCHEME, uploadPreviewUrl } from '@/lib/api/fileRefs';
import { useAuthorizedUrl } from '@/hooks/server/useAuthorizedUrl';

interface UseMediaUrlResult {
  /** The resolved URL to use for rendering */
  currentUrl: string;
  /** Whether the URL is currently being resolved */
  isLoading: boolean;
  /** Whether the URL failed to resolve */
  hasFailed: boolean;
  /** Reset hook state and retry resolving server URLs */
  reset: () => void;
}

/**
 * Resolves a file URL for display:
 * - Fresh uploads (`cypherlog-file:...`) resolve to their local object URL preview.
 * - CypherLog server files resolve through `useAuthorizedUrl` (handles Android bearer auth).
 * - External URLs are passed through directly.
 */
export function useMediaUrl(originalUrl: string): UseMediaUrlResult {
  const authorized = useAuthorizedUrl(originalUrl);
  const { retry } = authorized;
  const isServer = !!originalUrl && isServerUrl(originalUrl);
  const reset = useCallback(() => {
    if (isServer) retry();
  }, [isServer, retry]);

  if (originalUrl?.startsWith(UPLOAD_SCHEME)) {
    const local = uploadPreviewUrl(originalUrl);
    return {
      currentUrl: local ?? '',
      isLoading: false,
      hasFailed: !local,
      reset,
    };
  }

  if (isServer) {
    return {
      currentUrl: authorized.url ?? '',
      isLoading: authorized.url === undefined && !authorized.failed,
      hasFailed: authorized.failed,
      reset,
    };
  }

  return {
    currentUrl: originalUrl,
    isLoading: false,
    hasFailed: !originalUrl,
    reset,
  };
}
