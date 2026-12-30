import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.4.0:0',
  releaseNotes: {
    en_US:
      '0.4.0: Back up before updating: includes database migration (0005) for utility readings so 0.3.4 cannot open the data afterwards. Adds Utilities tracking for electric, gas, water, propane, and solar bills with usage trends and MCP utility_summary; Android PIN/biometric app lock with an encrypted-at-rest local vault; streamlined shared onboarding across StartOS (fresh-install Create First Account prompt and password-first bootstrap with copyable username and password), web (Getting started checklist, password-first sign-in, Change password warning, and standardized empty screens), and Android (local QR scanner for StartOS server addresses, strict TLS certificate setup step, and offline-preserving server address changes); removes private-key (nsec) paste/upload from sign-in; standardizes the app name to CypherLog; and bumps the service worker cache to v10. Install the matching Android APK from this same release. Direct upgrade from 0.2.x/0.3.x; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
