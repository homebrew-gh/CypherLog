import { relayCandidates } from './relay'
import { sdk } from './sdk'

type RunningDependency = {
  kind: 'running'
  versionRange: '*'
  healthChecks: []
}

/**
 * Relay packages are optional. Once one is installed, require it to be running
 * so StartOS lists the link without flagging a missing relay on a fresh install.
 */
export const setDependencies = sdk.setupDependencies(async ({ effects }) => {
  const installed = async (packageId: string, id: string) =>
    (await sdk.serviceInterface
      .get(effects, { id, packageId }, (i) => !!i)
      .const()) ?? false

  const deps: {
    haven?: RunningDependency
    'nostr-rs-relay'?: RunningDependency
  } = {}
  const seen = new Set<string>()
  for (const candidate of relayCandidates) {
    if (candidate.packageId !== 'haven' && candidate.packageId !== 'nostr-rs-relay') {
      continue
    }
    if (seen.has(candidate.packageId)) continue
    if (await installed(candidate.packageId, candidate.interfaceId)) {
      seen.add(candidate.packageId)
      deps[candidate.packageId] = {
        kind: 'running',
        versionRange: '*',
        healthChecks: [],
      }
    }
  }
  return deps
})
