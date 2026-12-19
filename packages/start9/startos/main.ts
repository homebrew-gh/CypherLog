import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  canonicalInternalRelayUrl,
  relayCandidates,
  relayUrlsFromInterface,
} from './relay'
import { uiPort } from './utils'

type DetectedRelay = {
  label: string
  url: string | null
  internal: string
}

function dedupeDetectedRelays(relays: DetectedRelay[]): DetectedRelay[] {
  const seen = new Set<string>()
  return relays.filter((relay) => {
    if (seen.has(relay.internal)) return false
    seen.add(relay.internal)
    return true
  })
}

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting CypherLog'))

  const detected: DetectedRelay[] = []
  for (const candidate of relayCandidates) {
    const formattedUrls = await sdk.serviceInterface
      .get(
        effects,
        { id: candidate.interfaceId, packageId: candidate.packageId },
        (i) => i?.addressInfo?.format() ?? null,
      )
      .const()

    const parsed = relayUrlsFromInterface(
      formattedUrls,
      canonicalInternalRelayUrl(candidate),
    )
    if (!parsed) continue
    detected.push({
      label: candidate.label,
      url: parsed.url,
      internal: parsed.internal,
    })
  }
  const relays = dedupeDetectedRelays(detected)

  if (relays.length > 0) {
    console.info(
      `Linked relays: ${relays
        .map((relay) => `${relay.label}@${relay.url ?? relay.internal}`)
        .join(', ')}`,
    )
  } else {
    console.info(
      'No local Nostr relay detected — add a wss:// relay in CypherLog settings',
    )
  }

  const subcontainer = await sdk.SubContainer.of(
    effects,
    { imageId: 'main' },
    sdk.Mounts.of().mountVolume({
      volumeId: 'main',
      subpath: null,
      mountpoint: '/data',
      readonly: false,
    }),
    'cypherlog-sub',
  )

  return sdk.Daemons.of(effects).addDaemon('primary', {
    subcontainer,
    exec: {
      command: ['/usr/local/bin/cypherlog-web'],
      env: {
        CL_DETECTED_RELAYS_JSON: JSON.stringify(relays),
      },
    },
    ready: {
      display: i18n('Web UI'),
      fn: () =>
        sdk.healthCheck.checkPortListening(effects, uiPort, {
          successMessage: i18n('The CypherLog web UI is ready'),
          errorMessage: i18n('The CypherLog web UI is not ready'),
        }),
    },
    requires: [],
  })
})
