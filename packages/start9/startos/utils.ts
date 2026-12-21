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
 * True when `raw` is a single http(s) URL that strict parsers (Node `URL`, Rust `url::Url`) accept.
 * Rejects commas (env list separator) and IPv6 link-local zone IDs like `[fe80::1%3]`.
 */
export const isValidHttpUrl = (raw: string): boolean => {
  if (!raw || raw.includes(',')) return false
  try {
    const u = new URL(raw)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** Trim trailing slashes from a stored public URL, returning '' if missing or invalid. */
export const normalizePublicUrl = (raw: string | null | undefined): string => {
  const clean = (raw ?? '').trim().replace(/\/+$/, '')
  return isValidHttpUrl(clean) ? clean : ''
}

/**
 * The web UI's reachable HTTPS/HTTP addresses, best first: a public domain (a certificate phones
 * trust), then the LAN `.local` address, then any other non-local address. Localhost, link-local
 * (IPv6 `fe80::/10` with `%zone`), and LXC bridge addresses are excluded. The server answers at
 * all of them (P8); the "Choose Link Address" action picks which one links are built from.
 */
export const uiAddresses = (effects: T.Effects) =>
  sdk.serviceInterface.getOwn(effects, 'ui', (i) => {
    const info = i?.addressInfo
    if (!info) return [] as string[]
    const reachable = info.nonLocal
    const domain = reachable
      .filter({ visibility: 'public', kind: 'domain', predicate: (h) => h.ssl })
      .format()
    const lan = reachable.filter({ kind: 'mdns', predicate: (h) => h.ssl }).format()
    const ssl = reachable.filter({ predicate: (h) => h.ssl }).format()
    const all = reachable.format()
    const out: string[] = []
    for (const u of [...domain, ...lan, ...ssl, ...all]) {
      const clean = u.trim().replace(/\/+$/, '')
      if (isValidHttpUrl(clean) && !out.includes(clean)) out.push(clean)
    }
    return out
  })
