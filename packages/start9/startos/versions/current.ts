import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.3.2:0',
  releaseNotes: {
    en_US:
      '0.3.2: Displays the app version in a shared footer across every screen; updates FAQ, Privacy Policy, Terms of Use, and License with theme-aware styling and current self-hosted/Android features; removes remaining Shakespeare and legacy Nostr/website references; fetches currency exchange rates directly; and bumps the service worker cache to v7 so browsers automatically pick up the latest bundle. Direct upgrade from 0.2.x/0.3.x; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
