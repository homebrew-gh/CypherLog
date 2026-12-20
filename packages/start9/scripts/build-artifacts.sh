#!/usr/bin/env bash
# Build the Vite site on the host and stage a runtime image context
# (the server itself is compiled inside the image, against Debian bookworm).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
IMAGE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../image" && pwd)"
OUT="$ROOT/packages/start9/.pack"

echo ">> vite build"
(cd "$ROOT" && npm ci && npx vite build)

mkdir -p "$OUT"
rm -rf "$OUT/dist"
cp -a "$ROOT/dist" "$OUT/dist"
rm -rf "$OUT/server" "$OUT/nginx.conf"
mkdir -p "$OUT/server"
cp -a "$ROOT/server/Cargo.toml" "$ROOT/server/Cargo.lock" "$ROOT/server/src" "$OUT/server/"
cp "$IMAGE/entrypoint.sh" "$IMAGE/Dockerfile.runtime" "$OUT/"
mv "$OUT/Dockerfile.runtime" "$OUT/Dockerfile"
chmod 755 "$OUT/entrypoint.sh"
echo ">> wrote $OUT"
