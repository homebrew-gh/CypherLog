# Invariants

The rules CypherLog's server must never break. [`SCHEMA.md`](SCHEMA.md) says what the system is;
this file says what must stay true while it changes. Status: **draft for review, 19 Dec 2026**;
no test exists yet. Test names below are the planned names; each test lands in the milestone named
in [`MILESTONES.md`](MILESTONES.md).

**For anyone changing the code (people or agents):**
- A change that adds a route, a writer, a record type or a credential path must still pass every
  test below.
- If a rule has to change, change this file and its test in the same commit, and say why.
- The reviewer owns these tests. Never weaken, skip or delete one to make it pass.
- Mechanisms are specified, not invented: the shared ones in `homebrew-transition/BACKEND.md` and
  `homebrew-server/SPEC.md`, CypherLog's own in `SCHEMA.md`. A new mechanism is proposed in
  [`PROPOSALS.md`](PROPOSALS.md) first.

A failing test's message starts with the rule it guards, e.g. `[B8]` or `[C3]`.

## Part B: BACKEND.md §16, as they apply here

Rules 1–19 of BACKEND.md §16 hold for CypherLog exactly as written there. Where the mechanism
lives in the shared crate, the crate's own test proves it in general (homebrew-server `SPEC.md`,
"Tests"); CypherLog's test proves it over **CypherLog's** routes and record types, which is what
can still go wrong after the crate is right.

| Rule | What CypherLog's test adds | Planned tests | Milestone |
|---|---|---|---|
| B1 Hidden is the same as missing | Every route in `openapi.json` and every MCP tool, for each of the 17 record types, answers byte-identically for a missing ID, another household's record, another member's private record, a soft-deleted record (non-owner), a hidden parent's child, and a record a token's visibilities exclude. Callers: other member, reader, other household's member, admin, `mcp`/`api`/`peer_app` tokens | `TestInvHiddenEqualsMissingSweep`, `TestInvSweepCoversEveryRouteAndType` | M2 |
| B2 Derived data follows its source | Cards' figures, `/maintenance/due`, `/warranties/expiring`, `/projects/{id}/summary`, `/history`, search hits, `linked_from`, list filters and the feed never count, sum, date or name a record the caller can't see | `TestInvDerivedFollowsSource` | M2 |
| B3 Import IDs never cross owners | `external_id` (`client:…` and any later import scheme) uniqueness per (household, creator) on every table (P7: a child's owner is its parent's, so the creator is what keys it); another person's identical value is no match and no oracle; the owner's narrower token gets the content-free `409` | `TestInvExternalIDNoCrossOwner` | M2 |
| B4 Unknown fields survive | Unknown fields sent on create or edit come back unchanged after edits, visibility changes, cascades, drafts and export | `TestInvUnknownFieldsSurvive` | M2 |
| B5 Validate before writing | Every create, edit, cascade, link, file attach and approve either writes all of it or nothing, including when the database step fails after any statement (failure injection on every write path) | `TestInvFailedWriteLeavesNothing`, `TestInvFailureInjectionCoversEveryWritePath` | M2 |
| B6 Tokens can't become people | No token reaches account, token, admin or invitation routes; agents only draft, for every record type | `TestInvTokensCantBecomePeople` | M2 |
| B7 Every route is classified | The sweep lists every CypherLog route with its class and fails on an unclassified one | `TestInvRouteTableCoversEveryRoute` | M2 |
| B8 Step-up and credential removal | Crate test; CypherLog adds none of its own credential routes | crate | M1 |
| B9 The server decides its own URL | Crate test | crate | M1 |
| B10 Password guesses are limited | Crate test | crate | M1 |
| B11 Cookie writes need Origin and JSON | Every CypherLog write route, the file upload included | `TestInvCookieWritesNeedOriginAndJSON` | M2 |
| B12 Secrets stay encrypted | Crate test; CypherLog stores no secrets of its own (peer tokens and channels are crate tables) | crate | M1 |
| B13 Background work is never lost | `due_scan` commits only while holding its lease; a lost lease writes nothing | `TestInvJobsFencedCommit` | M2 |
| B14 The server reaches out only where allowed | CypherLog never fetches a URL stored in a record (external file links included) | `TestInvNoFetchOfRecordURLs` plus crate | M1, M2 |
| B15 Email can't flood or find | Crate test | crate | M1 |
| B16 Migrations are crash-safe | CypherLog's own migrations re-run safely after a crash between applying and recording | `TestInvMigrationsRerunnable` | M2 |
| B17 A backup restores | The restore drill with CypherLog data: back up, keep writing, restore, every client's cursor answers `410` and a full listing equals the restored database | `TestDrillRestore` | M2 |
| B18 Kill -9 never corrupts | At least 200 kills under mixed CypherLog writes (creates, cascades, links, files); after each restart `PRAGMA integrity_check` is `ok` and counts match what was acknowledged | `TestDrillKillLoop` | M2 |
| B19 Every sweep and drill proves it exercised something | Each test above fails if it covered fewer routes, types, callers, kills or operations than its own floor | (in each test) | all |

