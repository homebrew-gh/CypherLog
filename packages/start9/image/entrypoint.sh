#!/bin/sh
# Write the relay list StartOS detected, then serve the built site.
set -eu

RELAYS="${CL_DETECTED_RELAYS_JSON:-[]}"
case "$RELAYS" in
  \[*) ;;
  *) RELAYS='[]' ;;
esac

printf '{"relays":%s}\n' "$RELAYS" > /srv/startos.json
chmod 644 /srv/startos.json

exec nginx -g 'daemon off;'
