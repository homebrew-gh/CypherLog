# Relay-era code (switched off)

The app reads and writes its data through the CypherLog server since M4 (MILESTONES.md). The
hooks here are the relay versions they replaced, kept unchanged and unused until Sam says to
remove them (M4 bar: "switched off but left in the codebase"). Nothing imports from this folder.

Their imports still point at `@/hooks/...` and `@/lib/...` as they did; some of those now resolve
to the server versions, so this code is a record, not something to switch back on as is.
