import { sdk } from './sdk'

/** No dependencies: the server keeps its own data. A relay for notifications is just a URL in the app. */
export const setDependencies = sdk.setupDependencies(async () => ({}))
