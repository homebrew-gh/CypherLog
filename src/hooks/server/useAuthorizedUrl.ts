import { useEffect, useState } from 'react';

import { authorizedBlobUrl, isServerUrl } from '@/lib/api/client';
import { getSessionToken } from '@/lib/api/server';

/**
 * A URL an `<img>` or `<iframe>` can load. A server file needs the session's token when the app
 * signs in with a bearer token (Android), so it is fetched and shown as a `blob:` URL; every other
 * URL (a server file on the web, where the cookie goes with it, or a link elsewhere) is unchanged.
 * Until the fetch finishes the result is `undefined`.
 */
export function useAuthorizedUrl(url: string): { url: string | undefined; failed: boolean } {
  const needsToken = !!url && isServerUrl(url) && !!getSessionToken();
  const [state, setState] = useState<{ src: string; blob?: string; failed: boolean }>({ src: '', failed: false });

  useEffect(() => {
    if (!needsToken) return;
    const ctl = new AbortController();
    let made: string | undefined;
    authorizedBlobUrl(url, ctl.signal)
      .then((blob) => {
        made = blob;
        setState({ src: url, blob, failed: false });
      })
      .catch((e) => {
        if (!ctl.signal.aborted) setState({ src: url, failed: true });
        void e;
      });
    return () => {
      ctl.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [url, needsToken]);

  if (!needsToken) return { url, failed: false };
  return state.src === url ? { url: state.blob, failed: state.failed } : { url: undefined, failed: false };
}
