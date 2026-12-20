import { sdk } from '../sdk'
import { createAdmin, reclaimAccount } from './accounts'
import { chooseAddress } from './address'

export const actions = sdk.Actions.of()
  .addAction(createAdmin)
  .addAction(chooseAddress)
  .addAction(reclaimAccount)