## Part C: CypherLog's own rules

### C1. Children follow their parent
- A child's `owner_user_id` and `visibility` always equal its parent's, after any create, edit,
  visibility change, approve or restore.
- Narrowing a parent narrows every child in the same transaction; each child takes its own change
  number and its own removal, so a member following the feed drops the children too.
- A soft-deleted parent's children are hidden exactly as the parent is; hard-deleting a parent
  hard-deletes its children and records a removal for each.
- Tests: `TestInvChildrenFollowParent`, `TestInvParentNarrowingRemovesChildrenFromFeed`.

### C2. A record never points at something narrower than its own audience
- Through a parent column, a placement column (`property_id`, `room_id`, a maintenance subject) or
  a link, a `household` record names only `household` records, and a `private` record names only
  its owner's own records or `household` ones.
- Every path that can create such a reference applies it: create, edit, the link routes, draft
  approval, and narrowing the *target* (narrowing a record that wider records point
  at is refused with `409 {"error":"conflict"}` until those references are removed, or the wider
  records are narrowed first).
- A refused reference answers exactly as a reference to a missing record.
- Tests: `TestInvReferenceAudienceRule`, `TestInvNarrowingAReferencedRecordIsRefused`.

### C3. Withdrawn (19 Dec 2026)
Was: importing is exact and idempotent. Sam decided there is no relay importer (PROPOSALS P1).

### C4. The server never writes to relays
- No code path in the server publishes, edits or deletes a relay event. The only outgoing Nostr
  traffic is NIP-17 notifications from the server's own key.
- Tests: `TestInvServerNeverPublishesRecords`.

### C5. A file is stored only if its bytes match its name
- A stored file's name is the SHA-256 of its bytes. An upload with `expect_sha256` that doesn't
  match stores nothing.
- A file is served only through a record the caller can see, with one identical `404` otherwise,
  never as `public`, with its type taken from its bytes (B §11).
- Tests: `TestInvFileHashMustMatch`, `TestInvFilesFollowTheirRecord`.

### C6. Due dates always agree with their source
- After any write to a schedule, its completions or its subject's purchase date, and after each
  daily scan, `next_due_date` equals what §2.8's rule computes from the stored data.
- `cypherlog check` recomputes every due date and warranty end date and reports any difference;
  after any sequence of operations, it finds none.
- Tests: `TestInvDueDatesMatchTheRule`, `TestInvCheckFindsNoDrift`.

### C7. Notifications carry no record content
- No `maintenance_due` or `warranty_expiring` message, on any channel, contains
  a record's name, description, note, amount, date or ID.
- Each person gets at most one notice per (schedule, due date) and per (warranty, end date,
  threshold), however often the scan runs.
- Tests: `TestInvNotificationsCarryNoContent`, `TestInvDueNoticesSentOnce`.

### C8, C9. Withdrawn (19 Dec 2026)
Were: nothing from the relays is silently dropped, and decrypted relay content never outlives its
import run. No importer (PROPOSALS P1).

### C10. Payments and names cross between the apps only as their person may see them
- FiatLife's key lists the names of businesses and projects its person can see, and reaches no other route.
- Payments are asked for with the signed-in person's own key, never another member's, and only for a record
  they can see. Agents' keys can't ask.
- Nothing FiatLife answers is stored, but the id of a payment someone keeps a receipt for (C11). With FiatLife missing, stopped or refusing, the page says so and the
  rest works.
