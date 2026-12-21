import React, { useEffect, useMemo, useRef } from 'react';
import { NostrEvent, NostrFilter, NPool, NRelay1 } from '@nostrify/nostrify';
import { NostrContext } from '@nostrify/react';
import { useAppContext } from '@/hooks/useAppContext';
import { logger } from '@/lib/logger';
import { DEFAULT_PUBLIC_READ_RELAY_URLS } from '@/lib/defaultAppRelays';

interface NostrProviderProps {
  children: React.ReactNode;
}

const NostrProvider: React.FC<NostrProviderProps> = ({ children }) => {
  const { config } = useAppContext();

  const relayMetadataRef = useRef({ relays: config.relayMetadata.relays });
  relayMetadataRef.current = { relays: config.relayMetadata.relays };

  // Keep a single pool alive for NIP-46 bunker sign-in without unmounting the app on tab hide.
  const poolInstance = useMemo(() => {
    logger.log('[NostrProvider] Initializing NPool');
    return new NPool({
      open(url: string) {
        logger.log('[NostrProvider] Opening relay connection');
        return new NRelay1(url);
      },
      reqRouter(filters: NostrFilter[]) {
        const routes = new Map<string, NostrFilter[]>();
        const { relays } = relayMetadataRef.current;
        const readRelays = relays.filter((r) => r.read).map((r) => r.url);
        const orderedRead =
          readRelays.length > 0 ? readRelays : [...DEFAULT_PUBLIC_READ_RELAY_URLS];
        for (const url of orderedRead) {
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
    <NostrContext.Provider value={{ nostr: poolInstance } as unknown as React.ComponentProps<typeof NostrContext.Provider>['value']}>
      {children}
    </NostrContext.Provider>
  );
};

export default NostrProvider;