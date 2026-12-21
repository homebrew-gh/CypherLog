import { useCallback } from 'react';
import { isServerUrl } from '@/lib/api/client';
import { UPLOAD_SCHEME, uploadPreviewUrl } from '@/lib/api/fileRefs';
import { useAuthorizedUrl } from '@/hooks/server/useAuthorizedUrl';

interface UseBlossomUrlResult {
  /** The resolved URL to use for rendering */
  currentUrl: string;
  /** Whether the URL is currently being resolved */
  isLoading: boolean;
  /** Whether the URL failed to resolve */
  hasFailed: boolean;
  /** Reset hook state */
  reset: () => void;
}

/**
 * Resolves a file URL for display:
 * - Fresh uploads (`cypherlog-file:...`) resolve to their local object URL preview.
 * - CypherLog server files resolve through `useAuthorizedUrl` (handles Android bearer auth).
 * - External URLs are passed through directly.
 */
export function useBlossomUrl(originalUrl: string): UseBlossomUrlResult {
  const authorized = useAuthorizedUrl(originalUrl);
  const reset = useCallback(() => {}, []);

  if (originalUrl?.startsWith(UPLOAD_SCHEME)) {
    const local = uploadPreviewUrl(originalUrl);
    return {
      currentUrl: local ?? '',
      isLoading: false,
      hasFailed: !local,
      reset,
    };
  }

  if (originalUrl && isServerUrl(originalUrl)) {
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