- Tests: `TestInvLinkTargetsShowOnlyWhatTheirPersonSees`, `TestInvPaymentsUseTheViewersOwnKey`,
  `payments_when_fiatlife_is_not_itself` (`server/tests/payments.rs`), `src/components/payments/PaymentsCard.test.tsx`.

### C11. A receipt never shows someone a payment FiatLife wouldn't
- A payment's receipt is seen by who added it, and by others only while FiatLife shows them that payment with
  their own key and they can see the record it was added to.
- It is stored in CypherLog only, with the payment's id and nothing else about it. Agents' keys can't reach it.
- It is kept while its record is: unlinking the payment or losing FiatLife doesn't delete it.
- Test: `TestInvReceiptsFollowTheirPayment` (`server/tests/payments.rs`).

## Which tests enforce which rule

Filled in as each test lands, as TimeStamp's `INVARIANTS.md` does: one row per rule, listing every
test that guards it. A rule with no passing test keeps its milestone "In review".

All tests are in `server/tests/`. Run them with `cargo test` in `server/`; the two drills need
`cargo test --release --features drills --test drills`.

| Rule | Tests (file) | Status (20 Dec 2026) |
|---|---|---|
| B1 | `TestInvHiddenEqualsMissingSweep`, `TestInvSweepCoversEveryRouteAndType` (privacy.rs) | Pass; 2,000+ comparisons |
| B2 | `TestInvDerivedFollowsSource` (derived.rs) | Pass |
| B3 | `TestInvExternalIDNoCrossOwner` (records.rs) | Pass, with P7 (import IDs keyed by creator); every type, for a member, a reader and another household |
| B4 | `TestInvUnknownFieldsSurvive` (records.rs) | Pass |
| B5 | `TestInvFailedWriteLeavesNothing`, `TestInvFailureInjectionCoversEveryWritePath` (writes.rs) | Pass; a failure after each row write of 138 write paths (586 injections) |
| B6 | `TestInvTokensCantBecomePeople` (auth.rs) | Pass |
| B7 | `TestInvRouteTableCoversEveryRoute` (auth.rs), `TestOpenAPIMatchesRoutes` (openapi.rs) | Pass |
| B11 | `TestInvCookieWritesNeedOriginAndJSON` (auth.rs) | Pass |
| B13 | `TestInvJobsFencedCommit` (schedules.rs) | Pass |
| B14 | `TestInvNoFetchOfRecordURLs` (auth.rs) | Pass |
| B16 | `TestInvMigrationsRerunnable` (migrations.rs) | Pass |
| B17 | `TestDrillRestore` (drills.rs) | Pass |
| B18 | `TestDrillKillLoop` (drills.rs) | Pass; 200 kills under six kinds of write |
| B19 | Floors in every test above (`[B19]` messages) | Pass |
| C1 | `TestInvChildrenFollowParent`, `TestInvParentNarrowingRemovesChildrenFromFeed` (app_rules.rs) | Pass |
| C2 | `TestInvReferenceAudienceRule`, `TestInvNarrowingAReferencedRecordIsRefused` (app_rules.rs) | Pass |
| C4 | `TestInvServerNeverPublishesRecords` (app_rules.rs) | Pass |
| C5 | `TestInvFileHashMustMatch`, `TestInvFilesFollowTheirRecord` (app_rules.rs) | Pass |
| C6 | `TestInvDueDatesMatchTheRule`, `TestInvCheckFindsNoDrift` (schedules.rs) | Pass; 600 random operations checked against a separate oracle |
| C7 | `TestInvNotificationsCarryNoContent`, `TestInvDueNoticesSentOnce` (schedules.rs) | Pass |
| C10 | `TestInvLinkTargetsShowOnlyWhatTheirPersonSees`, `TestInvPaymentsUseTheViewersOwnKey`, `payments_when_fiatlife_is_not_itself` (payments.rs), `PaymentsCard.test.tsx` (web) | Pass (22 Dec 2026) |
| C11 | `TestInvReceiptsFollowTheirPayment` (payments.rs), `PaymentsCard.test.tsx` (web) | Pass (22 Dec 2026) |

Also in M2: `TestListsPageCompletely` (paging.rs, lists page fully when sort values tie; found by
the kill drill), `TestCheckOnEmptyDatabase` and `TestCheckOnGeneratedHousehold` (check.rs, 2,000+
records), and the smoke test (smoke.rs).

