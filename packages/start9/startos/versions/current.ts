import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.2.0:0',
  releaseNotes: {
    en_US:
      'CypherLog now runs its own server on your StartOS box and keeps your records there, instead of on Nostr relays. Data from 0.1.x lived on your relay and is not moved; enter it again in the app. Use "Create First Account" to get in, and "Choose Sign-in Address" if you open CypherLog at an address other than the default. Haven and Nostr RS Relay are no longer needed.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
