import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.3.0:0',
  releaseNotes: {
    en_US:
      '0.3.0: Adds the Needs Attention dashboard with usage-based due tracking and 1-tap maintenance completion; surfaces Household members & invitations, notification alerts, the Drafts approval inbox, AI Assistant (MCP) & API tokens, and Account & Security settings; expands Cmd+K global search with Quick Actions; adds Home Essentials and a printable House & Pet Sitter Reference sheet; unifies detail pages and consolidates Settings; and surfaces My Stuff item category/model/serial/notes fields. Direct upgrade from 0.2.x; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
