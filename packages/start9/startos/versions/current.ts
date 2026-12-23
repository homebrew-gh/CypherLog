import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.3.2:0',
  releaseNotes: {
    en_US:
      '0.3.2: Back up before updating: 0.3.1 cannot open the data afterwards. New layouts for the computer and the phone: a side menu and wide workspaces on a computer; on a phone, tabs along the bottom, a + button to log or add things, and a new Home. With FiatLife on the same server, payments you link there show on the company or project they were for, with what is left of the budget, and you can add a receipt to each one. Connect the two in both apps under Settings, Connected apps. The Android app fills the screen edge to edge, and Back closes what is open before leaving the app; install it from the same release. Also displays the app version in a shared footer across every screen; updates FAQ, Privacy Policy, Terms of Use, and License with theme-aware styling and current self-hosted/Android features; removes remaining Shakespeare and legacy Nostr/website references; fetches currency exchange rates directly; and bumps the service worker cache to v7 so browsers automatically pick up the latest bundle. Direct upgrade from 0.2.x/0.3.x; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
