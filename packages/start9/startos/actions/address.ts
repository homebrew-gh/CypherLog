import { storeJson } from '../fileModels/store.json'
import { sdk } from '../sdk'
import { uiAddresses } from '../utils'

const { InputSpec, Value } = sdk

const AUTO = 'auto'

/**
 * The server ties sign-in to one address (BACKEND §3: the NIP-98 `u` tag and the Origin of
 * browser writes must match it). This picks which of the web UI's addresses that is.
 */
export const chooseAddress = sdk.Action.withInput(
  'choose-address',

  async () => ({
    name: 'Choose Sign-in Address',
    description:
      'CypherLog accepts sign-ins at one address. Pick the one you open it at (in the browser and in the Android app). Automatic uses a public domain if you added one, else this server’s .local address.',
    warning:
      'People signed in at another address are asked to sign in again there. The server restarts.',
    allowedStatuses: 'any',
    group: 'Access',
    visibility: 'enabled',
  }),

  async ({ effects }) => {
    const addresses = (await uiAddresses(effects).once()) ?? []
    const values: Record<string, string> = { [AUTO]: `Automatic (${addresses[0] ?? 'none yet'})` }
    for (const a of addresses) values[a] = a
    return InputSpec.of({
      address: Value.select({
        name: 'Address',
        description: 'The address you type into the browser or the Android app.',
        default: AUTO,
        values,
      }),
    })
  },

  async () => {
    const s = await storeJson.read().once()
    return { address: s?.publicUrl || AUTO }
  },

  async ({ effects, input }) => {
    await storeJson.merge(effects, { publicUrl: input.address === AUTO ? '' : input.address })
    return null
  },
)
