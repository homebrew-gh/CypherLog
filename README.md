# CypherLog

Your private home management hub. Track your property, appliances, vehicles, maintenance, utilities, warranties, service providers, pets and projects, on a server you run yourself.

## Features

- **All-in-One Tracking**: property and rooms, appliances, vehicles, maintenance, utilities, companies and invoices, warranties, pets and vet visits, projects
- **Self-Hosted**: your records and attachments live on your own CypherLog server, usually a StartOS package
- **Households**: invite family members as owners, contributors or readers; belong to more than one household
- **Password & Optional Nostr Sign-In**: sign in with a username and password (kept in your password manager), or optionally link a NIP-07 extension, NIP-46 bunker, or Amber on Android — your private key never leaves your signer
- **Payments from FiatLife**: with [FiatLife](https://github.com/homebrew-gh/fiatlife) on the same server, companies and projects list the payments linked to them, and keep their receipts
- **Web and Android**: the server serves the web app; the Android app supports local QR server setup, offline sync, and optional PIN/biometric app lock with an encrypted-at-rest local vault

## Getting Started

### StartOS

Sideload the package, and StartOS prompts you to run **Create First Account** before starting it. See the [Get started guide](https://scrappletown.com/get-started) and [packages/start9/README.md](packages/start9/README.md).

```bash
cd packages/start9 && npm ci && make x86-import
```

### Local development

You need Node.js 20 and Rust (stable). Run the server first, then the web app; [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) has the commands, including making a first account.

```bash
git clone https://github.com/homebrew-gh/CypherLog.git
cd CypherLog
npm install
npm run dev
```

### Android

```bash
npm run cap:sync
cd android && ./gradlew assembleDebug
```

### Run Tests

```bash
npm run test
cd server && cargo test && cargo clippy --all-targets -- -D warnings
```

## Technology Stack

CypherLog is built with the following open source technologies:

### Core Framework

| Technology | Description | License |
|------------|-------------|---------|
| [React](https://react.dev/) | UI framework | MIT |
| [TypeScript](https://www.typescriptlang.org/) | Type-safe JavaScript | Apache-2.0 |
| [Vite](https://vitejs.dev/) | Build tool and dev server | MIT |

### Nostr Sign-In

| Technology | Description | License |
|------------|-------------|---------|
| [Nostrify](https://nostrify.dev/) | Nostr protocol framework | MIT |
| [nostr-tools](https://github.com/nbd-wtf/nostr-tools) | Nostr utilities and NIP implementations | Unlicense |

### UI Components & Styling

| Technology | Description | License |
|------------|-------------|---------|
| [shadcn/ui](https://ui.shadcn.com/) | Accessible UI components | MIT |
| [Radix UI](https://www.radix-ui.com/) | Headless UI primitives | MIT |
| [Tailwind CSS](https://tailwindcss.com/) | Utility-first CSS framework | MIT |
| [Lucide React](https://lucide.dev/) | Icon library | ISC |
| [cmdk](https://cmdk.paco.me/) | Command menu component | MIT |
| [Vaul](https://vaul.emilkowal.ski/) | Drawer component | MIT |
| [Embla Carousel](https://www.embla-carousel.com/) | Carousel component | MIT |

### State Management & Data Fetching

| Technology | Description | License |
|------------|-------------|---------|
| [TanStack Query](https://tanstack.com/query) | Data fetching and caching | MIT |
| [React Router](https://reactrouter.com/) | Client-side routing | MIT |
| [idb](https://github.com/jakearchibald/idb) | IndexedDB wrapper | ISC |

### Forms & Validation

| Technology | Description | License |
|------------|-------------|---------|
| [React Hook Form](https://react-hook-form.com/) | Form management | MIT |
| [Zod](https://zod.dev/) | Schema validation | MIT |

### Utilities

| Technology | Description | License |
|------------|-------------|---------|
| [date-fns](https://date-fns.org/) | Date utility library | MIT |
| [clsx](https://github.com/lukeed/clsx) | Class name utility | MIT |
| [tailwind-merge](https://github.com/dcastil/tailwind-merge) | Tailwind class merging | MIT |
| [class-variance-authority](https://cva.style/) | Component variants | Apache-2.0 |

### Charts & Visualization

| Technology | Description | License |
|------------|-------------|---------|
| [Recharts](https://recharts.org/) | React charting library | MIT |
| [qrcode](https://github.com/soldair/node-qrcode) | QR code generation | MIT |

### Fonts

| Font | Description | License |
|------|-------------|---------|
| [Inter](https://rsms.me/inter/) | Primary UI font | OFL |
| [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) | Heading font | OFL |
| [JetBrains Mono](https://www.jetbrains.com/lp/mono/) | Monospace font | OFL |

### Development Tools

| Technology | Description | License |
|------------|-------------|---------|
| [ESLint](https://eslint.org/) | Code linting | MIT |
| [Vitest](https://vitest.dev/) | Testing framework | MIT |
| [Testing Library](https://testing-library.com/) | React testing utilities | MIT |

## Server

The CypherLog server (`server/`) is a Rust service built on the shared [homebrew-server](https://github.com/homebrew-gh/homebrew-server) crate (accounts, Nostr and password sign-in, households, the change feed, files and backups). CypherLog's own records and their schema are described in [SCHEMA.md](./SCHEMA.md); the milestones of the move off Nostr relays are in [MILESTONES.md](./MILESTONES.md).

Before version 0.2, CypherLog stored records as custom Nostr events on relays; [NIP.md](./NIP.md) documents those kinds. The relay-era code has been removed.

## Project Structure

```
server/             # Rust server (cargo)
packages/start9/    # StartOS package
android/            # Capacitor Android project
src/
├── components/     # UI components
│   ├── auth/       # Authentication components
│   ├── tabs/       # Main tab views
│   └── ui/         # shadcn/ui components
├── contexts/       # React context providers
├── hooks/          # Custom React hooks
├── lib/            # Utility functions
├── pages/          # Route page components
└── test/           # Test utilities
```

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Part of the homebrew suite

This app is one of a set of self-hosted apps that share one Nostr identity for sign-in. The suite-level plan — end goal, architecture, how each app fits — lives in [homebrew-suite](https://github.com/homebrew-gh/homebrew-suite) (`PLAN.md`).

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- Built with [Shakespeare](https://shakespeare.diy)
- Sign-in powered by [Nostr](https://nostr.com) keys
- UI components from [shadcn/ui](https://ui.shadcn.com/)

## Support

If you find CypherLog useful, consider supporting development:

- Star this repository
- Share with others who might benefit

---

Made with care for homeowners who value privacy and organization.
