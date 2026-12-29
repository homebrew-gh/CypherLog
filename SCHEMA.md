# CypherLog server: specification and schema

Status: **draft for review, 19 Dec 2026.** No server code exists yet. Nothing here is built until
Sam has reviewed it (rework brief, Step 1). Milestone bars are in [`MILESTONES.md`](MILESTONES.md),
the rules that must stay true in [`INVARIANTS.md`](INVARIANTS.md), and anything that changes or
extends a normative mechanism in [`PROPOSALS.md`](PROPOSALS.md).

**What this file is.** CypherLog's own part of the backend. Everything every app's server has
(data folder, accounts, households, sign-in, tokens, the change feed, drafts, secrets, jobs,
outbound requests, notifications, backups, migrations, MCP plumbing) is specified in
`homebrew-transition/BACKEND.md` and built once in the shared crate
(`~/Projects/homebrew-server`, its `SPEC.md`). This file only adds what BACKEND.md §18 says each
app adds: its tables, its routes and MCP tools, its cards, its jobs and notification events, its
and anything it does differently (with the reason). It has no relay importer (§8).

"Must" and "should" mean what they mean in BACKEND.md. "TS §" points at TimeStamp's `SCHEMA.md`;
"B §" at BACKEND.md.

**Decisions** (§9): **[D1]** FiatLife owns subscriptions (Sam, 19 Dec 2026). **[D2]** The unused
Nostr-tied features are removed (Sam, 19 Dec 2026). **[D3]** CypherLog ships only as a self-hosted
package, with no public site (Sam, 20 Dec 2026).

---

## 0. Ground rules

1. **The database is the record** (B §2, first column). `cypherlog.db` and `files/` are the true
   copy; the nightly copy and the restore drill are part of the app.
2. **One home per fact** (PLAN). CypherLog owns property, rooms, home features, items (appliances
   and equipment), vehicles, maintenance, warranties, companies and their work, projects and their
   tasks, pets and vet visits. It links to FiatLife budgets, TimeStamp events and ERV; it never
   keeps a copy of their records.
3. **The server doesn't use relays for data.** It never reads, publishes or deletes a CypherLog
   record on a relay; the only thing it sends over Nostr is a NIP-17 notification from its own key
   (B §10). There is no relay importer (§8). Relay data stays untouched until Sam says otherwise.
4. **A household holds one or more properties.** Every record belongs to a household
   (B §4 `household_id`). Records that are *about a place* also name a property (§2). A
   single-person install still has one household (B, Decisions) and starts with one property.
5. **Children follow their parent.** A record that only exists as part of another (a completion
   of a maintenance schedule, a task of a project, a visit of a pet, a work log of a company, a room
   of a property) has the parent's owner and visibility, always (§1.3).

## 1. Records: what CypherLog adds to every row

### 1.1 The common columns

Every table in §2 starts with exactly B §4's columns, written below as `-- RECORD COLUMNS`:

```sql
  id               TEXT PRIMARY KEY,   -- UUIDv7, assigned by the server
  household_id     TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  owner_user_id    TEXT NOT NULL REFERENCES users(id),
  visibility       TEXT NOT NULL CHECK (visibility IN ('private', 'household')),
  version          INTEGER NOT NULL DEFAULT 1,
  change_seq       INTEGER NOT NULL,
  created_utc      TEXT NOT NULL,
  updated_utc      TEXT NOT NULL,
  deleted_utc      TEXT,
  created_by       TEXT NOT NULL,      -- 'user:<id>', 'agent:<token id>'
  updated_by       TEXT NOT NULL,
  external_id      TEXT,               -- 'nostr:<event id>', 'client:<uuid>'
  extensions_json  TEXT NOT NULL DEFAULT '{}',
  creator_user_id  TEXT NOT NULL REFERENCES users(id)  -- the person behind the creating credential (P7)
```

and each table has:

```sql
CREATE UNIQUE INDEX idx_<table>_external_id ON <table> (household_id, creator_user_id, external_id)
  WHERE external_id IS NOT NULL AND deleted_utc IS NULL;
CREATE UNIQUE INDEX idx_<table>_change_seq ON <table> (change_seq);
CREATE INDEX idx_<table>_list ON <table> (household_id, deleted_utc, created_utc DESC, id DESC);
```

Import IDs are keyed by the person who created the record, not its owner (PROPOSALS P7). For a
top-level record they are the same person; a child takes its parent's owner (C1), so keying it by
owner would let another member's hidden child answer for it. `creator_user_id` is the person, even
when they create through an API token (where `created_by` names the token). It is never sent over
the API.

`id`s are unique across the whole server, not just per table, so a ref names one record (B §4).

### 1.2 Value formats

| Kind of value | Stored as | Notes |
|---|---|---|
| Calendar date | `TEXT` `YYYY-MM-DD` | Every CypherLog date is a whole day |
| Timestamp | `TEXT` ISO 8601 UTC with `Z` | B §4 |
| Money | `<name>_amount TEXT` + `currency TEXT` | Amount is a plain decimal, `^-?[0-9]{1,15}(\.[0-9]{1,8})?$` (8 places so BTC fits). `currency` is an ISO 4217 code, or `BTC`/`SAT`; NULL means the household's default (the person's `entryCurrency` preference) |
| Counter reading | `REAL` | Mileage, engine hours, Hobbs time |
| Yes/no | `INTEGER NOT NULL DEFAULT 0 CHECK (x IN (0, 1))` | |
| Short text | `TEXT`, at most 200 characters | Names, labels |
| Long text | `TEXT`, at most 20,000 characters | Notes, descriptions, diary text |
| Lists of plain values | `<name>_json TEXT NOT NULL DEFAULT '[]'` | A JSON array, validated on every write (e.g. vaccinations, quotes, parts) |

### 1.3 Parents, children and references

**Parent and child.** A child row's parent is named by a `NOT NULL` foreign-key column. For every
child:

- `owner_user_id` and `visibility` always equal the parent's. They are set from the parent on
  create, and when the parent's owner or visibility changes, every child row changes in the same
  transaction, each taking its own change number (and, when narrowed, its own removal, B §7).
