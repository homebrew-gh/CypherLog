//! CypherLog's tables (SCHEMA.md §2). The crate's own tables (accounts, files, links, jobs, …)
//! come from `homebrew-server`'s migrations, which always run first.

use homebrew_server::db::Migration;

/// B §4's common columns, in the crate's order (SCHEMA §1.1).
macro_rules! record_columns {
    () => {
        "
  id               TEXT PRIMARY KEY,
  household_id     TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  owner_user_id    TEXT NOT NULL REFERENCES users(id),
  visibility       TEXT NOT NULL CHECK (visibility IN ('private', 'household')),
  version          INTEGER NOT NULL DEFAULT 1,
  change_seq       INTEGER NOT NULL,
  created_utc      TEXT NOT NULL,
  updated_utc      TEXT NOT NULL,
  deleted_utc      TEXT,
  created_by       TEXT NOT NULL,
  updated_by       TEXT NOT NULL,
  external_id      TEXT,
  extensions_json  TEXT NOT NULL DEFAULT '{}',
  creator_user_id  TEXT NOT NULL REFERENCES users(id),"
    };
}

/// The three indexes every record table has (SCHEMA §1.1).
macro_rules! record_indexes {
    ($t:literal) => {
        concat!(
            "CREATE UNIQUE INDEX idx_", $t, "_external_id ON ", $t, " (household_id, creator_user_id, external_id)
  WHERE external_id IS NOT NULL AND deleted_utc IS NULL;
CREATE UNIQUE INDEX idx_", $t, "_change_seq ON ", $t, " (change_seq);
CREATE INDEX idx_", $t, "_list ON ", $t, " (household_id, deleted_utc, created_utc DESC, id DESC);
"
        )
    };
}

pub const MIGRATIONS: &[Migration] = &[INITIAL, PAYMENT_RECEIPTS, ALLOW_USAGE_ONLY_MAINTENANCE, ADD_PET_MAINTENANCE, ADD_UTILITY_READINGS];

