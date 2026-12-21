import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.3.1:0',
  releaseNotes: {
    en_US:
      '0.3.1: Fixes a StartOS startup crash loop caused by IPv6 link-local addresses (e.g. fe80::...%zone) being passed in CYPHERLOG_ALSO_URLS by filtering to reachable non-local HTTP(S) addresses; adds native Android daily reminder notifications (with hybrid server check and offline fallback). Direct upgrade from 0.2.x/0.3.0; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
