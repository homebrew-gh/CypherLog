import { setupManifest } from '@start9labs/start-sdk'
import { installAlert, long, short } from './i18n'

export const manifest = setupManifest({
  id: 'cypherlog',
  title: 'CypherLog',
  license: 'MIT',
  packageRepo: 'https://github.com/homebrew-gh/CypherLog',
  upstreamRepo: 'https://github.com/homebrew-gh/CypherLog',
  marketingUrl: 'https://github.com/homebrew-gh/CypherLog',
  donationUrl: null,
  description: { short, long },
  volumes: ['main'],
  images: {
    main: {
      source: {
        dockerBuild: {
          dockerfile: 'packages/start9/image/Dockerfile',
          workdir: '../..',
        },
      },
      arch: ['x86_64', 'aarch64'],
    },
  },
  alerts: {
    install: installAlert,
    update: null,
    uninstall: null,
    restore: null,
    start: null,
    stop: null,
  },
  dependencies: {
    haven: {
      description:
        'Preferred local Nostr relay. Haven also stores Blossom files for receipts and photos.',
      optional: true,
      s9pk: null,
      metadata: {
        title: 'Haven',
        icon: '../assets/haven.svg',
      },
    },
    'nostr-rs-relay': {
      description:
        'Local Nostr relay used by FiatLife and NoMoXcel when Haven is not installed.',
      optional: true,
      s9pk: null,
      metadata: {
        title: 'Nostr RS Relay',
        icon: '../assets/nostr-rs-relay.svg',
      },
    },
  },
})
