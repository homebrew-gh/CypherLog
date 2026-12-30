import { sdk } from '../sdk'
import { setDependencies } from '../dependencies'
import { setInterfaces } from '../interfaces'
import { versionGraph } from '../versions'
import { actions } from '../actions'
import { createAdmin } from '../actions/accounts'
import { restoreInit } from '../backups'

const promptFirstAccount = sdk.setupOnInit(async (effects, kind) => {
  if (kind !== 'install') return
  await sdk.action.createOwnTask(effects, createAdmin, 'critical', {
    reason: 'Create your account before starting CypherLog.',
  })
})

export const init = sdk.setupInit(
  restoreInit,
  versionGraph,
  setInterfaces,
  setDependencies,
  actions,
  promptFirstAccount,
)

export const uninit = sdk.setupUninit(versionGraph)
