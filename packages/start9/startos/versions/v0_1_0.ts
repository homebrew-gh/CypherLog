import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** The 0.1.x package: nginx serving the relay-era site. Kept so an install of it can update. */
export const v0_1_0 = VersionInfo.of({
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
