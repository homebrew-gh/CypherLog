import { fiatlifeUrl } from './fiatlife'
import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import { mounts, normalizePublicUrl, uiAddresses, uiPort } from './utils'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting CypherLog'))

  // Reading both with const() restarts the server when either changes.
  const chosen = normalizePublicUrl(await storeJson.read((s) => s.publicUrl).const(effects))
  const addresses = (await uiAddresses(effects).const()) ?? []
  const publicUrl = chosen || addresses[0] || `http://localhost:${uiPort}`
  // The server answers at every address StartOS gives the web UI (LAN, StartTunnel, Tor, …);
  // the chosen one is only what links (invitations, password resets) are built from (P8).
  const also = addresses.filter((a) => a !== publicUrl)
  console.info(`Link address: ${publicUrl}; also answering at: ${also.join(', ') || 'none'}`)

  const fiatlife = await fiatlifeUrl(effects)

  const subcontainer = await sdk.SubContainer.of(
    effects,
    { imageId: 'main' },
    mounts(),
    'cypherlog-sub',
  )

  return sdk.Daemons.of(effects).addDaemon('primary', {
    subcontainer,
    exec: {
      command: ['/usr/local/bin/cypherlog-run', 'serve'],
      env: {
        CYPHERLOG_PUBLIC_URL: publicUrl,
        CYPHERLOG_ALSO_URLS: also.join(','),
        // The server refuses private addresses unless they are listed.
        ...(fiatlife
          ? { CYPHERLOG_PEER_FIATLIFE_URL: fiatlife, CYPHERLOG_OUTBOUND_ALLOW: new URL(fiatlife).hostname }
          : {}),
      },
    },
    ready: {
      display: i18n('Web UI'),
      fn: async () => {
        try {
          const res = await fetch(`http://localhost:${uiPort}/api/v1/health`)
          return res.ok
            ? { result: 'success', message: i18n('The CypherLog web UI is ready') }
            : { result: 'failure', message: i18n('The CypherLog web UI is not ready') }
        } catch {
          return { result: 'starting', message: i18n('Starting CypherLog') }
        }
      },
    },
    requires: [],
  })
})