- Soft-deleting a parent hides its children everywhere a hidden record is hidden; restoring it
  brings them back. Hard-deleting a parent hard-deletes its children and records a removal for
  each.
- A child's `created_by` still says who actually wrote it (a household member adding a completion
  to someone else's schedule).

| Child | Parent column | Parent |
|---|---|---|
| `rooms`, `features` | `property_id` | `properties` |
| `work_logs` | `company_id` | `companies` |
| `completions` | `maintenance_id` | `maintenance` |
| `vet_visits` | `pet_id` | `pets` |
| `project_entries`, `tasks`, `materials`, `research_notes` | `project_id` | `projects` |

**Placement columns** (not parents): `items.property_id`, `items.room_id`,
`projects.property_id`, and the maintenance subject (`maintenance.item_id`, `vehicle_id`,
`feature_id`). They are nullable and don't make the record a child.

**Links.** Every other relationship (a maintenance task's company, a warranty's covered item, a
project's contractors, a pet's vet, a project's FiatLife budget, a TimeStamp event) is a row in
`record_links` (§2.17).

**One audience rule for all three** (TS §12.4, "A link must make sense to everyone who can see the
record it is on"): a record may name another CypherLog record, by parent column, placement column
or link, only if everyone who can see the first can see the second. So a `household` record may
only name `household` records; a `private` record may name the owner's own `private` records and
any `household` record. Anything else answers exactly like a reference to a missing record:
`400 {"error":"validation error: unknown record reference"}`. Links to other apps are stored as
given; their own app decides what each viewer sees (B §6, cards).

### 1.4 Who may change what

CypherLog is shared by a household, so it differs from TimeStamp's "only the owner changes an entry"
(TS INVARIANTS 22). The reason: a spouse should be able to log the furnace filter change on the
household's furnace.

| Action | `private` record | `household` record |
|---|---|---|
| Read | Owner | Every member (and tokens allowing `household`) |
| Edit fields, add or edit children, add or remove links | Owner | Members with role `owner` or `contributor` |
| Soft delete, restore | Owner | Record owner, or a household `owner` |
| Change visibility | Owner | Record owner |
| Change owner | Never (a future "hand over" feature needs a proposal) | Never |
| Hard delete | Record owner only (B §4) | Record owner only |

A `reader` never writes. A token never does more than the person who made it, and agents only
draft (B §5, §8). Archive (`is_archived`) is an ordinary field edit, not a delete.

## 2. Tables

Each section gives the table, its ref type, and its route plural. All of them carry
`-- RECORD COLUMNS` (§1.1). Field names in the API are the column names below; `*_json` columns
appear in the API without the suffix, as arrays.

### 2.1 Properties — `cypherlog:property:<id>`, `/properties`

```sql
CREATE TABLE properties (
  -- RECORD COLUMNS
  name             TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),  -- "Primary home", "123 Main St"
  is_primary       INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  address          TEXT,
  year_built       INTEGER CHECK (year_built IS NULL OR year_built BETWEEN 1000 AND 3000),
  square_footage   TEXT,
  lot_size         TEXT,
  bedrooms         INTEGER CHECK (bedrooms IS NULL OR bedrooms >= 0),
  bathrooms        REAL CHECK (bathrooms IS NULL OR bathrooms >= 0),
  roof_type        TEXT,
  roof_age         TEXT,
  hvac_type        TEXT,
  heating_cooling  TEXT,
  water_source     TEXT CHECK (water_source IS NULL OR water_source IN ('well', 'municipal', 'other')),
  sewer_type       TEXT CHECK (sewer_type IS NULL OR sewer_type IN ('septic', 'municipal', 'other')),
  notes            TEXT,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
-- At most one primary property per household. The app opens on it.
CREATE UNIQUE INDEX idx_properties_primary ON properties (household_id)
  WHERE is_primary = 1 AND deleted_utc IS NULL;
```

`bootstrap` and accepting a household's first invitation don't create a property; the app's first
run asks for one (today's Property Profile card).

### 2.2 Rooms — `cypherlog:room:<id>`, `/rooms` (child of a property)

```sql
CREATE TABLE rooms (
  -- RECORD COLUMNS
  property_id  TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  floor        TEXT,
  notes        TEXT,
  position     INTEGER NOT NULL DEFAULT 0       -- display order
);
CREATE UNIQUE INDEX idx_rooms_name ON rooms (property_id, lower(name)) WHERE deleted_utc IS NULL;
```

Rooms become records for the first time. Today a room is a string on an appliance plus a
per-person list of custom and hidden default rooms in the NIP-78 preferences. The default room
names (Bedroom, Bathroom, …) are offered by the app when a property is created, not stored until
chosen.

### 2.3 Home features — `cypherlog:feature:<id>`, `/features` (child of a property)

```sql
CREATE TABLE features (
  -- RECORD COLUMNS
  property_id  TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),  -- "Chimney", "Gutters", "Pool"
  notes        TEXT,
  position     INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX idx_features_name ON features (property_id, lower(name)) WHERE deleted_utc IS NULL;
```

Also new as records: today maintenance and warranties name a home feature by text.
As records they can carry links and cards ("the gutters' maintenance and warranty").

### 2.4 Items ("My Stuff") — `cypherlog:item:<id>`, `/items`

Today's appliances (kind 32627), and PLAN's "equipment (including gym gear)". One table with a
`category`, because the fields are the same and ERV's links to "the squat rack" should not care
whether someone filed it as an appliance.

```sql
CREATE TABLE items (
  -- RECORD COLUMNS
  property_id     TEXT REFERENCES properties(id),    -- placement; NULL = not tied to a property
  room_id         TEXT REFERENCES rooms(id),         -- placement; must be in property_id when both set
  name            TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),  -- today's "model"
  category        TEXT NOT NULL DEFAULT 'appliance'
                  CHECK (category IN ('appliance', 'equipment', 'tool', 'electronics', 'furniture', 'other')),
  manufacturer    TEXT,
  model_number    TEXT,
  serial_number   TEXT,
  purchase_date   TEXT,
  price_amount    TEXT,
  currency        TEXT,
  notes           TEXT,
  is_archived     INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
```

A room must belong to the item's property; setting `room_id` alone sets `property_id` from the
room. The UI keeps calling these "My Stuff".

### 2.5 Vehicles — `cypherlog:vehicle:<id>`, `/vehicles`

```sql
CREATE TABLE vehicles (
  -- RECORD COLUMNS
  name                  TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  vehicle_type          TEXT NOT NULL,      -- "Personal Vehicle", "Boat", "Plane", "Farm Machinery", or custom
  make                  TEXT,
  model                 TEXT,
  year                  TEXT,
  purchase_date         TEXT,
  purchase_price_amount TEXT,
  currency              TEXT,
  purchase_location     TEXT,
  license_plate         TEXT,
  mileage               REAL,
  engine_hours          REAL,
  hobbs_time            REAL,
  fuel_type             TEXT,
  registration_number   TEXT,
  registration_expiry   TEXT,
  hull_id               TEXT,
  tail_number           TEXT,
  serial_number         TEXT,
  warranty_expiry       TEXT,               -- kept as entered; the warranty itself lives in warranties
  notes                 TEXT,
  is_archived           INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
```

Vehicles aren't tied to a property (MULTI_PROPERTY_PLAN, property-agnostic data).

### 2.6 Companies — `cypherlog:company:<id>`, `/companies`

```sql
CREATE TABLE companies (
  -- RECORD COLUMNS
  name             TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  service_type     TEXT NOT NULL,          -- "Plumber", "HVAC", "Vet", or custom
  contact_name     TEXT,
  phone            TEXT,
  email            TEXT,
  website          TEXT,
  address          TEXT,
  city             TEXT,
  state            TEXT,
  zip_code         TEXT,
  license_number   TEXT,
  insurance_info   TEXT,
  accepts_bitcoin  INTEGER NOT NULL DEFAULT 0 CHECK (accepts_bitcoin IN (0, 1)),
  rating           INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  notes            TEXT,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
```

A company's uploaded invoices are files of the company with role `invoice`, with their date,
amount and description in the file row's `meta_json` (§2.16).

### 2.7 Work logs — `cypherlog:work_log:<id>`, `/work-logs` (child of a company)

```sql
CREATE TABLE work_logs (
  -- RECORD COLUMNS
  company_id    TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  description   TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  date_start    TEXT,                  -- a single day sets both to the same date
  date_end      TEXT,
  total_amount  TEXT,
  currency      TEXT,
  notes         TEXT,
  CHECK ((date_start IS NULL) = (date_end IS NULL)),
  CHECK (date_start IS NULL OR date_start <= date_end)
);
```

### 2.8 Maintenance schedules — `cypherlog:maintenance:<id>`, `/maintenance`

```sql
CREATE TABLE maintenance (
  -- RECORD COLUMNS
  item_id          TEXT REFERENCES items(id),       -- the subject: at most one of these four
  vehicle_id       TEXT REFERENCES vehicles(id),
  feature_id       TEXT REFERENCES features(id),
  pet_id           TEXT REFERENCES pets(id),
  care_type        TEXT CHECK (care_type IS NULL OR care_type IN ('vaccine', 'prescription', 'care')),
  description      TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  is_log_only      INTEGER NOT NULL DEFAULT 0 CHECK (is_log_only IN (0, 1)),
  frequency_value  INTEGER CHECK (frequency_value IS NULL OR frequency_value BETWEEN 1 AND 1000),
  frequency_unit   TEXT CHECK (frequency_unit IS NULL OR frequency_unit IN ('days', 'weeks', 'months', 'years')),
  usage_interval   REAL CHECK (usage_interval IS NULL OR usage_interval > 0),   -- e.g. every 5,000 miles
  usage_unit       TEXT CHECK (usage_unit IS NULL OR usage_unit IN ('miles', 'km', 'hours')),
  parts_json       TEXT NOT NULL DEFAULT '[]',      -- [{name, part_number?, cost_amount?}]
  anchor_date      TEXT NOT NULL,                   -- the date counting starts from (below)
  anchor_source    TEXT NOT NULL DEFAULT 'created'  -- where anchor_date came from (below); server-only
                   CHECK (anchor_source IN ('subject', 'created', 'person')),
  next_due_date    TEXT,                            -- derived (below); NULL for log-only and usage-only schedules
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  CHECK ((item_id IS NOT NULL) + (vehicle_id IS NOT NULL) + (feature_id IS NOT NULL) + (pet_id IS NOT NULL) <= 1),
  CHECK ((frequency_value IS NULL) = (frequency_unit IS NULL)),
  CHECK ((usage_interval IS NULL) = (usage_unit IS NULL)),
  CHECK (is_log_only = 1 OR (frequency_value IS NOT NULL AND frequency_unit IS NOT NULL) OR (usage_interval IS NOT NULL AND usage_unit IS NOT NULL))
);
CREATE INDEX idx_maintenance_due ON maintenance (household_id, next_due_date)
  WHERE deleted_utc IS NULL AND is_archived = 0 AND next_due_date IS NOT NULL;
CREATE INDEX idx_maintenance_pet ON maintenance (pet_id);
```

The servicing company is a link with relation `serviced_by` (§2.17), not a column.

**Due dates.** This is today's `calculateNextDueDate`, moved to the server so jobs, cards and MCP
agree with the app:

- `anchor_date` is the subject's `purchase_date` when it has one at creation, else the schedule's
  creation date (in the server's home zone, §6). The person may edit it. `anchor_source` records
  which (`subject`, `created`, `person`), so that a later change to the subject's purchase date
  moves the anchor only when it came from there. It is never sent or accepted over the API.
- If the schedule has live completions, `next_due_date` = the latest `completed_date` + frequency.
- Otherwise it is the first `anchor_date` + *k* × frequency that is after today (*k* ≥ 1).
- Adding months clamps to the month's last day (31 Jan + 1 month = 28 or 29 Feb).
- Log-only schedules, usage-only schedules (no `frequency_value`/`frequency_unit`), archived ones
  and deleted ones have `next_due_date` NULL.
- It is recomputed in the same transaction as every write that can change it (the schedule, a
  completion added, edited or deleted, the subject's purchase date when the anchor came from it),
  and once a day by the scheduler (§6) for schedules that rolled over. Each recompute that changes
  the value takes a fresh change number.

*Different from today, on purpose:* a home-feature schedule with no completions used "today" as
its start, so it was never due. Here it counts from the date it was created.

Usage-based intervals (every 5,000 miles) are stored and shown; reminders for them wait until
the app records readings over time. Today's app doesn't remind on them either.

### 2.9 Completions — `cypherlog:completion:<id>`, `/completions` (child of a schedule)

```sql
CREATE TABLE completions (
  -- RECORD COLUMNS
  maintenance_id  TEXT NOT NULL REFERENCES maintenance(id) ON DELETE CASCADE,
  completed_date  TEXT NOT NULL,
  usage_reading   REAL,                 -- mileage or hours when done
  cost_amount     TEXT,
  currency        TEXT,
  parts_json      TEXT NOT NULL DEFAULT '[]',
  notes           TEXT
);
CREATE INDEX idx_completions_schedule ON completions (maintenance_id, completed_date DESC) WHERE deleted_utc IS NULL;
```

A receipt is a file with role `receipt`.

### 2.10 Warranties — `cypherlog:warranty:<id>`, `/warranties`

```sql
CREATE TABLE warranties (
  -- RECORD COLUMNS
  name                        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  warranty_type               TEXT NOT NULL,
  description                 TEXT,
  covered_item_name           TEXT,     -- for "custom" items that aren't records; else the covered record is a link
  provider_name               TEXT,     -- when the provider isn't a company record
  purchase_date               TEXT,
  purchase_price_amount       TEXT,
  currency                    TEXT,
  start_date                  TEXT,
  end_date                    TEXT,
  length_value                INTEGER CHECK (length_value IS NULL OR length_value > 0),
  length_unit                 TEXT CHECK (length_unit IS NULL OR length_unit IN ('weeks', 'months', 'years')),
  is_lifetime                 INTEGER NOT NULL DEFAULT 0 CHECK (is_lifetime IN (0, 1)),
  is_registered               INTEGER NOT NULL DEFAULT 0 CHECK (is_registered IN (0, 1)),
  registration_date           TEXT,
  registration_number         TEXT,
  registration_notes          TEXT,
  has_extended                INTEGER NOT NULL DEFAULT 0 CHECK (has_extended IN (0, 1)),
  extended_provider           TEXT,
  extended_end_date           TEXT,
  extended_cost_amount        TEXT,
  extended_notes              TEXT,
  notes                       TEXT,
  is_archived                 INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  CHECK (is_lifetime = 0 OR end_date IS NULL)
);
CREATE INDEX idx_warranties_end ON warranties (household_id, end_date)
  WHERE deleted_utc IS NULL AND is_archived = 0 AND end_date IS NOT NULL;
```

What a warranty covers is a link with relation `covers` to an item, vehicle or feature; its provider
a link `provider` to a company. `end_date` is computed from `start_date` (else `purchase_date`) and
the length when the person gives a length and no end date, as the app does today.

### 2.11 Subscriptions: owned by FiatLife

Sam decided on 19 Dec 2026 that FiatLife owns subscriptions (they are bills). CypherLog has no
subscriptions table and drops its Subscriptions tab. Once FiatLife's server has bills (PLAN step
5), an item, vehicle or feature links one with relation `bill` (§2.17) and shows FiatLife's card.
The numbers 2.12 onwards are kept so references don't shift.

### 2.12 Pets — `cypherlog:pet:<id>`, `/pets`

```sql
CREATE TABLE pets (
  -- RECORD COLUMNS
  name                TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  pet_type            TEXT NOT NULL,
  species             TEXT,
  breed               TEXT,
  sex                 TEXT CHECK (sex IS NULL OR sex IN ('male', 'female', 'unknown')),
  birth_date          TEXT,
  adoption_date       TEXT,
  weight              TEXT,            -- as entered, with its unit ("45 lbs")
  color               TEXT,
  is_neutered         INTEGER NOT NULL DEFAULT 0 CHECK (is_neutered IN (0, 1)),
  microchip_id        TEXT,
  license_number      TEXT,
  vet_clinic          TEXT,
  vet_phone           TEXT,
  allergies           TEXT,
  medications         TEXT,
  medical_conditions  TEXT,
  last_vet_visit      TEXT,            -- kept as the app sets it; a visit updates it (§3)
  notes               TEXT,
  is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
```

The vet's company record is a link `vet`. The photo is a file with role `photo`.

### 2.13 Vet visits — `cypherlog:vet_visit:<id>`, `/vet-visits` (child of a pet)

```sql
CREATE TABLE vet_visits (
  -- RECORD COLUMNS
  pet_id             TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
  visit_date         TEXT NOT NULL,
  visit_type         TEXT NOT NULL CHECK (visit_type IN ('checkup', 'vaccination', 'illness', 'surgery', 'dental', 'grooming', 'emergency', 'follow_up', 'other')),
  reason             TEXT NOT NULL,
  vet_clinic         TEXT,
  veterinarian       TEXT,
  diagnosis          TEXT,
  treatment          TEXT,
  prescriptions      TEXT,
  weight             TEXT,
  vaccinations_json  TEXT NOT NULL DEFAULT '[]',
  follow_up_date     TEXT,
  follow_up_notes    TEXT,
  cost_amount        TEXT,
  currency           TEXT,
  notes              TEXT
);
```

The clinic's company record is a link `vet`. Creating a visit sets the pet's `last_vet_visit` to
the later of the two dates, and its `weight` when the visit has one and the request asks
(`"update_pet_weight": true`), in the same transaction, as the app does today.

### 2.14 Projects — `cypherlog:project:<id>`, `/projects`

```sql
CREATE TABLE projects (
  -- RECORD COLUMNS
  property_id      TEXT REFERENCES properties(id),   -- placement; NULL = not tied to a property
  name             TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  description      TEXT,
  status           TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'in_progress', 'on_hold', 'completed')),
  start_date       TEXT,
  target_date      TEXT,
  completion_date  TEXT,
  budget_amount    TEXT,
  currency         TEXT,
  notes            TEXT,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
```

Contractors are links `contractor` to companies. The project's story is a link `timeline` to a
`timestamp:event:<id>` ref (PLAN, first thin slice). `budget_amount` is the project's budget, and
CypherLog's own (Sam, 22 Dec 2026); what was paid against it comes from FiatLife (§4.1).

### 2.15 Project children

```sql
-- Diary entries — cypherlog:project_entry:<id>, /project-entries
CREATE TABLE project_entries (
  -- RECORD COLUMNS
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  entry_date  TEXT NOT NULL,
  title       TEXT,
  body        TEXT NOT NULL
);

-- Tasks — cypherlog:task:<id>, /tasks
CREATE TABLE tasks (
  -- RECORD COLUMNS
  project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  description     TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  is_completed    INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
  completed_date  TEXT,
  priority        TEXT CHECK (priority IS NULL OR priority IN ('low', 'medium', 'high')),
  due_date        TEXT,
  position        INTEGER NOT NULL DEFAULT 0
);

-- Materials and expenses — cypherlog:material:<id>, /materials
CREATE TABLE materials (
  -- RECORD COLUMNS
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  category          TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('materials', 'labor', 'rentals', 'permits', 'tools', 'delivery', 'other')),
  quantity          REAL,
  unit              TEXT,
  unit_price_amount TEXT,
  total_amount      TEXT,            -- the planned line total
  estimated_amount  TEXT,
  actual_amount     TEXT,
  currency          TEXT,
  is_purchased      INTEGER NOT NULL DEFAULT 0 CHECK (is_purchased IN (0, 1)),
  purchased_date    TEXT,
  vendor            TEXT,
  notes             TEXT
);

-- Research and planning notes — cypherlog:research_note:<id>, /research-notes
CREATE TABLE research_notes (
  -- RECORD COLUMNS
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  quotes_json  TEXT NOT NULL DEFAULT '[]'
);
```

Today a task edit is "delete the old event and publish a new one". On the server a task is one
record edited in place, so its ref stays stable.

### 2.16 Files

B §11 stores each file once under `files/ab/cd/<sha256>`. The shared crate owns the `files` table
(hash, size, detected type, reference count). CypherLog adds one table that says which record uses
which file, for every record type, instead of one `<record>_files` table per type (proposal P3):

```sql
CREATE TABLE record_files (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  record_type   TEXT NOT NULL,          -- 'item', 'vehicle', 'company', ...
  record_id     TEXT NOT NULL,          -- no FK: one table for every type; cleaned with the record
  role          TEXT NOT NULL CHECK (role IN ('receipt', 'manual', 'document', 'invoice', 'photo', 'warranty')),
  sha256        TEXT REFERENCES files(sha256),   -- NULL only for status 'external'
  name          TEXT,
  mime          TEXT,                   -- detected from the bytes (B §11), never the uploader's
  bytes         INTEGER,
  status        TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'external')),
  external_url  TEXT,                   -- 'external': a link to a page elsewhere (a web manual); never fetched
  meta_json     TEXT NOT NULL DEFAULT '{}',   -- invoice {date, amount, description}; document {uploaded_at}
  position      INTEGER NOT NULL DEFAULT 0,
  created_utc   TEXT NOT NULL,
  created_by    TEXT NOT NULL,
  CHECK ((status = 'stored') = (sha256 IS NOT NULL)),
  CHECK (status <> 'external' OR external_url IS NOT NULL)
);
CREATE INDEX idx_record_files_record ON record_files (record_id);
CREATE UNIQUE INDEX idx_record_files_once ON record_files (record_id, role, sha256) WHERE sha256 IS NOT NULL;
```

- A file row is part of its record: it is read, written, and hidden exactly with it, and a change
  to a record's files is a write to the record (`version` + 1, a fresh change number).
- Hard-deleting a record removes its rows; a file on disk goes when nothing refers to it (crate
  `cleanup`).

### 2.17 Links

The crate's `record_links` (B §6, TS §12.4) with CypherLog refs:

```sql
CREATE TABLE record_links (
  id                 TEXT PRIMARY KEY,
  household_id       TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  from_type          TEXT NOT NULL,
  from_id            TEXT NOT NULL,       -- a CypherLog record; no FK (any table)
  to_ref             TEXT NOT NULL CHECK (to_ref GLOB '?*:?*:?*'),
  relation           TEXT NOT NULL DEFAULT 'related',
  created_by         TEXT NOT NULL,
  created_utc        TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_record_links_unique ON record_links (from_id, to_ref, relation);
CREATE INDEX idx_record_links_to ON record_links (to_ref);
```

Relations CypherLog uses: `serviced_by` (maintenance → company), `covers` (warranty → item,
vehicle, feature), `provider` (warranty → company), `contractor` (project → company), `vet` (pet or vet visit → company),
`bill` (item, vehicle or feature → a FiatLife bill, [D1]), `timeline` (project →
TimeStamp), `related` (anything else, and the default). A relation is trimmed, at most 64
characters, no control characters (TS §12.4).

A link is part of the record it starts from: it is visible with it, and adding or removing one is a
write to that record (`version` + 1, fresh change number). Parent and placement columns are
reported by `GET /links` as links too, with relations `parent` and `in` (§3.4), so other apps
see one shape; they are not stored twice.

### 2.18 Preferences

The crate's per-person `user_preferences (user_id, household_id, prefs_json)` holds the settings
that NIP-78 `cypherlog/preferences` holds today and that still matter with a server: tab order and
dashboard card order, view modes, colour theme, entry and display currency, weight units, custom
and hidden types (vehicle, company, warranty, pet). Custom rooms and home features
become records (§2.2, §2.3). Relay lists, private relays, Blossom servers and per-category
encryption settings are relay-era settings and are not stored on the server.

## 3. Routes

Everything is under `/api/v1` and listed with its credential in `docs/openapi.json`, with the
drift test (B §6). The routes every app has (auth, households, invitations, tokens, drafts,
changes, cards, links, backlinks, peer cards, notification channels, admin credentials, `/mcp`)
come from the crate unchanged. B §6's two import routes are left out (§8).

### 3.1 Record routes

For every type in §2, `/api/v1/households/{slug}/<plural>` with B §6's five operations:

| Type | Plural | List filters (all optional) |
|---|---|---|
| property | `properties` | `include_archived` |
| room | `rooms` | `property_id` |
| feature | `features` | `property_id` |
| item | `items` | `property_id`, `room_id`, `category`, `include_archived` |
| vehicle | `vehicles` | `include_archived` |
| company | `companies` | `service_type`, `include_archived` |
| work_log | `work-logs` | `company_id` |
| maintenance | `maintenance` | `property_id` (through the subject), `item_id`, `vehicle_id`, `feature_id`, `include_archived` |
| completion | `completions` | `maintenance_id` |
| warranty | `warranties` | `covers=<ref>`, `include_archived` |
| pet | `pets` | `include_archived` |
| vet_visit | `vet-visits` | `pet_id` |
| project | `projects` | `property_id`, `status`, `include_archived` |
| project_entry | `project-entries` | `project_id` |
| task | `tasks` | `project_id`, `is_completed` |
| material | `materials` | `project_id`, `is_purchased` |
| research_note | `research-notes` | `project_id` |

- **Lists** are newest first by `created_utc` then `id`, except children of one parent, which come
  in their natural order: completions and vet visits by date descending, tasks by `position`, rooms
  and features by `position`, diary entries by `entry_date` descending. The answer is
  `{"<plural with _>": [...], "next_cursor": …}` (`work_logs`, `vet_visits`, …). Archived records
  are left out unless `include_archived=true`. A filter naming a record the caller can't see
  returns an empty list, never an error.
- **A record in an answer** is its columns (without `household_id`, `change_seq` and
  `extensions_json`, which appears as `extensions`), plus `ref`, `files` (its `record_files` rows:
  `{id, role, sha256, name, mime, bytes, status, external_url, meta}`) and `links` (its outgoing links the caller can see, `{ref, relation}`).
- **Create** takes the fields, optional `visibility` (default `household` for a person signed in
  to a household with other members, `private` when they are alone; a child's is the parent's and
  may not be sent), `external_id`, `files: [{sha256 | external_url, role, name?, meta?}]` and
  `links: [{ref, relation?}]`. A `sha256` must name a file the caller uploaded (§3.3).
- **Edit** (`PATCH`, `expected_version` required) takes any field, `files` and `links` as full
  replacement lists, and `visibility` (record owner only, §1.4). Sending a child's `visibility` or
  parent column is `400 {"error":"validation error: <field> can't be changed"}`; moving a task to
  another project is a new task.
- **Delete** and `?hard=true` as B §6, with the cascade of §1.3.

### 3.2 CypherLog's own read routes

| Route | Needs | Answers |
|---|---|---|
| `GET /households/{slug}/maintenance/due?within_days=30&property_id=` | `read` | Live, unarchived schedules the caller can see with `next_due_date` ≤ today + `within_days` (0–366, default 30), overdue first, then by date: `{"due": [{ref, id, description, subject: {ref, title} \| null, next_due_date, days_until, last_completed_date}]}` |
| `GET /households/{slug}/warranties/expiring?within_days=60` | `read` | Live, unarchived, non-lifetime warranties with `end_date` (or `extended_end_date` when later) in `[today − 30, today + within_days]` (0–730, default 60): `{"expiring": [{ref, id, name, end_date, days_until, covers: [{ref, title}]}]}` |
| `GET /households/{slug}/projects/{id}/summary` | `read` | `{ref, budget: {amount, currency} \| null, planned, spent, remaining, by_category: [{category, planned, spent}], tasks: {open, done}, entries, last_entry_date}`. Materials are summed per currency, never converted: `planned` and `spent` are objects keyed by currency (`{"USD": "1150.50"}`, `"default"` for amounts with no currency), amounts as exact decimal strings. `remaining` is the budget minus what was spent in the budget's own currency, or `null` with no budget |
| `GET /households/{slug}/history?ref=<ref>` | `read` | For an item, vehicle, feature or pet: its maintenance with completions, the warranties linked to it, its FiatLife bill links, and its vet visits, each the caller can see, newest first. A ref the caller can't see is `404` as missing |

Each is computed from records the caller can see, and nothing else (B §16 rule 2): a sum, count,
subject title or "last completed" date never includes a hidden record.

### 3.3 Files

| Route | Needs | Does |
|---|---|---|
| `POST /households/{slug}/files` | `write`, not a reader | Plain upload, at most 64 MiB (B §11). Optional `?expect_sha256=` : the server hashes what it received and refuses a mismatch with `400 {"error":"validation error: sha256"}`, storing nothing. Answers `201 {sha256, bytes, mime}` (`200` when the caller already uploaded it). The file is usable only by its uploader until a record names it; unclaimed uploads go after 24 hours (crate `cleanup`) |
| `GET /households/{slug}/<plural>/{id}/files/{file id}` | `read` | The file, under the record's access check and B §11's headers; one identical `404` for missing and hidden |

tus uploads (B §11) aren't needed at first: receipts, manuals and photos fit in 64 MiB.

### 3.4 Links between records

| Route | Needs | Does |
|---|---|---|
| `POST /households/{slug}/<plural>/{id}/links` | `write`, may edit the record (§1.4) | `{ref, relation?}`; `201`, or `200` if already there. Audience rule (§1.3) applies |
| `DELETE /households/{slug}/<plural>/{id}/links?ref=&relation=` | same | `204`, or `404` |
| `GET /api/v1/links?ref=<ref>` | `read` | Crate route (TS §12.4 shape): `links` (stored links plus parent `parent` and placement `in`), and `linked_from` (CypherLog records the caller can see that point here, by link, parent or placement column) |

### 3.5 Preferences

`GET/PUT /api/v1/households/{slug}/preferences` (crate, opaque JSON per person, as TS
`user_preferences`).

## 4. Cards

The card format is TimeStamp's (TS §12.4) until contract v0 exists, with one change: the field
`archive` is named `household` (B, Decisions: contract v0 picks the shared name; proposal P5).

```json
{ "ref": "cypherlog:item:0195…", "household": "<slug>", "type": "item", "title": "…", "summary": "…",
  "icon": "item", "date": "2023-05-14", "figures": [], "url": "https://cypherlog.box.local/…", "updated_utc": "…" }
```

`url` is the app's page for the record (`<public URL>/<plural>/<id>`, or the parent's page for a
child). `updated_utc` is the record's `updated_utc`. `icon` is the type unless stated. Text
over 140 characters is cut. Every count, sum and date in a card comes only from records the
caller can see.

| Type | `title` | `summary` | `date` | `figures` |
|---|---|---|---|---|
| property | name | address, else `"<n> rooms"` | `null` | Rooms, Items, Open projects |
| room | name | property name | `null` | Items |
| feature | name | property name | `null` | Maintenance tasks |
| item | name | `manufacturer · room` (whichever exist), icon by category (`appliance`, `equipment`, …) | `purchase_date` | Next maintenance (date or "—"), Warranty ("until <date>", "lifetime", "expired" or "—") |
| vehicle | name | `year make model` · `vehicle_type` | `purchase_date` | Mileage (or engine hours or Hobbs time, whichever is set), Next maintenance |
| company | name | `service_type` | `null` | Work logs, Last work (date) |
| work_log | description | company name · amount | `date_end` | Total |
| maintenance | description | subject title · `"every <n> <unit>"` or `"log only"` | `next_due_date` | Next due, Last done |
| completion | schedule description | `"done <date>"` | `completed_date` | Cost (when set) |
| warranty | name | `"until <end date>"`, `"lifetime"` or `"no end date"` · covered title | `end_date` | Ends, Extended until (when set) |
| pet | name | `pet_type · breed` | `birth_date` | Last vet visit, Next follow-up |
| vet_visit | `"<visit type> · <pet name>"` | reason | `visit_date` | Cost (when set) |
| project | name | `status` · `"<done>/<all> tasks"` | `start_date` | Budget, Spent, Left (costs typed here; payments from FiatLife are never added in, §4.1) |
| project_entry | title, else entry date | first line of body | `entry_date` | `[]` |
| task | description | `"done"` or `"due <date>"` or `"open"` · project name | `due_date` | `[]` |
| material | name | category · amount · `"bought"` or `"planned"` | `purchased_date` | `[]` |
| research_note | title | first line of body | `created_utc` date | `[]` |

### 4.1 Links with FiatLife

FiatLife keeps which payment was for which business or project (its SCHEMA §2.19). CypherLog gives it the
names to choose from, and shows a person the payments FiatLife lets them see. Nothing FiatLife answers is
stored, logged or searchable here, except the id of a payment someone keeps a receipt for (§4.2), and
agents don't get it.

| Route | Needs | Answers |
|---|---|---|
| `GET /api/v1/link-targets?type=company\|project&q=` | `peer` | For FiatLife: live, unarchived businesses or projects the key's person can see, by name, at most 100: `{targets: [{ref, type, name, detail, visibility, url}]}`. `?refs=` (at most 100) answers the names behind refs instead, archived ones included, leaving out what the person can't see |
| `GET /households/{slug}/payments?ref=` | session | `{status: "ok", payments: [{id, date, payee, amount, pending, url, receipts}], total, count, first_date, budget: {amount, currency} \| null, left, other_receipts}`, asked of FiatLife with the caller's own key. Else `{status, other_receipts}`: `not_connected`, `refused` or `unavailable`. `404` for a record the caller can't see |

`left` is the project's budget less `total`, or `null` when the budget isn't in US dollars, which FiatLife
counts in. A budget with no currency is in the household's own, so the page hides `left` when that isn't
dollars. Costs typed on a project or a work log are never added to payments.

### 4.2 Receipts on payments

A receipt is attached to a payment here, on a business's or project's page. The file is kept in CypherLog
only; FiatLife is told nothing (Sam, 22 Dec 2026).

```sql
CREATE TABLE payment_receipts (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  payment_id    TEXT NOT NULL,          -- FiatLife's id; nothing else of the payment is kept
  record_type   TEXT NOT NULL CHECK (record_type IN ('company', 'project')),
  record_id     TEXT NOT NULL,          -- where it was added
  sha256        TEXT NOT NULL REFERENCES files(sha256),
  name          TEXT,
  created_utc   TEXT NOT NULL,
  created_by    TEXT NOT NULL
);
```

It isn't a `record_files` row, because those are seen by everyone who sees the record, and a receipt for a
payment on someone's private account would give that payment away.

- **Who sees one:** the person who added it, always. Anyone else, only while FiatLife shows them that
  payment with their own key, and only if they can see the record it was added to.
- It shows on its payment wherever that payment is listed: on the project too, when added on the business.
- **When the payment isn't listed** (unlinked, or FiatLife stopped or gone), the person who added it finds it
  in `other_receipts` on the record it was added to.
- Hard-deleting that record deletes its receipts. In the trash it keeps them.
- Receipts aren't records: no change feed, search, MCP or drafts.

| Route | Needs | Does |
|---|---|---|
| `POST /households/{slug}/payments/receipts` | session, not a reader | `{ref, payment_id, sha256, name?}`, after `POST /files` (§3.3). `201 {id}`, or `200` when it is already there. `404` unless FiatLife shows the caller that payment for `ref` now; `409` when FiatLife can't be asked |
| `GET /households/{slug}/payments/receipts/{id}?ref=` | session | The file, with §3.3's headers. `ref` is the page it is opened from, needed by anyone but who added it. One identical `404` for missing and hidden |
| `DELETE /households/{slug}/payments/receipts/{id}?ref=` | session | `204`. Who added it, or a household `owner` who can see it; `403` for others who can see it |

A receipt is `{id, name, mime, bytes, can_remove}`.

## 5. MCP

The six common tools come from the crate, each a thin call to its route with the agent's own
token (B §14): `search` runs over the text columns of every type (names, descriptions, notes,
diary bodies) with the caller's visibility; `get` takes any CypherLog ref; `create_draft` accepts
every type in §2 (a create, an edit with `target_id`, or a link, TS §12.4 proposals).

CypherLog adds:

| Tool | Input | Route | Needs |
|---|---|---|---|
| `list_properties` | `{household}` | `GET …/properties` | `read` |
| `list_records` | `{household, type, filters?, limit?, cursor?}` | `GET …/<plural>` with the §3.1 filters for that type | `read` |
| `maintenance_due` | `{household, within_days?, property_id?}` | `GET …/maintenance/due` | `read` |
| `warranties_expiring` | `{household, within_days?}` | `GET …/warranties/expiring` | `read` |
| `project_summary` | `{household, project_id}` | `GET …/projects/{id}/summary` | `read` |
| `record_history` | `{household, ref}` | `GET …/history` | `read` |
| `utility_summary` | `{household, utility_type?, property_id?, months?}` | `GET …/utility-readings/summary` | `read` |

`utility_readings` (`/utility-readings`, `cypherlog:utility_reading:<id>`, migration `cypherlog_0005`) tracks home utility consumption (`electric`, `gas`, `water`, `sewer`, `propane`, `oil`, `solar`, `other`), billing periods (`period_start <= period_end`), optional meter readings, optional `bill_amount`/`currency`/`unit_rate` for trend analysis (FiatLife remains the accounting source of truth), `is_estimated`, notes, and attached bill PDFs (`files` with role `invoice`). Agents draft readings via `create_draft` and read aggregates via `utility_summary` or `list_records(type="utility_reading")`.

An unknown `type` is a tool error `{"status": 400, "error": "unknown type"}` and no route is called.
Agents never hard-delete.

## 6. Jobs and the scheduler

Kinds every app has (crate): `notify`, `backup_db`, `cleanup`. CypherLog adds:

| Kind | `dedupe_key` | Does |
|---|---|---|
| `due_scan` | `due_scan:<household id>:<local date>` | Once a day per household: recomputes `next_due_date` for schedules whose date has passed (§2.8), then queues `notify` for `maintenance_due` and `warranty_expiring` (below) |

**The scheduler** is TimeStamp's (TS §10.9): one pass at startup and then every minute, in the
server's home zone (`CYPHERLOG_TIMEZONE`, else the machine's, else UTC). Each pass queues
`due_scan` for each household for today, if it doesn't exist yet. A day missed while the server
was off is covered by the next scan, which looks at everything due up to today.

**Which notices.** For each schedule the scan finds due within 7 days or overdue, one
`maintenance_due` notice per person who can see it, at most once per (schedule, due date):
`notify` dedupe `maintenance_due:<schedule id>:<next_due_date>:<user id>`. For warranties, one
`warranty_expiring` notice 30 days before the end date and one on the day, per person who can
see it: `warranty_expiring:<warranty id>:<end date>:<30|0>:<user id>`. A day the server was off is
caught up: the 30-day notice goes on any day from 30 days before until the end, the on-the-day one
during the week after it.

Each key is also written to `due_notices`, so a notice goes once even after the crate's `cleanup`
removes finished jobs (30 days), which a schedule left overdue for months would otherwise outlive:

```sql
CREATE TABLE due_notices (
  key          TEXT PRIMARY KEY,          -- the dedupe above
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_utc  TEXT NOT NULL
);
```

## 7. Notification events

| Event | Default | Message (no record content, B §10) |
|---|---|---|
| `backup_failure` | on | crate |
| `maintenance_due` | on | "Maintenance is due soon in CypherLog. Open CypherLog to see what." |
| `warranty_expiring` | on | "A warranty is ending soon in CypherLog. Open CypherLog to see which." |

The message never names the appliance, pet, company or anything else from a record, because it
passes through other people's services.

## 8. Leaving the relays

Sam decided on 19 Dec 2026 that CypherLog has **no relay importer**: the data in the app today will
be entered again by hand. So, departing from B §15 (proposal P1):

- There are no `import/nostr` or `import/report` routes, no import job and no import tables.
- `NIP.md` stays in the repository as the record of the relay-era format; it is no longer a spec
  the server follows.
- `external_id` still exists on every record (B §4) for offline creates (`client:<uuid>`) and any
  later importer; nothing writes `nostr:` IDs.
- The server never reads from or writes to a relay, except to send NIP-17 notifications from its
  own key (B §10).
- The relay events stay where they are, untouched. The apps stop reading and writing them when
  they switch to the server (M4); the relay code is removed only when Sam says so.

## 9. Open decisions: what each answer changes

### 9.1 [D1] Subscriptions: decided

FiatLife owns them (Sam, 19 Dec 2026); see §2.11.

### 9.2 [D2] Features tied to Nostr: decided

The Shakespeare AI chat hook (`useShakespeare`), Nostr comments (`components/comments`), DMs
(`components/dm`, `DMProvider`) and zaps (`ZapButton`) are template code no page uses. They are
deleted when the apps switch to the server (M4) (Sam, 19 Dec 2026). AI arrives later through MCP and
the person's own agent (PLAN); the only Nostr messaging is the server's `nostr_dm` notifications
(B §10).

### 9.3 [D3] Packaging: decided

Sam, 20 Dec 2026: CypherLog runs only as a self-hosted package on a server. The public hosted site
comes down and its domain isn't renewed (Sam does both himself).

- **One Start9 package** (version 0.2.0) runs the Rust server, and the server also serves the built
  web app. The data folder sits on the package volume, which StartOS backs up. The health check is
  `GET /api/v1/health`, and `cypherlog bootstrap` is a StartOS action that prints the one-time setup
  link.
- **No relay dependency.** The optional Haven or Nostr RS Relay dependency is dropped: the server
  needs no relay for data. A relay for `nostr_dm` notifications is just a URL in settings.
- **No public deployments.** The GitHub Pages workflow (`.github/workflows/deploy.yml`), GitLab
  Pages (`.gitlab-ci.yml`, `pages` job) and Vercel (`vercel.json`) configs are removed in M4, along
  with the `404.html` copy that only GitHub Pages needed. The web app is reached at the server's own
  address on the private network (StartTunnel or similar for remote access, PLAN).
- **The Android app** connects to the person's server by URL, chosen at first run. It no longer
  points at a public site.
- **Docker / NAS** comes later, with the rest of the suite (PLAN step 7). The server binary and the
  `<APP>_*` settings already make that a packaging job only.
- Going from 0.1.x (a static site with no data) needs no data migration.
