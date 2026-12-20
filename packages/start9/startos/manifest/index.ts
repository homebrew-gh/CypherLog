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
  dependencies: {},
})
