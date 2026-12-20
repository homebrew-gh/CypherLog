# Proposals

Changes to, or extensions of, a normative mechanism (BACKEND.md, TimeStamp's rules) that
CypherLog's spec needs. Each waits for Sam's answer before it is built. Status: **P1 decided by Sam (19 Dec 2026); P3, P4 and P5 accepted by Sam (20 Dec 2026); P2 and P6 withdrawn. P7 accepted by Sam (20 Dec 2026).** App-only choices that don't touch a shared mechanism are in `SCHEMA.md` itself.

## P1. CypherLog has no relay importer

**BACKEND §6** lists `POST /households/{slug}/import/nostr` and `GET …/import/report` among the
routes every app has, and **§15** describes the importer each app runs once.

**Decision (Sam, 19 Dec 2026):** CypherLog doesn't import its relay data; it will be entered again
by hand. So CypherLog leaves out both routes, the import job and the importer's tests, and the
importer count test is not part of its done criteria. Relay data still stays untouched.

**Affects.** CypherLog only. BACKEND §15 could say an app may skip the importer when its owner
decides the data isn't worth moving; that would be a proposal in homebrew-transition, not made here.

## P2. Withdrawn (19 Dec 2026)

Was: import kind 37005 work logs as regular events and recover older ones from the device cache.
Not needed without an importer. The finding stays worth knowing: 37005 is in the addressable range
and published with no `d` tag, so strict relays keep only the newest work log per person.

## P3. One `record_files` table instead of one per record type

**Accepted by Sam, 20 Dec 2026.**

**BACKEND §11** says a record refers to a file "in its own table (`<record>_files (record_id,
sha256, name, mime, bytes)`)".

**Proposal.** CypherLog has 17 record types and most can carry files, so it uses one table,
`record_files`, with `record_type` and `record_id` (SCHEMA §2.16), plus `role`, `status`
(`stored`, `external`, `missing`) and `meta_json`. The access rule is unchanged: a file is served
only through its record's own check. BACKEND's "should" allows this; recorded here so the
difference is visible.

## P4. Household records are editable by contributors

**Accepted by Sam, 20 Dec 2026.**

**TimeStamp** (INVARIANTS 22): only an entry's owner changes its content. **BACKEND** doesn't say who
may edit a `household` record.

**Proposal.** In CypherLog, members with role `owner` or `contributor` may edit a `household`
record's fields, children, files and links; only the record's owner changes its visibility or
hard-deletes it (SCHEMA §1.4). Reason: home records are shared work (anyone in the house logs the
filter change). If the other Rust apps want TimeStamp's stricter rule, BACKEND could name both and
let each app pick.

## P5. Cards say `household`, not `archive`

**Accepted by Sam, 20 Dec 2026.**

**BACKEND Decisions:** "household" for the four apps; TimeStamp's cards say `archive`; contract v0
picks the shared field name.

**Proposal.** Until contract v0 exists, CypherLog's cards carry `"household": "<slug>"` where
TimeStamp's carry `"archive"`, and are otherwise TimeStamp's format exactly (SCHEMA §4). When
contract v0 picks a name, CypherLog follows it in the same release.

## P6. Withdrawn (19 Dec 2026)

Was: a relay deletion arriving after import never removes server data. Not needed without an
importer.

## P7. A child's import ID belongs to the person who created it

**Accepted by Sam, 20 Dec 2026.** Found by `TestInvExternalIDNoCrossOwner` (B3) while building M2.
Built as a common column `creator_user_id` (the person, even through an API token, whose
`created_by` names the token).

**BACKEND §4** keys import IDs by (household, owner): "Another owner's identical value is never a
match and never reveals anything." BACKEND has no child records. In CypherLog a child takes its
parent's owner (C1), and contributors write children of household records (P4). So when Max adds a
room to Olive's household property, the room's owner is Olive, and its `external_id` is looked up
among Olive's records. If Olive has a *private* room with the same import ID, Max gets
`409 conflict`; with any other ID they get `201`. That 409 tells Max that Olive holds a hidden record
with that ID, which is the oracle B3 forbids. (With a household room, Max gets Olive's existing room
back instead of a new one, which reveals nothing but is still the wrong record.)

**Proposal.** Key import IDs by the person who created the record, not its owner: unique per
(household, creator, `external_id`) among non-deleted rows, where the creator is the `user:<id>` in
`created_by`. For every top-level record the creator is the owner, so nothing changes there; only
children differ. The owner's own narrower token still gets the content-free `409` for a hidden
record it made itself, and narrowing still can't collide. The unique index moves from
`owner_user_id` to `created_by`, in the crate (the lookup) and in CypherLog's migration.

**Affects.** The `homebrew-server` crate's create path, CypherLog's migration and SCHEMA §1. For an
app without child records it changes nothing. BACKEND §4 could say "creator" instead of "owner";
that would be a proposal in homebrew-transition.

**Other options.** (a) Refuse `external_id` on a child a non-owner creates: breaks the web app's
retry-safe creates for contributors. (b) Give a child its creator as owner: breaks C1 (a child's
audience always equals its parent's).
