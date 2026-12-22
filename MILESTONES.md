# Milestones and their bars

Each milestone closes against the bar written here **before work on it starts**. Only Sam marks a
milestone complete; until then a finished milestone stays **In review**. A bar changes only in
writing, in this file, with the reason, before the work it covers.

Order and scope come from Sam's rework brief (19 Dec 2026) and `homebrew-transition/PLAN.md`
step 3. Rule names (`B1`, `C3`) are in [`INVARIANTS.md`](INVARIANTS.md).

| # | Milestone | Where | State |
|---|---|---|---|
| M0 | Spec | this repo + `homebrew-server/SPEC.md` | Complete (confirmed by Sam, 20 Dec 2026) |
| M1 | Shared crate core | `~/Projects/homebrew-server` | Complete (confirmed by Sam, 20 Dec 2026) |
| M2 | CypherLog server core | this repo, `server/` | Complete (confirmed by Sam, 20 Dec 2026) |
| M3 | ~~Importer~~ | — | Withdrawn 19 Dec 2026 (no importer, P1) |
| M4 | Web and Android apps on the server | this repo | Complete (confirmed by Sam, 20 Dec 2026) |
| M5 | Cards and links across apps | this repo (+ peers) | First step built (payments from FiatLife); the rest not started |
| M6 | Start9 package | `packages/start9/` | Complete (confirmed by Sam, 20 Dec 2026) |

Every milestone's bar also includes: `npm run test` passes (for anything touching the app),
`cargo test` and `cargo clippy -- -D warnings` pass (for anything touching Rust), no test from an
earlier milestone was weakened, skipped or deleted, and the specs changed in the same commits as
the code that needed them.

## M0. Spec

**Bar:**
- `SCHEMA.md`, `INVARIANTS.md`, this file, `PROPOSALS.md` and `homebrew-server/SPEC.md` exist and
  agree with each other and with BACKEND.md, or say where and why they differ.
- Every record type the app has today (the NIP.md kinds) has a table in `SCHEMA.md` §2, or the
  spec says why not (subscriptions belong to FiatLife, [D1]).
- The three decisions ([D1] subscriptions, [D2] Nostr-tied features, [D3] Start9) are put to Sam
  with a recommendation, and the proposals in `PROPOSALS.md` are accepted or changed by him.
  (Done: D1 and D2 decided 19 Dec, D3 and P3–P5 on 20 Dec 2026.)
- Sam has reviewed it. No server code was written.

## M1. Shared crate core (`homebrew-server`)

**Bar:**
- Every module in `homebrew-server/SPEC.md` §3 exists, with nothing CypherLog-specific in it
  (a test fails the build if the crate's source names `cypherlog`, an app record type or an app
  route).
- The crate's example app (`examples/notes`, one record type) passes, over HTTP:
  - every BACKEND.md §16 rule that the crate owns (rules 1, 3–19 in the general form, and 2 for
    cards, links and the feed), each with at least one named test that fails on a deliberately
    broken build (the reviewer checks this by reverting the guard and seeing the test fail);
  - TimeStamp's invariant scenarios that the crate ports (SPEC.md §6 lists them one by one), each
    ported test named after its TimeStamp original;
  - the kill loop (≥ 200 kills) and the restore drill, each with its floor.
- The change feed passes TimeStamp's `TestInvP4SyncCopyMatchesTheList` scenario (ported): a copy
  kept from the feed equals the list, through changes, narrowing, soft and hard deletes, at page
  sizes 1, 7 and 500.
- `cargo doc` builds; `SPEC.md` matches what was built, or says where it differs and why.

## M2. CypherLog server core

**Bar:**
- `server/` builds one binary, `cypherlog`, on the crate, with every command in B §13.
- Every table in `SCHEMA.md` §2 exists in migrations; every route in §3 is served and listed in
  `docs/openapi.json`, and the drift test passes.
- Every record type has create, list (with its filters and paging), read, edit with
  `expected_version` (`409` on a clash), soft and hard delete, files, links, drafts (create, edit,
  link; Approve runs the direct route's checks) and a card.
- The MCP tools in §5 work over stdio and `/mcp`, each through its route with the agent's token.
- `due_scan` and the notices in §6–§7 work against a fake clock.
- Rules **B1–B7, B11, B13, B16–B19** and **C1, C2, C5 (upload part), C6, C7** each have a passing
  test, and the B1 sweep covers all 17 record types and every route.
- A fresh database with no data, and one with a generated household of at least 2,000 records
  across all types, both pass `cypherlog check`.

## M3. Withdrawn (19 Dec 2026)

There is no relay importer: Sam decided the current data will be entered again by hand (PROPOSALS
P1). The importer count test is not part of the done criteria. The numbers M4–M6 are kept so
references don't shift.

## M4. Web and Android apps on the server

**Bar:**
- Every screen that reads or writes CypherLog data does it through the server.
- The apps no longer read or write relay events for CypherLog data. The relay-era code (relay
  lists, private relays, Blossom, per-category encryption, the event cache) is switched off but left
  in the codebase until Sam says to remove it; relay data is untouched.
- A new person can set up a property, rooms and features and enter their records by hand on both
  apps, including file attachments (receipts, manuals, photos).
- Sign-in works with NIP-07 (browser), NIP-46 (bunker) and NIP-55 (Amber on Android), and with a
  password for a household member without Nostr.
- Edits made offline on Android are sent with `expected_version` when the phone reconnects; a clash
  shows both versions and loses nothing. The change feed keeps a second device current.
- The unused Nostr-tied features (AI chat, comments, DMs, zaps) are deleted ([D2]).
- The Subscriptions tab is removed ([D1]).
- The public deployment configs are removed (GitHub Pages workflow, GitLab Pages job, `vercel.json`,
  the `404.html` copy). The Android app asks for the server's address at first run ([D3]).
  Taking the live site down and letting the domain lapse is Sam's to do.
- `npm run test` passes; the Android debug build installs and a manual checklist (in the
  milestone's review file) is walked on a real device, since Android webview behaviour can't be
  verified in CI.

## M5. Cards and links across apps

**Bar:**
- CypherLog's cards (SCHEMA §4) are served for every type, and `POST /cards` batches them; hidden
  and missing are identical (B1).
- First step (Sam, 22 Dec 2026): a business or project shows the payments linked to it in FiatLife
  (SCHEMA §4.1). Built; the bar for it is a real payment linked on Sam's server.
- A CypherLog project links a TimeStamp shared event, and shows its
  card through `GET /peer-cards` with a `peer_app` token the person granted in each app; an app
  that is down shows a plain reference.
- Backlink notices are sent to and accepted from peers as B §6 and TS §8 Interop describe.
- The interop conformance test (`homebrew-transition/conformance/`) passes, if it exists by then;
  if not, the TimeStamp-format checks in SCHEMA §4 pass and the gap is noted.

## M6. Start9 package

**Bar** (Sam decided [D3] on 20 Dec 2026: self-hosted package only, no public site):
- `make x86-import` builds a `.s9pk` that runs the server and serves the site on one interface,
  with the data folder on the package volume and StartOS backups covering it.
- Installing over 0.1.x works. StartOS backups carry the data folder and a restore makes clients
  resync. (Changed 20 Dec 2026 by Sam: no by-hand restore drill on the box; StartOS handles
  backups. The package's backup and restore steps were run against the image instead, see the
  review.)
- The bootstrap action gives the first admin a way in without a shell.
- The package has no relay dependency (a relay for DM notifications is just a URL in settings).