const INITIAL: Migration = Migration {
    id: "cypherlog_0001",
    sql: concat!(
        "CREATE TABLE properties (", record_columns!(), "
  name             TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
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
", record_indexes!("properties"), "
CREATE UNIQUE INDEX idx_properties_primary ON properties (household_id) WHERE is_primary = 1 AND deleted_utc IS NULL;

CREATE TABLE rooms (", record_columns!(), "
  property_id  TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  floor        TEXT,
  notes        TEXT,
  position     INTEGER NOT NULL DEFAULT 0
);
", record_indexes!("rooms"), "
CREATE UNIQUE INDEX idx_rooms_name ON rooms (property_id, lower(name)) WHERE deleted_utc IS NULL;
CREATE INDEX idx_rooms_property ON rooms (property_id, position);

CREATE TABLE features (", record_columns!(), "
  property_id  TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  notes        TEXT,
  position     INTEGER NOT NULL DEFAULT 0
);
", record_indexes!("features"), "
CREATE UNIQUE INDEX idx_features_name ON features (property_id, lower(name)) WHERE deleted_utc IS NULL;
CREATE INDEX idx_features_property ON features (property_id, position);

CREATE TABLE items (", record_columns!(), "
  property_id     TEXT REFERENCES properties(id),
  room_id         TEXT REFERENCES rooms(id),
  name            TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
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
", record_indexes!("items"), "
CREATE INDEX idx_items_property ON items (property_id);
CREATE INDEX idx_items_room ON items (room_id);

CREATE TABLE vehicles (", record_columns!(), "
  name                  TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  vehicle_type          TEXT NOT NULL,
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
  warranty_expiry       TEXT,
  notes                 TEXT,
  is_archived           INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
", record_indexes!("vehicles"), "
CREATE TABLE companies (", record_columns!(), "
  name             TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  service_type     TEXT NOT NULL,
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
", record_indexes!("companies"), "
CREATE TABLE work_logs (", record_columns!(), "
  company_id    TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  description   TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  date_start    TEXT,
  date_end      TEXT,
  total_amount  TEXT,
  currency      TEXT,
  notes         TEXT,
  CHECK ((date_start IS NULL) = (date_end IS NULL)),
  CHECK (date_start IS NULL OR date_start <= date_end)
);
", record_indexes!("work_logs"), "
CREATE INDEX idx_work_logs_company ON work_logs (company_id, date_end);

CREATE TABLE maintenance (", record_columns!(), "
  item_id          TEXT REFERENCES items(id),
  vehicle_id       TEXT REFERENCES vehicles(id),
  feature_id       TEXT REFERENCES features(id),
  description      TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  is_log_only      INTEGER NOT NULL DEFAULT 0 CHECK (is_log_only IN (0, 1)),
  frequency_value  INTEGER CHECK (frequency_value IS NULL OR frequency_value BETWEEN 1 AND 1000),
  frequency_unit   TEXT CHECK (frequency_unit IS NULL OR frequency_unit IN ('days', 'weeks', 'months', 'years')),
  usage_interval   REAL CHECK (usage_interval IS NULL OR usage_interval > 0),
  usage_unit       TEXT CHECK (usage_unit IS NULL OR usage_unit IN ('miles', 'km', 'hours')),
  parts_json       TEXT NOT NULL DEFAULT '[]',
  anchor_date      TEXT NOT NULL,
  anchor_source    TEXT NOT NULL DEFAULT 'created' CHECK (anchor_source IN ('subject', 'created', 'person')),
  next_due_date    TEXT,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  CHECK ((item_id IS NOT NULL) + (vehicle_id IS NOT NULL) + (feature_id IS NOT NULL) <= 1),
  CHECK (is_log_only = 1 OR (frequency_value IS NOT NULL AND frequency_unit IS NOT NULL)),
  CHECK ((usage_interval IS NULL) = (usage_unit IS NULL))
);
", record_indexes!("maintenance"), "
CREATE INDEX idx_maintenance_due ON maintenance (household_id, next_due_date)
  WHERE deleted_utc IS NULL AND is_archived = 0 AND next_due_date IS NOT NULL;
CREATE INDEX idx_maintenance_item ON maintenance (item_id);
CREATE INDEX idx_maintenance_vehicle ON maintenance (vehicle_id);
CREATE INDEX idx_maintenance_feature ON maintenance (feature_id);

CREATE TABLE completions (", record_columns!(), "
  maintenance_id  TEXT NOT NULL REFERENCES maintenance(id) ON DELETE CASCADE,
  completed_date  TEXT NOT NULL,
  usage_reading   REAL,
  cost_amount     TEXT,
  currency        TEXT,
  parts_json      TEXT NOT NULL DEFAULT '[]',
  notes           TEXT
);
", record_indexes!("completions"), "
CREATE INDEX idx_completions_schedule ON completions (maintenance_id, completed_date DESC) WHERE deleted_utc IS NULL;

CREATE TABLE warranties (", record_columns!(), "
  name                        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  warranty_type               TEXT NOT NULL,
  description                 TEXT,
  covered_item_name           TEXT,
  provider_name               TEXT,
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
", record_indexes!("warranties"), "
CREATE INDEX idx_warranties_end ON warranties (household_id, end_date)
  WHERE deleted_utc IS NULL AND is_archived = 0 AND end_date IS NOT NULL;

CREATE TABLE pets (", record_columns!(), "
  name                TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  pet_type            TEXT NOT NULL,
  species             TEXT,
  breed               TEXT,
  sex                 TEXT CHECK (sex IS NULL OR sex IN ('male', 'female', 'unknown')),
  birth_date          TEXT,
  adoption_date       TEXT,
  weight              TEXT,
  color               TEXT,
  is_neutered         INTEGER NOT NULL DEFAULT 0 CHECK (is_neutered IN (0, 1)),
  microchip_id        TEXT,
  license_number      TEXT,
  vet_clinic          TEXT,
  vet_phone           TEXT,
  allergies           TEXT,
  medications         TEXT,
  medical_conditions  TEXT,
  last_vet_visit      TEXT,
  notes               TEXT,
  is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);
", record_indexes!("pets"), "
CREATE TABLE vet_visits (", record_columns!(), "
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
", record_indexes!("vet_visits"), "
CREATE INDEX idx_vet_visits_pet ON vet_visits (pet_id, visit_date DESC);

CREATE TABLE projects (", record_columns!(), "
  property_id      TEXT REFERENCES properties(id),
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
", record_indexes!("projects"), "
CREATE TABLE project_entries (", record_columns!(), "
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  entry_date  TEXT NOT NULL,
  title       TEXT,
  body        TEXT NOT NULL
);
", record_indexes!("project_entries"), "
CREATE INDEX idx_project_entries_project ON project_entries (project_id, entry_date DESC);

CREATE TABLE tasks (", record_columns!(), "
  project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  description     TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  is_completed    INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
  completed_date  TEXT,
  priority        TEXT CHECK (priority IS NULL OR priority IN ('low', 'medium', 'high')),
  due_date        TEXT,
  position        INTEGER NOT NULL DEFAULT 0
);
", record_indexes!("tasks"), "
CREATE INDEX idx_tasks_project ON tasks (project_id, position);

CREATE TABLE materials (", record_columns!(), "
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  category          TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('materials', 'labor', 'rentals', 'permits', 'tools', 'delivery', 'other')),
  quantity          REAL,
  unit              TEXT,
  unit_price_amount TEXT,
  total_amount      TEXT,
  estimated_amount  TEXT,
  actual_amount     TEXT,
  currency          TEXT,
  is_purchased      INTEGER NOT NULL DEFAULT 0 CHECK (is_purchased IN (0, 1)),
  purchased_date    TEXT,
  vendor            TEXT,
  notes             TEXT
);
", record_indexes!("materials"), "
CREATE INDEX idx_materials_project ON materials (project_id);

CREATE TABLE research_notes (", record_columns!(), "
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  quotes_json  TEXT NOT NULL DEFAULT '[]'
);
", record_indexes!("research_notes"), "
CREATE INDEX idx_research_notes_project ON research_notes (project_id);

CREATE TABLE record_files (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  record_type   TEXT NOT NULL,
  record_id     TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('receipt', 'manual', 'document', 'invoice', 'photo', 'warranty')),
  sha256        TEXT REFERENCES files(sha256),
  name          TEXT,
  mime          TEXT,
  bytes         INTEGER,
  status        TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'external')),
  external_url  TEXT,
  meta_json     TEXT NOT NULL DEFAULT '{}',
  position      INTEGER NOT NULL DEFAULT 0,
  created_utc   TEXT NOT NULL,
  created_by    TEXT NOT NULL,
  CHECK ((status = 'stored') = (sha256 IS NOT NULL)),
  CHECK (status <> 'external' OR external_url IS NOT NULL)
);
CREATE INDEX idx_record_files_record ON record_files (record_id);

-- Notices already queued (SCHEMA §6): a notice goes once per key, even after old jobs are pruned.
CREATE TABLE due_notices (
  key          TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_utc  TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_record_files_once ON record_files (record_id, role, sha256) WHERE sha256 IS NOT NULL;
"
    ),
};

/// Receipts for payments FiatLife lists (SCHEMA §4.2). `payment_id` is FiatLife's own id, and all
/// that is kept of a payment.
const PAYMENT_RECEIPTS: Migration = Migration {
    id: "cypherlog_0002",
    sql: "CREATE TABLE payment_receipts (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  payment_id    TEXT NOT NULL,
  record_type   TEXT NOT NULL CHECK (record_type IN ('company', 'project')),
  record_id     TEXT NOT NULL,
  sha256        TEXT NOT NULL REFERENCES files(sha256),
  name          TEXT,
  created_utc   TEXT NOT NULL,
  created_by    TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_payment_receipts_once ON payment_receipts (household_id, payment_id, record_id, created_by, sha256);
CREATE INDEX idx_payment_receipts_record ON payment_receipts (record_id);
",
};

/// Allow mileage/hours-only maintenance schedules (SCHEMA §2.8).
///
/// `homebrew-server` executes each migration inside `BEGIN IMMEDIATE` with `PRAGMA foreign_keys = ON`
/// (where `PRAGMA foreign_keys = OFF` is a no-op). Because `completions.maintenance_id` is the only FK
/// referencing `maintenance(id)` and nothing references `completions(id)`, both tables are staged and
/// dropped in child-first order, then recreated in parent-first order.
const ALLOW_USAGE_ONLY_MAINTENANCE: Migration = Migration {
    id: "cypherlog_0003",
    sql: concat!(
        "CREATE TABLE _cypherlog_0003_completions AS SELECT * FROM completions;
DROP TABLE completions;
CREATE TABLE _cypherlog_0003_maintenance AS SELECT * FROM maintenance;
DROP TABLE maintenance;
UPDATE _cypherlog_0003_maintenance
  SET frequency_value = NULL, frequency_unit = NULL
  WHERE is_log_only = 1 AND ((frequency_value IS NULL) <> (frequency_unit IS NULL));
CREATE TABLE maintenance (", record_columns!(), "
  item_id          TEXT REFERENCES items(id),
  vehicle_id       TEXT REFERENCES vehicles(id),
  feature_id       TEXT REFERENCES features(id),
  description      TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  is_log_only      INTEGER NOT NULL DEFAULT 0 CHECK (is_log_only IN (0, 1)),
  frequency_value  INTEGER CHECK (frequency_value IS NULL OR frequency_value BETWEEN 1 AND 1000),
  frequency_unit   TEXT CHECK (frequency_unit IS NULL OR frequency_unit IN ('days', 'weeks', 'months', 'years')),
  usage_interval   REAL CHECK (usage_interval IS NULL OR usage_interval > 0),
  usage_unit       TEXT CHECK (usage_unit IS NULL OR usage_unit IN ('miles', 'km', 'hours')),
  parts_json       TEXT NOT NULL DEFAULT '[]',
  anchor_date      TEXT NOT NULL,
  anchor_source    TEXT NOT NULL DEFAULT 'created' CHECK (anchor_source IN ('subject', 'created', 'person')),
  next_due_date    TEXT,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  CHECK ((item_id IS NOT NULL) + (vehicle_id IS NOT NULL) + (feature_id IS NOT NULL) <= 1),
  CHECK ((frequency_value IS NULL) = (frequency_unit IS NULL)),
  CHECK ((usage_interval IS NULL) = (usage_unit IS NULL)),
  CHECK (is_log_only = 1 OR (frequency_value IS NOT NULL AND frequency_unit IS NOT NULL) OR (usage_interval IS NOT NULL AND usage_unit IS NOT NULL))
);
", record_indexes!("maintenance"), "
CREATE INDEX idx_maintenance_due ON maintenance (household_id, next_due_date)
  WHERE deleted_utc IS NULL AND is_archived = 0 AND next_due_date IS NOT NULL;
CREATE INDEX idx_maintenance_item ON maintenance (item_id);
CREATE INDEX idx_maintenance_vehicle ON maintenance (vehicle_id);
CREATE INDEX idx_maintenance_feature ON maintenance (feature_id);
INSERT INTO maintenance SELECT * FROM _cypherlog_0003_maintenance;
CREATE TABLE completions (", record_columns!(), "
  maintenance_id  TEXT NOT NULL REFERENCES maintenance(id) ON DELETE CASCADE,
  completed_date  TEXT NOT NULL,
  usage_reading   REAL,
  cost_amount     TEXT,
  currency        TEXT,
  parts_json      TEXT NOT NULL DEFAULT '[]',
  notes           TEXT
);
", record_indexes!("completions"), "
CREATE INDEX idx_completions_schedule ON completions (maintenance_id, completed_date DESC) WHERE deleted_utc IS NULL;
INSERT INTO completions SELECT * FROM _cypherlog_0003_completions;
DROP TABLE _cypherlog_0003_completions;
DROP TABLE _cypherlog_0003_maintenance;
"
    ),
};

/// Add `pet_id` and `care_type` to `maintenance` so pet vaccines, prescriptions, and general care
/// reuse the same scheduling, completion, receipt, and daily reminder engine (SCHEMA §2.8).
const ADD_PET_MAINTENANCE: Migration = Migration {
    id: "cypherlog_0004",
    sql: concat!(
        "CREATE TABLE _cypherlog_0004_completions AS SELECT * FROM completions;
DROP TABLE completions;
CREATE TABLE _cypherlog_0004_maintenance AS SELECT * FROM maintenance;
DROP TABLE maintenance;
CREATE TABLE maintenance (", record_columns!(), "
  item_id          TEXT REFERENCES items(id),
  vehicle_id       TEXT REFERENCES vehicles(id),
  feature_id       TEXT REFERENCES features(id),
  pet_id           TEXT REFERENCES pets(id),
  care_type        TEXT CHECK (care_type IS NULL OR care_type IN ('vaccine', 'prescription', 'care')),
  description      TEXT NOT NULL CHECK (length(trim(description)) >= 1),
  is_log_only      INTEGER NOT NULL DEFAULT 0 CHECK (is_log_only IN (0, 1)),
  frequency_value  INTEGER CHECK (frequency_value IS NULL OR frequency_value BETWEEN 1 AND 1000),
  frequency_unit   TEXT CHECK (frequency_unit IS NULL OR frequency_unit IN ('days', 'weeks', 'months', 'years')),
  usage_interval   REAL CHECK (usage_interval IS NULL OR usage_interval > 0),
  usage_unit       TEXT CHECK (usage_unit IS NULL OR usage_unit IN ('miles', 'km', 'hours')),
  parts_json       TEXT NOT NULL DEFAULT '[]',
  anchor_date      TEXT NOT NULL,
  anchor_source    TEXT NOT NULL DEFAULT 'created' CHECK (anchor_source IN ('subject', 'created', 'person')),
  next_due_date    TEXT,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  CHECK ((item_id IS NOT NULL) + (vehicle_id IS NOT NULL) + (feature_id IS NOT NULL) + (pet_id IS NOT NULL) <= 1),
  CHECK ((frequency_value IS NULL) = (frequency_unit IS NULL)),
  CHECK ((usage_interval IS NULL) = (usage_unit IS NULL)),
  CHECK (is_log_only = 1 OR (frequency_value IS NOT NULL AND frequency_unit IS NOT NULL) OR (usage_interval IS NOT NULL AND usage_unit IS NOT NULL))
);
", record_indexes!("maintenance"), "
CREATE INDEX idx_maintenance_due ON maintenance (household_id, next_due_date)
  WHERE deleted_utc IS NULL AND is_archived = 0 AND next_due_date IS NOT NULL;
CREATE INDEX idx_maintenance_item ON maintenance (item_id);
CREATE INDEX idx_maintenance_vehicle ON maintenance (vehicle_id);
CREATE INDEX idx_maintenance_feature ON maintenance (feature_id);
CREATE INDEX idx_maintenance_pet ON maintenance (pet_id);
INSERT INTO maintenance (
  id, household_id, owner_user_id, visibility, version, change_seq,
  created_utc, updated_utc, deleted_utc, created_by, updated_by,
  external_id, extensions_json, creator_user_id,
  item_id, vehicle_id, feature_id,
  description, is_log_only, frequency_value, frequency_unit,
  usage_interval, usage_unit, parts_json, anchor_date, anchor_source,
  next_due_date, is_archived
)
SELECT
  id, household_id, owner_user_id, visibility, version, change_seq,
  created_utc, updated_utc, deleted_utc, created_by, updated_by,
  external_id, extensions_json, creator_user_id,
  item_id, vehicle_id, feature_id,
  description, is_log_only, frequency_value, frequency_unit,
  usage_interval, usage_unit, parts_json, anchor_date, anchor_source,
  next_due_date, is_archived
FROM _cypherlog_0004_maintenance;
CREATE TABLE completions (", record_columns!(), "
  maintenance_id  TEXT NOT NULL REFERENCES maintenance(id) ON DELETE CASCADE,
  completed_date  TEXT NOT NULL,
  usage_reading   REAL,
  cost_amount     TEXT,
  currency        TEXT,
  parts_json      TEXT NOT NULL DEFAULT '[]',
  notes           TEXT
);
", record_indexes!("completions"), "
CREATE INDEX idx_completions_schedule ON completions (maintenance_id, completed_date DESC) WHERE deleted_utc IS NULL;
INSERT INTO completions SELECT * FROM _cypherlog_0004_completions;
DROP TABLE _cypherlog_0004_completions;
DROP TABLE _cypherlog_0004_maintenance;
"
    ),
};

/// Add `utility_readings` for tracking electricity, gas, water, and other home utility bills
/// and usage trends (SCHEMA §2.18).
const ADD_UTILITY_READINGS: Migration = Migration {
    id: "cypherlog_0005",
    sql: concat!(
        "CREATE TABLE utility_readings (", record_columns!(), "
  property_id     TEXT REFERENCES properties(id),
  company_id      TEXT REFERENCES companies(id),
  utility_type    TEXT NOT NULL
                  CHECK (utility_type IN ('electric', 'gas', 'water', 'sewer', 'propane', 'oil', 'solar', 'other')),
  period_start    TEXT NOT NULL,
  period_end      TEXT NOT NULL,
  usage_amount    REAL NOT NULL CHECK (usage_amount >= 0),
  unit            TEXT NOT NULL
                  CHECK (unit IN ('kWh', 'therms', 'CCF', 'MCF', 'gallons', 'cu_ft', 'liters', 'm3', 'other')),
  meter_start     REAL CHECK (meter_start IS NULL OR meter_start >= 0),
  meter_end       REAL CHECK (meter_end IS NULL OR meter_end >= 0),
  meter_id        TEXT,
  bill_amount     TEXT,
  currency        TEXT,
  unit_rate       TEXT,
  is_estimated    INTEGER NOT NULL DEFAULT 0 CHECK (is_estimated IN (0, 1)),
  notes           TEXT,
  is_archived     INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  CHECK (period_start <= period_end)
);
", record_indexes!("utility_readings"), "
CREATE INDEX idx_utility_readings_property ON utility_readings (property_id);
CREATE INDEX idx_utility_readings_company ON utility_readings (company_id);
CREATE INDEX idx_utility_readings_type_period ON utility_readings (household_id, utility_type, period_end DESC, id DESC)
  WHERE deleted_utc IS NULL AND is_archived = 0;
"
    ),
};
