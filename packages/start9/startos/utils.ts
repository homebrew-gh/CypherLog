import { T } from '@start9labs/start-sdk'
import { sdk } from './sdk'

/** The CypherLog server listens here inside the container (CYPHERLOG_LISTEN in the image). */
export const uiPort = 3000

/** The server's data folder, a subfolder of the `main` volume mounted at /data. */
export const dataDir = '/data/server'

/** The volume mount every subcontainer uses. */
export const mounts = () =>
  sdk.Mounts.of().mountVolume({
    volumeId: 'main',
    subpath: null,
    mountpoint: '/data',
    readonly: false,
  })

/**
 * The web UI's HTTPS addresses, best first: a public domain (a certificate phones trust), then
 * the LAN `.local` address, then any other HTTPS address. The server accepts one public URL
 * (BACKEND §3: the NIP-98 `u` tag and the Origin of cookie writes must match it), so this list
 * is what the "Choose Sign-in Address" action offers.
 */
export const uiAddresses = (effects: T.Effects) =>
  sdk.serviceInterface.getOwn(effects, 'ui', (i) => {
    const info = i?.addressInfo
    if (!info) return [] as string[]
    const domain = info
      .filter({ visibility: 'public', kind: 'domain', predicate: (h) => h.ssl })
      .format()
    const lan = info.filter({ kind: 'mdns', predicate: (h) => h.ssl }).format()
    const ssl = info.filter({ predicate: (h) => h.ssl }).format()
    const all = info.format()
    const out: string[] = []
    for (const u of [...domain, ...lan, ...ssl, ...all]) {
      const clean = u.replace(/\/+$/, '')
      if (!out.includes(clean)) out.push(clean)
    }
    return out
  })
