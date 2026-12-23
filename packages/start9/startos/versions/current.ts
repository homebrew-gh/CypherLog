import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.3.3:0',
  releaseNotes: {
    en_US:
      '0.3.3: Fixes Android server-hosted photos (such as pet photos) flashing or getting stuck on "Retry" by caching bearer-authenticated media in session, gating image render until resolved, and retrying cleanly when reconnecting; removes remaining legacy Blossom code and naming; moves FAQ, Privacy Policy, Terms of Use, and MIT License into the mobile hamburger menu while keeping the version footer on every screen; and bumps the service worker cache to v8. Direct upgrade from 0.2.x/0.3.x; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
