import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.1.0:0',
  releaseNotes: {
    en_US:
      'First StartOS package. Serves the CypherLog website and, when Haven or Nostr RS Relay is installed on this server, adds that relay’s LAN address to the app.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
