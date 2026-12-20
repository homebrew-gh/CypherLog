import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.2.1:0',
  releaseNotes: {
    en_US:
      '0.2.1: CypherLog now works at every address StartOS gives it (at home, through StartTunnel, over Tor), so changes like picture uploads no longer fail with "forbidden" at a second address. Pictures show right after you upload them, and the package icon matches the Android app. 0.2.0: CypherLog now runs its own server on your StartOS box and keeps your records there, instead of on Nostr relays. Data from 0.1.x lived on your relay and is not moved; enter it again in the app. Use "Create First Account" to get in, Haven and Nostr RS Relay are no longer needed.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
