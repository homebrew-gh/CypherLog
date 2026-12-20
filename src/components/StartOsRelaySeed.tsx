import { useEffect, useState } from 'react';
import { useAppContext } from '@/hooks/useAppContext';
import { DEFAULT_RELAY_METADATA_ENTRIES } from '@/lib/defaultAppRelays';
import { parseStartOsConfig, pickBrowserRelayUrl, withStartOsRelay } from '@/lib/startOsRelay';

/**
 * On StartOS, /startos.json lists the local Haven or Nostr RS Relay LAN address.
 * Elsewhere the file is absent and this component does nothing.
 * The relay is added as a normal encrypted relay. Marking it private (plaintext) stays a manual choice.
 */
export function StartOsRelaySeed() {
  const { config, updateConfig } = useAppContext();
  const [relayUrl, setRelayUrl] = useState<string | null>(null);
  const relayKey = config.relayMetadata.relays.map((relay) => relay.url).join('|');

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    fetch('/startos.json', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return null;
        return parseStartOsConfig(await response.json());
      })
      .then((config) => {
        if (cancelled || !config) return;
        const url = pickBrowserRelayUrl(config.relays);
        if (url) setRelayUrl(url);
      })
      .catch(() => {
        // Missing on the public site and in local dev.
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!relayUrl) return;
    updateConfig((raw) => {
      const current = raw.relayMetadata?.relays ?? DEFAULT_RELAY_METADATA_ENTRIES;
      const relays = withStartOsRelay(current, relayUrl);
      if (relays === current) return raw;
      return {
        ...raw,
        relayMetadata: {
          relays,
          updatedAt: raw.relayMetadata?.updatedAt ?? 0,
        },
      };
    });
  }, [relayUrl, relayKey, updateConfig]);

  return null;
}
