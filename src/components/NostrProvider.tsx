import React, { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { NostrEvent, NostrFilter, NPool, NRelay1 } from '@nostrify/nostrify';
import { NostrContext } from '@nostrify/react';
import type { NUser } from '@nostrify/react/login';
import { useAppContext } from '@/hooks/useAppContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { isOwnedRelayReadKind } from '@/lib/privateRelayKinds';
import { logger } from '@/lib/logger';
import { DEFAULT_PUBLIC_READ_RELAY_URLS } from '@/lib/defaultAppRelays';

/** Setter for private relay URLs; kept as a compatibility context for legacy callers */
export const SetPrivateRelayUrlsContext = createContext<((urls: string[]) => void) | null>(null);

/** NIP-42 auth kind for relay authentication */
const NIP42_AUTH_KIND = 22242;

/** Ref type for the current user's signer (used by NIP-42 auth callback). */
type SignerRef = React.MutableRefObject<NUser['signer'] | null | undefined>;

/**
 * Updates signerRef and currentUserPubkeyRef from useCurrentUser. Must be a child of NostrContext.Provider
 * so useCurrentUser (which uses useNostr) has access to the pool.
 */
function SignerRefUpdater({
  signerRef,
  currentUserPubkeyRef,
}: {
  signerRef: SignerRef;
  currentUserPubkeyRef: React.MutableRefObject<string | null>;
}) {
  const { user } = useCurrentUser();
  useEffect(() => {
    signerRef.current = user?.signer ?? null;
    currentUserPubkeyRef.current = user?.pubkey ?? null;
    return () => {
      signerRef.current = null;
      currentUserPubkeyRef.current = null;
    };
  }, [user?.signer, user?.pubkey, signerRef, currentUserPubkeyRef]);
  return null;
}

interface NostrProviderProps {
  children: React.ReactNode;
}

const NostrProvider: React.FC<NostrProviderProps> = ({ children }) => {
  const { config } = useAppContext();
  const [privateRelayUrls, setPrivateRelayUrls] = useState<string[]>([]);

  const signerRef = useRef<NUser['signer'] | null>(null);
  const currentUserPubkeyRef = useRef<string | null>(null);

  const mergedRelays = useMemo(() => {
    const privateSet = new Set(privateRelayUrls);
    const relays = config.relayMetadata.relays;
    return [...relays].sort((a, b) => {
      const aPrivate = privateSet.has(a.url);
      const bPrivate = privateSet.has(b.url);
      if (aPrivate && !bPrivate) return -1;
      if (!aPrivate && bPrivate) return 1;
      return 0;
    });
  }, [config.relayMetadata.relays, privateRelayUrls]);

  const relayMetadataRef = useRef({ relays: mergedRelays });
  const privateRelayUrlsRef = useRef<string[]>([]);

  relayMetadataRef.current = { relays: mergedRelays };
  privateRelayUrlsRef.current = privateRelayUrls;

  // Keep a single pool alive for NIP-46 bunker sign-in without unmounting the app on tab hide.
  const poolInstance = useMemo(() => {
    logger.log('[NostrProvider] Initializing NPool');
    return new NPool({
      open(url: string) {
        logger.log('[NostrProvider] Opening relay connection');
        return new NRelay1(url, {
          auth: async (challenge: string) => {
            const signer = signerRef.current;
            if (!signer) {
              throw new Error('NIP-42 auth requires login');
            }
            return signer.signEvent({
              kind: NIP42_AUTH_KIND,
              content: '',
              tags: [
                ['relay', url],
                ['challenge', challenge],
              ],
              created_at: Math.floor(Date.now() / 1000),
            });
          },
        });
      },
      reqRouter(filters: NostrFilter[]) {
        const routes = new Map<string, NostrFilter[]>();
        const { relays } = relayMetadataRef.current;
        const privateSet = new Set(privateRelayUrlsRef.current);
        const currentUser = currentUserPubkeyRef.current;
        const publicReadRelays = relays
          .filter((r) => r.read && !privateSet.has(r.url))
          .map((r) => r.url);
        const privateReadRelays = relays
          .filter((r) => r.read && privateSet.has(r.url))
          .map((r) => r.url);

        const isOwnedDataFilter = (f: NostrFilter) =>
          currentUser &&
          f.authors?.length === 1 &&
          f.authors[0] === currentUser &&
          (!f.kinds?.length || f.kinds.every((k) => isOwnedRelayReadKind(k)));
        const includePrivateForReads = privateReadRelays.length > 0 && filters.some(isOwnedDataFilter);

        if (includePrivateForReads) {
          for (const url of privateReadRelays) routes.set(url, filters);
        }
        const orderedPublic =
          publicReadRelays.length > 0 ? [...publicReadRelays] : [...DEFAULT_PUBLIC_READ_RELAY_URLS];
        for (const url of orderedPublic) {
          routes.set(url, filters);
        }
        return routes;
      },
      eventRouter(_event: NostrEvent) {
        const { relays } = relayMetadataRef.current;
        const writeRelays = relays.filter((r) => r.write).map((r) => r.url);
        return [...new Set(writeRelays)];
      },
    });
  }, []);

  useEffect(() => {
    return () => {
      void poolInstance.close();
    };
  }, [poolInstance]);

  return (
    <SetPrivateRelayUrlsContext.Provider value={setPrivateRelayUrls}>
      <NostrContext.Provider value={{ nostr: poolInstance } as unknown as React.ComponentProps<typeof NostrContext.Provider>['value']}>
        <SignerRefUpdater signerRef={signerRef} currentUserPubkeyRef={currentUserPubkeyRef} />
        {children}
      </NostrContext.Provider>
    </SetPrivateRelayUrlsContext.Provider>
  );
};

export default NostrProvider;