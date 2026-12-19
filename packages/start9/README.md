# CypherLog StartOS package (0.1.x)

Serves the CypherLog website as a `.s9pk` for **StartOS 0.4.x**.

The site runs in your browser and uses your existing Nostr key. It does not bundle a relay. When **Haven** or **Nostr RS Relay** is installed on the same server, the package publishes that relay’s LAN `wss://` address and the site adds it on load. Haven is preferred when both are installed, matching the rest of the homebrew suite.

## Prereqs

1. **start-cli** 0.4+ — [packaging guide](https://docs.start9.com/packaging/0.4.0.x/environment-setup.html)
2. **Node.js 20+**, npm, Docker
3. **squashfs-tools** + **squashfs-tools-ng** (`mksquashfs`, `tar2sqfs`)

```bash
sudo apt install squashfs-tools squashfs-tools-ng
```

## Build (recommended — same path as FiatLife and NoMoXcel)

Host-builds the site, then packs a local image so `start-cli` does not need `docker buildx`:

```bash
cd packages/start9
npm ci
make x86-import    # → cypherlog_x86_64.s9pk
```

If the Docker image already exists locally:

```bash
make x86-pack
make verify
```

For **aarch64** hardware: `make arm-import` → `cypherlog_aarch64.s9pk`

`make x86` also works when `docker buildx` is installed. That path builds the site inside Docker from the repo root.

## Sideload

StartOS → **Sideload** → upload `cypherlog_x86_64.s9pk` (or `_aarch64` on Pi hardware).

Or install over LAN:

```yaml
# ~/.startos/config.yaml
host: http://your-start9.local
```

```bash
make x86-import install
```

### Sideload updates

StartOS treats a sideload as an update only when the package version is higher than what is installed. For wrapper-only changes, bump `version` in place in `startos/versions/current.ts` (for example `0.1.0:0` → `0.1.0:1`) and rebuild. Do not add a new file under `other` unless that version has its own migration.

## Layout

| Path | Purpose |
|------|---------|
| `startos/` | TypeScript SDK (manifest, main, interfaces) |
| `image/` | nginx image that serves the built site and `/startos.json` |
| `scripts/` | Host-build and local-image pack helpers |
| `instructions.md` | Shown at install time |
