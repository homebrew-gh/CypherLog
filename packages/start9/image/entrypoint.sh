#!/bin/sh
# Run the CypherLog server CLI with the data folder on the package volume.
# `cypherlog-run serve` is the daemon; the StartOS actions use the same wrapper for
# bootstrap, reclaim, backup and restore (those need the server stopped: one process per folder).
set -eu
: "${CYPHERLOG_DATA:=/data/server}"
mkdir -p "$CYPHERLOG_DATA"
chmod 700 "$CYPHERLOG_DATA"
export CYPHERLOG_DATA
exec /usr/local/bin/cypherlog "$@"
