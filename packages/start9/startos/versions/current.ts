import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

/** Latest wrapper revision. Bump `version` in place unless a data migration is required. */
export const current = VersionInfo.of({
  version: '0.3.4:0',
  releaseNotes: {
    en_US:
      '0.3.4: Back up before updating: includes database migrations (0003 and 0004) so 0.3.3 cannot open the data afterwards. Adds a dedicated Edit Log Entry flow to edit past maintenance completions and attach or replace receipts retroactively; mileage/hours-only vehicle maintenance schedules; recurring pet care tracking for vaccines, prescriptions/preventatives, and general care synced directly from Vet Visits and included in Android daily reminders; an automatic Vehicle Service Snapshot showing age and mileage/hours since last service per component with multi-tag selection on logs and schedules; mobile polish (Home/Vehicle target switcher in Schedule Maintenance, optional receipt attachment on new schedule baselines, clearer Log Task and Add Recurring buttons); and bumps the service worker cache to v9. Install the matching Android APK from this same release. Direct upgrade from 0.2.x/0.3.x; data from relay-era 0.1.x is not migrated.',
  },
  migrations: {
    // 0.1.x kept nothing on the volume (the site read and wrote relays), so there is nothing to
    // carry over; the server creates its data folder on first start.
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
